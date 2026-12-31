using System;
using System.Collections;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Web.Script.Serialization;
using Row = System.Collections.Generic.Dictionary<string, object>;

namespace DeskStacks {
internal sealed class ResearchData {
 internal int? papers, writing, ready, inReview, external, revising, accepted, oldestDays, revisionDueDays;
 internal int? comments, resolved, projects, notes, achievements, journals, awards, projectAwards;
 internal int? pending, overdue, due30, nextDays, inspirations, treasures, figureLayouts;

 internal int[] focusWeek;
 internal int focusSessions,recorded;
 internal string topCategory;
 internal int topMinutes;
 static int Minutes(Row r){
  int value;
  return int.TryParse(Convert.ToString(Value(r,"minutes"),CultureInfo.InvariantCulture),NumberStyles.Integer,CultureInfo.InvariantCulture,out value)
   &&value>=1&&value<=1440?value:0;
 }
 const int MaxBytes = 8 * 1024 * 1024;
 static object Value(Row r, string key) => r.TryGetValue(key, out var v) ? v : null;
 static string Text(Row r, string key) => (Value(r,key) as string ?? "").Trim();
 static Row[] Rows(object value) {
  if (!(value is IList list)) throw new InvalidDataException();
  return list.Cast<object>().Select(x => x as Row ?? throw new InvalidDataException()).ToArray();
 }
 static Row[] Children(Row r, string key) => Rows(Value(r,key) ?? Array.Empty<object>());

 // Workbench date inputs store local calendar dates, not UTC instants.
 static int? Days(Row r, string key, DateTime today) {
  if (DateTime.TryParseExact(Text(r,key), "yyyy-MM-dd", CultureInfo.InvariantCulture,
      DateTimeStyles.None, out var date)) return (date - today.Date).Days;
  return null;
 }
 static bool Resolved(Row e) {
  return Equals(Value(e,"done"),true) && Text(e,"reviewer") != "" && Text(e,"comment") != ""
   && Text(e,"response") != "" && (Text(e,"mode") == "explained" ||
      (Text(e,"location") != "" && Text(e,"change") != ""));
 }
 static int Round(Row r) => int.TryParse(Convert.ToString(Value(r,"round"),CultureInfo.InvariantCulture),
  out var number) ? number : 0;

 // Missing collections are empty only when another collection identifies a readable library.
 // A failed read leaves that collection unknown. Retain counts only, never the source rows.
 static bool Load(string dir, string name, Action<Row[]> summarize) {
  try {
   byte[] bytes;
   using (var stream = new FileStream(Path.Combine(dir, name + ".json"), FileMode.Open,
     FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)) {
    long length = stream.Length;
    if (length <= 0 || length > MaxBytes) return false;
    using (var reader = new BinaryReader(stream)) {
     bytes = reader.ReadBytes((int)length);
     if (bytes.Length != length || stream.Length != length) return false;
    }
   }
   var json = new UTF8Encoding(false,true).GetString(bytes).TrimStart('\uFEFF').Trim();
   if (!json.StartsWith("[",StringComparison.Ordinal) || !json.EndsWith("]",StringComparison.Ordinal))
    return false;
   var parser = new JavaScriptSerializer { MaxJsonLength = MaxBytes, RecursionLimit = 64 };
   summarize(Rows(parser.DeserializeObject(json)));
   return true;
  } catch (FileNotFoundException) {
   summarize(Array.Empty<Row>());
  } catch (Exception ex) when (ex is IOException || ex is UnauthorizedAccessException ||
   ex is InvalidDataException || ex is ArgumentException || ex is InvalidOperationException ||
   ex is FormatException || ex is OverflowException || ex is System.Security.SecurityException) {
   // Do not expose personal data or report an unreadable module as zero.
  }
  return false;
 }

