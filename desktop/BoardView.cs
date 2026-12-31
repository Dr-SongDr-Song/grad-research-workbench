using System;
using System.Linq;
using System.Globalization;
using System.Collections.Generic;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Automation;
using Shapes=System.Windows.Shapes;
namespace DeskStacks {
 public partial class Panel {
    const string boardInk="#0B1B29", boardSecondary="#24384A", boardBlue="#0061C9";
    // Floating cards may sit above dark text or a bright page. Use a solid
    // glass tint so the application underneath cannot show through labels.
    Brush CardTint(bool selected,bool hover,bool drawerPanel,int band){
        var art=new DrawingGroup();
        using(var dc=art.Open()){
            var ramp=new LinearGradientBrush{StartPoint=new Point(0,0),EndPoint=new Point(.05,1)};
            void Stop(string hex,double at){ramp.GradientStops.Add(new GradientStop(((SolidColorBrush)Ink(hex)).Color,at));}
            if(selected){
                Stop("#349BFF",0);Stop("#187EF6",.45);Stop("#0662D9",1);
            }else if(drawerPanel){
                Stop("#F2F8FF",0);Stop("#F4F7FE",.45);Stop("#D8E6FC",1);
            }else{
                Stop(hover?"#E6F2FF":band==0?"#C7DCF9":"#BECDF5",0);
                Stop(hover?"#F4FAFF":band==0?"#E0ECFE":"#DCE3FA",.36);
                Stop(hover?"#E7F4FF":band==0?"#D6E5FC":"#D4DEF7",.69);
                Stop(hover?"#CBE1FF":band==0?"#B0CCF2":"#B1C3EE",1);
            }
            dc.DrawRectangle(ramp,null,new Rect(0,0,235,58));
            if(!selected&&!drawerPanel){
                var gloss=Geometry.Parse(band==0
                    ?"M106,0 H235 V58 H178 Q149,19 106,0 Z"
                    :"M0,0 H235 V16 Q178,11 127,33 Q91,47 0,58 Z");
                dc.DrawGeometry(Ink("#18FFFFFF"),null,gloss);
            }
        }
        var brush=new DrawingBrush(art){Stretch=Stretch.Fill};
        brush.Freeze();return brush;
    }
    Border GlassBox(double transparency,double radius=20,bool highlight=false){
        var border=new Border{
            CornerRadius=new CornerRadius(radius),BorderThickness=new Thickness(0),
            Background=Brushes.Transparent,SnapsToDevicePixels=true,UseLayoutRounding=true
        };
        TextElementFont(border);TextOptions.SetTextFormattingMode(border,TextFormattingMode.Display);
        return border;
    }
    void TextElementFont(DependencyObject o){System.Windows.Documents.TextElement.SetFontFamily(o,W.FontFamily);}
    void TitleTip(FrameworkElement fe,string text){
        var t=T(text,12);t.FontFamily=W.FontFamily;t.TextWrapping=TextWrapping.Wrap;t.MaxWidth=500;t.LineHeight=20;
        fe.ToolTip=new ToolTip{Content=t,Style=(Style)W.FindResource(typeof(ToolTip))};
        ToolTipService.SetInitialShowDelay(fe,620);ToolTipService.SetShowDuration(fe,10000);
    }
    Button BoardButton(object content,string caption,double width=30,double height=30){
        var b=new Button{Style=(Style)W.FindResource(typeof(Button)),Width=width,Height=height,
            Padding=new Thickness(0),Content=content,Focusable=false,Background=Brushes.Transparent};
        TextElementFont(b);LabelFor(b,caption);TitleTip(b,caption);return b;
    }
    readonly Dictionary<string,DrawingImage> folderArt=new Dictionary<string,DrawingImage>();
    FrameworkElement FolderMark(string tone,double size,bool favorite=false){
        string id=favorite?"favorite":tone;
        DrawingImage source;
        if(!folderArt.TryGetValue(id,out source)){
            var baseColor=((SolidColorBrush)Ink(favorite?"#F5A425":tone)).Color;
            Color Tint(double light){
                byte Channel(byte v)=>(byte)Math.Round(v*(1-Math.Abs(light))+255*Math.Max(0,light));
                return Color.FromRgb(Channel(baseColor.R),Channel(baseColor.G),Channel(baseColor.B));
            }
            var drawing=new DrawingGroup();
            using(var dc=drawing.Open()){
                dc.DrawRectangle(Brushes.Transparent,null,new Rect(0,0,40,40));
                dc.DrawRoundedRectangle(Ink("#1821334D"),null,new Rect(2.6,11,34.8,24.7),4,4);
                dc.DrawRoundedRectangle(Ink("#2021334D"),null,new Rect(3.5,12,33,23),3.4,3.4);
                var back=Geometry.Parse("M2,9 Q2,5.5 5.5,5.5 H14 Q15.8,5.5 17.3,7 L18.5,8.2 Q19.4,9.2 21.2,9.2 H34.5 Q38,9.2 38,12.7 V30 Q38,34 34,34 H6 Q2,34 2,30 Z");
                dc.DrawGeometry(new LinearGradientBrush(Tint(-.12),Tint(-.29),90),null,back);
                dc.DrawRoundedRectangle(Ink("#C9F7FAFF"),null,new Rect(5,10.9,30,10),1.5,1.5);
                dc.DrawRoundedRectangle(Ink("#32FFFFFF"),null,new Rect(3.7,12,32.6,10),2,2);
                dc.DrawRoundedRectangle(Brushes.White,null,new Rect(4,12.2,32,10),2,2);
                var face=Geometry.Parse("M1,17.2 Q.8,13.8 4.4,13.8 H35.6 Q39.2,13.8 39,17.2 L37.7,30.8 Q37.4,34.4 33.7,34.4 H6.3 Q2.6,34.4 2.3,30.8 Z");
                dc.DrawGeometry(new LinearGradientBrush(Tint(.51),Tint(0),90),new Pen(Ink("#2E264363"),.55),face);
                dc.DrawGeometry(null,new Pen(Ink("#78FFFFFF"),.88),Geometry.Parse("M1.6,17 Q1.5,14.3 4.6,14.3 H35.4 Q38.5,14.3 38.4,17"));
                if(favorite){
                    dc.DrawGeometry(Brushes.White,new Pen(Ink("#32AE6007"),.6),
                        Geometry.Parse("M20,16.4 L22.25,21.1 27.5,21.9 23.6,25.5 24.5,30.6 20,28.1 15.5,30.6 16.4,25.5 12.5,21.9 17.75,21.1 Z"));
                }
            }
            source=new DrawingImage(drawing);source.Freeze();folderArt.Add(id,source);
        }
        return new Image{Width=size,Height=size,Source=source,VerticalAlignment=VerticalAlignment.Center,HorizontalAlignment=HorizontalAlignment.Center};
    }
    Shapes.Path BoardLine(string path,string tone=boardInk,double stroke=1.6){
        return new Shapes.Path{Data=Geometry.Parse(path),Width=20,Height=20,Stroke=Ink(tone),StrokeThickness=stroke,
            StrokeStartLineCap=PenLineCap.Round,StrokeLineJoin=PenLineJoin.Round,StrokeEndLineCap=PenLineCap.Round,
            HorizontalAlignment=HorizontalAlignment.Center,VerticalAlignment=VerticalAlignment.Center};
    }
    const string lensPath="M13.4,8.4 A5.5,5.5 0 1 1 2.4,8.4 A5.5,5.5 0 1 1 13.4,8.4 M12.1,12.5 L17.3,17.7";
    FrameworkElement ScaleCard(Border frame){
        if(cardFactor==1)return frame;
        // Layout the vector content at the new scale, leaving desktop coordinates
        // and the file drawer's own input and sizing unchanged.
        frame.LayoutTransform=new ScaleTransform(cardFactor,cardFactor);
        return new Grid{Children={frame}};
    }
    FrameworkElement CreateHeader(SectionData sec,Surface surface){
        bool active=opened==sec.Key;
        double trans=GlassT; var frame=GlassBox(trans,GlassRadius,active);frame.Cursor=Cursors.Hand;
        int band=groups.IndexOf(sec)<4?0:1;
        if(!P.DesktopOnly){frame.Background=CardTint(active,false,false,band);frame.BorderBrush=Ink(active?"#B6D7FD":"#E9F2FF");frame.BorderThickness=new Thickness(1);}
        if(!P.DesktopOnly)frame.Background=CardTint(active,false,false,band);
        var g=Columns(36,0,-1,20);g.Margin=new Thickness(12,0,8,0);
        Add(g,FolderMark(sec.Tone,36,sec.Fav),0);
        var name=T(sec.Title,sec.Title.Length>6?13:14,active?"#FFFFFF":boardInk,true);
        Legible(name);name.Margin=new Thickness(8,0,3,0);Add(g,name,1);
        var count=T(sec.Files.Count.ToString(),12.5,active?"#FFFFFF":boardSecondary,true);
        Legible(count);count.FontFamily=new FontFamily("Segoe UI");count.HorizontalAlignment=HorizontalAlignment.Center;
        var badge=new Border{MinWidth=23,Height=20,Padding=new Thickness(6,0,6,0),CornerRadius=new CornerRadius(10),
            Background=Ink(active?"#3FFFFFFF":"#65FFFFFF"),VerticalAlignment=VerticalAlignment.Center,
            Child=count,Margin=new Thickness(0,0,3,0)};
        Add(g,badge,2);
        var cue=BoardLine(active?"M5.7,12.1 L10,7.8 14.3,12.1":"M5.7,7.8 L10,12.1 14.3,7.8",active?"#FFFFFF":boardSecondary,1.65);
        Add(g,cue,3);frame.Child=P.DesktopOnly?GlassHost(g,GlassRadius,trans,active):g;
        var original=frame.Background;var outline=frame.BorderBrush;
        if(!P.DesktopOnly){
            frame.MouseEnter+=(s,e)=>{if(!active)frame.Background=CardTint(false,true,false,band);frame.BorderBrush=Ink("#F8FFFFFF");};
            frame.MouseLeave+=(s,e)=>{frame.Background=original;frame.BorderBrush=outline;};
        }
        LabelFor(frame,sec.Title+" "+(active?"收起":"展开"));AutomationProperties.SetAutomationId(frame,sec.Key);
        TitleTip(frame,sec.Title+"   ·   "+sec.Files.Count+" 项\n单击"+(active?"收起":"展开")+(P.Locked?"":"，拖动调整位置")+"，右键设置");
        frame.ContextMenu=BoardMenu(sec);
        DragHandler(frame,sec,surface,()=>ToggleGroup(sec.Key));
        return ScaleCard(frame);
    }
    Button AutoTileButton(double font,double height,bool withIcon){
        var content=new StackPanel{Orientation=Orientation.Horizontal};
        if(withIcon){
            var grid=BoardLine("M2,2 H8 V8 H2 Z M12,2 H18 V8 H12 Z M2,12 H8 V18 H2 Z M12,12 H18 V18 H12 Z","#FFFFFF",1.7);
            grid.Margin=new Thickness(0,0,5,0);content.Children.Add(grid);
        }
        content.Children.Add(T("一键平铺",font,"#FFFFFF",true));
        var b=BoardButton(content,"一键平铺",double.NaN,height);
        b.Background=new LinearGradientBrush(Color.FromRgb(23,129,244),Color.FromRgb(0,97,212),90);
        b.Cursor=Cursors.Hand;
        AutomationProperties.SetAutomationId(b,"AutoTile");
        TitleTip(b,"按文件数量调整各分区大小并平铺，左侧留给临时文件");
        b.Click+=(s,e)=>AutoTile();
        return b;
    }
    FrameworkElement CreateToolbar(SectionData sec,Surface srf){
        double trans=GlassT; var root=GlassBox(trans,GlassRadius);
        if(!P.DesktopOnly){root.Background=CardTint(false,false,true,1);root.BorderThickness=new Thickness(1);root.BorderBrush=Ink("#E9F2FF");}
        bool narrow=P.DesktopOnly&&scale>0&&work.Width/scale<1450;
        var g=!P.DesktopOnly?Columns(20,0,8,34,34,34):
            narrow?Columns(12,53,0,24,24,24):Columns(15,57,0,27,27,27);
        g.Margin=new Thickness(P.DesktopOnly?3:5,0,P.DesktopOnly?3:6,0);
        DragHandler(root,sec,srf,null);
        var mode=new StackPanel{Orientation=Orientation.Horizontal};
        mode.Children.Add(T(P.ByType?"按类型":"按项目",P.DesktopOnly?12:13,boardInk,true));
        var cue=BoardLine("M7,7.7 L10,4.7 13,7.7 M7,12.3 L10,15.3 13,12.3",boardSecondary,1.4);
        if(P.DesktopOnly)cue.Margin=new Thickness(-2,0,-3,0);
        mode.Children.Add(cue);
        var tab=BoardButton(mode,P.ByType?"切换到按项目":"切换到按类型",double.NaN);
        tab.Click+=(s,e)=>Later(SwitchBoard);Add(g,tab,1);
        if(P.DesktopOnly){
            var arrange=Strips?StripToggle():AutoTileButton(12,29,false);arrange.Margin=new Thickness(2,0,3,0);
            Add(g,arrange,2);
        }else Add(g,new Border{Background=Ink("#35203047"),Width=1,Height=16,VerticalAlignment=VerticalAlignment.Center},2);
        double tool=P.DesktopOnly?(narrow?24:27):30;
        var search=BoardButton(BoardLine(lensPath),hooked?"搜索和管理  ·  Ctrl + Alt + J":"搜索和管理",tool);
        search.Click+=(s,e)=>Later(ShowPanel);Add(g,search,3);
        var all=BoardButton(BoardLine("M4,9 L10,3.8 16,9 M4,16 L10,10.8 16,16"),"收起展开的分区",tool);
        all.Click+=(s,e)=>Later(Strips?(Action)(()=>SetAllTiles(true)):Collapse);Add(g,all,4);
        var more=BoardButton(BoardLine("M4,10 H4.1 M10,10 H10.1 M16,10 H16.1",boardInk,3),"分区设置与退出",tool);
        more.Click+=(s,e)=>{var pop=BoardMenu(null);pop.PlacementTarget=more;pop.Placement=PlacementMode.Bottom;pop.IsOpen=true;};Add(g,more,5);
        root.ContextMenu=BoardMenu(null);
        FrameworkElement content;
        if(Strips&&srf!=null&&srf.Bounds.Width/scale<228){
            g.Width=222;g.Height=46;
            content=new Viewbox{Child=g,Stretch=Stretch.Uniform};
        }else content=g;
        root.Child=P.DesktopOnly?GlassHost(content,GlassRadius,trans,false,0):content;
        return ScaleCard(root);
    }
    ContextMenu BoardMenu(SectionData sec) {
        var menu=NewMenu();
        if(sec!=null){
            bool expanded=TileMode?!TileFolded(P,sec.Key):opened==sec.Key;
            menu.Items.Add(Menu(expanded?"收起分区":"展开分区",()=>Later(()=>ToggleGroup(sec.Key))));
            if(sec.Rule!=null)menu.Items.Add(Menu("编辑「"+sec.Title+"」",()=>Later(()=>{ShowPanel();if(!SheetOpen)EditRule(sec.Rule);})));
            menu.Items.Add(new Separator());
        }
        if(roots.Length>0)menu.Items.Add(Menu("新建桌面文件夹…",()=>Later(()=>RenameDialog(null,roots[0]))));
        if(TileMode){
            var height=Menu(Strips?"分区固定高度":"分区高度上限",null);
            foreach(bool half in new[]{false,true}){
                var choice=Menu(half?"半屏":"三分之一屏",()=>Later(()=>{
                    if(P.HalfScreen==half)return;
                    P.HalfScreen=half;plans.Clear();Commit();
                }));
                choice.IsChecked=P.HalfScreen==half;height.Items.Add(choice);
            }
            menu.Items.Add(height);
        }
        if(!Strips)menu.Items.Add(Menu("顶部卷帘",()=>Later(UseStrips)));
        if(P.DesktopOnly)menu.Items.Add(Menu("一键平铺",()=>Later(AutoTile)));
        if(CanUndoTile)menu.Items.Add(Menu("撤销平铺",()=>Later(UndoTile)));
        if(TileMode)menu.Items.Add(Menu((Strips?AnyFolded:AllFolded)?"展开所有分区":"收起所有分区",()=>Later(ToggleAll)));
        if(P.DesktopOnly&&(TileMode||CurrentTileKeys().Any()))
            menu.Items.Add(Menu(TileMode?"切换到右侧叠放":"继续上次平铺布局",()=>Later(SwitchTiles)));
        menu.Items.Add(P.DesktopOnly
            ?Menu("悬浮置顶显示",()=>Later(()=>SetDesktopMode(false)))
            :Menu("仅在桌面显示",()=>Later(()=>SetDesktopMode(true))));
        menu.Items.Add(Menu("搜索和管理"+(hooked?"     Ctrl+Alt+J":""),()=>Later(ShowPanel)));
        menu.Items.Add(Menu(P.ByType?"切换为按项目":"切换为按类型",()=>Later(SwitchBoard)));
        menu.Items.Add(Menu("新建项目分组…",()=>Later(()=>{ShowPanel();if(!SheetOpen){Select(0);EditRule(null);}})));
        var alpha=Menu("桌面模式透明度 · 0-100",null);
        int[] degree={100,90,80,70,60,50,42,40,30,20,10,0};
        foreach(int t in degree){
            int value=t;
            var o=Menu(value+"%"+(value==42?"    默认":""),()=>{P.GlassV2=value;P.SyncGlass();Commit();});
            o.IsChecked=GlassT==value;alpha.Items.Add(o);
        }
        var liquidMenu=Menu("液态玻璃",()=>{P.Liquid=!P.Liquid;Commit();});
        liquidMenu.IsChecked=P.Liquid;
        if(P.DesktopOnly){
            if(ShowLoose){
                var auto=Menu("新文件单独显示",()=>{P.AutoLoose=!P.AutoLoose;Commit();});
                auto.IsChecked=P.AutoLoose;
                menu.Items.Add(auto);
                if(P.Loose.Count!=0)menu.Items.Add(Menu("收回全部临时图标",()=>Later(ReturnAllLoose)));
            }
            var size=Menu(TileMode?"文件图标大小":"分区大小",null);
            foreach(int percent in new[]{100,120,135}){
                int choice=percent;
                var item=Menu((choice==100?"标准":choice==120?"大":"特大")+"    "+choice+"%",()=>{
                    if(P.CardPercent==choice)return;
                    P.CardPercent=choice;Commit();
                });
                item.IsChecked=P.CardPercent==choice;
                size.Items.Add(item);
            }
            menu.Items.Add(size);
            menu.Items.Add(liquidMenu);
            menu.Items.Add(EdgeMenu());
            menu.Items.Add(alpha);
        }
        if(TileMode){
            menu.Items.Add(Menu(P.TileLocked?"解锁移动和缩放":"锁定移动和缩放",()=>{P.TileLocked=!P.TileLocked;Commit();}));
        }else{
            menu.Items.Add(Menu(P.Locked?"解锁分区位置":"锁定分区位置",()=>{P.Locked=!P.Locked;Commit();}));
            menu.Items.Add(Menu("重新排列到右侧",()=>Later(ResetPositions)));
        }
        menu.Items.Add(new Separator());
        menu.Items.Add(Menu(clean.Owns?"恢复 Windows 图标":"清爽模式…",()=>Later(ToggleClean)));
        menu.Items.Add(Menu("打开桌面文件夹",()=>{if(roots.Length>0)OpenPath(roots[0],false);}));
        menu.Items.Add(Menu("打开回收站",OpenBin));
        menu.Items.Add(new Separator());
        menu.Items.Add(Menu("更换动态壁纸…",()=>Later(PickWallpaper))); menu.Items.Add(Menu("退出桌面叠放",()=>Later(QuitDesktop)));
        return menu;
    }
    internal static string CompactName(string name) {
        if(name==null)return "";
        var info=new StringInfo(name);
        if(info.LengthInTextElements<=16)return name;
        return info.SubstringByTextElements(0,7)+"…"+info.SubstringByTextElements(info.LengthInTextElements-8);
    }
    FrameworkElement Card(Item entry,TextBlock status,string fallback,bool pick) {
        var grid=Columns(0);grid.Margin=new Thickness(1,0,1,0);grid.Background=Brushes.Transparent;
        var body=new StackPanel{VerticalAlignment=VerticalAlignment.Center};
        body.Children.Add(FileIcon(entry,46));
        var label=T(CompactName(entry.Label),12,boardInk);
        label.TextAlignment=TextAlignment.Center;label.Margin=new Thickness(1,4,1,0);
        label.LineHeight=17;label.TextWrapping=TextWrapping.Wrap;label.Height=35;
        body.Children.Add(label);
        var b=new Button{Style=(Style)W.FindResource(typeof(Button)),Padding=new Thickness(3,3,3,4),Content=body,Focusable=false,
             HorizontalContentAlignment=HorizontalAlignment.Stretch,VerticalContentAlignment=VerticalAlignment.Center};
        b.Tag=entry;FolderReceiver(b,entry);TitleTip(b,entry.Hint+(pick?"\n单击固定到本周在做":"\n双击打开，可拖到其他应用")+(ShowLoose?"，可拖到桌面":""));LabelFor(b,entry.Name);
        b.ContextMenu=NewMenu();
        b.ContextMenuOpening+=(s,e)=>Populate(b.ContextMenu,entry);
        if(pick)b.Click+=(s,e)=>Star(entry);
        else {
            b.PreviewMouseDoubleClick+=(s,e)=>{if(e.ChangedButton==MouseButton.Left){e.Handled=true;Later(()=>{if(!test)Collapse();OpenPath(entry.PathName,false);});}};
        }
        grid.Children.Add(b);
        bool marked=P.IsStar(entry.PathName);
        var star=BoardButton(Glyph(marked?"\uE735":"\uE734",marked?"#E69300":"#596A84",14),marked?"取消星标":"加入本周在做",24,24);
        star.VerticalAlignment=VerticalAlignment.Top;star.HorizontalAlignment=HorizontalAlignment.Right;star.Opacity=marked||pick?1:0;
        star.IsHitTestVisible=marked||pick;
        star.Click+=(s,e)=>Star(entry);grid.Children.Add(star);
        grid.MouseEnter+=(s,e)=>{status.Text=entry.Name;star.Opacity=1;star.IsHitTestVisible=true;};
        grid.MouseLeave+=(s,e)=>{status.Text=fallback;star.Opacity=marked||pick?1:0;star.IsHitTestVisible=marked||pick;};
        return grid;
    }
    FrameworkElement CreateDrawer(SectionData sec,List<Item> items,int cols,int lines,int pages,bool choose){
        double trans=GlassT;
        var frame=GlassBox(trans,GlassRadius);
        var root=new Grid{Margin=new Thickness(10,0,10,0)};
        root.RowDefinitions.Add(new RowDefinition{Height=new GridLength(48)});
        root.RowDefinitions.Add(new RowDefinition{Height=new GridLength(1,GridUnitType.Star)});
        root.RowDefinitions.Add(new RowDefinition{Height=new GridLength(42)});
        var head=Columns(10,0,-1,34,34);head.Margin=new Thickness(8,0,0,0);
        var key=new Shapes.Ellipse{Width=10,Height=10,Fill=Ink(sec.Fav?"#F4A42B":sec.Tone)};Add(head,key,0);
        var text=T(choose?"选择本周文件":sec.Title,15,boardInk,true);Legible(text);text.Margin=new Thickness(8,0,5,0);Add(head,text,1);
        var num=T(items.Count+" 项",12,boardSecondary);num.Margin=new Thickness(0,0,7,0);Add(head,num,2);
        var find=BoardButton(BoardLine(lensPath,boardSecondary),"搜索和管理");find.Click+=(s,e)=>Later(ShowPanel);Add(head,find,3);
        var close=BoardButton(BoardLine("M5.1,5.1 L14.9,14.9 M5.1,14.9 L14.9,5.1",boardSecondary),"收起分区");close.Click+=(s,e)=>Later(Collapse);Add(head,close,4);
        root.Children.Add(head);
        string footer=choose?"单击文件即可固定":ShowLoose?"拖到桌面单独显示，双击打开":"双击打开，右键更多";
        var tip=T(footer,11.5,boardSecondary);Legible(tip);tip.Margin=new Thickness(6,0,4,0);
        if(items.Count==0){
            var msg=Message(sec.Fav?"暂无可显示的文件。":"暂时没有文件，可右键分区设置。");
            msg.Margin=new Thickness(6);msg.Foreground=Ink(boardSecondary);Grid.SetRow(msg,1);root.Children.Add(msg);
        }else{
            var grid=new UniformGrid{Columns=cols,Rows=lines};
            foreach(var entry in items.Skip(pageIndex*perPage).Take(perPage))grid.Children.Add(Card(entry,tip,footer,choose));
            Grid.SetRow(grid,1);root.Children.Add(grid);
        }
        var divider=new Border{VerticalAlignment=VerticalAlignment.Top,Height=1,Background=Ink("#202A3548"),Margin=new Thickness(6,0,6,0)};
        Grid.SetRow(divider,2);root.Children.Add(divider);
        var foot=Columns(0,-1,-1,-1);Grid.SetRow(foot,2);Add(foot,tip,0);
        if(pages>1){
            var left=BoardButton(BoardLine("M12.2,4.7 L6.9,10 12.2,15.3",pageIndex>0?boardBlue:boardSecondary,1.8),"上一页");
            left.IsEnabled=pageIndex>0;left.Click+=(s,e)=>Later(()=>TurnPage(-1));Add(foot,left,1);
            var counter=T((pageIndex+1)+" / "+pages,12,boardSecondary,true);counter.Margin=new Thickness(4,0,4,0);Add(foot,counter,2);
            var right=BoardButton(BoardLine("M7.8,4.7 L13.1,10 7.8,15.3",pageIndex<pages-1?boardBlue:boardSecondary,1.8),"下一页");
            right.IsEnabled=pageIndex<pages-1;right.Click+=(s,e)=>Later(()=>TurnPage(1));Add(foot,right,3);
            frame.PreviewMouseWheel+=(s,e)=>{int delta=e.Delta<0?1:-1;e.Handled=true;Later(()=>TurnPage(delta));};
        }
        root.Children.Add(foot);frame.Child=GlassHost(root,GlassRadius,trans,false,0);
        return frame;
    }
 }
}
