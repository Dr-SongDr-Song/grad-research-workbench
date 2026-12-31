using System;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Automation;

namespace DeskStacks {
 public partial class Panel {
    const string tileInk="#0A1F30";
    Border TileGlass(double radius){
        return new Border{CornerRadius=new CornerRadius(radius),BorderThickness=new Thickness(0),
            Background=Brushes.Transparent,SnapsToDevicePixels=true,UseLayoutRounding=true};
    }
    FrameworkElement TileTools(double room){
        var frame=TileGlass(18);
        bool compact=room<285,undo=CanUndoTile&&room>=225;
        double tool=Clamp(room*.105,28,46);
        double stack=compact?0:room>=340?54:44;
        var g=Columns(18,0,undo?tool:0,stack,tool,tool,tool);g.Margin=new Thickness(4,0,6,0);
        // Columns(0) is a flexible column, so explicitly collapse absent tools.
        if(!undo)g.ColumnDefinitions[2].Width=new GridLength(0);
        if(compact)g.ColumnDefinitions[3].Width=new GridLength(0);
        var grip=BoardLine("M7,4 h.1 M13,4 h.1 M7,10 h.1 M13,10 h.1 M7,16 h.1 M13,16 h.1","#8052677B",2.4);
        grip.Cursor=P.TileLocked?Cursors.Arrow:Cursors.SizeAll;
        Add(g,grip,0);
        double available=room-30-stack-tool*(undo?4:3);
        var arrange=AutoTileButton(available>=122?17:available>=88?15:13,room>=340?44:35,available>=111);
        arrange.Margin=new Thickness(2,0,5,0);Add(g,arrange,1);
        if(undo){
            var back=BoardButton(BoardLine("M7,3.5 L2,8 7,12.5 M3,8 H11 Q18,8 18,16.5",boardBlue,1.85),"撤销平铺",tool,38);
            back.Click+=(s,e)=>UndoTile();Add(g,back,2);
        }
        if(!compact){
            var toggle=BoardButton(T("叠放",room>=340?15:13,tileInk,true),"切换到右侧叠放",stack,38);
            toggle.Click+=(s,e)=>SwitchTiles();Add(g,toggle,3);
        }
        var find=BoardButton(BoardLine(lensPath),"搜索和管理",tool,38);
        find.Click+=(s,e)=>ShowPanel();Add(g,find,4);
        var fold=BoardButton(BoardLine(AllFolded?"M4,4 L10,9 16,4 M4,11 L10,16 16,11":
            "M4,9 L10,4 16,9 M4,16 L10,11 16,16"),AllFolded?"展开所有分区":"收起所有分区",tool,38);
        fold.Click+=(s,e)=>ToggleAll();Add(g,fold,5);
        var more=BoardButton(BoardLine("M4,10 H4.1 M10,10 H10.1 M16,10 H16.1",tileInk,3),"分区设置与退出",tool,38);
        more.Click+=(s,e)=>{
            var m=BoardMenu(null);m.PlacementTarget=more;m.Placement=PlacementMode.Top;m.IsOpen=true;
        };
        Add(g,more,6);
        frame.Child=GlassHost(g,GlassRadius,GlassT,false,0);LabelFor(frame,"分区工具");return frame;
    }

