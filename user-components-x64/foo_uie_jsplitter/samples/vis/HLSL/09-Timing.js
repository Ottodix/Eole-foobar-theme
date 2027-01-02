include('docs/Flags.js');
window.DrawMode = 1; // Shader visualizations require Direct2D.

const shader = `
Texture2D<float> Samples : register(t0);
cbuffer Params : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
};
struct PS {
    float4 pos : SV_POSITION;
    float4 scene : SCENE_POS;
};
float4 main(PS p) : SV_Target {
    int n = int(pointCount);
    if (n < 2) return float4(0, 0, 0, 0);

    float u = saturate(p.scene.x / viewportSize.x);
    float pos = u * (n - 1);
    int i = min(int(pos), n - 2);
    float left = Samples.Load(int3(i, 0, 0));
    float right = Samples.Load(int3(i + 1, 0, 0));
    float value = lerp(left, right, pos - i);

    float y = (0.5 - 0.4 * value) * viewportSize.y;
    float dx = viewportSize.x / (n - 1);
    float dy = (right - left) * 0.4 * viewportSize.y;
    float d = abs(p.scene.y - y) * dx / length(float2(dx, dy));
    float3 cool = float3(0.08, 0.85, 1.0);
    float3 warm = float3(1.0, 0.28, 0.12);
    float3 rgb = lerp(cool, warm, saturate(abs(value) * 1.5));
    float core = 1.0 - smoothstep(1.0, 2.0, d);
    float halo = 0.32 * (1.0 - smoothstep(0.0, 8.0, d));
    float a = max(core, halo);
    return float4(rgb * a, a);
}`;

const imageHeader = `
Texture2D<float4> Image : register(t0);
SamplerState ImageSampler : register(s0);
cbuffer ImageConstants : register(b0) {
    float2 viewportSize;
    float time;
    float frameStep;
};
struct Pixel {
    float4 pos : SV_POSITION;
    float4 scene : SCENE_POS;
    float4 tex : TEXEL_POS;
};
`;

const feedback = imageHeader + `
float4 main(Pixel p) : SV_Target {
    uint w, h;
    Image.GetDimensions(w, h);
    float2 uv = p.tex.xy - float2(0.0, 1.5 * frameStep / h);
    float4 old = Image.SampleLevel(ImageSampler, uv, 0);
    return old * pow(0.90, frameStep / 2.0);
}`;

const renderer = {
    shader,
    feedback,
    feedbackIntervalMs: 1000 / 30,
    feedbackPreview: true
};
let visual = null;
vis.CreateAsync(VisSourceType.Waveform, { points: 128, durationMs: 40 }, renderer)
    .then(v => { visual = v; window.Repaint(); })
    .catch(e => console.log("Visualization creation failed: " + e));

function on_paint(gr) {
    const w = window.Width, h = window.Height;
    gr.FillSolidRect(0, 0, w, h, 0xff101010);
    if (visual && w > 0 && h > 0) visual.Draw(gr, 0, 0, w, h);
}
setInterval(() => window.Repaint(), 16);
