using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Globalization;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Effects;
using System.Windows.Input;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using Ellipse = System.Windows.Shapes.Ellipse;
using Line = System.Windows.Shapes.Line;
using Polygon = System.Windows.Shapes.Polygon;
using Polyline = System.Windows.Shapes.Polyline;
using System.Web.Script.Serialization;
namespace DeskStacks {
public partial class Panel {
 public class LensOptions {
  public double[][] boxes=new double[3][];
  public int[] alpha={145,145,145};
  public int[] trans=null,transparency=null;
  public bool[] liquid={true,true,true};
  public List<string> picks=null;
  public bool? overview=null;
  public bool health=false,clearText=true,showVitals=true;
  public bool solidCards=false;
  public int upcomingDays=30;
  public bool countdownVisible=true;
  public List<CountdownItem> countdowns;
  public double[] countdownBox;
  internal static List<CountdownItem> FirstDates(DateTime day){
   var saturday=day.Date.AddDays((6-(int)day.DayOfWeek+7)%7);
   var monday=day.Date.AddDays(7-((int)day.DayOfWeek+6)%7);
   var end=new DateTime(day.Year,day.Month,DateTime.DaysInMonth(day.Year,day.Month));
   if(end==saturday||end==monday)end=end.AddDays(1).AddMonths(1).AddDays(-1);
   return new List<CountdownItem>{
    new CountdownItem{title="周末",date=IsoDay(saturday)},
    new CountdownItem{title="周一",date=IsoDay(monday)},
    new CountdownItem{title=end.Month+" 月末",date=IsoDay(end)}
   };
  }
  public List<string> overviewItems=null;
  public bool? diskSpace=null,systemUptime=null;
  public bool completed=true,undated=true,late=true,titles=true,summary=true,calDone=true,upcoming=true;
  public static int AlphaToTransparency(int a){return Math.Max(0,Math.Min(100,(int)Math.Round(100-a/2.55)));}
  public static int TransparencyToAlpha(int t){return Math.Max(0,Math.Min(255,(int)Math.Round((100-t)*2.55)));}
  public void Sync(){
   if(countdowns==null)countdowns=FirstDates(DateTime.Today);
   if(upcomingDays!=7&&upcomingDays!=30&&upcomingDays!=90&&upcomingDays!=0)upcomingDays=30;
   if(overviewItems!=null){
    bool removed=overviewItems.RemoveAll(k=>k=="papers"||k=="dates"||k=="results")!=0;
    if(removed&&overviewItems.Count==0)overviewItems=null;
   }
   if(transparency==null&&trans!=null)transparency=trans;
   if(transparency==null||transparency.Length!=3){
    transparency=new int[3];
    for(int i=0;i<3;i++)transparency[i]=AlphaToTransparency(alpha!=null&&alpha.Length==3?alpha[i]:145);
   }
   alpha=new int[3];
   for(int i=0;i<3;i++){
    transparency[i]=Math.Max(0,Math.Min(100,transparency[i]));
    alpha[i]=TransparencyToAlpha(transparency[i]);
   }
   if(liquid==null||liquid.Length!=3)liquid=new bool[]{true,true,true};
  }
 }
 LensOptions lens;
 long lensStamp=-1;
 double scrollMeter,scrollAgenda;
 bool sizingCard;
 string LensPath=>Path.Combine(Path.GetDirectoryName(feed),"glass-layout.json");
 void ReadLens(bool force=false){
  long stamp=0;
  try{stamp=File.Exists(LensPath)?File.GetLastWriteTimeUtc(LensPath).Ticks:0;}catch{}
  if(lens!=null && stamp==lensStamp)return;
  try{
   var x=new JavaScriptSerializer().Deserialize<LensOptions>(File.ReadAllText(LensPath));
   if(x.boxes!=null&&x.boxes.Length==3&&x.alpha!=null&&x.alpha.Length==3&&x.liquid!=null&&x.liquid.Length==3){x.Sync();lens=x;}
  }catch{}
  if(lens==null)lens=new LensOptions();
  lens.Sync();lensStamp=stamp;
 }
 internal bool ReloadLensIfChanged(){
  long stamp=0;
  try{stamp=File.Exists(LensPath)?File.GetLastWriteTimeUtc(LensPath).Ticks:0;}catch{}
  if(lens!=null&&stamp==lensStamp)return false;
  ReadLens(true);
  return true;
 }
 internal void ReloadGlassPrefs(){
  try{
   var next=prefs.Read();
   P.Glass=next.Glass;P.GlassV2=next.GlassV2;P.Liquid=next.Liquid;P.GlassEdge=next.GlassEdge;
  }catch{}
  if(research.Count==3)for(int i=0;i<3;i++)RenderResearch(i);
  ScheduleBoard();
 }
 bool SaveLens(){
  if(test)return false;
  try{
   if(lens==null)ReadLens();
   lens.Sync();
   File.WriteAllText(LensPath+".tmp",new JavaScriptSerializer().Serialize(lens),new System.Text.UTF8Encoding(false));
   if(File.Exists(LensPath))File.Replace(LensPath+".tmp",LensPath,null);else File.Move(LensPath+".tmp",LensPath);
   try{lensStamp=File.GetLastWriteTimeUtc(LensPath).Ticks;}catch{}
   return true;
  }catch{Note("无法保存桌面卡片设置");return false;}
 }
 double CardGap=>Math.Max(1,Math.Round(5*scale));
 double CardTop=>work.Top+StripHeight()+2*CardGap;
 double MinCardWidth(int i)=>(i==2?385:i==0?160:215)*scale;
 Rect LimitResearch(int i,Rect r){
  var top=CardTop;
  double width=Math.Min(work.Width,Math.Max(r.Width,MinCardWidth(i)));
  double height=Math.Max(1,Math.Min(work.Bottom-top-CardGap,Math.Max(r.Height,(i==2?325:i==0?150:180)*scale)));
  return new Rect(Math.Min(work.Right-width,Math.Max(work.Left,r.X)),Math.Min(work.Bottom-height,Math.Max(top,r.Y)),width,height);
 }
 Rect SavedResearch(int i,Rect fallback){
  ReadLens();var a=i==3?lens.countdownBox:lens.boxes[i];
  if(a==null||a.Length!=4)return fallback;
  return LimitResearch(i,new Rect(work.X+a[0]*work.Width,work.Y+a[1]*work.Height,Math.Max(1,a[2]*work.Width),Math.Max(1,a[3]*work.Height)));
 }
 // Resolve a mixture of saved and automatic cards without changing the saved layout.
 Rect[] CardRects(){
  double gap=CardGap,top=CardTop,bottom=work.Bottom-gap;
  double[] edges={.30,.466,.644,1};
  var result=new Rect[3];
  for(int i=0;i<3;i++){
   double x=work.Left+Math.Round(work.Width*edges[i]);
   double end=work.Left+Math.Round(work.Width*edges[i+1])-gap;
   var r=SavedResearch(i,new Rect(x,top,end-x,bottom-top));
   double y=Math.Abs(r.Top-top)<=10*scale?top:r.Top;
   double baseY=Math.Abs(r.Bottom-bottom)<=10*scale?bottom:r.Bottom;
   result[i]=new Rect(Math.Round(r.Left),Math.Round(y),Math.Max(1,Math.Round(r.Right)-Math.Round(r.Left)),Math.Max(1,Math.Round(baseY)-Math.Round(y)));
  }
  // Leave room for all three panels when a saved row is restored on a narrower display.
  // Detached cards retain their individual positions.
  if(result.All(r=>r.Top==top&&r.Bottom==bottom)&&
     result[0].Left<result[1].Left&&result[1].Left<result[2].Left&&
     result[1].Left-result[0].Right<=gap+8*scale&&result[2].Left-result[1].Right<=gap+8*scale){
   double[] min={Math.Ceiling(MinCardWidth(0)),Math.Ceiling(MinCardWidth(1)),Math.Ceiling(MinCardWidth(2))};
   double right=result[2].Right;
   double left=Math.Max(work.Left,Math.Min(result[0].Left,right-min.Sum()-gap*2));
   if(right-left>=min.Sum()+gap*2){
    double split1=Clamp(result[0].Right,left+min[0],right-min[1]-min[2]-gap*2);
    double split2=Clamp(result[1].Right,split1+gap+min[1],right-min[2]-gap);
    return new[]{new Rect(left,top,split1-left,bottom-top),new Rect(split1+gap,top,split2-split1-gap,bottom-top),
     new Rect(split2+gap,top,right-split2-gap,bottom-top)};
   }
  }
  var order=Enumerable.Range(0,3).OrderBy(j=>result[j].X).ToArray();
  for(int k=1;k<3;k++){
   int l=order[k-1],r=order[k];
   var a=result[l];var b=result[r];
   if(Math.Min(a.Bottom,b.Bottom)-Math.Max(a.Top,b.Top)<.65*Math.Min(a.Height,b.Height))continue;
   double delta=a.Right+gap-b.Left;
   // Close small seams and let a neighbouring automatic panel absorb slight overshoot.
   if(delta < -8*scale||delta>Math.Max(24*scale,.09*Math.Min(a.Width,b.Width)))continue;
   if((lens.boxes[r]==null||lens.boxes[l]!=null)&&b.Width-delta>=MinCardWidth(r)){
    result[r]=new Rect(b.X+delta,b.Y,b.Width-delta,b.Height);
   }else if(a.Width-delta>=MinCardWidth(l)){
    result[l]=new Rect(a.X,a.Y,a.Width-delta,a.Height);
   }
  }
  return result;
 }
 void BindMove(FrameworkElement handle,int i,Surface s,bool resize){
  handle.Cursor=resize?Cursors.SizeNWSE:Cursors.SizeAll;
  handle.ToolTip=resize?"拖动改变大小":"拖动标题移动 · 右键设置";
  Point origin=new Point();Rect start=Rect.Empty;
  handle.MouseLeftButtonDown+=(a,e)=>{
   if(sizingCard)return;
   origin=NativeDesk.Cursor();start=s.Bounds;sizingCard=handle.CaptureMouse();e.Handled=true;
   s.Front();
  };
  handle.MouseMove+=(a,e)=>{
   if(!handle.IsMouseCaptured||!sizingCard)return;
   var d=NativeDesk.Cursor()-origin;
   var r=resize?new Rect(start.X,start.Y,Math.Max(1,Math.Min(work.Right-start.X,start.Width+d.X)),Math.Max(1,Math.Min(work.Bottom-start.Y,start.Height+d.Y))):new Rect(start.Location+d,start.Size);
   r=LimitResearch(i,r);
   s.Content.Width=r.Width/s.Scale;s.Content.Height=r.Height/s.Scale;s.Position(r,false);
  };
  handle.MouseLeftButtonUp+=(a,e)=>{if(handle.IsMouseCaptured)handle.ReleaseMouseCapture();};
  handle.LostMouseCapture+=(a,e)=>{
   if(!sizingCard||start.IsEmpty)return;
   sizingCard=false;var r=s.Bounds;
   var box=new[]{(r.X-work.X)/work.Width,(r.Y-work.Y)/work.Height,r.Width/work.Width,r.Height/work.Height};
   if(i==3)lens.countdownBox=box;else lens.boxes[i]=box;
   SaveLens();Later(()=>{if(research.Count==3){ResearchLayout();RefreshLoose();}});
  };
 }
 MenuItem EdgeMenu(){
  var edge=Menu("玻璃边缘",null);
  string[] names={"轻柔","标准","鲜明"};
  for(int k=0;k<names.Length;k++){
   int v=k;
   var entry=Menu(names[k],()=>{P.GlassEdge=v;P.Liquid=true;Commit();});
   entry.IsChecked=P.Liquid&&P.GlassEdge==v;edge.Items.Add(entry);
  }
  return edge;
 }
 void Choices(int i,FrameworkElement owner){
  ReadLens();
  var m=NewMenu();
  Action changed=()=>{SaveLens();Commit();Later(()=>{if(research.Count==3)RenderResearch(i);});};
  Func<string,bool,Action,MenuItem> check=(label,on,fn)=>{
   var item=Menu(label,()=>{fn();changed();});item.IsChecked=on;return item;};
  var reading=Menu("内容底色 · 桌面卡片",null);
  string[] styles={"清透","自动明暗","浅色高对比"};
  for(int k=0;k<styles.Length;k++){
   int mode=k;
   reading.Items.Add(check(styles[k],mode==(lens.solidCards?2:lens.clearText?1:0),()=>{
    lens.solidCards=mode==2;lens.clearText=mode!=0;
    Later(()=>{if(research.Count==3)for(int j=0;j<3;j++)if(j!=i)RenderResearch(j);if(i!=3)RenderResearch(3);});
   }));
  }
  var counters=Menu("桌面倒计时",null);
  counters.Items.Add(Menu("添加倒计时…",()=>Later(()=>EditCountdown())));
  if(i==1||i==2){
   var date=chosen;
   counters.Items.Add(Menu("为 "+ShortDay(date)+" 添加…",()=>Later(()=>EditCountdown(null,date))));
  }
  counters.Items.Add(check("显示倒计时分区",lens.countdownVisible,()=>{lens.countdownVisible=!lens.countdownVisible;Later(ScheduleBoard);}));
  counters.Items.Add(Menu("恢复倒计时位置",()=>{lens.countdownBox=null;lens.countdownVisible=true;SaveLens();Later(ScheduleBoard);}));
  m.Items.Add(counters);
  m.Items.Add(reading);
  m.Items.Add(new Separator());
  if(i==0){
   OverviewMenu(m,changed);
   m.Items.Add(check("健康页显示活动与体征",lens.showVitals,()=>{lens.showVitals=!lens.showVitals;}));
   m.Items.Add(new Separator());
   foreach(var g in (snap?.options??new string[0][]).GroupBy(row=>row[0])){
    var group=Menu(g.Key,null);
    foreach(var row in g){
     string key=row[1];
     bool on=lens.picks==null?key.StartsWith("@"):lens.picks.Contains(key);
     var opt=Menu(row[2],null);opt.IsCheckable=true;opt.IsChecked=on;opt.StaysOpenOnClick=true;
     opt.Click+=(a,e)=>{
      if(lens.picks==null)lens.picks=snap.options.Where(r=>r[1].StartsWith("@")).Select(r=>r[1]).ToList();
      if(opt.IsChecked)lens.picks.Add(key);else lens.picks.Remove(key);
      lens.overview=false;lens.health=false;scrollMeter=0;SaveLens();
     };
     group.Items.Add(opt);
    }
    m.Items.Add(group);
   }
   m.Closed+=(a,e)=>Later(()=>{if(research.Count==3)RenderResearch(0);});
   m.Items.Add(new Separator());
   m.Items.Add(check("本地磁盘容量",ShowSpace,()=>{lens.diskSpace=!ShowSpace;lens.overview=false;lens.health=false;scrollMeter=0;}));
   m.Items.Add(check("系统开机时长",ShowUptime,()=>{lens.systemUptime=!ShowUptime;lens.overview=false;lens.health=false;scrollMeter=0;}));
   m.Items.Add(Menu("恢复默认设备指标",()=>{lens.picks=null;lens.diskSpace=null;lens.systemUptime=null;lens.overview=false;lens.health=false;scrollMeter=0;changed();}));
  }else if(i==1){
   m.Items.Add(check("已完成事务",lens.completed,()=>lens.completed=!lens.completed));
   m.Items.Add(check("未定日期",lens.undated,()=>lens.undated=!lens.undated));
   m.Items.Add(check("逾期提醒",lens.late,()=>lens.late=!lens.late));
   m.Items.Add(check("接下来的 6 项事务",lens.upcoming,()=>{lens.upcoming=!lens.upcoming;scrollAgenda=0;}));
   var horizon=Menu("接下来 · 时间范围",null);
   foreach(var n in new[]{7,30,90,0}){
    var days=n;
    horizon.Items.Add(check(days==0?"不限期":"未来 "+days+" 天",lens.upcoming&&lens.upcomingDays==days,
     ()=>{lens.upcoming=true;lens.upcomingDays=days;scrollAgenda=0;}));
   }
   m.Items.Add(horizon);
   m.Items.Add(check("计划与专注统计",lens.summary,()=>lens.summary=!lens.summary));
  }else if(i==2){
   m.Items.Add(check("日历显示任务标题",lens.titles,()=>lens.titles=!lens.titles));
   m.Items.Add(check("包含已完成任务",lens.calDone,()=>lens.calDone=!lens.calDone));
  }
  m.Items.Add(new Separator());
  if(i==0){
   var sizes=Menu("卡片尺寸",null);
   sizes.Items.Add(Menu("紧凑小组件",()=>ApplyResearchSize(0,225,300)));
   sizes.Items.Add(Menu("标准仪表盘",()=>ApplyResearchSize(0,280,0)));
   sizes.Items.Add(Menu("科研总览 · 加宽",()=>ApplyResearchSize(0,420,0)));
   sizes.Items.Add(Menu("宽屏双列",()=>ApplyResearchSize(0,560,360)));
   sizes.Items.Add(Menu("恢复默认区域",()=>{lens.boxes[0]=null;SaveLens();Later(ScheduleBoard);}));
   m.Items.Add(sizes);
  }
  var opacity=Menu("统一背景透明度 · 0-100",null);
  foreach(int t in new[]{100,95,90,80,70,60,50,42,40,30,20,10,0}){
   int value=t;
   opacity.Items.Add(check(value+"%"+(value==42?"    默认":""),GlassT==value,()=>{
    P.GlassV2=value;P.SyncGlass();for(int j=0;j<3;j++)lens.transparency[j]=value;
   }));
  }
  m.Items.Add(opacity);
  m.Items.Add(check("液态玻璃",P.Liquid,()=>{P.Liquid=!P.Liquid;for(int j=0;j<3;j++)lens.liquid[j]=P.Liquid;}));
  m.Items.Add(EdgeMenu());
  m.Items.Add(Menu("恢复所有卡片的位置和大小",()=>{lens.boxes=new double[3][];lens.countdownBox=null;SaveLens();Later(ScheduleBoard);}));
  m.PlacementTarget=owner;m.Placement=PlacementMode.MousePoint;m.IsOpen=true;
 }
 FrameworkElement Dress(Border panel,DockPanel head,int i,Surface s){
  ReadLens();
  double trans=GlassT;
  var content=panel.Child;panel.Child=null;
  var wrap=new Grid{UseLayoutRounding=true,SnapsToDevicePixels=true};
  if(lens.clearText)TextOptions.SetTextFormattingMode(wrap,TextFormattingMode.Display);
  panel.Background=Brushes.Transparent;panel.CornerRadius=new CornerRadius(GlassRadius);
  panel.BorderThickness=new Thickness(0);panel.Margin=new Thickness(0);panel.Padding=new Thickness(0);
  var host=new Grid();
  host.Children.Add(new Border{Padding=new Thickness(12,10,12,13),Child=content});
  AddGlassLayers(host,GlassRadius,trans,false,0,P.Liquid);
  panel.Child=host;
  wrap.Children.Add(panel);
  head.Background=Brushes.Transparent;
  var grip=new Border{Background=Brushes.Transparent,HorizontalAlignment=HorizontalAlignment.Right,VerticalAlignment=VerticalAlignment.Bottom,Width=19,Height=19,Margin=new Thickness(0,0,3,3),Child=BoardLine("M5,14 L14,5 M10,14 L14,10","#99405A6B",1.4)};
  wrap.Children.Add(grip);
  BindMove(head,i,s,false);BindMove(grip,i,s,true);
  wrap.PreviewMouseRightButtonUp+=(a,e)=>{e.Handled=true;Choices(i,wrap);};
  return wrap;
 }

