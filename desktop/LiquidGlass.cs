using System;
using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Effects;
using System.Windows.Media.Imaging;
using System.Windows.Interop;
using Microsoft.Win32;

namespace DeskStacks {
 public partial class Panel {
    internal const double GlassRadius=20;
    // 边带宽度和最大折射位移以 DIP 计量。即使在明显档也只做亚像素级色散。
    sealed class LensStyle {
        public readonly double Edge,Refract,Dispersion,Highlight,Glint;
        LensStyle(double edge,double refract,double dispersion,double highlight,double glint){
            Edge=edge;Refract=refract;Dispersion=dispersion;Highlight=highlight;Glint=glint;
        }
        static readonly LensStyle Soft=new LensStyle(11,5,.048,.67,.66);
        static readonly LensStyle Standard=new LensStyle(17,10.5,.075,.97,.9);
        static readonly LensStyle Bold=new LensStyle(18.4,13.5,.09,1.15,1);
        public static LensStyle For(int level)=>level==0?Soft:level==2?Bold:Standard;
    }
    internal double GlassT { get { P.SyncGlass(); return P.GlassV2; } }
    internal bool LiquidOn { get { P.SyncGlass(); return P.Liquid; } }
    internal static bool UseWallpaper=true;

    // 没有壁纸或关闭液态玻璃时的纯色磨砂兜底。
    internal Brush LiquidFill(double transparency,bool selected=false,double extra=0){
        var g=new LinearGradientBrush{StartPoint=new Point(.12,0),EndPoint=new Point(.8,1)};
        byte alpha=(byte)Math.Round(255*TintMixFor(transparency,false));
        if(selected){
            g.GradientStops.Add(new GradientStop(Color.FromArgb(alpha,52,148,255),0));
            g.GradientStops.Add(new GradientStop(Color.FromArgb(alpha,0,108,226),1));
        }else{
            g.GradientStops.Add(new GradientStop(Color.FromArgb(alpha,250,252,255),0));
            g.GradientStops.Add(new GradientStop(Color.FromArgb(alpha,246,250,255),.5));
            g.GradientStops.Add(new GradientStop(Color.FromArgb(alpha,236,244,252),1));
        }
        g.Freeze();return g;
    }

    // 独立调节玻璃底色，文字对比度由 GlassInk 处理。
    static double TintMixFor(double transparency,bool liquid=true){
        return 1-Math.Max(0,Math.Min(100,transparency))/100;
    }
    // 透明度 95–100 平滑收掉折射和反光。中心叠色仍遵循滑块的线性比例。
    static double EdgeOpacity(double transparency){
        double a=TintMixFor(transparency);
        double k=Math.Min(1,20*a);
        return Math.Max(a,k*k*(3-2*k));
    }

    // 纯色模式下的顶部柔光
    Brush SheenBrush(){
        var g=new LinearGradientBrush{StartPoint=new Point(0,0),EndPoint=new Point(0,1)};
        g.GradientStops.Add(new GradientStop(Color.FromArgb(58,255,255,255),0));
        g.GradientStops.Add(new GradientStop(Color.FromArgb(14,255,255,255),.16));
        g.GradientStops.Add(new GradientStop(Color.FromArgb(0,255,255,255),.34));
        g.Freeze();return g;
    }
    // 纯色模式下的外圈细边
    Brush RimBrush(bool active){
        var g=new LinearGradientBrush{StartPoint=new Point(.08,0),EndPoint=new Point(.92,1)};
        g.GradientStops.Add(new GradientStop(Color.FromArgb((byte)(active?235:225),255,255,255),0));
        g.GradientStops.Add(new GradientStop(Color.FromArgb((byte)(active?150:118),255,255,255),.32));
        g.GradientStops.Add(new GradientStop(Color.FromArgb((byte)(active?110:72),214,230,249),.64));
        g.GradientStops.Add(new GradientStop(Color.FromArgb((byte)(active?185:150),255,255,255),1));
        g.Freeze();return g;
    }

