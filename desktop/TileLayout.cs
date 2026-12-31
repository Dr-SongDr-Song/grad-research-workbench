using System;
using System.Collections.Generic;
using System.Linq;
using System.Windows;

namespace DeskStacks {
 public partial class Panel {
    // Layout coordinates are physical pixels. Save the full rectangle as fractions
    // of the work area so it can follow a change in resolution or taskbar position.
    static string TileKey(Options opt,string key){return (opt.ByType?"type/":"group/")+key;}
    static TileState SavedTile(Options opt,string key){
        TileState state;
        return opt.Tiles!=null&&opt.Tiles.TryGetValue(TileKey(opt,key),out state)&&state!=null&&state.Valid()?state:null;
    }
    internal static bool TileFolded(Options opt,string key){
        if(opt.Curtains&&opt.DesktopOnly)return opt.FoldedStrips.Contains(TileKey(opt,key));
        return key!="bar"&&SavedTile(opt,key)?.Folded==true;
    }
    static double HeightCap(Options opt,Rect area)=>Math.Floor(area.Height/(opt.HalfScreen?2:3));
    internal static double TileHeader(double dpi){return Math.Round(50*dpi);}
    // All groups share a single pitch, anchored to the work area. A panel's
    // file count, folder type and bounds must never stretch an individual cell.
    static Size FilePitch(Rect area,double dpi){
        double w=Clamp(area.Width/dpi*3/64,86,120);
        double h=Clamp((area.Height/dpi-312)/9,90,120);
        return new Size(Math.Floor(w*dpi)/dpi,Math.Floor(h*dpi)/dpi);
    }
    static double TileMinimumHeight(Rect area,double dpi){
        return Math.Ceiling((FilePitch(area,dpi).Height+64)*dpi);
    }
    internal static void SaveTile(Options opt,string key,Rect area,Rect expandedBox,bool folded){
        if(area.Width<=0||area.Height<=0||expandedBox.Width<=0||expandedBox.Height<=0)return;
        var t=new TileState{
            Width=Math.Min(1,expandedBox.Width/area.Width),
            Height=Math.Min(1,expandedBox.Height/area.Height),
            Folded=folded&&key!="bar"
        };
        t.X=Clamp((expandedBox.X-area.X)/area.Width,0,1-t.Width);
        t.Y=Clamp((expandedBox.Y-area.Y)/area.Height,0,t.Folded?1:1-t.Height);
        if(!t.Valid())return;
        if(opt.Tiles==null)opt.Tiles=new Dictionary<string,TileState>();
        opt.Tiles[TileKey(opt,key)]=t;
    }

    static Rect FitTile(Rect area,double dpi,Rect box,double minWidth,double minHeight){
        double inset=Math.Min(Math.Round(4*dpi),Math.Max(0,Math.Floor((Math.Min(area.Width,area.Height)-1)/2)));
        double maxWidth=area.Width-2*inset,maxHeight=area.Height-2*inset;
        var r=new Rect(Math.Round(box.X),Math.Round(box.Y),
            Clamp(Math.Round(box.Width),Math.Min(maxWidth,minWidth),maxWidth),
            Clamp(Math.Round(box.Height),Math.Min(maxHeight,minHeight),maxHeight));
        return ClampBox(area,r,inset);
    }
    internal static Rect LimitTile(Rect area,double dpi,Rect target,bool toolbar){
        return FitTile(area,dpi,target,Math.Round(204*dpi),toolbar?1:TileMinimumHeight(area,dpi));
    }
    internal static Rect TileExpanded(Options opt,string key,Rect area,double dpi,Rect visibleBox){
        var t=SavedTile(opt,key);
        if(key=="bar"||t==null||!t.Folded)return visibleBox;
        // Use the live origin so dragging a folded tile keeps its new position.
        var full=new Rect(visibleBox.X,visibleBox.Y,visibleBox.Width,Math.Min(t.Height*area.Height,HeightCap(opt,area)));
        return FitTile(area,dpi,full,1,Math.Min(full.Height,TileRestoreHeight(area,dpi)));
    }
    static double TileRestoreHeight(Rect area,double dpi){
        // On very small screens the automatic grid may need shorter rows.
        return area.Height<460*dpi||area.Width<840*dpi?TileHeader(dpi):TileMinimumHeight(area,dpi);
    }

