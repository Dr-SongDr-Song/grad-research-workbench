using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text;
using System.Threading;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;

namespace DeskStacks {
 // One STA owns the shell interfaces. Only immutable bitmaps cross threads.
 internal sealed class AppIcons : IDisposable {
    sealed class Slot {
        internal string Path,Extension;
        internal bool Folder,White;
        internal DateTime Stamp;
        internal BitmapSource Bitmap;
        internal bool Done;
        internal readonly List<WeakReference<Image>> Views=new List<WeakReference<Image>>();
    }
    const int Capacity=160;
    readonly Dictionary<string,Slot> slots=new Dictionary<string,Slot>(StringComparer.OrdinalIgnoreCase);
    readonly BlockingCollection<Slot> queue=new BlockingCollection<Slot>();
    readonly Dispatcher ui;
    volatile bool stopped;
    internal AppIcons(Dispatcher dispatcher){
        ui=dispatcher;
        var worker=new Thread(Load){IsBackground=true,Name="DeskStacks file icons"};
        worker.SetApartmentState(ApartmentState.STA);
        worker.Start();
    }
    internal static bool Supports(Item item){
        return item!=null&&(item.Folder||item.PathName!=null||item.Ext!=null);
    }
    static void Present(Slot slot,Image view){
        if(slot.Bitmap==null)return;
        view.Source=slot.Bitmap;
        // A subtle shadow keeps white glyphs visible without changing the icon.
        if(slot.White)view.Effect=new System.Windows.Media.Effects.DropShadowEffect{
            ShadowDepth=0,BlurRadius=4,Opacity=.9,Color=Color.FromRgb(28,45,68)};
    }
    internal void Request(Item item,Image view=null){
        if(stopped||!Supports(item))return;
        string key=String.IsNullOrEmpty(item.PathName)?"type:"+(item.Folder?"folder":item.Ext):item.PathName;
        Slot slot;
        if(!slots.TryGetValue(key,out slot)||slot.Stamp!=item.Stamp){
            slot=new Slot{Path=item.PathName,Extension=item.Ext,Folder=item.Folder,Stamp=item.Stamp};
            slots[key]=slot;
            queue.Add(slot);
        }
        if(view==null)return;
        if(slot.Done)Present(slot,view);
        else slot.Views.Add(new WeakReference<Image>(view));
    }
    // Limit retained images, without dropping live requests for large lists.
    void Trim(){
        while(slots.Count>Capacity){
            string remove=null;
            foreach(var pair in slots)if(pair.Value.Done){remove=pair.Key;break;}
            if(remove==null)return;
            slots.Remove(remove);
        }
    }
    internal void Reset(){slots.Clear();}
    void Load(){
        try{
            foreach(var slot in queue.GetConsumingEnumerable()){
                if(stopped)break;
                BitmapSource bitmap=null;
                try{
                    bitmap=ShellArt.Read(slot.Path,slot.Folder,out slot.White);
                }catch(Exception){/* An unavailable item can still use its registered type. */}
                if(bitmap==null)bitmap=ShellArt.TypeIcon(slot.Extension,slot.Folder);
                if(stopped||ui.HasShutdownStarted)break;
                ui.BeginInvoke(DispatcherPriority.Background,new Action(()=>{
                    if(stopped)return;
                    slot.Bitmap=bitmap;slot.Done=true;
                    Image view;
                    if(bitmap!=null)foreach(var weak in slot.Views)
                        if(weak.TryGetTarget(out view))Present(slot,view);
                    slot.Views.Clear();Trim();
                }));
            }
        }finally{queue.Dispose();}
    }
    public void Dispose(){
        if(stopped)return;
        queue.CompleteAdding();stopped=true;slots.Clear();
    }
 }

 internal static class ShellArt {
    [StructLayout(LayoutKind.Sequential)]struct Size {public int X,Y;}
    [ComImport,Guid("BCC18B79-BA16-442F-80C4-8A59C30C463B"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ImageFactory {
        [PreserveSig]int GetImage(Size pixels,uint flags,out IntPtr bitmap);
    }
    [DllImport("shell32.dll",CharSet=CharSet.Unicode,ExactSpelling=true)]
    static extern int SHCreateItemFromParsingName(string path,IntPtr ctx,ref Guid id,[MarshalAs(UnmanagedType.Interface)]out ImageFactory factory);
    [DllImport("gdi32.dll")]static extern bool DeleteObject(IntPtr handle);
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode)]static extern uint GetDriveType(string root);

