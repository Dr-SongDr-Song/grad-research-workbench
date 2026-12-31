// The workbench's primary taskbar strip. All native coordinates are physical pixels.
// Compile with Framework64 v4 csc, referencing the WPF UIAutomation assemblies.
using System;
using System.Diagnostics;
using System.Net.NetworkInformation;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Automation;

internal static class TrayDock {
 [StructLayout(LayoutKind.Sequential)] struct Rect {public int l,t,r,b;}
 [StructLayout(LayoutKind.Sequential)] struct Point {public int x,y;}
 [DllImport("user32.dll")] static extern IntPtr FindWindow(string c,string n);
 [DllImport("user32.dll")] static extern IntPtr FindWindowEx(IntPtr p,IntPtr a,string c,string n);
 [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h,out Rect r);
 [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);
 [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
 [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);
 [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
 [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
 [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point p);
 [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h,uint f);
 [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out int pid);
 [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h,IntPtr z,int x,int y,int w,int ht,uint flags);
 [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr h,int n);
 static readonly Stopwatch watch=Stopwatch.StartNew();
 const string TaskClass="Shell_TrayWnd";
 sealed class Span {
  public IntPtr task;
  public int top,edge,left,right;
  public long at;
 }
 static volatile Span gap;
 static volatile int pinSize;
 static bool traceDock=Environment.GetEnvironmentVariable("WORKBENCH_DOCK_TRACE")=="1";
 static int Dpi(IntPtr task) { int dpi=(int)GetDpiForWindow(task); return dpi>0?dpi:96; }
 static int Scale(int value,int dpi){ return (value*dpi+48)/96; }
 // Only cache shell control types and geometry. Never request app titles, names or values.
 static Span Measure(bool trace){
  IntPtr task=FindWindow(TaskClass,null);
  if(task==IntPtr.Zero)return null;
  Rect t,a;
  if(!GetWindowRect(task,out t)||!GetWindowRect(FindWindowEx(task,IntPtr.Zero,"TrayNotifyWnd",null),out a))return null;
  int dpi=Dpi(task);
  Span s=new Span{task=task,top=t.t,edge=a.l,left=0,right=a.l,at=watch.ElapsedMilliseconds};
  AutomationElement root=AutomationElement.FromHandle(task);
  if(root==null)return null;
  var request=new CacheRequest();
  request.AutomationElementMode=AutomationElementMode.None;
  request.Add(AutomationElement.BoundingRectangleProperty);
  request.Add(AutomationElement.ControlTypeProperty);
  request.Add(AutomationElement.ClassNameProperty);
  using(request.Activate()){
   var nodes=root.FindAll(TreeScope.Descendants,Condition.TrueCondition);
   foreach(AutomationElement node in nodes){
    var r=node.Cached.BoundingRectangle;
    if(r.IsEmpty||r.Width<1||r.Height<1||r.Bottom<=t.t||r.Top>=t.b||r.Left>=a.l||r.Right<=t.l)continue;
    // 托盘区按钮（例如展开隐藏图标的箭头）可能从托盘左边界外一点开始，
    // 不能让它把可用区间 left 顶到 edge 右边，否则任务栏常驻条会被判为放不下而隐藏。
    if(r.Right>a.l+2)continue;
    var type=node.Cached.ControlType;
    string cls=node.Cached.ClassName??"";
    if(trace)Console.WriteLine("{0}..{1} {2} {3}",r.Left,r.Right,type.ProgrammaticName,cls);
    if(r.Width>Scale(420,dpi)||r.Height<Scale(12,dpi))continue;
    if(type!=ControlType.Button&&type!=ControlType.ListItem&&type!=ControlType.CheckBox&&type!=ControlType.Edit&&type!=ControlType.SplitButton)continue;
    if(cls.IndexOf("Widget",StringComparison.OrdinalIgnoreCase)>=0 && r.Left>a.l/2){
     s.right=Math.Min(s.right,(int)Math.Floor(r.Left));continue;
    }
    s.left=Math.Max(s.left,(int)Math.Ceiling(r.Right));
   }
  }
  if(trace)Console.WriteLine("task={0},{1},{2},{3} dpi={4} gap={5}..{6} tray={7}",t.l,t.t,t.r,t.b,dpi,s.left,s.right,a.l);
  return s.left>0?s:null;
 }
 static void Scan(){
  while(true){
   try{var next=Measure(false);if(next!=null)gap=next;}catch(Exception){}
   Thread.Sleep(2000);
  }
 }
 static void Commands(){
  try{
   string cmd;
   while((cmd=Console.ReadLine())!=null){
    int size;
    if(int.TryParse(cmd,out size))pinSize=size>0&&size<=160040?size:0;
    if(traceDock)Console.Error.WriteLine("pin={0}",pinSize);
   }
  }catch(System.IO.IOException){}
  pinSize=0;
 }
 static bool Visible(IntPtr task,Rect r,int height){
  // 只按任务栏自身可见性和几何位置判断。远程控制/录屏等置顶透明覆盖层会用
  // WindowFromPoint 命中自己，之前会导致常驻条被误判为“任务栏隐藏”而不显示。
  if(!IsWindowVisible(task)||r.t>=height-5||r.b>height+3||r.b<=0)return false;
  return true;
 }
 // Validate ownership on every update. Only the workbench strip can be moved.
 static bool Owns(IntPtr bar,int parent){
  int pid;
  return bar!=IntPtr.Zero&&GetWindowThreadProcessId(bar,out pid)!=0&&pid==parent;
 }
 static void Maintain(IntPtr bar,int parent,int left,int edge,int top,int bottom,int dpi,bool hidden){
  if(!Owns(bar,parent)||!IsWindowVisible(bar))return;
  if(IsIconic(bar)){if(!hidden)ShowWindowAsync(bar,4);return;}
  Rect r;
  if(!GetWindowRect(bar,out r))return;
  int w=r.r-r.l,size=pinSize,pin=size/100,content=Scale(size%100,dpi);
  // Windows can pad a transparent 40px Electron surface to a 64px HWND.
  // Anchor the visible content, never the invisible bottom padding.
  int x=edge-Scale(6,dpi)-w,y=top+(bottom-top-content)/2;
  if(traceDock)Console.Error.WriteLine("width={0}, height={1}, pin={2}, rect={3},{4}, desired={5},{6}, left={7}",w,r.b-r.t,pin,r.l,r.t,x,y,left);
  // SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS.
  if(pin>0&&Math.Abs(w-Scale(pin,dpi))<=3&&x>=left&&y>=top&&
     (Math.Abs(x-r.l)>1||Math.Abs(y-r.t)>1)){
   bool ok=SetWindowPos(bar,IntPtr.Zero,x,y,0,0,0x4015);
   if(traceDock)Console.Error.WriteLine("set={0}",ok);
   return;
  }
  if(hidden)return;
  var hit=GetAncestor(WindowFromPoint(new Point{x=r.l+32,y=r.t+12}),2);
  if(hit!=bar&&hit!=IntPtr.Zero&&hit!=FindWindow("#32768",null))
   SetWindowPos(bar,new IntPtr(-1),0,0,0,0,0x4013);
 }
 static long lastIn=-1,lastOut=-1,lastMs=-2000,down=-1,up=-1;
 static void Network(long ms){
  long rx=0,tx=0;
  down=up=-1;
  try{
   foreach(var n in NetworkInterface.GetAllNetworkInterfaces()){
    if(n.OperationalStatus!=OperationalStatus.Up||(n.NetworkInterfaceType!=NetworkInterfaceType.Ethernet&&n.NetworkInterfaceType!=NetworkInterfaceType.Wireless80211))continue;
    var stats=n.GetIPv4Statistics();
    rx+=stats.BytesReceived;tx+=stats.BytesSent;
   }
   if(lastIn>=0&&ms>lastMs&&rx>=lastIn&&tx>=lastOut){down=(rx-lastIn)*1000/(ms-lastMs);up=(tx-lastOut)*1000/(ms-lastMs);}
   lastIn=rx;lastOut=tx;
  }catch(Exception){lastIn=lastOut=-1;}
  lastMs=ms;
 }
 static void Run(Process parent,IntPtr bar){
  var scanner=new Thread(Scan){IsBackground=true};
  scanner.SetApartmentState(ApartmentState.MTA);
  scanner.Start();
  new Thread(Commands){IsBackground=true}.Start();
  string prev=null;
  long lastMessage=-1000;
  while(!parent.HasExited&&Owns(bar,parent.Id)){
   long now=watch.ElapsedMilliseconds;
   var t=FindWindow(TaskClass,null);
   int width=GetSystemMetrics(0),height=GetSystemMetrics(1);
   Rect task=new Rect(),a=new Rect();
   bool ok=t!=IntPtr.Zero&&GetWindowRect(t,out task)&&
     GetWindowRect(FindWindowEx(t,IntPtr.Zero,"TrayNotifyWnd",null),out a)&&
     a.l>0&&a.l<width&&task.b>task.t&&task.r-task.l>task.b-task.t;
   bool hidden=!ok||!Visible(t,task,height);
   int dpi=ok?Dpi(t):96;
   int top=Math.Max(task.t,a.t),bottom=Math.Min(height,Math.Min(task.b,a.b));
   var s=gap;
   bool measured=ok&&s!=null&&s.task==t&&s.top==task.t&&now-s.at<5000;
   int left=measured?s.left:-1;
   int edge=measured&&s.edge==a.l?s.right:a.l;
   if(ok&&bottom>top&&measured)Maintain(bar,parent.Id,left,edge,top,bottom,dpi,hidden);
   bool sample=now-lastMs>=2000;
   if(sample)Network(now);
   string geometry=String.Join(",",edge,top,width,height,hidden?1:0);
   string extra=String.Join(",",bottom,left,dpi);
   if(sample||geometry+":"+extra!=prev||now-lastMessage>=1000){
    Console.WriteLine("[{0},{1},{2},{3}]",geometry,down,up,extra);
    prev=geometry+":"+extra;
    lastMessage=now;
   }
   Thread.Sleep(250);
  }
 }
 [MTAThread] static void Main(string[] args){
  try{SetProcessDpiAwarenessContext(new IntPtr(-4));}catch(EntryPointNotFoundException){SetProcessDPIAware();}
  if(args.Length==1&&args[0]=="--probe"){Measure(true);return;}
  if(args.Length!=2)return;
  using(var parent=Process.GetProcessById(int.Parse(args[0]))){
   // Standalone dashboard: only network counters, no taskbar inspection.
   if(args[1]=="--traffic"){
    try{
     while(!parent.HasExited){
      Network(watch.ElapsedMilliseconds);
      Console.WriteLine("[0,0,0,0,1,{0},{1},0,-1,96]",down,up);
      Thread.Sleep(2000);
     }
    }catch(System.IO.IOException){}
    return;
   }
   try{Run(parent,new IntPtr(long.Parse(args[1])));}catch(System.IO.IOException){}
  }
 }
}
