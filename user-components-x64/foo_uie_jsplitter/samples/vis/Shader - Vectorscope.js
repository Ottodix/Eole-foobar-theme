include('docs/Flags.js');
window.DrawMode = 1;
// Render one small quad per stereo pair, then fade and tint the history.
// Source-over accumulates coincident hits and glow within the PCM window.
// The 8-bit history combines both intensities, so very faint trails can
// differ from the built-in vectorscope's higher precision compute path.

vis.UpdateIntervalMs = 16; // Default: 16 ms; allowed: unsigned integer 1..4294967295 ms.

// Built-in defaults for the visible shape: pointSize=1, scale=1,
// aspectScale=true, glowStrength=0.4, glowRadius=4, persistenceMs=300.
// These are constants inside the HLSL demonstration, not new API options.

// Default colors are resolved from the current DUI/CUI text color.
const textColor = window.InstanceType === UIInstanceType.DefaultUI ?
    window.GetColourDUI(ColourTypeDUI.text) : window.GetColourCUI(ColourTypeCUI.text);

// Match the background as well, so theme-colored content remains visible.
const backgroundColor = window.InstanceType === UIInstanceType.DefaultUI ?
    window.GetColourDUI(ColourTypeDUI.background) : window.GetColourCUI(ColourTypeCUI.background);

// Convert the theme's ARGB value into compile-time HLSL literals.
const colorComponent = shift => (((textColor >>> shift) & 255) / 255).toFixed(6);
const tint = `float3(${colorComponent(16)}, ${colorComponent(8)}, ${colorComponent(0)})`;
const themeAlpha = colorComponent(24);

// Each instance uses the same four corners. The 7 x 7 footprint contains
// all pixel centers strictly inside the four-pixel glow radius.
const vertex = `
Texture2D<float> LeftPCM : register(t0);
Texture2D<float> RightPCM : register(t1);
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
};
struct Output {
    float4 position : SV_POSITION;
    float2 delta : TEXCOORD0;
};
Output main(uint vertexId : SV_VertexID, uint pairId : SV_InstanceID) {
    Output o;
    if (pairId >= (uint)pointCount) {
        o.position = float4(2, 2, 0, 1);
        o.delta = 0;
        return o;
    }
    float l = LeftPCM.Load(int3(pairId, 0, 0));
    float r = RightPCM.Load(int3(pairId, 0, 0));
    float2 center = viewportSize * 0.5;
    float2 radius = max(0.0, center - 5.5);
    float2 spot = center + 0.5 * float2(l - r, -(l + r)) * radius;
    float2 snapped = floor(spot + 0.5) + 0.5;
    float2 corner = float2(vertexId & 1, vertexId >> 1) * 2.0 - 1.0;
    o.delta = corner * 3.5;
    float2 uv = (snapped + o.delta) / viewportSize;
    o.position = float4(uv * float2(2, -2) + float2(-1, 1), 0, 1);
    return o;
}`;

const pixel = `
float4 main(float4 position : SV_POSITION, float2 delta : TEXCOORD0) : SV_Target {
    float d2 = dot(delta, delta);
    float core = d2 < 0.25 ? 0.55 : 0.0;
    float weight = saturate(1.0 - d2 / 16.0);
    float glow = 0.22 * 0.4 * weight * weight;
    float coverage = core + glow * (1.0 - core);
    return float4(coverage, coverage, coverage, coverage);
}`;

// Feedback pass: previous image (t0/s0), one step per Draw().
// frameStep is measured in 60-Hz frames; exp(-3*dt/300ms) matches the
// built-in's persistence equation. The tiny subtraction prevents 8-bit
// history from retaining nearly invisible pixels forever after quantization.
const feedbackShader = `
Texture2D Previous : register(t0);
SamplerState PreviousSampler : register(s0);
cbuffer ImageConstants : register(b0) {
    float2 viewportSize;
    float time;
    float frameStep;
};
struct PSInput {
    float4 clipSpacePos : SV_POSITION;
    float4 sceneSpacePos : SCENE_POS;
    float4 texelSpacePos : TEXEL_POS;
};
float4 main(PSInput input) : SV_Target {
    float4 previous = Previous.SampleLevel(PreviousSampler,
                                          input.texelSpacePos.xy, 0.0);
    float fade = exp(-3.0 * (frameStep * (1000.0 / 60.0)) / 300.0);
    // The native history bitmap is cleared to opaque black: alpha is always 1.
    // Luminance (RGB), not alpha, carries the accumulated signal.
    float coverage = max(0.0, previous.r * fade -
                        (0.5 / 255.0) * saturate(frameStep));
    return float4(coverage, coverage, coverage, coverage);
}`;

// Post pass: tint the saved grayscale intensity without changing history.
// RGB is premultiplied by alpha, as required by the shader image pipeline.
const postShader = `
Texture2D History : register(t0);
SamplerState HistorySampler : register(s0);
cbuffer ImageConstants : register(b0) {
    float2 viewportSize;
    float time;
    float frameStep;
};
struct PSInput {
    float4 clipSpacePos : SV_POSITION;
    float4 sceneSpacePos : SCENE_POS;
    float4 texelSpacePos : TEXEL_POS;
};
float4 main(PSInput input) : SV_Target {
    float4 previous = History.SampleLevel(HistorySampler,
                                         input.texelSpacePos.xy, 0.0);
    // Read history luminance, since the history bitmap is opaque.
    float opacity = saturate(previous.r * ${themeAlpha});
    float3 color = ${tint};
    return float4(color * opacity, opacity);
}`;

// Native vectorscope source settings are all at their API defaults.
const source = {
    leftChannel: 0, // Default: 0; also accepts a vis.AudioFormat channel name; "mix" is invalid.
    rightChannel: 1, // Default: 1; also accepts a vis.AudioFormat channel name; "mix" is invalid.
    durationMs: 40, // Default: 40; allowed: integer 10..500 ms.
    points: 1024 // Default: 1024; allowed: integer 32..8192.
};

let vectorscope = null;
vis.CreateAsync(VisSourceType.Vectorscope, source, {
    geometry: {
        vertex, pixel,
        topology: 'triangle-strip',
        vertexCount: 4,
        instanceCount: source.points
    },
    feedback: feedbackShader,
    post: postShader,
    stopOnPause: true // Default: false; allowed: true or false. Freeze the accumulated vectorscope image on pause.
})
    .then(value => {
        vectorscope = value;
        window.Repaint();
    })
    .catch(error => console.log("Vectorscope shader pipeline failed: " + error));

function on_paint(gr) {
    const w = window.Width, h = window.Height;
    gr.FillSolidRect(0, 0, w, h, backgroundColor);
    if (vectorscope && w > 0 && h > 0)
        vectorscope.Draw(gr, 0, 0, w, h);
}

setInterval(() => window.Repaint(), 33);
