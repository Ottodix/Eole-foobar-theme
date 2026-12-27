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
    float a = 1.0 - smoothstep(1.0, 2.0, d);
    return float4(0.4, 0.9, 0.6, 1.0) * a;
}`;

const renderer = { shader };
let visual = null;
vis.CreateAsync(VisSourceType.Waveform, { points: 128, durationMs: 40 }, renderer)
    .then(v => { visual = v; window.Repaint(); })
    .catch(e => console.log("Visualization creation failed: " + e));

function on_paint(gr) {
    const w = window.Width, h = window.Height;
    gr.FillSolidRect(0, 0, w, h, 0xff101010);
    if (visual && w > 0 && h > 0) visual.Draw(gr, 0, 0, w, h);
}
setInterval(() => window.Repaint(), 33);
