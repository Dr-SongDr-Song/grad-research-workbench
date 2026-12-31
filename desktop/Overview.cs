using System;
using System.IO;
using System.Diagnostics;
using System.Linq;
using System.Collections.Generic;
using System.Threading;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Media;

namespace DeskStacks {
 public partial class Panel {
  // Existing user-defined sensor sets open on their original page.
  bool ShowOverview=>!lens.health&&(lens.overview??(lens.picks==null));
  static readonly string[] defaultSections={"work","week","load","network","storage"};
  static readonly string[,] sections={
   {"sleep","睡眠时长与趋势"},{"steps","步数与活动"},{"pulse","心率与血氧"},
   {"work","今日计划与专注"},{"week","近 7 天专注趋势"},{"time","今日用时与主要分类"},
   {"reviews","返修回复 · 最新轮次"},{"library","灵感、收藏与组图"},
   {"load","处理器与内存"},{"network","网络速度"},
   {"storage","本地磁盘空间"},{"uptime","开机时长"}
  };
  static readonly string[] summaryKeys={"week","time","reviews","library"};
  bool HasSection(string name)=>lens.overviewItems==null?defaultSections.Contains(name):lens.overviewItems.Contains(name);
  void SetOverview(bool value,bool health=false){
   ReadLens();lens.overview=value;lens.health=health;scrollMeter=0;
   if(value)nextSummary=DateTime.MinValue;
   SaveLens();
   Later(()=>{if(!ending&&research.Count==3)RenderResearch(0);});
  }
  void OverviewMenu(ContextMenu menu,Action changed){
   var prefs=Menu("总览显示内容",null);
   for(int i=0;i<sections.GetLength(0);i++){
    if(i==3||i==8)prefs.Items.Add(new Separator());
    string key=sections[i,0];
    var item=Menu(sections[i,1],null);
    item.IsCheckable=true;item.StaysOpenOnClick=true;item.IsChecked=HasSection(key);
    item.Click+=(a,e)=>{
     if(lens.overviewItems==null)lens.overviewItems=defaultSections.ToList();
     if(item.IsChecked){if(!HasSection(key))lens.overviewItems.Add(key);}
     else lens.overviewItems.Remove(key);
     if(summaryKeys.Contains(key))summaryData=null;
     lens.health=false;lens.overview=true;scrollMeter=0;nextSummary=DateTime.MinValue;SaveLens();
    };
    prefs.Items.Add(item);
   }
   prefs.Items.Add(new Separator());
   prefs.Items.Add(Menu("恢复总览默认内容",()=>{lens.overviewItems=null;lens.health=false;lens.overview=true;scrollMeter=0;nextSummary=DateTime.MinValue;changed();}));
   menu.Items.Add(prefs);
  }
  DockPanel MeterHeading(double width,Border status){
   bool tight=width<270;
   var controls=new StackPanel{Orientation=Orientation.Horizontal,VerticalAlignment=VerticalAlignment.Center};
   if(width>=366&&!lens.health){
    status.Margin=new Thickness(0,0,7,0);controls.Children.Add(status);
   }
   var tabs=new UniformGrid{Rows=1};
   void Tab(string label,bool overview,bool health=false){
    bool current=health?lens.health:!lens.health&&overview==ShowOverview;
    var text=DashTxt(label,tight?11:12.5,current?teal:dashSub,true);
    text.HorizontalAlignment=HorizontalAlignment.Center;
    var tab=new Border{Background=current?BoardInk("#DDF1FFFF"):Brushes.Transparent,
     Padding=new Thickness(tight?3:9,2,tight?3:9,3),CornerRadius=new CornerRadius(10),Child=text};
    Tappable(tab,()=>{if(!current)SetOverview(overview,health);},health?"查看睡眠趋势和健康记录":overview?"科研总览 · 右键选显示内容":"切换到完整监控或自选指标");
    tabs.Children.Add(tab);
   }
   Tab("总览",true);Tab("健康",false,true);Tab(lens.picks==null?"设备":"自选",false);
   controls.Children.Add(new Border{Background=BoardInk("#C6E6F4FA"),CornerRadius=new CornerRadius(12),Padding=new Thickness(2),Child=tabs});
   var head=CardHeading(0,controls,width<275);
   var title=(TextBlock)head.Children[head.Children.Count-1];
   if(!ShowOverview&&lens.picks!=null)title.Text="自选监控";
   if(lens.health)title.Text="睡眠与健康";
   if(tight)title.Text=lens.health?"睡眠":ShowOverview?"科研":"监控";
   if((width<366||lens.health)&&!fresh)title.Text="离线";
   return head;
  }

