using System;
using System.IO;
using System.Linq;
using System.Diagnostics;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Input;
namespace DeskStacks {
 public partial class Panel {
        bool wallpaperBusy;
    string wallpaperFolder,ffmpegFolder;
    void PickWallpaper(){
        var dlg=new Microsoft.Win32.OpenFileDialog{Title="更换动态壁纸 · 自动静音，保留原画质",Filter="MP4 视频|*.mp4",InitialDirectory=Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory)};
        if(dlg.ShowDialog()==true)ApplyVideo(dlg.FileName);
    }
    async void ApplyVideo(string file){
        if(wallpaperBusy){MessageBox.Show("正在导入视频，请稍候。");return;}
        wallpaperBusy=true;
        try{
            wallpaperFolder=ChooseToolFolder(wallpaperFolder??FindWallpaperEngine(),"Wallpaper Engine","wallpaper64.exe");
            if(wallpaperFolder==null)return;
            ffmpegFolder=ChooseToolFolder(ffmpegFolder??Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),@"Microsoft\WinGet\Links"),"FFmpeg","ffmpeg.exe");
            if(ffmpegFolder==null)return;
            await System.Threading.Tasks.Task.Run(()=>InstallVideo(file,wallpaperFolder,ffmpegFolder));
            Note("已发送动态壁纸切换请求");
        }catch(Exception ex){MessageBox.Show(ex.Message,"更换动态壁纸");}
        finally{wallpaperBusy=false;}
    }
    static string FindWallpaperEngine(){
        // Steam records the actual library location, including secondary drives.
        foreach(var key in new[]{
            @"HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\Steam App 431960",
            @"HKEY_LOCAL_MACHINE\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\Steam App 431960",
            @"HKEY_CURRENT_USER\Software\Valve\Steam"}){
            try{
                bool steam=key.EndsWith(@"\Steam",StringComparison.OrdinalIgnoreCase);
                string path=Microsoft.Win32.Registry.GetValue(key,steam?"SteamPath":"InstallLocation",null) as string;
                if(string.IsNullOrWhiteSpace(path)||!Path.IsPathRooted(path))continue;
                if(steam)path=Path.Combine(path,@"steamapps\common\wallpaper_engine");
                if(File.Exists(Path.Combine(path,"wallpaper64.exe")))return path;
            }catch(Exception e) when(e is System.Security.SecurityException||e is UnauthorizedAccessException||e is IOException||e is ArgumentException){}
        }
        return null;
    }
    static string ChooseToolFolder(string folder,string tool,string executable){
        if(!string.IsNullOrWhiteSpace(folder)&&File.Exists(Path.Combine(folder,executable)))return folder;
        using(var dialog=new System.Windows.Forms.FolderBrowserDialog{
            Description="未找到 "+tool+"。请选择包含 "+executable+" 的安装目录。尚未安装可取消。",ShowNewFolderButton=false}){
            while(dialog.ShowDialog()==System.Windows.Forms.DialogResult.OK){
                if(File.Exists(Path.Combine(dialog.SelectedPath,executable)))return dialog.SelectedPath;
                if(MessageBox.Show("所选目录里没有 "+executable+"，请重新选择。","更换动态壁纸",MessageBoxButton.OKCancel,MessageBoxImage.Information)!=MessageBoxResult.OK)break;
            }
        }
        return null;
    }
    static void InstallVideo(string file,string root,string ffmpegRoot){
        var exe=Path.Combine(root,"wallpaper64.exe");
        var ff=Path.Combine(ffmpegRoot,"ffmpeg.exe");
        if(!File.Exists(exe)||!File.Exists(ff))throw new IOException("未找到 Wallpaper Engine 或 FFmpeg，请检查安装位置。");
        var info=new FileInfo(file);
        string id;
        using(var sha=System.Security.Cryptography.SHA256.Create())
            id=BitConverter.ToString(sha.ComputeHash(System.Text.Encoding.UTF8.GetBytes(info.FullName+"|"+info.Length+"|"+info.LastWriteTimeUtc.Ticks))).Replace("-","").Substring(0,24);
        string dir=Path.Combine(root,"projects","myprojects","Stacks_"+id);
        string project=Path.Combine(dir,"project.json");
        Directory.CreateDirectory(dir);
        if(!File.Exists(project)||!File.Exists(Path.Combine(dir,"video.mp4"))){
            string tmp=Path.Combine(dir,"import.mp4");
            try{
                RunVideoTool(ff,"-nostdin -y -hide_banner -loglevel error -protocol_whitelist file -i \""+info.FullName+"\" -map 0:V:0 -c:v copy -an import.mp4",dir);
                RunVideoTool(ff,"-nostdin -y -hide_banner -loglevel error -i import.mp4 -frames:v 1 -vf scale=480:-2 preview.jpg",dir);
                File.Copy(tmp,Path.Combine(dir,"video.mp4"),true);
                var json=new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(new {title=Path.GetFileNameWithoutExtension(file),type="video",file="video.mp4",preview="preview.jpg"});
                File.WriteAllText(project,json);
            }finally{if(File.Exists(tmp))File.Delete(tmp);}
        }
        Process.Start(new ProcessStartInfo(exe,"-control openWallpaper -file \""+project+"\""){WorkingDirectory=root,UseShellExecute=false}).Dispose();
    }
    static void RunVideoTool(string exe,string args,string dir){
        using(var p=Process.Start(new ProcessStartInfo(exe,args){WorkingDirectory=dir,UseShellExecute=false,CreateNoWindow=true,RedirectStandardError=true})){
            var err=p.StandardError.ReadToEnd();
            p.WaitForExit();
            if(p.ExitCode!=0)throw new IOException("视频导入失败，请检查视频格式及磁盘空间。\n"+err.Substring(0,Math.Min(300,err.Length)));
        }
    }
    ContextMenu NewMenu(){
        var menu=new ContextMenu{Style=(Style)W.FindResource("MenuSurface"),FontFamily=W.FontFamily};
        // Desktop surfaces run outside the main window's WPF resource tree.
        var line=(Style)W.FindResource("Divider");
        menu.Resources.Add(typeof(Separator),line);
        WatchMenu(menu);
        return menu;
    }
    MenuItem Menu(string name,Action command) {
        var m=new MenuItem{Style=(Style)W.FindResource("MenuChoice"),Header=name,Padding=new Thickness(7,5,12,5),FontFamily=W.FontFamily,FontSize=13};
        if(command!=null)m.Click+=(s,e)=>command();
        return m;
    }
    void Populate(ContextMenu menu,Item it) {
        menu.Items.Clear();
        menu.Items.Add(Menu("打开",()=>OpenPath(it.PathName,false)));
        FileMenu(menu,it);
        if(ShowLoose){
            if(P.Loose.ContainsKey(it.PathName))menu.Items.Add(Menu("收回分区",()=>Later(()=>ReturnLoose(it))));
            else menu.Items.Add(Menu("单独放到桌面",()=>Later(()=>PlaceLoose(it,new Point(double.NaN,double.NaN)))));
        }
        if(!it.Folder && string.Equals(Path.GetExtension(it.PathName),".mp4",StringComparison.OrdinalIgnoreCase))menu.Items.Add(Menu("设为动态壁纸（静音）",()=>Later(()=>ApplyVideo(it.PathName)))); menu.Items.Add(Menu("在文件夹中定位",()=>OpenPath(it.PathName,true)));
        menu.Items.Add(Menu(it.Folder?"复制文件夹":"复制文件",()=>{
            try{
                var files=FileTransfer.Create(it.PathName);
                System.Windows.Forms.Clipboard.SetDataObject(files,true);
                Note("已复制，可在目标窗口按 Ctrl + V 粘贴");
            }catch(FileNotFoundException){Note("原文件已移动或无法访问。");}
            catch{Note("无法复制，请稍后重试。");}
        }));
        menu.Items.Add(Menu("复制完整路径",()=>{try{Clipboard.SetText(it.PathName);Note("已复制路径");}catch{Note("剪贴板正忙，请稍后重试。");}}));
        menu.Items.Add(new Separator());
        menu.Items.Add(Menu(P.IsStar(it.PathName)?"取消星标":"固定到「本周在做」",()=>Star(it)));
        var to=Menu("指定项目分组",null);
        foreach(var r in P.Groups.Concat(new[]{new Rule("inbox","待整理","")})){
            var mi=Menu(r.Name,()=>Assign(it,r.Id)); mi.IsChecked=it.Group==r.Id; to.Items.Add(mi);
        }
        to.Items.Add(new Separator());
        to.Items.Add(Menu("新建分组并加入…",()=>Later(()=>{
            if(boardEnabled)ShowPanel();
            if(!SheetOpen)EditRule(null,it);
        })));
        menu.Items.Add(to);
        var reset=Menu("恢复自动分组",()=>Assign(it,null));reset.IsEnabled=P.Choices.ContainsKey(it.PathName);
        menu.Items.Add(reset);
    }
    void OpenBin(){
        if(test)return;
        try{
            var exe=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),"explorer.exe");
            Process.Start(new ProcessStartInfo(exe,"shell:RecycleBinFolder"){UseShellExecute=false});
        }catch{Note("未能打开 Windows 回收站。");}
    }
    void OpenPath(string path,bool locate){
        if(test)return;
        try{
            if(!File.Exists(path)&&!Directory.Exists(path)){Note("原文件已移动或无法访问，正在刷新。");BeginRefresh(false);return;}
            if(locate){
                var exe=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),"explorer.exe");
                Process.Start(new ProcessStartInfo(exe,"/select,\""+path+"\""){UseShellExecute=false});
            } else {
                string ext=Path.GetExtension(path).ToLowerInvariant();
                if(!Directory.Exists(path)&& new[]{".cmd",".exe",".vbs",".bat",".ps1",".js",".reg",".msi",".scr",".com",".hta",".url"}.Contains(ext)){
                    if(MessageBox.Show(W,"确认通过系统打开以下程序、脚本或链接？\n\n"+path,"打开项目",MessageBoxButton.YesNo,MessageBoxImage.Question,MessageBoxResult.No)!=MessageBoxResult.Yes)return;
                }
                Process.Start(new ProcessStartInfo{FileName=path,UseShellExecute=true,WorkingDirectory=Path.GetDirectoryName(path)});
            }
        }catch(System.ComponentModel.Win32Exception e){if(e.NativeErrorCode!=1223)Note("系统无法打开该项，可右键选择「在文件夹中定位」。");}
        catch{Note("打开失败，请检查路径和访问权限。");}
    }
    internal void Star(Item it){
        bool make=!P.IsStar(it.PathName);
        P.SetStar(it.PathName,make);Draw(true);
        Note(make?"已固定到「本周在做」":"已取消星标");Commit();
    }
    internal void Assign(Item it,string group){
        P.Loose.Remove(it.PathName);
        if(group==null)P.Choices.Remove(it.PathName);else P.Choices[it.PathName]=group;
        Note(group==null?"已恢复自动分组":"已更改分组，文件位置不变");Rebuild();
    }
    void Rebuild(){
        Data.Apply(P);Draw(true);Commit();
    }
    bool SheetOpen {get{return Get<Border>("Shade").Visibility==Visibility.Visible;}}
    StackPanel body {get{return Get<StackPanel>("SheetBody");}}
    StackPanel actions {get{return Get<StackPanel>("Buttons");}}
    void Sheet(string name) {
        if(compact)ToggleCompact();
        Txt("SheetTitle").Text=name;body.Children.Clear();actions.Children.Clear();
        Visible("NoteBox",false);Visible("Shade",true);Get<Grid>("Page").IsEnabled=false;
        Cmd("Small").IsEnabled=false;
        Keyboard.ClearFocus();Get<ScrollViewer>("SheetView").ScrollToHome();
    }
    void Dismiss() {
        Visible("Shade",false);Get<Grid>("Page").IsEnabled=true;Cmd("Small").IsEnabled=true;
        body.Children.Clear();actions.Children.Clear();Visible("NoteBox",false);Keyboard.ClearFocus();
    }
    void Para(string text,string color=muted,bool bold=false){
        var t=T(text,bold?14:13,color,bold); t.TextWrapping=TextWrapping.Wrap;t.LineHeight=23;t.Margin=new Thickness(0,bold?11:1,0,7);body.Children.Add(t);
    }
    Button Bottom(string text,Action run,bool primary=false){
        var b=new Button{Content=text,Background=Ink(primary?"#0877EA":"#DFE5ED"),FontSize=13,Foreground=Ink(primary?"#FFFFFF":primaryInk),
                        Padding=new Thickness(14,8,14,8),Margin=new Thickness(7,0,0,0)};
        b.Click+=(s,e)=>run();actions.Children.Add(b);return b;
    }
    void Inline(string label,Action run,string color=aqua) {
        var b=new Button{Content=label,HorizontalAlignment=HorizontalAlignment.Left,Foreground=Ink(color),FontSize=13,Background=Ink("#E6EBF3"),Margin=new Thickness(0,6,0,5)};
        b.Click+=(s,e)=>run();body.Children.Add(b);
    }
    internal void EditRule(Rule r,Item add=null) {
        if(boardEnabled && !W.IsVisible && !test){ShowPanel();if(SheetOpen)return;}
        Sheet(r==null?"新建项目分组":"编辑项目分组");
        Para("分组名称",primaryInk,true);
        var n=new TextBox{Text=r==null?"":r.Name,MaxLength=24};body.Children.Add(n);
        LabelFor(n,"分组名称");
        Para("文件名关键词",primaryInk,true);
        var k=new TextBox{Text=r==null?"":r.Keywords,TextWrapping=TextWrapping.Wrap,MinHeight=72,MaxHeight=146,MaxLength=1000,AcceptsReturn=true,VerticalScrollBarVisibility=ScrollBarVisibility.Auto};
        body.Children.Add(k);LabelFor(k,"关键词");
        Para("用逗号或换行分隔，命中任意一个就归入该组。留空可完全手动分组。");
        Para("手动指定优先。多组同时命中时按列表从上到下匹配，新组排在最前。右键组名可以调整优先级。");
        if(r!=null && new[]{"tools","media","talk","lab"}.Contains(r.Id)){
            string category=r.Id=="lab"?"数据与表格":r.Id=="talk"?"演示文稿":r.Id=="media"?"图片与音视频":"软件与快捷方式";
            Para("无关键词命中时，本组也会接收"+category+"。");
        }
        if(add!=null)Para("同时加入   "+add.Label,aqua);
        if(r!=null)Inline("移除此分组",()=>ConfirmRemove(r),"#C32D2B");
        Bottom("取消",Dismiss);
        Bottom("保存",()=>{
            string name=n.Text.Trim();
            if(name.Length==0){Note("请填写分组名称。");n.Focus();return;}
            if(name=="待整理" || name=="本周在做" || P.Groups.Any(z=>z!=r && String.Equals(z.Name,name,StringComparison.OrdinalIgnoreCase))){
                Note("此名称已使用，请换一个。");n.Focus();return;
            }
            Rule g=r;
            if(g==null){g=new Rule("g"+Guid.NewGuid().ToString("N"),name,k.Text.Trim());P.Groups.Insert(0,g);}
            else{g.Name=name;g.Keywords=k.Text.Trim();}
            if(add!=null)P.Choices[add.PathName]=g.Id;
            if(r==null){P.Mode=0;detail=null;query.Clear();view.ScrollToHome();}
            Dismiss();Rebuild();
        },true);
        n.Focus(); n.SelectAll();
    }
    void ConfirmRemove(Rule r) {
        Sheet("移除「"+r.Name+"」？");
        Para("这个操作只移除分组和该组的手动归类记录。所有文件都留在原位置，星标保留，项目会重新分类。",primaryInk);
        Bottom("取消",()=>EditRule(r));
        Bottom("确认移除",()=>{P.RemoveRule(r.Id);detail=null;Dismiss();Rebuild();},true);
    }
    const string manual="如需手动切换，请右击 Windows 桌面空白处，选择「查看」→「显示桌面图标」。";
    void UpdateClean() {
        bool active=clean.Owns;
        Txt("CleanText").Text=active?"恢复图标":"清爽模式";
        var action=Cmd("Clean");
        action.Background=active?Ink("#160579FF"):Brushes.Transparent;
        action.ToolTip=active?"恢复 Windows 桌面图标":"临时隐藏 Windows 桌面图标";
        LabelFor(action,Txt("CleanText").Text);
    }
    internal void ShowClean() {
        resumePending=false;
        if(clean.Owns){
            if(clean.Restore()){existingHidden=false;P.CleanOnLogin=false;UpdateClean();Commit();Note("已恢复 Windows 桌面图标。");}
            else Note("暂时无法恢复图标。"+manual);
            return;
        }
        var now=clean.Hidden();
        if(now!=false){
            Sheet(now==true?"系统图标已隐藏":"暂时无法访问桌面视图");
            Para(now==true?"桌面图标在进入本模式前就已隐藏，本次不会改变原有设置。":"当前未能读取 Windows 图标状态，本次不会更改。",primaryInk);
            Para(manual);Para("面板内的分组、搜索和星标仍可正常使用。");
            Bottom("知道了",Dismiss,true);return;
        }
        Sheet("临时隐藏桌面图标？");
        Para("开启后，Windows 桌面的文件、文件夹、快捷方式和回收站图标会一起隐藏。文件位置和内容保持不变。",primaryInk);
        Para("如果配置了登录自动启动，下次登录也会沿用清爽模式。点「恢复图标」可取消。");
        Para("如何恢复",aqua,true);
        Para("点「恢复图标」或退出软件即可恢复。最小化、折叠面板时继续隐藏。回收站仍可从面板底部打开。");
        Para("仅在开启期间，会有一个本地辅助进程等待主窗口退出，异常退出时尝试恢复图标。");
        Para("断电或系统异常后若图标未恢复，"+manual);
        Para("现有的第三方桌面分区和桌宠可能仍会显示。",primaryInk);
        Bottom("取消",Dismiss);
        Bottom("开启清爽模式",()=>{
            Dismiss();
            if(clean.Enter()){P.CleanOnLogin=true;UpdateClean();Commit();Note("已临时隐藏图标。退出软件时会恢复。");}
            else if(clean.Owns){UpdateClean();Note("图标状态无法确认，请点「恢复图标」。");}
            else Note("未能开启清爽模式。"+manual);
        },true);
    }
    internal void Help() {
        Sheet("使用说明");
        Para("桌面叠放  3.7.1     ·     桌面分区",aqua,true);
        Para("顶部卷帘展开后等高，包括空分区。右击标题可选择分区固定高度。文件名自动换行，悬停不改变宽度。单击标题收放，重新展开时保留滚动位置。");
        Para("平铺分区",primaryInk,true);
        Para("按住分区标题移动，拖右下角调整大小，点标题或箭头单独折叠和展开。文件较多时在分区内滚动查看。右击分区可将高度上限设为三分之一屏或半屏。位置、大小和折叠状态会自动保存。");
        Para("点「一键平铺」按文件数量调整各分区的宽高，左侧留给临时文件。文件增减后再点一次即可重新排列。右击分区可「撤销平铺」。切回叠放后，工具栏固定在桌面右下角。");
        Para("左下双箭头收起或展开全部。点「叠放」或右击分区选「切换到右侧叠放」可收回到右侧。右击分区可锁定移动和缩放。");
        Para("文件操作",primaryInk,true);
        Para("右击文件或文件夹可以重命名、移动或查看属性。管理面板里选中文件也可按 F2。");
        Para("拖到实际文件夹图标上会移动原件，按住 Ctrl 松手则复制。拖到分区标题上仅归组。叠放模式下，拖到含文件夹的分区标题上稍候即可展开。");
        Para("拖动文件",primaryInk,true);
        Para("按住临时图标、分区或管理面板里的文件，拖到微信聊天输入区等支持文件拖放的窗口。原件保留在原处，拖动中按 Esc 可取消。");
        Para("也可以右击文件选择「复制文件」，再到聊天输入区按 Ctrl + V 粘贴。");
        Para("在清爽模式下，把文件从分区或管理面板拖到桌面空白处，即可单独显示。拖回分区标题或右键选「收回分区」。临时图标只改变显示，仍可在管理面板搜索原件。");
        Para("拖动时鼠标对准图标中心，蓝色高亮标出最近的空格。松手后图标自动对齐，网格随即隐藏。");
        Para("默认把新放进个人桌面的文件单独显示。右键分区可关闭「新文件单独显示」或一次收回全部临时图标。");
        Para("分区默认仅在桌面显示，普通软件窗口会盖住它们。按 Win + D 查看桌面。点右上角「分区」或再次双击程序可刷新分区，不改变显示模式。只有右键菜单里的「悬浮置顶显示」会把分区切到前面。");
        Para("登录启动时只显示桌面分区，清爽模式沿用上次选择。右击分区可调整图标大小。平铺和右侧叠放分别记住自己的布局和锁定状态。");
        Para("切到右侧叠放时，单击卡片展开，再点一次收起。拖动卡片可单独移位。展开后，滚轮翻页、双击打开文件。");
        Para("关掉这个面板会保留桌面分区。右击分区或托盘图标可退出整个程序。");
        Inline("更换动态壁纸…",PickWallpaper,aqua); if(boardEnabled)Inline("退出桌面叠放",QuitDesktop,"#C32D2B");
        Para("只显示个人与公共桌面的第一层项目，忽略隐藏、系统和常见临时文件。显示名称、类型与修改时间。文件、文件夹和快捷方式沿用 Windows 资源管理器图标，不解析文档内容。");
        Para("查找与打开",primaryInk,true);
        Para("双击文件或选中后按 Enter 打开。上下方向键选择文件。悬停可查看完整路径。右键可定位原件、复制路径、指定分组或恢复自动分组。");
        Para("用空格组合搜索词。最近修改按文件修改时间排序，排除文件夹、程序与快捷方式。");
        Para("分组与星标",primaryInk,true);
        Para("点星标固定文件。「本周在做」优先展示最近固定的 3 项，点标题管理全部，不会自动清空。");
        Para("点击项目分组进入，选「编辑分组」修改关键词。右键组名可以把它移到最前。所有操作只影响面板内的分组。");
        Para("窗口与快捷键",primaryInk,true);
        Para("左上角红色按钮收起面板，黄色最小化，绿色放大或还原。拖动标题栏移动，双击折叠或展开。拖动右下角调整大小。");
        if(cardHotkey)Para("Ctrl + Alt + K   收起面板并刷新分区");
        Para((hooked?"Ctrl + Alt + J   唤出或收起面板\n":"点击托盘图标可以唤出面板\n")+"Ctrl + F   搜索     F5   刷新     Esc   返回");
        Para("配置位置",primaryInk,true);
        Para(prefs.FileName);
        if(prefs.Warning.Length>0)Para(prefs.Warning,"#9D4116");
        Inline("恢复默认分组…",()=>{
            Sheet("恢复默认分组？");Para("会重置关键词、自定义分组和手动归类。所有文件与星标均保留。",primaryInk);
            Bottom("取消",Help);Bottom("恢复默认",()=>{P.Groups=Options.Defaults();P.Choices.Clear();Dismiss();Select(0);Rebuild();},true);
        });
        Bottom("返回",Dismiss,true);
    }
 }
}