    Button TileFile(Item item,Size cell){
        double width=cell.Width,height=cell.Height;
        double ratio=P.CardPercent/135d;
        double font=Clamp(Math.Floor(Math.Min(width*.142,height*.14)),11,15);
        const int lines=2;
        double textHeight=lines*Math.Ceiling(font*1.36);
        double icon=Math.Min(56,height-textHeight-15)*ratio;
        string label=item.Label;
        // Keep extensions and the distinguishing ends of long, similar names.
        int chars=Math.Max(6,(int)((width-11)/font*lines));
        if(label.Length>chars+3){
            var info=new System.Globalization.StringInfo(label);
            int tail=Math.Min(chars-3,Math.Max(4,chars/2));
            if(info.LengthInTextElements>chars+3)
                label=info.SubstringByTextElements(0,chars-tail-1)+"…"+info.SubstringByTextElements(info.LengthInTextElements-tail);
        }
        var body=new StackPanel{VerticalAlignment=VerticalAlignment.Center,IsHitTestVisible=false};
        body.Children.Add(FileIcon(item,Math.Round(icon)));
        var name=T(label,font,tileInk);
        Legible(name);
        name.TextWrapping=TextWrapping.Wrap;
        name.TextAlignment=TextAlignment.Center;
        name.LineStackingStrategy=LineStackingStrategy.BlockLineHeight;
        name.LineHeight=Math.Ceiling(font*1.36);
        name.Height=name.LineHeight*lines;
        name.Margin=new Thickness(1,Math.Min(6,height*.05),1,0);
        body.Children.Add(name);
        var button=new Button{Style=(Style)W.FindResource(typeof(Button)),Padding=new Thickness(2,1,2,1),
            Margin=new Thickness(1),Focusable=false,Background=Brushes.Transparent,Tag=item,
            Content=body,ClipToBounds=true,HorizontalContentAlignment=HorizontalAlignment.Stretch,
            VerticalContentAlignment=VerticalAlignment.Center};
        FolderReceiver(button,item);LabelFor(button,item.Name);TitleTip(button,item.Hint+"\n双击打开，可拖到其他应用"+(ShowLoose?"，拖到左侧可单独显示":""));
        return button;
    }
    FrameworkElement TilePanel(SectionData sec,Rect bounds,bool folded,out int pages,Surface owner=null){
        double w=bounds.Width/scale,h=bounds.Height/scale;
        bool compact=w<320;
        var frame=TileGlass(GlassRadius);
        LabelFor(frame,sec.Title);AutomationProperties.SetAutomationId(frame,sec.Key);
        var root=new Grid();
        root.RowDefinitions.Add(new RowDefinition{Height=new GridLength(Math.Min(h-2,TileHeader(scale)/scale))});
        root.RowDefinitions.Add(new RowDefinition{Height=new GridLength(1,GridUnitType.Star)});
        Size pitch=FilePitch(work,scale);
        int cols=Math.Max(1,(int)Math.Floor((w-22)/pitch.Width));
        int rowsN=Math.Max(1,(sec.Files.Count+cols-1)/cols);
        pages=1;
        double folderSize=compact?25:w>=460?39:34;
        var head=Columns(folderSize,0,-1,30);
        head.Margin=new Thickness(compact?9:14,0,compact?5:10,0);
        head.Background=Brushes.Transparent;
        head.Cursor=P.TileLocked?Cursors.Hand:Cursors.SizeAll;
        Add(head,FolderMark(sec.Tone,folderSize,sec.Fav),0);
        var title=T(sec.Title,compact?14:w>=460?21:18,tileInk,true);
        Legible(title);
        title.Margin=new Thickness(compact?5:8,0,5,0);
        var heading=new DockPanel{LastChildFill=false};
        var badge=new Border{CornerRadius=new CornerRadius(13),Background=Ink("#99FFFFFF"),MinWidth=compact?23:28,
            Height=compact?20:25,Padding=new Thickness(6,0,6,0),VerticalAlignment=VerticalAlignment.Center};
        var count=T(sec.Files.Count.ToString(),compact?12:14,"#1F3E57",true);
        Legible(count);
        count.FontFamily=new FontFamily("Segoe UI");count.HorizontalAlignment=HorizontalAlignment.Center;
        badge.Child=count;
        // Use a measured title so its badge follows short names, even when
        // the containing column expands. Narrow groups keep the whole title tip.
        title.MaxWidth=Math.Max(32,w-folderSize-(compact?92:122));
        heading.Children.Add(title);
        heading.Children.Add(badge);
        Add(head,heading,1);
        string hint=sec.Title+"  ·  "+sec.Files.Count+" 项\n单击"+(folded?"展开":"收起")+(P.TileLocked?"":"，按住标题移动")+"，右键设置";
        TitleTip(heading,hint);
        var fold=BoardButton(BoardLine(folded?"M4,7 L10,13 16,7":"M4,12.5 L10,6.5 16,12.5",boardSecondary,1.8),
            folded?"展开分区":"收起分区",29,29);
        fold.Cursor=Cursors.Hand;fold.Click+=(s,e)=>ToggleGroup(sec.Key);
        Add(head,fold,3);
        root.Children.Add(head);frame.Child=GlassHost(root,GlassRadius,GlassT,false,0);
        if(sec.Files.Count>0){
            var grid=new UniformGrid{Columns=cols,Rows=rowsN,Margin=new Thickness(9,0,9,10),
                HorizontalAlignment=HorizontalAlignment.Left,VerticalAlignment=VerticalAlignment.Top,
                Width=cols*pitch.Width,Height=rowsN*pitch.Height,ClipToBounds=true};
            foreach(var item in sec.Files)
                grid.Children.Add(TileFile(item,pitch));
            var viewport=FileViewport(sec,grid,owner);
            Grid.SetRow(viewport,1);root.Children.Add(viewport);
        }else{
            var msg=T(sec.Fav?"拖入文件或选择星标":"暂无文件",13,boardSecondary);
            msg.HorizontalAlignment=HorizontalAlignment.Center;
            if(sec.Fav){
                var pick=BoardButton(msg,"选择本周文件",double.NaN,34);
                pick.Click+=(s,e)=>{ShowPanel();if(!SheetOpen){query.Clear();ShowGroup("@stars");}};
                Grid.SetRow(pick,1);root.Children.Add(pick);
            }else{Grid.SetRow(msg,1);root.Children.Add(msg);}
        }
        if(!P.TileLocked){
            var grip=new Grid{Background=Brushes.Transparent,Width=23,Height=23,HorizontalAlignment=HorizontalAlignment.Right,
                VerticalAlignment=VerticalAlignment.Bottom,Cursor=Cursors.SizeNWSE};
            grip.Children.Add(BoardLine("M4,14 L14,4 M10,15 L15,10","#87506A80",1.5));
            Grid.SetRow(grip,1);root.Children.Add(grip);
            TitleTip(grip,"拖动调整大小");
        }
        if(owner!=null){
            owner.SetFold=closed=>{
                root.RowDefinitions[0].Height=new GridLength(TileHeader(scale)/scale-(closed?2:0));
                frame.CornerRadius=new CornerRadius(closed?15:19);
                fold.Content=BoardLine(closed?"M4,7 L10,13 16,7":"M4,12.5 L10,6.5 16,12.5",boardSecondary,1.8);
                var action=closed?"展开分区":"收起分区";
                LabelFor(fold,action);TitleTip(fold,action);
                TitleTip(heading,sec.Title+"  ·  "+sec.Files.Count+" 项\n单击"+action+(P.TileLocked?"":"，按住标题移动")+"，右键设置");
                foreach(UIElement element in root.Children)if(Grid.GetRow(element)==1)
                    element.Visibility=closed?Visibility.Hidden:Visibility.Visible;
                if(!closed&&owner.Viewport!=null&&tilePages.TryGetValue(sec.Key,out int position))
                    owner.Viewport.ScrollToVerticalOffset(position);
            };
            if(folded)owner.SetFold(true);
        }
        return frame;
    }
 }
}