    [ComImport,Guid("00021401-0000-0000-C000-000000000046")]class ShellLink {}
    [ComImport,Guid("000214F9-0000-0000-C000-000000000046"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface LinkInfo {
        [PreserveSig]int GetPath([Out,MarshalAs(UnmanagedType.LPWStr)]StringBuilder path,int len,IntPtr findData,uint flags);
        void GetIDList();void SetIDList();void GetDescription();void SetDescription();
        void GetWorkingDirectory();void SetWorkingDirectory();void GetArguments();void SetArguments();
        void GetHotkey();void SetHotkey();void GetShowCmd();void SetShowCmd();
        [PreserveSig]int GetIconLocation([Out,MarshalAs(UnmanagedType.LPWStr)]StringBuilder path,int len,out int index);
    }
    static bool Local(string path){
        if(String.IsNullOrEmpty(path)||path.Length<3||path[1]!=':'||path[2]!='\\')return false;
        uint type=GetDriveType(path.Substring(0,3));
        return type==3||type==6; // Local fixed disk or RAM disk
    }
    // Read path metadata only. Never resolve a broken link or run its target.
    static bool CanExtract(string path,out string target){
        target=null;
        if(!path.EndsWith(".lnk",StringComparison.OrdinalIgnoreCase))return true;
        var link=(LinkInfo)new ShellLink();
        try{
            ((IPersistFile)link).Load(path,0);
            var buffer=new StringBuilder(32768);
            int index;
            if(link.GetIconLocation(buffer,buffer.Capacity,out index)<0)return false;
            string icon=Environment.ExpandEnvironmentVariables(buffer.ToString().Trim().Trim('"'));
            if(icon.Length>0 && !Local(icon))return false;
            buffer.Clear();
            if(link.GetPath(buffer,buffer.Capacity,IntPtr.Zero,4)<0)return false;
            var dest=Environment.ExpandEnvironmentVariables(buffer.ToString().Trim().Trim('"'));
            if(dest.Length>0&&!Local(dest))return false;
            if(Local(dest))target=dest;
            return dest.Length>0||icon.Length>0;
        }finally{Marshal.ReleaseComObject(link);}
    }
    // SHGFI_USEFILEATTRIBUTES requests the icon registered for the type, without
    // opening a document. Use it for categories, missing paths and offline files.
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
    struct FileInfo {
        public IntPtr Icon;
        public int Index;
        public uint Attributes;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=260)]public string DisplayName;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=80)]public string Type;
    }
    [DllImport("shell32.dll",CharSet=CharSet.Unicode,ExactSpelling=true)]
    static extern IntPtr SHGetFileInfoW(string path,uint attrs,out FileInfo info,uint length,uint flags);
    [DllImport("user32.dll")]static extern bool DestroyIcon(IntPtr h);
    internal static BitmapSource TypeIcon(string ext,bool folder){
        const uint Icon=0x100,UseAttributes=0x10;
        var info=new FileInfo();
        try{
            string name=folder?"Folder":"File"+(ext??"");
            if(SHGetFileInfoW(name,folder?16u:128u,out info,(uint)Marshal.SizeOf(typeof(FileInfo)),Icon|UseAttributes)==IntPtr.Zero||
                info.Icon==IntPtr.Zero)return null;
            var source=Imaging.CreateBitmapSourceFromHIcon(info.Icon,Int32Rect.Empty,BitmapSizeOptions.FromEmptyOptions());
            source.Freeze();return source;
        }catch(Exception){return null;}
        finally{if(info.Icon!=IntPtr.Zero)DestroyIcon(info.Icon);}
    }
    internal static BitmapSource Read(string path,bool folder,out bool white){
        white=false;
        if(!Local(path)||!(folder?Directory.Exists(path):File.Exists(path)))return null;
        var attrs=File.GetAttributes(path);
        if((attrs&FileAttributes.Offline)!=0)return null;
        string target=null;
        bool local=folder||CanExtract(path,out target);
        if(!folder&&(path.EndsWith(".url",StringComparison.OrdinalIgnoreCase)||
                    path.EndsWith(".appref-ms",StringComparison.OrdinalIgnoreCase)))local=false;
        var result=Extract(path,!local,out white);
        if(result==null&&target!=null&&File.Exists(target))result=Extract(target,false,out white);
        return result;
    }
    const uint IconOnly=4,CacheOnly=16,ScaleUp=0x100;
    static BitmapSource Prepare(BitmapSource source,out bool white){
        white=false;
        int width=source.PixelWidth,height=source.PixelHeight;
        var straight=source.Format==PixelFormats.Bgra32?source:
            new FormatConvertedBitmap(source,PixelFormats.Bgra32,null,0);
        var pixels=new byte[width*height*4];
        straight.CopyPixels(pixels,width*4,0);
        int visible=0,bright=0,margin=Math.Min(width,height);
        for(int i=0;i<pixels.Length;i+=4){
            if(pixels[i+3]<100)continue;
            visible++;
            // Some legacy shell icons are centered at half size, with a hairline
            // around the bitmap. Measure the glyph without that outer frame.
            int x=(i/4)%width,y=(i/4)/width;
            int inset=Math.Min(Math.Min(x,width-x-1),Math.Min(y,height-y-1));
            if(inset>=3)margin=Math.Min(margin,inset);
            if(pixels[i]>210&&pixels[i+1]>210&&pixels[i+2]>210)bright++;
        }
        if(visible==0)return null;
        if(margin>=Math.Min(width,height)*.14&&margin<Math.Min(width,height)/2){
            int crop=margin-3;
            source=new CroppedBitmap(source,new Int32Rect(crop,crop,width-crop*2,height-crop*2));
        }
        white=bright>=visible*.87&&visible<=width*height*.84;
        source.Freeze();
        return source;
    }
    static BitmapSource Extract(string path,bool cacheOnly,out bool white){
        white=false;
        ImageFactory factory=null;
        IntPtr handle=IntPtr.Zero;
        try{
            Guid iid=typeof(ImageFactory).GUID;
            if(SHCreateItemFromParsingName(path,IntPtr.Zero,ref iid,out factory)<0||factory==null)return null;
            if(factory.GetImage(new Size{X=128,Y=128},IconOnly|ScaleUp|(cacheOnly?CacheOnly:0),out handle)<0||
                    handle==IntPtr.Zero)return null;
            var image=Imaging.CreateBitmapSourceFromHBitmap(handle,IntPtr.Zero,Int32Rect.Empty,BitmapSizeOptions.FromEmptyOptions());
            if(image.PixelWidth<=0||image.PixelHeight<=0)return null;
            return Prepare(image,out white);
        }finally{
            if(handle!=IntPtr.Zero)DeleteObject(handle);
            if(factory!=null)Marshal.ReleaseComObject(factory);
        }
    }
 }
}