    // Physical pixels per tile including headers and the file grid margins.
    // Round once per axis, leaving a small allowance for fractional Windows DPI.
    sealed class TileMetrics {
        readonly double cellW,cellH,padW,padH,emptyH;
        internal readonly double MinW,MinH;
        internal TileMetrics(Rect area,double dpi){
            var cell=FilePitch(area,dpi);
            cellW=Math.Round(cell.Width*dpi);cellH=Math.Round(cell.Height*dpi);
            padW=Math.Ceiling(24*dpi);padH=Math.Ceiling(65*dpi);
            MinW=Math.Round(204*dpi);MinH=cellH+padH;
            emptyH=Math.Round(104*dpi);
        }
        // Prefer complete rows, then favour a near-square or landscape grid.
        // Among equally good layouts, align edges to form regular columns.
        internal Rect Measure(Rect slot,int count,out double cost){
            cost=double.PositiveInfinity;
            if(slot.Width<MinW||slot.Height<(count==0?emptyH:MinH))return Rect.Empty;
            if(count==0){
                cost=0;return new Rect(slot.X,slot.Y,MinW,emptyH);
            }
            int maxCols=(int)((slot.Width-padW)/cellW),maxRows=(int)((slot.Height-padH)/cellH);
            int start=(count-1)/maxRows+1;
            var best=Rect.Empty;
            for(int cols=start;cols<=Math.Min(maxCols,count);cols++){
                int rows=(count-1)/cols+1;
                double w=Math.Max(MinW,cols*cellW+padW),h=rows*cellH+padH;
                double score=cols*rows-count+.49*Math.Abs(cols-rows)+(cols<rows?.45:0);
                if(slot.Width==w)score-=.35;
                if(slot.Height==h)score-=.35;
                if(score>=cost)continue;
                cost=score;best=new Rect(slot.X,slot.Y,w,h);
            }
            return best;
        }
        internal Rect Within(Rect slot,int count){
            int cols=Math.Max(1,(int)((slot.Width-padW)/cellW)),rows=Math.Max(1,(int)((slot.Height-padH)/cellH));
            var box=Measure(slot,Math.Min(count,cols*rows),out _);
            return box.IsEmpty?slot:box;
        }
    }
    // Free rectangles may overlap each other. Split every one touched by a
    // placed tile and discard contained rectangles before placing the next.
    static void TakeSpace(List<Rect> free,Rect box,double gap){
        box.Inflate(gap,gap);
        for(int i=free.Count-1;i>=0;i--){
            Rect r=free[i];
            if(r.Right<=box.Left||r.Bottom<=box.Top||r.Left>=box.Right||r.Top>=box.Bottom)continue;
            free.RemoveAt(i);
            if(box.Left>r.Left)free.Add(new Rect(r.X,r.Y,box.Left-r.Left,r.Height));
            if(box.Top>r.Top)free.Add(new Rect(r.X,r.Y,r.Width,box.Top-r.Top));
            if(box.Right<r.Right)free.Add(new Rect(box.Right,r.Y,r.Right-box.Right,r.Height));
            if(box.Bottom<r.Bottom)free.Add(new Rect(r.X,box.Bottom,r.Width,r.Bottom-box.Bottom));
        }
        for(int i=free.Count-1;i>=0;i--){
            for(int j=0;j<free.Count;j++)if(j!=i&&free[j].Contains(free[i])){
                free.RemoveAt(i);break;
            }
        }
    }
    static void PlaceTiles(Dictionary<string,Rect> result,Dictionary<string,int> counts,Rect body,double gap,TileMetrics metrics,double cap){
        if(counts.Count==0)return;
        var sorted=counts.OrderByDescending(kv=>kv.Value).ToArray();
        // Prefer a full page in every group. On a smaller screen retry with
        // a lower page capacity while keeping the exact same file cell size.
        for(int percent=100;percent>=0;percent-=5){
            var free=new List<Rect>{body};
            var placed=new Dictionary<string,Rect>();
            foreach(var item in sorted){
                int target=item.Value==0?0:Math.Max(1,(int)Math.Ceiling(item.Value*(percent/100d)));
                double score=double.PositiveInfinity;
                var best=Rect.Empty;
                foreach(var slot in free){
                    Rect box=metrics.Measure(slot,target,out double loss);
                    if(box.IsEmpty)continue;
                    box.Height=Math.Min(box.Height,cap);
                    // Line up successive cards in an existing column rather
                    // than stepping sideways into every narrow gap.
                    if(box.Top>body.Top){
                        double anchor=placed.Values.Where(r=>r.Bottom+gap==box.Top&&r.Left>=slot.Left&&r.Left+box.Width<=slot.Right)
                            .Select(r=>r.Left).DefaultIfEmpty(slot.Left).Min();
                        box.X=anchor;
                        if(placed.Values.Any(r=>r.Left==box.Left&&r.Width==box.Width))loss-=.8;
                        else if(!placed.Values.Any(r=>r.Left==box.Left))loss+=.8;
                        if(body.Bottom-box.Bottom<metrics.MinH)loss-=.15;
                    }
                    loss+=(box.X-body.X)/body.Width+.72*(box.Y-body.Y)/body.Height;
                    if(loss>=score)continue;
                    score=loss;best=box;
                }
                if(best.IsEmpty)break;
                placed[item.Key]=best;
                TakeSpace(free,best,gap);
            }
            if(placed.Count!=counts.Count)continue;
            // Give any spare space back to paged groups, without enlarging
            // cards that already fit their contents.
            if(percent<100)foreach(var item in sorted){
                var box=placed[item.Key];
                var slot=new Rect(box.TopLeft,body.BottomRight);
                foreach(var other in placed.Values){
                    if(other.Left>=box.Right&&other.Top<box.Bottom&&other.Bottom>box.Top)
                        slot.Width=Math.Min(slot.Width,other.Left-gap-box.Left);
                }
                foreach(var other in placed.Values){
                    if(other.Top>=box.Bottom&&other.Left<slot.Right&&other.Right>slot.Left)
                        slot.Height=Math.Min(slot.Height,other.Top-gap-box.Top);
                }
                slot.Height=Math.Min(slot.Height,cap);
                placed[item.Key]=metrics.Within(slot,item.Value);
            }
            double shift=body.Right-placed.Values.Max(r=>r.Right);
            foreach(var entry in placed){
                var box=entry.Value;box.Offset(shift,0);result[entry.Key]=box;
            }
            return;
        }
        // Even a single row per group did not fit. Divide the available area
        // without overlap; the per-panel pager still exposes all the files.
        int maxCols=Math.Max(1,(int)((body.Width+gap)/(metrics.MinW+gap)));
        int ideal=(int)Math.Round(Math.Sqrt(sorted.Length*body.Width/(1.6*body.Height)));
        int columns=Math.Min(sorted.Length,Math.Min(maxCols,Math.Max(1,ideal)));
        int start=0;
        double step=(body.Width+gap)/columns;
        for(int i=0;i<columns;i++){
            int n=sorted.Length/columns+(i<sorted.Length%columns?1:0);
            double x=Math.Round(i*step),w=Math.Round((i+1)*step)-gap-x;
            double rowGap=Math.Min(gap,Math.Floor(body.Height/(n*3))),dy=(body.Height+rowGap)/n;
            for(int j=0;j<n;j++){
                double y=Math.Round(j*dy),h=Math.Round((j+1)*dy)-rowGap-y;
                var item=sorted[start++];
                result[item.Key]=metrics.Within(new Rect(body.X+x,body.Y+y,Math.Max(1,w),Math.Max(1,h)),item.Value);
            }
        }
    }
    static Dictionary<string,Rect> AutoPositions(List<SectionData> sections,Options opt,Rect area,double dpi,bool excludeLoose){
        var result=new Dictionary<string,Rect>();
        if(sections.Count==0||area.Width<1||area.Height<1||dpi<=0)return result;
        int Count(SectionData sec){
            if(sec.Files==null)return 0;
            if(!excludeLoose||opt.Loose==null||opt.Loose.Count==0)return sec.Files.Count;
            return sec.Files.Count(item=>item?.PathName==null||!opt.Loose.ContainsKey(item.PathName));
        }
        var metrics=new TileMetrics(area,dpi);
        bool small=area.Width<1040*dpi||area.Height<540*dpi;
        double unit=Math.Min(area.Width,area.Height*1.86);
        double inset=Math.Round(small?4*dpi:.0145*unit),gap=Math.Round(small?4*dpi:Math.Min(16*dpi,.008*unit));
        var grid=new Rect(area.X+inset,area.Y+inset,Math.Max(1,area.Width-2*inset),Math.Max(1,area.Height-2*inset));
        double barHeight=Math.Min(grid.Height,Math.Round(Clamp(unit*.0356,50*dpi,92*dpi)));
        var counts=sections.Where(s=>!s.Tools&&!s.Fav).ToDictionary(s=>s.Key,Count);
        var star=sections.Find(s=>s.Fav);
        bool bar=sections.Any(s=>s.Tools);
        double rail=Math.Min(grid.Width,Math.Max(metrics.MinW,Math.Round(.16*(grid.Width-3*gap))));
        if(bar)result["bar"]=new Rect(grid.X,grid.Bottom-barHeight,rail,barHeight);
        int maxRows=(int)((grid.Height+gap)/(metrics.MinH+gap));
        int maxCols=(int)((grid.Width-rail)/(metrics.MinW+gap));
        if(maxCols>0&&maxRows>0&&maxCols*maxRows>=counts.Count&&grid.Height>=barHeight+metrics.MinH+gap){
            // Keep an open strip between the favorites tile and the toolbar.
            if(star!=null){
                double cap=Math.Min(grid.Height-barHeight-gap,Math.Max(metrics.MinH,Math.Min(HeightCap(opt,area),Math.Round(grid.Height*.5))));
                result["star"]=metrics.Within(new Rect(grid.X,grid.Y,rail,cap),Count(star));
            }
            grid=new Rect(grid.X+rail+gap,grid.Y,grid.Width-rail-gap,grid.Height);
        }else{
            if(star!=null)counts[star.Key]=Count(star);
            if(bar)grid.Height=Math.Max(1,grid.Height-barHeight-gap);
        }
        PlaceTiles(result,counts,grid,gap,metrics,HeightCap(opt,area));
        return result;
    }
    internal static Dictionary<string,Rect> TilePositions(List<SectionData> sections,Options opt,Rect area,double dpi){
        var layout=AutoPositions(sections,opt,area,dpi,true);
        return CustomPositions(layout,opt,area,dpi);
    }
    static Dictionary<string,Rect> CustomPositions(Dictionary<string,Rect> layout,Options opt,Rect area,double dpi){
        var result=new Dictionary<string,Rect>(layout);
        double minW=Math.Round(204*dpi);
        foreach(var pair in layout){
            string key=pair.Key;
            var t=SavedTile(opt,key);
            if(t==null){
                var auto=pair.Value;
                if(key!="bar")auto.Height=Math.Min(auto.Height,HeightCap(opt,area));
                result[key]=auto;continue;
            }
            bool bar=key=="bar",folded=t.Folded&&!bar;
            var box=new Rect(area.X+t.X*area.Width,area.Y+t.Y*area.Height,
                t.Width*area.Width,bar?pair.Value.Height:folded?TileHeader(dpi):Math.Min(t.Height*area.Height,HeightCap(opt,area)));
            result[key]=FitTile(area,dpi,box,Math.Min(minW,pair.Value.Width),
                bar?pair.Value.Height:folded?TileHeader(dpi):Math.Min(pair.Value.Height,TileRestoreHeight(area,dpi)));
        }
        return result;
    }
    // File updates and drags must not shuffle the desktop. Recalculate when
    // requested, when the display changes, or when a section appears/disappears.
    sealed class TilePlan {
        internal Rect Area;
        internal double Scale;
        internal Dictionary<string,Rect> Boxes;
    }
    readonly Dictionary<bool,TilePlan> plans=new Dictionary<bool,TilePlan>();
    TilePlan NewPlan(List<SectionData> sections){
        return new TilePlan{Area=work,Scale=scale,
            Boxes=AutoPositions(sections,P,work,scale,ShowLoose||resumePending)};
    }
    Dictionary<string,Rect> CurrentTilePositions(){
        if(!plans.TryGetValue(P.ByType,out var plan)||plan.Area!=work||plan.Scale!=scale||
            plan.Boxes.Count!=groups.Count||groups.Any(g=>!plan.Boxes.ContainsKey(g.Key)))
            plans[P.ByType]=plan=NewPlan(groups);
        return CustomPositions(plan.Boxes,P,work,scale);
    }
    void KeepTileNeighbours(){
        // A later restart can have different counts. For a manual layout,
        // remember untouched neighbors as well, so they don't move underneath it.
        foreach(var kv in surfaces)
            if(SavedTile(P,kv.Key)==null)SaveTile(P,kv.Key,work,kv.Value.Bounds,false);
    }
 }
}