namespace DeskStacks {
 public partial class Panel {
    bool Strips=>P.DesktopOnly&&P.Curtains;
    bool AnyFolded=>groups.Any(g=>!g.Tools&&TileFolded(P,g.Key));
    void UseStrips(){
        if(dragging)return;
        Collapse();P.Curtains=true;tilePages.Clear();
        if(!P.DesktopOnly)SetDesktopMode(true);
        Commit();
    }
    void SetStrip(string key,bool folded){
        var id=TileKey(P,key);
        if(folded){if(!P.FoldedStrips.Contains(id))P.FoldedStrips.Add(id);}
        else P.FoldedStrips.Remove(id);
    }
    Action updateStripButton;
    Button StripToggle(){
        var text=AnyFolded?"一键展开":"一键收起";
        var label=T(text,13,"#FFFFFF",true);
        var b=BoardButton(label,text,double.NaN,32);
        updateStripButton=()=>{
            label.Text=AnyFolded?"一键展开":"一键收起";
            LabelFor(b,label.Text);TitleTip(b,label.Text);
        };
        b.Background=Ink("#107BF2");b.Click+=(s,e)=>ToggleAll();return b;
    }
    System.Collections.Generic.Dictionary<string,Rect> StripBoxes(){
        var boxes=new System.Collections.Generic.Dictionary<string,Rect>();
        double gap=Math.Round(5*scale),x=work.Left+gap,y=work.Top+gap;
        int n=groups.Count-1;
        double available=work.Width-gap;
        // Keep enough space for the five controls even on narrow displays.
        double first=Math.Round(Math.Min(available,Math.Max(available/n,Math.Min(228*scale+gap,available*.21))));
        double step=(available-first)/Math.Max(1,n-1);
        int i=0;
        foreach(var g in groups.Where(a=>!a.Tools)){
            double left=i==0?0:first+Math.Round((i-1)*step);
            double right=first+Math.Round(i*step);
            boxes[g.Key]=new Rect(x+left,y,Math.Max(1,right-left-gap),TileFolded(P,g.Key)?TileHeader(scale):StripHeight());
            i++;
        }
        boxes["bar"]=StripBar(boxes["star"]);
        return boxes;
    }
    Rect StripBar(Rect star)=>new Rect(star.Left,star.Bottom+Math.Round(5*scale),star.Width,TileHeader(scale));
    double StripHeight()=>HeightCap(P,work);
    // Keep the header outside the scrollable viewport. The native surface
    // forwards wheel input, so scrolling never replaces controls or icons.
    FrameworkElement FileViewport(SectionData sec,FrameworkElement content,Surface owner){
        var hostGrid=new Grid{ClipToBounds=true};
        var viewer=new ScrollViewer{Content=content,VerticalScrollBarVisibility=ScrollBarVisibility.Hidden,
            HorizontalScrollBarVisibility=ScrollBarVisibility.Disabled,CanContentScroll=false,Focusable=false,
            Padding=new Thickness(0),BorderThickness=new Thickness(0),Background=Brushes.Transparent};
        hostGrid.Children.Add(viewer);
        var thumb=new Border{Width=3,CornerRadius=new CornerRadius(2),Background=Ink("#80486380"),
            HorizontalAlignment=HorizontalAlignment.Right,VerticalAlignment=VerticalAlignment.Top,
            Visibility=Visibility.Collapsed,IsHitTestVisible=false};
        hostGrid.Children.Add(thumb);
        if(owner!=null)owner.Viewport=viewer;
        tilePages.TryGetValue(sec.Key,out int saved);
        if(saved>0)viewer.ScrollToVerticalOffset(saved);
        viewer.ScrollChanged+=(sender,e)=>{
            if(owner!=null&&owner.Viewport!=viewer)return;
            double track=viewer.ViewportHeight;
            if(track<1)return;
            thumb.Visibility=V(viewer.ScrollableHeight>0);
            if(viewer.ScrollableHeight<=0)return;
            thumb.Height=Math.Min(track,Math.Max(14,track*track/viewer.ExtentHeight));
            thumb.Margin=new Thickness(0,(track-thumb.Height)*viewer.VerticalOffset/viewer.ScrollableHeight,2,0);
        };
        return hostGrid;
    }
    // The viewport and the wheel use the same whole-row pitch. Round on the
    // physical pixel grid so fractional scaling does not accumulate drift.
    int StripRows(){
        var room=(StripHeight()-TileHeader(scale))/scale-10;
        return Math.Max(1,(int)Math.Min(Math.Floor(room/40),Math.Round(room/42)));
    }
    double StripRowHeight(){
        var pixels=StripHeight()-TileHeader(scale)-Math.Ceiling(10*scale);
        return Math.Max(Math.Ceiling(40*scale),Math.Floor(pixels/StripRows()))/scale;
    }
    TextBlock StripName(string full,double size,double available){
        var name=T(full,size,tileInk);
        name.Tag=FileInkTag;
        name.FontFamily=W.FontFamily;
        name.LineHeight=Math.Ceiling(size*1.34);
        name.LineStackingStrategy=LineStackingStrategy.BlockLineHeight;
        name.TextWrapping=TextWrapping.Wrap;
        name.TextTrimming=TextTrimming.None;
        double limit=Math.Max(8,Math.Floor(available)-2);
        name.Measure(new Size(limit,double.PositiveInfinity));
        if(name.DesiredSize.Height>name.LineHeight*2+.5){
            // Measure actual glyphs, retaining both the prefix and the true
            // suffix (including .lnk/.exe) instead of guessing a CJK length.
            var info=new System.Globalization.StringInfo(full);
            int length=info.LengthInTextElements;
            name.TextWrapping=TextWrapping.NoWrap;
            int Fit(bool tail,int max){
                int lo=0,hi=max;
                while(lo<hi){
                    int n=(lo+hi+1)/2;
                    name.Text=tail?"…"+info.SubstringByTextElements(length-n):info.SubstringByTextElements(0,n);
                    name.Measure(new Size(double.PositiveInfinity,double.PositiveInfinity));
                    if(name.DesiredSize.Width<=limit)lo=n;else hi=n-1;
                }
                return lo;
            }
            int first=Fit(false,length),last=Fit(true,length-first);
            string prefix=first>0?info.SubstringByTextElements(0,first):"";
            string suffix=last>0?info.SubstringByTextElements(length-last):"";
            name.Text=prefix+"\n"+(first+last<length?"…":"")+suffix;
        }
        name.MaxHeight=name.LineHeight*2;
        name.TextTrimming=TextTrimming.CharacterEllipsis;
        Legible(name);
        return name;
    }
    FrameworkElement StripView(SectionData sec,Surface surface,bool folded,out int pages){
        var rect=surface.Bounds;
        double width=rect.Width/scale,head=TileHeader(scale)/scale;
        var frame=TileGlass(13);
        LabelFor(frame,sec.Title);AutomationProperties.SetAutomationId(frame,sec.Key);
        var stack=new StackPanel();
        var host=new Grid();host.Children.Add(stack);AddGlassLayers(host,GlassRadius,GlassT,false,0);frame.Child=host;
        bool small=width<185,tiny=width<130;
        double mark=tiny?-1:small?21:26,pad=small?6:10;
        var header=Columns(mark,0,-1,20);
        header.Height=head;header.Margin=new Thickness(pad,0,pad-2,0);
        header.Background=Brushes.Transparent;
        if(!tiny)Add(header,FolderMark(sec.Tone,mark,sec.Fav),0);
        var title=T(sec.Title,small?12:width<203?14:15,tileInk,true);
        Legible(title);title.Margin=new Thickness(tiny?0:small?4:7,0,4,0);Add(header,title,1);
        var count=T(sec.Files.Count.ToString(),small?11:12,boardSecondary,true);
        count.FontFamily=new FontFamily("Segoe UI");count.HorizontalAlignment=HorizontalAlignment.Center;
        Add(header,new Border{Background=Ink("#87FFFFFF"),CornerRadius=new CornerRadius(10),
            MinWidth=small?18:24,Height=small?17:20,Padding=new Thickness(small?4:6,0,small?4:6,0),
            VerticalAlignment=VerticalAlignment.Center,Margin=new Thickness(0,0,small?0:4,0),Child=count},2);
        var arrow=BoardLine("M5.5,12 L10,7.5 14.5,12",boardSecondary,1.5);
        arrow.RenderTransformOrigin=new Point(.5,.5);
        Add(header,arrow,3);
        stack.Children.Add(header);TitleTip(header,sec.Title+" · "+sec.Files.Count+" 项");
        pages=1;
        var list=new StackPanel{Margin=new Thickness(0,0,4,0)};
        double pitch=StripRowHeight();
        if(sec.Files.Count==0){
            var empty=BoardButton(T(sec.Fav?"选择文件":"暂无文件",12,tileInk),"管理分区",double.NaN,40);
            empty.Click+=(s,e)=>{ShowPanel();if(sec.Fav&&!SheetOpen){query.Clear();ShowGroup("@stars");}};
            list.Children.Add(empty);
        }
        foreach(var item in sec.Files){
            double icon=tiny?16:small?20:24,gap=small?4:7;
            var line=Columns(icon,0);
            Add(line,FileIcon(item,icon),0);
            var name=StripName(item.Name,tiny?11:small?12:13,width-2*pad-4-icon-gap);
            name.Margin=new Thickness(gap,0,0,0);Add(line,name,1);
            var b=BoardButton(line,item.Hint,double.NaN,pitch);
            LabelFor(b,item.Name);b.Padding=new Thickness(pad/2,0,pad/2,0);
            b.Tag=item;b.HorizontalContentAlignment=HorizontalAlignment.Stretch;
            FolderReceiver(b,item);list.Children.Add(b);
        }
        var body=FileViewport(sec,list,surface);
        body.Height=Math.Max(1,Math.Min(StripHeight()/scale-head-8,pitch*StripRows()));
        body.Margin=new Thickness(pad/2,1,pad/2,0);
        stack.Children.Add(body);
        surface.SetFold=closed=>{
            arrow.RenderTransform=closed?new RotateTransform(180):Transform.Identity;
            body.Visibility=closed?Visibility.Hidden:Visibility.Visible;
        };
        surface.SetFold(folded);
        return frame;
    }
 }
}
