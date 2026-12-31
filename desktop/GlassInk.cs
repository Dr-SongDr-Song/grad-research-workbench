using System;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Effects;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using ShapePath = System.Windows.Shapes.Path;

namespace DeskStacks {
 public partial class Panel {
  // Reuse the lens wallpaper. No screen capture, GPU readback per label or polling.
  static BitmapSource inkBitmap;
  static int inkWidth,inkHeight;
  static int[] inkPixels;
  static bool ReadInkPixels(BitmapSource source){
   if(source==null)return false;
   if(inkBitmap==source&&inkPixels!=null)return true;
   var bitmap=source;
   // Only the contrast estimator needs a small smoothed sample. The lens
   // draws the desktop directly, never this thumbnail.
   if(source.PixelWidth>1200){
    double ratio=1200d/source.PixelWidth;
    bitmap=new TransformedBitmap(source,new ScaleTransform(ratio,ratio));
   }
   if(bitmap.Format!=PixelFormats.Pbgra32&&bitmap.Format!=PixelFormats.Bgra32)
    bitmap=new FormatConvertedBitmap(bitmap,PixelFormats.Pbgra32,null,0);
   var rgba=new int[bitmap.PixelWidth*bitmap.PixelHeight];
   bitmap.CopyPixels(rgba,bitmap.PixelWidth*4,0);
   inkWidth=bitmap.PixelWidth;inkHeight=bitmap.PixelHeight;
   inkBitmap=source;inkPixels=rgba;return true;
  }
  // RGB' is composited in the same order as the WPF panels. Calculate luminance
  // after blending so a white calendar tile does not inherit a dark forest's ink.
  struct InkFilter {
   public double r,g,b,pass;
   public InkFilter Over(Color color){
    double alpha=color.A/255.0,remain=1-alpha;
    return new InkFilter{r=r*remain+color.R*alpha,g=g*remain+color.G*alpha,b=b*remain+color.B*alpha,pass=pass*remain};
   }
   public double Luma(int pixel){
    return .2126*Linear[(int)Math.Min(255,r+pass*((pixel>>16)&255)+.5)]
          +.7152*Linear[(int)Math.Min(255,g+pass*((pixel>>8)&255)+.5)]
          +.0722*Linear[(int)Math.Min(255,b+pass*(pixel&255)+.5)];
   }
  }
  static double[] LinearCurve(){
   var curve=new double[256];
   for(int j=0;j<256;j++){
    double n=j/255d;curve[j]=n<=.04045?n/12.92:Math.Pow((n+.055)/1.055,2.4);
   }
   return curve;
  }
  static readonly double[] Linear=LinearCurve();
  static double Luma(Color c)=>.2126*Linear[c.R]+.7152*Linear[c.G]+.0722*Linear[c.B];
  static SolidColorBrush FrozenInk(byte r,byte g,byte b){
   var brush=new SolidColorBrush(Color.FromRgb(r,g,b));brush.Freeze();return brush;
  }
  static DropShadowEffect InkShadow(bool lightText,bool busy){
   var fx=new DropShadowEffect{Color=lightText?Color.FromRgb(0,9,21):Colors.White,
    BlurRadius=busy?2.4:1.9,ShadowDepth=lightText?.48:0,Direction=270,
    Opacity=busy?.96:lightText?.74:.49,RenderingBias=RenderingBias.Performance};
   fx.Freeze();return fx;
  }
  static readonly Brush NightInk=FrozenInk(1,12,24), DeepTeal=FrozenInk(0,46,48),
   DeepBlue=FrozenInk(0,44,91), LightTeal=FrozenInk(191,255,244),LightBlue=FrozenInk(222,243,255);
  static readonly DropShadowEffect LightHalo=InkShadow(false,false),DarkHalo=InkShadow(true,false),
   StrongLightHalo=InkShadow(false,true),StrongDarkHalo=InkShadow(true,true);
  // Save the design color separately. Repeated scrolling can then restore the
  // original accents instead of treating a previously white label as fixed.
  static readonly DependencyProperty NormalInkProperty=DependencyProperty.RegisterAttached(
   "NormalInk",typeof(SolidColorBrush),typeof(Panel),new PropertyMetadata(null));
  static readonly object FileInkTag=new object();
  // Store the design tint separately. Never resample the already tinted view.
  sealed class SurfaceTone {
   internal Color original;
   internal int mode;
   internal Color Shade(double transparency,bool night,double detail){
    double t=Math.Max(0,Math.Min(1,transparency/100));
    double weight=.72+.28*original.A/255.0;
    double strength=mode==2?Math.Max(.82,original.A/255.0):
     weight*(1-Math.Pow(t,mode==0?.6:1.35+1.55*detail));
    byte a=(byte)Math.Round(255*strength);
    if(night&&mode==1)return Color.FromArgb(a,5,21,39);
    return Color.FromArgb(a,original.R,original.G,original.B);
   }
  }
  static readonly DependencyProperty SurfaceToneProperty=DependencyProperty.RegisterAttached(
   "SurfaceTone",typeof(SurfaceTone),typeof(Panel),new PropertyMetadata(null));
  static readonly DependencyProperty MarkColorProperty=DependencyProperty.RegisterAttached(
   "MarkColor",typeof(SolidColorBrush),typeof(Panel),new PropertyMetadata(null));
  static readonly System.Collections.Generic.Dictionary<Color,SolidColorBrush> BrightMarks=
   new System.Collections.Generic.Dictionary<Color,SolidColorBrush>{
    {DCol("#796BDB"),FrozenInk(180,173,255)},{DCol("#7061DD"),FrozenInk(174,163,255)},
    {DCol(indigo),FrozenInk(246,232,255)},{DCol(violetBar),FrozenInk(178,157,255)},
    {DCol(mintBar),FrozenInk(80,242,191)},{DCol(cpuColor),FrozenInk(64,228,188)},
    {DCol(ramColor),FrozenInk(112,200,255)},{DCol(gpuColor),FrozenInk(204,152,255)},
    {DCol(vramColor),FrozenInk(255,185,86)},{DCol("#437789"),FrozenInk(162,217,221)}
   };

