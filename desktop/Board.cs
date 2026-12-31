using System;
using System.Linq;
using System.Collections.Generic;
using System.IO;
using System.Diagnostics;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Threading;
using Forms = System.Windows.Forms;
using Drawing = System.Drawing;
namespace DeskStacks {
 public partial class Panel {
    internal class SectionData {
        public string Key, Title, Tone;
        public List<Item> Files;
        public Rule Rule;
        public bool Fav {get{return Key=="star";}}
        public bool Tools {get{return Key=="bar";}}
    }
    internal readonly Dictionary<string,Surface> surfaces=new Dictionary<string,Surface>();
    internal List<SectionData> groups=new List<SectionData>();
    internal Surface drawer;
    internal string opened;
    internal int pageIndex;
    internal IntPtr host;
    internal Rect work;
    internal double scale;
    internal bool boardEnabled,ending;
    bool disposed,updatePending,reported,dragging;
    int perPage=12;
    readonly DispatcherTimer poll=new DispatcherTimer();
    readonly DispatcherTimer orderTimer=new DispatcherTimer(DispatcherPriority.Background);
    Forms.NotifyIcon tray;
    Drawing.Icon trayIcon;
    Forms.ContextMenuStrip trayMenu;
    bool resumePending,loginStartup;
    int startupTicks;
    readonly DispatcherTimer glassTimer=new DispatcherTimer();
    long prefsSeen=-1;
    void WatchGlass(){
        try{prefsSeen=File.Exists(prefs.FileName)?File.GetLastWriteTimeUtc(prefs.FileName).Ticks:0;}catch{prefsSeen=0;}
        glassTimer.Interval=TimeSpan.FromMilliseconds(280);
        glassTimer.Tick+=(s,e)=>{
            if(ending||closed)return;
            try{
                bool changed=false;
                long ps=File.Exists(prefs.FileName)?File.GetLastWriteTimeUtc(prefs.FileName).Ticks:0;
                if(ps!=prefsSeen){
                    prefsSeen=ps;
                    var next=prefs.Read();
                    if(next.GlassV2!=P.GlassV2||next.Liquid!=P.Liquid||next.Glass!=P.Glass||next.GlassEdge!=P.GlassEdge){
                        P.GlassEdge=next.GlassEdge;
                        P.Glass=next.Glass;P.GlassV2=next.GlassV2;P.Liquid=next.Liquid;changed=true;
                    }
                }
                if(ReloadLensIfChanged())changed=true;
                if(changed){
                    if(research.Count==3)ResearchLayout();
                    ScheduleBoard();
                }
            }catch{}
        };
        glassTimer.Start();
    }
    internal void StartDesktop(bool resume,bool desktopOnly=false,bool login=false){
        boardEnabled=true;
        loginStartup=login;
        if(resume)P.CleanOnLogin=true;
        resumePending=resume||(login&&P.CleanOnLogin);
        startupTicks=(login||resumePending)?21:0;
        if(desktopOnly)SetDesktopMode(true);
        if(!test){
            new WindowInteropHelper(W).EnsureHandle();
            SetupTray();
            existingHidden=clean.Hidden()==true;
            StartDropBridge();
            UpdateClean();
        }
        poll.Interval=TimeSpan.FromSeconds(2.8);
        poll.Tick+=(s,e)=>{
            CheckHost();
            if(!test&&P.DesktopOnly&&ready&&GlassT>0&&WallpaperChanged())ScheduleBoard();
            RefreshResearch();
            if(startupTicks>0){
                startupTicks--;
                if(loginStartup&&!reading&&(!ready||Data.Issues.Count>0||roots.Length<2||watchers.Count<roots.Length))
                    RetryDesktopScan();
                ResumeAfterCards();
                if(startupTicks==0)resumePending=false;
            }
        };poll.Start();
        WatchGlass();
        orderTimer.Interval=TimeSpan.FromMilliseconds(90);
        orderTimer.Tick+=(s,e)=>CheckLayer();orderTimer.Start();
        if(!test){
            StartWatching();BeginRefresh(false);
            if(prefs.Warning!=""){ShowPanel();Note(prefs.Warning);}
        }
    }
    // Explorer and redirected desktop folders may be late at sign-in. Only
    // resume an existing preference after the desktop controls are available.
    internal void ResumeAfterCards(){
        if(!resumePending||ending||!ready||!surfaces.ContainsKey("bar")||
           surfaces.Values.Any(s=>!s.Alive||!s.OnScreen)||!NativeDesk.IsDesktop(host))return;
        bool? hidden=clean.Hidden();
        if(!hidden.HasValue)return;
        if(hidden.Value||clean.Owns){
            resumePending=false;
            if(!clean.Owns&&!existingHidden){existingHidden=true;ScheduleBoard();}
            return;
        }
        if(clean.Enter()){
            resumePending=false;
            UpdateClean();
            ScheduleBoard();
        }else if(clean.Owns||startupTicks==0){
            resumePending=false;
            UpdateClean();
            Note("清爽模式未恢复，可在面板底部重新开启。");
        }
    }
    void SetupTray(){
        using(var me=Process.GetCurrentProcess())trayIcon=Drawing.Icon.ExtractAssociatedIcon(me.MainModule.FileName);
        tray=new Forms.NotifyIcon{Icon=trayIcon,Text="桌面叠放 · 点击管理，右键更多"};
        trayMenu=new Forms.ContextMenuStrip{ShowImageMargin=false};
        trayMenu.Items.Add("刷新分区卡片",null,(s,e)=>Later(RevealCards));
        var desktopItem=trayMenu.Items.Add("仅在桌面显示",null,(s,e)=>Later(()=>SetDesktopMode(!P.DesktopOnly)));
        trayMenu.Items.Add("搜索和管理",null,(s,e)=>ShowPanel());
        trayMenu.Items.Add("顶部卷帘",null,(s,e)=>Later(UseStrips));
        var arrange=trayMenu.Items.Add("一键平铺",null,(s,e)=>Later(AutoTile));
        var undo=trayMenu.Items.Add("撤销平铺",null,(s,e)=>Later(UndoTile));
        var tiles=trayMenu.Items.Add("切换平铺",null,(s,e)=>Later(SwitchTiles));
        var fold=trayMenu.Items.Add("收起所有分区",null,(s,e)=>Later(ToggleAll));
        trayMenu.Items.Add("切换项目 / 类型",null,(s,e)=>SwitchBoard());
        var reset=trayMenu.Items.Add("重新排列到右侧",null,(s,e)=>ResetPositions());
        var cleanItem=trayMenu.Items.Add("清爽模式",null,(s,e)=>ToggleClean());
        trayMenu.Opening+=(s,e)=>{
            arrange.Visible=P.DesktopOnly;undo.Visible=CanUndoTile;
            reset.Visible=!TileMode;
            tiles.Visible=P.DesktopOnly&&(TileMode||CurrentTileKeys().Any());
            tiles.Text=TileMode?"切换到右侧叠放":"继续上次平铺布局";
            fold.Text=TileMode&&(Strips?AnyFolded:AllFolded)?"展开所有分区":"收起所有分区";
            cleanItem.Text=clean.Owns?"恢复 Windows 图标":"清爽模式…";
            desktopItem.Text=P.DesktopOnly?"悬浮置顶显示":"仅在桌面显示";
        };
        trayMenu.Items.Add(new Forms.ToolStripSeparator());
        trayMenu.Items.Add("更换动态壁纸…",null,(s,e)=>Later(PickWallpaper)); trayMenu.Items.Add("退出桌面叠放",null,(s,e)=>Later(QuitDesktop));
        tray.ContextMenuStrip=trayMenu;
        tray.MouseClick+=(s,e)=>{if(e.Button==Forms.MouseButtons.Left)ShowPanel();};
        tray.Visible=true;
    }
    internal void RevealCards(){
        if(ending||closed||!boardEnabled||dragging)return;
        if(W.IsVisible && !SheetOpen)HidePanel();
        // Reopening, Ctrl+Alt+K and the panel's shortcut respect the current layer.
        RefreshBoard();
        RaiseBoard();
        if(drawer!=null)drawer.Front();
        if(W.IsVisible)AvoidCoveringCards();
    }
    internal void SetDesktopMode(bool desktop){
        if(ending||closed||!boardEnabled||dragging)return;
        bool changed=P.DesktopOnly!=desktop;
        bool unpin=desktop && (P.Floating || W.Topmost);
        if(desktop){P.Floating=false;W.Topmost=false;UpdateTop();}
        if(changed){P.DesktopOnly=desktop;TearDown();}
        if((changed||unpin||desktop&&!ready) && !prefs.Write(P))Note(prefs.Warning);
        RefreshBoard();
    }
    // A pinned manager can cover the entire first column on the right.
    // Move only when they overlap and there is room beside the cards.
    void AvoidCoveringCards(){
        if(test||surfaces.Count==0||!W.IsVisible||W.WindowState!=WindowState.Normal)return;
        var src=PresentationSource.FromVisual(W);
        if(src==null||src.CompositionTarget==null)return;
        var toPixels=src.CompositionTarget.TransformToDevice;
        var r=new Rect(W.Left*toPixels.M11,W.Top*toPixels.M22,W.Width*toPixels.M11,W.Height*toPixels.M22);
        if(!surfaces.Values.Any(s=>s.Bounds.IntersectsWith(r)))return;
        double left=surfaces.Values.Min(s=>s.Bounds.Left)-r.Width-6*scale;
        double right=surfaces.Values.Max(s=>s.Bounds.Right)+6*scale;
        if(left>=work.Left)W.Left=left/toPixels.M11;
        else if(right+r.Width<=work.Right)W.Left=right/toPixels.M11;
    }
    void HidePanel() {
        if(!boardEnabled){W.WindowState=WindowState.Minimized;return;}
        if(W.IsVisible&&ready&&!test)SaveLayout();
        W.Hide();
    }
    void ToggleClean(){
        if(!clean.Owns || SheetOpen){ShowPanel();if(SheetOpen)return;}
        ShowClean();
        if(clean.Owns&&!W.IsVisible)ShowPanel();
    }
    internal void EndDesktop(){
        if(disposed)return;ending=true;disposed=true;poll.Stop();orderTimer.Stop();glassTimer.Stop();
        StopWatching();
        DismissDesktopMenu();dropTimer.Stop();
        TearDown();appIcons?.Dispose();
        if(tray!=null){tray.Visible=false;tray.Dispose();tray=null;}
        if(trayMenu!=null)trayMenu.Dispose();
        if(trayIcon!=null)trayIcon.Dispose();
        if(!test && ready && !closed)SaveLayout();
        clean.Restore();
    }
    internal void QuitDesktop(){
        if(ending)return;
        if(!clean.Restore()){
            if(MessageBox.Show("Windows 暂时无法恢复图标。"+manual+"\n\n要退出吗？","桌面叠放",MessageBoxButton.YesNo,MessageBoxImage.Warning,MessageBoxResult.No)!=MessageBoxResult.Yes)return;
        }
        EndDesktop();Application.Current.Shutdown();
    }
    void Later(Action act) {
        if(ending || closed)return;
        W.Dispatcher.BeginInvoke(DispatcherPriority.Background,new Action(()=>{if(!ending&&!closed)act();}));
    }
    void ScheduleBoard(){
        if(!boardEnabled||ending||updatePending)return;
        updatePending=true;Later(()=>{updatePending=false;if(!dragging)RefreshBoard();});
    }
    void CheckHost(){
        if(!ready||ending||dragging)return;
        try{
            if(!test&&!clean.Owns){
                var state=clean.Hidden();
                if(state.HasValue&&existingHidden!=state.Value){existingHidden=state.Value;ScheduleBoard();}
            }
            bool lost=P.DesktopOnly?!NativeDesk.IsDesktop(host):host!=IntPtr.Zero;
            if(lost||surfaces.Count==0||NativeDesk.Work()!=work||
               NativeDesk.FloatingScale()!=scale||
               looseIcons.Values.Any(s=>!s.Alive)||
               surfaces.Values.Any(s=>!s.Alive || s.Floating==P.DesktopOnly)|| (drawer!=null&&!drawer.Alive)) {
                TearDown();RefreshBoard();return;
            }
        }catch { TearDown(); }
    }
    bool desktopWasActive;
    int layerPoll;
    bool shellDown;
    int repairTicks;
    void TrackShellClick(){
        bool down=(GetAsyncKeyState(1)&32768)!=0;
        if(down==shellDown)return;
        shellDown=down;
        if(down||!P.DesktopOnly||ending||!ready||dragging||host==IntPtr.Zero)return;
        NativeDesk.XY point;
        if(NativeDesk.GetCursorPos(out point)&&NativeDesk.GetAncestor(NativeDesk.WindowFromPoint(point),2)==host)
            {ClearTileSelection();repairTicks=5;}
    }
    void CheckLayer(){
        if(!P.DesktopOnly||!ready||ending||dragging)return;
        if(host==IntPtr.Zero||surfaces.Count==0||!NativeDesk.IsWindow(host)){
            if(++layerPoll%5==0)CheckHost();
            return;
        }
        try{
            if(!NativeDesk.IsWindow(host))return;
            bool active=Surface.DesktopActive(host),changed=desktopWasActive!=active;
            desktopWasActive=active;
            if(changed&&active)repairTicks=5;
            bool recover=repairTicks==5||repairTicks==1;
            if(repairTicks>0)repairTicks--;
            if(!recover&&!changed && ++layerPoll%3!=0)return;
            if(recover){
                if(!NativeDesk.IsDesktop(host)||surfaces.Values.Any(s=>!s.Alive)){CheckHost();return;}
                foreach(var s in surfaces.Values.Concat(looseIcons.Values)){
                    s.Content?.InvalidateVisual();
                }
            }
            // Clicking exposed wallpaper does not imply other windows are minimized.
            bool wrongLayer=!Surface.InDesktopBand(host);
            bool fix=recover||wrongLayer||surfaces.Values.Any(c=>!c.OnScreen||c.Pinned) ||
                 looseIcons.Values.Any(c=>!c.OnScreen||c.Pinned) ||
                 (drawer!=null&&(!drawer.OnScreen||drawer.Pinned));
            if(!fix)return;
            foreach(var s in looseIcons.Values)s.Front();
            foreach(var card in research)card.Front();
            countdownSurface?.Front();
            RaiseBoard();
            if(drawer!=null)drawer.Front();
        }catch{ScheduleBoard();}
    }
    void TearDown(){
        DropResearch();
        EndBox(true);
        StopDropBridge();
        ClearDrag();
        foreach(var file in looseIcons.Values)try{file.Dispose();}catch{}
        looseIcons.Clear();
        if(drawer!=null){try{drawer.Dispose();}catch{}drawer=null;}
        foreach(var x in surfaces.Values)try{x.Dispose();}catch{}
        surfaces.Clear();host=IntPtr.Zero;
    }
    internal List<SectionData> Sections(){
        var all=new List<SectionData>();
        var pinned=P.Stars.Select(path=>Data.Items.Find(i=>String.Equals(i.PathName,path,StringComparison.OrdinalIgnoreCase))).Where(x=>x!=null).ToList();
        all.Add(new SectionData{Key="star",Title="本周在做",Tone="#FFCF73",Files=pinned});
        int i=0;
        if(P.ByType){
            foreach(var k in Catalog.Types){
                var matches=Data.Items.Where(x=>x.Kind==k).ToList();
                if(matches.Count>0)all.Add(new SectionData{Key="t_"+k,Title=k,Tone=hues[i++%7],Files=matches});
            }
        } else {
            foreach(var r in P.Groups){
                all.Add(new SectionData{Key="p_"+r.Id,Title=r.Name,Tone=hues[ColorIndex(r.Id,i++)],Rule=r,
                    Files=Data.Items.Where(x=>x.Group==r.Id).ToList()});
            }
            all.Add(new SectionData{Key="p_inbox",Title="待整理",Tone=hues[7],Files=Data.Items.Where(x=>x.Group=="inbox").ToList()});
        }
        all.Add(new SectionData{Key="bar",Title="分区工具",Tone=aqua,Files=new List<Item>()});
        return all;
    }
    static double Clamp(double d,double min,double max){return Double.IsNaN(d)||Double.IsInfinity(d)?min:Math.Max(min,Math.Min(d,Math.Max(min,max)));}
    internal static Rect ClampBox(Rect area,Rect box,double padding){
        return new Rect(Clamp(box.Left,area.Left+padding,area.Right-box.Width-padding),Clamp(box.Top,area.Top+padding,area.Bottom-box.Height-padding),box.Width,box.Height);
    }
    internal double cardFactor=1;
    // Preserve a single column on shorter screens if the standard layout fits.
    internal static double CardFactor(Rect area,double zoom,Options opt,int count){
        if(!opt.DesktopOnly||opt.CardPercent==100)return 1;
        double h=area.Height/zoom,w=area.Width/zoom;
        if(h<800||w<900)return 1;
        foreach(double f in new[]{1.35,1.2}){
            if(f*100>opt.CardPercent+.01)continue;
            double available=area.Height-2*Math.Round(16*zoom);
            double gap=Math.Round(8*zoom*f);
            if(Math.Min(count,10)*(Math.Round(58*zoom*f)+gap)-gap<=available)return f;
        }
        return 1;
    }
    internal static Dictionary<string,Rect> Positions(List<SectionData> sections,Options opt,Rect area,double zoom){
        var result=new Dictionary<string,Rect>();
        bool small=area.Height/zoom<540;
        double unit=zoom*CardFactor(area,zoom,opt,sections.Count);
        double edge=Math.Round((small?7:16)*zoom), gap=Math.Round((small?4:8)*unit);
        double h=Math.Round((small?44:area.Height/zoom<800?52:58)*unit);
        double w=Math.Round((area.Width/zoom<1450?209:235)*unit);
        int n=Math.Max(1,(int)((area.Height-2*edge+gap)/(h+gap)));
        int cols=Math.Max(1,(int)((area.Width-2*edge+gap)/(w+gap)));
        // Reserve the work area's bottom-right corner before placing any card.
        // A previous version also saved a draggable toolbar in Positions.
        var headers=sections.Where(s=>!s.Tools).ToList();
        bool docked=headers.Count!=sections.Count;
        double barHeight=Math.Round(41*unit),barTop=area.Bottom-edge-barHeight;
        if(docked)result["bar"]=new Rect(area.Right-edge-w,barTop,w,barHeight);
        var slots=new List<Rect>();
        for(int x=0;x<cols;x++)for(int y=0;y<n;y++){
            double top=area.Top+edge+y*(h+gap);
            if(docked&&x==0&&top+h+gap>barTop)break;
            slots.Add(new Rect(area.Right-edge-w-x*(w+gap),top,w,h));
        }
        var used=new bool[slots.Count];
        int spare=Math.Max(0,slots.Count-headers.Count);
        foreach(var sec in headers){
            Location pos;
            if(opt.Positions.TryGetValue((opt.ByType?"type/":"group/")+sec.Key,out pos)&&pos!=null){
                Rect box=ClampBox(area,new Rect(area.X+pos.X*(area.Width-w),area.Y+pos.Y*(area.Height-h),w,h),3*zoom);
                if(result.Values.Any(a=>a.IntersectsWith(box)))continue;
                // A saved card may straddle several slots after a DPI change.
                // Only reuse it when the remaining cards will still fit.
                int blocked=0;
                for(int i=0;i<slots.Count;i++)if(!used[i]&&box.IntersectsWith(slots[i]))blocked++;
                if(blocked>spare+1)continue;
                for(int i=0;i<slots.Count;i++)if(box.IntersectsWith(slots[i]))used[i]=true;
                spare+=1-blocked;
                result.Add(sec.Key,box);
            }
        }
        for(int i=0;i<headers.Count;i++){
            var sec=headers[i];
            if(result.ContainsKey(sec.Key))continue;
            int target=i<used.Length&&!used[i]?i:Array.IndexOf(used,false);
            if(target<0)break;
            used[target]=true;
            result.Add(sec.Key,slots[target]);
        }
        return result;
    }
    internal void RefreshBoard(){
        if(ending||!boardEnabled||!ready||dragging)return;
        try {
            IntPtr h=P.DesktopOnly?NativeDesk.FindHost():IntPtr.Zero;
            if(P.DesktopOnly && h==IntPtr.Zero)throw new InvalidOperationException("Windows 桌面暂时不可用");
            if(h!=host||surfaces.Values.Any(s=>!s.Alive)){TearDown();host=h;}
            scale=NativeDesk.FloatingScale();work=NativeDesk.Work();
            groups=Sections();
            cardFactor=CardFactor(work,scale,P,groups.Count);
            if(Strips)cardFactor=1;
            var pos=Strips?StripBoxes():TileMode?CurrentTilePositions():Positions(groups,P,work,scale);
            foreach(var obsolete in surfaces.Keys.Where(k=>!pos.ContainsKey(k)).ToArray()){surfaces[obsolete].Dispose();surfaces.Remove(obsolete);}
            if(TileMode){opened=null;pageIndex=0;}
            else if(opened!=null&&!pos.ContainsKey(opened))Collapse();
            foreach(var sec in groups){
                if(!pos.ContainsKey(sec.Key))continue;
                Surface surf;
                if(!surfaces.TryGetValue(sec.Key,out surf)){surf=new Surface(host,sec.Tools?"Controls":"Stack");surfaces.Add(sec.Key,surf);}
                if(TileMode){
                    // Resolve the space for independent desktop icons before creating
                    // file buttons. Each tile is rendered only once with the final list.
                    if(surf.Bounds!=pos[sec.Key])surf.Position(pos[sec.Key],false);
                }else{
                    surf.OnWheel=null;
                    surf.Show(sec.Tools?CreateToolbar(sec,surf):CreateHeader(sec,surf),pos[sec.Key]);
                }
            }
            ResearchLayout();
            RefreshLoose();
            if(looseIcons.Count!=0)foreach(var sec in groups){
                if(!sec.Tools&&sec.Files.RemoveAll(item=>looseIcons.ContainsKey(item.PathName))>0&&!TileMode)UpdateHeading(sec.Key);
            }
            if(TileMode){
                foreach(var section in TileOrder())RenderTile(section);
            }else if(opened!=null)DrawDrawer(false);
            if(W.IsVisible)AvoidCoveringCards();
            reported=false;
            if(resumePending)Later(ResumeAfterCards);
        }catch(Exception ex){
            TearDown();
            if(test)throw;
            if(loginStartup&&startupTicks>0)return;
            if(!reported){reported=true;ShowPanel();Note("分区暂时无法显示，正在重试。"+ex.Message);}
        }
    }
    internal void Collapse(){
        string prev=opened;opened=null;pageIndex=0;
        if(drawer!=null){var d=drawer;drawer=null;try{d.Dispose();}catch{}}
        UpdateHeading(prev);
    }
    void UpdateHeading(string id){
        if(id==null||TileMode)return;
        var sec=groups.Find(g=>g.Key==id);Surface surf;
        if(sec!=null&&surfaces.TryGetValue(id,out surf)&&surf.Alive)
            surf.Show(CreateHeader(sec,surf),surf.Bounds);
    }
    internal void ToggleGroup(string key){
        if(!surfaces.ContainsKey(key)||key=="bar")return;
        if(TileMode){FoldTile(key,!TileFolded(P,key));return;}
        if(opened==key){Collapse();return;}
        string prev=opened;opened=key;pageIndex=0;
        UpdateHeading(prev);UpdateHeading(key);
        DrawDrawer(true);
    }
    internal void TurnPage(int delta) {
        var sec=groups.FirstOrDefault(g=>g.Key==opened);
        if(sec==null)return;
        int total=sec.Fav&&sec.Files.Count==0?Data.Items.Count:sec.Files.Count;
        int next=Math.Max(0,Math.Min((Math.Max(total,1)-1)/perPage,pageIndex+delta));
        if(next!=pageIndex){pageIndex=next;DrawDrawer(false);}
    }
    internal static Rect DrawerBounds(Rect area,Rect origin,double zoom,int count,out int cols,out int rowsN){
        double left=origin.Left-area.Left,right=area.Right-origin.Right;
        double gap=Math.Round(9*zoom), edge=10*zoom;
        bool side=left>=right;
        double room=Math.Max(left,right)-gap-edge;
        cols=Math.Min(Math.Max(count,3),Math.Max(2,Math.Min(4,(int)((room/zoom-18)/106))));
        int maxRows=Math.Max(1,Math.Min(3,(int)((area.Height/zoom-108)/106)));
        rowsN=Math.Max(1,Math.Min(maxRows,(count+cols-1)/cols));
        double w=Math.Round(Math.Min(Math.Max(room,208*zoom),(cols*110+22)*zoom));
        double h=Math.Round((count==0?161:rowsN*105+92)*zoom);
        double x=side?origin.Left-w-gap:origin.Right+gap;
        return ClampBox(area,new Rect(x,origin.Top,w,h),edge);
    }
    void DrawDrawer(bool animate){
        if(opened==null)return;
        var sec=groups.FirstOrDefault(g=>g.Key==opened);
        if(sec==null||!surfaces.ContainsKey(sec.Key)){Collapse();return;}
        bool pick=sec.Fav&&sec.Files.Count==0;
        var list=pick?Data.Items:sec.Files;
        int columns,rowsCount;
        var header=surfaces[sec.Key].Bounds;
        Rect rect=DrawerBounds(work,header,scale,list.Count,out columns,out rowsCount);
        perPage=columns*rowsCount;
        int pages=Math.Max(1,(list.Count+perPage-1)/perPage);
        pageIndex=Math.Max(0,Math.Min(pages-1,pageIndex));
        if(drawer==null||!drawer.Alive){if(drawer!=null)drawer.Dispose();drawer=new Surface(host,"Expanded");}
        var ui=CreateDrawer(sec,list,columns,rowsCount,pages,pick);
        drawer.Show(ui,rect);
        DrawerInput(drawer,pick);
        if(animate&&SystemParameters.ClientAreaAnimation){
            ui.BeginAnimation(UIElement.OpacityProperty,new System.Windows.Media.Animation.DoubleAnimation(.45,1,TimeSpan.FromMilliseconds(125)));
        }
    }
    void SwitchBoard(){
        Collapse();P.ByType=!P.ByType;tilePages.Clear();tileOrder.Clear();Commit();
    }
    internal void ResetPositions(){
        if(TileMode){AutoTile();return;}
        Collapse();foreach(var k in P.Positions.Keys.Where(n=>n.StartsWith(P.ByType?"type/":"group/",StringComparison.Ordinal)).ToArray())P.Positions.Remove(k);
        Commit();
    }
    void DragHandler(FrameworkElement control,SectionData sec,Surface surf,Action click){
        if(test && surf==null)return; // Offscreen previews have no native input surface.
        bool hold=false,started=false;
        Point start=new Point();Rect before=new Rect();
        Action<Point> press=pt=>{
            start=pt;before=surf.Bounds;hold=true;started=false;
        };
        Action<Point> drag=pt=>{
            if(!hold||P.Locked)return;
            var offset=pt-start;
            if(!started&&Math.Abs(offset.X)+Math.Abs(offset.Y)<5*scale)return;
            if(!started){
                started=true;dragging=true;
                if(drawer!=null){drawer.Dispose();drawer=null;}
                if(opened!=sec.Key){string prev=opened;opened=null;UpdateHeading(prev);}
                opened=null;
            }
            var next=before;next.Offset(offset);
            surf.Position(ClampBox(work,next,3*scale),true);
        };
        Action<bool> finish=activate=>{
            if(!hold)return;hold=false;
            if(control.IsMouseCaptured)control.ReleaseMouseCapture();
            if(started){
                dragging=false;started=false;var b=surf.Bounds;
                if(surfaces.Values.Any(z=>z!=surf && Rect.Intersect(z.Bounds,b).Width>4*scale && Rect.Intersect(z.Bounds,b).Height>4*scale)){
                    surf.Position(before,true);
                }else{
                    P.Positions[(P.ByType?"type/":"group/")+sec.Key]=new Location{X=(b.X-work.X)/Math.Max(1,work.Width-b.Width),Y=(b.Y-work.Y)/Math.Max(1,work.Height-b.Height)};
                    Commit();
                }
                ScheduleBoard();
            }else if(activate && click!=null)Later(click);
        };
        Button action=null;
        surf.OnPress=pt=>{
            action=sec.Tools?AtButton(surf,pt):null;
            if(!sec.Tools)press(pt);
        };
        surf.OnDrag=pt=>{if(!sec.Tools)drag(pt);};
        surf.OnRelease=ok=>{
            Button b=action;action=null;
            if(b==null)finish(ok);
            else if(ok&&b==AtButton(surf,surf.LastPoint))InvokeControl(b);
        };
        surf.OnRight=pt=>Later(()=>PopupAt(BoardMenu(sec.Tools?null:sec),surf.Content));
    }
    static Button AtButton(Surface surf,Point screen){
        var rel=new Point((screen.X-surf.Bounds.X)/surf.Scale,(screen.Y-surf.Bounds.Y)/surf.Scale);
        if(surf.Content==null)return null;
        var n=surf.Content.InputHitTest(rel) as DependencyObject;
        while(n!=null&&n!=surf.Content){
            if(n is Button)return (Button)n;
            var child=n as FrameworkContentElement;
            n=child==null?VisualTreeHelper.GetParent(n):child.Parent;
        }
        return null;
    }
    void InvokeControl(Button button){
        if(button!=null && button.IsEnabled)Later(()=>{if(button.IsVisible)button.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));});
    }
    void PopupAt(ContextMenu menu,FrameworkElement anchor){
        if(anchor==null || !anchor.IsVisible)return;
        menu.PlacementTarget=anchor;menu.Placement=System.Windows.Controls.Primitives.PlacementMode.MousePoint;
        menu.IsOpen=true;
    }
    void DrawerInput(Surface surf,bool choose){
        Button press=null,last=null;int ticks=0;
        Point start=new Point();
        surf.OnWheel=delta=>{if(delta!=0&&(!dragging||dragItem!=null))Later(()=>TurnPage(delta<0?1:-1));};
        surf.OnPress=pt=>{start=pt;press=AtButton(surf,pt);if(press?.Tag is Item)WatchFilePress(surf);};
        surf.OnDrag=pt=>{if(press?.Tag is Item item)DragFile(item,start,pt,surf);else if(dragItem!=null)DragFile(dragItem,pt,pt,surf);};
        surf.OnRelease=ok=>{
            Button b=press;press=null;
            if(dragItem!=null){last=null;FinishFileDrag(surf.LastPoint,ok);return;}
            if(!ok||b==null||b!=AtButton(surf,surf.LastPoint)||!b.IsEnabled)return;
            var item=b.Tag as Item;
            if(item==null||choose){last=null;InvokeControl(b);return;}
            int time=Environment.TickCount;
            if(last==b && unchecked((uint)(time-ticks))<=(uint)Forms.SystemInformation.DoubleClickTime){
                last=null;
                Later(()=>{Collapse();OpenPath(item.PathName,false);});
            } else {
                if(last!=null)last.Background=Brushes.Transparent;
                last=b;ticks=time;b.Background=Ink("#362480FF");
            }
        };
        surf.OnRight=pt=>{
            var b=AtButton(surf,pt);
            var item=b?.Tag as Item;
            if(item!=null)Later(()=>{var menu=NewMenu();Populate(menu,item);PopupAt(menu,b);});
        };
    }
 }
}
