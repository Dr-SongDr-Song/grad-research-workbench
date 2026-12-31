using System;
using System.Collections.Generic;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using System.Runtime.InteropServices;

namespace DeskStacks {
 internal static class NativeDesk {
    [StructLayout(LayoutKind.Sequential)]internal struct XY { public int X,Y; }
    [StructLayout(LayoutKind.Sequential)]internal struct Box { public int L,T,R,B; }
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern IntPtr FindWindowEx(IntPtr h,IntPtr prev,string cls,string name);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern IntPtr FindWindow(string cls,string name);
    [DllImport("user32.dll")]internal static extern bool IsWindow(IntPtr h);
    [DllImport("user32.dll")]internal static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")]internal static extern IntPtr GetParent(IntPtr h);
    [DllImport("user32.dll")]internal static extern IntPtr GetAncestor(IntPtr h,uint what);
    [DllImport("user32.dll")]internal static extern IntPtr GetWindow(IntPtr h,uint what);
    [DllImport("user32.dll")]internal static extern bool GetWindowRect(IntPtr h,out Box rect);
    [DllImport("user32.dll")]internal static extern bool ScreenToClient(IntPtr h,ref XY p);
    [DllImport("user32.dll")]internal static extern bool ClientToScreen(IntPtr h,ref XY p);
    [DllImport("user32.dll")]internal static extern IntPtr SetCapture(IntPtr h);
    [DllImport("user32.dll")]internal static extern IntPtr GetCapture();
    [DllImport("user32.dll")]internal static extern bool ReleaseCapture();
    [DllImport("user32.dll")]internal static extern bool GetCursorPos(out XY p);
    [DllImport("user32.dll")]internal static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int height,uint options);
    [DllImport("user32.dll")]internal static extern uint GetDpiForWindow(IntPtr h);
    [DllImport("user32.dll")]static extern bool SystemParametersInfo(int key,int n,out Box rect,int flags);
    [DllImport("user32.dll")]internal static extern int GetWindowLong(IntPtr h,int idx);
    [DllImport("user32.dll")]internal static extern IntPtr WindowFromPoint(XY pt);
    [DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
    [DllImport("kernel32.dll")]static extern uint GetCurrentProcessId();
    internal static bool ExternalApp(Point point,IntPtr host){
        var hit=WindowFromPoint(new XY{X=(int)point.X,Y=(int)point.Y});
        var root=GetAncestor(hit,2);
        if(root==IntPtr.Zero||root==host||root==GetShellWindow())return false;
        GetWindowThreadProcessId(root,out uint pid);
        // The wallpaper on another monitor must not receive a shell copy.
        return pid!=0&&pid!=GetCurrentProcessId()&&!IsDesktop(root);
    }
    [DllImport("user32.dll")]static extern IntPtr GetShellWindow();
    internal static bool IsDesktop(IntPtr h) {
        if(h==IntPtr.Zero||!IsWindowVisible(h))return false;
        IntPtr view=FindWindowEx(h,IntPtr.Zero,"SHELLDLL_DefView",null);
        if(view==IntPtr.Zero || FindWindowEx(view,IntPtr.Zero,"SysListView32",null)==IntPtr.Zero)return false;
        uint p,s;GetWindowThreadProcessId(h,out p);GetWindowThreadProcessId(GetShellWindow(),out s);
        return s!=0 && p==s;
    }
    internal static IntPtr FindHost(){
        IntPtr prog=FindWindow("Progman",null);
        if(IsDesktop(prog))return prog;
        IntPtr worker=IntPtr.Zero;
        for(int i=0;i<180;i++){
            worker=FindWindowEx(IntPtr.Zero,worker,"WorkerW",null);
            if(worker==IntPtr.Zero)break;
            if(IsDesktop(worker))return worker;
        }
        return IntPtr.Zero;
    }
    internal static Rect Work(){
        Box a;
        if(!SystemParametersInfo(0x30,0,out a,0)||a.R<=a.L||a.B<=a.T)throw new InvalidOperationException("无法读取工作区");
        return new Rect(a.L,a.T,a.R-a.L,a.B-a.T);
    }
    internal static double Scale(IntPtr h){
        try{return Math.Max(96u,GetDpiForWindow(h))/96d;}catch{return 1;}
    }
    [DllImport("user32.dll")]static extern IntPtr MonitorFromPoint(XY point,uint flags);
    [DllImport("shcore.dll")]static extern int GetDpiForMonitor(IntPtr monitor,int type,out uint x,out uint y);
    [DllImport("user32.dll")]static extern uint GetDpiForSystem();
    internal static double FloatingScale(){
        // (0,0) is on the primary monitor. No Explorer host is required.
        try{
            var monitor=MonitorFromPoint(new XY(),1); // MONITOR_DEFAULTTOPRIMARY
            uint dx,dy;
            if(monitor!=IntPtr.Zero&&GetDpiForMonitor(monitor,0,out dx,out dy)==0&&dx>0)
                return Math.Max(96u,dx)/96d;
        }catch(EntryPointNotFoundException){}catch(DllNotFoundException){}
        try{return Math.Max(96u,GetDpiForSystem())/96d;}catch(EntryPointNotFoundException){return 1;}
    }
    internal static Point Cursor(){
        XY p;GetCursorPos(out p);return new Point(p.X,p.Y);
    }
 }
 internal sealed class Surface:IDisposable {
    const int WS_POPUP=unchecked((int)0x80000000), WS_CHILD=0x40000000, ClipChildrenAndSiblings=0x06000000;
    const int WS_EX_TOOLWINDOW=0x80, WS_EX_NOACTIVATE=0x08000000, WS_EX_TOPMOST=0x08, WS_EX_TRANSPARENT=0x20;
    const uint SWP_NOACTIVATE=0x10, SWP_SHOWWINDOW=0x40, SWP_NOZORDER=0x04, SWP_NOMOVE=0x02, SWP_NOSIZE=0x01;
    const int SW_SHOWNOACTIVATE=4;
    static readonly IntPtr HWND_TOPMOST=new IntPtr(-1);
    [DllImport("user32.dll")]static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")]static extern bool ShowWindow(IntPtr h,int mode);
    // An Explorer host is a z-order reference only. Children of a redirected
    // wallpaper can receive input even when the compositor never paints them.
    internal readonly IntPtr DesktopRoot;
    readonly IntPtr registeredHandle;
    static readonly HashSet<IntPtr> desktopCards=new HashSet<IntPtr>();
    const uint SWP_NOOWNERZORDER=0x200;
    static readonly IntPtr HWND_NOTOPMOST=new IntPtr(-2),HWND_BOTTOM=new IntPtr(1);
    [DllImport("user32.dll")]static extern IntPtr GetForegroundWindow();
    internal static bool DesktopActive(IntPtr host){
        return host!=IntPtr.Zero && GetForegroundWindow()==host;
    }
    internal bool OnScreen=>NativeDesk.IsWindowVisible(Hwnd)&&!IsIconic(Hwnd);
    internal bool Pinned=>(NativeDesk.GetWindowLong(Hwnd,-20)&WS_EX_TOPMOST)!=0;
    // Insert after the last ordinary window above Explorer. Never pass a
    // topmost window as the anchor, which could promote a normal card.
    static IntPtr Anchor(IntPtr root,out int placed){
        placed=0;
        if(root==IntPtr.Zero||!NativeDesk.IsWindow(root))return HWND_BOTTOM;
        IntPtr prev=root;
        for(int n=0;n<2048;n++){
            prev=NativeDesk.GetWindow(prev,3); // GW_HWNDPREV
            if(prev==IntPtr.Zero)return IntPtr.Zero;
            if(desktopCards.Contains(prev)){placed++;continue;}
            if(!NativeDesk.IsWindowVisible(prev)||IsIconic(prev))continue;
            if((NativeDesk.GetWindowLong(prev,-20)&WS_EX_TOPMOST)!=0)return IntPtr.Zero;
            return prev;
        }
        return HWND_BOTTOM;
    }
    internal static bool InDesktopBand(IntPtr root){
        int count;Anchor(root,out count);
        return count==desktopCards.Count;
    }
    void Place(int x,int y,int width,int height,uint flags){
        var hwnd=Hwnd;
        if(!Floating && Pinned)NativeDesk.SetWindowPos(hwnd,HWND_NOTOPMOST,0,0,0,0,
            SWP_NOACTIVATE|SWP_NOOWNERZORDER|SWP_NOMOVE|SWP_NOSIZE);
        if(IsIconic(hwnd))ShowWindow(hwnd,SW_SHOWNOACTIVATE);
        int count;
        // Pointer feedback moves many times a second without changing z-order.
        IntPtr after=(flags&SWP_NOZORDER)!=0?IntPtr.Zero:Floating?HWND_TOPMOST:Anchor(DesktopRoot,out count);
        uint mode=flags|SWP_NOOWNERZORDER|SWP_NOACTIVATE|SWP_SHOWWINDOW;
        // Win+D moves Progman to the head of the non-topmost band.
        // Windows can ignore HWND_TOP for an inactive tool window in that state.
        // Only cross this boundary when the shell itself obscures this card
        // and no other visible normal window is ahead of the desktop.
        if(!Floating && (flags&SWP_NOZORDER)==0 && after==IntPtr.Zero &&
           DesktopActive(DesktopRoot) && Bounds.Width>0 && Bounds.Height>0){
            var p=new NativeDesk.XY{X=(int)(Bounds.X+Bounds.Width/2),Y=(int)(Bounds.Y+Bounds.Height/2)};
            if(NativeDesk.GetAncestor(NativeDesk.WindowFromPoint(p),2)==DesktopRoot &&
               NativeDesk.SetWindowPos(hwnd,HWND_TOPMOST,x,y,width,height,mode)){
                uint stay=SWP_NOMOVE|SWP_NOSIZE|SWP_NOACTIVATE|SWP_NOOWNERZORDER;
                if(!NativeDesk.SetWindowPos(hwnd,HWND_NOTOPMOST,0,0,0,0,stay))
                    NativeDesk.SetWindowPos(hwnd,HWND_BOTTOM,0,0,0,0,stay);
                // Recheck the shell neighbour in case an app opened during recovery.
                after=Anchor(DesktopRoot,out count);
                if(after==IntPtr.Zero && !Pinned)return;
            }
        }
        // HWND_NOTOPMOST alone leaves a window above all normal applications.
        if(NativeDesk.SetWindowPos(hwnd,after,x,y,width,height,mode))return;
        // An app can exit between enumerating and placing a window.
        if(!Floating && NativeDesk.SetWindowPos(hwnd,HWND_BOTTOM,x,y,width,height,mode))return;
        throw new InvalidOperationException("无法定位桌面分区");
    }
    internal readonly HwndSource Source;
    internal readonly double Scale;
    internal IntPtr Hwnd {get{return Source.IsDisposed?IntPtr.Zero:Source.Handle;}}
    internal bool Floating {get{return DesktopRoot==IntPtr.Zero;}}
    internal bool Alive {
        get{
            var h=Hwnd;
            if(h==IntPtr.Zero||!NativeDesk.IsWindow(h))return false;
            return (NativeDesk.GetWindowLong(h,-16)&(WS_POPUP|WS_CHILD))==WS_POPUP;
        }
    }
    internal FrameworkElement Content {get; private set;}
    internal Rect Bounds {get; private set;}
    internal Surface(IntPtr host,string name,bool passThrough=false){
        DesktopRoot=host;
        var prm=new HwndSourceParameters("DeskStacks."+name){
            ParentWindow=IntPtr.Zero,WindowStyle=ClipChildrenAndSiblings|WS_POPUP,
            ExtendedWindowStyle=WS_EX_NOACTIVATE|WS_EX_TOOLWINDOW|(Floating?WS_EX_TOPMOST:0)|
                (passThrough?WS_EX_TRANSPARENT:0),Width=1,Height=1,
            PositionX=0,PositionY=0,UsesPerPixelTransparency=true,TreatAsInputRoot=true,
            AcquireHwndFocusInMenuMode=false
        };
        Source=new HwndSource(prm);
        Source.SizeToContent=SizeToContent.Manual;
        Source.CompositionTarget.BackgroundColor=Colors.Transparent;
        Source.AddHook(Hook);
        Scale=NativeDesk.FloatingScale();
        if(!Alive){Dispose();throw new InvalidOperationException("未能创建分区窗口");}
        if(!Floating){registeredHandle=Hwnd;desktopCards.Add(registeredHandle);}
    }
    internal Action<Point> OnPress,OnDrag;
    internal Action<bool> OnRelease;
    internal Action<Point> OnRight;
    internal Action<int> OnWheel;
    internal Action<bool> SetFold;
    internal System.Windows.Controls.ScrollViewer Viewport;
    internal Point LastPoint;
    Point PositionOf(IntPtr h,IntPtr lp) {
        var xy=new NativeDesk.XY{X=(short)(lp.ToInt64()&65535),Y=(short)((lp.ToInt64()>>16)&65535)};
        NativeDesk.ClientToScreen(h,ref xy);
        return new Point(xy.X,xy.Y);
    }
    bool held;
    internal bool Held=>held;
    internal void EndPress(bool release){
        if(!held)return;
        held=false;
        if(NativeDesk.GetCapture()==Hwnd)NativeDesk.ReleaseCapture();
        OnRelease(release);
    }
    IntPtr Hook(IntPtr h,int msg,IntPtr wp,IntPtr lp,ref bool handled){
        if(msg==0x21){handled=true;return new IntPtr(3);}
        if(msg==0x20A && OnWheel!=null){handled=true;OnWheel((short)((wp.ToInt64()>>16)&65535));return IntPtr.Zero;}
        if(msg==0x205 && OnRight!=null){handled=true;OnRight(PositionOf(h,lp));return IntPtr.Zero;}
        if(OnPress!=null){
            if(msg==0x201 || msg==0x203 || (held && msg==0x200 && (wp.ToInt64()&1)!=0)){
                Point pt=LastPoint=PositionOf(h,lp);
                if(msg==0x200)OnDrag(pt);
                else{held=true;NativeDesk.SetCapture(h);OnPress(pt);}
                handled=true;
            }else if(held&&(msg==0x202||msg==0x215||msg==0x1f)){
                if(msg==0x202)LastPoint=PositionOf(h,lp);
                EndPress(msg==0x202);handled=true;
            }
        }
        return IntPtr.Zero;
    }
    internal void Show(FrameworkElement content,Rect rect) {
        Content=content;
        content.Width=rect.Width/Scale;
        content.Height=rect.Height/Scale;
        Source.RootVisual=content;
        Position(rect,true);
    }
    internal void Position(Rect r,bool raise){
        if(!Alive)return;
        int x=(int)Math.Round(r.X),y=(int)Math.Round(r.Y),w=(int)Math.Round(r.Width),h=(int)Math.Round(r.Height);
        Place(x,y,w,h,raise?0u:SWP_NOZORDER);
        Bounds=new Rect(x,y,w,h);
    }
    internal void Front(){
        if(!Alive)return;
        Place(0,0,0,0,SWP_NOSIZE|SWP_NOMOVE);
    }
    public void Dispose(){desktopCards.Remove(registeredHandle);if(!Source.IsDisposed){Source.RemoveHook(Hook);Source.RootVisual=null;Source.Dispose();}Content=null;}
 }
}
