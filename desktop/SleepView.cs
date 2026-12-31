using System;
using System.IO;
using System.Linq;
using System.Threading;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Media;

namespace DeskStacks {
 public partial class Panel {
  const string moonMark="M17.8,12.6 A8,8 0 0 1 7.4,2.2 A7.9,7.9 0 1 0 17.8,12.6 Z M14,2 V6 M12,4 H16";
  const string chartMark="M3,3 V17 H18 M7,13 V8 M11,13 V4 M15,13 V10";
  const string heartMark="M10,17 C8,15 2,11 2,7 Q2,1 7,3 L10,5 L13,3 Q18,1 18,7 C18,11 12,15 10,17 M5,9 H8 L9,7 L11,11 L12,9 H15";
  const string indigo="#423398",violetBar="#6154CF",mintBar="#008574";
  SleepData sleepData;
  bool sleepLoading,sleepChecked;
  DateTime sleepNext,readDay;
  DateTime? inspectedDay;
  static DateTime SleepToday=>DateTime.UtcNow.AddHours(8).Date;
  bool NeedsSleep=>lens.health||(ShowOverview&&(HasSection("sleep")||HasSection("steps")||HasSection("pulse")));
  static string HealthFolder=>Program.DesktopDir;
  void ClearSleep(){
   sleepData=null;sleepNext=DateTime.MinValue;sleepChecked=false;inspectedDay=null;
  }
  void UpdateSleep(){
   var day=SleepToday;
   if(test||sleepLoading||(sleepNext>DateTime.UtcNow&&readDay==day))return;
   if(readDay!=day)ClearSleep();
   sleepLoading=true;
   var dispatcher=W.Dispatcher;
   ThreadPool.QueueUserWorkItem(_=>{
    SleepData data=null;
    try{data=SleepData.Read(HealthFolder,day);}catch(Exception ex){System.Diagnostics.Debug.WriteLine(ex.GetType().Name);}
    if(dispatcher.HasShutdownStarted)return;
    dispatcher.BeginInvoke(new Action(()=>{
     sleepLoading=false;
     if(ending||!fresh||!NeedsSleep||research.Count!=3||day!=SleepToday){ClearSleep();return;}
     bool changed=!sleepChecked||data?.synced!=sleepData?.synced||data?.partial!=sleepData?.partial;
     sleepData=data;sleepChecked=true;readDay=day;sleepNext=DateTime.UtcNow.AddSeconds(15);
     if(changed&&!sizingCard&&currentMenu==null)RenderResearch(0);
    }));
   });
  }
  static string Duration(int? min){
   if(!min.HasValue)return "—";
   int n=min.Value;
   return n<60?n+" 分":n/60+" 小时 "+(n%60).ToString("00")+" 分";
  }
  static string CompactDuration(int? min)=>min.HasValue?(min.Value/60)+"h"+(min.Value%60).ToString("00"):"—";
  static int? AverageSleep(SleepDay[] week){
   var mean=week.Select(d=>(double?)d.sleep).Average();
   return mean.HasValue?(int?)Math.Round(mean.Value,MidpointRounding.AwayFromZero):null;
  }
  static string RecordedDate(DateTime date){
   var days=(SleepToday-date).Days;
   return (days==0?"今天  ":days==1?"昨天  ":"")+date.ToString(date.Year==SleepToday.Year?"M月d日":"yyyy/M/d");
  }
  // Keep missing dates in place. Until today's first sleep record arrives the
  // visible interval ends yesterday, even when yesterday itself has a gap.
  SleepDay[] SleepWeek(int offset=0){
   int end=sleepData.days[14].sleep.HasValue?14:13;
   return sleepData.days.Skip(end-6-offset*7).Take(7).ToArray();
  }
  void InspectSleep(DateTime? day){
   inspectedDay=day;
   Later(()=>{if(!ending&&lens.health&&research.Count==3)RenderResearch(0);});
  }
  FrameworkElement WeekBars(SleepDay[] week,bool small,int ceiling,DateTime? selected,double width){
   var chart=new UniformGrid{Columns=7,Rows=1};
   double h=small?34:47;
   foreach(var record in week){
    var col=new StackPanel();
    bool chosen=selected==record.date;
    string color=chosen?indigo:dashSub;
    if(!small&&width>=296){
     var amount=NumTxt(CompactDuration(record.sleep),width<360?10.5:12,color);
     amount.HorizontalAlignment=HorizontalAlignment.Center;col.Children.Add(amount);
    }
    var slot=new Grid{Height=h,Width=small?12:width<220?10:20,Margin=new Thickness(0,3,0,2)};
    slot.Children.Add(new Border{CornerRadius=new CornerRadius(4),Background=BoardInk("#146058BE")});
    if(record.sleep.HasValue){
     slot.Children.Add(new Border{VerticalAlignment=VerticalAlignment.Bottom,
      Height=Math.Max(2,h*record.sleep.Value/ceiling),CornerRadius=new CornerRadius(4),
      Background=BoardInk(chosen?indigo:small?"#7061DD":"#796BDB")});
    }else{
     var gap=DashTxt("–",12,dashMuted,true);gap.HorizontalAlignment=HorizontalAlignment.Center;slot.Children.Add(gap);
    }
    col.Children.Add(slot);
    var date=NumTxt(small||width<288?record.date.Day.ToString():record.date.ToString("M/d"),small?10.5:11.5,color);
    date.HorizontalAlignment=HorizontalAlignment.Center;col.Children.Add(date);
    var cell=new Border{Child=col,Padding=new Thickness(0,1,0,2),CornerRadius=new CornerRadius(7),
     Background=chosen&&!small?BoardInk("#28A091FF"):Brushes.Transparent};
    var help=record.date.ToString("yyyy年M月d日")+"  "+(record.sleep.HasValue?Duration(record.sleep):"没有睡眠记录");
    if(!small)Tappable(cell,()=>InspectSleep(record.date),help+" · 点击查看当天");
    chart.Children.Add(cell);
   }
   return chart;
  }
  Border SleepOverview(double width){
   var day=sleepData?.days.LastOrDefault(d=>d.sleep.HasValue);
   if(day==null){
    var empty=ExtraTile(moonMark,"睡眠",width>252?"本地健康摘要":"",
     !sleepChecked?"读取睡眠记录…":sleepData==null?"暂无本地摘要，查看健康页 ›":"最近 15 天没有睡眠记录");
    Tappable(empty,()=>SetOverview(false,true),"打开健康页");return empty;
   }
   var week=SleepWeek();
   int count=week.Count(d=>d.sleep.HasValue);
   var shell=new StackPanel();
   bool wide=width>=310;
   string subtitle=RecordedDate(day.date)+(sleepData.partial?" · 部分同步":"");
   shell.Children.Add(MeterTitle(moonMark,"睡眠",width>=241?subtitle+"  ›":""));
   if(width<241)shell.Children.Add(DashTxt(subtitle,12,dashSub,true));
   var row=new DockPanel{Margin=new Thickness(0,4,0,0)};
   var number=new StackPanel{VerticalAlignment=VerticalAlignment.Center};
   if(wide)number.Width=width>=360?165:142;
   var total=DashTxt(Duration(day.sleep),width>=360?22:width>=210?19:15,indigo,true);
   number.Children.Add(total);
   var nap=DashTxt(day.nap.HasValue?"其中小睡  "+Duration(day.nap):"小睡未单列",12,dashSub,true);
   nap.Margin=new Thickness(0,3,0,0);number.Children.Add(nap);
   DockPanel.SetDock(number,wide?Dock.Left:Dock.Top);row.Children.Add(number);
   var graph=new StackPanel();
   var mean=AverageSleep(week);
   var caption=DashTxt("近 7 日均值  "+(width>=355?Duration(mean):CompactDuration(mean)),12,dashInk,true);
   caption.HorizontalAlignment=HorizontalAlignment.Center;graph.Children.Add(caption);
   graph.Children.Add(WeekBars(week,true,week.Max(d=>d.sleep??0)+30,day.date,width));
   row.Children.Add(graph);shell.Children.Add(row);
   var tile=DashTile(shell,9,"#D8F5F3FF",13);
   Tappable(tile,()=>{inspectedDay=null;SetOverview(false,true);},"打开健康页 · 按北京时间醒来日期统计，含小睡\n近 7 日均值基于 "+count+" 天有效记录，缺失日期不计入");
   return tile;
  }
  void HealthView(StackPanel body,double width){
   void Block(FrameworkElement b){
    if(body.Children.Count>0)b.Margin=new Thickness(0,6,0,0);body.Children.Add(b);
   }
   if(sleepData==null){
    Block(ExtraTile(moonMark,"睡眠记录","",sleepChecked?"暂无可用的本地健康摘要":"正在读取本地健康摘要…",
     "可将兼容的 evening.json 放入工作台数据目录下的 DeskStacks 文件夹。格式见使用手册。该功能不会登录设备或向云端请求数据。"));return;
   }
   var d=sleepData.days.FirstOrDefault(x=>x.date==inspectedDay)??sleepData.days.LastOrDefault(x=>x.sleep.HasValue)??sleepData.days[14];
   var week=SleepWeek();var past=SleepWeek(1);
   var sp=new StackPanel();
   sp.Children.Add(MeterTitle(moonMark,"全天睡眠",width<235?"":RecordedDate(d.date)));
   if(width<235)sp.Children.Add(DashTxt(RecordedDate(d.date),12,dashSub,true));
   var hero=new DockPanel{Margin=new Thickness(0,4,0,4)};
   if(inspectedDay.HasValue){
    var reset=DashTile(DashTxt("回到最近",12,indigo,true),4,"#D6F0EEFF",7);
    Tappable(reset,()=>InspectSleep(null),"返回最近有睡眠记录的一天");
    if(width>=260)PlaceRight(hero,reset);else {DockPanel.SetDock(reset,Dock.Bottom);hero.Children.Add(reset);}
   }
   hero.Children.Add(DashTxt(d.sleep.HasValue?Duration(d.sleep):"当天暂无记录",width<255?16:24,indigo,true));
   sp.Children.Add(hero);
   if(d.sleep.HasValue&&d.nap.HasValue){
    var line=Distribution(new[]{d.sleep-d.nap,d.nap},new[]{violetBar,mintBar});line.Height=7;
    sp.Children.Add(line);
    sp.Children.Add(PairLine("除小睡外  "+Duration(d.sleep-d.nap),"小睡  "+Duration(d.nap),width<287));
   }else if(d.sleep.HasValue)sp.Children.Add(DashTxt("包含全天睡眠，小睡未单列",12,dashSub));
   var top=DashTile(sp,10,"#DAF7F4FF",13);
   top.ToolTip="全天时长按北京时间醒来日统计，已包含小睡。";Block(top);
   int ceiling=week.Concat(past).Max(x=>x.sleep??0)+30;
   int? delta=AverageSleep(week)-AverageSleep(past);
   var plot=new StackPanel();
   string diff=!delta.HasValue?"":delta==0?"与前 7 日持平":"日均"+(delta>0?"多 ":"少 ")+Math.Abs(delta.Value)+" 分";
   plot.Children.Add(MeterTitle(chartMark,"睡眠趋势",width>=260?diff:""));
   void Plot(SleepDay[] records,string name){
    var mean=AverageSleep(records);int n=records.Count(x=>x.sleep.HasValue);
    var label=PairLine(name+"  ·  "+n+" 天有记录","日均  "+Duration(mean),width<270,indigo);
    label.Margin=new Thickness(1,8,1,3);plot.Children.Add(label);
    plot.Children.Add(WeekBars(records,false,ceiling,d.date,width));
   }
   Plot(week,"近 7 日");Plot(past,"前 7 日");
   var tip=DashTxt("点选日期查看当天数据，空缺日不参与平均。",11.5,dashSub);
   tip.TextWrapping=TextWrapping.Wrap;tip.Margin=new Thickness(1,5,0,0);plot.Children.Add(tip);
   Block(DashTile(plot,10,"#D8F6F8FF",13));
   var valid=week.Where(x=>x.sleep.HasValue).OrderBy(x=>x.sleep.Value).ToList();
   if(valid.Count>=2){
    var range=new UniformGrid{Columns=width>=280?2:1};
    void Endpoint(SleepDay row,string title){
     var cell=new StackPanel{HorizontalAlignment=HorizontalAlignment.Center};
     var label=DashTxt("近 7 日"+title+"  ·  "+row.date.ToString("M/d"),12,dashSub,true);
     label.HorizontalAlignment=HorizontalAlignment.Center;cell.Children.Add(label);
     var amount=DashTxt(Duration(row.sleep),16,indigo,true);
     amount.HorizontalAlignment=HorizontalAlignment.Center;cell.Children.Add(amount);
     var tile=new Border{Child=cell,CornerRadius=new CornerRadius(8),Background=Brushes.Transparent};
     Tappable(tile,()=>InspectSleep(row.date),"查看 "+row.date.ToString("M月d日")+" 的记录");range.Children.Add(tile);
    }
    Endpoint(valid.First(),"最短");Endpoint(valid.Last(),"最长");
    Block(DashTile(range,8,"#D8F6F8FF",13));
   }
   if(lens.showVitals){
   var vitals=new StackPanel();
   vitals.Children.Add(MeterTitle(heartMark,"活动与体征",width>=245?RecordedDate(d.date):""));
   var grid=new UniformGrid{Columns=width>=340?4:width>=188?2:1,Margin=new Thickness(0,6,0,1)};
   void Vital(string label,int? value,string suffix){
    var pair=new StackPanel{HorizontalAlignment=HorizontalAlignment.Center};
    var score=NumTxt(value.HasValue?value+suffix:"—",16,dashInk);score.HorizontalAlignment=HorizontalAlignment.Center;
    pair.Children.Add(score);pair.Children.Add(DashTxt(label,12,dashSub,true));grid.Children.Add(pair);
   }
   Vital("步数",d.steps,"");Vital("静息心率",d.rest,"");Vital("平均心率",d.avg,"");Vital("血氧",d.spo2,"%");
   grid.ToolTip="心率单位为次/分。横线表示当天没有记录。";
   vitals.Children.Add(grid);
   Block(DashTile(vitals,10,"#D3F4FFFC",13));
   }
   string synced=string.IsNullOrEmpty(sleepData.synced)?"同步时间未知":sleepData.synced;
   var source=DashTxt("本地健康摘要  ·  "+(sleepData.partial?"部分同步  ":"记录于  ")+synced,11.5,dashSub,true);
   source.TextWrapping=TextWrapping.Wrap;Block(DashTile(source,8,"#C8F5F9FF",11));
  }
  // A compact row preserves the live readings while leaving space for sleep.
  void QuickVitals(string[][] metrics,double width,Action<FrameworkElement> add){
   string Value(string label)=>metrics.FirstOrDefault(r=>r[0]==label)?[1];
   string[] names={"处理器","内存","显卡","显存"};
   string[] colors={cpuColor,ramColor,gpuColor,vramColor};
   var grid=new UniformGrid{Rows=1};
   for(int i=0;i<4;i++){
    string row=Value(names[i]);if(row==null)continue;
    var col=new StackPanel{HorizontalAlignment=HorizontalAlignment.Center};
    var caption=DashTxt(names[i],12.5,dashInk,true);caption.HorizontalAlignment=HorizontalAlignment.Center;col.Children.Add(caption);
    var ring=Ring(PercentOf(row),46,4,BoardInk(colors[i]));ring.Margin=new Thickness(0,3,0,2);col.Children.Add(ring);
    var sub=SecondToken(row);
    if(!String.IsNullOrEmpty(sub)){var extra=DashTxt(sub,12,dashSub,true);extra.HorizontalAlignment=HorizontalAlignment.Center;col.Children.Add(extra);}
    col.ToolTip=names[i]+"  "+row;grid.Children.Add(col);
   }
   if(grid.Children.Count>0)add(DashTile(grid,7,"#CEF6FCFF",12));
   if(Value("下载")!=null||Value("上传")!=null||Value("今日流量")!=null){
    var line=new UniformGrid{Rows=1};
    void Network(string label,string key,string color){
     var field=new StackPanel{HorizontalAlignment=HorizontalAlignment.Center};
     var t=DashTxt(label,12,dashSub,true);t.HorizontalAlignment=HorizontalAlignment.Center;field.Children.Add(t);
     var number=NumTxt(ValueOrDash(Value(key)),width<350?14:16,color);number.HorizontalAlignment=HorizontalAlignment.Center;field.Children.Add(number);
     line.Children.Add(field);
    }
    Network("↓ 下载","下载",dashTeal);Network("↑ 上传","上传",ramColor);
    if(Value("今日流量")!=null)Network("今日流量","今日流量",dashInk);
    add(DashTile(line,7,"#D3F8FCFF",12));
   }
  }
 }
}
