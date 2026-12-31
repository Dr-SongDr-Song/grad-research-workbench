using System;
using System.Linq;
using System.IO;
using System.Text;
using System.Collections.Generic;
using System.Web.Script.Serialization;

namespace DeskStacks {
 public class Location {
    public double X {get;set;}
    public double Y {get;set;}
 }
 // Relative to the work area, always using the full, unfolded rectangle.
 public class TileState {
    public double X {get;set;}
    public double Y {get;set;}
    public double Width {get;set;}
    public double Height {get;set;}
    public bool Folded {get;set;}
    internal bool Valid(){
        return X>=0&&X<=1&&Y>=0&&Y<=1&&Width>0&&Width<=1&&Height>0&&Height<=1;
    }
 }
 public class Rule {
    public string Id {get;set;}
    public string Name {get;set;}
    public string Keywords {get;set;}
    public string[] Terms() {
        return (Keywords ?? "").Split(new[]{'，',',','、','；',';','\r','\n'},StringSplitOptions.RemoveEmptyEntries)
                              .Select(t=>t.Trim()).Where(t=>t.Length>0).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
    }
    public Rule(){}
    public Rule(string id,string name,string words) { Id=id; Name=name; Keywords=words; }
 }
 public class Options {
    public List<Rule> Groups {get;set;} = Defaults();
    public List<string> Stars {get;set;} = new List<string>();
    public Dictionary<string,string> Choices {get;set;} = new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
    public double? Left {get;set;}
    public double? Top {get;set;}
    public double? Width {get;set;}
    public double? Height {get;set;}
    public int Mode {get;set;}
    public bool Floating {get;set;}
    public Dictionary<string,Location> Positions {get;set;} = new Dictionary<string,Location>();
    public bool HalfScreen {get;set;} = true;
    public bool Curtains {get;set;} = true;
    public List<string> FoldedStrips {get;set;} = new List<string>();
    public bool Tiled {get;set;} = true;
    public bool TileLocked {get;set;}
    public Dictionary<string,TileState> Tiles {get;set;} = new Dictionary<string,TileState>();
    public Dictionary<string,Location> Loose {get;set;} = new Dictionary<string,Location>(StringComparer.OrdinalIgnoreCase);
    public bool AutoLoose {get;set;} = true;
    public int Glass {get;set;} = 58;
    // 0-100 transparency used by the sidebar controls (100 = fully transparent).
    // -1 means the option came from an older settings file and Glass is authoritative.
    public int GlassV2 {get;set;} = -1;
    public bool Liquid {get;set;} = true;
    public int GlassEdge {get;set;} = 1;
    public void SyncGlass() {
        if(GlassV2<0) GlassV2=100-Math.Max(0,Math.Min(100,Glass));
        GlassV2=Math.Max(0,Math.Min(100,GlassV2));
        Glass=100-GlassV2;
    }
    public bool ByType {get;set;}
    public bool DesktopOnly {get;set;} = true;
    public int CardPercent {get;set;} = 120;
    public bool CleanOnLogin {get;set;}
    public bool Locked {get;set;}
    public static List<Rule> Defaults() {
        return new List<Rule>{
            new Rule("bio","课题与项目","项目，课题，开题，结题，中期，进展，项目汇报，项目成果，数据汇交"),
            new Rule("paper","综述与论文","论文，综述，审稿，投稿，文献，manuscript，revision，reviewer，cover letter，review，_rev，写作，返修，rebuttal，supplementary"),
            new Rule("lab","实验与数据","实验，数据，计算，表征，测试，测量，Figures，光谱，谱图，代码，测定，模型，分析"),
            new Rule("talk","组会与汇报","组会，报告会，汇报，答辩，开题，讲座，学术会议，分享会，论坛"),
            new Rule("admin","报销与事务","报销，核销，发票，差旅，清单，合同，协议，奖学金，月报，基金，任务书，申请表，证明，通知，报名，考勤，采购，新闻稿，财务，出差，简历"),
            new Rule("tools","软件与工具","Portable，Installer，安装包，Setup，启动器"),
            new Rule("media","图片与视频","截图，录屏，屏幕快照")
        };
    }
    public bool IsStar(string key) { return Stars.Contains(key, StringComparer.OrdinalIgnoreCase); }
    public void SetStar(string key,bool on) {
        Stars.RemoveAll(t=>String.Equals(t,key,StringComparison.OrdinalIgnoreCase));
        if(on) Stars.Insert(0,key);
    }
    public void Rename(string a,string b) {
        if(IsStar(a)){SetStar(a,false);SetStar(b,true);}
        string g;
        if (Choices.TryGetValue(a,out g)){Choices.Remove(a); Choices[b]=g;}
    }
    public void RemoveRule(string id) {
        Groups.RemoveAll(r=>r.Id==id);
        Tiles?.Remove("group/p_"+id);
        foreach (var k in Choices.Where(kv=>kv.Value==id).Select(kv=>kv.Key).ToArray()) Choices.Remove(k);
    }
    public void Check() {
        if (Groups==null || Choices==null || Stars==null || Groups.Any(g=>g==null||String.IsNullOrWhiteSpace(g.Name)||String.IsNullOrWhiteSpace(g.Id)||g.Id=="inbox") ||
            Groups.Select(g=>g.Id).Distinct().Count()!=Groups.Count) throw new InvalidDataException("分组配置无效");
        var map=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
        foreach(var kv in Choices) if(kv.Value=="inbox" || Groups.Any(x=>x.Id==kv.Value)) map[kv.Key]=kv.Value;
        Choices=map;
        Stars=Stars.Where(x=>!String.IsNullOrWhiteSpace(x)).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        Mode=Math.Max(0,Math.Min(2, Mode));
        if(Positions==null) Positions=new Dictionary<string,Location>();
        if(Tiles==null)Tiles=new Dictionary<string,TileState>();
        var keys=new HashSet<string>{"group/star","type/star","group/bar","type/bar","group/p_inbox"};
        foreach(var g in Groups)keys.Add("group/p_"+g.Id);
        foreach(string k in Catalog.Types)keys.Add("type/t_"+k);
        foreach(string key in Tiles.Keys.ToArray()){
            var tile=Tiles[key];
            if(!keys.Contains(key)||tile==null||!tile.Valid()){Tiles.Remove(key);continue;}
            tile.X=Math.Min(tile.X,1-tile.Width);
              if(!tile.Folded)tile.Y=Math.Min(tile.Y,1-tile.Height);
            if(key.EndsWith("/bar",StringComparison.Ordinal))tile.Folded=false;
        }
        var loose=new Dictionary<string,Location>(StringComparer.OrdinalIgnoreCase);
        if(Loose!=null)foreach(var pair in Loose){
            var p=pair.Value;
            if(p!=null&&p.X>=0&&p.X<=1&&p.Y>=0&&p.Y<=1&&!String.IsNullOrWhiteSpace(pair.Key))
                loose[pair.Key]=p;
        }
        Loose=loose;
        if(GlassV2<0 && (Glass<0||Glass>100))Glass=58;
        if(CardPercent!=100&&CardPercent!=120&&CardPercent!=135)CardPercent=120;
        SyncGlass();
    }
 }
 public class Prefs {
    public readonly string FileName;
    public bool Writable=true;
    public string Warning="";
    public Prefs(string path){FileName=path;}
    JavaScriptSerializer Json(){return new JavaScriptSerializer{MaxJsonLength=8*1024*1024};}
    public Options Read() {
        if (!File.Exists(FileName)) { var fresh=new Options(); fresh.SyncGlass(); return fresh; }
        try {
            var result=Json().Deserialize<Options>(File.ReadAllText(FileName,Encoding.UTF8));
            result.Check(); return result;
        } catch {
            Writable=false;
            Warning="配置读取失败。本次使用默认分组，未覆盖原配置。";
            var fallback=new Options();fallback.SyncGlass();return fallback;
        }
    }
    public bool Write(Options p) {
        if(!Writable) return false;
        string tmp=FileName+"."+Guid.NewGuid().ToString("N")+".tmp";
        try {
            Directory.CreateDirectory(Path.GetDirectoryName(FileName));
            File.WriteAllText(tmp,Json().Serialize(p),new UTF8Encoding(false));
            if(File.Exists(FileName)) File.Replace(tmp,FileName,FileName+".bak",true);
            else File.Move(tmp,FileName);
            return true;
        } catch {
            Warning="未能保存设置，本次更改仅在当前窗口生效。";
            return false;
        } finally { try{ if(File.Exists(tmp))File.Delete(tmp); }catch{} }
    }
 }
 public class Item {
    public string PathName,Name,Ext,Kind,Group,Source;
    public DateTime Stamp;
    public bool Folder;
    public string Label {get {return Ext==".lnk" && !Folder?Path.GetFileNameWithoutExtension(Name):Name;}}
    public string Hint {get {return Name+"\n"+PathName+"\n修改时间  "+Stamp.ToString("yyyy-MM-dd HH:mm");}}
    public string Badge {get {
        if (Folder) return "";
        switch(Ext) {
        case ".doc": case ".docx": case ".docm": case ".wps": return "W";
        case ".xlsx":case ".xls":case ".xlsm":case ".csv":case ".et": return "X";
        case ".ppt":case ".pptx":case ".pptm":case ".dps": return "P";
        case ".pdf":return "PDF";
        case ".lnk":case ".url":return "↗";
        case ".exe":case ".bat":case ".cmd":case ".ps1":case ".py":return ">_";
        }
        if (Kind=="图片")return "IMG";
        if (Kind=="音频与视频")return "▶";
        if (Kind=="压缩包")return "ZIP";
        return Ext.Length>1 ? Ext.Substring(1,Math.Min(3,Ext.Length-1)).ToUpperInvariant():"…";
    }}
    public string FileColor {
        get {
            switch(Kind){
                case "文稿":return "#86B5FF"; case "演示文稿":return "#FFA482";case "数据与表格":return "#65D6AC";
                case "PDF":return "#FF8993"; case "图片":return "#65D4DC"; case "音频与视频":return "#CAACFF";
                case "压缩包":return "#E3BD82"; case "文件夹":return "#FBC471";
                default:return "#B0C7E5";
            }
        }
    }
 }
 public class Catalog {
    public static readonly string[] Types={"文件夹","文稿","PDF","演示文稿","数据与表格","图片","音频与视频","压缩包","软件与快捷方式","其他"};
    static readonly string[] Formats={"","doc docx wps docm rtfd rtf txt md odt tex pages caj","pdf","ppt pptx pptm pps ppsx dps key odp","xls xlsx xlsm csv et ods tsv dat opj opju oggdata sav spc","jpg jpeg gif heif heic png avif ico svg bmp tif tiff webp psd raw ai eps","mp4 m4v mp3 wav aac ogg flac mkv mov avi wmv webm mpeg mpg wma","7z zip rar gz tgz tar xz bz2 iso","lnk appref-ms url cmd bat vbs ps1 js py msi msix appx exe jar reg ahk"};
    public static string KindOf(bool folder,string ext) {
        if (folder) return Types[0];
        if (ext!=null && ext.Length>1)
            for(int i=1;i<Formats.Length;i++)
                if((" "+Formats[i]+" ").IndexOf(" "+ext.Substring(1)+" ",StringComparison.OrdinalIgnoreCase)>=0) return Types[i];
        return Types.Last();
    }
    public static string Classify(Item x,Options p) {
        string id;
        if(p.Choices.TryGetValue(x.PathName,out id) && (id=="inbox" || p.Groups.Any(r=>r.Id==id)))return id;
        string bare=x.Folder?x.Name:Path.GetFileNameWithoutExtension(x.Name);
        foreach (var r in p.Groups)
            if(r.Terms().Any(s=>bare.IndexOf(s,StringComparison.OrdinalIgnoreCase)>=0))return r.Id;
        if(x.Kind==Types[8]) id="tools";
        else if(x.Kind==Types[5] || x.Kind==Types[6]) id="media";
        else if(x.Kind==Types[4]) id="lab";
        else if(x.Kind==Types[3]) id="talk";
        else return "inbox";
        return p.Groups.Any(r=>r.Id==id)?id:"inbox";
    }
    public static string[] Roots() {
        return new[]{ Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),Environment.GetFolderPath(Environment.SpecialFolder.CommonDesktopDirectory) }
          .Where(x=>!String.IsNullOrWhiteSpace(x)).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
    }
    public readonly List<string> Issues = new List<string>();
    public List<Item> Items=new List<Item>();
    public static Catalog Scan(string[] roots) {
        var data=new Catalog();
        var seen=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        for(int i=0;i<roots.Length;i++) {
            try {
                foreach(var file in new DirectoryInfo(roots[i]).EnumerateFileSystemInfos()) {
                    try {
                        if ((file.Attributes & (FileAttributes.Hidden|FileAttributes.System))!=0 || file.Name.StartsWith("~$") || file.Name.Equals("desktop.ini",StringComparison.OrdinalIgnoreCase) || !seen.Add(file.FullName))continue;
                        var ext=file.Extension.ToLowerInvariant();
                        if(ext==".rartemp" || ext==".crdownload" || ext==".tmp" || ext==".part") continue;
                        bool folder=(file.Attributes&FileAttributes.Directory)!=0;
                        data.Items.Add(new Item{ Name=file.Name,PathName=file.FullName,Ext=folder?"":ext,Folder=folder,
                          Kind=KindOf(folder,ext),Stamp=file.LastWriteTime, Source=(i==0?"桌面":"公共桌面") });
                    } catch {data.Issues.Add("个别项目暂时无法读取");}
                }
            } catch {data.Issues.Add((i==0?"个人":"公共")+"桌面暂时无法读取");}
        }
        data.Items=data.Items.OrderByDescending(x=>x.Stamp).ThenBy(x=>x.Name,StringComparer.CurrentCultureIgnoreCase).ToList();
        return data;
    }
    public void Apply(Options p) {foreach(var x in Items)x.Group=Classify(x,p);}
    public IEnumerable<Item> Search(string title) {
        var terms=title.Trim().Split(new char[]{' ','　','\t'},StringSplitOptions.RemoveEmptyEntries);
        return Items.Where(x=>terms.All(t=>x.Name.IndexOf(t,StringComparison.OrdinalIgnoreCase)>=0));
    }
 }
}
