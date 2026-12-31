using System;
using System.Linq;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;

namespace DeskStacks {
 public partial class Panel {
    // With FWF_NOICONS set Explorer can refuse a drop on blank wallpaper.
    // Offer the real Desktop folder's IDropTarget just under a held pointer,
    // only while a drag reaches blank desktop. No hooks or permanent overlay.
    [DllImport("user32.dll")]static extern short GetAsyncKeyState(int key);
    readonly DispatcherTimer dropTimer=new DispatcherTimer(DispatcherPriority.Input);
    Surface dropArea;
    DesktopReceiver receiver;
    bool heldOutside,failedDrop;
    Point downAt;
    Point lastOver,releasePoint;
    int released;
    bool waitingForDrop;
    string personalDesktop;
    void StartDropBridge(){
        personalDesktop=Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
        dropTimer.Interval=TimeSpan.FromMilliseconds(22);
        dropTimer.Tick+=(sender,e)=>{ TrackShellClick(); PollDelete();
            if(baseline!=null){
                bool up=(GetAsyncKeyState(1)&32768)==0;
                try{
                    if(!ShowLoose||dragging||PressedButtons()>1||(GetAsyncKeyState(27)&32768)!=0)EndBox(true);
                    else {UpdateBox(NativeDesk.Cursor());if(up)EndBox(false);}
                }catch{EndBox(true);}
                if(up)heldOutside=false;
                return;
            }
            if(!ShowLoose||host==IntPtr.Zero||!ready||dragging||NativeDesk.GetCapture()!=IntPtr.Zero){
                heldOutside=failedDrop=false;
                if(dropArea!=null)StopDropBridge();
                return;
            }
            if((GetAsyncKeyState(1)&0x8000)==0){
                if(heldOutside)dropTimer.Interval=TimeSpan.FromMilliseconds(22);
                heldOutside=failedDrop=false;
                if(dropArea==null)return;
                // Let the source finish sending IDropTarget.Drop before revoking.
                if(!waitingForDrop){
                    releasePoint=lastOver;
                    released=Environment.TickCount;waitingForDrop=true;
                }else if(unchecked((uint)(Environment.TickCount-released))>=240)StopDropBridge();
                return;
            }
            var pt=NativeDesk.Cursor();
            if(!heldOutside){
                if(waitingForDrop)StopDropBridge();
                heldOutside=true;downAt=pt;
                if(looseIcons.Count>0&&currentMenu?.IsOpen!=true&&DesktopTarget(pt,out _)&&!looseIcons.Values.Any(s=>s.Bounds.Contains(pt))){
                    failedDrop=true;
                    BeginBox(pt,(GetAsyncKeyState(17)&32768)!=0);
                }
                dropTimer.Interval=TimeSpan.FromMilliseconds(18);
                return;
            }
            if(failedDrop||(pt-downAt).Length<5*scale)return;
            try{TrackDrop(pt);}catch{failedDrop=true;StopDropBridge();}
        };
        dropTimer.Start();
    }
    void TrackDrop(Point point){
        if(!work.Contains(point)||String.IsNullOrEmpty(personalDesktop))return;
        var hit=NativeDesk.WindowFromPoint(new NativeDesk.XY{X=(int)point.X,Y=(int)point.Y});
        var root=NativeDesk.GetAncestor(hit,2);
        if(root!=host&&root!=dropArea?.Hwnd)return;
        lastOver=point;
        if(dropArea!=null&&dropArea.Bounds.Contains(point)&&
            Math.Abs(point.X-dropArea.Bounds.X-dropArea.Bounds.Width/2)<dropArea.Bounds.Width*.35&&
            Math.Abs(point.Y-dropArea.Bounds.Y-dropArea.Bounds.Height/2)<dropArea.Bounds.Height*.35)return;
        var box=ClampBox(work,new Rect(point.X-180*scale,point.Y-150*scale,360*scale,300*scale),0);
        if(dropArea==null){
            if(roots.Length==0||!String.Equals(roots[0],personalDesktop,StringComparison.OrdinalIgnoreCase))return;
            dropArea=new Surface(host,"Drop");
            receiver=DesktopReceiver.Attach(dropArea.Hwnd,personalDesktop);
            if(receiver==null){failedDrop=true;StopDropBridge();return;}
            dropArea.Show(new Border{Background=Ink("#01000000")},box);
            // Keep actual files and sections above the transient drop target.
            foreach(var icon in looseIcons.Values)icon.Front();
            RaiseBoard();
            if(drawer!=null)drawer.Front();
        }else if(box!=dropArea.Bounds)dropArea.Position(box,false);
    }
    void StopDropBridge(){
        waitingForDrop=false;
        if(receiver!=null){receiver.Dispose();receiver=null;}
        if(dropArea!=null){dropArea.Dispose();dropArea=null;}
    }
    Point ArrivalPoint(Point point){
        if(released!=0&&unchecked((uint)(Environment.TickCount-released))<1600&&work.Contains(releasePoint))
            return releasePoint;
        return point;
    }
 }
}
