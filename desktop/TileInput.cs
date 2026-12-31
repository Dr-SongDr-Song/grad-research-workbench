using System;
using System.Linq;
using System.Collections.Generic;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using Forms=System.Windows.Forms;

namespace DeskStacks {
 public partial class Panel {
    // Floating mode retains the compact controls, never a desktop-sized overlay.
    internal bool TileMode=>P.DesktopOnly&&(P.Tiled||P.Curtains);
    bool AllFolded=>groups.Where(g=>!g.Tools).All(g=>TileFolded(P,g.Key));
    readonly Dictionary<string,int> tilePages=new Dictionary<string,int>();
    readonly List<string> tileOrder=new List<string>();
    IEnumerable<SectionData> TileOrder(){
        return groups.Where(g=>surfaces.ContainsKey(g.Key))
            .OrderBy(g=>g.Tools?int.MaxValue:tileOrder.IndexOf(g.Key));
    }
    void RaiseBoard(){
        if(TileMode){foreach(var g in TileOrder())surfaces[g.Key].Front();}
        else foreach(var s in surfaces.Values)s.Front();
    }
    void BringTileForward(string key){
        tileOrder.Remove(key);tileOrder.Add(key);
        surfaces[key].Front();
        if(key!="bar"&&surfaces.ContainsKey("bar"))surfaces["bar"].Front();
    }
    internal void SwitchTiles(){
        if(!P.DesktopOnly||dragging||ending)return;
        Collapse();P.Tiled=!TileMode;P.Curtains=false;Commit();
    }
    // Keep one reversible layout per grouping in this session. File choices,
    // stars and the independent stack positions never participate in a reset.
    sealed class TileSnapshot {
        internal bool Tiled,Curtains;
        internal string Opened;
        internal int Page;
        internal Dictionary<string,TileState> Tiles;
        internal TilePlan Plan;
        internal Dictionary<string,int> Pages;
        internal string[] Order;
        internal readonly Dictionary<string,Tuple<Location,Location>> Relocated=
            new Dictionary<string,Tuple<Location,Location>>(StringComparer.OrdinalIgnoreCase);
    }
    readonly Dictionary<bool,TileSnapshot> undoLayouts=new Dictionary<bool,TileSnapshot>();
    TileSnapshot arranging;
    internal bool CanUndoTile=>TileMode&&undoLayouts.ContainsKey(P.ByType);
    IEnumerable<string> CurrentTileKeys(){
        string prefix=P.ByType?"type/":"group/";
        return P.Tiles.Keys.Where(k=>k.StartsWith(prefix,StringComparison.Ordinal));
    }
    internal void AutoTile(){
        if(!P.DesktopOnly||dragging||ending||!ready)return;
        var keys=CurrentTileKeys().ToArray();
        var next=NewPlan(Sections());
        if(TileMode&&keys.Length==0&&tilePages.Values.All(page=>page==0)&&
           next.Boxes.Count==surfaces.Count&&next.Boxes.All(kv=>surfaces.TryGetValue(kv.Key,out var s)&&s.Bounds==kv.Value)){
            // A second click on an already arranged desktop keeps the undo point.
            RaiseBoard();
            return;
        }
        plans.TryGetValue(P.ByType,out var current);
        var prior=new TileSnapshot{
            Plan=current,
            Curtains=P.Curtains,Tiled=P.Tiled,Opened=opened,Page=pageIndex,
            Tiles=keys.ToDictionary(k=>k,k=>P.Tiles[k]),
            Pages=new Dictionary<string,int>(tilePages),Order=tileOrder.ToArray()
        };
        undoLayouts[P.ByType]=prior;
        Collapse();P.Curtains=false;P.Tiled=true;
        plans[P.ByType]=next;
        foreach(var key in keys)P.Tiles.Remove(key);
        tilePages.Clear();tileOrder.Clear();
        // Capture only automatic icon relocations during this layout pass.
        arranging=prior;
        try{RefreshBoard();}finally{arranging=null;}
        if(!prefs.Write(P))Note(prefs.Warning);
    }
    internal void UndoTile(){
        if(!CanUndoTile||dragging||ending)return;
        var prior=undoLayouts[P.ByType];
        undoLayouts.Remove(P.ByType);
        if(prior.Plan==null)plans.Remove(P.ByType);
        else plans[P.ByType]=prior.Plan;
        foreach(var key in CurrentTileKeys().ToArray())P.Tiles.Remove(key);
        foreach(var pair in prior.Tiles)P.Tiles[pair.Key]=pair.Value;
        tilePages.Clear();tileOrder.Clear();
        foreach(var pair in prior.Pages)tilePages[pair.Key]=pair.Value;
        tileOrder.AddRange(prior.Order);
        foreach(var pair in prior.Relocated){
            Location now;
            // Never return a file that has since been moved, renamed or regrouped.
            if(P.Loose.TryGetValue(pair.Key,out now)&&ReferenceEquals(now,pair.Value.Item2))
                P.Loose[pair.Key]=pair.Value.Item1;
        }
        P.Curtains=prior.Curtains;P.Tiled=prior.Tiled;opened=prior.Opened;pageIndex=prior.Page;
        Commit();
    }
    void ToggleAll(){
        if(TileMode)SetAllTiles(Strips?!AnyFolded:!AllFolded);
        else Collapse();
    }
    internal void SetAllTiles(bool folded){
        if(!TileMode||dragging)return;
        if(Strips){ApplyStrips(null,folded);return;}
        KeepTileNeighbours();
        foreach(var kv in surfaces){
            if(kv.Key=="bar"||TileFolded(P,kv.Key)==folded)continue;
            SaveTile(P,kv.Key,work,TileExpanded(P,kv.Key,work,scale,kv.Value.Bounds),folded);
        }
        RefreshFolds(null);
    }
    void FoldTile(string key,bool folded){
        if(dragging||!TileMode||!surfaces.ContainsKey(key))return;
        if(Strips){ApplyStrips(key,folded);return;}
        KeepTileNeighbours();
        SaveTile(P,key,work,TileExpanded(P,key,work,scale,surfaces[key].Bounds),folded);
        BringTileForward(key);
        RefreshFolds(key);
    }
    void RefreshFolds(string key){
        var boxes=CurrentTilePositions();
        foreach(var g in groups.Where(g=>g.Tools||key==null||g.Key==key)){
            var surface=surfaces[g.Key];
            if(g.Tools){RenderTile(g);continue;}
            var bounds=boxes[g.Key];
            if(surface.Bounds==bounds)continue;
            bool folded=TileFolded(P,g.Key);
            surface.SetFold(folded);
            surface.Content.Height=bounds.Height/surface.Scale;
            surface.Position(bounds,false);
            BindTile(surface,g,folded,1);
        }
        RefreshLoose();
        if(!prefs.Write(P))Note(prefs.Warning);
    }
    void ApplyStrips(string key,bool folded){
        foreach(var sec in groups){
            if(sec.Tools||(key!=null&&sec.Key!=key)||TileFolded(P,sec.Key)==folded)continue;
            SetStrip(sec.Key,folded);
            var surface=surfaces[sec.Key];
            var box=surface.Bounds;
            box.Height=folded?TileHeader(scale):StripHeight();
            surface.SetFold(folded);
            surface.Content.Height=box.Height/surface.Scale;
            surface.Position(box,false);
        }
        var bar=surfaces["bar"];
        var dest=StripBar(surfaces["star"].Bounds);
        if(bar.Bounds!=dest)bar.Position(dest,false);
        updateStripButton?.Invoke();
        if(!dragging)RefreshLoose();
        if(!prefs.Write(P))Note(prefs.Warning);
    }
    void RenderTile(SectionData sec){
        var s=surfaces[sec.Key];
        bool folded=!sec.Tools&&TileFolded(P,sec.Key);
        int pages=1;
        s.SetFold=null;s.Viewport=null;
        var root=Strips?(sec.Tools?CreateToolbar(sec,s):StripView(sec,s,folded,out pages)):sec.Tools?TileTools(s.Bounds.Width/scale):TilePanel(sec,s.Bounds,folded,out pages,s);
        s.Show(root,s.Bounds);
        BindTile(s,sec,folded,pages);
    }
    // These surfaces accept mouse capture without taking focus from other apps.
    // One press owns one gesture: file, button, resize handle or title.
    void BindTile(Surface s,SectionData sec,bool folded,int pages){
        Button pressed=null,selected=null;
        int time=0;
        Point down=new Point();
        Rect before=Rect.Empty;
        bool move=false,resize=false,started=false;
        bool InGrip(Point pt)=>!Strips&&!P.TileLocked&&!folded&&!sec.Tools&&
            pt.X>=s.Bounds.Right-23*scale&&pt.Y>=s.Bounds.Bottom-23*scale;
        void Apply(Rect b){
            if(resize){
                s.Content.Width=b.Width/scale;
                s.Content.Height=b.Height/scale;
            }
            s.Position(b,false);
        }
        s.OnPress=pt=>{
            ClearTileSelection();picked.Clear();PaintPicks();down=pt;before=s.Bounds;started=false;
            resize=InGrip(pt);
            pressed=resize?null:AtButton(s,pt);
            if(pressed?.Tag is Item)WatchFilePress(s);
            move=!resize&&pressed==null&&(sec.Tools||pt.Y-before.Top<TileHeader(scale));
            if(!Strips&&!sec.Tools&&tileOrder.LastOrDefault()!=sec.Key)BringTileForward(sec.Key);
        };
        s.OnDrag=pt=>{
            if(pressed?.Tag is Item file){DragFile(file,down,pt,s);return;}
            if(Strips||(!move&&!resize)||P.TileLocked)return;
            var d=pt-down;
            if(!started){
                if(d.Length<4*scale)return;
                StopDropBridge();
                started=dragging=true;
            }
            var dest=before;
            if(resize){
                double pad=Math.Round(4*scale);
                dest.Width=Math.Max(1,Math.Min(work.Right-before.Left-pad,before.Width+d.X));
                dest.Height=Math.Max(1,Math.Min(work.Bottom-before.Top-pad,before.Height+d.Y));
            }else dest.Offset(d);
            dest=LimitTile(work,scale,dest,sec.Tools||folded);
            if(!sec.Tools)dest.Height=Math.Min(dest.Height,HeightCap(P,work));
            if(dest!=s.Bounds)Apply(dest);
        };
        s.OnRelease=ok=>{
            var b=pressed;pressed=null;
            if(dragItem!=null){selected=null;FinishFileDrag(s.LastPoint,ok);return;}
            if(started){
                started=dragging=false;
                if(!ok){Apply(before);ScheduleBoard();return;}
                var box=s.Bounds;
                if(folded){
                    var expanded=TileExpanded(P,sec.Key,work,scale,before);
                    box.Height=expanded.Height;
                }
                KeepTileNeighbours();
                SaveTile(P,sec.Key,work,box,folded);
                if(resize)tilePages.Remove(sec.Key);
                Commit();
                return;
            }
            if(!ok||!s.Bounds.Contains(s.LastPoint))return;
            if(move&&!sec.Tools&&(s.LastPoint-down).Length<5*scale){
                Later(()=>ToggleGroup(sec.Key));return;
            }
            if(b==null||!b.IsEnabled||AtButton(s,s.LastPoint)!=b)return;
            var entry=b.Tag as Item;
            if(entry==null){InvokeControl(b);return;}
            int now=Environment.TickCount;
            if(selected==b&&unchecked((uint)(now-time))<=(uint)Forms.SystemInformation.DoubleClickTime){
                time=0;selected=null;b.Background=Brushes.Transparent;
                Later(()=>OpenPath(entry.PathName,false));
            }else{
                if(selected!=null)selected.Background=Brushes.Transparent;
                deleteSelection=b;FocusDesktop();selected=b;time=now;b.Background=Ink("#392480FF");
            }
        };
        s.OnWheel=delta=>{
            var viewer=s.Viewport;
            if(delta==0||dragging||viewer==null||TileFolded(P,sec.Key)||viewer.ScrollableHeight<=0)return;
            int previous;
            if(!tilePages.TryGetValue(sec.Key,out previous))previous=(int)Math.Round(viewer.VerticalOffset);
            double step=Strips?StripRowHeight():FilePitch(work,scale).Height;
            int max=(int)Math.Ceiling(viewer.ScrollableHeight);
            int offset=(int)Clamp(Math.Round(Math.Min(previous,max)-delta*step/120d),0,max);
            tilePages[sec.Key]=offset;
            viewer.ScrollToVerticalOffset(offset);
        };
        s.OnRight=pt=>{
            var b=AtButton(s,pt);
            var file=b?.Tag as Item;
            Later(()=>{
                if(!s.Alive||!TileMode)return;
                if(file==null)PopupAt(BoardMenu(sec.Tools?null:sec),s.Content);
                else{var m=NewMenu();Populate(m,file);PopupAt(m,b);}
            });
        };
    }
 }
}
