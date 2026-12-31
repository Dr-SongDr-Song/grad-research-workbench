using System;
using System.Collections.Generic;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Effects;

namespace DeskStacks {
 public partial class Panel {
    internal const double LooseWidth=100, LooseHeight=94, LooseIconSize=48;
    const double LooseIconTop=5; // 1 DIP frame + 4 DIP padding above the image

    internal FrameworkElement LooseContent(Item item){
        // One alpha step keeps the icon's transparent pixels draggable in a layered HWND.
        var idle=Ink("#01000000");
        var frame=new Border{
            Background=idle,BorderBrush=Brushes.Transparent,BorderThickness=new Thickness(1),
            CornerRadius=new CornerRadius(5),UseLayoutRounding=true,SnapsToDevicePixels=true,
            Tag=item
        };
        TextElementFont(frame);
        var stack=new StackPanel{Margin=new Thickness(3,LooseIconTop-1,3,0)};
        stack.Children.Add(FileIcon(item,LooseIconSize));
        var label=T(item.Label,12,"#FFFFFF");
        label.Margin=new Thickness(0,2,0,0);
        label.TextAlignment=TextAlignment.Center;
        label.TextWrapping=TextWrapping.Wrap;
        label.TextTrimming=TextTrimming.CharacterEllipsis;
        label.LineStackingStrategy=LineStackingStrategy.BlockLineHeight;
        label.LineHeight=17;
        label.MaxHeight=34;
        label.Effect=new DropShadowEffect{
            Color=Colors.Black,Opacity=1,BlurRadius=3,ShadowDepth=1,Direction=270
        };
        TextOptions.SetTextFormattingMode(label,TextFormattingMode.Display);
        TextOptions.SetTextRenderingMode(label,TextRenderingMode.Grayscale);
        stack.Children.Add(label);
        frame.Child=stack;FolderReceiver(frame,item);
        frame.MouseEnter+=(s,e)=>{
            if(picked.Contains(item.PathName))return;
            frame.Background=Ink("#32FFFFFF");
            frame.BorderBrush=Ink("#65FFFFFF");
        };
        frame.MouseLeave+=(s,e)=>{
            if(picked.Contains(item.PathName))return;
            frame.Background=idle;
            frame.BorderBrush=Brushes.Transparent;
        };
        LabelFor(frame,item.Label);
        TitleTip(frame,item.Hint+"\n拖到其他应用可传递文件，拖回分区可收回");
        return frame;
    }

    // Round the pitch once in physical pixels, including on fractional DPI screens.
    static double GridGap(double dpi)=>Math.Max(1,Math.Round(6*dpi));
    static bool Available(Rect box,double gap,IList<Rect> obstacles){
        for(int i=0;i<obstacles.Count;i++){
            var r=obstacles[i];
            if(box.Right+gap>r.Left && box.Left<r.Right+gap &&
               box.Bottom+gap>r.Top && box.Top<r.Bottom+gap)return false;
        }
        return true;
    }
    internal static Rect LooseBounds(Rect area,double dpi,Location center,IList<Rect> obstacles){
        if(area.IsEmpty||center==null||!(dpi>0))return Rect.Empty;
        double w=Math.Round(LooseWidth*dpi),h=Math.Round(LooseHeight*dpi);
        double gap=GridGap(dpi);
        double px=area.Left+area.Width*center.X-w/2;
        double py=area.Top+area.Height*center.Y-h/2;
        Rect best=Rect.Empty;
        double distance=double.PositiveInfinity;
        for(double y=Math.Ceiling(area.Top+gap);y+h+gap<=area.Bottom;y+=h+gap){
            double dy=(y-py)*(y-py);
            if(dy>=distance)continue;
            for(double x=Math.Ceiling(area.Left+gap);x+w+gap<=area.Right;x+=w+gap){
                double d=dy+(x-px)*(x-px);
                if(d>=distance)continue;
                var box=new Rect(x,y,w,h);
                if(!Available(box,gap,obstacles))continue;
                distance=d;best=box;
            }
        }
        return best;
    }

    internal void RefreshLoose(){
        var shown=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        if(ShowLoose && host!=IntPtr.Zero && P.Loose.Count>0){
            var items=Data.Items.Where(i=>P.Loose.ContainsKey(i.PathName))
                .ToDictionary(i=>i.PathName,StringComparer.OrdinalIgnoreCase);
            var occupied=Blocks().ToList();
            // Give already-visible files priority over newly added files from a batch.
            bool changed=false;
            foreach(var pair in P.Loose.OrderByDescending(p=>looseIcons.ContainsKey(p.Key)).ToArray()){
                Item item;
                if(pair.Value==null||!items.TryGetValue(pair.Key,out item))continue;
                Rect box=LooseBounds(work,scale,pair.Value,occupied);
                // Every loose icon has the same footprint. A failed exhaustive
                // search also rules out all remaining items for this layout.
                if(box.IsEmpty)break;
                Surface icon;
                if(looseIcons.TryGetValue(pair.Key,out icon)&&(!icon.Alive||icon.DesktopRoot!=host)){
                    icon.Dispose();looseIcons.Remove(pair.Key);icon=null;
                }
                if(icon==null){
                    icon=new Surface(host,"Loose");
                    looseIcons.Add(pair.Key,icon);
                }
                var old=icon.Content?.Tag as Item;
                if(old==null||old.Stamp!=item.Stamp||old.PathName!=item.PathName||old.Folder!=item.Folder){
                    icon.Show(LooseContent(item),box);
                    LooseInput(icon,item);
                }else if(box!=icon.Bounds)icon.Position(box,true);
                occupied.Add(icon.Bounds);
                shown.Add(pair.Key);
                // Persist the resolved cell, including older free-form locations and
                // simultaneous arrivals. Refreshes and restarts cannot reshuffle them.
                if(Strips)continue;
                var pinned=CellLocation(box);
                if(Math.Abs(pair.Value.X-pinned.X)>1e-8||Math.Abs(pair.Value.Y-pinned.Y)>1e-8){
                    if(arranging!=null)arranging.Relocated[pair.Key]=Tuple.Create(pair.Value,pinned);
                    P.Loose[pair.Key]=pinned;
                    changed=true;
                }
            }
            if(changed&&!prefs.Write(P))Note(prefs.Warning);
        }
        foreach(var key in looseIcons.Keys.Where(k=>!shown.Contains(k)).ToArray()){
            looseIcons[key].Dispose();
            looseIcons.Remove(key);
        }
        PaintPicks();
    }
 }
}
