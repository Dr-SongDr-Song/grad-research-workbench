using System;
using System.IO;
using System.Windows;
using System.Reflection;
using System.Threading;
using System.Windows.Threading;
using System.Security.Principal;
[assembly: AssemblyTitle("桌面叠放")]
[assembly: AssemblyProduct("桌面叠放 | DeskStacks")]
[assembly: AssemblyDescription("桌面分区卡片与文件管理面板")]
[assembly: AssemblyVersion("3.7.8.0")]
[assembly: AssemblyFileVersion("3.7.8.0")]
[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.7", FrameworkDisplayName=".NET Framework 4.7")]
namespace DeskStacks {
 public static class Program {
    internal static string DesktopDir{
     get{
      var folder=Environment.GetEnvironmentVariable("WORKBENCH_DESKTOP_DIR");
      if(!string.IsNullOrWhiteSpace(folder)&&Path.IsPathRooted(folder))return Path.GetFullPath(folder);
      return Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,@"..\..\..\Profile\DeskStacks"));
     }
    }
    [STAThread] public static void Main(string[] args) {
        if(args.Length==3 && args[0]=="--watch"){Standby.Watch(args,new ExplorerSwitch());return;}
        string key=@"Local\ResearchWorkbenchDeskStacks_"+WindowsIdentity.GetCurrent().User.Value;
        if(args.Length==1&&args[0]=="--quit"){
            EventWaitHandle existing;
            if(EventWaitHandle.TryOpenExisting(key+"_end_desktop",out existing))
                using(existing)existing.Set();
            return;
        }
        if(args.Length==1&&args[0]=="--manage"){
            EventWaitHandle manager;
            if(EventWaitHandle.TryOpenExisting(key+"_manage",out manager)){using(manager)manager.Set();return;}
        }
        bool first;
        using(var managerEvent=new EventWaitHandle(false,EventResetMode.AutoReset,key+"_manage"))
        using(var single=new Mutex(true,key,out first))
        using(var quit=new EventWaitHandle(false,EventResetMode.AutoReset,key+"_end_desktop"))
        using(var wake=new EventWaitHandle(false,EventResetMode.AutoReset,key+"_show")){
            if(!first){wake.Set();return;}
            using(var clean=new TemporaryHide(new ExplorerSwitch(),new Standby())){
                try{
                    var app=new Application {ShutdownMode=ShutdownMode.OnExplicitShutdown};
                    string folder=DesktopDir;Directory.CreateDirectory(folder);
                    string cfg=Path.Combine(folder,"settings.json");
                    var panel=new Panel(Catalog.Roots(),new Prefs(cfg),clean,false);
                    var manage=ThreadPool.RegisterWaitForSingleObject(managerEvent,(s,tm)=>{if(!app.Dispatcher.HasShutdownStarted)app.Dispatcher.BeginInvoke(new Action(panel.ManageResearch));},null,-1,false);
                    var watcher=ThreadPool.RegisterWaitForSingleObject(wake,(s,tm)=>{
                        if(!app.Dispatcher.HasShutdownStarted)app.Dispatcher.BeginInvoke(new Action(()=>{panel.ReloadGlassPrefs();panel.RevealCards();}));
                    },null,-1,false);
                    var stop=ThreadPool.RegisterWaitForSingleObject(quit,(s,tm)=>{
                        if(!app.Dispatcher.HasShutdownStarted)app.Dispatcher.BeginInvoke(new Action(panel.QuitDesktop));
                    },null,-1,false);
                    bool login=Array.IndexOf(args,"--login")>=0;
                    // A manual program update may restore the previously open group.
                    // A tiled desktop restores each group's own state instead.
                    if(!login&&!panel.P.Tiled){
                        string group=Array.Find(args,a=>a.StartsWith("--open-group=",StringComparison.Ordinal));
                        if(group!=null)panel.opened=group.Substring("--open-group=".Length);
                    }
                    app.Startup+=(s,e)=>panel.StartDesktop(Array.IndexOf(args,"--resume-clean-session")>=0,
                                                          login||Array.IndexOf(args,"--desktop-only")>=0,login);
                    if(Array.IndexOf(args,"--manage")>=0)app.Startup+=(s,e)=>panel.ManageResearch();
                    app.SessionEnding+=(s,e)=>panel.EndDesktop();
                    app.Exit+=(s,e)=>panel.EndDesktop();
                    app.DispatcherUnhandledException+=(s,e)=>{
                        e.Handled=true;
                        panel.EndDesktop();clean.Restore();
                        MessageBox.Show("面板出现错误，将退出。\n"+e.Exception.Message,"桌面叠放",MessageBoxButton.OK,MessageBoxImage.Warning);
                        app.Shutdown(1);
                    };
                    try {app.Run();}finally{manage.Unregister(null);watcher.Unregister(null);stop.Unregister(null);}
                }catch(Exception ex){clean.Restore();MessageBox.Show("无法启动桌面叠放。\n"+ex.GetBaseException().Message,"桌面叠放",MessageBoxButton.OK,MessageBoxImage.Warning);}
            }
            single.ReleaseMutex();
        }
    }
 }
}
