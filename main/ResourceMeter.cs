// Windows x64 · .NET Framework 4.7+. One local JSON sample per request.
// No command lines, network peers, file names, window titles or input events.
using System;
using System.IO;
using System.Text;
using System.Diagnostics;
using System.Linq;
using System.Collections.Generic;
using System.Threading;
using System.Runtime.InteropServices;
using System.Net.NetworkInformation;
using System.Web.Script.Serialization;
using Windows.Networking.Connectivity;

sealed class ResourceMeter : IDisposable {
    [StructLayout(LayoutKind.Sequential)]
    struct Raw {
        internal uint status,lo,hi;
        internal long first, second;
        internal uint count;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct Entry { internal IntPtr name; internal Raw raw; }
    [StructLayout(LayoutKind.Sequential)]
    struct Memory {
        internal uint size,load;
        internal ulong total,free,swap,avail,virt,availVirt,extra;
    }

    [DllImport("pdh.dll",CharSet=CharSet.Unicode)] static extern uint PdhOpenQuery(string source, IntPtr user, out IntPtr query);
    [DllImport("pdh.dll",CharSet=CharSet.Unicode)] static extern uint PdhAddEnglishCounter(IntPtr query,string path,IntPtr user,out IntPtr h);
    [DllImport("pdh.dll",CharSet=CharSet.Unicode)] static extern uint PdhGetRawCounterArray(IntPtr h,ref int size,out int count,IntPtr data);
    [DllImport("pdh.dll")] static extern uint PdhGetRawCounterValue(IntPtr h, IntPtr type, out Raw value);
    [DllImport("pdh.dll")] static extern uint PdhCollectQueryData(IntPtr query);
    [DllImport("pdh.dll")] static extern uint PdhCloseQuery(IntPtr query);
    [DllImport("kernel32.dll")] static extern bool GlobalMemoryStatusEx(ref Memory memory);
    [DllImport("kernel32.dll")] static extern bool GetSystemTimes(out long idle,out long kernel,out long user);
    static readonly int stride=Marshal.SizeOf(typeof(Entry));
    static readonly JavaScriptSerializer json=new JavaScriptSerializer();
    static readonly Stopwatch clock=Stopwatch.StartNew();
    static readonly DateTime epoch=new DateTime(1970,1,1,0,0,0,DateTimeKind.Utc);
    static long Stamp(DateTimeOffset t) {return (long)(t.UtcDateTime-epoch).TotalMilliseconds;}
    static double R(double value){return Math.Round(value,3);}
    static void Check(uint rc){ if(rc!=0)throw new InvalidOperationException("PDH-"+rc.ToString("X")); }
    IntPtr query;
    IntPtr pid,elapsed,working,cpuTime,reads,writes,physicalRead,physicalWrite;
    long minute=-1;
    object[][] cachedNetwork;
    string lastAdapter;
    Snap prev;
    IntPtr Add(string key){
        IntPtr h;
        Check(PdhAddEnglishCounter(query,key,IntPtr.Zero,out h));
        return h;
    }
    public ResourceMeter(){
        Check(PdhOpenQuery(null,IntPtr.Zero,out query));
        const string proc=@"\Process(*)\";
        pid=Add(proc+"ID Process"); elapsed=Add(proc+"Elapsed Time");
        working=Add(proc+"Working Set - Private"); cpuTime=Add(proc+"% Processor Time");
        reads=Add(proc+"IO Read Bytes/sec"); writes=Add(proc+"IO Write Bytes/sec");
        physicalRead=Add(@"\PhysicalDisk(_Total)\Disk Read Bytes/sec");
        physicalWrite=Add(@"\PhysicalDisk(_Total)\Disk Write Bytes/sec");
    }
    public void Dispose(){if(query!=IntPtr.Zero){PdhCloseQuery(query);query=IntPtr.Zero;}}
    static long Scalar(IntPtr handle){
        Raw r;
        return PdhGetRawCounterValue(handle,IntPtr.Zero,out r)==0 && r.status<=1 ? r.first : -1;
    }
    static Dictionary<string,long> Values(IntPtr handle) {
        int bytes=0,count=0;
        var arr=new Dictionary<string,long>(768,StringComparer.OrdinalIgnoreCase);
        uint rc=PdhGetRawCounterArray(handle,ref bytes,out count,IntPtr.Zero);
        if(rc!=0x800007d2u && rc!=0)Check(rc);
        if(bytes<stride || bytes>64*1024*1024)return arr;
        IntPtr buf=Marshal.AllocHGlobal(bytes);
        try{
            Check(PdhGetRawCounterArray(handle,ref bytes,out count,buf));
            if(count<0 || count>bytes/stride)throw new InvalidOperationException();
            // PDH returns repeated names for sibling processes in the same snapshot.
            // Index occurrences within this query, then use PID + start time across queries.
            var seen=new Dictionary<string,int>(StringComparer.OrdinalIgnoreCase);
            for(int i=0;i<count;i++){
                Entry e=(Entry)Marshal.PtrToStructure(IntPtr.Add(buf,stride*i),typeof(Entry));
                if(e.name==IntPtr.Zero)continue;
                string name=Marshal.PtrToStringUni(e.name);
                int ordinal;
                seen.TryGetValue(name,out ordinal);
                seen[name]=ordinal+1;
                if(e.raw.status<=1)arr[name+'\u0001'+ordinal]=e.raw.first;
            }
        } finally {Marshal.FreeHGlobal(buf);}
        return arr;
    }
    sealed class Counters {internal string name; internal long created,mem,cpu,read,write;}
    sealed class Snap {
        internal long stamp,idle,total,diskIn,diskOut;
        internal double seconds;
        internal Memory memory;
        internal Dictionary<long,Counters> procs=new Dictionary<long,Counters>(768);
        internal Dictionary<string,long[]> cards=new Dictionary<string,long[]>();
        internal ConnectionProfile profile;
    }
    static string AppName(string value){
        if(String.IsNullOrWhiteSpace(value))return "其他应用";
        int sep=Math.Max(value.LastIndexOf('/'),value.LastIndexOf('\\'));
        value=value.Substring(sep+1);
        int bang=value.IndexOf('!');
        if (bang>0)value=value.Substring(0,bang);
        if(value.EndsWith(".exe",StringComparison.OrdinalIgnoreCase))value=value.Substring(0,value.Length-4);
        if(value.Length>72)value=value.Substring(0,72);
        return new string(value.Where(ch=>!Char.IsControl(ch)).ToArray()).Trim();
    }
    Snap Take(){
        Check(PdhCollectQueryData(query));
        var s=new Snap();
        s.stamp=Stamp(DateTimeOffset.Now);s.seconds=clock.Elapsed.TotalSeconds;
        long kernel,user;
        if(!GetSystemTimes(out s.idle,out kernel,out user))throw new InvalidOperationException();
        s.total=kernel+user;
        s.memory.size=(uint)Marshal.SizeOf(typeof(Memory));
        if(!GlobalMemoryStatusEx(ref s.memory))throw new InvalidOperationException();
        s.diskIn=Scalar(physicalRead);s.diskOut=Scalar(physicalWrite);
        try{s.profile=NetworkInformation.GetInternetConnectionProfile();}catch{}
        try{
            string active=s.profile==null||s.profile.NetworkAdapter==null?"":s.profile.NetworkAdapter.NetworkAdapterId.ToString("N");
            foreach(var n in NetworkInterface.GetAllNetworkInterfaces()){
                Guid id;
                if(n.OperationalStatus!=OperationalStatus.Up || n.NetworkInterfaceType==NetworkInterfaceType.Loopback || !Guid.TryParse(n.Id,out id))continue;
                string key=id.ToString("N");
                if(active!="" && key!=active)continue;
                try{var stat=n.GetIPStatistics(); s.cards[key]=new long[]{stat.BytesSent,stat.BytesReceived};}catch{}
            }
        }catch{}
        var ids=Values(pid);var starts=Values(elapsed);var mem=Values(working);
        var times=Values(cpuTime);var input=Values(reads);var output=Values(writes);
        foreach(var pair in ids){
            var key=pair.Key;
            if(pair.Value<=0 || key=="_Total" || !starts.ContainsKey(key)||!mem.ContainsKey(key)||!times.ContainsKey(key)||!input.ContainsKey(key)||!output.ContainsKey(key))continue;
            var name=key.Substring(0,key.LastIndexOf('\u0001'));
            s.procs[pair.Value]=new Counters{name=AppName(name),created=starts[key],mem=mem[key],cpu=times[key],read=input[key],write=output[key]};
        }
        if(s.procs.Count==0)throw new InvalidOperationException("empty");
        return s;
    }
    sealed class Row {
        internal string name; internal int count;
        internal double cpu,mem,read,write,up,down;
    }
    static Row Get(Dictionary<string,Row> rows,string name){
        Row row;
        if(!rows.TryGetValue(name,out row))rows[name]=row=new Row{name=name};
        return row;
    }
    static IEnumerable<Row> Best(IEnumerable<Row> items,params Func<Row,double>[] fields){
        return fields.SelectMany(metric=>items.Where(v=>metric(v)>0).OrderByDescending(metric).ThenBy(v=>v.name).Take(10)).Distinct();
    }
    void Network(Snap s){
        try{
            if(s.profile==null || s.profile.NetworkAdapter==null){minute=-1;cachedNetwork=null;return;}
            var id=s.profile.NetworkAdapter.NetworkAdapterId.ToString();
            var end=DateTimeOffset.Now.AddSeconds(-2);
            end=end.AddTicks(-end.Ticks%TimeSpan.TicksPerMinute);
            var start=end.AddMinutes(-1);long ts=Stamp(start);
            if(id==lastAdapter && minute==ts && cachedNetwork!=null)return;
            cachedNetwork=null;minute=-1;
            var op=s.profile.GetAttributedNetworkUsageAsync(start,end,new NetworkUsageStates{Roaming=TriStates.DoNotCare,Shared=TriStates.DoNotCare});
            var timer=Stopwatch.StartNew();
            while(op.Status==Windows.Foundation.AsyncStatus.Started){
                if(timer.ElapsedMilliseconds>3500){op.Cancel();return;}
                Thread.Sleep(10);
            }
            if(op.Status!=Windows.Foundation.AsyncStatus.Completed)return;
            var rows=new Dictionary<string,Row>(StringComparer.OrdinalIgnoreCase);
            foreach(var a in op.GetResults()){
                string label=AppName(a.AttributionId);
                var r=Get(rows,label);
                r.up+=(double)a.BytesSent/7500000.0;r.down+=(double)a.BytesReceived/7500000.0;
            }
            if(rows.Count==0)return;
            cachedNetwork=Best(rows.Values,r=>r.up,r=>r.down,r=>r.up+r.down)
                .Select(r=>new object[]{r.name,Math.Round(r.up,6),Math.Round(r.down,6)}).ToArray();
            minute=ts;lastAdapter=id;
        }catch{cachedNetwork=null;minute=-1;}
    }
    static double? Disk(long value,long prior,double dt){
        if(value<0 || prior<0 || value<prior)return null;
        return R((value-prior)/dt/1000000);
    }
    object Sample(){
        var s=Take();var old=prev;prev=s;
        if(old==null)return new {baseline=true,at=s.stamp};
        double dt=s.seconds-old.seconds;long ticks=s.total-old.total;
        if(dt<0.2 || dt>75 || ticks<=0 || s.stamp<old.stamp || Math.Abs(s.stamp-old.stamp-dt*1000)>5000)
            return new {baseline=true,at=s.stamp};
        double cpu=100.0*(ticks-(s.idle-old.idle))/ticks;
        var apps=new Dictionary<string,Row>(StringComparer.OrdinalIgnoreCase);
        foreach(var pair in s.procs){
            var current=pair.Value;
            var row=Get(apps,current.name);row.count++;row.mem+=current.mem/1048576.0;
            Counters before;
            if(!old.procs.TryGetValue(pair.Key,out before)||before.created!=current.created || !String.Equals(before.name,current.name,StringComparison.OrdinalIgnoreCase)){
                long born=(current.created-116444736000000000L)/10000;
                if(born<old.stamp || born>s.stamp+1000)continue;
                before=new Counters();
            }
            row.cpu+=100.0*Math.Max(0,current.cpu-before.cpu)/ticks;
            row.read+=Math.Max(0,current.read-before.read)/dt/1000000;
            row.write+=Math.Max(0,current.write-before.write)/dt/1000000;
        }
        var chosen=Best(apps.Values,r=>r.cpu,r=>r.mem,r=>r.read,r=>r.write)
            .Select(r=>new object[]{r.name,Math.Round(r.cpu,5),Math.Round(r.mem,1),Math.Round(r.read,6),Math.Round(r.write,6),r.count}).ToArray();
        double? up=null,down=null;
        foreach(var pair in s.cards){
            long[] prior;
            if(!old.cards.TryGetValue(pair.Key,out prior)||prior[0]>pair.Value[0]||prior[1]>pair.Value[1])continue;
            up=(up??0)+(pair.Value[0]-prior[0])/dt/125000.0;
            down=(down??0)+(pair.Value[1]-prior[1])/dt/125000.0;
        }
        Network(s);
        using(var self=Process.GetCurrentProcess()){
            return new {at=s.stamp,seconds=R(dt),cpu=R(Math.Max(0,Math.Min(cpu,100))),mem=R((s.memory.total-s.memory.free)/1048576.0),
                total=R(s.memory.total/1048576.0),up=up.HasValue?(double?)R(up.Value):null,down=down.HasValue?(double?)R(down.Value):null,
                read=Disk(s.diskIn,old.diskIn,dt),write=Disk(s.diskOut,old.diskOut,dt),apps=chosen,netAt=minute,net=cachedNetwork,
                procs=s.procs.Count,runMs=R(self.TotalProcessorTime.TotalMilliseconds),ws=R(self.WorkingSet64/1048576.0),cores=Environment.ProcessorCount};
        }
    }
    static void Main(){
        Console.OutputEncoding=new UTF8Encoding(false);
        try{
            using(var meter=new ResourceMeter()){
                while(Console.ReadLine()!=null){
                    try{Console.WriteLine(json.Serialize(meter.Sample()));}
                    catch(Exception ex){Console.WriteLine(json.Serialize(new{failure=ex.GetType().Name}));}
                }
            }
        }catch(Exception ex){Console.WriteLine(json.Serialize(new{failure=ex.GetType().Name}));}
    }
}