  static void RefreshInk(FrameworkElement host,Point origin,double sw,double sh,double transparency,bool liquid){
   if(host.ActualWidth<2||host.ActualHeight<2||sw<=0||sh<=0)return;
   bool pixels=transparency>0&&UseWallpaper&&ReadInkPixels(wallpaper??Wallpaper());
   int width=pixels?inkWidth:1,height=pixels?inkHeight:1;
   double factor=Math.Min(width/sw,height/sh);
   double left=(width-sw*factor)*.5+origin.X*factor,top=(height-sh*factor)*.5+origin.Y*factor;
   double tint=TintMixFor(transparency,liquid);
   var baseFilter=new InkFilter{pass=1}.Over(Color.FromArgb((byte)Math.Round(tint*255),246,250,255));
   var frame=new Rect(host.RenderSize);
   double At(double x,double y){
    if(!pixels)return .45;
    int ix=(int)Clamp(left+x*factor,0,inkWidth-1);
    int iy=(int)Clamp(top+y*factor,0,inkHeight-1);
    return new InkFilter{pass=1}.Luma(inkPixels[iy*inkWidth+ix]);
   }
   // One polarity per panel avoids a checkerboard of light and dark days.
   bool? night=null;
   void ResolveTone(Border pane,SurfaceTone tone){
    if(!night.HasValue){
     int dim=0;
     for(int i=0;i<11;i++)for(int j=0;j<17;j++)
      if(At((i+.5)*frame.Width/11,(j+.5)*frame.Height/17)<.255)dim++;
     night=pixels&&dim>103&&transparency>=60;
    }
    var area=pane.TransformToAncestor(host).TransformBounds(new Rect(pane.RenderSize));
    area.Intersect(frame);if(area.IsEmpty)return;
    double lo=1,hi=0;
    for(int j=0;j<5;j++)for(int i=0;i<9;i++){
     double value=At(area.Left+(i+.5)*area.Width/9,area.Top+(j+.5)*area.Height/5);
     lo=Math.Min(lo,value);hi=Math.Max(hi,value);
    }
    double complexity=night.Value?hi:Math.Max(0,.45-lo);
    var c=tone.Shade(transparency,night.Value,Math.Min(1,(hi-lo)*1.3+complexity*1.2));
    if(!(pane.Background is SolidColorBrush old)||old.Color!=c){
     var brush=new SolidColorBrush(c);brush.Freeze();pane.Background=brush;
    }
   }
   double[] levels=new double[21];
   bool? lastFileWhite=null;

   void Paint(FrameworkElement element,InkFilter filter){
    var text=element as TextBlock;
    var path=element as ShapePath;
    if(text==null&&path==null)return;
    var design=(SolidColorBrush)element.GetValue(NormalInkProperty);
    if(design==null){
     design=(text!=null?text.Foreground:path.Stroke) as SolidColorBrush;
     if(design==null||design.Color.A<170||Luma(design.Color)>.75)return;
     element.SetValue(NormalInkProperty,design);
    }
    Rect area=new Rect(element.RenderSize);
    if(text!=null&&text.TextAlignment==TextAlignment.Left){
     double natural=text.DesiredSize.Width-text.Margin.Left-text.Margin.Right;
     if(natural>1)area.Width=Math.Min(area.Width,natural);
    }
    area=element.TransformToAncestor(host).TransformBounds(area);
    area.Intersect(frame);
    if(area.IsEmpty||area.Width<1||area.Height<1)return;
    int n=0;
    for(int j=0;j<3;j++){
     int y=(int)Clamp(top+(area.Y+area.Height*(j+.5)/3)*factor,0,height-1);
     for(int i=0;i<7;i++){
      int x=(int)Clamp(left+(area.X+area.Width*(i+.5)/7)*factor,0,width-1);
      levels[n++]=filter.Luma(pixels?inkPixels[y*width+x]:0x777777);
     }
    }
    Array.Sort(levels);
    double low=levels[2],high=levels[18],median=levels[10];
    // Compare the darker and brighter portions of each label. In mixed regions
    // a localized contrasting halo separates fine strokes from image details.
    double floor=.55*low+.45*median,ceiling=.55*high+.45*median;
    bool inverse=(1.05/(ceiling+.05))>((floor+.05)/.0535);
    bool inner=filter.pass<.68*(1-tint);
    // Favour white strokes with a dark keyline on the shadowed side of a
    // ridge. A small bright gap among the trees should not flip an entire row.
    if(!inner&&median<.164)inverse=true;
    if(text?.Tag==FileInkTag){
     // Avoid alternating colors down a band of nearly uniform mid-tones.
     if(lastFileWhite==true&&median<.232)inverse=true;
     else if(lastFileWhite==false&&median>.213&&low>.165)inverse=false;
     lastFileWhite=inverse;
    }
    bool busy=high-low>.125||(median>.11&&median<.29)||!pixels;
    var color=design.Color;
    bool green=color.G>=color.R+42&&color.G>=color.B;
    bool blue=color.B>color.G+45;
    Brush next=design;
    if(!pixels&&transparency>=65&&filter.pass>.75*(1-tint))inverse=true;
    if(inverse){
     next=Brushes.White;
     if(ceiling<.125&&green)next=LightTeal;
     if(ceiling<.125&&blue)next=LightBlue;
    }else if((floor+.05)/(Luma(color)+.05)<4.8){
     next=floor>.29&&green?DeepTeal:floor>.32&&blue?DeepBlue:NightInk;
    }
    if(text!=null){
     if(text.Foreground!=next)text.Foreground=next;
     var shadow=inverse?(busy?StrongDarkHalo:DarkHalo):busy?StrongLightHalo:LightHalo;
     // A light nested card already isolates the glyphs. Avoid a blurry double edge.
     // WPF rasterizes effects at a lower effective resolution on some scaled
     // desktops. Leave glyphs native wherever the sampled contrast is sufficient.
     Effect fx=(inverse?ceiling<.158:low>.38||inner&&low>.19||transparency<40)?null:shadow;
     if(text.Effect!=fx)text.Effect=fx;
    }else if(path.Stroke!=next)path.Stroke=next;
   }
   void Visit(DependencyObject item,InkFilter filter,bool boost=false){
    var el=item as FrameworkElement;
    if(el!=null&&(el.Visibility!=Visibility.Visible||el.ActualWidth<=0||el.ActualHeight<=0))return;
    if(item is TextBlock||item is ShapePath){Paint(el,filter);return;}
    if(item is Image||item is Canvas)return;
    if(el is Button&& !frame.IntersectsWith(el.TransformToAncestor(host).TransformBounds(new Rect(el.RenderSize))))return;
    if(el is Border pane){
     var tone=pane.GetValue(SurfaceToneProperty) as SurfaceTone;
     if(tone!=null){ResolveTone(pane,tone);boost=night==true&&tone.mode==1&&transparency<96;}
     else if(pane.Child==null&&pane.Background is SolidColorBrush mark){
      var original=pane.GetValue(MarkColorProperty) as SolidColorBrush??mark;
      if(BrightMarks.TryGetValue(original.Color,out var light)){
       if(original==mark)pane.SetValue(MarkColorProperty,original);
       pane.Background=boost?light:original;
      }
     }
     if(pane.Background is SolidColorBrush solid&&solid.Color.A>0)filter=filter.Over(solid.Color);
    }
    if(el is System.Windows.Shapes.Ellipse arc&&arc.Stroke is SolidColorBrush line){
     var original=arc.GetValue(MarkColorProperty) as SolidColorBrush??line;
     if(BrightMarks.TryGetValue(original.Color,out var light)){
      if(original==line)arc.SetValue(MarkColorProperty,original);
      arc.Stroke=boost?light:original;
     }
    }
    int count=VisualTreeHelper.GetChildrenCount(item);
    for(int i=0;i<count;i++)Visit(VisualTreeHelper.GetChild(item,i),filter,boost);
   }
   Visit(host,baseFilter);
  }

