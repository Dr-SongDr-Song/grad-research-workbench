using System;
using System.Collections.Generic;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;

namespace DeskStacks {
 public partial class Panel {
    internal readonly Dictionary<string,Surface> looseIcons=new Dictionary<string,Surface>(StringComparer.OrdinalIgnoreCase);
    bool existingHidden;
    internal bool ShowLoose=>boardEnabled&&!ending&&P.DesktopOnly&&(clean.Owns||existingHidden);
    internal Location LoosePosition(Point pt){
        if(!work.Contains(pt)||work.Width<=0||work.Height<=0)
            return new Location{X=0,Y=0};
        // The cursor tracks the picture. Saved coordinates describe the whole
        // tile including its two lines of text, so convert between these once.
        double offset=Math.Round(LooseHeight*scale)/2-(LooseIconTop+LooseIconSize/2)*scale;
        return new Location{X=(pt.X-work.Left)/work.Width,Y=Clamp((pt.Y+offset-work.Top)/work.Height,0,1)};
    }
    Location CellLocation(Rect box){
        return new Location{X=(box.Left+box.Width/2-work.Left)/work.Width,
                            Y=(box.Top+box.Height/2-work.Top)/work.Height};
    }
    List<Rect> OtherCells(string path){
        var obstacles=Blocks().ToList();
        foreach(var pair in looseIcons)
            if(!String.Equals(pair.Key,path,StringComparison.OrdinalIgnoreCase))obstacles.Add(pair.Value.Bounds);
        return obstacles;
    }
    internal Rect DropCell(string path,Point pointer){
        return LooseBounds(work,scale,LoosePosition(pointer),OtherCells(path));
    }
    internal void PlaceLoose(Item item,Point pt){
        if(!ShowLoose||item==null||!Data.Items.Any(x=>String.Equals(x.PathName,item.PathName,StringComparison.OrdinalIgnoreCase)))return;
        var target=DropCell(item.PathName,pt);
        if(target.IsEmpty)return;
        P.Loose[item.PathName]=CellLocation(target);
        Collapse();
        if(W.IsVisible)Draw(true);
        Commit();
    }
    internal void ReturnLoose(Item item){
        if(item==null||!P.Loose.Remove(item.PathName))return;
        if(W.IsVisible)Draw(true);
        Commit();
    }
    void ReturnAllLoose(){
        P.Loose.Clear();looseArrivals.Clear();
        if(W.IsVisible)Draw(true);
        Commit();
    }
    // A drop onto a real folder is handled before virtual grouping. Dragging into another
    // application hands off to FileTransfer while the mouse is still down.
    Item dragItem;
    internal Surface dragImage,dropHint;
    Rect previewCell=Rect.Empty;
    bool cancelledDrag;
    void HideGrid(){
        if(dropHint!=null){dropHint.Dispose();dropHint=null;}
        previewCell=Rect.Empty;
    }
    void HideFileFeedback(){
        HideGrid();
        if(dragImage!=null){dragImage.Dispose();dragImage=null;}
        Surface origin;
        if(dragItem!=null&&looseIcons.TryGetValue(dragItem.PathName,out origin)&&origin.Content!=null)
            origin.Content.Opacity=1;
    }
    void ClearDrag(){
        StopHover();
        StopFilePress();
        HideFileFeedback();
        if(dragItem!=null)dragging=false;
        dragItem=null;cancelledDrag=false;
    }
    // Return true only on desktop space. An icon is also a valid drop area:
    // the grid resolves an occupied cell to its nearest free neighbour.
    bool DesktopTarget(Point pt,out string section){
        section=null;
        if(!work.Contains(pt))return false;
        var hit=NativeDesk.WindowFromPoint(new NativeDesk.XY{X=(int)pt.X,Y=(int)pt.Y});
        var root=NativeDesk.GetAncestor(hit,2);
        bool IsHit(Surface s)=>s!=null&&s.Bounds.Contains(pt)&&(test||s.Hwnd==root);
        section=surfaces.FirstOrDefault(kv=>IsHit(kv.Value)).Key;
        if(IsHit(drawer))section=opened;
        return section==null&&(test||root==host||hit==host||looseIcons.Values.Any(IsHit));
    }
    void PreviewGrid(string path,Point pt){
        string section;
        if(!DesktopTarget(pt,out section)){HideGrid();return;}
        var obstacles=OtherCells(path);
        var cell=LooseBounds(work,scale,LoosePosition(pt),obstacles);
        if(cell.IsEmpty){HideGrid();return;}
        if(cell==previewCell)return;
        double gap=GridGap(scale),dx=cell.Width+gap,dy=cell.Height+gap;
        var region=new Rect(cell.X-dx,cell.Y-dy,cell.Width+2*dx,cell.Height+2*dy);
        region.Intersect(work);
        var guide=new Canvas{IsHitTestVisible=false,SnapsToDevicePixels=true};
        void DrawSlot(Rect box,bool active){
            var slot=new Border{
                Width=box.Width/scale,Height=box.Height/scale,CornerRadius=new CornerRadius(8),
                Background=Ink(active?"#490A84FF":"#11FFFFFF"),
                BorderBrush=Ink(active?"#F0FFFFFF":"#83FFFFFF"),
                BorderThickness=new Thickness(active?1.5:1)
            };
            if(active)slot.Child=new Border{
                BorderBrush=Ink("#B00778EE"),BorderThickness=new Thickness(1),CornerRadius=new CornerRadius(7)};
            Canvas.SetLeft(slot,(box.Left-region.Left)/scale);
            Canvas.SetTop(slot,(box.Top-region.Top)/scale);
            guide.Children.Add(slot);
        }
        DrawSlot(cell,true);
        for(int row=-1;row<=1;row++)for(int col=-1;col<=1;col++){
            if(row==0&&col==0)continue;
            Rect box=cell;box.Offset(col*dx,row*dy);
            if(box.Left>=work.Left+gap&&box.Top>=work.Top+gap&&box.Right+gap<=work.Right&&
               box.Bottom+gap<=work.Bottom&&Available(box,gap,obstacles))DrawSlot(box,false);
        }
        if(dropHint==null)dropHint=new Surface(host,"GridHint",true);
        dropHint.Show(guide,region);
        previewCell=cell;
        dragImage?.Front();
    }
    void DragFile(Item item,Point start,Point pt,Surface source=null,Button row=null){
        if(!boardEnabled||ending||closed||item==null||cancelledDrag||transferring)return;
        if(dragItem==null){
            if(dragging||Math.Abs(pt.X-start.X)+Math.Abs(pt.Y-start.Y)<6*scale)return;
            StopDropBridge();
            dragging=true;dragItem=item;

            Surface origin;
            if(looseIcons.TryGetValue(item.PathName,out origin))origin.Content.Opacity=.32;
        }
        if(dragItem!=item)return;
        if(Keyboard.IsKeyDown(Key.Escape)){
            cancelledDrag=true;
            HideFileFeedback();
            return;
        }
        if(test?TestReceiver!=null:NativeDesk.ExternalApp(pt,host)){
            TransferFile(item,source,row);return;
        }
        DrawFileDrag(item,pt);
    }
    void DrawFileDrag(Item item,Point pt){
        // An even pixel size keeps the hot spot exact. Allow clipping at screen
        // edges rather than flipping or clamping the graphic away from the cursor.
        double radius=Math.Round(LooseIconSize*scale/2);
        var rect=new Rect(pt.X-radius,pt.Y-radius,radius*2,radius*2);
        try{
            HoverFolderGroup(pt);
            var dest=FolderAt(pt);
            if(dest!=null&&RealFiles.Same(dest.PathName,item.PathName))dest=null;
            if(dest!=null){
                if(targetBadge==null)HideGrid();
            }else{
                if(targetBadge!=null){targetBadge=null;HideGrid();}
                if(ShowLoose&&host!=IntPtr.Zero)PreviewGrid(item.PathName,pt);
            }
            if(dest!=null){
                if(dropHint==null){dropHint=new Surface(host,"FolderHint",true);}
                targetBadge=new Border{Background=Ink("#F31865BF"),CornerRadius=new CornerRadius(8),Padding=new Thickness(9,4,9,4),Child=T((CopyGesture()?"复制到  ":"移动到  ")+dest.Name,13,"#FFFFFF")};
                dropHint.Show(targetBadge,ClampBox(work,new Rect(pt.X+20*scale,pt.Y+22*scale,220*scale,32*scale),2));
            }
            if(dragImage==null){
                dragImage=new Surface(host,"FileDrag",true);
                var image=FileIcon(item,LooseIconSize);
                image.Opacity=.94;
                dragImage.Show(image,rect);
            }else dragImage.Position(rect,false);
        }catch{cancelledDrag=true;HideFileFeedback();if(test)throw;}
    }
    void FinishFileDrag(Point pt,bool release){
        if(transferring)return;
        var item=dragItem;
        if(release&&!cancelledDrag&&item!=null&&!Keyboard.IsKeyDown(Key.Escape)){
            var dest=FolderAt(pt);
            if(dest!=null&&!RealFiles.Same(item.PathName,dest.PathName)){
                bool copy=CopyGesture();var set=Batch(item);ClearDrag();
                Later(()=>{if(set.Length>1)IntoSet(set,dest,copy);else Into(item,dest,copy);});return;
            }
        }
        bool allowed=release&&!cancelledDrag&&item!=null&&ShowLoose&&work.Contains(pt)&&!Keyboard.IsKeyDown(Key.Escape);
        ClearDrag();
        if(!allowed){ScheduleBoard();return;}
        string section;
        bool desktop=DesktopTarget(pt,out section);
        if(section!=null&&section!="bar"){
            // Defer until the current native mouse-up / capture callback has returned.
            Later(()=>{
                if(!ShowLoose)return;
                foreach(var entry in Batch(item)){
                P.Loose.Remove(entry.PathName);
                if(section=="star")P.SetStar(entry.PathName,true);
                else if(section.StartsWith("p_",StringComparison.Ordinal)&&section!="p_"+Data.Items.FirstOrDefault(x=>x.PathName==entry.PathName)?.Group){
                    string dest=section.Substring(2);
                    if(dest=="inbox"||P.Groups.Any(g=>g.Id==dest))P.Choices[entry.PathName]=dest;
                }
                }
                Data.Apply(P);
                if(W.IsVisible)Draw(true);
                Commit();
            });
        }else if(desktop){
            var files=Batch(item);Later(()=>{if(files.Length>1)MoveSet(files,item,pt);else PlaceLoose(item,pt);});
        }else ScheduleBoard();
    }
    void LooseInput(Surface surf,Item item){
        Point start=new Point(),lastClick=new Point();
        int last=0;bool clicked=false,toggleOff=false;
        surf.OnPress=pt=>{ClearTileSelection();start=pt;
            toggleOff=false;
            if(Keyboard.IsKeyDown(Key.LeftCtrl)||Keyboard.IsKeyDown(Key.RightCtrl)){
                toggleOff=!picked.Add(item.PathName);
                clicked=false;
            }else if(!picked.Contains(item.PathName)){picked.Clear();picked.Add(item.PathName);}
            PaintPicks();WatchFilePress(surf);};
        surf.OnDrag=pt=>DragFile(item,start,pt,surf);
        surf.OnRelease=ok=>{
            if(dragItem!=null){clicked=false;FinishFileDrag(surf.LastPoint,ok);return;}
            if(!ok||!surf.Bounds.Contains(surf.LastPoint))return;
            FocusDesktop();if(toggleOff){picked.Remove(item.PathName);PaintPicks();clicked=false;return;}
            if(picked.Count>1){picked.Clear();picked.Add(item.PathName);PaintPicks();}
            var pt=surf.LastPoint;
            int now=Environment.TickCount;
            if(clicked&&unchecked((uint)(now-last))<=System.Windows.Forms.SystemInformation.DoubleClickTime&&
                (lastClick-pt).Length<8*scale){
                clicked=false;
                Later(()=>OpenPath(item.PathName,false));
            }else{last=now;lastClick=pt;clicked=true;}
        };
        surf.OnRight=pt=>Later(()=>{
            if(!surf.Alive)return;
            var menu=NewMenu();var set=Batch(item);
            if(set.Length>1){menu.Items.Add(Menu("将选中项移到回收站…",()=>Later(()=>ConfirmRecycle(set))));
                menu.Items.Add(Menu("复制选中的 "+set.Length+" 项",()=>{var paths=new System.Collections.Specialized.StringCollection();paths.AddRange(set.Select(f=>f.PathName).ToArray());Clipboard.SetFileDropList(paths);}));
                menu.Items.Add(Menu("收回选中项到分区",()=>{foreach(var f in set)P.Loose.Remove(f.PathName);Commit();}));
            }else Populate(menu,item);
            PopupAt(menu,surf.Content);
        });
    }
    void EnableRowDrag(Button row,Item item){
        bool tracking=false;
        Point start=new Point();
        row.PreviewMouseLeftButtonDown+=(s,e)=>{
            if(!boardEnabled||e.ClickCount!=1)return;
            start=NativeDesk.Cursor();tracking=true;
        };
        row.PreviewMouseMove+=(s,e)=>{
            if(!tracking||e.LeftButton!=MouseButtonState.Pressed)return;
            DragFile(item,start,NativeDesk.Cursor(),null,row);
            if(dragItem==item||!tracking)e.Handled=true;
        };
        row.PreviewMouseLeftButtonUp+=(s,e)=>{
            tracking=false;
            if(dragItem==item){FinishFileDrag(NativeDesk.Cursor(),true);e.Handled=true;}
            if(e.Handled&&row.IsMouseCaptured)row.ReleaseMouseCapture();
        };
        row.LostMouseCapture+=(s,e)=>{
            tracking=false;
            if(dragItem==item)FinishFileDrag(new Point(),false);
        };
    }
 }
}

