using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Collections.Generic;
using System.Diagnostics;
using System.Threading.Tasks;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Media;
using System.Windows.Markup;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Interop;
using System.Windows.Threading;
using System.Windows.Input;
using System.Windows.Automation;
using Shapes = System.Windows.Shapes;
using Forms = System.Windows.Forms;

namespace DeskStacks {
 // A download can update its parent directory in bursts once a second.
 // Keep those bursts off the dispatcher. Independent paths settle separately.
 internal sealed class WriteBatch : IDisposable {
    readonly Dictionary<string,long> pending=new Dictionary<string,long>(StringComparer.OrdinalIgnoreCase);
    readonly System.Threading.Timer timer;
    readonly Action flush;
    readonly Stopwatch clock=Stopwatch.StartNew();
    const int QuietMs=2500;
    bool stopped;
    public WriteBatch(Action flush){
        this.flush=flush;
        timer=new System.Threading.Timer(Check,null,-1,-1);
    }
    public void Touch(string path){
        lock(pending){
            if(stopped)return;
            bool first=pending.Count==0;
            pending[path]=clock.ElapsedMilliseconds+QuietMs;
            if(first)timer.Change(QuietMs,-1);
        }
    }
    void Check(object state){
        bool ready=false;
        lock(pending){
            if(stopped)return;
            long now=clock.ElapsedMilliseconds;
            foreach(var path in pending.Where(kv=>kv.Value<=now).Select(kv=>kv.Key).ToArray()){
                pending.Remove(path);
                ready=true;
            }
            if(pending.Count!=0)timer.Change((int)Math.Max(1,pending.Values.Min()-now),-1);
        }
        if(ready)flush();
    }
    public void Dispose(){
        lock(pending){
            stopped=true;
            pending.Clear();
            timer.Dispose();
        }
    }
 }
 public partial class Panel {
    public readonly Window W;
    internal readonly Options P;
    internal Catalog Data=new Catalog();
    string[] roots;
    readonly Prefs prefs;
    readonly TemporaryHide clean;
    readonly bool test;
    readonly Button[] tabs;
    readonly StackPanel rows;
    readonly TextBox query;
    readonly ScrollViewer view;
    readonly List<FileSystemWatcher> watchers=new List<FileSystemWatcher>();
    WriteBatch writes;
    readonly DispatcherTimer watchTimer=new DispatcherTimer(), noteTimer=new DispatcherTimer(), filterTimer=new DispatcherTimer();
    readonly Dictionary<string, SolidColorBrush> palette=new Dictionary<string,SolidColorBrush>();
    readonly FontFamily symbols=new FontFamily("Segoe MDL2 Assets");
    const string aqua="#076CDA", muted="#656D7B", primaryInk="#20232B";
    readonly string[] hues={"#28A5F5","#8269DB","#23AC83","#FF8958","#EF6286","#527EEC","#1CB7C2","#8F99AA"};
    string detail=null;
    double lastScroll;
    double normalH;
    bool compact,closed,hooked,reading,again,ready,watchStarted;
    bool cardHotkey;
    const int HotId=0x4453,CardHotId=0x4454;
    const double MaxPanelWidth=960;
    HwndSource source;
    [DllImport("user32.dll")]static extern bool RegisterHotKey(IntPtr hwnd,int id,uint mods,uint key);
    [DllImport("user32.dll")]static extern bool UnregisterHotKey(IntPtr hwnd,int id);
    internal T Get<T>(string n) where T:class {return W.FindName(n) as T;}
    Button Cmd(string n){return Get<Button>(n);}
    TextBlock Txt(string n){return Get<TextBlock>(n);}
    void Bind(string n,Action run){Cmd(n).Click+=(s,e)=>run();}
    Brush Ink(string hex) {
        SolidColorBrush b;if(!palette.TryGetValue(hex,out b)){
            b=new SolidColorBrush((Color)ColorConverter.ConvertFromString(hex));b.Freeze();palette[hex]=b;
        }
        return b;
    }
    static Visibility V(bool show){return show?Visibility.Visible:Visibility.Collapsed;}
    void Visible(string id,bool on){Get<UIElement>(id).Visibility=V(on);}
    TextBlock T(string title,double size=14,string color=primaryInk,bool bold=false) {
        return new TextBlock{Text=title,FontSize=size,Foreground=Ink(color),FontWeight=bold?FontWeights.SemiBold:FontWeights.Normal,
             TextTrimming=TextTrimming.CharacterEllipsis,VerticalAlignment=VerticalAlignment.Center};
    }
    TextBlock Glyph(string mark,string color,double size=16){
        var b=T(mark,size,color); b.FontFamily=symbols; b.HorizontalAlignment=HorizontalAlignment.Center;return b;
    }
    FrameworkElement Chevron(){
        return new Shapes.Path{Data=Geometry.Parse("M1,1 L5.5,5.5 1,10"),Width=7,Height=11,
            Stroke=Ink("#8D95A3"),StrokeThickness=1.4,StrokeStartLineCap=PenLineCap.Round,StrokeEndLineCap=PenLineCap.Round,
            StrokeLineJoin=PenLineJoin.Round,VerticalAlignment=VerticalAlignment.Center,HorizontalAlignment=HorizontalAlignment.Center};
    }
    static void Add(Grid g,UIElement el,int col) {Grid.SetColumn(el,col);g.Children.Add(el);}
    static Grid Columns(params double[] widths){
        var g=new Grid();foreach(var v in widths)g.ColumnDefinitions.Add(new ColumnDefinition{Width=v==0?new GridLength(1,GridUnitType.Star):v<0?GridLength.Auto:new GridLength(v)});return g;
    }
    static void LabelFor(DependencyObject e,string name){AutomationProperties.SetName(e,name);}
    public Panel(string[] paths,Prefs settings,TemporaryHide share,bool testMode) {
        roots=paths; prefs=settings;clean=share;test=testMode;P=prefs.Read();
        using(var resource=Assembly.GetExecutingAssembly().GetManifestResourceStream("Panel.xaml")) W=(Window)XamlReader.Load(resource);
        view=Get<ScrollViewer>("View"); rows=Get<StackPanel>("Rows");query=Get<TextBox>("Query");
        tabs=new[]{Cmd("ProjectTab"),Cmd("TypeTab"),Cmd("RecentTab")};
        for(int i=0;i<tabs.Length;i++){int idx=i;tabs[i].Click+=(s,e)=>Select(idx);}
        var r=SystemParameters.WorkArea;
        W.Width=Math.Max(362,Math.Min(Math.Min(MaxPanelWidth,r.Width-4),P.Width??438));
        W.Height=normalH=Math.Max(400,Math.Min(r.Height-8,P.Height??744));
        W.Left=r.Right-W.Width-8;W.Top=r.Top+6;
        if(P.Left.HasValue && P.Top.HasValue && !test){
            double left=P.Left.Value, top=P.Top.Value;
            if(left>=SystemParameters.VirtualScreenLeft-5 && left+W.Width<=SystemParameters.VirtualScreenLeft+SystemParameters.VirtualScreenWidth+5 &&
               top>=SystemParameters.VirtualScreenTop-8 && top+60<SystemParameters.VirtualScreenTop+SystemParameters.VirtualScreenHeight){
                W.Left=left;W.Top=top;
            }
        }
        W.Topmost=!test&&P.Floating;
        W.SourceInitialized+=(s,e)=>{
           if(test)return;
           // EnsureHandle runs before the window is shown or attached to a visual tree.
           source=HwndSource.FromHwnd(new WindowInteropHelper(W).Handle);
           if(source==null||source.IsDisposed)return;
           source.AddHook(WndProc);
           hooked=RegisterHotKey(source.Handle,HotId,0x4003,0x4A);
           cardHotkey=RegisterHotKey(source.Handle,CardHotId,0x4003,0x4B);
           if(cardHotkey)Cmd("ShowCards").ToolTip="收起面板并刷新分区  ·  Ctrl + Alt + K";
           Cmd("Help").ToolTip=hooked?"使用说明  ·  Ctrl + Alt + J 唤出窗口":"使用说明";
        };
        W.Loaded+=(s,e)=>{if(!test)EnsureOnScreen();};
        W.Closing+=(s,e)=>{
            if(closed)return;
            if(boardEnabled&&!ending){e.Cancel=true;HidePanel();return;}
            if(clean.Owns&&!clean.Restore()){
                var a=MessageBox.Show(W,"Windows 暂时无法恢复桌面图标。退出后可右击桌面空白处，选择「查看」→「显示桌面图标」。\n\n仍要退出吗？","桌面叠放",MessageBoxButton.YesNo,MessageBoxImage.Warning,MessageBoxResult.No);
                if(a!=MessageBoxResult.Yes){e.Cancel=true;return;}
            }
            closed=true;appIcons?.Dispose();
            StopWatching();
            noteTimer.Stop();filterTimer.Stop();
            if(hooked && source!=null)UnregisterHotKey(source.Handle,HotId);
            if(cardHotkey && source!=null)UnregisterHotKey(source.Handle,CardHotId);
            if(!test && ready)SaveLayout();
        };
        var title=Get<Grid>("Head");
        title.MouseLeftButtonDown+=(s,e)=>{
            if(e.OriginalSource!=title || e.LeftButton!=MouseButtonState.Pressed)return;
            if(e.ClickCount==2){ToggleCompact();return;}
            try{W.DragMove();}catch(InvalidOperationException){}
        };
        Get<Thumb>("Grip").DragDelta+=(s,e)=>{
            if(compact)return;
            if(zoomRestore.HasValue){zoomRestore=null;ZoomLabel();}
            W.Width=Math.Max(W.MinWidth,Math.Min(Math.Min(MaxPanelWidth,SystemParameters.VirtualScreenWidth+SystemParameters.VirtualScreenLeft-W.Left),W.ActualWidth+e.HorizontalChange));
            normalH=W.Height=Math.Max(W.MinHeight,Math.Min(SystemParameters.VirtualScreenHeight+SystemParameters.VirtualScreenTop-W.Top,W.ActualHeight+e.VerticalChange));
        };
        Bind("OnTop",()=>{W.Topmost=!W.Topmost; UpdateTop();Note(W.Topmost?"已置顶，再点一次可取消":"已取消置顶");});
        Bind("Small",ToggleCompact);
        Bind("Zoom",ToggleZoom);
        Bind("ShowCards",()=>Later(RevealCards));
        W.SizeChanged+=(s,e)=>{Visible("BinText",e.NewSize.Width>=385);Visible("CountBadge",e.NewSize.Width>=387);};
        UpdateClean();
        Bind("Minimize",()=>W.WindowState=WindowState.Minimized);
        Bind("ClosePanel",()=>{if(boardEnabled)HidePanel();else W.Close();});
        if(!test){Cmd("ClosePanel").ToolTip="收起管理面板，保留桌面分区";W.Title="桌面叠放 · 管理";}
        Bind("Reload",()=>BeginRefresh(true));
        Bind("Erase",()=>{query.Clear();query.Focus();});
        Bind("Folder",()=>{if(roots.Length>0)OpenPath(roots[0],false);});
        Bind("Bin",OpenBin);
        Bind("Back",Back);
        Bind("Edit",()=>EditRule(P.Groups.FirstOrDefault(x=>x.Id==detail)));
        Bind("Help",Help);
        Bind("Clean",ShowClean);
        UpdateTop();
        LabelFor(query,"搜索桌面文件和文件夹");
        foreach (var id in new[]{"OnTop","Small","Zoom","Minimize","ClosePanel","Erase","Back","Reload","Help"}) LabelFor(Cmd(id),Cmd(id).ToolTip.ToString());
        watchTimer.Interval=TimeSpan.FromMilliseconds(480);
        watchTimer.Tick+=(s,e)=>{watchTimer.Stop();BeginRefresh(false);};
        noteTimer.Interval=TimeSpan.FromMilliseconds(3000);
        noteTimer.Tick+=(s,e)=>{noteTimer.Stop();Visible("NoteBox",false);};
        filterTimer.Interval=TimeSpan.FromMilliseconds(95);filterTimer.Tick+=(s,e)=>{filterTimer.Stop();Draw(false);};
        query.TextChanged+=(s,e)=>{
            Visible("Hint",query.Text.Length==0);Visible("Keytip",query.Text.Length==0);
            Visible("Erase",query.Text.Length>0);
            filterTimer.Stop();filterTimer.Start();
        };
        query.GotKeyboardFocus+=(s,e)=>Get<Border>("SearchBorder").BorderBrush=Ink("#875195F5");
        query.LostKeyboardFocus+=(s,e)=>Get<Border>("SearchBorder").BorderBrush=Ink("#2B36465F");
        W.PreviewKeyDown+=KeyDown;
        Txt("Stats").Text="读取中";
        rows.Children.Add(Message("正在读取桌面…"));
    }
    void EnsureOnScreen(){
        if(test)return;
        try{
            var hwnd=new WindowInteropHelper(W).Handle;
            var monitor=Forms.Screen.FromHandle(hwnd).WorkingArea;
            var ps=PresentationSource.FromVisual(W);
            var a=ps.CompositionTarget.TransformFromDevice.Transform(new Point(monitor.Left,monitor.Top));
            var b=ps.CompositionTarget.TransformFromDevice.Transform(new Point(monitor.Right,monitor.Bottom));
            if(!compact)normalH=W.Height=Math.Max(W.MinHeight,Math.Min(normalH,b.Y-a.Y));
            W.Width=Math.Max(W.MinWidth,Math.Min(W.Width,b.X-a.X));
            W.Left=Math.Max(a.X,Math.Min(b.X-W.Width,W.Left));
            W.Top=Math.Max(a.Y,Math.Min(b.Y-W.Height,W.Top));
        }catch{}
    }
    void SaveLayout(){
        var r=zoomRestore ?? W.RestoreBounds;
        bool normal=!zoomRestore.HasValue && W.WindowState==WindowState.Normal;
        P.Left=normal?W.Left:r.Left; P.Top=normal?W.Top:r.Top;
        P.Width=zoomRestore?.Width??W.Width;P.Height=zoomRestore?.Height??normalH;P.Floating=W.Topmost;
        prefs.Write(P);
    }
    void UpdateTop(){
        var button=Cmd("OnTop");
        button.Foreground=Ink(W.Topmost?aqua:"#565D69");
        button.Background=W.Topmost?Ink("#160079FF"):Brushes.Transparent;
        Get<Shapes.Path>("PinMark").Fill=W.Topmost?Ink("#250079FF"):Brushes.Transparent;
        button.ToolTip=W.Topmost?"取消置顶":"置顶窗口";
        LabelFor(button,button.ToolTip.ToString());
    }
    Rect? zoomRestore;
    void ZoomLabel(){
        var b=Cmd("Zoom");b.ToolTip=zoomRestore.HasValue?"还原窗口":"放大窗口";
        LabelFor(b,b.ToolTip.ToString());
    }
    void ToggleZoom(){
        if(compact)ToggleCompact();
        Rect target;
        if(zoomRestore.HasValue){
            target=zoomRestore.Value;zoomRestore=null;
        }else{
            var original=new Rect(W.Left,W.Top,W.Width,W.Height);
            var area=SystemParameters.WorkArea;
            var src=PresentationSource.FromVisual(W);
            if(!test && src!=null && src.CompositionTarget!=null){
                var bounds=Forms.Screen.FromHandle(new WindowInteropHelper(W).Handle).WorkingArea;
                var matrix=src.CompositionTarget.TransformFromDevice;
                area=new Rect(matrix.Transform(new Point(bounds.Left,bounds.Top)),matrix.Transform(new Point(bounds.Right,bounds.Bottom)));
            }
            zoomRestore=original;
            double w=Math.Min(Math.Min(MaxPanelWidth,area.Width),Math.Max(690,W.Width+120));
            double h=Math.Max(W.MinHeight,area.Height-4);
            bool right=original.Left+original.Width/2>area.Left+area.Width/2;
            target=ClampBox(area,new Rect(right?original.Right-w:original.Left,area.Top+2,w,h),1);
            if(test){target.X=W.Left;target.Y=W.Top;}
        }
        W.Width=target.Width;W.Height=normalH=target.Height;W.Left=target.Left;W.Top=target.Top;
        EnsureOnScreen();AvoidCoveringCards();ZoomLabel();
    }
    void ToggleCompact(){
        if(SheetOpen)return;
        compact=!compact;
        if(compact){normalH=W.Height;W.MinHeight=76;W.Height=76;}
        else{W.MinHeight=400;W.Height=normalH;}
        Visible("Page",!compact);
        Get<Shapes.Path>("FoldMark").RenderTransform=new RotateTransform(compact?180:0);
        Cmd("Small").ToolTip=compact?"展开面板":"折叠为标题栏";
        LabelFor(Cmd("Small"),Cmd("Small").ToolTip.ToString());
        if(!compact)EnsureOnScreen();
    }
    IntPtr WndProc(IntPtr hwnd,int msg,IntPtr wp,IntPtr lp,ref bool handled) {
        if(msg==0x0312 && wp.ToInt32()==CardHotId){handled=true;Later(RevealCards);}
        if(msg==0x0312 && wp.ToInt32()==HotId){
            handled=true;
            if(W.IsActive&&!compact&&!SheetOpen)HidePanel();
            else ShowPanel();
        }
        if(msg==0x007E)W.Dispatcher.BeginInvoke(new Action(EnsureOnScreen));
        return IntPtr.Zero;
    }
    public void ShowPanel() {
        if(closed)return;
        Collapse();W.WindowState=WindowState.Normal;if(compact)ToggleCompact();
        W.Show();W.Activate();EnsureOnScreen();AvoidCoveringCards();
        if(!SheetOpen){query.Focus(); query.SelectAll();}
    }
    void KeyDown(object sender,KeyEventArgs e) {
        if(e.Key==Key.Escape){if(SheetOpen)Dismiss();else if(compact)ToggleCompact();else Back();e.Handled=true;return;}
        if(SheetOpen)return;
        if(e.Key==Key.F && Keyboard.Modifiers==ModifierKeys.Control){if(compact)ToggleCompact();query.Focus();query.SelectAll();e.Handled=true;}
        if(e.Key==Key.F5){BeginRefresh(true);e.Handled=true;}
        if(!compact && (e.Key==Key.Down||e.Key==Key.Up) && Keyboard.Modifiers==ModifierKeys.None){
            if(query.IsKeyboardFocused && filterTimer.IsEnabled)Draw(false);
            var entries=rows.Children.OfType<Grid>().Select(g=>g.Children.OfType<Button>().FirstOrDefault())
                .Where(b=>b!=null && b.Tag is Item).ToList();
            int pos=entries.FindIndex(b=>b.IsKeyboardFocusWithin);
            if(entries.Count>0 && (pos>=0 || (query.IsKeyboardFocused && e.Key==Key.Down))){
                int i=pos+(e.Key==Key.Up?-1:1);
                if(i<0)query.Focus();
                else if(i<entries.Count){entries[i].Focus();entries[i].BringIntoView();}
                e.Handled=true;return;
            }
        }
        if(e.Key==Key.Enter && query.IsKeyboardFocused && query.Text.Trim().Length!=0){
            var hits=Data.Search(query.Text).Take(2).ToList();
            if(hits.Count==1)OpenPath(hits[0].PathName,false);
            else if(hits.Count>1){
                Draw(false);
                var top=rows.Children.OfType<Grid>().SelectMany(r=>r.Children.OfType<Button>()).FirstOrDefault(b=>b.Tag is Item);
                if(top!=null)top.Focus();
            }
            e.Handled=true;
        }
    }
    void RetryDesktopScan(){
        if(test||ending||closed)return;
        var paths=Catalog.Roots();
        if(!roots.SequenceEqual(paths,StringComparer.OrdinalIgnoreCase)||watchers.Count<roots.Length){
            StopWatching();
            roots=paths;StartWatching();
        }
        BeginRefresh(false);
    }
    void StopWatching(){
        watchStarted=false;
        foreach(var watcher in watchers)watcher.Dispose();
        watchers.Clear();
        writes?.Dispose();writes=null;
        watchTimer.Stop();
    }
    internal void StartWatching() {
        if(watchStarted)return;
        watchStarted=true;
        WriteBatch batch=null;
        batch=writes=new WriteBatch(()=>{
            if(W.Dispatcher.HasShutdownStarted)return;
            W.Dispatcher.BeginInvoke(DispatcherPriority.Background,new Action(()=>{
                // A scheduled structural refresh already covers this change.
                if(writes==batch&&!ending&&!closed&&!watchTimer.IsEnabled)BeginRefresh(false,true);
            }));
        });
        foreach(string root in roots) {
            try {
                var f=new FileSystemWatcher(root);
                f.IncludeSubdirectories=false;
                f.NotifyFilter=NotifyFilters.LastWrite|NotifyFilters.DirectoryName|NotifyFilters.FileName|NotifyFilters.Attributes;
                f.Created+=Changed; f.Deleted+=Changed;
                f.Changed+=(s,e)=>batch.Touch(e.FullPath);
                f.Renamed+=(s,e)=>AfterChange(e.OldFullPath,e.FullPath,e.ChangeType);
                f.Error+=(s,e)=>AfterChange(null,null);
                f.EnableRaisingEvents=true;watchers.Add(f);
            } catch{Note("部分目录无法监听，可按 F5 刷新。");}
        }
    }
    void Changed(object sender,FileSystemEventArgs args){AfterChange(null,args.FullPath,args.ChangeType);}
    void AfterChange(string from,string to,WatcherChangeTypes kind=WatcherChangeTypes.Changed){
        if(closed || W.Dispatcher.HasShutdownStarted)return;
        var point=kind==WatcherChangeTypes.Created||kind==WatcherChangeTypes.Renamed?NativeDesk.Cursor():new Point();
        W.Dispatcher.BeginInvoke(new Action(()=>{
            if(closed||ending)return;
            if(boardEnabled&&to!=null&&kind!=WatcherChangeTypes.Changed)ObserveDesktopChange(kind,from,to,point);
            if(from!=null && (P.IsStar(from)||P.Choices.ContainsKey(from))){P.Rename(from,to);Commit();}
            watchTimer.Stop();watchTimer.Start();
        }));
    }
    static bool SameEntries(Catalog a,Catalog b){
        if(a.Issues.Count!=0||b.Issues.Count!=0||a.Items.Count!=b.Items.Count)return false;
        for(int i=0;i<a.Items.Count;i++){
            var left=a.Items[i];var right=b.Items[i];
            if(left.PathName!=right.PathName||left.Stamp!=right.Stamp||left.Folder!=right.Folder)return false;
        }
        return true;
    }
    internal async void BeginRefresh(bool explicitClick,bool onlyMetadata=false) {
        if(explicitClick)appIcons?.Reset();
        if(reading){again=true;return;}
        reading=true;
        try {
            do{
                again=false;
                Catalog c=await Task.Run(()=>Catalog.Scan(roots));
                if(closed||ending)return;
                bool unchanged=onlyMetadata&&ready&&SameEntries(Data,c);
                onlyMetadata=false;
                if(unchanged)continue;
                SetData(c);
                if(c.Issues.Count!=0)Note(String.Join("，",c.Issues.Distinct()));
                else if(explicitClick)Note("已刷新，当前共 "+c.Items.Count+" 项");
            }while(again);
        }catch(Exception){if(!closed)Note("桌面暂时无法读取，请按 F5 重试。");}
        finally{reading=false;}
    }
    internal void SetData(Catalog c){
        if(boardEnabled)ReconcileLoose(c);
        Data=c;Data.Apply(P);
        // Preload a small desktop set so the first click usually hits the cache.
        if(boardEnabled)foreach(var item in Data.Items.Where(AppIcons.Supports).Take(32))QueueIcon(item);
        Draw(ready);ready=true;ScheduleBoard();
    }
    void Note(string text) {
        Txt("Note").Text=text;Visible("NoteBox",true);noteTimer.Stop();noteTimer.Start();
    }
    void Commit(){
        if(!prefs.Write(P))Note(prefs.Warning);
        ScheduleBoard();
    }
    void Select(int m){
        P.Mode=m;detail=null;query.Clear();Draw(false);
    }
    void Back(){
        if(query.Text.Length!=0){query.Clear();Draw(false);}
        else if(detail!=null){detail=null;Draw(false);view.ScrollToVerticalOffset(lastScroll);}
        else if(P.Mode!=0)Select(0);
        else Keyboard.ClearFocus();
    }
    internal void ShowGroup(string key){
        lastScroll=view.VerticalOffset;
        detail=key;Draw(false);
    }
    internal void Draw(bool keep) {
        filterTimer.Stop();
        var y=keep?view.VerticalOffset:0;
        string search=query.Text.Trim();
        rows.Children.Clear();
        Txt("Stats").Text=Data.Items.Count+" 项";
        Visible("Tabs",search.Length==0);
        Visible("SubHead",detail!=null||search.Length!=0);
        Visible("Edit",false);
        for(int i=0;i<tabs.Length;i++){
            tabs[i].Tag=i==P.Mode?"active":null;
            tabs[i].Background=i==P.Mode?Brushes.White:Brushes.Transparent;
            tabs[i].Foreground=Ink(i==P.Mode?aqua:"#4D5562");
            tabs[i].FontWeight=i==P.Mode?FontWeights.SemiBold:FontWeights.Normal;
        }
        if(search.Length>0) {
            var hits=Data.Search(search).ToList();
            Txt("Section").Text="搜索结果  ·  "+hits.Count+" 项";
            Listing(hits,"没有匹配项，可尝试文件名或扩展名。");
        } else if(detail!=null) {
            if(detail=="@stars") {
                Txt("Section").Text="本周在做  ·  点星标添加或移除";
                Listing(Data.Items.OrderByDescending(x=>P.IsStar(x.PathName)).ToList(),"暂时没有文件");
            } else if(P.Mode==0) {
                Rule g=P.Groups.FirstOrDefault(z=>z.Id==detail);
                var hits=Data.Items.Where(x=>x.Group==detail).ToList();
                Txt("Section").Text=(g==null?"待整理":g.Name)+"  ·  "+hits.Count+" 项";
                Visible("Edit",g!=null);
                Listing(hits,g==null?"所有项目均已分组。":"这里暂时没有文件。\n可编辑关键词，或右键文件手动归组。");
            } else {
                var hits=Data.Items.Where(x=>x.Kind==detail).ToList();
                Txt("Section").Text=detail+"  ·  "+hits.Count+" 项";
                Listing(hits,"这里暂时没有文件。");
            }
        }else if(P.Mode==0){
            var stars=P.Stars.Select(k=>Data.Items.Find(x=>String.Equals(k,x.PathName,StringComparison.OrdinalIgnoreCase))).Where(x=>x!=null).ToList();
            rows.Children.Add(StarHeader(stars.Count));
            foreach(var it in stars.Take(3))rows.Children.Add(FileRow(it));
            rows.Children.Add(MiniHeader("项目分组","＋ 新建分组",()=>EditRule(null)));
            int k=0;
            foreach(var g in P.Groups){
                int count=Data.Items.Count(x=>x.Group==g.Id);
                rows.Children.Add(GroupRow(g.Id,g.Name,count,ColorIndex(g.Id,k++),g));
            }
            rows.Children.Add(GroupRow("inbox","待整理",Data.Items.Count(x=>x.Group=="inbox"),7,null));
        }else if(P.Mode==1){
            rows.Children.Add(MiniHeader("文件类型",null,null));
            int i=0;
            foreach(var g in Catalog.Types){
                var set=Data.Items.Where(x=>x.Kind==g);
                if(set.Any())rows.Children.Add(GroupRow(g,g,set.Count(),i++%7,null));
            }
            if(!Data.Items.Any())rows.Children.Add(Message("桌面上暂时没有文件。"));
        }else{
            List<Item> hits=Data.Items.Where(x=>!x.Folder && x.Kind!="软件与快捷方式").ToList();
            if(hits.Count==0)rows.Children.Add(Message("还没有可显示的文档或素材。"));
            foreach(var gg in hits.GroupBy(x=>x.Stamp.Date)) {
                string h=gg.Key==DateTime.Today?"今天":gg.Key==DateTime.Today.AddDays(-1)?"昨天":gg.Key.ToString(gg.Key.Year==DateTime.Today.Year?"M 月 d 日":"yyyy 年 M 月 d 日");
                rows.Children.Add(MiniHeader(h,null,null));foreach(var x in gg)rows.Children.Add(FileRow(x));
            }
        }
        view.ScrollToVerticalOffset(y);
    }
    int ColorIndex(string id,int i) {
        int n=Array.IndexOf(new[]{"bio","paper","lab","talk","admin","tools","media"},id);return n<0?(i+3)%7:n;
    }
    TextBlock Message(string s) {
        var t=T(s,13,muted);t.LineHeight=24;t.Margin=new Thickness(14,28,14,20);t.TextWrapping=TextWrapping.Wrap;t.TextAlignment=TextAlignment.Center;return t;
    }
    Button StarHeader(int count){
        var b=new Button{HorizontalContentAlignment=HorizontalAlignment.Stretch,Padding=new Thickness(8,2,5,2),Height=49,Margin=new Thickness(1,4,1,1)};
        var g=Columns(36,0,-1,24);
        Add(g,FolderMark("#F5A425",33,true),0);
        var title=T("本周在做"+(count>0?"  ·  "+count:""),14,primaryInk,true);title.Margin=new Thickness(10,0,0,0);Add(g,title,1);
        Add(g,T(count==0?"选择文件":count>3?"查看全部":"管理星标",12,aqua),2);Add(g,Chevron(),3);
        b.Content=g;b.Click+=(s,e)=>ShowGroup("@stars");LabelFor(b,"本周在做，管理星标");return b;
    }
    Grid MiniHeader(string title,string command,Action click){
        var g=Columns(-1,0,-1);g.Margin=new Thickness(13,4,9,0);g.Height=30;
        var label=T(title,12.5,"#606876",true);
        Add(g,label,0);
        var rule=new Border{Background=Ink("#1C47556D"),Height=1,Margin=new Thickness(11,1,command==null?4:8,0),VerticalAlignment=VerticalAlignment.Center};
        Add(g,rule,1);
        if(command!=null){
            var b=new Button{Content=command,Foreground=Ink(aqua),Padding=new Thickness(5,3,5,3),FontSize=12};
            b.Click+=(s,e)=>click();Add(g,b,2);
        }
        return g;
    }
    FrameworkElement TypeMark(string name){
        string[] examples={"",".docx",".pdf",".pptx",".xlsx",".png",".mp4",".zip",".exe",".txt"};
        int idx=Array.IndexOf(Catalog.Types,name);
        return FileIcon(new Item{Ext=idx<0?"":examples[idx],Folder=idx==0,Kind=name},34);
    }
    Button GroupRow(string id,string name,int count,int idx,Rule rule) {
        var b=new Button{Padding=new Thickness(8,3,5,3),Height=46,Margin=new Thickness(1,0,1,1),
           HorizontalContentAlignment=HorizontalAlignment.Stretch,Tag=id};
        var g=Columns(36,0,-1,24);
        Add(g,P.Mode==1?TypeMark(id):FolderMark(hues[idx],33),0);
        var t=T(name,13.5,count>0?primaryInk:muted);t.Margin=new Thickness(10,0,5,0);Add(g,t,1);
        var number=T(count.ToString(),12.5,"#666E7C");number.FontFamily=new FontFamily("Segoe UI");
        number.HorizontalAlignment=HorizontalAlignment.Center;
        var badge=new Border{MinWidth=24,Background=Ink("#0F37445C"),Height=20,VerticalAlignment=VerticalAlignment.Center,CornerRadius=new CornerRadius(10),Padding=new Thickness(6,0,6,1),Child=number};
        Add(g,badge,2);Add(g,Chevron(),3);b.Content=g;
        b.Click+=(s,e)=>ShowGroup(id); LabelFor(b,name+"，"+count+" 项");b.ToolTip=name+"  ·  "+count+" 项";
        if(rule!=null){
            var menu=NewMenu();
            menu.Items.Add(Menu("编辑分组",()=>EditRule(rule)));
            menu.Items.Add(Menu("移到最前",()=>{P.Groups.Remove(rule);P.Groups.Insert(0,rule);Rebuild();}));
            b.ContextMenu=menu;
            b.ToolTip=String.IsNullOrEmpty(rule.Keywords)?name+"  ·  右键编辑分组":name+"  ·  右键编辑分组\n"+String.Join("，",rule.Terms().Take(7));
        }
        return b;
    }
    void Listing(List<Item> items,string empty){
        if(items.Count==0){rows.Children.Add(Message(empty));return;}
        foreach(var x in items)rows.Children.Add(FileRow(x));
    }
    UIElement FileRow(Item it) {
        var g=Columns(0,39);g.Margin=new Thickness(1,0,1,0);
        var main=new Button{Padding=new Thickness(7,6,2,6),HorizontalContentAlignment=HorizontalAlignment.Stretch,MinHeight=54,Tag=it};
        TitleTip(main,it.Hint+"\n双击打开，右键选择分组或定位");
        LabelFor(main,it.Name);ToolTipService.SetInitialShowDelay(main,480);
        var content=Columns(38,0);
        Add(content,FileIcon(it,37),0);
        var lines=new StackPanel{Margin=new Thickness(9,0,0,0),VerticalAlignment=VerticalAlignment.Center};
        var lab=T(it.Label,13.5);lab.TextWrapping=TextWrapping.Wrap;lab.LineHeight=19;lab.MaxHeight=38;
        lines.Children.Add(lab);
        bool groupedByDay=P.Mode==2 && detail==null && String.IsNullOrWhiteSpace(query.Text);
        string when=groupedByDay?it.Stamp.ToString("HH:mm"):it.Stamp.Date==DateTime.Today?"今天 "+it.Stamp.ToString("HH:mm"):
            it.Stamp.Date==DateTime.Today.AddDays(-1)?"昨天 "+it.Stamp.ToString("HH:mm"):it.Stamp.ToString("yyyy-MM-dd");
        var gr=P.Groups.FirstOrDefault(x=>x.Id==it.Group);
        var meta=Columns(-1,0);meta.Margin=new Thickness(0,2,0,0);
        string tone=hues[gr==null?7:ColorIndex(gr.Id,P.Groups.IndexOf(gr))];
        var dot=new Shapes.Ellipse{Width=6,Height=6,Margin=new Thickness(0,1,5,0),Fill=Ink(tone),VerticalAlignment=VerticalAlignment.Center};
        Add(meta,dot,0);
        string source=ShowLoose&&P.Loose.ContainsKey(it.PathName)?"桌面单放  ·  ":it.Source=="公共桌面"?"公共桌面  ·  ":"";
        var subtitle=T(source+(gr==null?"待整理":gr.Name)+"   ·   "+when,11.5,muted);
        Add(meta,subtitle,1);
        lines.Children.Add(meta);Add(content,lines,1);main.Content=content;
        main.MouseDoubleClick+=(s,e)=>{if(e.ChangedButton==MouseButton.Left){e.Handled=true;OpenPath(it.PathName,false);}};
        main.PreviewKeyDown+=(s,e)=>{if(e.Key==Key.Enter){e.Handled=true;OpenPath(it.PathName,false);}};
        FolderReceiver(main,it);
        main.PreviewKeyDown+=(s,e)=>{if(e.Key==Key.Delete&&Keyboard.Modifiers==ModifierKeys.None){e.Handled=true;if(!e.IsRepeat)Later(()=>ConfirmRecycle(new[]{it}));}else if(e.Key==Key.F2){e.Handled=true;Later(()=>RenameDialog(it));}};
        EnableRowDrag(main,it);
        main.ContextMenu=NewMenu();
        main.ContextMenuOpening+=(s,e)=>Populate(main.ContextMenu,it);
        Add(g,main,0);
        bool active=P.IsStar(it.PathName);
        var shape=BoardLine("M10,1.7 L12.55,7.05 18.4,7.8 14.1,11.9 15.15,17.7 10,14.95 4.85,17.7 5.9,11.9 1.6,7.8 7.45,7.05 Z",active?"#ED9F08":"#A0A8B4",1.25);
        shape.Fill=active?Ink("#FFBE28"):Brushes.Transparent;
        var star=new Button{Style=(Style)W.FindResource("Icon"),Content=shape,
              ToolTip=active?"取消星标":"固定到「本周在做」",VerticalAlignment=VerticalAlignment.Center, HorizontalAlignment=HorizontalAlignment.Center};
        LabelFor(star,star.ToolTip+" "+it.Name);
        star.MouseEnter+=(s,e)=>{shape.Stroke=Ink("#D38B06");shape.Fill=Ink(active?"#FFBF24":"#35FFBF24");};
        star.MouseLeave+=(s,e)=>{shape.Stroke=Ink(active?"#ED9F08":"#A0A8B4");shape.Fill=active?Ink("#FFBE28"):Brushes.Transparent;};
        star.Click+=(s,e)=>Star(it);Add(g,star,1);
        return g;
    }
 }
}
