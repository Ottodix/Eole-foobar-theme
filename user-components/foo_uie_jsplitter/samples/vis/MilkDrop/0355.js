// MilkDrop 0355 — XorDev. Direct plasma with two independent accumulators and live bass.
MilkDropPresets["0355"] = function (TARGET_FPS) {
    const source = {
        "leftChannel": 0,
        "rightChannel": 1,
        "durationMs": 40,
        "points": 1024,
        "relativeBandAnalysis": true
    };
    const shader = `
Texture2D<float> Bands : register(t2);
cbuffer C : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
struct I {
    float4 p : SV_POSITION;
    float4 s : SCENE_POS;
};
float4 main(I input) : SV_Target {
    float2 size = max(viewportSize, float2(1, 1)), uv = input.s.xy / size;
    float bassAtt = max(0,Bands.Load(int3(3,0,0)).r);
    float aspect = size.x / size.y;
    float2 p = (uv - .5) * 1.8 * float2(aspect, 1);
    float2 d = float2(-1, 1);
    float2 q = 5 * p - d;
    float den = .5 + 5 / max(dot(q, q), 1e-6);
    float2 c = mul(p, float2x2(1, 1, d.x / den, d.y / den));
    float2 v = c;
    float a = log(max(length(v), 1e-6)) + time * .5;
    v = mul(v, float2x2(cos(a), cos(a + 33), cos(a + 11), cos(a))) * 5;
    float2 o = 0;
    [unroll] for (float index = 1; index < 9; index += 1) {
        o += sin(v) + 1;
        v += .9 * sin(float2(v.y, v.x) * index + time) / index + .5;
    }
    float delta = length(sin(v / .3) * .2 + c * float2(1, 2)) - 1;
    float ridge = .1 + .1 * delta * delta;
    float3 exponent = c.x * float3(.6, -.4 + bassAtt, 1.4);
    float3 result = 1 - exp(-exp(exponent) / max(o.xyy, 1e-5) / ridge / (1 + bassAtt * 5 * exp(.3 * c.y - dot(c, c))) /
                            (.03 + abs(length(p) - .7)) * .2);
    return float4(saturate(result.rgb), 1);
}`;

    return {
        name: "0355", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            shader
        }
    };
};
