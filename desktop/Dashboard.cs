using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Media;
using System.Threading;
using Ellipse=System.Windows.Shapes.Ellipse;

namespace DeskStacks {
 public partial class Panel {
  // These two additions are local read-only measurements. They are opt-in for a
  // customized selection, so an existing single-metric widget remains just that.
  bool ShowSpace=>lens.diskSpace??(lens.picks==null);
  bool ShowUptime=>lens.systemUptime??(lens.picks==null);
  sealed class DiskRow {
   internal readonly string name;
   internal readonly double total,free;
   internal DiskRow(string id,double size,double available){
    name=id;total=size;free=Math.Min(size,Math.Max(0,available));
   }
  }
  DiskRow[] diskRows=new DiskRow[0];
  bool disksBusy;
  DateTime nextDisks=DateTime.MinValue;
  [DllImport("kernel32.dll",EntryPoint="GetTickCount64")]
  static extern ulong UptimeMilliseconds();
  void UpdateDisks(){
   if(test||disksBusy||DateTime.UtcNow<nextDisks)return;
   disksBusy=true;
   var dispatcher=W.Dispatcher;
   ThreadPool.QueueUserWorkItem(_=>{
    var found=new List<DiskRow>();
    try{
     foreach(var drive in DriveInfo.GetDrives()){
      try{
       if(drive.DriveType!=DriveType.Fixed||!drive.IsReady)continue;
       long total=drive.TotalSize;
       if(total>0)found.Add(new DiskRow(drive.Name.TrimEnd('\\'),total/1073741824d,drive.AvailableFreeSpace/1073741824d));
      }catch(IOException){}catch(UnauthorizedAccessException){}
     }
    }catch(Exception){found.Clear();}
    if(dispatcher.HasShutdownStarted)return;
    dispatcher.BeginInvoke(new Action(()=>{
     disksBusy=false;nextDisks=DateTime.UtcNow.AddSeconds(60);
     diskRows=found.ToArray();
     if(!ending&&(ShowOverview?HasSection("storage"):ShowSpace)&&research.Count==3&&!sizingCard&&currentMenu==null)RenderResearch(0);
    }));
   });
  }
  const string cpuColor="#007D74",gpuColor="#6B43B9",ramColor="#145EBA",vramColor="#BA580E";
  const string fanMark="M10,8 C5,-2 18,0 14,6 L11,9 M12,10 C22,5 20,18 14,14 L11,11 M10,12 C15,22 2,20 6,14 L9,11 M8,10 C-2,15 0,2 6,6 L9,9 M8.4,10 A1.6,1.6 0 1 0 11.6,10 A1.6,1.6 0 1 0 8.4,10";
  static string DiskAmount(double gb){
   return gb>=1024?(gb/1024).ToString("0.##")+" TB":gb<1?(gb*1024).ToString("0")+" MB":gb.ToString("0.#")+" GB";
  }
  static string SinceBoot(){
   long minutes=(long)(UptimeMilliseconds()/60000);
   if(minutes>=1440)return minutes/1440+"天 "+minutes%1440/60+"小时";
   return minutes/60+"h"+(minutes%60).ToString("00");
  }
  static string ValueOrDash(string s)=>String.IsNullOrWhiteSpace(s)?"—":s;
  static double? Watts(string s){
   if(String.IsNullOrWhiteSpace(s))return null;
   s=s.Trim().TrimStart('≈','~').Trim();
   if(!s.EndsWith("W",StringComparison.OrdinalIgnoreCase))return null;
   double n;
   if(!double.TryParse(s.Substring(0,s.Length-1).Trim(),NumberStyles.AllowDecimalPoint,CultureInfo.InvariantCulture,out n)||n<0||n>100000)return null;
   return n;
  }
  static void PlaceRight(DockPanel row,FrameworkElement el){
   DockPanel.SetDock(el,Dock.Right);row.Children.Add(el);
  }
  DockPanel MeterTitle(string drawing,string title,string summary){
   var dp=new DockPanel{Height=20,LastChildFill=true};
   var icon=BoardLine(drawing,"#14536B",1.55);icon.Margin=new Thickness(0,0,5,0);dp.Children.Add(icon);
   if(!string.IsNullOrEmpty(summary))PlaceRight(dp,DashTxt(summary,11.5,dashSub,true));
   dp.Children.Add(DashTxt(title,13,dashInk,true));return dp;
  }
  static Grid Portion(double used,string color,double height=5){
   var track=new Grid{Height=height};
   track.Children.Add(new Border{CornerRadius=new CornerRadius(height/2),Background=BoardInk("#251B3848")});
   if(used>0){
    var row=new Grid();
    row.ColumnDefinitions.Add(new ColumnDefinition{Width=new GridLength(Math.Min(used,1),GridUnitType.Star)});
    row.ColumnDefinitions.Add(new ColumnDefinition{Width=new GridLength(Math.Max(0,1-used),GridUnitType.Star)});
    row.Children.Add(new Border{Background=BoardInk(color),CornerRadius=new CornerRadius(height/2)});
    track.Children.Add(row);
   }
   return track;
  }
  Border StorageTile(double width){
   var sp=new StackPanel();
   var header=MeterTitle("M3,8 L5,3 H15 L17,8 V16 H3 Z M3,9 H17 M6,12.5 H7 M10,12.5 H14","磁盘空间",width>=268?"已用比例  /  剩余容量":width>=220?"剩余容量":"");
   sp.Children.Add(header);
   if(diskRows.Length==0){
    sp.Children.Add(Txt(disksBusy?"正在读取容量…":"暂无本地磁盘数据",11.5,calMuted));
   }else{
    int cols=width>=540?4:width>=253?2:1;
    var disks=new UniformGrid{Columns=Math.Min(cols,diskRows.Length)};
    for(int i=0;i<diskRows.Length;i++){
     var disk=diskRows[i];var used=1-disk.free/disk.total;
     string color=used>=.92?"#C84525":used>=.80?"#B2670C":"#097974";
     var cell=new StackPanel{Margin=new Thickness(i%cols==0?1:9,7,(i+1)%cols==0?1:9,1)};
     var row=new DockPanel{Margin=new Thickness(0,0,0,5)};
     PlaceRight(row,NumTxt(DiskAmount(disk.free),12.5,dashInk,true));
     row.Children.Add(NumTxt(disk.name,12.5,used>=.92?"#882909":dashSub,true));
     cell.Children.Add(row);cell.Children.Add(Portion(used,color));
     cell.ToolTip=disk.name+"   已用 "+used.ToString("0%")+"   剩余 "+DiskAmount(disk.free)+" / "+DiskAmount(disk.total);
     disks.Children.Add(cell);
    }
    sp.Children.Add(disks);
   }
   return DashTile(sp,9,"#88F8FDFF",12);
  }
  Border TimeTile(string active,double width){
   bool uptime=ShowOverview?HasSection("uptime"):ShowUptime;
   var grid=new UniformGrid{Columns=width>=242&&uptime&&active!=null?2:1};
   void AddTime(string label,string value,string shape,string hint){
    bool pair=active!=null&&uptime&&width>=242;
    var time=new DockPanel{Height=24,Margin=new Thickness(pair&&grid.Children.Count==1?9:2,1,pair&&grid.Children.Count==0?9:2,1),ToolTip=hint};
    var icon=BoardLine(shape,dashTeal,1.6);icon.Margin=new Thickness(0,0,4,0);time.Children.Add(icon);
    PlaceRight(time,NumTxt(value,12.5));
    time.Children.Add(DashTxt(label,11.5,dashSub,true));grid.Children.Add(time);
   }
   if(active!=null)AddTime("今日活跃",ValueOrDash(active),"M2,12 H6 L8,4 L12,16 L14,9 H18","今天使用电脑的活跃时长");
   if(uptime)AddTime("开机",SinceBoot(),"M10,2 A8,8 0 1 0 10.01,2 M10,5 V10 L13.5,12","Windows 本次启动以来的时间，含睡眠");
   return DashTile(grid,6,"#89F1FAFF",11);
  }
  static TextBlock MeterValue(string label,string val){
   var s=DashTxt(label+"  "+ValueOrDash(val),12,dashInk,true);
   s.ToolTip=s.Text;return s;
  }
  Border ThermalTile(string processor,string graphics,double width){
   var grid=new UniformGrid{Columns=(processor!=null&&graphics!=null&&width>=252)?2:1};
   void Fan(string name,string value,string color){
    if(value==null)return;
    var line=new DockPanel{Height=35,Margin=new Thickness(3,0,3,0)};
    var rotor=BoardLine(fanMark,MetricMissing(value)?"#5A7280":color,1.55);
    rotor.Margin=new Thickness(0,0,7,0);line.Children.Add(rotor);
    var readings=new StackPanel{VerticalAlignment=VerticalAlignment.Center};
    readings.Children.Add(DashTxt(name,11,dashSub,true));
    readings.Children.Add(DashTxt(ValueOrDash(value),13.5,dashInk,true));
    line.ToolTip=name+"   "+ValueOrDash(value);line.Children.Add(readings);grid.Children.Add(line);
   }
   Fan("CPU 风扇",processor,cpuColor);Fan("显卡风扇",graphics,gpuColor);
   return DashTile(grid,7,"#87F5FBFF",12);
  }
  Border EnergyTile(string host,string day,string cpu,string gpu,double width){
   var sp=new StackPanel();
   var header=MeterTitle("M11.5,1.5 L3.5,11 H9 L8,18.5 L16.5,8.5 H11 Z","功耗",day==null?"":"今日耗电  "+ValueOrDash(day));
   sp.Children.Add(header);
   double? c=Watts(cpu),g=Watts(gpu);
   if(host!=null){
    var main=new DockPanel{Margin=new Thickness(2,4,1,1)};
    var watts=NumTxt(ValueOrDash(host),16,dashInk,true);
    PlaceRight(main,watts);
    var caption=DashTxt("主机估算",12,dashSub,true);caption.Margin=new Thickness(0,0,6,0);
    if(c.HasValue&&g.HasValue&&width>=297){
     PlaceRight(main,caption);
     main.Children.Add(MeterValue("双芯合计",(c.Value+g.Value).ToString("0.#")+"W"));
    }else main.Children.Add(caption);
    sp.Children.Add(main);
   }
   // Measured chip power and the host estimate have different scopes.
   // Draw the split for the two chip readings only.
   if(c.HasValue&&g.HasValue&&c+g>0){
    var split=new Grid{Height=6,Margin=new Thickness(2,5,2,5)};
    split.ColumnDefinitions.Add(new ColumnDefinition{Width=new GridLength(c.Value,GridUnitType.Star)});
    split.ColumnDefinitions.Add(new ColumnDefinition{Width=new GridLength(g.Value,GridUnitType.Star)});
    var a=new Border{Background=BoardInk(cpuColor),CornerRadius=new CornerRadius(3,0,0,3)};
    var b=new Border{Background=BoardInk(gpuColor),CornerRadius=new CornerRadius(0,3,3,0)};
    Grid.SetColumn(b,1);split.Children.Add(a);split.Children.Add(b);
    split.ToolTip="CPU 与 GPU 功耗占比   "+(c.Value/(c.Value+g.Value)).ToString("0%")+" / "+(g.Value/(c.Value+g.Value)).ToString("0%")+"    合计 "+(c.Value+g.Value).ToString("0.#")+"W";
    sp.Children.Add(split);
   }
   if(cpu!=null||gpu!=null){
    var names=new UniformGrid{Columns=cpu!=null&&gpu!=null?2:1,Margin=new Thickness(2,1,0,0)};
    void Legend(string chip,string value,string color){
     var line=new DockPanel{Height=18};line.Children.Add(new Ellipse{Width=7,Height=7,Fill=BoardInk(color),Margin=new Thickness(0,0,5,0)});
     line.Children.Add(MeterValue(chip,value));names.Children.Add(line);
    }
    if(cpu!=null)Legend("CPU",cpu,cpuColor);
    if(gpu!=null)Legend("GPU",gpu,gpuColor);
    sp.Children.Add(names);
   }
   return DashTile(sp,8,"#88F8FDFF",12);
  }
  Border TrafficTile(string down,string up,string total,double width){
   var sp=new StackPanel();
   sp.Children.Add(MeterTitle("M2,6 Q10,-.5 18,6 M5,9 Q10,5 15,9 M8,12 Q10,10.5 12,12 M10,15.5 V16","网络",total==null?"":"今日流量  "+ValueOrDash(total)));
   if(down!=null||up!=null){
    var cols=new UniformGrid{Columns=down!=null&&up!=null&&width>=250?2:1,Margin=new Thickness(1,4,1,0)};
    void Speed(bool receive,string value){
     var color=receive?cpuColor:ramColor;
     var history=Trend(receive?"down":"up");
     var unit=new StackPanel{Margin=new Thickness(receive?0:7,0,receive?7:0,0)};
     var line=new DockPanel();
     var tag=DashTxt(receive?"↓ 下载":"↑ 上传",11.5,dashInk,true);
     tag.Margin=new Thickness(0,0,3,0);line.Children.Add(tag);
     var speed=NumTxt(ValueOrDash(value),width<310?13:15);
     speed.HorizontalAlignment=HorizontalAlignment.Right;line.Children.Add(speed);unit.Children.Add(line);
     var plot=Spark(history,null,DCol(color),false);plot.Margin=new Thickness(0,3,0,0);plot.Height=26;
     unit.Children.Add(plot);
     string Format(double kb)=>kb>=1024?(kb/1024).ToString("0.##")+" MB/s":kb<1?(kb*1024).ToString("0")+" B/s":kb.ToString("0.#")+" KB/s";
     unit.ToolTip=tag.Text+"  "+ValueOrDash(value)+(history.Count<2?"":"\n最近 "+history.Count+" 次   峰值 "+Format(history.Max())+"   均值 "+Format(history.Average()));
     cols.Children.Add(unit);
    }
    if(down!=null)Speed(true,down);
    if(up!=null)Speed(false,up);
    sp.Children.Add(cols);
   }
   return DashTile(sp,9,"#88F6FBFF",12);
  }
  void RichDashboard(StackPanel body,string[][] rows,double width,double height,bool compact=false){
   var values=new Dictionary<string,string>();
   foreach(var r in rows)if(r!=null&&r.Length>=2&&!string.IsNullOrEmpty(r[0]))values[r[0]]=ValueOrDash(r[1]);
   string Read(string name){string value;return values.TryGetValue(name,out value)?value:null;}
   double gap=height>=590?7:5;
   void AddBlock(FrameworkElement element){
    element.Margin=new Thickness(0,body.Children.Count==0?0:gap,0,0);
    body.Children.Add(element);
   }
   string[] labels={"处理器","内存","显卡","显存"},keys={"cpu","ram","gpu","vram"};
   string[] colors={cpuColor,ramColor,gpuColor,vramColor};
   string[] lights={"#08B694","#3A93EE","#9866ED","#E89924"};
   var indices=Enumerable.Range(0,4).Where(j=>Read(labels[j])!=null).ToList();
   if(indices.Count>0){
    int n=Math.Min(indices.Count,width>=590?4:width>=268?2:1);
    var grid=new UniformGrid{Columns=n};
    for(int j=0;j<indices.Count;j++){
     int k=indices[j];
     var value=Read(labels[k]);var pct=PercentOf(value);
     var history=Trend(keys[k]);
     var other=SecondToken(value);
     if(other=="")other=pct.HasValue?(k==0||k==2?"使用率":"已用 —"):value;
     var card=HeroTile(labels[k],other,pct,history,lights[k],colors[k],height>=450,width/n<210,false);
     if(width/n<210)card.Height=height>=450?77:66;
     card.Margin=new Thickness(j%n==0?0:3.5,j>=n?gap:0,j%n==n-1?0:3.5,0);
     card.ToolTip=labels[k]+"   "+value+(history.Count<2?"":"\n最近 "+history.Count+" 次   峰值 "+history.Max().ToString("0")+"%   均值 "+history.Average().ToString("0.#")+"%");
     grid.Children.Add(card);
    }
    AddBlock(grid);
   }
   string down=Read("下载"),up=Read("上传"),total=Read("今日流量");
   if(down!=null||up!=null||total!=null)AddBlock(TrafficTile(down,up,total,width));
   if(compact)return;
   string host=Read("主机估算"),day=Read("今日耗电"),cpu=Read("CPU 功耗"),gpu=Read("GPU 功耗");
   if(host!=null||day!=null||cpu!=null||gpu!=null)AddBlock(EnergyTile(host,day,cpu,gpu,width));
   var pc=Read("CPU 风扇");var gc=Read("显卡风扇");
   if(pc!=null||gc!=null)AddBlock(ThermalTile(pc,gc,width));
   if(ShowSpace)AddBlock(StorageTile(width));
   if(ShowUptime||Read("活跃时长")!=null)AddBlock(TimeTile(Read("活跃时长"),width));
   var known=new HashSet<string>(labels.Concat(new[]{"下载","上传","今日流量","主机估算","今日耗电","CPU 功耗","GPU 功耗","CPU 风扇","显卡风扇","活跃时长"}));
   foreach(var row in values.Where(pair=>!known.Contains(pair.Key)))AddBlock(DashTile(MeterValue(row.Key,row.Value),7));
   if(body.Children.Count==0)body.Children.Add(Txt("右键选择监控指标",12,dashSub));
  }
 }
}
