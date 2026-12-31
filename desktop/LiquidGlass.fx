// WPF ShaderEffect, ps_2_0. The crop includes a guard band for the lens.
sampler2D s0 : register(s0);

float2 CropSize;
float2 PanelSize;
float2 Origin;
float  Radius;
float  Edge;
float  Refract;
float  Dispersion;
float  TintR;
float  TintG;
float  TintB;
float  TintMix;
float  Highlight;
float2 LightDir;

float4 main(float2 uv : TEXCOORD0) : COLOR0 {
    // Nearest point on the inset rectangle. Depth beyond Radius is constant:
    // the host keeps Edge <= Radius so the centre is perfectly flat.
    float2 h = PanelSize * 0.5;
    float2 d = uv * CropSize - Origin - h;
    float2 box = h - Radius;
    float2 e = d - clamp(d, -box, box) + 1e-5;
    float depth = Radius - length(e);
    float2 n = normalize(e);
    float t = saturate(1.0 - depth / Edge);
    float bend = t * t;

    // The outward sample moves monotonically, even if 2 * Refract > Edge.
    // Pin its centre just inside the texture when a pane meets the screen edge.
    float2 texel = 1.0 / CropSize;
    float2 off = n * (Refract * bend) * texel;
    float2 guard = 1.75 * texel;
    float2 centre = clamp(uv + off, guard, 1.0 - guard);
    float2 split = off * (Dispersion * 0.34);
    float3 col = float3(tex2D(s0, centre + split).r, tex2D(s0, centre).g,
                        tex2D(s0, centre - split).b);
    // Premultiplied alpha for a true transparent interior. Fade in only the
    // refracted image near the bevel, retaining the native desktop in the middle.
    // Quadratic coverage has a zero slope where the lens joins the clear area.
    float lens = saturate(bend * 4.6);
    float alpha = lerp(lens, 1.0, TintMix);
    col = lerp(col * lens, float3(TintR, TintG, TintB), TintMix);

    // Two specular arcs, one facing the light and one opposite it.
    // A narrow rim and a broader glint span a shallow inner shadow.
    float facing = dot(n, LightDir);
    float arc = facing * facing;
    arc *= arc;
    float rim = saturate(1.12 - abs(depth - 0.43) * 1.23);
    float hi = (rim + bend * 0.33) * (0.38 + 0.72 * arc);
    float occlusion = (t - bend) * t * 0.74;
    col = col * (1.0 - occlusion) + Highlight * hi;
    float a = saturate(0.5 + depth * 0.82);
    return float4(min(col, alpha), alpha) * a;
}
