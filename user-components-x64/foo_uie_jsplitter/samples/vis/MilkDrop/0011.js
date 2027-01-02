// MilkDrop 0011 — Tunnel. Compute current bands, q1 and 48 x 36 UV once per pose.
// All 50 march steps and 7 octaves are retained at full resolution.
MilkDropPresets["0011"] = function (TARGET_FPS) {
    const source = {
        "leftChannel": 0,
        "rightChannel": 1,
        "durationMs": 40,
        "points": 1024,
        "relativeBandAnalysis": true
    };
    const compute = `
Texture2D<float> LeftPCM : register(t0);
Texture2D<float> RightPCM : register(t1);
Texture2D<float> RelativeBands : register(t2);
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
Texture2D<float4> Previous : register(t3);
RWStructuredBuffer<float4> Wave : register(u0);
static const float3 STATE_MAGIC = float3(0.1725, 0.5333, 0.9137);
float3 PackUnit(float value) {
    float3 packed = frac(min(saturate(value), 0.999999) *
                         float3(1.0, 255.0, 65025.0));
    return packed - packed.yzz *
        float3(1.0 / 255.0, 1.0 / 255.0, 0.0);
}
float UnpackUnit(float3 packed) {
    return dot(packed, float3(1.0, 1.0 / 255.0, 1.0 / 65025.0));
}
float3 PackPositive(float value) {
    value = max(value, 0.0);
    return PackUnit(value / (1.0 + value));
}
float UnpackPositive(float3 packed) {
    float value = min(UnpackUnit(packed), 0.99999);
    return value / max(1.0 - value, 0.00001);
}
float4 State(int pixel) {
    return Previous.Load(int3(pixel, 0, 0));
}
float2 WarpVertexUV(float2 uvOriginal, float2 size,
                    float zoom, float warpTime) {
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float2 vertexPos = float2(2.0 * uvOriginal.x - 1.0,
                              1.0 - 2.0 * uvOriginal.y);
    float2 uv = 0.5 + (uvOriginal - 0.5) / max(zoom, 0.0001);
    float4 factors = float4(
        11.68 + 4.0 * cos(warpTime * 1.413 + 10.0),
         8.77 + 3.0 * cos(warpTime * 1.113 +  7.0),
        10.54 + 3.0 * cos(warpTime * 1.233 +  3.0),
        11.49 + 4.0 * cos(warpTime * 0.933 +  5.0));
    const float scaleInverse = 1.0 / 1.331;
    float uDelta = sin(warpTime * 0.333 + scaleInverse *
        (vertexPos.x * factors.x - vertexPos.y * factors.w));
    uDelta += cos(warpTime * 0.753 - scaleInverse *
        (vertexPos.x * factors.y - vertexPos.y * factors.z));
    float vDelta = cos(warpTime * 0.375 - scaleInverse *
        (vertexPos.x * factors.z + vertexPos.y * factors.y));
    vDelta += sin(warpTime * 0.825 + scaleInverse *
        (vertexPos.x * factors.x + vertexPos.y * factors.w));
    uv += 0.009 * 0.0035 * float2(
        uDelta / max(aspect.x, 0.0001),
        vDelta / max(aspect.y, 0.0001));
    return uv;
}
[numthreads(256,1,1)]
void main(uint i:SV_GroupIndex){
    uint width,height;
    Previous.GetDimensions(width,height);
    float2 dims=width>0u ? float2(width,height) : viewportSize;
    float fraction=frameStep*.5;
    float volume=.25*(RelativeBands.Load(int3(0,0,0))+RelativeBands.Load(int3(1,0,0))+RelativeBands.Load(int3(2,0,0)));
    [loop] for(uint idx=i;idx<1813u;idx+=256u) {
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        Wave[3u+idx]=float4(WarpVertexUV(coord,dims,.9995+.015*volume,time),0,1);
    }
    if(i>0u) return;
    float q=all(abs(State(1).rgb-STATE_MAGIC)<.012)?UnpackPositive(State(0).rgb):0;
    q+=volume*.01*fraction;
    Wave[0]=float4(PackPositive(q),1);
    Wave[1]=float4(STATE_MAGIC,1);
    Wave[2]=float4(q,RelativeBands.Load(int3(3,0,0)),0,1);
}`;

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
struct Sprite { float4 pos:SV_POSITION; float4 colour:COLOR0; };
Sprite main(uint id:SV_VertexID,uint k:SV_InstanceID) {
    float2 corner=float2(id&1u,id>>1u);
    Sprite o;
    o.pos=Clip(corner*float2(2,1));
    o.colour=0;
    return o;
}`;

    const pixel0 = `
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
StructuredBuffer<float4> Wave : register(t3);
float4 main(float4 p:SV_POSITION):SV_Target {
    return Wave[0u+(uint)p.x];
}`;

    const feedback = `
Texture2D Previous : register(t0);
cbuffer FeedbackConstants : register(b0) {
    float2 viewportSize;
    float time;
    float frameStep;
};
struct PSInput {
    float4 clipSpacePos : SV_POSITION;
    float4 sceneSpacePos : SCENE_POS;
    float4 texelSpacePos : TEXEL_POS;
};
float2 WarpVertexUV(float2 uvOriginal, float2 size,
                    float zoom, float warpTime) {
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float2 vertexPos = float2(2.0 * uvOriginal.x - 1.0,
                              1.0 - 2.0 * uvOriginal.y);
    float2 uv = 0.5 + (uvOriginal - 0.5) / max(zoom, 0.0001);
    float4 factors = float4(
        11.68 + 4.0 * cos(warpTime * 1.413 + 10.0),
         8.77 + 3.0 * cos(warpTime * 1.113 +  7.0),
        10.54 + 3.0 * cos(warpTime * 1.233 +  3.0),
        11.49 + 4.0 * cos(warpTime * 0.933 +  5.0));
    const float scaleInverse = 1.0 / 1.331;
    float uDelta = sin(warpTime * 0.333 + scaleInverse *
        (vertexPos.x * factors.x - vertexPos.y * factors.w));
    uDelta += cos(warpTime * 0.753 - scaleInverse *
        (vertexPos.x * factors.y - vertexPos.y * factors.z));
    float vDelta = cos(warpTime * 0.375 - scaleInverse *
        (vertexPos.x * factors.z + vertexPos.y * factors.y));
    vDelta += sin(warpTime * 0.825 + scaleInverse *
        (vertexPos.x * factors.x + vertexPos.y * factors.w));
    uv += 0.009 * 0.0035 * float2(
        uDelta / max(aspect.x, 0.0001),
        vDelta / max(aspect.y, 0.0001));
    return uv;
}
StructuredBuffer<float4> MeshData : register(t3);
float2 AtVertex(uint idx,float2 dims,float fraction){
    float4 data=MeshData[3u+idx];
    [branch] if(data.w==0){
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        float volume=0;
        return WarpVertexUV(coord,dims,.9995+.015*volume,time);
    }
    return data.xy;
}
float2 MeshUV(float2 uv,float2 size,float step30){
    float2 scaled=saturate(uv)*float2(48,36);
    float2 cell=min(floor(scaled),float2(47,35));
    float2 f=scaled-cell;
    uint v=(uint)cell.x+(uint)cell.y*49u;
    bool lo=f.x+f.y<=1;
    float3 w=lo?float3(1-f.x-f.y,f.x,f.y):float3(1-f.y,1-f.x,f.x+f.y-1);
    return w.x*AtVertex(lo?v:v+1u,size,step30)
          +w.y*AtVertex(lo?v+1u:v+49u,size,step30)
          +w.z*AtVertex(lo?v+49u:v+50u,size,step30);
}
float Noise2(float2 p) {
    return sin(p.x * 3.0 + sin(p.y * 2.7)) *
           cos(p.y * 1.1 + cos(p.x * 2.3));
}
float Fractal(float3 p) {
    float2 q=p.xy+p.z*.5;
    float value = 0.0;
    float amplitude = 1.0;
    [unroll]
    for (int octave = 0; octave < 7; ++octave) {
        value += Noise2(q) * amplitude;
        q *= 2.0;
        amplitude *= 0.5;
    }
    return value;
}
float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1.0, 1.0));
    float step30 = max(frameStep * 0.5, 0.0001);
    float q1=MeshData[2].x;
    float bassAtt=MeshData[2].y;
    float2 uvOriginal = input.texelSpacePos.xy;
    float2 uv = MeshUV(uvOriginal, size, step30);
    uv = (uv - 0.5) * float2(size.x / size.y, 1.0);
    float3 ray = normalize(float3(uv.x, uv.y, 1.0));
    float3 accumulated = 0.0;
    float distanceAlongRay = 0.0;
    float distanceToSurface = 0.0;
    float noiseValue = 0.0;
    [loop]
    for (int march = 0; march < 50; ++march) {
        float3 p = distanceAlongRay * ray;
        p.z += time;
        float sineAngle;
        float cosineAngle;
        sincos(p.z, sineAngle, cosineAngle);
        p.xy = mul(p.xy, float2x2(
            cosineAngle, -sineAngle,
            sineAngle,  cosineAngle));
        noiseValue = Fractal(p + q1 * 0.5 + time * 0.1);
        distanceToSurface = length(p.xy) - 1.0 + noiseValue * 0.3;
        p.z = fmod(p.z, 5.0) - 3.0;
        distanceToSurface = abs(distanceToSurface) + 0.01;
        float3 color = float3(0.1, 0.3, 0.8) /
            (length(p.xy + noiseValue + bassAtt) * 0.8);
        color += float3(0.8, 0.4, 0.2) /
            (length(p.xz + noiseValue) * 0.5);
        color += float3(1.0, 1.0, 2.0) *
            (0.5 + 0.5 * sin(noiseValue + time));
        accumulated += color / distanceToSurface * 0.12;
        distanceAlongRay += distanceToSurface * 0.6;
    }
    return float4(tanh(accumulated * 0.001), 1.0);
}`;

    const post = `
Texture2D Frame : register(t0);
SamplerState Filter : register(s0);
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
    int2 pixel = int2(floor(input.sceneSpacePos.xy));
    if (pixel.y == 0 && pixel.x >= 0 && pixel.x < 2)
        return float4(0.0, 0.0, 0.0, 1.0);
    float3 color = Frame.SampleLevel(Filter, input.texelSpacePos.xy, 0.0).rgb;
    return float4(saturate(color * 2.0), 1.0);
}`;

    return {
        name: "0011", seedFeedback: false, sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 1816, groups: 1 },
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1 }
            ],
            directFeedback: true,
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            feedback,
            post
        }
    };
};
