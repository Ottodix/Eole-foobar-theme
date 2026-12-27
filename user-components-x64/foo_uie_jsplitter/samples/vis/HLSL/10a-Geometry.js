include('docs/Flags.js');
window.DrawMode = 1; // Shader visualizations require Direct2D.

const vertex = `
Texture2D<float> Samples : register(t0);
cbuffer Params : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
};
struct Out {
    float4 pos : SV_POSITION;
    float2 data : TEXCOORD0;
};
Out main(uint v : SV_VertexID, uint id : SV_InstanceID) {
    Out o;
    int i = int(id);
    if (i + 1 >= int(pointCount)) {
        o.pos = float4(2, 2, 0, 1);
        o.data = float2(0, 0);
        return o;
    }
    float left = Samples.Load(int3(i, 0, 0));
    float right = Samples.Load(int3(i + 1, 0, 0));
    float side = float(v & 1u);
    float edge = (v < 2u) ? -8.0 : 8.0;
    float dx = viewportSize.x / (pointCount - 1.0);
    float dy = (right - left) * 0.4 * viewportSize.y;
    float value = lerp(left, right, side);
    float x = (i + side) * dx;
    float y = (0.5 - 0.4 * value) * viewportSize.y;
    y += edge * length(float2(dx, dy)) / dx;
    float2 uv = float2(x, y) / viewportSize;
    o.pos = float4(2.0 * uv.x - 1.0, 1.0 - 2.0 * uv.y, 0, 1);
    o.data = float2(edge, value);
    return o;
}`;

const pixel = `
float4 main(float4 pos : SV_POSITION, float2 data : TEXCOORD0) : SV_Target {
    float d = abs(data.x);
    float value = data.y;
    float3 cool = float3(0.08, 0.85, 1.0);
    float3 warm = float3(1.0, 0.28, 0.12);
    float3 rgb = lerp(cool, warm, saturate(abs(value) * 1.5));
    float core = 1.0 - smoothstep(1.0, 2.0, d);
    float halo = 0.32 * (1.0 - smoothstep(0.0, 8.0, d));
    float a = max(core, halo);
    return float4(rgb * a, a);
}`;

const geometry = {
    vertex, pixel, topology: "triangle-strip",
    vertexCount: 4, instanceCount: 127
};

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
    geometry,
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
