using System;
using System.IO;
using System.Linq;
using System.Windows;
using System.Windows.Threading;
using Forms=System.Windows.Forms;
using ComData=System.Runtime.InteropServices.ComTypes.IDataObject;

namespace DeskStacks {
 // A native OLE drag uses the original Unicode path (CF_HDROP). No staging
 // file, clipboard mutation, synthetic mouse input or app-specific protocol.
 internal static class FileTransfer {
    internal static ComData Create(string path){
        if(!Path.IsPathRooted(path)||(!File.Exists(path)&&!Directory.Exists(path)))
            throw new FileNotFoundException("拖动的文件已不在原位置。",path);
        var data=new Forms.DataObject();
        data.SetData(Forms.DataFormats.FileDrop,true,new[]{Path.GetFullPath(path)});
        return data;
    }
    internal enum Target { Blocked, Local, Application }
    internal static Forms.DragAction Decide(bool escape,int keys,Target target){
        if(escape||(keys&(2|16))!=0)return Forms.DragAction.Cancel;
        if((keys&1)!=0)return Forms.DragAction.Continue;
        return target==Target.Application?Forms.DragAction.Drop:Forms.DragAction.Cancel;
    }
    // OLE owns capture until drop or cancellation. On returning to this
    // desktop we cancel OLE first, then let the grid handle that one release.
    internal static Point? Run(ComData data,Func<Point,Target> target,Action<Point,bool> feedback,Func<bool> active){
        Point? local=null;
        using(var source=new Forms.Control()){
            source.QueryContinueDrag+=(sender,e)=>{
                bool abort=e.EscapePressed||!active();
                var pt=NativeDesk.Cursor();
                var zone=abort||(e.KeyState&1)!=0?Target.Blocked:target(pt);
                e.Action=Decide(abort,e.KeyState,zone);
                if(!abort&&(e.KeyState&(1|2|16))==0&&zone==Target.Local)local=pt;
            };
            source.GiveFeedback+=(sender,e)=>{
                if(!active())return;
                var pt=NativeDesk.Cursor();
                bool here=target(pt)==Target.Local;
                feedback(pt,here);
                e.UseDefaultCursors=!here;
                if(here)Forms.Cursor.Current=Forms.Cursors.Arrow;
            };
            // This control is just the managed IDropSource. Never show or
            // activate a form. Only offer COPY, including for same-drive drops.
            var result=source.DoDragDrop(data,Forms.DragDropEffects.Copy);
            return result==Forms.DragDropEffects.None?local:null;
        }
    }
 }

 public partial class Panel {
    bool transferring;
    // Isolated fixtures can supply a receiver without ever starting an OS
    // drag at the user's actual cursor location.
    internal Func<ComData,Point?> TestReceiver {get;set;}
    DispatcherTimer pressTimer;
    // Non-activating native surfaces can stop receiving WM_MOUSEMOVE when
    // leaving their bounds. Only sample during an actual file press.
    void WatchFilePress(Surface source){
        if(test)return;
        StopFilePress();
        var timer=pressTimer=new DispatcherTimer(DispatcherPriority.Background);
        timer.Interval=TimeSpan.FromMilliseconds(20);
        int upTicks=0;
        timer.Tick+=(sender,e)=>{
            if(ending||transferring||!source.Held||!source.Alive){StopFilePress();return;}
            if((GetAsyncKeyState(1)&0x8000)==0){
                // Let a queued WM_LBUTTONUP run first. Never manufacture a drop.
                if(++upTicks>=2){StopFilePress();source.EndPress(false);}
                return;
            }
            upTicks=0;
            Point pt=NativeDesk.Cursor();
            if(pt==source.LastPoint)return;
            source.LastPoint=pt;
            source.OnDrag(pt);
        };
        timer.Start();
    }
    void StopFilePress(){pressTimer?.Stop();pressTimer=null;}
    FileTransfer.Target TransferTarget(Point pt){
        if(FolderAt(pt)!=null)return FileTransfer.Target.Local;
        if(ShowLoose&&host!=IntPtr.Zero){
            if(DesktopTarget(pt,out string section)||(section!=null&&section!="bar"))
                return FileTransfer.Target.Local;
        }
        return NativeDesk.ExternalApp(pt,host)?FileTransfer.Target.Application:FileTransfer.Target.Blocked;
    }
    void TransferFile(Item item,Surface source,System.Windows.Controls.Button row){
        StopFilePress();
        transferring=true;
        Point? local=null;
        try{
            // The native WM_CAPTURECHANGED and WPF LostMouseCapture callbacks
            // must reset click tracking without finishing the gesture twice.
            source?.EndPress(false);
            if(row!=null&&row.IsMouseCaptured)row.ReleaseMouseCapture();
            HideFileFeedback();
            var data=FileTransfer.Create(item.PathName);
            var set=Batch(item);
            if(set.Length>1)((Forms.DataObject)data).SetData(Forms.DataFormats.FileDrop,true,set.Select(f=>f.PathName).ToArray());
            if(test){local=TestReceiver(data);return;}
            if((GetAsyncKeyState(1)&0x8000)==0)return;
            local=FileTransfer.Run(data,TransferTarget,(pt,here)=>{
                if(here)DrawFileDrag(item,pt);
                else if(dragImage!=null)HideFileFeedback();
            },()=>!ending&&!closed&&!cancelledDrag&&dragItem==item);
        }catch(Exception ex){
            System.Diagnostics.Debug.WriteLine(ex.Message);
            if(test)throw;
        }finally{
            transferring=false;
            if(dragItem==item)FinishFileDrag(local??new Point(),local.HasValue&&!ending&&!closed);
        }
    }
 }
}