  ResearchData summaryData;
  bool readingSummary;
  DateTime nextSummary=DateTime.MinValue,summaryDay=DateTime.MinValue;
  static string ProfileData(string profile){
   string pointer=Path.Combine(profile,"data-dir.txt");
   if(File.Exists(pointer)&&new FileInfo(pointer).Length<8192){
    string folder=File.ReadAllText(pointer).Trim();
    if(Path.IsPathRooted(folder)&&Directory.Exists(folder))return folder;
   }
   return Path.Combine(profile,"data");
  }
  static string ActiveDataFolder()=>ProfileData(Path.GetDirectoryName(Program.DesktopDir));
  void UpdateSummary(){
   if(test||readingSummary||DateTime.UtcNow<nextSummary&&summaryDay==DateTime.Today)return;
   readingSummary=true;
   var dispatcher=W.Dispatcher;
   var day=DateTime.Today;
   var groups=new HashSet<string>(summaryKeys.Where(HasSection));
   ThreadPool.QueueUserWorkItem(_=>{
    ResearchData data=null;
    try{
     var path=ActiveDataFolder();
     if(path!=null)data=ResearchData.Read(path,day,groups);
    }catch(Exception ex){Debug.WriteLine("Overview read: "+ex.GetType().Name);}
    if(dispatcher.HasShutdownStarted)return;
    dispatcher.BeginInvoke(new Action(()=>{
     readingSummary=false;
     if(ending||!fresh||day!=DateTime.Today||research.Count!=3||!ShowOverview)return;
     if(!groups.SetEquals(summaryKeys.Where(HasSection))){nextSummary=DateTime.MinValue;return;}
     summaryDay=day;summaryData=data??new ResearchData();nextSummary=DateTime.UtcNow.AddSeconds(20);
     if(!sizingCard&&currentMenu==null)RenderResearch(0);
    }));
   });
  }

