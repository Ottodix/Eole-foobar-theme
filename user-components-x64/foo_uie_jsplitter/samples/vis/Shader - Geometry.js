include('docs/Flags.js');
window.DrawMode = 1;

// One four-vertex triangle strip per stereo pair. The only per-pixel
// work for a particle is inside its quad. Both stages see source b0/t0..t2.
const points = 1024;
const vertex = `
Texture2D<float> LeftPCM  : register(t0);
Texture2D<float> RightPCM : register(t1);
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
struct Output {
    float4 position : SV_POSITION;
    float2 local : TEXCOORD0;
    float3 tint : COLOR0;
};
Output main(uint vertexId : SV_VertexID, uint pairId : SV_InstanceID) {
    Output o;
    float2 corner = float2(vertexId & 1, vertexId >> 1) * 2.0 - 1.0;
    float l = LeftPCM.Load(int3(pairId, 0, 0));
    float r = RightPCM.Load(int3(pairId, 0, 0));
    float2 xy = float2(l - r, l + r) * 0.48;
    float side = min(viewportSize.x, viewportSize.y);
    float radius = clamp(side * 0.009, 3.0, 10.0);
    float2 clip = (xy * side + corner * 2.0 * radius) / viewportSize;
    o.position = float4(clip, 0, 1);
    if (pairId >= (uint)pointCount) o.position.x = 2.0;
    o.local = corner;
    o.tint = lerp(float3(0.08, 0.56, 1.0), float3(0.33, 1.0, 0.64),
                  saturate(abs(l + r)));
    return o;
}`;

const pixel = `
float4 main(float4 position : SV_POSITION, float2 local : TEXCOORD0,
            float3 tint : COLOR0) : SV_Target {
    float d = dot(local, local);
    float a = 0.5 * exp(-34.0 * d) + 0.065 * saturate(1.0 - d);
    return float4(tint * a, a);
}`;

const feedback = `
Texture2D History : register(t0);
cbuffer ImageConstants : register(b0) {
    float2 viewportSize;
    float time;
    float frameStep;
};
float4 main(float4 position : SV_POSITION, float4 scene : SCENE_POS,
            float4 uv : TEXEL_POS) : SV_Target {
    float3 rgb = History.Load(int3(int2(scene.xy), 0)).rgb;
    return float4(saturate(rgb * pow(0.86, frameStep) - 0.002), 1);
}`;

let visual = null;
vis.CreateAsync(VisSourceType.Vectorscope, { points }, {
    geometry: {
        vertex, pixel,
        topology: 'triangle-strip',
        vertexCount: 4,
        instanceCount: points,
        blend: 'additive'
    },
    feedback,
    stopOnPause: true
}).then(v => {
    visual = v;
    window.Repaint();
}).catch(e => console.log('Geometry creation failed. ' + e));

function on_paint(gr) {
    const w = window.Width, h = window.Height;
    if (w <= 0 || h <= 0) return;
    gr.FillSolidRect(0, 0, w, h, 0xff000000);
    if (visual) visual.Draw(gr, 0, 0, w, h);
}

setInterval(() => {
    if (visual && window.IsVisible) window.Repaint();
}, 16);
