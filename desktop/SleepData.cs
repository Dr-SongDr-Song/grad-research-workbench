using System;
using System.Collections;
using System.Globalization;
using System.IO;
using System.Text;
using System.Web.Script.Serialization;
using Row = System.Collections.Generic.Dictionary<string, object>;

namespace DeskStacks {
internal sealed class SleepDay {
 internal DateTime date;
 internal int? sleep, nap, steps, avg, rest, spo2, stress;
}

internal sealed class SleepData {
 internal SleepDay[] days;
 internal bool partial;
 internal string synced;

 const int MaxBytes = 64 * 1024;
 static object Get(Row row, string key) => row.TryGetValue(key, out var value) ? value : null;
 static int? Number(Row row, string key, int min, int max) {
  var value = Get(row,key);
  if (!(value is int || value is long || value is decimal || value is double)) return null;
  double n = Convert.ToDouble(value,CultureInfo.InvariantCulture);
  if (double.IsNaN(n) || n < min || n > max) return null;
  return (int)Math.Round(n,MidpointRounding.AwayFromZero);
 }

 // The caller supplies the Beijing calendar date. Never open the raw database or use a fallback account.
 internal static SleepData Read(string directory, DateTime today) {
  if (string.IsNullOrWhiteSpace(directory)) return null;
  try {
   var stop = Path.Combine(directory,"no-evening");
   if (File.Exists(stop) || Directory.Exists(stop)) return null;
   byte[] bytes;
   using (var file = new FileStream(Path.Combine(directory,"evening.json"),FileMode.Open,
      FileAccess.Read,FileShare.ReadWrite | FileShare.Delete)) {
    long length = file.Length;
    if (length <= 0 || length > MaxBytes) return null;
    using (var reader = new BinaryReader(file)) {
     bytes = reader.ReadBytes((int)length);
     if (bytes.Length != length || file.Length != length) return null;
    }
   }
   string json = new UTF8Encoding(false,true).GetString(bytes).TrimStart('\uFEFF');
   var parser = new JavaScriptSerializer { MaxJsonLength = MaxBytes, RecursionLimit = 12 };
   var root = parser.DeserializeObject(json) as Row;
   if (root == null || !(Get(root,"daily") is IList rows) || rows.Count == 0) return null;
   var partial = Get(root,"partial");
   if (partial != null && !(partial is bool)) return null;
   string synced = Get(root,"lastComplete") as string;
   if (!DateTime.TryParseExact(synced,"yyyy-MM-dd HH:mm",CultureInfo.InvariantCulture,
      DateTimeStyles.None,out _)) synced = "";

   var days = new SleepDay[15];
   var first = today.Date.AddDays(1-days.Length);
   for (int i=0; i<days.Length; i++) days[i] = new SleepDay { date = first.AddDays(i) };
   bool hasDate = false;
   foreach (var item in rows) {
    if (!(item is Row row) || !DateTime.TryParseExact(Get(row,"date") as string,
        "yyyy-MM-dd",CultureInfo.InvariantCulture,DateTimeStyles.None,out var date)) continue;
    int index = (date-first).Days;
    if (index < 0 || index >= days.Length) continue;
    hasDate = true;
    var day = days[index];
    day.sleep = Number(row,"sleep",1,1440);
    day.nap = day.sleep.HasValue ? Number(row,"nap",0,day.sleep.Value) : null;
    day.steps = Number(row,"steps",0,1000000);
    day.avg = Number(row,"avg",1,300);
    day.rest = Number(row,"rest",1,300);
    day.spo2 = Number(row,"spo2",1,100);
    day.stress = Number(row,"stress",0,100);
   }
   if (!hasDate || File.Exists(stop) || Directory.Exists(stop)) return null;
   return new SleepData { days = days, partial = partial is bool flag && flag, synced = synced };
  } catch (Exception ex) when (ex is IOException || ex is UnauthorizedAccessException ||
      ex is ArgumentException || ex is InvalidOperationException || ex is FormatException ||
      ex is OverflowException || ex is NotSupportedException || ex is System.Security.SecurityException) {
   return null;
  }
 }
}
}