  const string paperIcon="M4,2 H12 L16,6 V18 H4 Z M12,2 V6 H16 M7,9 H13 M7,12 H13 M7,15 H10";
  const string datesIcon="M2.5,4 H17.5 V18 H2.5 Z M6,2 V6 M14,2 V6 M3,8 H17 M6,13 L9,15 L14,10.5";
  const string notesIcon="M10,5 Q6,2 2,4 V16 Q6,14 10,17 Q14,14 18,16 V4 Q14,2 10,5 V17";
  static string CountOf(int? n)=>n.HasValue?n.Value.ToString():"—";
  static Grid Distribution(int?[] values,string[] colors){
   var grid=new Grid{Height=5,Margin=new Thickness(1,6,1,2)};
   for(int i=0;i<values.Length;i++){
    if(values[i].GetValueOrDefault()<=0)continue;
    int col=grid.ColumnDefinitions.Count;
    grid.ColumnDefinitions.Add(new ColumnDefinition{Width=new GridLength(values[i].Value,GridUnitType.Star)});
    var part=new Border{Background=BoardInk(colors[i]),CornerRadius=new CornerRadius(2.5),Margin=new Thickness(col==0?0:1,0,0,0)};
    Grid.SetColumn(part,col);grid.Children.Add(part);
   }
   if(grid.Children.Count==0)grid.Children.Add(new Border{Background=BoardInk(dashLine),CornerRadius=new CornerRadius(2.5)});
   return grid;
  }
  static FrameworkElement PairLine(string left,string right,bool compact,string accent=dashTeal){
   var bar=new DockPanel{Margin=new Thickness(1,5,1,0)};
   var a=DashTxt(left,11.5,dashSub,true);
   var b=DashTxt(right,11.5,accent,true);
   DockPanel.SetDock(a,compact?Dock.Top:Dock.Left);bar.Children.Add(a);
   if(!compact)b.HorizontalAlignment=HorizontalAlignment.Right;
   bar.Children.Add(b);
   return bar;
  }
  Border FocusTrend(ResearchData d,double width){
   var minutes=d.focusWeek;
   if(minutes==null)return ExtraTile(chartMark,"近 7 天专注","","暂无可用时间记录");
   if(minutes.Sum()==0)return ExtraTile(chartMark,"近 7 天专注","","还没有番茄专注记录");
   var tile=new StackPanel();
   tile.Children.Add(MeterTitle(chartMark,"近 7 天专注",width>=215?CompactDuration(minutes.Sum()):""));
   var grid=new UniformGrid{Columns=7,Rows=1,Margin=new Thickness(0,5,0,0)};
   int peak=Math.Max(1,minutes.Max());
   for(int i=0;i<7;i++){
    var day=DateTime.Today.AddDays(i-6);var col=new StackPanel();
    var slot=new Grid{Height=36,Width=width<200?8:width<280?13:17};
    slot.Children.Add(new Border{Background=BoardInk("#193C8694"),CornerRadius=new CornerRadius(4)});
    if(minutes[i]>0)slot.Children.Add(new Border{Background=BoardInk(i==6?ramColor:cpuColor),
     VerticalAlignment=VerticalAlignment.Bottom,Height=Math.Max(3,36.0*minutes[i]/peak),CornerRadius=new CornerRadius(4)});
    col.Children.Add(slot);
    var label=DashTxt(i==6?"今":WeekLabel(day).Substring(1),11,i==6?ramColor:dashSub,true);
    label.HorizontalAlignment=HorizontalAlignment.Center;col.Children.Add(label);
    col.ToolTip=ShortDay(day)+"  "+Duration(minutes[i]);grid.Children.Add(col);
   }
   tile.Children.Add(grid);
   tile.Children.Add(PairLine("共 "+d.focusSessions+" 次",minutes.Count(v=>v>0)+" 天有专注",width<161));
   return DashTile(tile,10,"#92EEF9FF",12);
  }
  void ActivitySummary(double width,Action<FrameworkElement> add){
   if(!HasSection("steps")&&!HasSection("pulse"))return;
   var entry=sleepData?.days.LastOrDefault(r=>HasSection("steps")&&r.steps.HasValue||
    HasSection("pulse")&&(r.avg.HasValue||r.rest.HasValue||r.spo2.HasValue));
   if(entry==null){
    add(ExtraTile(heartMark,"活动与体征","",sleepChecked?"近 15 天没有所选记录":"读取本地摘要…"));return;
   }
   var tile=new StackPanel();
   tile.Children.Add(MeterTitle(heartMark,"活动与体征",width>=215?RecordedDate(entry.date):""));
   if(width<215)tile.Children.Add(DashTxt(RecordedDate(entry.date),11.5,dashSub,true));
   var values=new List<string>();
   if(HasSection("steps"))values.Add("步数  "+CountOf(entry.steps));
   if(HasSection("pulse")){
    values.Add("静息心率  "+CountOf(entry.rest));values.Add("平均心率  "+CountOf(entry.avg));
    values.Add("血氧  "+(entry.spo2.HasValue?entry.spo2+"%":"—"));
   }
   var grid=new UniformGrid{Columns=width>=250&&values.Count>1?2:1,Margin=new Thickness(0,5,0,0)};
   foreach(var line in values)grid.Children.Add(DashTxt(line,12,dashInk,true));
   tile.Children.Add(grid);
   var shell=DashTile(tile,10,"#A4EBFAF9",12);
   Tappable(shell,()=>SetOverview(false,true),"同一日期的活动记录，心率单位为次/分。点击查看健康页");add(shell);
  }
  Border ExtraTile(string icon,string title,string info,params string[] lines){
   var sp=new StackPanel();
   sp.Children.Add(MeterTitle(icon,title,info));
   foreach(var line in lines){
    var txt=DashTxt(line,12,dashSub,true);txt.TextWrapping=TextWrapping.Wrap;
    txt.Margin=new Thickness(0,4,0,0);sp.Children.Add(txt);
   }
   return DashTile(sp,10,"#8EF6FCFF",12);
  }
  void BuildOverview(StackPanel body,string[][] rows,double width,double height){
   void Block(FrameworkElement item){
    if(body.Children.Count>0)item.Margin=new Thickness(0,5,0,0);
    body.Children.Add(item);
   }
   if(HasSection("sleep"))Block(SleepOverview(width));
   ActivitySummary(width,Block);
   string Read(string label)=>rows.FirstOrDefault(r=>r!=null&&r.Length>1&&r[0]==label)?[1];
   if(HasSection("work")){
    var active=Read("活跃时长");
    Block(ExtraTile(datesIcon,"今日工作","","计划 "+ValueOrDash(snap?.plans)+"    专注 "+ValueOrDash(snap?.focus)+(active==null?"":"    活跃 "+ValueOrDash(active))));
   }
   if(summaryKeys.Any(HasSection)){
    UpdateSummary();
    var d=summaryData;
    if(d==null)Block(ExtraTile(notesIcon,"读取科研数据…",""));
    else{
     if(HasSection("week"))Block(FocusTrend(d,width));
     if(HasSection("time")){
      string caption=d.focusWeek==null?"暂无可用时间记录":d.recorded==0?"今天还没有用时记录":d.topCategory+"  ·  "+Duration(d.topMinutes);
      var card=ExtraTile(chartMark,"今日用时",d.focusWeek==null?"":CompactDuration(d.recorded),caption);
      if(d.recorded>0){
       var line=Portion((double)d.topMinutes/d.recorded,ramColor);line.Margin=new Thickness(0,6,0,0);
       ((StackPanel)card.Child).Children.Add(line);
      }
      card.ToolTip="当天全部用时记录，色条表示用时最多的分类占比。";Block(card);
     }
     if(HasSection("reviews")){
      var rv=ExtraTile(paperIcon,"返修记录",width>=208?"最新轮次":"","已确认回复  "+CountOf(d.resolved)+" / "+CountOf(d.comments)+" 条");
      if(d.comments>0&&d.resolved.HasValue){
       var bar=Portion((double)d.resolved.Value/d.comments.Value,cpuColor);
       bar.Margin=new Thickness(0,6,0,0);((StackPanel)rv.Child).Children.Add(bar);
      }
      rv.ToolTip="每篇稿件只统计最新一轮。勾选完成且回复材料完整才计为已确认，意见记录与当前投稿状态分开。";
      Block(rv);
     }
     if(HasSection("library"))Block(ExtraTile(notesIcon,"资料积累","","灵感 "+CountOf(d.inspirations)+"    收藏 "+CountOf(d.treasures)+"    组图 "+CountOf(d.figureLayouts)));
    }
   }
   var metrics=rows.Where(r=>r!=null&&r.Length>1&&
    (HasSection("load")&&new[]{"处理器","内存","显卡","显存"}.Contains(r[0])||
     HasSection("network")&&new[]{"上传","下载","今日流量"}.Contains(r[0]))).ToArray();
   if(metrics.Length>0){
    if(HasSection("sleep")&&width>=310)QuickVitals(metrics,width,Block);
    else RichDashboard(body,metrics,width,height,true);
   }
   if(HasSection("storage")){UpdateDisks();Block(StorageTile(width));}
   if(HasSection("uptime"))Block(TimeTile(null,width));
   if(body.Children.Count==0)Block(ExtraTile(notesIcon,"总览","","右键选择「总览显示内容」"));
  }
 }
}
