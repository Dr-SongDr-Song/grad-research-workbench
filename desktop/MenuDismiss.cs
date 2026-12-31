using System;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Interop;
using System.Windows.Threading;

namespace DeskStacks {
 public partial class Panel {
    [DllImport("user32.dll")]static extern IntPtr GetForegroundWindow();
    readonly DispatcherTimer menuWatch=new DispatcherTimer(DispatcherPriority.Input){Interval=TimeSpan.FromMilliseconds(24)};
    ContextMenu currentMenu;
    IntPtr menuForeground;
    int lastInside,menuButtons;
    bool desktopMenu;
    static int PressedButtons(){
        return ((GetAsyncKeyState(1)&32768)!=0?1:0)|((GetAsyncKeyState(2)&32768)!=0?2:0)|((GetAsyncKeyState(4)&32768)!=0?4:0);
    }
    static IntPtr MenuHwnd(FrameworkElement el){
        return el==null?IntPtr.Zero:(PresentationSource.FromVisual(el) as HwndSource)?.Handle??IntPtr.Zero;
    }
    static bool WithinMenu(FrameworkElement visual,Point point,IntPtr focus){
        var h=MenuHwnd(visual);
        if(h==IntPtr.Zero||!NativeDesk.IsWindowVisible(h))return false;
        if(focus!=IntPtr.Zero)return h==focus;
        NativeDesk.Box r;
        return NativeDesk.GetWindowRect(h,out r)&&point.X>=r.L&&point.X<r.R&&point.Y>=r.T&&point.Y<r.B;
    }
    static bool InMenuTree(ItemsControl items,Point pt,IntPtr focus){
        if(WithinMenu(items,pt,focus))return true;
        foreach(var child in items.Items){
            if(!(child is MenuItem m)||!m.IsSubmenuOpen)continue;
            var popup=m.Template?.FindName("PART_Popup",m) as Popup;
            if(popup?.Child is FrameworkElement border && WithinMenu(border,pt,focus))return true;
            if(InMenuTree(m,pt,focus))return true;
        }
        return false;
    }
    void ForgetMenu(ContextMenu menu){
        if(menu!=currentMenu)return;
        menuWatch.Stop();menuWatch.Tick-=MenuTick;currentMenu=null;
    }
    void DismissDesktopMenu(){
        var m=currentMenu;if(m==null)return;
        ForgetMenu(m);
        foreach(var child in m.Items)if(child is MenuItem item && item.IsSubmenuOpen)item.IsSubmenuOpen=false;
        m.IsOpen=false;
    }
    void WatchMenu(ContextMenu menu){
        menu.StaysOpen=false;
        menu.Opened+=(s,e)=>{
            if(currentMenu==menu)return;
            DismissDesktopMenu();
            currentMenu=menu;
            desktopMenu=menu.PlacementTarget==null||Window.GetWindow(menu.PlacementTarget)!=W;
            lastInside=Environment.TickCount;
            menuButtons=PressedButtons();menuForeground=GetForegroundWindow();
            menuWatch.Tick+=MenuTick;menuWatch.Start();
        };
        menu.Closed+=(s,e)=>ForgetMenu(menu);
        menu.PreviewKeyDown+=(s,e)=>{if(e.Key==System.Windows.Input.Key.Escape && menu==currentMenu){e.Handled=true;DismissDesktopMenu();}};
    }
    void MenuTick(object sender,EventArgs e){
        CheckMenu(NativeDesk.Cursor(),GetForegroundWindow(),PressedButtons(),(GetAsyncKeyState(27)&32768)!=0,Environment.TickCount);
    }
    void CheckMenu(Point pt,IntPtr focus,int buttons,bool escape,int tick){
        var m=currentMenu;if(m==null)return;
        var anchor=m.PlacementTarget as FrameworkElement;
        if(!m.IsOpen||ending||escape||anchor==null||!anchor.IsVisible||MenuHwnd(anchor)==IntPtr.Zero){
            DismissDesktopMenu();return;
        }
        if(focus!=IntPtr.Zero&&focus!=menuForeground){
            if(focus!=MenuHwnd(anchor)&&!InMenuTree(m,pt,focus)){DismissDesktopMenu();return;}
            menuForeground=focus;
        }
        bool press=(buttons&~menuButtons)!=0;menuButtons=buttons;
        if(InMenuTree(m,pt,IntPtr.Zero)){lastInside=tick;return;}
        if(press||(desktopMenu&&unchecked((uint)(tick-lastInside))>=1100))DismissDesktopMenu();
    }
 }
}
