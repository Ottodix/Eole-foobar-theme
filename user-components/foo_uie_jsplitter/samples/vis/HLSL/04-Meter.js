include('docs/Flags.js');
window.DrawMode = 1; // Shader visualizations require Direct2D.

const shader = `
Texture2D<float> Level : register(t0);
cbuffer Params : register(b0) {
    float2 viewportSize;
};
struct PS {
    float4 clipSpacePos : SV_POSITION;
    float4 sceneSpacePos : SCENE_POS;
};
float4 main(PS p) : SV_Target {
    float level = Level.Load(int3(0, 0, 0));
    float alpha = p.sceneSpacePos.x < level * viewportSize.x ? 1.0 : 0.0;
    return float4(0.4 * alpha, 0.9 * alpha, 0.6 * alpha, alpha);
}`;

const renderer = { shader };
let visual = null;
vis.CreateAsync(VisSourceType.PeakMeter, null, renderer)
    .then(v => { visual = v; window.Repaint(); })
    .catch(e => console.log("Visualization creation failed: " + e));

function on_paint(gr) {
    const w = window.Width, h = window.Height;
    gr.FillSolidRect(0, 0, w, h, 0xff101010);
    if (visual && w > 0 && h > 0) visual.Draw(gr, 0, 0, w, h);
}
setInterval(() => window.Repaint(), 33);
