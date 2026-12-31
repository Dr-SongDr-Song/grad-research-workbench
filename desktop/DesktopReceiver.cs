using System;
using System.IO;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Interop;

namespace DeskStacks {
 // Use the actual folder's IDropTarget. Explorer handles data formats, key
 // modifiers, name collisions, and the choice of move, copy, or link.
 internal sealed partial class DesktopReceiver : IDisposable {
    [ComImport, Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"),
     InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShellItem {
        [PreserveSig] int BindToHandler(IntPtr context,ref Guid handler,ref Guid iid,out IntPtr result);
    }
    [DllImport("shell32.dll",CharSet=CharSet.Unicode,ExactSpelling=true)]
    static extern int SHCreateItemFromParsingName(string path,IntPtr context,ref Guid iid,
        [MarshalAs(UnmanagedType.Interface)] out IShellItem item);
    [DllImport("ole32.dll")] static extern int OleInitialize(IntPtr reserved);
    [DllImport("ole32.dll")] static extern void OleUninitialize();
    [DllImport("ole32.dll")] static extern int RegisterDragDrop(IntPtr hwnd,IntPtr target);
    [DllImport("ole32.dll")] static extern int RevokeDragDrop(IntPtr hwnd);
    [DllImport("kernel32.dll")] static extern uint GetCurrentProcessId();
    [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd,out uint pid);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr hwnd,StringBuilder title,int max);
    static readonly ConditionalWeakTable<HwndSource,object> replaced=new ConditionalWeakTable<HwndSource,object>();
    const int AlreadyRegistered=unchecked((int)0x80040101);

    readonly HwndSource owner;
    IntPtr registered;
    DesktopReceiver(HwndSource source){owner=source;}

    // Accept only our dedicated, newly-created receiver before the first Show.
    static bool Dedicated(IntPtr hwnd){
        uint pid;
        if(GetWindowThreadProcessId(hwnd,out pid)!=GetCurrentThreadId()||pid!=GetCurrentProcessId())return false;
        var caption=new StringBuilder(64);
        return GetWindowText(hwnd,caption,caption.Capacity)>0&&caption.ToString()=="DeskStacks.Drop";
    }
    static IntPtr FolderTarget(string directory){
        IShellItem folder=null;
        try{
            Guid shellItem=typeof(IShellItem).GUID;
            if(SHCreateItemFromParsingName(directory,IntPtr.Zero,ref shellItem,out folder)<0||folder==null)return IntPtr.Zero;
            var uiObject=new Guid("3981E225-F559-11D3-8E3A-00C04F6837D5"); // BHID_SFUIObject
            var dropTarget=new Guid("00000122-0000-0000-C000-000000000046");
            IntPtr result;
            return folder.BindToHandler(IntPtr.Zero,ref uiObject,ref dropTarget,out result)<0?IntPtr.Zero:result;
        }finally{if(folder!=null)Marshal.ReleaseComObject(folder);}
    }
    internal static DesktopReceiver Attach(IntPtr hwnd,string directory){
        if(hwnd==IntPtr.Zero||Thread.CurrentThread.GetApartmentState()!=ApartmentState.STA||
           !Dedicated(hwnd)||string.IsNullOrWhiteSpace(directory)||!Directory.Exists(directory))return null;
        var source=HwndSource.FromHwnd(hwnd);
        if(source==null||!source.CheckAccess()||source.IsDisposed||source.RootVisual!=null)return null;
        var receiver=new DesktopReceiver(source);
        IntPtr target=IntPtr.Zero;
        if(OleInitialize(IntPtr.Zero)<0)return null;
        try{
            target=FolderTarget(directory);
            if(target==IntPtr.Zero)return null;
            if(source.IsDisposed||source.Handle!=hwnd||source.RootVisual!=null||!Dedicated(hwnd))return null;
            int result=RegisterDragDrop(hwnd,target);
            // WPF automatically registers even an empty HwndSource. Replace its
            // default target once, only on this private single-purpose source.
            object marker;
            if(!replaced.TryGetValue(source,out marker)){
                replaced.Add(source,new object());
                if(result==AlreadyRegistered&&RevokeDragDrop(hwnd)==0)
                    result=RegisterDragDrop(hwnd,target);
            }
            if(result!=0)return null;
            receiver.registered=hwnd;
            return receiver;
        }catch(COMException){return null;}
        finally{
            // RegisterDragDrop holds its own reference until RevokeDragDrop.
            if(target!=IntPtr.Zero)Marshal.Release(target);
            if(receiver.registered==IntPtr.Zero)OleUninitialize();
        }
    }

    // Dispose before disposing the HwndSource, on the same dispatcher.
    public void Dispose(){
        if(registered==IntPtr.Zero)return;
        owner.Dispatcher.VerifyAccess();
        IntPtr hwnd=registered;
        registered=IntPtr.Zero;
        try{
            if(!owner.IsDisposed&&owner.Handle==hwnd)RevokeDragDrop(hwnd);
        }finally{OleUninitialize();}
    }
 }
}
