using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Threading;

namespace DeskStacks {
 // Compiled only by -TileCheck. Own windows, isolated files and a simulated
 // icon switch. No global input, real desktop files, hotkeys or tray icon.
 internal static class TileCheck {
    internal sealed class Fake:IIconSwitch,IStandby {
        public bool State;
        public bool? Hidden(){return State;}
        public bool Set(bool b){State=b;return true;}
        public bool Arm(){return true;}
        public void Disarm(){}
        public void Dispose(){}
    }
    [DllImport("user32.dll")]static extern bool PostMessage(IntPtr hwnd,int msg,IntPtr wp,IntPtr lp);
    static int count;
    internal static void Check(bool ok,string label){
        if(!ok)throw new InvalidOperationException("FAIL  "+label);
        Console.WriteLine("PASS  "+label);count++;
    }
    internal static void Pump(int ms=180){
        var frame=new DispatcherFrame();
        var timer=new DispatcherTimer(DispatcherPriority.ContextIdle){Interval=TimeSpan.FromMilliseconds(ms)};
        timer.Tick+=(s,e)=>{timer.Stop();frame.Continue=false;};
        timer.Start();Dispatcher.PushFrame(frame);
    }
    internal static bool Fits(IEnumerable<Rect> boxes,Rect area){
        var a=boxes.ToArray();
        for(int i=0;i<a.Length;i++){
            if(a[i].Width<=0||a[i].Height<=0||!area.Contains(a[i]))return false;
            for(int j=0;j<i;j++){
                var intersection=Rect.Intersect(a[i],a[j]);
                if(intersection.Width>0&&intersection.Height>0)return false;
            }
        }
        return true;
    }
    internal static bool Same(Rect a,Rect b){
        return Math.Abs(a.X-b.X)<=1&&Math.Abs(a.Y-b.Y)<=1&&
               Math.Abs(a.Width-b.Width)<=1&&Math.Abs(a.Height-b.Height)<=1;
    }
    internal static Point Center(Rect box)=>new Point(box.Left+box.Width/2,box.Top+box.Height/2);
    internal static Point Center(Button b)=>b.PointToScreen(new Point(b.ActualWidth/2,b.ActualHeight/2));
    static IEnumerable<Button> Buttons(DependencyObject node){
        var button=node as Button;
        if(button!=null&&button.IsVisible&&button.ActualWidth>0&&button.ActualHeight>0){
            yield return button;yield break;
        }
        for(int i=0;i<VisualTreeHelper.GetChildrenCount(node);i++)
            foreach(var child in Buttons(VisualTreeHelper.GetChild(node,i)))yield return child;
    }
    internal static Button[] Entries(Surface surface){
        surface.Content.UpdateLayout();
        return Buttons(surface.Content).Where(b=>b.Tag is Item).ToArray();
    }
    internal static string PathOf(Button b)=>((Item)b.Tag).PathName;
    internal static bool Grid(Surface surface,int n,int columns,int rows){
        var buttons=Entries(surface);
        var points=buttons.Select(b=>Center(b)).ToList();
        int Bands(IEnumerable<double> values){
            int total=0;double last=double.NegativeInfinity;
            foreach(double v in values.OrderBy(x=>x))if(v-last>4){last=v;total++;}
            return total;
        }
        return buttons.Length==n&&buttons.Select(PathOf).Distinct().Count()==n&&
            points.All(pt=>pt.X>=surface.Bounds.Left&&pt.X<=surface.Bounds.Right)&&Bands(points.Select(pt=>pt.X))==columns&&
            Bands(points.Select(pt=>pt.Y))==rows;
    }
    static Image Graphic(DependencyObject root){
        var image=root as Image;
        if(image!=null)return image;
        for(int i=0;i<VisualTreeHelper.GetChildrenCount(root);i++){
            var found=Graphic(VisualTreeHelper.GetChild(root,i));
            if(found!=null)return found;
        }
        return null;
    }
    // Capture the rendered first page once. Do not recalculate the reference
    // from the layout code or from a resized tile on a subsequent page.
    internal static Func<Surface,bool> MeasureGrid(Surface reference){
        var buttons=Entries(reference);
        var first=buttons.First();
        var graphic=Graphic(first);
        Check(graphic!=null&&graphic.ActualWidth>0&&graphic.ActualHeight>0,"rendered file graphic is visible");
        var cell=first.RenderSize;
        var icon=graphic.RenderSize;
        var origin=first.TranslatePoint(new Point(),reference.Content);
        double tolerance=1/reference.Scale+.01;
        var offsets=buttons.Select(b=>b.TranslatePoint(new Point(),reference.Content)-origin).ToArray();
        double dx=offsets.Where(d=>d.X>tolerance).Select(d=>d.X).DefaultIfEmpty(cell.Width).Min();
        double dy=offsets.Where(d=>d.Y>tolerance).Select(d=>d.Y).DefaultIfEmpty(cell.Height).Min();
        double header=Panel.TileHeader(reference.Scale)/reference.Scale;
        Check(origin.X>=0&&origin.X<dx/4&&origin.Y>=header-tolerance&&origin.Y<header+dy/4&&
            dx+tolerance>=cell.Width&&dy+tolerance>=cell.Height,
            "file grid starts at the upper left below the title, without overlap");
        Console.WriteLine("DIP button="+cell+" image="+icon+" pitch="+dx+" x "+dy+" origin="+origin);
        bool Near(double a,double b)=>Math.Abs(a-b)<=tolerance;
        bool EqualSize(Size a,Size b)=>Near(a.Width,b.Width)&&Near(a.Height,b.Height);
        return surface=>{
            var files=Entries(surface);
            if(files.Length==0)return false;
            var points=files.Select(b=>b.TranslatePoint(new Point(),surface.Content)).ToArray();
            int columns=points.Count(pt=>Near(pt.Y,origin.Y));
            if(columns==0)return false;
            for(int i=0;i<files.Length;i++){
                var image=Graphic(files[i]);
                if(image==null||!EqualSize(image.RenderSize,icon)||!EqualSize(files[i].RenderSize,cell)||
                    !Near(points[i].X,origin.X+i%columns*dx)||!Near(points[i].Y,origin.Y+i/columns*dy)||
                    points[i].X+cell.Width>surface.Content.ActualWidth+tolerance||
                    points[i].Y+cell.Height>surface.Viewport.ExtentHeight+header+tolerance+3)return false;
            }
            return true;
        };
    }
    static void Send(Surface surface,int msg,int key,Point screen,bool client=true){
        int x=(int)Math.Round(screen.X-(client?surface.Bounds.Left:0));
        int y=(int)Math.Round(screen.Y-(client?surface.Bounds.Top:0));
        if(!surface.Alive||!PostMessage(surface.Hwnd,msg,new IntPtr(key),new IntPtr((y<<16)|(x&65535))))
            throw new InvalidOperationException("Cannot send a message to the test surface");
    }
    internal static void Drag(Surface surface,Point start,Point end,bool cancel=false){
        Send(surface,0x201,1,start);
        Send(surface,0x200,1,end);
        Pump(90);
        // A title drag has moved the window: recompute client coordinates.
        Send(surface,cancel?0x1f:0x202,0,end);
        Pump(230);
    }
    internal static void Wheel(Surface surface,int ticks){
        Send(surface,0x20A,(ticks*120)<<16,Center(surface.Bounds),false);
        Pump();
    }
    internal static void ClickAutoTile(Surface bar,string name="一键平铺"){
        bar.Content.UpdateLayout();
        var buttons=Buttons(bar.Content).Where(b=>AutomationProperties.GetName(b)==name).ToArray();
        Check(buttons.Length==1&&bar.Bounds.Contains(Center(buttons[0])),
            "one visible toolbar action: "+name);
        var point=Center(buttons[0]);
        Send(bar,0x201,1,point);
        Send(bar,0x202,0,point);
        Pump(260);
    }
    [STAThread]public static int Main(){
        var app=new Application{ShutdownMode=ShutdownMode.OnExplicitShutdown};
        try{
            Panel.ExerciseTiles();
            Console.WriteLine("PASSED "+count);return 0;
        }catch(Exception ex){Console.Error.WriteLine(ex);return 1;}
        finally{app.Shutdown();}
    }
 }

