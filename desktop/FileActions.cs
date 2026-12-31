using System;
using System.IO;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Threading;
using System.Runtime.InteropServices;
namespace DeskStacks {
 internal static class RealFiles {
    internal static void Recycle(string[] paths){
        foreach(var path in paths){
            if(!Catalog.Roots().Contains(Path.GetDirectoryName(path),StringComparer.OrdinalIgnoreCase)||
               path.Length>=260||path.IndexOfAny(new[]{'*','?'})>=0||(!File.Exists(path)&&!Directory.Exists(path))||
               new DriveInfo(Path.GetPathRoot(path)).DriveType!=DriveType.Fixed)
                throw new IOException("仅支持本机桌面上的现有项目。请在资源管理器中检查路径。");
        }
        if(paths.Length==0)return;
        var op=new Op{operation=3,from=string.Join("\0",paths)+"\0\0",flags=0x40|0x10|0x4000};
        int result=SHFileOperationW(ref op);
        if(op.cancelled)throw new OperationCanceledException();
        if(result!=0)throw new IOException("Windows 未完成删除，请检查文件占用或权限。");
    }
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
    struct Op {
        public IntPtr owner;public uint operation;
        [MarshalAs(UnmanagedType.LPWStr)]public string from;
        [MarshalAs(UnmanagedType.LPWStr)]public string to;
        public ushort flags;
        [MarshalAs(UnmanagedType.Bool)]public bool cancelled;
        public IntPtr map;public IntPtr progress;
    }
    [DllImport("shell32.dll",CharSet=CharSet.Unicode,ExactSpelling=true)]static extern int SHFileOperationW(ref Op op);
    [DllImport("shell32.dll",CharSet=CharSet.Unicode)]internal static extern bool SHObjectProperties(IntPtr owner,uint type,string name,string page);
    internal static bool Same(string a,string b)=>string.Equals(a,b,StringComparison.OrdinalIgnoreCase);
    internal static string Destination(string parent,string leaf){
        if(string.IsNullOrWhiteSpace(leaf)||leaf.IndexOfAny(Path.GetInvalidFileNameChars())>=0||leaf.EndsWith(".")||leaf.EndsWith(" ")||
          System.Text.RegularExpressions.Regex.IsMatch(leaf.Split('.')[0].Trim(),@"^(CON|AUX|PRN|NUL|COM[1-9]|LPT[1-9])$",System.Text.RegularExpressions.RegexOptions.IgnoreCase))
            throw new IOException("名称无效。请检查特殊字符、保留名称和结尾的空格或句点。");
        return Path.Combine(parent,leaf);
    }
    internal static string Apply(string path,string folder,string rename,bool copy){
        path=Path.GetFullPath(path);folder=Path.GetFullPath(folder);
        bool dir=Directory.Exists(path);
        if(!dir&&!File.Exists(path))throw new IOException("原文件已不在此位置。");
        if(!Directory.Exists(folder))throw new IOException("目标文件夹已不存在。");
        var to=Destination(folder,rename??Path.GetFileName(path));
        if(rename!=null&&!Same(folder,Path.GetDirectoryName(path)))throw new IOException("不能在改名时改变路径。");
        if(Same(path,to)){
            if(rename==null)throw new IOException("项目已在此文件夹内。");
            if(path==to)return path;
            if(dir)Directory.Move(path,to);else File.Move(path,to);
            return to;
        }
        if(dir&&(Same(path,folder)||folder.StartsWith(path+"\\",StringComparison.OrdinalIgnoreCase)))throw new IOException("不能将文件夹放入自身或其子目录。");
        if(File.Exists(to)||Directory.Exists(to))throw new IOException("已有同名项目，未覆盖。请换一个名称。");
        if(path.Length>=260||to.Length>=260)throw new IOException("路径太长，请在资源管理器中处理。");
        var op=new Op{operation=rename!=null?4u:copy?2u:1u,from=path+"\0\0",to=to+"\0\0",flags=0x40|0x8|0x200};
        int result=SHFileOperationW(ref op);
        if(op.cancelled)throw new OperationCanceledException();
        if(result!=0||!(dir?Directory.Exists(to):File.Exists(to)))throw new IOException("Windows 未能完成操作，请检查权限或文件占用。");
        return to;
    }
 }
 public partial class Panel {
    [DllImport("user32.dll")]static extern bool SetForegroundWindow(IntPtr h);
    Button deleteSelection;
    bool deleteHeld;
    void ClearTileSelection(){
        if(deleteSelection!=null)deleteSelection.Background=Brushes.Transparent;
        deleteSelection=null;
    }
    void FocusDesktop(){
        if(!test&&P.DesktopOnly&&host!=IntPtr.Zero&&NativeDesk.IsDesktop(host)&&GetForegroundWindow()!=host)SetForegroundWindow(host);
    }
    void PollDelete(){
        bool down=(GetAsyncKeyState(46)&32768)!=0;
        bool edge=down&&!deleteHeld;deleteHeld=down;
        if(!edge||test||!ready||ending||fileDialog||dragging||!P.DesktopOnly||host==IntPtr.Zero||
           GetForegroundWindow()!=host||currentMenu?.IsOpen==true||PressedButtons()!=0||
           (GetAsyncKeyState(16)&32768)!=0||(GetAsyncKeyState(17)&32768)!=0||(GetAsyncKeyState(18)&32768)!=0)return;
        Item[] targets;
        if(deleteSelection!=null){
            if(!deleteSelection.IsVisible||!deleteSelection.IsLoaded||!(deleteSelection.Tag is Item))return;
            targets=new[]{(Item)deleteSelection.Tag};
        }else targets=looseIcons.Where(k=>picked.Contains(k.Key)&&k.Value.OnScreen).Select(k=>k.Value.Content.Tag as Item).Where(i=>i!=null).ToArray();
        if(targets.Length>0&&clean.Owns)Later(()=>ConfirmRecycle(targets));
        else if(targets.Length>0&&deleteSelection!=null)Later(()=>ConfirmRecycle(targets));
    }
    void ConfirmRecycle(Item[] items){
        if(fileDialog||ending||items.Length==0)return;
        fileDialog=true;
        try{
            var paths=items.Select(i=>i.PathName).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
            string list=string.Join("\n",paths.Take(9))+(paths.Length>9?"\n… 共 "+paths.Length+" 项":"");
            if(MessageBox.Show("将以下 "+paths.Length+" 项移到回收站？\n\n"+list,"桌面叠放 · 确认删除",MessageBoxButton.YesNo,MessageBoxImage.Warning,MessageBoxResult.No)!=MessageBoxResult.Yes)return;
            RealFiles.Recycle(paths);
            ClearTileSelection();picked.Clear();PaintPicks();
        }catch(Exception ex){FileError(ex);}
        finally{fileDialog=false;if(!test)BeginRefresh(false);}
    }
    bool fileDialog;
    string hoverGroup;
    DispatcherTimer hoverClock;
    Border targetBadge;
    void FileError(Exception ex){
        if(ex is OperationCanceledException)return;
        if(test)throw ex;
        MessageBox.Show(ex.Message,"桌面叠放",MessageBoxButton.OK,MessageBoxImage.Information);
    }
    internal void RenameDialog(Item it,string newParent=null){
        if(fileDialog)return;
        fileDialog=true;
        try{
            bool create=newParent!=null;
            string title=create?"新建文件夹":it.Folder?"重命名文件夹":"重命名文件";
            var dialog=new Window{Title=title,Width=445,SizeToContent=SizeToContent.Height,ResizeMode=ResizeMode.NoResize,
                WindowStartupLocation=WindowStartupLocation.CenterScreen,Topmost=true,ShowInTaskbar=false,FontFamily=W.FontFamily,FontSize=14,Background=Brushes.White};
            var stack=new StackPanel{Margin=new Thickness(20)};
            dialog.Content=stack;
            stack.Children.Add(new TextBlock{Text=create?newParent:it.Name,TextWrapping=TextWrapping.Wrap,Foreground=Brushes.SlateGray,MaxHeight=86});
            var name=new TextBox{Text=create?"新建文件夹":it.Name,MaxLength=255,Padding=new Thickness(6),Margin=new Thickness(0,12,0,14)};
            stack.Children.Add(name);
            var bar=new StackPanel{Orientation=Orientation.Horizontal,HorizontalAlignment=HorizontalAlignment.Right};
            var ok=new Button{Content="确定",IsDefault=true,Width=84,Height=31};
            var cancel=new Button{Content="取消",IsCancel=true,Width=84,Height=31,Margin=new Thickness(8,0,0,0)};
            bar.Children.Add(ok);bar.Children.Add(cancel);stack.Children.Add(bar);
            dialog.Loaded+=(s,e)=>{name.Focus();name.Select(0,create||it.Folder?name.Text.Length:Math.Max(1,Path.GetFileNameWithoutExtension(it.Name).Length));};
            ok.Click+=(s,e)=>{
                try{
                    if(create){
                        string path=RealFiles.Destination(newParent,name.Text);
                        if(!Directory.Exists(newParent)||Directory.Exists(path)||File.Exists(path))throw new IOException("原目录不存在或已有同名项目。");
                        Directory.CreateDirectory(path);
                    }else{
                        if(!it.Folder&&!RealFiles.Same(Path.GetExtension(name.Text),it.Ext)&&MessageBox.Show(dialog,"更改扩展名可能导致文件无法正常打开。继续吗？",title,MessageBoxButton.YesNo,MessageBoxImage.Warning,MessageBoxResult.No)!=MessageBoxResult.Yes)return;
                        string dest=RealFiles.Apply(it.PathName,Path.GetDirectoryName(it.PathName),name.Text,false);
                        P.Rename(it.PathName,dest);Commit();
                    }
                    dialog.DialogResult=true;
                }catch(Exception ex){FileError(ex);}
            };
            if(dialog.ShowDialog()==true)BeginRefresh(false);
        }finally{fileDialog=false;}
    }
    internal void Into(Item file,Item folder,bool copy){
        try{
            RealFiles.Apply(file.PathName,folder.PathName,null,copy);
            if(!copy){P.Loose.Remove(file.PathName);P.Choices.Remove(file.PathName);P.SetStar(file.PathName,false);Commit();}
        }catch(Exception ex){FileError(ex);}
        finally{if(!test)BeginRefresh(false);}
    }
    void FileMenu(ContextMenu menu,Item it){ menu.Items.Add(Menu("移到回收站…",()=>Later(()=>ConfirmRecycle(new[]{it}))));
        menu.Items.Add(Menu("重命名…",()=>Later(()=>RenameDialog(it))));
        var move=Menu("移动到桌面文件夹",null);
        foreach(var dest in Data.Items.Where(x=>x.Folder&&!RealFiles.Same(x.PathName,it.PathName)).OrderBy(x=>x.Name)){
            var row=Menu(dest.Name+(dest.Source=="公共桌面"?"（公共）":""),()=>Later(()=>Into(it,dest,false)));
            row.ToolTip=dest.PathName;move.Items.Add(row);
        }
        if(move.Items.Count>0)menu.Items.Add(move);
        if(it.Folder)menu.Items.Add(Menu("粘贴文件副本",()=>Later(()=>{
            try{
                var paths=Clipboard.GetFileDropList();
                if(paths.Count==0)throw new IOException("请先在资源管理器或桌面叠放中复制文件。");
                foreach(string path in paths)RealFiles.Apply(path,it.PathName,null,true);
            }catch(Exception ex){FileError(ex);}
        })));
        if(it.Folder)menu.Items.Add(Menu("在此新建文件夹…",()=>Later(()=>RenameDialog(null,it.PathName))));
        menu.Items.Add(Menu("属性",()=>Later(()=>RealFiles.SHObjectProperties(IntPtr.Zero,2,it.PathName,null))));
    }
    void FolderReceiver(FrameworkElement element,Item dest){
        if(!dest.Folder)return;
        element.AllowDrop=true;
        DragEventHandler over=(s,e)=>{
            e.Handled=true;e.Effects=DragDropEffects.None;
            if(!transferring&&e.Data.GetDataPresent(DataFormats.FileDrop)&&(e.AllowedEffects&DragDropEffects.Copy)!=0)e.Effects=DragDropEffects.Copy;
        };
        element.PreviewDragEnter+=over;element.PreviewDragOver+=over;
        element.PreviewDrop+=(s,e)=>{
            over(s,e);if(e.Effects!=DragDropEffects.Copy)return;
            e.Effects=DragDropEffects.None;
            try{
                var paths=e.Data.GetData(DataFormats.FileDrop) as string[];
                if(paths==null)return;
                foreach(string path in paths){RealFiles.Apply(path,dest.PathName,null,true);e.Effects=DragDropEffects.Copy;}
            }catch(Exception ex){FileError(ex);}
        };
    }
    internal Item FolderAt(Point pt){
        var hit=NativeDesk.WindowFromPoint(new NativeDesk.XY{X=(int)pt.X,Y=(int)pt.Y});
        var root=NativeDesk.GetAncestor(hit,2);
        bool Match(Surface s)=>s!=null&&s.Alive&&s.Bounds.Contains(pt)&&(test||root==s.Hwnd);
        if(W.IsVisible&&source!=null&&root==source.Handle){
            DependencyObject el=W.InputHitTest(W.PointFromScreen(pt)) as DependencyObject;
            while(el is Visual){if(el is Button b&&b.Tag is Item i&&i.Folder)return i;el=VisualTreeHelper.GetParent(el);}
        }
        var surface=Match(drawer)?drawer:surfaces.Values.FirstOrDefault(Match);
        if(surface!=null){
            var entry=AtButton(surface,pt)?.Tag as Item;
            return entry!=null&&entry.Folder?entry:null;
        }
        return looseIcons.Values.FirstOrDefault(Match)?.Content?.Tag as Item;
    }
    internal static bool CopyGesture()=> (Keyboard.Modifiers&ModifierKeys.Control)!=0;
    void StopHover(){
        hoverClock?.Stop();hoverGroup=null;targetBadge=null;
    }
    void HoverFolderGroup(Point pt){
        string key;DesktopTarget(pt,out key);
        if((TileMode&&(!Strips||key==null||!TileFolded(P,key)))||opened==key||!groups.Any(g=>g.Key==key&&g.Files.Any(i=>i.Folder)))key=null;
        if(key==hoverGroup)return;
        hoverClock?.Stop();hoverGroup=key;
        if(key==null)return;
        hoverClock=new DispatcherTimer{Interval=TimeSpan.FromMilliseconds(490)};
        hoverClock.Tick+=(s,e)=>{
            ((DispatcherTimer)s).Stop();
            if(dragItem==null||ending||cancelledDrag||hoverGroup!=key||!surfaces.ContainsKey(key))return;
            if(Strips){
                ApplyStrips(key,false);
            }else ToggleGroup(key);
            // DrawerInput preserves the current gesture when the visible page changes.
            dragImage?.Front();
        };hoverClock.Start();
    }
 }
}