 public class AgendaItem {public string title,date,state;}
 public class Snapshot {public bool visible=true;public string[][] metrics,options;public AgendaItem[] tasks;public string plans,focus; }
 readonly List<Surface> research=new List<Surface>();
 DateTime chosen=DateTime.Today,lastDay=DateTime.Today;
 Snapshot snap;
 bool fresh;
 DateTime loaded;
 string feed=Path.Combine(Program.DesktopDir,"workbench.json");
 Surface countdownSurface;
 IEnumerable<Rect> Blocks(){
  foreach(var s in surfaces.Values.Concat(research))yield return s.Bounds;
  if(countdownSurface!=null)yield return countdownSurface.Bounds;
 }
 void DropCountdown(){var s=countdownSurface;countdownSurface=null;if(s!=null)try{s.Dispose();}catch{}}
 // Use free space on the left. On a narrow screen share the overview column vertically.
 Rect CountdownBounds(Rect[] rects){
  double gap=CardGap,top=CardTop;
  if(lens.countdownBox!=null&&lens.countdownBox.Length==4)return SavedResearch(3,Rect.Empty);
  double right=rects.Min(r=>r.Left)-gap;
  double width=Math.Min(302*scale,right-work.Left-gap);
  double available=work.Bottom-top-gap;
  double height=Math.Min(available,Math.Round(281*scale));
  if(width>=MinCardWidth(3))return new Rect(right-width,top,width,height);
  for(int i=0;i<2;i++){
   var r=rects[i];
   if(r.Width<MinCardWidth(3)||r.Height<362*scale+gap)continue;
   double low=Math.Round(Math.Min(height,Math.Max(180*scale,r.Height*.42)));
   rects[i]=new Rect(r.X,r.Y,r.Width,r.Height-low-gap);
   return new Rect(r.X,r.Bottom-low,r.Width,low);
  }
  // Share the automatic row when there isn't enough height for a second row.
  double total=MinCardWidth(0)+MinCardWidth(1)+MinCardWidth(2)+MinCardWidth(3)+5*gap;
  if(work.Width>=total){
   double extra=(work.Width-total)/4,x=work.Left+gap,first=MinCardWidth(3)+extra;
   var box=new Rect(x,top,first,available);x+=first+gap;
   for(int i=0;i<3;i++){
    double w=MinCardWidth(i)+extra;rects[i]=new Rect(x,top,w,available);x+=w+gap;
   }
   return box;
  }
  return new Rect(work.Left+gap,top,MinCardWidth(3),height);
 }
 void DropResearch(){DropCountdown();ClearSleep();foreach(var s in research)try{s.Dispose();}catch{}research.Clear();}
 internal void ManageResearch(){ShowPanel();}
 void ResearchLayout(){
  if(snap!=null&&!snap.visible){DropResearch();return;}
  if(test||!Strips||host==IntPtr.Zero){DropResearch();return;}
  double h=work.Bottom-CardTop-CardGap;
  if(h<210*scale||work.Width<1000*scale){DropResearch();return;}
  if(research.Any(x=>!x.Alive))DropResearch();
  var bounds=CardRects();
  if(!lens.countdownVisible)DropCountdown();
  else{
   if(countdownSurface!=null&&!countdownSurface.Alive)DropCountdown();
   if(countdownSurface==null)countdownSurface=new Surface(host,"Countdown");
   countdownSurface.Position(CountdownBounds(bounds),false);
  }
  for(int i=0;i<3;i++){
   if(research.Count<=i)research.Add(new Surface(host,"Research"+i));
   research[i].Position(bounds[i],false);
  }
  RefreshResearch(true);
 }
 void RefreshResearch(bool force=false){
  if(!Strips||ending||test||!ready||sizingCard||currentMenu!=null)return;
  try{
   var t=File.GetLastWriteTimeUtc(feed);
   bool ok=DateTime.UtcNow-t<TimeSpan.FromSeconds(24);
   if(lastDay!=DateTime.Today){if(chosen==lastDay){chosen=DateTime.Today;scrollAgenda=0;}lastDay=DateTime.Today;force=true;}
   if(!force&&t==loaded&&fresh==ok)return;
   bool sample=t!=loaded&&File.Exists(feed);
   if(sample){
    if(t-loaded>TimeSpan.FromSeconds(30))trends.Clear();
    using(var f=new FileStream(feed,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete))
    using(var sr=new StreamReader(f))snap=new JavaScriptSerializer().Deserialize<Snapshot>(sr.ReadToEnd());
    loaded=t;
   }
   if(snap!=null&&!snap.visible){if(research.Count!=0){DropResearch();ScheduleBoard();}return;}
   if(!ok&&snap!=null&&snap.visible){snap=null;trends.Clear();}
   if(research.Count!=3){if(!force&&snap!=null)ScheduleBoard();return;}
   if(force)RenderResearch(3);
   var source=lens.picks!=null&&snap?.options!=null?snap.options.Where(row=>lens.picks.Contains(row[1])):snap?.metrics;
   string meter=string.Join("|",(source??Enumerable.Empty<string[]>()).Select(row=>string.Join(",",row)));
   bool meterChanged=force||fresh!=ok||meter!=stampMeter||(sample&&ok);
   bool tasksChanged=force||fresh!=ok||stampTasks!=string.Join("|",(snap?.tasks??new AgendaItem[0]).Select(x=>x.title+x.date+x.state))+snap?.plans+snap?.focus;
   if(!ok){summaryData=null;nextSummary=DateTime.MinValue;ClearSleep();}
   fresh=ok;
   if(meterChanged){if(fresh&&sample)SampleTrends();stampMeter=meter;RenderResearch(0);}
   if(tasksChanged){
    stampTasks=string.Join("|",(snap?.tasks??new AgendaItem[0]).Select(x=>x.title+x.date+x.state))+snap?.plans+snap?.focus;
    RenderResearch(1);RenderResearch(2);
   }
  }catch(IOException){}catch(Exception){fresh=false;}
 }
 string stampTasks,stampMeter;
 static SolidColorBrush BoardInk(string hex)=>new SolidColorBrush((Color)ColorConverter.ConvertFromString(hex));
 const string dark="#0A1E2F",calMuted="#2A4458",teal="#005450";
 static TextBlock Txt(string s,double size=14,string c=dark,bool bold=false,bool halo=false){
  var t=new TextBlock{Text=s,Foreground=BoardInk(c),FontSize=size,FontWeight=bold?FontWeights.SemiBold:FontWeights.Normal,TextTrimming=TextTrimming.CharacterEllipsis,VerticalAlignment=VerticalAlignment.Center,Margin=new Thickness(4,1,4,1)};
  if(halo)Legible(t);return t;
 }
 DockPanel CardHeading(int i,FrameworkElement detail,bool narrow=false){
  string[] marks={"M1.5,10 H5 L8,3 L12,17 L15,10 H18.5","M2,5 L3.5,6.5 L6.5,3 M10,5 H18 M2,11 L3.5,12.5 L6.5,9 M10,11 H18 M3,17 H5 M10,17 H18","M2,4 H18 V18 H2 Z M6,2 V6 M14,2 V6 M2,8 H18 M6,12 H7 M10,12 H11 M6,15 H7"};
  var head=new DockPanel{Height=29,Margin=new Thickness(1,0,1,7),Background=Brushes.Transparent};
  if(detail!=null){DockPanel.SetDock(detail,Dock.Right);head.Children.Add(detail);}
  if(!narrow){
   var mark=BoardLine(i==3?"M4,2 H16 M4,18 H16 M5,2 V5 C5,8 9,9 10,10 C11,9 15,8 15,5 V2 M5,18 V15 C5,12 9,11 10,10 C11,11 15,12 15,15 V18":marks[i],teal,1.7);
   mark.Margin=new Thickness(1,0,4,0);head.Children.Add(mark);
  }
  head.Children.Add(Txt(i==0?(ShowOverview?"科研工作台":"设备监控"):i==1?"事务":i==3?"倒计时":"任务日历",narrow?14:16,dark,true,false));
  DockPanel.SetDock(head,Dock.Top);return head;
 }
 // Keep the user's position on every metric refresh. The native window forwards the wheel.
 void AttachScroll(DockPanel root,FrameworkElement body,Surface s,bool meter){
  var host=new Grid{ClipToBounds=true};
  var viewer=new ScrollViewer{Content=body,VerticalScrollBarVisibility=ScrollBarVisibility.Hidden,
   HorizontalScrollBarVisibility=ScrollBarVisibility.Disabled,CanContentScroll=false,Focusable=false,
   Padding=new Thickness(0),Background=Brushes.Transparent};
  var thumb=new Border{Width=3,CornerRadius=new CornerRadius(2),Background=BoardInk("#79506981"),
   HorizontalAlignment=HorizontalAlignment.Right,VerticalAlignment=VerticalAlignment.Top,
   Visibility=Visibility.Collapsed,IsHitTestVisible=false};
  host.Children.Add(viewer);host.Children.Add(thumb);root.Children.Add(host);
  s.Viewport=viewer;
  var saved=meter?scrollMeter:scrollAgenda;
  if(saved>0)viewer.ScrollToVerticalOffset(saved);
  viewer.ScrollChanged+=(sender,e)=>{
   if(s.Viewport!=viewer||viewer.ViewportHeight<1)return;
   if(meter)scrollMeter=viewer.VerticalOffset;else scrollAgenda=viewer.VerticalOffset;
   thumb.Visibility=viewer.ScrollableHeight>1?Visibility.Visible:Visibility.Collapsed;
   if(viewer.ScrollableHeight<=1)return;
   var h=viewer.ViewportHeight;
   thumb.Height=Math.Min(h,Math.Max(15,h*h/viewer.ExtentHeight));
   thumb.Margin=new Thickness(0,(h-thumb.Height)*viewer.VerticalOffset/viewer.ScrollableHeight,0,0);
  };
  s.OnWheel=d=>{
   if(d==0||viewer.ScrollableHeight<=0)return;
   viewer.ScrollToVerticalOffset(Clamp(viewer.VerticalOffset-d*(meter?38:56)/120d,0,viewer.ScrollableHeight));
  };
 }
 void Pick(DateTime day){chosen=day;scrollAgenda=0;RenderResearch(1);RenderResearch(2);}
 // ===================== 设备监控 · 仪表盘卡片 =====================
 // 借鉴开源项目 TrafficMonitor（紧凑监控条 + 趋势）、Glances / btop（环形仪表 + 分区卡片）
 // 与 Rainmeter 皮肤（圆环进度、分块磁贴）的呈现方式：按卡片当前尺寸自适应布局，
 // 拖右下角即可在“紧凑小组件 / 仪表盘 / 宽屏双列”之间自由调整。
 const string dashInk="#0A1E2F",dashSub="#284458",dashMuted="#3C566C",dashTeal="#00615C",dashBlue="#0A5FC4",dashLine="#200F3952";
 readonly Dictionary<string,List<double>> trends=new Dictionary<string,List<double>>();
 static Color DCol(string hex){return (Color)ColorConverter.ConvertFromString(hex);}
 static bool MetricMissing(string v){
  if(string.IsNullOrEmpty(v))return true;
  foreach(char c in v)if(char.IsDigit(c))return false;
  return true;
 }
 static double? PercentOf(string s){
  if(string.IsNullOrEmpty(s))return null;
  int i=s.IndexOf('%');if(i<=0)return null;
  int j=i-1;while(j>=0&&(char.IsDigit(s[j])||s[j]=='.'))j--;
  double v;if(double.TryParse(s.Substring(j+1,i-j-1),NumberStyles.Float,CultureInfo.InvariantCulture,out v))return Math.Max(0,Math.Min(100,v));
  return null;
 }
 static double? RateKB(string s){
  if(string.IsNullOrEmpty(s)||MetricMissing(s))return null;
  int i=0;while(i<s.Length&&!(char.IsDigit(s[i])||s[i]=='.'))i++;
  int j=i;while(j<s.Length&&(char.IsDigit(s[j])||s[j]=='.'))j++;
  double v;if(!double.TryParse(s.Substring(i,j-i),NumberStyles.Float,CultureInfo.InvariantCulture,out v))return null;
  double mult=1;
  if(j<s.Length){
   char u=char.ToUpperInvariant(s[j]);
   if(u=='M')mult=1024;else if(u=='G')mult=1048576;else if(u=='T')mult=1073741824;else if(u=='B')mult=1.0/1024;
  }
  return v*mult;
 }
 static string SecondToken(string s){
  if(string.IsNullOrEmpty(s))return "";
  int i=s.IndexOf('%');if(i<0)return "";
  string rest=s.Substring(i+1).Trim();if(rest.Length==0)return "";
  int k=rest.IndexOfAny(new[]{' ','\t'});
  string tok=(k<0?rest:rest.Substring(0,k)).Trim();
  return MetricMissing(tok)?"":tok;
 }
 void PushTrend(string key,double? v){
  if(!v.HasValue)return;
  List<double> l;if(!trends.TryGetValue(key,out l)){l=new List<double>();trends[key]=l;}
  l.Add(v.Value);if(l.Count>56)l.RemoveAt(0);
 }
 IList<double> Trend(string key){List<double> l;return trends.TryGetValue(key,out l)?(IList<double>)l:new double[0];}
 void SampleTrends(){
  if(snap?.metrics==null)return;
  foreach(var row in snap.metrics){
   if(row==null||row.Length<2)continue;
   switch(row[0]){
    case "处理器":PushTrend("cpu",PercentOf(row[1]));break;
    case "内存":PushTrend("ram",PercentOf(row[1]));break;
    case "显卡":PushTrend("gpu",PercentOf(row[1]));break;
    case "显存":PushTrend("vram",PercentOf(row[1]));break;
    case "下载":PushTrend("down",RateKB(row[1]));break;
    case "上传":PushTrend("up",RateKB(row[1]));break;
   }
  }
 }
 static TextBlock DashTxt(string s,double fs=12,string c=dashSub,bool bold=false,bool halo=false){
  var t=new TextBlock{Text=s,Foreground=BoardInk(c),FontSize=fs,FontWeight=bold?FontWeights.SemiBold:FontWeights.Normal,VerticalAlignment=VerticalAlignment.Center,TextTrimming=TextTrimming.CharacterEllipsis};
  if(halo)Legible(t);return t;
 }
 static TextBlock NumTxt(string s,double fs,string c=dashInk,bool bold=true){
  var t=DashTxt(s,fs,c,bold,false);t.FontFamily=new FontFamily("Segoe UI");return t;
 }
 static Brush Grad(string a,string b){
  var g=new LinearGradientBrush{StartPoint=new Point(0,0),EndPoint=new Point(1,1)};
  g.GradientStops.Add(new GradientStop(DCol(a),0));g.GradientStops.Add(new GradientStop(DCol(b),1));g.Freeze();return g;
 }
 Border DetailPane(Border pane,string hex){
  var detail=new SurfaceTone{original=DCol(hex),mode=lens?.solidCards==true?2:lens?.clearText==false?0:1};
  pane.SetValue(SurfaceToneProperty,detail);
  pane.Background=new SolidColorBrush(detail.Shade(GlassT,false,.5));
  return pane;
 }
 Border DashTile(UIElement child,double pad,string fill="#40FFFFFF",double radius=14){
  return DetailPane(new Border{BorderBrush=BoardInk(GlassT>=100?"#00FFFFFF":"#51FFFFFF"),BorderThickness=new Thickness(1),CornerRadius=new CornerRadius(radius),Padding=new Thickness(pad),Child=child,ClipToBounds=true},fill);
 }
 FrameworkElement Ring(double? pct,double size,double thick,Brush stroke){
  var g=new Grid{Width=size,Height=size,VerticalAlignment=VerticalAlignment.Center};
  double d=size;
  g.Children.Add(new Ellipse{Width=d,Height=d,StrokeThickness=thick,Stroke=BoardInk(dashLine),HorizontalAlignment=HorizontalAlignment.Center,VerticalAlignment=VerticalAlignment.Center});
  if(pct.HasValue&&pct.Value>0.4){
   double total=Math.PI*(d-thick)/thick;
   var arc=new Ellipse{Width=d,Height=d,StrokeThickness=thick,Stroke=stroke,StrokeStartLineCap=PenLineCap.Round,StrokeEndLineCap=PenLineCap.Round,HorizontalAlignment=HorizontalAlignment.Center,VerticalAlignment=VerticalAlignment.Center,RenderTransformOrigin=new Point(.5,.5),RenderTransform=new RotateTransform(-90)};
   double dash=Math.Max(.34,Math.Min(total,pct.Value/100.0*total));
   arc.StrokeDashArray=new DoubleCollection{dash,total*2+4};
   g.Children.Add(arc);
  }
  var lbl=DashTxt(pct.HasValue?((int)Math.Round(pct.Value))+"%":"—",Math.Round(size*(pct.HasValue&&pct.Value>=100?.22:.27)),pct.HasValue?dashInk:dashMuted,true,false);
  lbl.FontFamily=new FontFamily("Segoe UI");lbl.HorizontalAlignment=HorizontalAlignment.Center;lbl.VerticalAlignment=VerticalAlignment.Center;lbl.TextAlignment=TextAlignment.Center;lbl.Margin=new Thickness(0,0,0,1);
  g.Children.Add(lbl);
  return g;
 }
 void DrawSpark(Canvas canvas,IList<double> hist,double maxv,Color color,bool fill,double yBottom=29.4,double yRange=25.6){
  if(hist==null||hist.Count==0)return;
  if(maxv<=0)maxv=1;
  System.Func<double,double> yOf=v=>yBottom-Math.Max(0,Math.Min(1,v/maxv))*yRange;
  if(hist.Count==1){
   double y=yOf(hist[0]);
   canvas.Children.Add(new Line{X1=86,Y1=y,X2=99.4,Y2=y,Stroke=new SolidColorBrush(color),StrokeThickness=1.5,StrokeStartLineCap=PenLineCap.Round,StrokeEndLineCap=PenLineCap.Round});
   return;
  }
  var pts=new List<Point>();
  for(int i=0;i<hist.Count;i++){
   double x=100.0*i/(hist.Count-1);
   pts.Add(new Point(x,yOf(hist[i])));
  }
  if(fill){
   var poly=new Polygon{Points=new PointCollection()};
   foreach(var p in pts)poly.Points.Add(p);
   poly.Points.Add(new Point(100,30));poly.Points.Add(new Point(0,30));
   var g=new LinearGradientBrush{StartPoint=new Point(0,0),EndPoint=new Point(0,1)};
   g.GradientStops.Add(new GradientStop(Color.FromArgb(82,color.R,color.G,color.B),0));
   g.GradientStops.Add(new GradientStop(Color.FromArgb(0,color.R,color.G,color.B),1));g.Freeze();
   poly.Fill=g;canvas.Children.Add(poly);
  }
  var line=new Polyline{Points=new PointCollection(pts),Stroke=new SolidColorBrush(color),StrokeThickness=1.7,StrokeLineJoin=PenLineJoin.Round,StrokeStartLineCap=PenLineCap.Round,StrokeEndLineCap=PenLineCap.Round};
  canvas.Children.Add(line);
  var dot=new Ellipse{Width=3.2,Height=3.2,Fill=new SolidColorBrush(color)};
  Canvas.SetLeft(dot,pts[pts.Count-1].X-1.6);Canvas.SetTop(dot,pts[pts.Count-1].Y-1.6);canvas.Children.Add(dot);
 }
 FrameworkElement Spark(IList<double> hist,double? fixedMax,Color color,bool mini){
  var vb=new Viewbox{Stretch=Stretch.Fill,Height=mini?17:25,HorizontalAlignment=HorizontalAlignment.Stretch,VerticalAlignment=VerticalAlignment.Stretch};
  var canvas=new Canvas{Width=100,Height=30,ClipToBounds=true};
  canvas.Children.Add(new Line{X1=0,Y1=29.4,X2=100,Y2=29.4,Stroke=BoardInk("#260A1E2F"),StrokeThickness=.7});
  double maxv=0;
  if(fixedMax.HasValue)maxv=fixedMax.Value;
  else if(hist!=null){foreach(double v in hist)if(v>maxv)maxv=v;maxv=Math.Max(maxv,.001)*1.15;}
  DrawSpark(canvas,hist,maxv,color,true);
  vb.Child=canvas;return vb;
 }
 FrameworkElement SparkDual(IList<double> a,IList<double> b,Color ca,Color cb,bool mini){
  var vb=new Viewbox{Stretch=Stretch.Fill,Height=mini?17:27,HorizontalAlignment=HorizontalAlignment.Stretch,VerticalAlignment=VerticalAlignment.Stretch};
  var canvas=new Canvas{Width=100,Height=30,ClipToBounds=true};
  canvas.Children.Add(new Line{X1=0,Y1=29.4,X2=100,Y2=29.4,Stroke=BoardInk("#260A1E2F"),StrokeThickness=.7});
  double maxv=0;
  if(a!=null)foreach(double v in a)if(v>maxv)maxv=v;
  if(b!=null)foreach(double v in b)if(v>maxv)maxv=v;
  maxv=Math.Max(maxv,.001)*1.15;
  DrawSpark(canvas,a,maxv,ca,true);
  DrawSpark(canvas,b,maxv,cb,false);
  vb.Child=canvas;return vb;
 }
 FrameworkElement HeroTile(string caption,string sub,double? pct,IList<double> hist,string colorA,string colorB,bool spark,bool mini,bool roomy){
  double size=roomy?64:(mini?49:58),thick=roomy?6:(mini?4.5:5);
  var g=new Grid();g.ColumnDefinitions.Add(new ColumnDefinition{Width=GridLength.Auto});g.ColumnDefinitions.Add(new ColumnDefinition{Width=new GridLength(1,GridUnitType.Star)});
  g.Children.Add(Ring(pct,size,thick,Grad(colorA,colorB)));
  var sp=new StackPanel{Margin=new Thickness(mini?7:10,0,0,0),VerticalAlignment=VerticalAlignment.Center};
  sp.Children.Add(DashTxt(caption,mini?12.5:14,dashInk,true));
  var subT=DashTxt(sub,mini?11:12,dashSub,false);subT.Margin=new Thickness(0,2,0,0);sp.Children.Add(subT);
  if(spark){
   var sk=Spark(hist,pct.HasValue?100:(double?)null,DCol(colorB),mini&&!roomy);sk.Margin=new Thickness(0,roomy?8:5,0,0);sp.Children.Add(sk);
  }
  Grid.SetColumn(sp,1);g.Children.Add(sp);
  var tile=DashTile(g,mini?8:10,"#67FFFFFF",12);
  tile.Height=mini?(spark?80:68):(spark?94:82);
  return tile;
 }
 FrameworkElement NetCol(string caption,string value,string color,bool mini){
  var sp=new StackPanel();
  sp.Children.Add(DashTxt(caption,mini?10.5:11,color,true));
  var v=NumTxt(string.IsNullOrEmpty(value)?"—":value,mini?15:18,MetricMissing(value)?dashMuted:dashInk,true);
  v.Margin=new Thickness(0,1,0,0);sp.Children.Add(v);
  return sp;
 }
 FrameworkElement NetTile(string down,string up,string today,IList<double> dh,IList<double> uh,bool spark,bool mini){
  var root=new StackPanel();
  var top=new DockPanel{LastChildFill=true,Margin=new Thickness(0,0,0,mini?2:5)};
  var cap=DashTxt("网络",mini?11.5:12.5,dashInk,true);DockPanel.SetDock(cap,Dock.Left);top.Children.Add(cap);
  if(today!=null){
   var st=new StackPanel{Orientation=Orientation.Horizontal,HorizontalAlignment=HorizontalAlignment.Right,VerticalAlignment=VerticalAlignment.Center};
   st.Children.Add(DashTxt(mini?"今日 ":"今日流量 ",mini?10:10.5,dashSub,false,true));
   st.Children.Add(NumTxt(today,mini?11.5:12.5,MetricMissing(today)?dashMuted:dashInk,true));
   top.Children.Add(st);
  }
  root.Children.Add(top);
  var vals=new UniformGrid{Columns=down!=null&&up!=null?2:1};
  if(down!=null)vals.Children.Add(NetCol("↓ 下载",down,dashTeal,mini));else dh=null;
  if(up!=null)vals.Children.Add(NetCol("↑ 上传",up,dashBlue,mini));else uh=null;
  if(vals.Children.Count>0)root.Children.Add(vals);
  if(spark&&((dh!=null&&dh.Count>0)||(uh!=null&&uh.Count>0))){
   var sd=SparkDual(dh,uh,DCol(dashTeal),DCol(dashBlue),mini);sd.Margin=new Thickness(0,5,0,0);root.Children.Add(sd);
  }
  return DashTile(root,mini?8:10,"#5CFFFFFF",12);
 }
 FrameworkElement BarRow(string label,string value,double? pct,string color,string extra){
  var sp=new StackPanel{Margin=new Thickness(0,0,0,6)};
  var line=new DockPanel{LastChildFill=true};
  var val=NumTxt(string.IsNullOrEmpty(value)?"—":value,13.5,dashInk,true);DockPanel.SetDock(val,Dock.Right);val.Margin=new Thickness(6,0,0,0);line.Children.Add(val);
  var left=new StackPanel{Orientation=Orientation.Horizontal};
  left.Children.Add(DashTxt(label,12,dashSub,true));
  if(!string.IsNullOrEmpty(extra)){var ex=DashTxt(extra,10.5,dashSub,false);ex.Margin=new Thickness(6,0,0,0);left.Children.Add(ex);}
  line.Children.Add(left);sp.Children.Add(line);
  var track=new Grid{Height=5,Margin=new Thickness(0,5,0,0)};
  track.Children.Add(new Border{Background=BoardInk("#240A1E2F"),CornerRadius=new CornerRadius(2.5)});
  if(pct.HasValue&&pct.Value>0){
   var fg=new Grid{ClipToBounds=true};
   fg.ColumnDefinitions.Add(new ColumnDefinition{Width=new GridLength(Math.Max(.005,pct.Value/100.0),GridUnitType.Star)});
   fg.ColumnDefinitions.Add(new ColumnDefinition{Width=new GridLength(Math.Max(.005,1-pct.Value/100.0),GridUnitType.Star)});
   var fill=new Border{Background=BoardInk(color),CornerRadius=new CornerRadius(2.5)};Grid.SetColumn(fill,0);fg.Children.Add(fill);track.Children.Add(fg);
  }
  sp.Children.Add(track);return sp;
 }
 DockPanel BuildMeterCard(DockPanel root,double w,double h,Surface s){
  ReadLens();
  double cw=Math.Max(80,w-24),ch=Math.Max(60,h-24);
  // 顶部标题与状态
  var pill=new StackPanel{Orientation=Orientation.Horizontal,HorizontalAlignment=HorizontalAlignment.Right,VerticalAlignment=VerticalAlignment.Center};
  pill.Children.Add(new Ellipse{Width=7,Height=7,Fill=BoardInk(fresh?"#0E9F6E":"#8296A8"),VerticalAlignment=VerticalAlignment.Center,Margin=new Thickness(0,0,5,0)});
  pill.Children.Add(DashTxt(fresh?"实时":"离线",11,fresh?dashTeal:dashMuted,true,false));
  var pillBox=new Border{Background=BoardInk(fresh?"#90DAFFF2":"#80FFFFFF"),CornerRadius=new CornerRadius(12),Padding=new Thickness(9,3,9,4),Child=pill,VerticalAlignment=VerticalAlignment.Center};
  var head=MeterHeading(w,pillBox);root.Children.Add(head);
  if(fresh&&snap!=null&&NeedsSleep)UpdateSleep();
  else ClearSleep();
  if(fresh&&snap!=null&&lens.health){
   var healthBody=new StackPanel{VerticalAlignment=VerticalAlignment.Top};
   HealthView(healthBody,cw);AttachScroll(root,healthBody,s,true);return head;
  }

  // 读取指标行
  var rows=fresh?snap?.metrics:null;
  bool picksMode=!ShowOverview&&lens.picks!=null&&snap?.options!=null;
  if(rows!=null&&picksMode){
   var lookup=snap.options.Where(x=>x!=null&&x.Length>=5&&x[1]!=null).GroupBy(x=>x[1]).ToDictionary(g=>g.Key,g=>g.First());
   rows=lens.picks.Where(k=>lookup.ContainsKey(k)).Select(k=>new[]{lookup[k][3],lookup[k][4]}).ToArray();
  }
  if(rows==null&&(!ShowOverview||!fresh||snap==null)){
   var wait=DashTxt("等待科研工作台连接…",12,dashMuted,false);wait.HorizontalAlignment=HorizontalAlignment.Center;wait.Margin=new Thickness(0,18,0,0);
   root.Children.Add(wait);s.OnWheel=null;s.Viewport=null;return head;
  }
  var body=new StackPanel{VerticalAlignment=VerticalAlignment.Top};
  if(ShowOverview){
   BuildOverview(body,rows??new string[0][],cw,ch);
   AttachScroll(root,body,s,true);return head;
  }
  if(ShowSpace)UpdateDisks();
  // Use the graphic dashboard for standard combinations. The individual
  // hardware sensor list keeps its exact labels, order and missing readings.
  if(cw>=268&&ch>=300&&(!picksMode||lens.picks.All(k=>k.StartsWith("@")))){
   RichDashboard(body,rows,cw,ch);
   AttachScroll(root,body,s,true);return head;
  }
  string cpuVal=null,ramVal=null,downVal=null,upVal=null,todayVal=null;
  var others=new List<string[]>();
  foreach(var r in rows){
   if(r==null||r.Length<2)continue;
   switch(r[0]){
    case "处理器":cpuVal=r[1];break;
    case "内存":ramVal=r[1];break;
    case "下载":downVal=r[1];break;
    case "上传":upVal=r[1];break;
    case "今日流量":todayVal=r[1];break;
    default:others.Add(r);break;
   }
  }
  double? cpuPct=PercentOf(cpuVal),ramPct=PercentOf(ramVal);
  var avail=new List<string[]>();var missingNames=new List<string>();
  foreach(var r in others){
   if(MetricMissing(r[1])){missingNames.Add(r[0]);}else avail.Add(r);
  }
  bool compact=ch<250||cw<144;
  if(compact){
   if(cpuVal!=null)body.Children.Add(BarRow("处理器",cpuPct.HasValue?((int)Math.Round(cpuPct.Value))+"%":cpuVal,cpuPct,"#0A8F86",SecondToken(cpuVal)));
   if(ramVal!=null)body.Children.Add(BarRow("内存",ramPct.HasValue?((int)Math.Round(ramPct.Value))+"%":ramVal,ramPct,"#2E6FD6",SecondToken(ramVal)==""?"":SecondToken(ramVal)+" 已用"));
   if(downVal!=null||upVal!=null||todayVal!=null){
    var st=new StackPanel{Margin=new Thickness(0,1,0,6)};
    var l1=new DockPanel{LastChildFill=true};
    var t1=DashTxt("网络",11.5,dashInk,true);DockPanel.SetDock(t1,Dock.Left);l1.Children.Add(t1);
    if(todayVal!=null){
     var ts=new StackPanel{Orientation=Orientation.Horizontal,HorizontalAlignment=HorizontalAlignment.Right};
     ts.Children.Add(DashTxt("今日 ",10,dashMuted,false));ts.Children.Add(NumTxt(todayVal,11,MetricMissing(todayVal)?dashMuted:dashInk,true));
     l1.Children.Add(ts);
    }
    st.Children.Add(l1);
    var l2=new StackPanel{Orientation=Orientation.Horizontal,Margin=new Thickness(0,3,0,0)};
    if(downVal!=null){
     var ad=DashTxt("↓",11,dashTeal,true);ad.Margin=new Thickness(0,0,2,0);l2.Children.Add(ad);
     var dv=NumTxt(string.IsNullOrEmpty(downVal)?"—":downVal,12.5,MetricMissing(downVal)?dashMuted:dashInk,true);dv.Margin=new Thickness(0,0,12,0);l2.Children.Add(dv);
    }
    if(upVal!=null){
     var au=DashTxt("↑",11,dashBlue,true);au.Margin=new Thickness(0,0,2,0);l2.Children.Add(au);
     l2.Children.Add(NumTxt(string.IsNullOrEmpty(upVal)?"—":upVal,12.5,MetricMissing(upVal)?dashMuted:dashInk,true));
    }
    if(l2.Children.Count>0)st.Children.Add(l2);
    body.Children.Add(st);
   }
  }else{
   bool twoCol=cw>=300&&cpuVal!=null&&ramVal!=null;
   bool spark=ch>=330;
   bool mini=cw<224||(twoCol&&cw<405);
   bool roomy=!twoCol&&!mini&&ch>=500;
   if(cpuVal!=null||ramVal!=null){
    var heroes=new UniformGrid{Columns=twoCol?2:1};
    if(cpuVal!=null){
     string csub=SecondToken(cpuVal);if(csub=="")csub=cpuPct.HasValue?"实时负载":cpuVal;
     var ht=HeroTile("处理器",csub,cpuPct,Trend("cpu"),"#00857A","#0A67C7",spark,mini,roomy);
     ht.Margin=new Thickness(0,0,twoCol?4:0,8);heroes.Children.Add(ht);
    }
    if(ramVal!=null){
     string used=SecondToken(ramVal);string rsub=used==""?(ramPct.HasValue?"实时占用":ramVal):(mini?used:used+" 已用");
     var ht=HeroTile("内存",rsub,ramPct,Trend("ram"),"#2E6FD6","#0B4FA8",spark,mini,roomy);
     ht.Margin=new Thickness(twoCol?4:0,0,0,8);heroes.Children.Add(ht);
    }
    body.Children.Add(heroes);
   }
   if(downVal!=null||upVal!=null||todayVal!=null){
    var nt=NetTile(downVal,upVal,todayVal,Trend("down"),Trend("up"),spark,cw<250||ch<420);nt.Margin=new Thickness(0,0,0,8);body.Children.Add(nt);
   }
  }
  var showExtras=picksMode?others:avail;
  if(showExtras.Count>0){
   // Share one translucent surface across related measurements to reduce visual noise.
   int cols=cw>=400?2:1;
   var table=new UniformGrid{Columns=cols};
   int n=(showExtras.Count+cols-1)/cols;
   body.Measure(new Size(cw,double.PositiveInfinity));
   double rowHeight=Clamp(Math.Floor((ch-50-body.DesiredSize.Height)/n),compact?26:29,38);
   for(int k=0;k<showExtras.Count;k++){
    var row=showExtras[k];bool dim=MetricMissing(row[1]);
    var dp=new DockPanel{LastChildFill=true};
    var value=NumTxt(dim&&string.IsNullOrEmpty(row[1])?"—":row[1],13,dim?dashMuted:dashInk,true);
    DockPanel.SetDock(value,Dock.Right);value.Margin=new Thickness(6,0,0,0);dp.Children.Add(value);
    dp.Children.Add(DashTxt(row[0],12.5,dim?dashMuted:dashSub));
    var line=new Border{Child=dp,Height=rowHeight,Margin=new Thickness(6,0,6,0),
     BorderBrush=BoardInk("#20344D61"),BorderThickness=new Thickness(0,k>=cols?1:0,0,0),ToolTip=row[0]+"   "+row[1]};
    table.Children.Add(line);
   }
   body.Children.Add(DashTile(table,5,"#62FFFFFF",12));
  }else if(rows.Length==0&&!ShowUptime&&!ShowSpace){
   body.Children.Add(Txt("右键选择监控指标",12,dashSub));
  }
  if(!compact&&!picksMode&&missingNames.Count>0){
   string names=string.Join("、",missingNames.Take(4))+(missingNames.Count>4?" 等 "+missingNames.Count+" 项":"");
   var ft=DashTxt("未接入："+names,10.5,dashMuted,false,false);ft.Margin=new Thickness(1,3,1,0);ft.Width=Math.Max(40,cw-2);ft.ToolTip=string.Join("、",missingNames);
   body.Children.Add(ft);
  }
  if(ShowSpace)body.Children.Add(StorageTile(cw));
  if(ShowUptime)body.Children.Add(TimeTile(null,cw));
  AttachScroll(root,body,s,true);
  return head;
 }
 void ApplyResearchSize(int i,double widthDip,double heightDip){
  ReadLens();
  var b=research.Count>i?research[i].Bounds:Rect.Empty;
  double top=CardTop;
  double left=b.IsEmpty?work.Left+work.Width*.30:b.X;
  double sw=widthDip*scale;
  double sh=heightDip<=0?work.Bottom-top-CardGap:heightDip*scale;
  var r=LimitResearch(i,new Rect(left,b.IsEmpty?top:Math.Max(top,b.Y),sw,sh));
  lens.boxes[i]=new[]{(r.X-work.X)/work.Width,(r.Y-work.Y)/work.Height,r.Width/work.Width,r.Height/work.Height};
  SaveLens();Later(ResearchLayout);
 }

