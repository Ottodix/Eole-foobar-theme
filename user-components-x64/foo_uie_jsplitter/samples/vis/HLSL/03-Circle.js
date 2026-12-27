include('docs/Flags.js');
window.DrawMode = 1; // Shader visualizations require Direct2D.

const shader = `
cbuffer Params : register(b0) {
    float2 viewportSize;
};
struct PS {
    float4 clipSpacePos : SV_POSITION;
    float4 sceneSpacePos : SCENE_POS;
};
float4 main(PS p) : SV_Target {
    float2 offset = p.sceneSpacePos.xy - viewportSize * 0.5;
    float radius = min(viewportSize.x, viewportSize.y) * 0.25;
    float d = length(offset);
    float a = 1.0 - smoothstep(radius - 0.5, radius + 0.5, d);
    return float4(0.4, 0.9, 0.6, 1.0) * a;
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
