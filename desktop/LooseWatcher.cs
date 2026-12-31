using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Windows;

namespace DeskStacks {
 public partial class Panel {
    // Only explicit creation events can introduce a new desktop icon. A rescan
    // after startup or a watcher overflow must never unpack all existing files.
    readonly Dictionary<string,Point> looseArrivals=new Dictionary<string,Point>(StringComparer.OrdinalIgnoreCase);
    readonly Dictionary<string,string> looseRenames=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);

    bool KnownDesktopPath(string path){
        return P.Loose.ContainsKey(path)||Data.Items.Any(x=>String.Equals(x.PathName,path,StringComparison.OrdinalIgnoreCase));
    }

    internal void ObserveDesktopChange(WatcherChangeTypes kind,string oldPath,string path,Point cursor){
        if(!ready||ending||closed||String.IsNullOrEmpty(path)||kind==WatcherChangeTypes.Changed)return;
        if(kind==WatcherChangeTypes.Deleted){
            looseArrivals.Remove(path);
            looseRenames.Remove(path);
            return;
        }
        if(kind==WatcherChangeTypes.Renamed&&!String.IsNullOrEmpty(oldPath)){
            // Carry an existing icon through a chain of renames. A normal
            // rename of a grouped item must not make it a desktop item.
            string source;
            if(!looseRenames.TryGetValue(oldPath,out source))source=oldPath;
            looseRenames.Remove(oldPath);
            if(P.Loose.ContainsKey(source))looseRenames[path]=source;
            Point original;
            if(looseArrivals.TryGetValue(oldPath,out original)){
                looseArrivals.Remove(oldPath);
                if(!KnownDesktopPath(path))looseArrivals[path]=original;
            }
            return;
        }
        if(kind!=WatcherChangeTypes.Created||!ShowLoose||!P.AutoLoose||roots.Length==0)return;
        if(!String.Equals(Path.GetDirectoryName(path),roots[0],StringComparison.OrdinalIgnoreCase))return;
        // Check membership now, as a scan already in flight might include this
        // file before the delayed watcher refresh picks up the event.
        if(!looseArrivals.ContainsKey(path)&&!KnownDesktopPath(path))looseArrivals[path]=ArrivalPoint(cursor);
    }

    static bool IsDesktopScratch(string path){
        string name=Path.GetFileName(path);
        if(name.StartsWith("~",StringComparison.Ordinal)||name.StartsWith(".~",StringComparison.Ordinal))return true;
        switch(Path.GetExtension(name).ToLowerInvariant()){
            case ".tmp":case ".temp":case ".part":case ".crdownload":case ".rartemp":
            case ".partial":case ".download":case ".asd":case ".wbk":case ".swp":return true;
            default:return false;
        }
    }

    internal void ReconcileLoose(Catalog next){
        // Another event during an asynchronous scan has already queued a more
        // recent scan. Do not discard positions based on the older snapshot.
        if(ending||closed||watchTimer.IsEnabled||again||roots.Length==0||next.Issues.Count!=0)return;
        if(P.Loose.Count==0&&looseArrivals.Count==0&&looseRenames.Count==0)return;
        var paths=new HashSet<string>(next.Items.Select(x=>x.PathName),StringComparer.OrdinalIgnoreCase);
        bool changed=false;
        foreach(var move in looseRenames){
            Location position;
            // If both names still exist this may be an Office safe-save.
            // Keep the original path and don't surface a backup copy.
            if(paths.Contains(move.Value)||!paths.Contains(move.Key)||IsDesktopScratch(move.Key))continue;
            if(P.Loose.TryGetValue(move.Value,out position)&&!P.Loose.ContainsKey(move.Key)){
                P.Loose[move.Key]=position;
                changed=true;
            }
        }
        looseRenames.Clear();
        foreach(var path in P.Loose.Keys.ToArray()){
            if(!paths.Contains(path)&&roots.Contains(Path.GetDirectoryName(path),StringComparer.OrdinalIgnoreCase)){
                P.Loose.Remove(path);
                changed=true;
            }
        }
        if(ready&&ShowLoose&&P.AutoLoose&&looseArrivals.Count!=0){
            foreach(var entry in looseArrivals){
                string path=entry.Key;
                if(!paths.Contains(path)||P.Loose.ContainsKey(path)||IsDesktopScratch(path))continue;
                if(!String.Equals(Path.GetDirectoryName(path),roots[0],StringComparison.OrdinalIgnoreCase))continue;
                P.Loose[path]=LoosePosition(work.Contains(entry.Value)?entry.Value:new Point(double.NaN,double.NaN));
                changed=true;
            }
        }
        looseArrivals.Clear();
        if(changed&&!prefs.Write(P))Note(prefs.Warning);
    }
 }
}
