using System;
using System.IO;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Effects;

namespace DeskStacks {
    // WPF wrapper around LiquidGlass.fx (ps_2_0). The plug-in input brush is the
    // pre-blurred wallpaper crop behind a panel; the shader outputs Atrium-style
    // liquid glass: rounded-rect lens refraction, chromatic dispersion, white
    // tint and a directional specular rim.
    public sealed class LiquidGlassEffect : ShaderEffect {
        static readonly PixelShader Shader = LoadShader();
        static PixelShader LoadShader() {
            var ps = new PixelShader();
            ps.SetStreamSource(new MemoryStream(LiquidGlassBytecode.Data));
            ps.Freeze();
            return ps;
        }

        public static readonly DependencyProperty InputProperty =
            RegisterPixelShaderSamplerProperty("Input", typeof(LiquidGlassEffect), 0);

        public static readonly DependencyProperty CropSizeProperty =
            DependencyProperty.Register("CropSize", typeof(Point), typeof(LiquidGlassEffect),
                new UIPropertyMetadata(new Point(-1e6, -1e6), PixelShaderConstantCallback(0)));
        public static readonly DependencyProperty PanelSizeProperty =
            DependencyProperty.Register("PanelSize", typeof(Point), typeof(LiquidGlassEffect),
                new UIPropertyMetadata(new Point(-1e6, -1e6), PixelShaderConstantCallback(1)));
        public static readonly DependencyProperty OriginProperty =
            DependencyProperty.Register("Origin", typeof(Point), typeof(LiquidGlassEffect),
                new UIPropertyMetadata(new Point(-1e6, -1e6), PixelShaderConstantCallback(2)));
        public static readonly DependencyProperty RadiusProperty =
            DependencyProperty.Register("Radius", typeof(double), typeof(LiquidGlassEffect),
                new UIPropertyMetadata(double.NaN, PixelShaderConstantCallback(3)));
        public static readonly DependencyProperty EdgeProperty =
            DependencyProperty.Register("Edge", typeof(double), typeof(LiquidGlassEffect),
                new UIPropertyMetadata(double.NaN, PixelShaderConstantCallback(4)));
        public static readonly DependencyProperty RefractProperty =
            DependencyProperty.Register("Refract", typeof(double), typeof(LiquidGlassEffect),
                new UIPropertyMetadata(double.NaN, PixelShaderConstantCallback(5)));
        public static readonly DependencyProperty DispersionProperty =
            DependencyProperty.Register("Dispersion", typeof(double), typeof(LiquidGlassEffect),
                new UIPropertyMetadata(double.NaN, PixelShaderConstantCallback(6)));
        public static readonly DependencyProperty TintRProperty =
            DependencyProperty.Register("TintR", typeof(double), typeof(LiquidGlassEffect),
                new UIPropertyMetadata(double.NaN, PixelShaderConstantCallback(7)));
        public static readonly DependencyProperty TintGProperty =
            DependencyProperty.Register("TintG", typeof(double), typeof(LiquidGlassEffect),
                new UIPropertyMetadata(double.NaN, PixelShaderConstantCallback(8)));
        public static readonly DependencyProperty TintBProperty =
            DependencyProperty.Register("TintB", typeof(double), typeof(LiquidGlassEffect),
                new UIPropertyMetadata(double.NaN, PixelShaderConstantCallback(9)));
        public static readonly DependencyProperty TintMixProperty =
            DependencyProperty.Register("TintMix", typeof(double), typeof(LiquidGlassEffect),
                new UIPropertyMetadata(double.NaN, PixelShaderConstantCallback(10)));
        public static readonly DependencyProperty HighlightProperty =
            DependencyProperty.Register("Highlight", typeof(double), typeof(LiquidGlassEffect),
                new UIPropertyMetadata(double.NaN, PixelShaderConstantCallback(11)));
        public static readonly DependencyProperty LightDirProperty =
            DependencyProperty.Register("LightDir", typeof(Point), typeof(LiquidGlassEffect),
                new UIPropertyMetadata(new Point(-1e6, -1e6), PixelShaderConstantCallback(12)));

        public LiquidGlassEffect() {
            PixelShader = Shader;
            // WPF only uploads a shader constant when the DP changes. The metadata
            // defaults above are sentinels, so these constructor assignments push
            // the real Atrium defaults even when callers pass the same values.
            CropSize = new Point(1, 1); PanelSize = new Point(1, 1); Origin = new Point(0, 0);
            Radius = 20; Edge = 24; Refract = 30; Dispersion = 0.3;
            TintR = 1; TintG = 1; TintB = 1; TintMix = 0.12; Highlight = 0.8;
            LightDir = new Point(-0.55, -0.84);
        }

        public Brush Input { get { return (Brush)GetValue(InputProperty); } set { SetValue(InputProperty, value); } }
        public Point CropSize { get { return (Point)GetValue(CropSizeProperty); } set { SetValue(CropSizeProperty, value); } }
        public Point PanelSize { get { return (Point)GetValue(PanelSizeProperty); } set { SetValue(PanelSizeProperty, value); } }
        public Point Origin { get { return (Point)GetValue(OriginProperty); } set { SetValue(OriginProperty, value); } }
        public double Radius { get { return (double)GetValue(RadiusProperty); } set { SetValue(RadiusProperty, value); } }
        public double Edge { get { return (double)GetValue(EdgeProperty); } set { SetValue(EdgeProperty, value); } }
        public double Refract { get { return (double)GetValue(RefractProperty); } set { SetValue(RefractProperty, value); } }
        public double Dispersion { get { return (double)GetValue(DispersionProperty); } set { SetValue(DispersionProperty, value); } }
        public double TintR { get { return (double)GetValue(TintRProperty); } set { SetValue(TintRProperty, value); } }
        public double TintG { get { return (double)GetValue(TintGProperty); } set { SetValue(TintGProperty, value); } }
        public double TintB { get { return (double)GetValue(TintBProperty); } set { SetValue(TintBProperty, value); } }
        public double TintMix { get { return (double)GetValue(TintMixProperty); } set { SetValue(TintMixProperty, value); } }
        public double Highlight { get { return (double)GetValue(HighlightProperty); } set { SetValue(HighlightProperty, value); } }
        public Point LightDir { get { return (Point)GetValue(LightDirProperty); } set { SetValue(LightDirProperty, value); } }
    }
}
