using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Diagnostics;
namespace DeskStacks {
    // The desktop shell view belongs to Explorer. Read and change only its FWF_NOICONS flag.
    // Each operation reacquires the COM view, so stale interface pointers are never saved.
    public interface IIconSwitch {bool? Hidden();bool Set(bool hide);}
    public sealed class ExplorerSwitch:IIconSwitch {
        [ComImport,Guid("85CB6900-4D95-11CF-960C-0080C7F4EE85"),InterfaceType(ComInterfaceType.InterfaceIsDual)]
        interface IShellWindows {
            void GetCount();void Item();void NewEnum();void Register();void RegisterPending();
            void Revoke();void OnNavigate();void OnActivated();
            [PreserveSig] int FindWindowSW([In,MarshalAs(UnmanagedType.Struct)]ref object loc,[In,MarshalAs(UnmanagedType.Struct)]ref object root,int cls,out int hwnd,int options,[MarshalAs(UnmanagedType.IDispatch)]out object dispatch);
        }
        [ComImport,Guid("6D5140C1-7436-11CE-8034-00AA006009FA"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IServiceProvider {
            void QueryService(ref Guid service,ref Guid iid,[MarshalAs(UnmanagedType.Interface)]out IShellBrowser browser);
        }
        [ComImport,Guid("000214E2-0000-0000-C000-000000000046"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IShellBrowser {
            void GetWindow();void ContextSensitiveHelp();
            void InsertMenusSB();void SetMenuSB();void RemoveMenusSB();void SetStatusTextSB();
            void EnableModelessSB();void TranslateAcceleratorSB();void BrowseObject();void GetViewStateStream();
            void GetControlWindow();void SendControlMsg();
            void QueryActiveShellView([MarshalAs(UnmanagedType.IUnknown)]out object view);
        }
        [ComImport,Guid("1AF3A467-214F-4298-908E-06B03E0B39F9"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IFolderView2 {
            void GetCurrentViewMode();void SetCurrentViewMode();void GetFolder();void Item();void ItemCount();void Items();
            void GetSelectionMarkedItem();void GetFocusedItem();void GetItemPosition();void GetSpacing();void GetDefaultSpacing();
            void GetAutoArrange();void SelectItem();void SelectAndPositionItems();
            void SetGroupBy();void GetGroupBy();void SetViewProperty();void GetViewProperty();
            void SetTileViewProperties();void SetExtendedTileViewProperties();void SetText();
            void SetCurrentFolderFlags(uint mask,uint value);
            void GetCurrentFolderFlags(out uint value);
        }
        const uint NoIcons=0x1000;
        static bool? Call(bool? write) {
            object shell=null,dispatch=null,view=null;
            IShellBrowser browser=null;
            try {
                shell=Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("9BA05972-F6A8-11CF-A442-00A0C90A8F39")));
                object loc=0,root=null; int hwnd;
                int hr=((IShellWindows)shell).FindWindowSW(ref loc, ref root,8,out hwnd,1,out dispatch);
                if(hr!=0||dispatch==null)return null;
                Guid service=new Guid("4C96BE40-915C-11CF-99D3-00AA004AE837");
                Guid iid=typeof(IShellBrowser).GUID;
                ((IServiceProvider)dispatch).QueryService(ref service,ref iid,out browser);
                browser.QueryActiveShellView(out view);
                var fv=(IFolderView2)view;
                if(write.HasValue)fv.SetCurrentFolderFlags(NoIcons,write.Value?NoIcons:0u);
                uint flags;
                fv.GetCurrentFolderFlags(out flags);
                return (flags&NoIcons)!=0;
            }catch{return null;}
            finally{
                foreach(var o in new[]{view,browser,dispatch,shell})try{if(o!=null && Marshal.IsComObject(o)) Marshal.ReleaseComObject(o);}catch{}
            }
        }
        public bool? Hidden(){return Call(null);}
        public bool Set(bool hide){return Call(hide)==hide;}
    }
    public interface IStandby:IDisposable {bool Arm(); void Disarm();}
    public sealed class TemporaryHide:IDisposable {
        readonly IIconSwitch icons;
        readonly IStandby backup;
        public bool Owns {get;private set;}
        public TemporaryHide(IIconSwitch i,IStandby b){icons=i;backup=b;}
        public bool? Hidden(){return icons.Hidden();}
        public bool Enter() {
            if(Owns || icons.Hidden()!=false || !backup.Arm())return false;
            if(icons.Hidden()!=false){backup.Disarm();return false;}
            Owns=true;
            if(icons.Set(true))return true;
            Restore();
            return false;
        }
        public bool Restore(){
            if(!Owns)return true;
            if(icons.Hidden()!=false && !icons.Set(false))return false;
            Owns=false;
            backup.Disarm();
            return true;
        }
        public void Dispose(){Restore();backup.Dispose();}
    }
    // A process with no window waits only during an explicitly requested clean session.
    // A normal close cancels it. If the parent ends abnormally it can undo the one flag.
    public class Standby:IStandby {
        EventWaitHandle stop;
        public bool Arm() {
            Disarm();
            string nonce=Guid.NewGuid().ToString("N");
            string evt=@"Local\DesktopStacks_"+nonce;
            try{
                stop=new EventWaitHandle(false,EventResetMode.ManualReset,evt+"_stop");
                using(var ready=new EventWaitHandle(false,EventResetMode.ManualReset,evt+"_ready")){
                    using(var self=Process.GetCurrentProcess())
                    using(var guard=Process.Start(new ProcessStartInfo(self.MainModule.FileName,"--watch "+self.Id+" "+nonce){UseShellExecute=false,CreateNoWindow=true})){
                        if(guard!=null && ready.WaitOne(3500)&&!guard.HasExited)return true;
                    }
                }
            }catch{}
            Disarm();return false;
        }
        public void Disarm() {if(stop!=null){stop.Set();stop.Dispose();stop=null;}}
        public void Dispose(){if(stop!=null){stop.Dispose();stop=null;}}
        public static void Watch(string[] args,IIconSwitch icons) {
            int pid; Guid code;
            if(args.Length!=3||!Int32.TryParse(args[1],out pid)||!Guid.TryParseExact(args[2],"N",out code))return;
            try{
                string evt=@"Local\DesktopStacks_"+code.ToString("N");
                using(var owner=Process.GetProcessById(pid))
                using(var self=Process.GetCurrentProcess())
                using(var stop=EventWaitHandle.OpenExisting(evt+"_stop"))
                using(var ready=EventWaitHandle.OpenExisting(evt+"_ready")){
                    if(!String.Equals(self.MainModule.FileName,owner.MainModule.FileName,StringComparison.OrdinalIgnoreCase)||owner.SessionId!=self.SessionId)return;
                    ready.Set();
                    while(!stop.WaitOne(400)) {
                        if(!owner.HasExited)continue;
                        if(stop.WaitOne(100))return;
                        for(int i=0;i<8;i++){
                            bool? hidden=icons.Hidden();
                            if(hidden==false || (hidden==true && icons.Set(false)))return;
                            Thread.Sleep(650);
                        }
                        return;
                    }
                }
            }catch{}
        }
    }
}