 static string IsoDay(DateTime d)=>d.ToString("yyyy-MM-dd",CultureInfo.InvariantCulture);
 static string ShortDay(DateTime d)=>d.ToString(d.Year==DateTime.Today.Year?"M月d日":"yyyy年M月d日");
 static string WeekLabel(DateTime d)=>"周"+"日一二三四五六"[(int)d.DayOfWeek];
 static TextBlock TwoLines(string title,double font,string color,int lines=2,bool bold=false){
  var t=Txt(title,font,color,bold,false);
  t.Margin=new Thickness(0);
  t.TextWrapping=TextWrapping.Wrap;t.LineHeight=Math.Ceiling(font*1.42);
  t.LineStackingStrategy=LineStackingStrategy.BlockLineHeight;t.MaxHeight=lines*t.LineHeight;
  t.ToolTip=title;return t;
 }
 Border Sheet(UIElement child,string bg,double pad=9,double radius=11){
  return DetailPane(new Border{Child=child,Padding=new Thickness(pad),CornerRadius=new CornerRadius(radius)},bg);
 }
 static void Tappable(Border b,Action clicked,string hint){
  b.Cursor=Cursors.Hand;b.ToolTip=hint;
  // Preserve the sampled backing and ink while hovering a translucent card.
  var normal=b.Background;var outline=b.BorderBrush;
  b.MouseEnter+=(sender,e)=>{
   if(b.GetValue(SurfaceToneProperty)!=null){b.BorderBrush=BoardInk("#C781EBFF");return;}
   if(normal is SolidColorBrush brush&&brush.Color.A<150)b.Background=BoardInk("#25FFFFFF");
  };
  b.MouseLeave+=(sender,e)=>{
   if(b.GetValue(SurfaceToneProperty)==null)b.Background=normal;else b.BorderBrush=outline;
  };
  b.MouseLeftButtonDown+=(sender,e)=>e.Handled=true;
  b.MouseLeftButtonUp+=(sender,e)=>{e.Handled=true;clicked();};
 }
 Border AgendaRow(AgendaItem item,DateTime? day,bool future,bool narrow){
  bool done=item.state=="done",late=!done&&day.HasValue&&day.Value<DateTime.Today;
  string ink=done?calMuted:late?"#8C381C":teal;
  var row=new DockPanel();
  if(future){
   var when=day.Value;
   var tag=new StackPanel{Width=narrow?46:62,VerticalAlignment=VerticalAlignment.Center};
   var date=Txt(when.ToString("M/d",CultureInfo.InvariantCulture),narrow?13:14,teal,true);
   date.HorizontalAlignment=HorizontalAlignment.Center;tag.Children.Add(date);
   int left=(when-DateTime.Today).Days;
   string label=when.Year==DateTime.Today.Year?WeekLabel(when):when.Year+"年";
   var dow=Txt(label,11,calMuted);dow.HorizontalAlignment=HorizontalAlignment.Center;tag.Children.Add(dow);
   row.Children.Add(new Border{Child=tag,BorderThickness=new Thickness(0,0,1,0),BorderBrush=BoardInk("#340F5361"),Margin=new Thickness(0,0,10,0)});
   if(!narrow){
    var delta=Txt(left==1?"明天":left==2?"后天":left+" 天后",12,left<8?teal:calMuted,left<8);
    delta.Margin=new Thickness(9,0,4,0);DockPanel.SetDock(delta,Dock.Right);row.Children.Add(delta);
   }
   row.Children.Add(TwoLines(item.title,narrow?12:14,dark,2,true));
  }else{
   var indicator=new Border{Width=3,Background=BoardInk(done?"#8399A3":late?"#BE5932":"#057D70"),CornerRadius=new CornerRadius(2),Margin=new Thickness(4,1,11,1)};
   row.Children.Add(indicator);
   var stack=new StackPanel();
   var title=TwoLines(item.title,narrow?13:14,done?calMuted:dark,3,true);
   if(done)title.TextDecorations=TextDecorations.Strikethrough;
   stack.Children.Add(title);
   string status=done?"已完成":late?"逾期":item.state=="doing"?"进行中":"待办";
   var state=Txt(status+"   ·   "+(day.HasValue?ShortDay(day.Value)+"  "+WeekLabel(day.Value):"未定日期"),12,ink);
   state.Margin=new Thickness(0,3,0,0);stack.Children.Add(state);row.Children.Add(stack);
  }
  var card=Sheet(row,late?"#9BFFEDE2":"#6DFFFFFF",9);
  card.Margin=new Thickness(0,0,0,6);
  if(future)Tappable(card,()=>Pick(day.Value),ShortDay(day.Value)+"  "+item.title);
  return card;
 }
 internal static IEnumerable<AgendaItem> Upcoming(AgendaItem[] tasks,DateTime day,int range){
  return tasks.Where(t=>t!=null&&t.state!="done"&&DateTime.TryParseExact(t.date,"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out var d)
   &&d>day.Date&&(range==0||(d-day.Date).Days<=range)).OrderBy(t=>t.date,StringComparer.Ordinal).Take(6);
 }
 DockPanel AgendaView(DockPanel root,Surface s,double w,AgendaItem[] tasks){
  bool today=chosen==DateTime.Today,narrow=w<314;
  string iso=IsoDay(chosen);
  var lines=tasks.Where(t=>lens.completed||t.state!="done")
   .Where(t=>t.date==iso||(today&&t.state!="done"&&(string.IsNullOrEmpty(t.date)?lens.undated:lens.late&&string.CompareOrdinal(t.date,iso)<0)))
   .OrderBy(t=>t.state=="done"?3:string.IsNullOrEmpty(t.date)?2:t.date==iso?1:0).ThenBy(t=>t.date).ToList();
  var heading=Txt((today?"今天  ":"")+chosen.ToString("M月d日")+"  "+WeekLabel(chosen),narrow?12:13,teal,true);
  var head=CardHeading(1,heading,narrow);root.Children.Add(head);
  var list=new StackPanel();
  if(lens.summary){
   var summary=new DockPanel();
   var count=Txt(lines.Count+" 项",12,calMuted,true);DockPanel.SetDock(count,Dock.Right);summary.Children.Add(count);
   string summaryText=today?"今日计划 "+(snap?.plans??"—")+"     专注 "+(snap?.focus??"—"):"当日任务";
   var desc=Txt((fresh?"":"上次同步 · ")+summaryText,narrow?11.5:13,calMuted,true);
   desc.ToolTip=desc.Text;summary.Children.Add(desc);
   var stat=Sheet(summary,"#5FFFFFFF",8);
   stat.Margin=new Thickness(0,0,0,7);list.Children.Add(stat);
  }
  if(lines.Count==0){
   var empty=Txt(snap==null?"等待工作台同步":today?"今天没有安排":"当天没有安排",14,calMuted);
   empty.Margin=new Thickness(7,12,4,10);list.Children.Add(empty);
  }
  foreach(var item in lines){
   DateTime d;
   var valid=DateTime.TryParseExact(item.date,"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out d);
   list.Children.Add(AgendaRow(item,valid?d:(DateTime?)null,false,narrow));
  }
  // Upcoming dates are separate from the chosen day's totals. Never treat past tasks as upcoming.
  if(today&&lens.upcoming){
   var after=Upcoming(tasks,chosen,lens.upcomingDays);
   bool first=true;
   foreach(var item in after){
    DateTime d;
    if(!DateTime.TryParseExact(item.date,"yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out d))continue;
    if(first){
     var label=Txt(lens.upcomingDays>0?"未来 "+lens.upcomingDays+" 天":"接下来",14,dark,true);
     label.Margin=new Thickness(5,12,5,9);list.Children.Add(label);first=false;
    }
    list.Children.Add(AgendaRow(item,d,true,narrow));
   }
  }
  AttachScroll(root,list,s,false);return head;
 }
 DockPanel CalendarView(DockPanel root,Surface s,double w,double h,AgendaItem[] tasks){
  bool tight=w<560||h<470;
  double fs=tight?13:15;
  var nav=new StackPanel{Orientation=Orientation.Horizontal,VerticalAlignment=VerticalAlignment.Center};
  foreach(int dir in new[]{-1,0,1}){
   FrameworkElement glyph=dir==0?(FrameworkElement)Txt("今天",13,teal,true):BoardLine(dir<0?"M12,5 L7,10 12,15":"M8,5 L13,10 8,15",teal);
   glyph.HorizontalAlignment=HorizontalAlignment.Center;
   var btn=Sheet(glyph,"#72FFFFFF",0,8);btn.Height=27;btn.Width=dir==0?53:30;btn.Margin=new Thickness(4,0,0,0);
   Tappable(btn,()=>Pick(dir==0?DateTime.Today:chosen.AddMonths(dir)),dir==0?"回到今天":dir<0?"上个月":"下个月");
   nav.Children.Add(btn);
  }
  var head=CardHeading(2,nav,w<420);root.Children.Add(head);
  var month=Txt(chosen.ToString("yyyy 年 M 月"),tight?14:16,teal,true);month.Margin=new Thickness(11,0,5,0);
  head.LastChildFill=false;head.Children.Add(month);
  var week=new UniformGrid{Columns=7,Rows=1,Height=tight?22:27,Margin=new Thickness(0,0,0,3)};
  int weekday=0;
  foreach(char ch in "一二三四五六日"){
   var t=Txt(ch.ToString(),tight?12:13,weekday++>=5?teal:calMuted,true);
   t.HorizontalAlignment=HorizontalAlignment.Center;week.Children.Add(t);
  }
  DockPanel.SetDock(week,Dock.Top);root.Children.Add(week);
  var cal=new UniformGrid{Rows=6,Columns=7};
  var start=new DateTime(chosen.Year,chosen.Month,1);
  start=start.AddDays(-(((int)start.DayOfWeek+6)%7));
  var byDate=tasks.Where(t=>lens.calDone||t.state!="done").ToLookup(x=>x.date);
  double cellH=(h-23-36-week.Height-3)/6-4;
  int maxLines=(int)Math.Min(3,Math.Max(0,Math.Floor((cellH-(tight?32:42))/Math.Ceiling((fs-2)*1.42))));
  for(int j=0;j<42;j++){
   var day=start.AddDays(j);
   var group=byDate[IsoDay(day)].OrderBy(x=>x.state=="done").ToList();
   bool sel=day==chosen,today=day==DateTime.Today,other=day.Month!=chosen.Month,weekend=j%7>=5;
   var stack=new StackPanel();var line=new DockPanel{LastChildFill=false};
   var number=Txt(day.Day.ToString(),fs,today?"White":other?"#4D6174":sel||weekend?teal:dark,true);
   number.Margin=new Thickness(0);number.HorizontalAlignment=HorizontalAlignment.Center;
   double side=tight?21:26;
   var disk=new Border{Width=side,Height=side,Background=today?BoardInk("#046F69"):Brushes.Transparent,CornerRadius=new CornerRadius(side/2),Child=number};
   line.Children.Add(disk);
   bool showTitle=lens.titles&&maxLines>=1&&group.Count>0;
   if(group.Count>0&&(!showTitle||group.Count>1)){
    var n=Txt(group.Count.ToString(),11,teal,true);n.Margin=new Thickness(3,0,3,0);n.HorizontalAlignment=HorizontalAlignment.Center;
    var badge=Sheet(n,"#9BD5F9F3",0,8);badge.MinWidth=16;badge.Height=16;badge.Margin=new Thickness(0,0,2,0);
    DockPanel.SetDock(badge,Dock.Right);line.Children.Add(badge);
   }
   stack.Children.Add(line);
   if(showTitle){
    bool done=group[0].state=="done";
    var t=TwoLines(group[0].title,fs-2,done?calMuted:teal,maxLines,!done);
    if(done)t.TextDecorations=TextDecorations.Strikethrough;
    var tag=Sheet(t,done?"#75FFFFFF":"#C9C8F4EB",3,5);tag.Margin=new Thickness(1,2,1,0);stack.Children.Add(tag);
   }
   string bg=sel?"#B8E0FFFA":other?"#52FFFFFF":weekend?"#7DDFF5FA":"#80FFFFFF";
   var cell=Sheet(stack,bg,tight?2:4,9);cell.Margin=new Thickness(2);
   cell.BorderThickness=new Thickness(1.5);cell.BorderBrush=sel?BoardInk("#087970"):Brushes.Transparent;
   cell.ClipToBounds=true;
   string hint=ShortDay(day)+"  "+WeekLabel(day);
   if(lens.titles&&group.Count>0)hint+="\n"+string.Join("\n",group.Select(t=>t.title));
   Tappable(cell,()=>Pick(day),hint);cal.Children.Add(cell);
  }
  root.Children.Add(cal);s.OnWheel=d=>{if(d!=0)Pick(chosen.AddMonths(d>0?-1:1));};return head;
 }
 FrameworkElement ResearchView(int i,Surface s,double w,double h){
  if(i==3)return CountdownView(s,w,h);
  var root=new DockPanel{LastChildFill=true};
  var panel=new Border{Child=root,ClipToBounds=true};
  var tasks=snap?.tasks??new AgendaItem[0];
  DockPanel head=i==0?BuildMeterCard(root,w,h,s):i==1?AgendaView(root,s,w,tasks):CalendarView(root,s,w,h,tasks);
  return Dress(panel,head,i,s);
 }
 void RenderResearch(int i){
  ReadLens();if(sizingCard)return;
  var s=i==3?countdownSurface:research[i];if(s==null||!s.Alive)return;
  var b=s.Bounds;
  s.Show(ResearchView(i,s,b.Width/s.Scale,b.Height/s.Scale),b);
 }
}
}