 public partial class Panel {
    // A synthetic sky over a dark ground. Exercise the actual WPF Loaded,
    // scroll and move paths rather than calling the contrast routine directly.
    void TestGlassInk(){
        var prev=wallpaper;bool use=UseWallpaper;
        try{
            var pixels=Enumerable.Range(0,144).Select(y=>y<36?unchecked((int)0xFFF0F7FF):unchecked((int)0xFF092138)).ToArray();
            double sw=SystemParameters.PrimaryScreenWidth,sh=SystemParameters.PrimaryScreenHeight;
            int w=(int)Math.Round(144*sw/sh);
            var rgb=pixels.SelectMany(c=>Enumerable.Repeat(c,w)).ToArray();
            wallpaper=System.Windows.Media.Imaging.BitmapSource.Create(w,144,96,96,PixelFormats.Bgra32,null,rgb,w*4);
            wallpaper.Freeze();UseWallpaper=true;
            using(var testCard=new Surface(host,"InkCheck")){
                var stack=new StackPanel();
                double row=sh*.16;
                var labels=Enumerable.Range(0,6).Select(i=>new TextBlock{
                    Text="对比度测试 "+i,Foreground=Brushes.Black,VerticalAlignment=VerticalAlignment.Center}).ToArray();
                foreach(var label in labels)stack.Children.Add(new Border{Child=label,Height=row});
                var viewer=new ScrollViewer{Content=stack,CanContentScroll=false,VerticalScrollBarVisibility=ScrollBarVisibility.Hidden};
                var root=new Grid();root.Children.Add(viewer);
                WatchInk(root,90,true);
                var top=new Rect(120*scale,.04*sh*scale,155*scale,3*row*scale);
                testCard.Show(root,top);TileCheck.Pump();
                bool White(int i)=>((SolidColorBrush)labels[i].Foreground).Color.R>220;
                TileCheck.Check(!White(0)&&White(2),"glass text adapts to both light and dark wallpaper on load");
                viewer.ScrollToVerticalOffset(2*row);TileCheck.Pump();
                TileCheck.Check(!White(2)&&White(4),"file text follows background after scrolling");
                testCard.Position(new Rect(top.X,.40*sh*scale,top.Width,top.Height),false);TileCheck.Pump();
                TileCheck.Check(White(2),"window movement updates the text contrast");
                testCard.Position(top,false);TileCheck.Pump();
                TileCheck.Check(!White(2),"restores original text color on return");
                RefreshInk(root,new Point(120,sh*.04),sw,sh,0,true);
                TileCheck.Check(!White(4),"opaque glass uses dark ink");
                RefreshInk(root,new Point(120,sh*.04),sw,sh,100,true);
                TileCheck.Check(!White(2)&&White(4),"full transparency still adapts the foreground");
            }
        }finally{wallpaper=prev;UseWallpaper=use;inkBitmap=null;inkPixels=null;}
    }
    static void CheckSleepRead(string root){
        var path=Path.Combine(root,"SyntheticSleep");Directory.CreateDirectory(path);
        var today=new DateTime(2027,1,1);
        void Save(string fields)=>File.WriteAllText(Path.Combine(path,"evening.json"),fields.Replace('\'','"'));
        SleepData Read()=>SleepData.Read(path,today);
        TileCheck.Check(Read()==null,"missing health source stays empty");
        Save("{'partial':true,'lastComplete':'2027-01-01 00:15','daily':[{'date':'2027-01-01'},{'date':'2026-12-30','sleep':380,'nap':0,'steps':0},{'date':'2026-12-31','sleep':420,'nap':25,'avg':72,'rest':61,'spo2':97},{'date':'2026-12-28','sleep':0,'nap':8,'spo2':102},{'date':'2026-12-27','sleep':400,'nap':450},{'date':'2027-01-02','sleep':510}]}");
        var data=Read();
        TileCheck.Check(data.partial&&data.synced=="2027-01-01 00:15","report time and partial status kept");
        TileCheck.Check(data.days.Length==15&&data.days[14].sleep==null&&data.days[13].sleep==420&&data.days[13].nap==25&&data.days[13].avg==72,"wake-day indexing across year-end with blank today and future excluded");
        TileCheck.Check(data.days[10].sleep==null&&data.days[10].nap==null&&data.days[10].spo2==null&&data.days[9].nap==null,"invalid values and inconsistent nap omitted");
        TileCheck.Check(data.days[12].nap==0&&data.days[12].steps==0&&data.days[11].steps==null,"zero and missing health readings distinguished");
        TileCheck.Check(AverageSleep(data.days.Skip(7).Take(7).ToArray())==400&&AverageSleep(data.days.Take(7).ToArray())==null,"missing days excluded from mean and naps not added again");
        TileCheck.Check(Duration(0)=="0 分"&&Duration(435)=="7 小时 15 分"&&Duration(null)=="—","duration formats");
        Save("{'daily':[]}");
        TileCheck.Check(Read()==null,"empty record list unavailable");
        Save("{'daily':[");
        TileCheck.Check(Read()==null,"torn summary not displayed");
        Save("{'daily':[{'date':'2027-01-01','sleep':444}]}");
        var latest=Read();
        TileCheck.Check(latest.days[14].sleep==444&&latest.synced=="","new day available without previous date");
        File.WriteAllText(Path.Combine(path,"no-evening"),"off");
        TileCheck.Check(Read()==null,"disabled evening digest never read");
    }
    static void CheckResearchRead(string root){
        var tone=new SurfaceTone{original=DCol("#D8F5F3FF"),mode=1};
        var steps=Enumerable.Range(0,101).ToArray();
        TileCheck.Check(steps.All(t=>Math.Abs(TintMixFor(t)-(100-t)/100d)<.00001),"linear background alpha at all 101 slider stops");
        TileCheck.Check(steps.Take(100).All(t=>tone.Shade(t,true,.75).A>=tone.Shade(t+1,true,.75).A),"reading tint never increases with transparency");
        TileCheck.Check(tone.Shade(100,true,.75).A==0&&tone.Shade(80,true,.75).A<128,"no permanent opaque overlay");
        TileCheck.Check(EdgeOpacity(95)==1&&EdgeOpacity(100)==0&&EdgeOpacity(99)>0&&EdgeOpacity(99)<EdgeOpacity(97),"continuous light and lens fade");
        TileCheck.Check(LensStyle.For(0).Refract<LensStyle.For(1).Refract&&LensStyle.For(1).Refract<LensStyle.For(2).Refract,"three adjustable refraction levels");
        var dir=Path.Combine(root,"Research");
        Directory.CreateDirectory(dir);
        var today=new DateTime(2026,12,31);
        ResearchData Read()=>ResearchData.Read(dir,today);
        void Write(string module,string rows)=>File.WriteAllText(Path.Combine(dir,module+".json"),rows.Replace('\'','"'));
        TileCheck.Check(!Read().pending.HasValue,"empty library does not claim zero tasks");
        Write("timeLogs","[{'date':'2026-12-25','minutes':20,'source':'pomodoro'},{'date':'2026-12-31','category':'Writing','minutes':50,'source':'pomodoro'},{'date':'2026-12-31','minutes':30,'source':'manual'},{'date':'2027-01-01','minutes':45,'source':'pomodoro'},{'date':'2026-12-31','minutes':-10,'source':'pomodoro'}]");
        var recent=ResearchData.Read(dir,today,new HashSet<string>{"week","time"});
        TileCheck.Check(recent.focusWeek.SequenceEqual(new[]{20,0,0,0,0,0,50})&&recent.focusSessions==2,"seven local dates exclude future, manual and negative minutes from focus");
        TileCheck.Check(recent.recorded==80&&recent.topCategory=="Writing"&&recent.topMinutes==50,"daily time combines manual and focus minutes");
        TileCheck.Check(ResearchData.Read(dir,today,new HashSet<string>{"week"}).topCategory==null,"category stays private when not selected");
        Write("tasks","[{'dueDate':'2026-12-30'},{'dueDate':'2026-12-31'},{'dueDate':'2027-01-30'},{'dueDate':'2027-01-31'},{'dueDate':'2026-11-01','status':'done'},{'startDate':'2027-01-05'},{'dueDate':'2026-12-32'}]");
        var d=Read();
        TileCheck.Check(d.pending==6&&d.overdue==1&&d.nextDays==0&&d.due30==2,"calendar cutoff, undated, completed and year-end tasks");
        Write("submissions","[{'stage':'under_review','submittedAt':'2026-12-25'},{'stage':'submitted','submittedAt':'2026-12-21'},{'stage':'submitted','submittedAt':'2027-01-01'},{'stage':'drafting'},{'stage':'ready'},{'stage':'accepted'},{'stage':'rejected'},{'stage':'minor_revision','deadline':'2027-01-20'},{'stage':'major_revision','deadline':'2026-12-30'}]");
        d=Read();
        TileCheck.Check(d.papers==9&&d.external==1&&d.inReview==3&&d.writing==1&&d.ready==1&&d.accepted==1&&d.revising==2,"five distinct submission stages and archived rejection");
        TileCheck.Check(d.oldestDays==10&&d.revisionDueDays==-1,"oldest active submission and overdue revision");
        Write("revisions","[{'paperId':'a','round':2,'entries':[{'reviewer':'A','comment':'c','response':'r','mode':'explained','done':true},{'done':true,'mode':'revised','reviewer':'B','comment':'c','response':'r','location':' '} ]},{'paperId':'a','round':1,'entries':[{}]},{'paperId':'b','round':1,'entries':[{'reviewer':'C','comment':'c','response':'r','done':true,'location':'p1','change':'m'}]}]");
        d=Read();
        TileCheck.Check(d.comments==3&&d.resolved==2,"latest rounds, explained-only replies and missing revisions");
        Write("pmProjects","[{'notes':[{},{}]},{}]");
        Write("achievements","[{'type':'project'},{'type':'journal'},{'type':'award'},{'type':'other'}]");
        d=Read();
        TileCheck.Check(d.projects==2&&d.notes==2&&d.achievements==4&&d.journals==1&&d.awards==1&&d.projectAwards==1,"archives and project records remain separate");
        var only=ResearchData.Read(dir,today,new HashSet<string>{"papers"});
        TileCheck.Check(only.papers==9&&!only.projects.HasValue&&!only.pending.HasValue&&!only.comments.HasValue,"only chosen collections are loaded");
        Write("tasks","[null]");
        Write("achievements","[");
        Write("submissions","[]");
        d=Read();
        TileCheck.Check(d.pending==null&&d.achievements==null&&d.projects==2&&d.papers==0&&d.oldestDays==null,"unreadable modules are isolated and empty records clear ages");
        var app=Path.Combine(root,"Workbench");
        Directory.CreateDirectory(Path.Combine(app,"resources"));
        File.WriteAllText(Path.Combine(app,"resources","portable.flag"),"");
        Directory.CreateDirectory(Path.Combine(app,"Profile"));
        File.WriteAllText(Path.Combine(app,"Profile","data-dir.txt"),dir);
        TileCheck.Check(ProfileData(Path.Combine(app,"Profile"))==dir,"workbench custom data directory");
        var prefs=new LensOptions{picks=new List<string>{"rpm1"},overview=true,overviewItems=new List<string>{"reviews","dates"}};
        var serializer=new System.Web.Script.Serialization.JavaScriptSerializer();
        var saved=serializer.Deserialize<LensOptions>(serializer.Serialize(prefs));
        TileCheck.Check(saved.overview==true&&saved.overviewItems.SequenceEqual(prefs.overviewItems)&&saved.picks.Single()=="rpm1","overview and sensor preferences round trip independently");
    }
    static void CheckCountdowns(){
        var now=new DateTime(2028,2,29,23,59,50);
        var day=now.Date;
        TileCheck.Check(CountdownDate("2028-02-29")==day&&CountdownDate("2028年2月29日")==day&&
            CountdownDate(" 2028/2/29 ")==day&&CountdownDate("2027-02-29")==null&&CountdownDate(null)==null,
            "countdown parses local date input and rejects invalid leap days");
        TileCheck.Check(CountdownLabel(day,now)=="今天"&&CountdownLabel(now.AddSeconds(15),now)=="还有 1 天"&&
            CountdownLabel(day.AddDays(-2),now)=="已过 2 天","countdown changes at calendar midnight");
        CountdownItem Item(int delta)=>new CountdownItem{title="日期 "+delta,date=IsoDay(day.AddDays(delta))};
        var today=Item(0);var near=Item(1);var later=Item(5);var past=Item(-1);var older=Item(-3);
        var broken=new CountdownItem{title="修正日期",date="2028-02-30"};
        var rows=OrderedCountdowns(new[]{older,later,broken,near,null,past,today},now);
        TileCheck.Check(rows.SequenceEqual(new[]{today,near,later,past,older,broken})&&
            OrderedCountdowns(null,now).Count==0,"countdown prioritizes today and upcoming dates before expired and invalid entries");
        var previous=Item(1);
        TileCheck.Check(FindCountdown(rows,previous,previous.title,previous.date)==1&&
            FindCountdown(rows,previous,"已改名",previous.date)<0,"countdown edits find the same entry after reload without relying on its index");
        rows.Add(Item(1));
        TileCheck.Check(FindCountdown(rows,previous,previous.title,previous.date)<0&&
            FindCountdown(rows,near,near.title,near.date)==1,"ambiguous edits cannot overwrite a second countdown");

        var defaults=LensOptions.FirstDates(new DateTime(2027,7,31));
        TileCheck.Check(defaults.Select(x=>x.date).SequenceEqual(new[]{"2027-07-31","2027-08-02","2027-08-31"})&&
            LensOptions.FirstDates(new DateTime(2027,12,31)).Select(x=>x.date).SequenceEqual(new[]{"2028-01-01","2028-01-03","2027-12-31"}),
            "first countdown dates avoid duplicate month-end dates and wrap across years");
        var serializer=new System.Web.Script.Serialization.JavaScriptSerializer();
        var prefs=serializer.Deserialize<LensOptions>("{\"upcomingDays\":-5,\"overviewItems\":[\"papers\",\"reviews\",\"dates\",\"results\"]}");
        prefs.Sync();
        TileCheck.Check(prefs.countdowns.Count==3&&prefs.upcomingDays==30&&prefs.overviewItems.SequenceEqual(new[]{"reviews"}),
            "older settings gain countdowns, a valid look-ahead range and supported overview entries");
        prefs.countdowns=new List<CountdownItem>{near,today};
        prefs.countdownBox=new[]{.12,.55,.22,.25};prefs.countdownVisible=false;
        prefs.upcomingDays=0;prefs.upcoming=false;
        var saved=serializer.Deserialize<LensOptions>(serializer.Serialize(prefs));saved.Sync();
        TileCheck.Check(!saved.countdownVisible&&saved.countdownBox.SequenceEqual(prefs.countdownBox)&&
            saved.countdowns.Count==2&&saved.countdowns[0].title==near.title&&saved.countdowns[1].date==today.date&&
            !saved.upcoming&&saved.upcomingDays==0,"countdown contents, bounds and visibility persist separately from agenda settings");
        saved.countdowns.Clear();
        var empty=serializer.Deserialize<LensOptions>(serializer.Serialize(saved));empty.Sync();empty.Sync();
        TileCheck.Check(empty.countdowns.Count==0,"deleting all countdowns survives reload and repeated sync");
        TileCheck.Check(new[]{0,7,30,90}.All(n=>{var p=new LensOptions{upcomingDays=n};p.Sync();return p.upcomingDays==n;}),
            "all supported agenda horizons survive settings normalization");

        AgendaItem TaskIn(int delta)=>new AgendaItem{title="任务 "+delta,date=IsoDay(day.AddDays(delta)),state="todo"};
        var done=TaskIn(1);done.state="done";
        var tasks=new[]{TaskIn(91),TaskIn(90),TaskIn(31),TaskIn(30),TaskIn(8),TaskIn(7),TaskIn(1),
            TaskIn(0),TaskIn(-1),done,null,new AgendaItem{date="2028-02-30"},new AgendaItem{date=""}};
        bool WindowMatches(int range,params int[] offsets)=>Upcoming(tasks,now,range).Select(x=>x.date)
            .SequenceEqual(offsets.Select(n=>IsoDay(day.AddDays(n))));
        TileCheck.Check(WindowMatches(7,1,7)&&WindowMatches(30,1,7,8,30)&&WindowMatches(90,1,7,8,30,31,90),
            "upcoming range includes its last day, excludes today, past, invalid, undated and completed tasks");
        TileCheck.Check(WindowMatches(0,1,7,8,30,31,90)&&Upcoming(new[]{TaskIn(365)},day,0).Single().date==IsoDay(day.AddDays(365)),
            "unlimited look-ahead still takes only the earliest six tasks");
    }
    internal static void ExerciseTiles(){
        string root=Path.Combine(Environment.CurrentDirectory,"tiles-"+Guid.NewGuid().ToString("N"));
        var roots=new[]{Path.Combine(root,"User"),Path.Combine(root,"Public")};
        foreach(var dir in roots)Directory.CreateDirectory(dir);
        Console.WriteLine("TESTDIR="+root);
        CheckResearchRead(root);
        CheckCountdowns();
        CheckSleepRead(root);
        var prefs=new Prefs(Path.Combine(root,"settings.json"));
        TileCheck.Check(new Options().Tiled,"new preferences select tiled layout");
        File.WriteAllText(prefs.FileName,"{\"Locked\":true,\"CardPercent\":135,\"Glass\":32}");
        var options=prefs.Read();
        // The default is now half-screen. Exercise both sizes in a known order.
        options.HalfScreen=false;
        TileCheck.Check(options.Locked&&options.Tiled&&!options.TileLocked&&options.CardPercent==135&&options.Glass==32,
            "migrate old settings without locking the new layout");
        var counts=new Dictionary<string,int>{{"bio",36},{"paper",9},{"lab",10},{"talk",9},
            {"admin",9},{"tools",10},{"media",3},{"inbox",13}};
        foreach(var g in counts)for(int i=1;i<=g.Value;i++){
            string ext=g.Key=="paper"||g.Key=="talk"?".pdf":g.Key=="lab"||g.Key=="admin"?".csv":".txt";
            string path=Path.Combine(roots[0],"测试样本-"+g.Key+"-"+i.ToString("00")+ext);
            File.WriteAllText(path,"sample");options.Choices[path]=g.Key;
            if(g.Key=="paper"&&i<=2)options.SetStar(path,true);
        }
        TileCheck.Check(prefs.Write(options),"isolated preferences saved");
        var fake=new TileCheck.Fake();
        Panel p=null;
        void Start(){
            var clean=new TemporaryHide(fake,fake);
            p=new Panel(roots,prefs,clean,true);
            p.StartDesktop(false,true);
            TileCheck.Check(clean.Enter()&&fake.State,"mock icon hiding only");
            p.SetData(Catalog.Scan(roots));TileCheck.Pump(420);
            TileCheck.Check(p.P.Tiled&&p.drawer==null&&p.surfaces.Count==10&&
                p.surfaces.Values.All(s=>s.Alive&&s.OnScreen&&!s.Pinned)&&!p.W.IsVisible,
                "nine desktop tiles and toolbar without a manager or flyout");
        }
        void Stop(){
            if(p==null)return;
            var handles=p.surfaces.Values.Select(s=>s.Hwnd).ToArray();
            p.EndDesktop();p.W.Close();p=null;TileCheck.Pump(55);
            TileCheck.Check(!fake.State&&handles.All(h=>!NativeDesk.IsWindow(h)),"windows released and mock icons restored");
        }
        const string bio="p_bio",inbox="p_inbox";
        Surface Bio()=>p.surfaces[bio];
        Point Title(Rect b)=>new Point(b.Left+b.Width/2,b.Top+TileHeader(p.scale)/2);
        Point Grip(Rect b)=>new Point(b.Right-4,b.Bottom-4);
        Dictionary<string,Rect> Snapshot()=>p.surfaces.ToDictionary(pair=>pair.Key,pair=>pair.Value.Bounds);
        bool Unchanged(Dictionary<string,Rect> saved,string ignore=null)=>saved.All(kv=>kv.Key==ignore||
            (p.surfaces.ContainsKey(kv.Key)&&TileCheck.Same(kv.Value,p.surfaces[kv.Key].Bounds)));
        // Check the capacity independently from the packing algorithm. On
        // smaller screens pagination is allowed, so only test the ample case.
        bool Compact(List<SectionData> sections,Dictionary<string,Rect> layout,Rect area,double dpi,bool live){
            if(area.Width/dpi<2560||area.Height/dpi<1392)return true;
            var pitch=FilePitch(area,dpi);
            var free=LooseBounds(area,dpi,new Location{X=.06,Y=.55},layout.Values.ToList());
            if(free.IsEmpty||free.Right>area.Left+area.Width*.2)return false;
            foreach(var section in sections.Where(s=>!s.Tools&&s.Files.Count>0)){
                Rect box=layout[section.Key];
                double w=box.Width/dpi,h=box.Height/dpi;
                int cols=Math.Max(1,(int)Math.Floor((w-22)/pitch.Width));
                int rows=Math.Max(1,(int)Math.Floor((h-62.5)/pitch.Height));
                int n=section.Files.Count;
                int needed=(n+cols-1)/cols;
                bool fit=h<=area.Height/dpi/3+1&&rows<=needed;
                rows=needed;
                if(live)fit=fit&&TileCheck.Grid(p.surfaces[section.Key],n,Math.Min(n,cols),rows);
                if(!fit){
                    Console.WriteLine("Grid mismatch "+section.Key+" files="+n+" box="+box+" grid="+cols+" x "+rows);
                    return false;
                }
            }
            return true;
        }
        try{
            Start();
            p.TestGlassInk();
            void CheckDock(){
                var star=p.surfaces["star"].Bounds;var bar=p.surfaces["bar"].Bounds;
                TileCheck.Check(bar==p.StripBar(star)&&bar.Left==star.Left&&bar.Right==star.Right&&bar.Top>star.Bottom&&
                    TileCheck.Fits(Snapshot().Values,p.work),"toolbar below favorites, aligned and clear");
            }
            CheckDock();
            TileCheck.ClickAutoTile(p.surfaces["bar"],"一键收起");
            TileCheck.Check(p.AllFolded,"all closed");CheckDock();
            TileCheck.ClickAutoTile(p.surfaces["bar"],"一键展开");
            TileCheck.Check(!p.AnyFolded,"all open");CheckDock();
            var stripNormal=Bio().Bounds;
            var stars=p.P.Stars.ToArray();
            p.P.Stars.Clear();p.RefreshBoard();TileCheck.Pump();
            TileCheck.Check(p.groups.Single(g=>g.Fav).Files.Count==0&&p.groups.Where(g=>!g.Tools).All(g=>p.surfaces[g.Key].Bounds.Height==Math.Floor(p.work.Height/3)),
                "empty and populated strips have same third-screen height");
            p.ToggleGroup("star");TileCheck.Pump();CheckDock();p.ToggleGroup("star");TileCheck.Pump();CheckDock();
            TileCheck.Check(p.surfaces["star"].Bounds.Height==stripNormal.Height,"empty strip reopens at full height");
            p.P.Stars.AddRange(stars);p.RefreshBoard();TileCheck.Pump();
            var frameBefore=Bio().Content;
            var neighbor=p.surfaces[inbox].Content;
            var view=Bio().Viewport;
            TileCheck.Check(stripNormal.Height<=p.work.Height/3&&view.ScrollableHeight>0,"one third cap and overflow");
            TileCheck.Wheel(Bio(),-1);
            TileCheck.Check(view.VerticalOffset>0&&p.surfaces[inbox].Viewport.VerticalOffset==0&&Bio().Bounds==stripNormal,"scroll one column without widening or moving neighbors");
            double at=view.VerticalOffset;
            p.ToggleGroup(bio);TileCheck.Pump();
            TileCheck.Check(Bio().Bounds.Height==TileHeader(p.scale)&&TileFolded(p.P,bio),"collapse to header");
            p.ToggleGroup(bio);TileCheck.Pump();
            TileCheck.Check(Bio().Content==frameBefore&&view.VerticalOffset==at&&p.surfaces[inbox].Content==neighbor,"retained visual trees and scroll position");
            for(int j=0;j<60;j++)Bio().OnWheel(-120);
            TileCheck.Pump(180);
            TileCheck.Check(view.VerticalOffset>=view.ScrollableHeight-1&&Bio().Bounds.Contains(TileCheck.Center(TileCheck.Entries(Bio()).Last())),"last file reachable by wheel");
            var firstStrip=Bio().Content;
            p.SetAllTiles(true);TileCheck.Pump();
            p.SetAllTiles(false);TileCheck.Pump();
            TileCheck.Check(firstStrip==Bio().Content&&Bio().Viewport.VerticalOffset>=view.ScrollableHeight-1,"bulk toggle retains viewport and rows");
            p.P.HalfScreen=true;p.Commit();TileCheck.Pump(350);CheckDock();
            TileCheck.Check(Bio().Bounds.Height>stripNormal.Height&&Bio().Bounds.Height<=p.work.Height/2,"half-screen cap");
            TileCheck.Check(p.groups.Where(g=>!g.Tools).All(g=>p.surfaces[g.Key].Bounds.Height==Math.Floor(p.work.Height/2)),"equal half-screen heights");
            p.P.HalfScreen=false;
            p.P.Curtains=false;p.tilePages.Clear();p.Commit();TileCheck.Pump(400);
            TileCheck.Check(p.Data.Items.Count==99&&p.groups.Where(s=>s.Key.StartsWith("p_"))
                .All(s=>s.Files.Count==counts[s.Key.Substring(2)]),"sample projects have expected counts");
            foreach(var screen in new[]{new Rect(0,0,3840,2088),new Rect(0,48,2560,1392),new Rect(0,0,1920,1032),new Rect(0,0,1366,720)}){
                double dpi=screen.Width==3840?1.5:screen.Width==1920?1.25:1;
                var layout=TilePositions(p.groups,new Options{HalfScreen=false},screen,dpi);
                TileCheck.Check(layout.Count==10&&TileCheck.Fits(layout.Values,screen),
                    "default arrangement fits without overlap at "+screen.Width+" x "+screen.Height+" / "+dpi);
                var limited=LimitTile(screen,dpi,new Rect(-540,-600,8000,6000),false);
                TileCheck.Check(screen.Contains(limited)&&limited.Width>0&&limited.Height>0,"oversize tile stays on screen");
                if(screen.Width==3840){
                    var star=TileCheck.Center(layout["star"]);var bar=TileCheck.Center(layout["bar"]);
                    TileCheck.Check(star.X<screen.Width/2&&star.Y<screen.Height/2&&bar.X<screen.Width/2&&bar.Y>screen.Height/2,
                        "favorites at upper left and toolbar at lower left");
                    TileCheck.Check(Compact(p.groups,layout,screen,dpi,false),
                        "large desktop fits all files without an extra row and leaves space at left");
                    var reduced=p.groups.Select(g=>g.Key!=bio?g:new SectionData{
                        Key=g.Key,Title=g.Title,Tone=g.Tone,Rule=g.Rule,Files=g.Files.Take(2).ToList()
                    }).ToList();
                    var few=TilePositions(reduced,new Options{HalfScreen=false},screen,dpi);
                    TileCheck.Check(few[bio].Width<layout[bio].Width&&few[bio].Height<layout[bio].Height&&
                        TileCheck.Fits(few.Values,screen)&&Compact(reduced,few,screen,dpi,false),
                        "same project ID shrinks when its file count drops from 36 to two");

                    // Recreate just the nine section counts using the same 99
                    // synthetic items. The two favorites are a second view.
                    int[] sizes={19,43,4,9,2,1,4,6,11};
                    var types=new List<SectionData>{p.groups.Single(g=>g.Fav)};
                    int offset=0;
                    for(int i=0;i<sizes.Length;i++){
                        string kind=Catalog.Types[i];
                        types.Add(new SectionData{Key="t_"+kind,Title=kind,
                            Files=p.Data.Items.GetRange(offset,sizes[i])});
                        offset+=sizes[i];
                    }
                    types.Add(p.groups.Single(g=>g.Tools));
                    var byType=TilePositions(types,new Options{ByType=true,HalfScreen=false},screen,dpi);
                    TileCheck.Check(offset==99&&types[0].Files.Count==2&&byType.Count==11&&
                        TileCheck.Fits(byType.Values,screen)&&Compact(types,byType,screen,dpi,false),
                        "4K at 150 percent: nine types and two favorites fit with limited height");
                }
            }
            var initial=Snapshot();
            TileCheck.Check(TileCheck.Fits(initial.Values,p.work),"live tile rectangles do not overlap");
            var uniform=TileCheck.MeasureGrid(Bio());
            foreach(var section in p.groups.Where(g=>!g.Tools))
                TileCheck.Check(uniform(p.surfaces[section.Key]),"common file and icon size, pitch and origin in "+section.Key);
            if(p.work.Width==3840&&p.work.Height==2088&&p.scale==1.5){
                TileCheck.Check(TileCheck.Grid(Bio(),36,6,6),"36 project files in six columns by six rows");
                TileCheck.Check(Compact(p.groups,initial,p.work,p.scale,true)&&TileCheck.Entries(p.surfaces[inbox]).Length==13,
                    "all projects including the 13-file inbox fit in compact grids with scrolling");
                TileCheck.Check(TileCheck.Grid(p.surfaces["star"],2,2,1),"two starred files occupy the first two cells");
            }
            var first=TileCheck.Entries(Bio()).First();
            string path=TileCheck.PathOf(first);
            var blank=p.DropCell(path,new Point(p.work.Left+p.work.Width*.06,p.work.Top+p.work.Height*.55));
            TileCheck.Check(!blank.IsEmpty&&blank.Right<p.work.Left+p.work.Width*.5&&
                initial.Values.All(r=>!blank.IntersectsWith(r)),"left desktop has a free temporary file cell");
            var target=TileCheck.Center(blank);
            string offered=null;
            int offers=0;
            p.TestReceiver=data=>{
                offers++;
                var files=((System.Windows.Forms.IDataObject)data).GetData(System.Windows.Forms.DataFormats.FileDrop) as string[];
                offered=files?.SingleOrDefault();
                return null;
            };
            TileCheck.Drag(Bio(),TileCheck.Center(first),target);
            TileCheck.Check(offers==1&&offered==path&&!Bio().Held&&Unchanged(initial)&&p.P.Loose.Count==0,
                "tiled file offers its exact path to an external receiver once, without a desktop move");
            p.TestReceiver=null;
            first=TileCheck.Entries(Bio()).First(b=>TileCheck.PathOf(b)==path);
            TileCheck.Drag(Bio(),TileCheck.Center(first),target,true);
            TileCheck.Check(p.looseIcons.Count==0&&p.P.Loose.Count==0&&p.dragImage==null&&p.dropHint==null&&
                Unchanged(initial),"cancelled file drag leaves layout intact");
            first=TileCheck.Entries(Bio()).First(b=>TileCheck.PathOf(b)==path);
            TileCheck.Drag(Bio(),TileCheck.Center(first),target);
            TileCheck.Check(p.looseIcons.ContainsKey(path)&&TileCheck.Same(p.looseIcons[path].Bounds,blank)&&
                !p.groups.Single(g=>g.Key==bio).Files.Any(it=>it.PathName==path)&&p.Data.Items.Count==99,
                "drag from tile to left desktop removes duplicate and retains catalog entry");
            var loose=p.looseIcons[path];
            TileCheck.Drag(loose,TileCheck.Center(loose.Bounds),Title(Bio().Bounds));
            TileCheck.Check(p.looseIcons.Count==0&&!p.P.Loose.ContainsKey(path)&&
                p.groups.Single(g=>g.Key==bio).Files.Count==36&&File.ReadAllText(path)=="sample",
                "drag back to project restores original membership and content");

            var before=Bio().Bounds;
            var smaller=LimitTile(p.work,p.scale,new Rect(before.X,before.Y,before.Width*.52,before.Height*.53),false);
            TileCheck.Drag(Bio(),Grip(before),Grip(smaller),true);
            TileCheck.Check(TileCheck.Same(before,Bio().Bounds),"cancelled resize restores original size");
            TileCheck.Drag(Bio(),Grip(before),Grip(smaller));
            var resized=Bio().Bounds;
            TileCheck.Check(resized.Width<before.Width&&resized.Height<before.Height&&Unchanged(initial,bio),
                "bottom-right resize changes only one tile");
            var gridView=Bio().Viewport;
            TileCheck.Check(gridView.ScrollableHeight>0&&uniform(Bio()),"reduced size limits viewport without stretching cells");
            TileCheck.Wheel(Bio(),-1);
            TileCheck.Check(gridView.VerticalOffset>0&&gridView==Bio().Viewport,"wheel scrolls inside same grid");
            TileCheck.Wheel(Bio(),1);
            TileCheck.Check(gridView.VerticalOffset==0&&uniform(Bio()),"wheel returns to top");
            var shift=new Vector(Math.Floor((before.Width-resized.Width)*.55),Math.Floor((before.Height-resized.Height)*.55));
            var start=Title(resized);
            TileCheck.Drag(Bio(),start,start+shift,true);
            TileCheck.Check(TileCheck.Same(Bio().Bounds,resized),"cancelled title drag restores position");
            TileCheck.Drag(Bio(),start,start+shift);
            var moved=Bio().Bounds;
            TileCheck.Check((moved.TopLeft-resized.TopLeft).Length>6*p.scale&&moved.Size==resized.Size&&
                Unchanged(initial,bio)&&TileCheck.Fits(Snapshot().Values,p.work),"title moves one tile without disturbing neighbors");
            var gridBeforeFold=Bio().Content;
            TileCheck.Drag(Bio(),Title(moved),Title(moved));
            TileCheck.Check(Bio().Content==gridBeforeFold,"tile fold reuses its native content");
            TileCheck.Check(TileFolded(p.P,bio)&&Math.Abs(Bio().Bounds.Height-TileHeader(p.scale))<=1&&
                TileCheck.Same(TileExpanded(p.P,bio,p.work,p.scale,Bio().Bounds),moved)&&Unchanged(initial,bio),
                "individual collapse retains full bounds");
            p.ToggleGroup(inbox);TileCheck.Pump();
            var folded=Bio().Bounds;
            TileCheck.Drag(Bio(),Title(folded),Title(folded));
            TileCheck.Check(!TileFolded(p.P,bio)&&TileFolded(p.P,inbox)&&TileCheck.Same(Bio().Bounds,moved),
                "two independent fold states and restored size");
            var saved=Snapshot();
            TileCheck.Check(TileFolded(prefs.Read(),inbox)&&prefs.Read().Tiles.Count>0,"layout committed before exit");
            Stop();Start();
            TileCheck.Check(Unchanged(saved)&&TileFolded(p.P,inbox)&&!TileFolded(p.P,bio),
                "restart preserves moved, resized and folded sections");

            // This file has two memberships. Both must stop contributing to
            // the footprint, but its star and classification must survive.
            string starred=p.P.Stars.First();
            var sample=p.Data.Items.Single(it=>it.PathName==starred);
            p.P.TileLocked=true;
            p.PlaceLoose(sample,target);TileCheck.Pump();
            bool Preserved()=>p.P.TileLocked&&p.P.Locked&&p.P.Loose.ContainsKey(starred)&&
                p.looseIcons.ContainsKey(starred)&&TileCheck.Same(p.looseIcons[starred].Bounds,blank)&&
                p.Data.Items.Count==99&&p.P.Choices.Count==99&&p.P.Choices[starred]=="paper"&&
                p.P.IsStar(starred)&&p.P.Stars.Count==2&&p.groups.Single(g=>g.Fav).Files.Count==1&&
                p.groups.Where(g=>!g.Tools&&!g.Fav).Sum(g=>g.Files.Count)==98&&
                !p.groups.Any(g=>!g.Tools&&g.Files.Any(it=>it.PathName==starred));
            bool Arranged(){
                var defaults=TilePositions(p.groups,new Options{ByType=p.P.ByType,HalfScreen=p.P.HalfScreen},p.work,p.scale);
                var actual=Snapshot();
                return p.P.Tiled&&p.drawer==null&&!p.CurrentTileKeys().Any()&&
                    actual.Count==defaults.Count&&Unchanged(defaults)&&TileCheck.Fits(actual.Values,p.work)&&
                    p.groups.All(g=>!TileFolded(p.P,g.Key))&&Compact(p.groups,actual,p.work,p.scale,true);
            }
            TileCheck.Check(Preserved()&&p.groups.Single(g=>g.Key=="p_paper").Files.Count==8&&
                TileCheck.Same(Bio().Bounds,moved)&&TileFolded(p.P,inbox),
                "loose starred file excluded from both counts without changing customized tiles");
            // Keep an independent folded tile in the type layout. The same
            // 'star' key exists in both layouts, so scope mistakes are visible.
            p.SwitchBoard();TileCheck.Pump();
            p.ToggleGroup("star");TileCheck.Pump();
            var savedTypes=Snapshot();
            TileCheck.Check(p.P.ByType&&p.groups.Count(g=>!g.Fav&&!g.Tools)==3&&TileFolded(p.P,"star")&&Preserved(),
                "three file types with a separately folded favorites tile");
            p.SwitchBoard();TileCheck.Pump();
            var custom=Snapshot();
            TileCheck.Check(TileCheck.Same(custom[bio],saved[bio])&&TileCheck.Same(custom[inbox],saved[inbox])&&Preserved(),
                "custom project layout with a locked toolbar and loose file");
            TileCheck.ClickAutoTile(p.surfaces["bar"]);
            TileCheck.Check(!p.P.ByType&&Arranged()&&p.CanUndoTile&&Preserved(),
                "auto-tile fits the current project and favorite counts, retaining the loose icon on the left");
            TileCheck.Check(p.groups.Where(g=>!g.Tools).All(g=>uniform(p.surfaces[g.Key])),
                "auto-tile preserves the same file grid across projects and favorites");
            TileCheck.ClickAutoTile(p.surfaces["bar"]);
            TileCheck.Check(Arranged()&&p.CanUndoTile&&Preserved(),"repeat click retains the undo snapshot");
            p.UndoTile();TileCheck.Pump();
            TileCheck.Check(Unchanged(custom)&&TileFolded(p.P,inbox)&&!TileFolded(p.P,bio)&&Preserved(),
                "undo recovers the moved, resized and folded project layout");
            p.SwitchBoard();TileCheck.Pump();
            TileCheck.Check(p.P.ByType&&Unchanged(savedTypes)&&TileFolded(p.P,"star"),
                "project arrangement leaves type layout unchanged");
            TileCheck.ClickAutoTile(p.surfaces["bar"]);
            TileCheck.Check(p.P.ByType&&Arranged()&&Preserved(),"auto-tile uses current counts by file type");
            TileCheck.Check(p.groups.Where(g=>!g.Tools).All(g=>uniform(p.surfaces[g.Key])),
                "type view and favorites share the project file grid");
            p.SwitchBoard();TileCheck.Pump();
            TileCheck.Check(!p.P.ByType&&Unchanged(custom)&&TileFolded(p.P,inbox)&&Preserved(),
                "type arrangement leaves project layout unchanged");

            p.SwitchTiles();TileCheck.Pump();
            TileCheck.Check(!p.P.Tiled&&p.surfaces.Count==10,"switch to classic stack cards");
            var classic=Snapshot();
            TileCheck.ClickAutoTile(p.surfaces["bar"]);
            TileCheck.Check(Arranged()&&p.CanUndoTile&&Preserved(),"auto-tile from classic stacks expands every project");
            if(p.surfaces["bar"].Bounds.Width/p.scale>=225)TileCheck.ClickAutoTile(p.surfaces["bar"],"撤销平铺");
            else{p.UndoTile();TileCheck.Pump();}
            TileCheck.Check(!p.P.Tiled&&Unchanged(classic)&&Preserved(),"undo returns to original classic stacks");
            p.P.TileLocked=false;
            p.ReturnLoose(sample);TileCheck.Pump();
            p.ToggleGroup(bio);TileCheck.Pump();
            TileCheck.Check(p.drawer!=null&&p.opened==bio,"classic flyout still opens");
            p.SwitchTiles();TileCheck.Pump();
            TileCheck.Check(p.P.Tiled&&p.drawer==null&&TileCheck.Same(Bio().Bounds,moved)&&
                TileFolded(p.P,inbox)&&p.groups.Single(g=>g.Fav).Files.Count==2&&
                p.groups.Single(g=>g.Key=="p_paper").Files.Count==9,"return to independent tiles restores both memberships");
            var keys=p.groups.Where(g=>!g.Tools).Select(g=>g.Key).ToList();
            p.SetAllTiles(true);TileCheck.Pump();
            TileCheck.Check(keys.All(k=>TileFolded(p.P,k))&&TileCheck.Same(p.surfaces["bar"].Bounds,saved["bar"]),
                "collapse all except toolbar");
            p.SetAllTiles(false);TileCheck.Pump();
            TileCheck.Check(keys.All(k=>!TileFolded(p.P,k))&&TileCheck.Same(Bio().Bounds,moved),"expand all preserves geometry");
            p.ResetPositions();TileCheck.Pump();
            TileCheck.Check(Arranged()&&Unchanged(initial),"reset uses the original counts after returning the loose file");
            p.PlaceLoose(sample,target);TileCheck.Pump();
            TileCheck.Check(Unchanged(initial)&&!p.CurrentTileKeys().Any(),"file changes leave automatically placed groups still");
            TileCheck.ClickAutoTile(p.surfaces["bar"]);
            TileCheck.Check(Arranged()&&p.CanUndoTile&&p.groups.Single(g=>g.Fav).Files.Count==1&&
                (p.work.Width/p.scale<2000||p.surfaces["star"].Bounds.Width<initial["star"].Width),
                "one click remeasures changed counts even without manual moves");
            p.UndoTile();TileCheck.Pump();
            TileCheck.Check(Unchanged(initial)&&p.looseIcons.ContainsKey(starred),
                "undo recovers the prior automatic layout without reclaiming a temporary file");
            TileCheck.Check(Directory.GetFiles(roots[0]).Length==99&&Directory.GetFiles(roots[0]).All(f=>File.ReadAllText(f)=="sample"),
                "all original synthetic files preserved");
        }finally{Stop();}
    }
 }
}