 internal static ResearchData Read(string dataDir, DateTime today, System.Collections.Generic.ISet<string> groups=null) {
  var d = new ResearchData();
  if (string.IsNullOrWhiteSpace(dataDir) || !Directory.Exists(dataDir)) return d;
  bool Include(string key)=>groups==null||groups.Contains(key);
  bool valid = Include("papers") && Load(dataDir,"submissions",rows => {
   var stages = rows.ToLookup(r => Text(r,"stage"));
   var active = stages["submitted"].Concat(stages["under_review"]).ToArray();
   var revisions = stages["major_revision"].Concat(stages["minor_revision"]).ToArray();
   d.papers = rows.Length;
   d.writing = stages["drafting"].Count();
   d.ready = stages["ready"].Count();
   d.inReview = active.Length;
   d.external = stages["under_review"].Count();
   d.revising = revisions.Length;
   d.accepted = stages["accepted"].Count();
   d.oldestDays = -active.Select(r => Days(r,"submittedAt",today)).Where(n => n <= 0).Min();
   d.revisionDueDays = revisions.Select(r => Days(r,"deadline",today)).Min();
  });
  if(Include("week")||Include("time")){
   bool logs=Load(dataDir,"timeLogs",rows=>{
    var week=new int[7];
    int sessions=0;
    var categories=new System.Collections.Generic.Dictionary<string,int>();
    foreach(var row in rows){
     var day=Days(row,"date",today);if(!day.HasValue||day< -6||day>0)continue;
     int minutes=Minutes(row);if(minutes==0)continue;
     if(Text(row,"source")=="pomodoro"){week[6+day.Value]+=minutes;sessions++;}
     if(Include("time")&&day==0){
      string name=Text(row,"category");
      if(string.IsNullOrWhiteSpace(name))name="未分类";
      categories[name]=(categories.TryGetValue(name,out var n)?n:0)+minutes;
     }
    }
    d.focusWeek=week;d.focusSessions=sessions;
    d.recorded=categories.Values.Sum();
    if(categories.Count!=0){
     var most=categories.OrderByDescending(pair=>pair.Value).ThenBy(pair=>pair.Key).First();
     d.topCategory=most.Key;d.topMinutes=most.Value;
    }
   });
   valid|=logs;
  }
  valid |= Include("reviews") && Load(dataDir,"revisions",rows => {
   var latest = rows.GroupBy(r => Text(r,"paperId") != "" ? Text(r,"paperId") :
      Text(r,"submissionId") != "" ? Text(r,"submissionId") : Text(r,"id"))
    .Select(g => g.OrderByDescending(Round).ThenByDescending(r => Text(r,"updatedAt"),StringComparer.Ordinal).First());
   var entries = latest.SelectMany(r => Children(r,"entries")).ToArray();
   d.comments = entries.Length;
   d.resolved = entries.Count(Resolved);
  });
  valid |= Include("results") && Load(dataDir,"pmProjects",rows => {
   d.notes = rows.Sum(r => Children(r,"notes").Length);
   d.projects = rows.Length;
  });
  valid |= Include("results") && Load(dataDir,"achievements",rows => {
   d.achievements = rows.Length;
   d.journals = rows.Count(r => Text(r,"type") == "journal");
   d.awards = rows.Count(r => Text(r,"type") == "award");
   d.projectAwards = rows.Count(r => Text(r,"type") == "project");
  });
  valid |= Include("dates") && Load(dataDir,"tasks",rows => {
   var due = rows.Where(r => Text(r,"status") != "done").Select(r => Days(r,"dueDate",today)).ToArray();
   d.pending = due.Length;
   d.overdue = due.Count(n => n < 0);
   d.due30 = due.Count(n => n >= 0 && n <= 30);
   d.nextDays = due.Where(n => n >= 0).Min();
  });
  valid |= Include("library") && Load(dataDir,"inspirations",rows => d.inspirations = rows.Length);
  valid |= Include("library") && Load(dataDir,"treasures",rows => d.treasures = rows.Length);
  valid |= Include("library") && Load(dataDir,"figureLayouts",rows => d.figureLayouts = rows.Length);
  return valid ? d : new ResearchData();
 }
}
}