  static void WatchInk(FrameworkElement host,double transparency,bool liquid){
   bool pending=false;
   void Update(){
    pending=false;
    if(!host.IsLoaded||!host.IsVisible||PresentationSource.FromVisual(host)==null)return;
    try{
     var pt=host.PointToScreen(new Point());
     var dpi=VisualTreeHelper.GetDpi(host);
     RefreshInk(host,new Point(pt.X/dpi.DpiScaleX,pt.Y/dpi.DpiScaleY),
      SystemParameters.PrimaryScreenWidth,SystemParameters.PrimaryScreenHeight,transparency,liquid);
    }catch(InvalidOperationException){} // A surface may close during a desktop refresh.
   }
   void Queue(){
    if(pending||!host.IsLoaded)return;
    pending=true;
    host.Dispatcher.BeginInvoke(DispatcherPriority.Loaded,new Action(Update));
   }
   HwndSource source=null;
   HwndSourceHook hook=(IntPtr h,int message,IntPtr w,IntPtr l,ref bool handled)=>{
    if(message==3||message==5||message==0x02E0)Queue();
    return IntPtr.Zero;
   };
   host.Loaded+=(sender,e)=>{
    source=PresentationSource.FromVisual(host) as HwndSource;
    source?.AddHook(hook);Update();
   };
   host.Unloaded+=(sender,e)=>{
    if(source!=null&&!source.IsDisposed)source.RemoveHook(hook);
    source=null;
   };
   host.SizeChanged+=(sender,e)=>Queue();
   host.AddHandler(ScrollViewer.ScrollChangedEvent,new ScrollChangedEventHandler((sender,e)=>Queue()),true);
  }
 }
}