namespace DeskStacks {
 public partial class Panel {
    readonly HashSet<string> picked=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    HashSet<string> baseline;
    Surface marquee;
    Point anchor;
    void PaintPick(string path,Border frame){
        bool on=picked.Contains(path);
        frame.Background=Ink(on?"#803692EF":frame.IsMouseOver?"#32FFFFFF":"#01000000");
        frame.BorderBrush=Ink(on?"#D6BEE5FF":frame.IsMouseOver?"#65FFFFFF":"#00FFFFFF");
    }
    void PaintPicks(){
        picked.IntersectWith(looseIcons.Keys);
        foreach(var pair in looseIcons)if(pair.Value.Content is Border b)PaintPick(pair.Key,b);
    }
    void BeginBox(Point pt,bool add){
        ClearTileSelection();anchor=pt;baseline=new HashSet<string>(picked,StringComparer.OrdinalIgnoreCase);
        if(!add){picked.Clear();PaintPicks();}
        additive=add;
    }
    bool additive;
    void UpdateBox(Point pt){
        var r=Rect.Intersect(work,new Rect(anchor,pt));
        if(r.IsEmpty)return;
        if(marquee==null&&(pt-anchor).Length<4*scale)return;
        r.Width=Math.Max(1,r.Width);r.Height=Math.Max(1,r.Height);
        if(marquee==null){
            marquee=new Surface(host,"Selection",true);
            marquee.Show(new Border{Background=Ink("#292988EF"),BorderBrush=Ink("#DA319AFF"),BorderThickness=new Thickness(1)},r);
        }else if(marquee.Bounds!=r){
            marquee.Content.Width=r.Width/scale;marquee.Content.Height=r.Height/scale;
            marquee.Position(r,false);
        }
        foreach(var pair in looseIcons){
            bool hit=r.IntersectsWith(pair.Value.Bounds);
            bool on=hit^(additive&&baseline.Contains(pair.Key));
            if(on==picked.Contains(pair.Key))continue;
            if(on)picked.Add(pair.Key);else picked.Remove(pair.Key);
            PaintPick(pair.Key,(Border)pair.Value.Content);
        }
    }
    void EndBox(bool cancel){
        if(cancel&&baseline!=null){picked.Clear();picked.UnionWith(baseline);PaintPicks();}
        baseline=null;marquee?.Dispose();marquee=null;
    }
    Item[] Batch(Item item){
        if(!picked.Contains(item.PathName)||picked.Count<2)return new[]{item};
        return looseIcons.Where(k=>picked.Contains(k.Key)).Select(k=>(Item)k.Value.Content.Tag).ToArray();
    }
    void MoveSet(Item[] files,Item lead,Point pt){
        var blocks=Blocks().Concat(looseIcons.Where(p=>!picked.Contains(p.Key)).Select(p=>p.Value.Bounds)).ToList();
        var first=LooseBounds(work,scale,LoosePosition(pt),blocks);
        if(first.IsEmpty)return;
        var shift=first.Location-looseIcons[lead.PathName].Bounds.Location;
        var positions=new Dictionary<string,Location>();
        foreach(var file in files.OrderByDescending(f=>f==lead)){
            var r=looseIcons[file.PathName].Bounds;r.Offset(shift);
            var target=LooseBounds(work,scale,CellLocation(r),blocks);
            if(target.IsEmpty)return;
            blocks.Add(target);positions[file.PathName]=CellLocation(target);
        }
        foreach(var p in positions)P.Loose[p.Key]=p.Value;
        Commit();
    }
    void IntoSet(Item[] files,Item folder,bool copy){
        if(files.Any(f=>RealFiles.Same(f.PathName,folder.PathName)))return;
        try{
            foreach(var f in files){
                RealFiles.Apply(f.PathName,folder.PathName,null,copy);
                if(!copy){P.Loose.Remove(f.PathName);P.Choices.Remove(f.PathName);P.SetStar(f.PathName,false);}
            }
        }catch(Exception ex){FileError(ex);}
        finally{Commit();if(!test)BeginRefresh(false);}
    }
 }
}
