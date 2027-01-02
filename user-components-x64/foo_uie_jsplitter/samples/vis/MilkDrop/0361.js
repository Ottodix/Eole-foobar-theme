// MilkDrop 0361 — XorDev solarized lattice. Keep the 50×7 march inside the composite crop plus a blur guard band.
// Only q2 and the last mid value are recursive. Integrate on every display frame.
MilkDropPresets["0361"] = function (TARGET_FPS) {
    const source = {
        "leftChannel": 0,
        "rightChannel": 1,
        "durationMs": 40,
        "points": 1024,
        "relativeBandAnalysis": true
    };
    const vertex0 = `
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
StructuredBuffer<float4> Wave : register(t3);
float4 Clip(float2 p) {
    return float4(p/viewportSize*float2(2,-2)+float2(-1,1),0,1);
}
Texture2D<float> Bands:register(t2);
float3 PackUnit(float v) {
    float3 p = frac(min(saturate(v), .999999) * float3(1, 255, 65025));
    return p - p.yzz * float3(1.0 / 255, 1.0 / 255, 0);
}
float3 PackPositive(float v) {
    v = max(v, 0);
    return PackUnit(v / (1 + v));
}
struct Sprite { float4 pos:SV_POSITION; float4 colour:COLOR0; };
Sprite main(uint id:SV_VertexID,uint k:SV_InstanceID) {
    float2 corner=float2(id&1u,id>>1u);
    Sprite o;
    o.pos=Clip(float2(1,0)+corner); o.colour=float4(PackPositive(Bands.Load(int3(1,0,0)).r),1);
    return o;
}`;

    const pixel0 = `
float4 main(float4 pos:SV_POSITION, float4 colour:COLOR0):SV_Target {
    return colour;
}`;

    const image = `
Texture2D<float4> Frame : register(t0);
SamplerState LinearFilter : register(s0);
cbuffer ImageConstants : register(b0) {
    float2 viewportSize;
    float time;
    float frameStep;
};
struct PSInput {
    float4 pos : SV_POSITION;
    float4 scene : SCENE_POS;
    float4 tex : TEXEL_POS;
};
float3 Tap(float2 uv){
    return Frame.SampleLevel(LinearFilter,uv,0).rgb;
}
`;
    // Blur the raymarch before writing the private mid register.
    // Tap distances use the dimensions of the preceding stage.
    const filter = image + `
float2 PixelSize(){
    uint width,height;
    Frame.GetDimensions(width,height);
    return 1.0/float2(width,height);
}
float3 Pair(float2 uv,float2 offset){
    return Tap(uv-offset)+Tap(uv+offset);
}
`;
    const horizontal = filter + `
float4 main(PSInput input):SV_Target {
    float2 d=PixelSize();
    float2 p=input.tex.xy+d;
    float2 axis=float2(d.x,0);
    float3 sum=7.8*Pair(p,axis*(7.6/7.8))
              +6.4*Pair(p,axis*(2.0+5.8/6.4))
              +3.1*Pair(p,axis*(4.0+2.4/3.1))
              +    Pair(p,axis*6.6);
    return float4(sum/36.6,1);
}`;
    const vertical = darken => filter + `
float4 main(PSInput input):SV_Target {
    float2 d=PixelSize();
    float2 p=input.tex.xy+float2(d.x,0);
    float2 axis=float2(0,d.y);
    float3 c=(14.2*Pair(p,axis*(12.8/14.2))
             +4.1*Pair(p,axis*(2.0+2.0/4.1)))/36.6;
${darken ? `    float2 margin=min(input.tex.xy,1.0-input.tex.xy);
    c*=0.750+0.250*saturate(5.0*sqrt(max(0.0,min(margin.x,margin.y))));
` : ''}    return float4(c,1);
}`;

    const feedback = `
Texture2D Previous : register(t0);
cbuffer C : register(b0) {
    float2 viewportSize;
    float time;
    float frameStep;
};
struct I {
    float4 p : SV_POSITION;
    float4 s : SCENE_POS;
    float4 t : TEXEL_POS;
};
float DecodeUnit(float3 p) {
    return dot(p, float3(1, 1.0 / 255, 1.0 / 65025));
}
float DecodePositive(float3 p) {
    float u = min(DecodeUnit(p), .999999);
    return u / (1 - u);
}
float3 PackUnit(float v) {
    float3 p = frac(min(saturate(v), .999999) * float3(1, 255, 65025));
    return p - p.yzz * float3(1.0 / 255, 1.0 / 255, 0);
}
float3 PackPositive(float v) {
    v = max(v, 0);
    return PackUnit(v / (1 + v));
}
float4 main(I input) : SV_Target {
    int2 pixel = int2(floor(input.s.xy));
    float step30 = max(frameStep * .5, .0001);
    float oldQ = DecodePositive(Previous.Load(int3(0, 0, 0)).rgb),
          mid = DecodePositive(Previous.Load(int3(1, 0, 0)).rgb);
    float keep = pow(.92, step30);
    float q2 = oldQ * keep + mid * (1 - keep);
    if (all(pixel == 0))
        return float4(PackPositive(q2), 1);
    float2 size = max(viewportSize, float2(1, 1)), frag = input.s.xy;
    [branch] if(any(abs(frag-.5*size)>.44*size+32))return float4(0,0,0,1);
    float3 FC = float3(frag, .7), p = 0;
    float z = 0, f = 0;
    float2 outColor = 0;
    [fastopt] for (int iter = 0; iter < 50; ++iter) {
        f = .0052 + .08 * abs(length(p) - 5.7);
        z += f;
        outColor += (p.xy / z + q2) / f;
        p = z * (FC * 2 - float3(size.x, size.y, size.y)) / size.y;
        p.z += 9;
        [unroll] for (int j = 1; j <= 7; ++j) {
            float jf = (float)j;
            p += sin(round(p.zxy / .02) * .02 * jf - time) / jf;
        }
    }
    outColor = tanh(outColor / 2420);
    return float4(saturate(outColor), 0, 1);
}`;

    const post = `
SamplerState BlurSampler : register(s0);
Texture2D<float4> Level1 : register(t4);
float3 Soft1(float2 uv){return Level1.SampleLevel(BlurSampler,uv,0).rgb;}
Texture2D Frame : register(t0);
cbuffer C : register(b0) {
    float2 viewportSize;
    float time;
    float frameStep;
};
struct I {
    float4 p : SV_POSITION;
    float4 s : SCENE_POS;
    float4 t : TEXEL_POS;
};
float3 H(float2 u) {
    return Frame.SampleLevel(BlurSampler, saturate(u), 0).rgb;
}
float4 main(I input) : SV_Target {
    float2 z = max(viewportSize, float2(1, 1)), u = 1 - input.s.xy / z;
    u = .5 + (u - .5) * .88;
    float3 sharp = H(u), blur = Soft1(u);
    float3 r = lerp(sharp.y * float3(.6, 0, 0), lerp(1, float3(1, 0, 0), blur.y), sharp.x * .6);
    r = r * (1 - r) * 4;
    r = 1 - r;
    return float4(saturate(r), 1);
}`;

    return {
        name: "0361", seedFeedback: false, sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1 }
            ],
            passes: [
                { shader: horizontal, input: "warp", scale: 0.5 },
                { shader: vertical(true), input: 0, scale: 0.25 }
            ],
            feedback,
            post: { shader: post, inputs: [1] }
        }
    };
};