    // 给深色文字加一层很淡的白色柔光，提升高透明玻璃上的可读性。
    internal static void Legible(TextBlock t){
        if(t==null||t.Effect!=null)return;
        var sc=t.Foreground as SolidColorBrush;
        if(sc!=null&&sc.Color.R>205&&sc.Color.G>205&&sc.Color.B>205)return;
        t.Effect=new DropShadowEffect{Color=Colors.White,BlurRadius=2.5,ShadowDepth=0,Opacity=.32,RenderingBias=RenderingBias.Performance};
    }
    static BitmapSource wallpaper;
    static DateTime wallpaperStamp=DateTime.MinValue;
    static string wallpaperPath;
    BitmapSource lastBoardPaper;
    bool WallpaperChanged(){
        var current=Wallpaper();
        if(current==lastBoardPaper)return false;
        lastBoardPaper=current;return true;
    }

    static BitmapSource Wallpaper(){
        if(!UseWallpaper)return null;
        try{
            string path=null;
            using(var key=Registry.CurrentUser.OpenSubKey(@"Control Panel\Desktop"))
                path=key?.GetValue("WallPaper") as string;
            if(String.IsNullOrEmpty(path)||!File.Exists(path))
                path=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),@"Microsoft\Windows\Themes\TranscodedWallpaper");
            if(String.IsNullOrEmpty(path)||!File.Exists(path)){wallpaper=null;wallpaperPath=null;return null;}
            var stamp=File.GetLastWriteTimeUtc(path);
            if(wallpaper!=null&&wallpaperPath==path&&stamp==wallpaperStamp)return wallpaper;
            // 以原始分辨率解码。绕过 URI 图片缓存，避免旧的缩略图和同名壁纸污染透镜。
            var bmp=new BitmapImage();
            using(var stream=File.Open(path,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete)){
                bmp.BeginInit();
                bmp.CacheOption=BitmapCacheOption.OnLoad;
                bmp.StreamSource=stream;
                bmp.EndInit();
            }
            bmp.Freeze();
            wallpaper=bmp;wallpaperStamp=stamp;wallpaperPath=path;
            return wallpaper;
        }catch{wallpaper=null;wallpaperPath=null;return null;}
    }

    sealed class Backdrop {
        public WeakReference Host;
        public Image Image;
        public LiquidGlassEffect Effect;
        public LensStyle Style;
        public double Radius;
        public double Pad=24;
        public Rect LastScreen=Rect.Empty;
        public double LastDipW=-1,LastDipH=-1;
    }

    static void AlignBackdrop(Backdrop b){
        var host=b.Host.Target as FrameworkElement;
        var img=b.Image;
        var eff=b.Effect;
        if(host==null||img==null||eff==null||!host.IsVisible||host.ActualWidth<4||host.ActualHeight<4)return;
        try{
            var wp=wallpaper;if(wp==null)return;
            var origin=host.PointToScreen(new Point(0,0));
            var dpi=VisualTreeHelper.GetDpi(host);
            double x=origin.X/dpi.DpiScaleX,y=origin.Y/dpi.DpiScaleY;
            double w=host.ActualWidth,h=host.ActualHeight;
            double sw=SystemParameters.PrimaryScreenWidth,sh=SystemParameters.PrimaryScreenHeight;
            if(sw<10||sh<10)return;
            double scale=Math.Max(sw/wp.PixelWidth,sh/wp.PixelHeight);
            double dw=wp.PixelWidth*scale,dh=wp.PixelHeight*scale;
            double ox=(sw-dw)/2,oy=(sh-dh)/2;
            double pxPerDip=wp.PixelWidth/dw;
            double pad=b.Pad;
            double rx=Math.Max(0,Math.Min(dw,x-pad-ox)), ry=Math.Max(0,Math.Min(dh,y-pad-oy));
            double rw=Math.Min(dw-rx, w+pad*2), rh=Math.Min(dh-ry, h+pad*2);
            var src=new Rect(Math.Floor(rx*pxPerDip),Math.Floor(ry*pxPerDip),Math.Max(4,Math.Ceiling(rw*pxPerDip)),Math.Max(4,Math.Ceiling(rh*pxPerDip)));
            var cropRect=new Int32Rect(
                Math.Max(0,Math.Min(wp.PixelWidth-1,(int)src.X)),
                Math.Max(0,Math.Min(wp.PixelHeight-1,(int)src.Y)),
                Math.Max(1,Math.Min(wp.PixelWidth-(int)src.X,(int)src.Width)),
                Math.Max(1,Math.Min(wp.PixelHeight-(int)src.Y,(int)src.Height)));
            var screenKey=new Rect(origin.X,origin.Y,w*dpi.DpiScaleX,h*dpi.DpiScaleY);
            if(b.LastScreen==screenKey&&Math.Abs(b.LastDipW-w)<.5&&Math.Abs(b.LastDipH-h)<.5)return;
            b.LastScreen=screenKey;b.LastDipW=w;b.LastDipH=h;
            var crop=new CroppedBitmap(wp,cropRect);crop.Freeze();
            double cwDip=cropRect.Width/pxPerDip, chDip=cropRect.Height/pxPerDip;
            double cropLeftDip=cropRect.X/pxPerDip+ox, cropTopDip=cropRect.Y/pxPerDip+oy;
            img.Source=crop;
            img.Width=cwDip;img.Height=chDip;
            Canvas.SetLeft(img,cropLeftDip-x);Canvas.SetTop(img,cropTopDip-y);
            var brush=new ImageBrush(crop){Stretch=Stretch.Fill,ViewboxUnits=BrushMappingMode.RelativeToBoundingBox};
            brush.Freeze();
            eff.Input=brush;
            eff.CropSize=new Point(cwDip,chDip);
            eff.PanelSize=new Point(w,h);
            eff.Origin=new Point(x-cropLeftDip,y-cropTopDip);
            // 折射范围必须在圆角半径内，否则内侧法线突变产生矩形接缝。
            eff.Radius=Math.Min(b.Radius,Math.Min(w,h)*.5);
            eff.Edge=Math.Min(b.Style.Edge,eff.Radius*.92);
            eff.Refract=eff.Edge*(b.Style.Refract/b.Style.Edge);
        }catch{}
    }
    static void HookWindow(FrameworkElement host,Backdrop b){
        try{
            var src=HwndSource.FromVisual(host) as HwndSource;
            if(src==null)return;
            HwndSourceHook hook=(IntPtr h,int msg,IntPtr w,IntPtr l,ref bool handled)=>{
                if(msg==0x0003||msg==0x0005||msg==0x0018||msg==0x0047)AlignBackdrop(b);
                return IntPtr.Zero;
            };
            src.AddHook(hook);
            host.Unloaded+=(s,e)=>{try{src.RemoveHook(hook);}catch{}};
        }catch{}
    }
    bool AddWallpaperBackdrop(Grid host,double radius,double transparency,bool active,LensStyle style,double fade){
        var wp=Wallpaper();
        if(wp==null||fade<=0)return false;
        // 整层淡出时预补偿遮罩，中心最终 alpha = fade * TintMix。
        double mix=TintMixFor(transparency)/fade;
        var eff=new LiquidGlassEffect{
            Radius=radius,Edge=style.Edge,Refract=style.Refract,Dispersion=style.Dispersion,
            Highlight=style.Highlight,LightDir=new Point(-.58,-.815),
            TintR=active?.24:246d/255,TintG=active?.60:250d/255,TintB=active?.98:1,
            TintMix=mix
        };
        var img=new Image{Stretch=Stretch.Fill,HorizontalAlignment=HorizontalAlignment.Left,VerticalAlignment=VerticalAlignment.Top,
            IsHitTestVisible=false,SnapsToDevicePixels=false,Effect=eff};
        RenderOptions.SetBitmapScalingMode(img,BitmapScalingMode.Linear);
        var layer=new Canvas{IsHitTestVisible=false,ClipToBounds=true,Opacity=fade};
        layer.Children.Add(img);
        host.Children.Insert(0,layer);
        var b=new Backdrop{Host=new WeakReference(host),Image=img,Effect=eff,Radius=radius,Style=style};
        host.SizeChanged+=(s,e)=>AlignBackdrop(b);
        host.Loaded+=(s,e)=>{HookWindow(host,b);AlignBackdrop(b);};
        AlignBackdrop(b);
        return true;
    }

    // 反光只移动两条细边，避免鼠标移动时重新裁剪壁纸或重绘文字。
    static void Glint(Grid host,double radius,double strength){
        var lights=new Grid{IsHitTestVisible=false,Opacity=0};
        RadialGradientBrush Arc(double reach,double intensity,double inset,double width){
            var brush=new RadialGradientBrush{MappingMode=BrushMappingMode.Absolute,RadiusX=reach,RadiusY=reach*.9};
            brush.GradientStops.Add(new GradientStop(Colors.White,0));
            brush.GradientStops.Add(new GradientStop(Color.FromArgb(172,240,252,255),.35));
            brush.GradientStops.Add(new GradientStop(Color.FromArgb(0,215,245,255),1));
            lights.Children.Add(new Border{BorderBrush=brush,BorderThickness=new Thickness(width),
                CornerRadius=new CornerRadius(Math.Max(0,radius-inset)),Margin=new Thickness(inset),Opacity=intensity});
            return brush;
        }
        var near=Arc(172,1,.65,1.4);
        var far=Arc(215,.32,1.25,.95);
        host.Children.Insert(1,lights);
        void Fade(double target,int milliseconds){
            double start=lights.Opacity;
            lights.Opacity=target;
            lights.BeginAnimation(UIElement.OpacityProperty,new DoubleAnimation(start,target,TimeSpan.FromMilliseconds(milliseconds)){
                FillBehavior=FillBehavior.Stop,EasingFunction=new QuadraticEase{EasingMode=EasingMode.EaseOut}
            });
        }
        bool over=false;
        Point last=new Point();
        host.PreviewMouseMove+=(o,e)=>{
            var p=e.GetPosition(host);
            if(over&&(last-p).LengthSquared<2.25)return;
            last=p;
            near.Center=near.GradientOrigin=p;
            far.Center=far.GradientOrigin=new Point(host.ActualWidth-p.X,host.ActualHeight-p.Y);
            if(!over){over=true;Fade(strength,85);}
        };
        host.MouseLeave+=(o,e)=>{if(over){over=false;Fade(0,185);}};
    }

    // 在内容下方放入统一玻璃层；content 必须已加入 host。
    internal void AddGlassLayers(Grid host,double radius,double transparency,bool active=false,double extra=0,bool? liquid=null){
        bool liq=liquid??P.Liquid;
        radius=Math.Max(2,radius);
        if(lastBoardPaper==null&&transparency>0)lastBoardPaper=Wallpaper();
        if(!active)WatchInk(host,transparency,liq);
        if(transparency>=100){
            if(host.Background==null)host.Background=Brushes.Transparent;
            return;
        }
        double fade=EdgeOpacity(transparency);
        var style=LensStyle.For(P.GlassEdge);
        if(liq&&AddWallpaperBackdrop(host,radius,transparency,active,style,fade)){
            Glint(host,radius,style.Glint*fade);
            return;
        }
        // 纯色模式和无壁纸情况。柔光与细边始终置于文字及图标下方。
        host.Children.Insert(0,new Border{Background=LiquidFill(transparency,active,extra),CornerRadius=new CornerRadius(radius),IsHitTestVisible=false});
        host.Children.Insert(1,new Border{CornerRadius=new CornerRadius(radius),Margin=new Thickness(1),IsHitTestVisible=false,Background=SheenBrush(),Opacity=fade});
        host.Children.Insert(2,new Border{CornerRadius=new CornerRadius(radius),BorderThickness=new Thickness(1),IsHitTestVisible=false,BorderBrush=RimBrush(active),Opacity=fade});
    }
    internal FrameworkElement GlassHost(UIElement content,double radius,double transparency,bool active=false,double extra=0){
        var host=new Grid();
        host.Children.Add(content);
        AddGlassLayers(host,radius,transparency,active,extra);
        return host;
    }
 }
}
