// MilkDrop 0114 — Mode 1. Prime stereo once, emit up to 479 additive dots and draw the dark diamond last.
// Six samples of the travelling mesh continue between emissions.
MilkDropPresets["0114"] = function (TARGET_FPS) {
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
float2 ReadWavePoint(int vertex, int sourceStart, float2 size,
                     float2 waveCenter, inout float leftSmooth,
                     inout float rightSmooth, inout float sumSquares) {
    const float waveScale = 3.436;
    const float smoothing = 0.540;
    float leftRaw = clamp(LeftPCM.Load(
        int3(sourceStart + vertex + 32, 0, 0)).r, -1.0, 1.0);
    float rightRaw = clamp(RightPCM.Load(
        int3(sourceStart + vertex, 0, 0)).r, -1.0, 1.0);
    sumSquares += leftRaw * leftRaw + rightRaw * rightRaw;
    leftSmooth = leftRaw * waveScale * (1.0 - smoothing) +
                 leftSmooth * smoothing;
    rightSmooth = vertex == 0
        ? rightRaw * waveScale
        : rightRaw * waveScale * (1.0 - smoothing) +
          rightSmooth * smoothing;
    float radius = 0.53 + 0.43 * rightSmooth - 0.4;
    float angle = leftSmooth * 1.57 + time * 2.3;
    float radiusPixels = 0.5 * min(size.x, size.y) * radius;
    return waveCenter + radiusPixels * float2(cos(angle), sin(angle));
}
float2 WarpVertexUV(float2 uvOriginal, float2 size, float step30) {
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float2 vertexPos = float2(2.0 * uvOriginal.x - 1.0,
                              1.0 - 2.0 * uvOriginal.y);
    float mathX = 0.5 + vertexPos.x * aspect.x * 0.5;
    float mathY = 0.5 - vertexPos.y * aspect.y * 0.5;
    float zoom = 1.01035 + 0.01 * (
        0.6 * sin(0.3131 * time + 2.0) +
        0.4 * sin(-0.479 * time + 4.0));
    float rotation = 0.01 * (
        0.60 * sin(0.181 * time) + 0.09 * sin(-0.279 * time));
    float zoomStep = pow(max(zoom, 0.0001), step30);
    float rotationStep = rotation * step30;
    float2 uv = float2(
        0.5 + vertexPos.x * aspect.x * 0.5 / zoomStep,
        0.5 - vertexPos.y * aspect.y * 0.5 / zoomStep);
    float warpTime = time * 1.348;
    float4 factors = float4(
        11.68 + 4.0 * cos(warpTime * 1.413 + 10.0),
         8.77 + 3.0 * cos(warpTime * 1.113 +  7.0),
        10.54 + 3.0 * cos(warpTime * 1.233 +  3.0),
        11.49 + 4.0 * cos(warpTime * 0.933 +  5.0));
    const float warpScaleInverse = 1.0 / 1.160;
    float warpAmount = 0.08979 * 0.0035 * step30;
    float uDelta = sin(warpTime * 0.333 + warpScaleInverse *
        (vertexPos.x * factors.x - vertexPos.y * factors.w));
    uDelta += cos(warpTime * 0.753 - warpScaleInverse *
        (vertexPos.x * factors.y - vertexPos.y * factors.z));
    float vDelta = cos(warpTime * 0.375 - warpScaleInverse *
        (vertexPos.x * factors.z + vertexPos.y * factors.y));
    vDelta += sin(warpTime * 0.825 + warpScaleInverse *
        (vertexPos.x * factors.x + vertexPos.y * factors.w));
    uv += warpAmount * float2(uDelta, vDelta);
    float sineRotation;
    float cosineRotation;
    sincos(rotationStep, sineRotation, cosineRotation);
    float2 centered = uv - 0.5;
    uv = float2(cosineRotation * centered.x - sineRotation * centered.y,
                sineRotation * centered.x + cosineRotation * centered.y) + 0.5;
    float dx = (2.0 * cos(mathY * 29.37 - time * 1.9) +
                1.5 * cos(mathY * 77.55 - time * 2.1)) / size.x;
    float dy = (2.0 * cos(mathX * 33.21 - time * 1.7) +
                1.5 * cos(mathX * 78.32 - time * 2.4)) / size.y;
    uv -= float2(dx, dy) * step30;
    return 0.5 + (uv - 0.5) / aspect;
}
[numthreads(256,1,1)]
void main(uint i:SV_GroupIndex){
    uint width,height;
    Previous.GetDimensions(width,height);
    float2 dims=width>0u ? float2(width,height) : viewportSize;
    float fraction=frameStep*.5;
    [loop] for(uint idx=i;idx<1813u;idx+=256u) {
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        Wave[241u+idx]=float4(WarpVertexUV(coord,dims,fraction),0,1);
    }
    if(i!=0u||frameStep<2)return;
    float2 size=viewportSize;
    float motionTime = time * 6.0;
    float2 waveCenter = size * float2(
        0.5 + 0.3 * (0.6 * sin(0.374 * motionTime) +
                     0.4 * sin(0.294 * motionTime)),
        0.5 + 0.3 * (0.6 * sin(0.393 * motionTime) +
                     0.4 * sin(0.223 * motionTime)));
    int count = (int)pointCount;
    int usable = min(count, 576);
    int vertexCount = min(240, usable - 32);
    if(vertexCount<3)return;
    float3 presetColor = saturate(float3(
        0.5 + 0.65 * (0.6 * sin(1.437 * time) +
                      0.4 * sin(0.970 * time)),
        0.5 + 0.65 * (0.6 * sin(1.344 * time) +
                      0.4 * sin(0.841 * time)),
        0.5 + 0.65 * (0.6 * sin(1.251 * time) +
                      0.4 * sin(1.055 * time))));
    float colorMaximum = max(max(presetColor.r, presetColor.g), presetColor.b);
    if (colorMaximum > 0.01) presetColor /= colorMaximum;
    presetColor = floor(saturate(presetColor) * 255.0 + 0.5) / 255.0;
    float relativeVolume = (
        RelativeBands.Load(int3(0, 0, 0)).r +
        RelativeBands.Load(int3(1, 0, 0)).r +
        RelativeBands.Load(int3(2, 0, 0)).r) * 0.333;
    float waveAlpha = saturate(
        0.220 * 1.25 * (relativeVolume - 0.970) / (1.800 - 0.970));
    // Retain the smoothed bass and midrange response between attacks.
    float body = 0.5 * (RelativeBands.Load(int3(3, 0, 0)).r +
                        RelativeBands.Load(int3(4, 0, 0)).r);
    float support = 0.09 * smoothstep(0.45, 1.25, lerp(relativeVolume, body, 0.60));
    // Relative bands can read 1 even in silence. Gate on actual signal.
    float signal = RelativeBands.Load(int3(6, 0, 0)).r +
                   RelativeBands.Load(int3(7, 0, 0)).r +
                   RelativeBands.Load(int3(8, 0, 0)).r;
    if (signal <= 0.001) return;
    int sourceStart = max(count - usable, 0);
    const float waveScale = 3.436;
    const float smoothing = 0.540;
    float leftRaw = clamp(
        LeftPCM.Load(int3(sourceStart, 0, 0)).r, -1.0, 1.0);
    float leftSmooth = leftRaw * waveScale;
    [loop]
    for (int primeIndex = 1; primeIndex < 32; ++primeIndex) {
        leftRaw = clamp(LeftPCM.Load(
            int3(sourceStart + primeIndex, 0, 0)).r, -1.0, 1.0);
        leftSmooth = leftRaw * waveScale * (1.0 - smoothing) +
                     leftSmooth * smoothing;
    }
    float rightSmooth = 0.0;
    float sumSquares = 0.0;
    float2 below = ReadWavePoint(
        0, sourceStart, size, waveCenter, leftSmooth, rightSmooth, sumSquares);
    float2 a = below;
    float2 b = ReadWavePoint(
        1, sourceStart, size, waveCenter, leftSmooth, rightSmooth, sumSquares);
    [loop] for(int j=0;j<vertexCount-1;j++){
        float2 next=b;
        if(j+2<vertexCount)next=ReadWavePoint(j+2,sourceStart,size,waveCenter,leftSmooth,rightSmooth, sumSquares);
        Wave[j]=float4(a,(-.15*below+1.15*a+1.15*b-.15*next)*.5);
        below=a; a=b; b=next;
    }
    Wave[vertexCount-1]=float4(a,a);

    // The relative bands settle near 1 on a dense mix. Measure the same
    // stereo pairs that produced the dots, before smoothing or gain.
    float rms = sqrt(sumSquares / (2.0 * vertexCount));
    float activity = smoothstep(0.006, 0.058, rms);
    waveAlpha = max(waveAlpha, support);
    // Lift the quiet end and leave attacks at 0.33 and above untouched.
    waveAlpha += 0.5 * activity * max(0.0, 0.33 - waveAlpha);
    waveAlpha *= smoothstep(0.001, 0.01, signal);
    if (waveAlpha < 0.004) return;
    waveAlpha = floor(waveAlpha * 255.0 + 0.5) / 255.0;
    Wave[240]=float4(presetColor*waveAlpha,vertexCount);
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
    float4 pair=Wave[k>>1u],style=Wave[240];
    float2 p=(k&1u)?pair.zw:pair.xy;
    if(k+1u>=uint(style.w)*2u)p=-10;
    o.pos=Clip(p+(corner-.5)*(viewportSize.x>=512?2:1));
    o.colour=float4(style.rgb,0);
    return o;
}`;

    const pixel0 = `
float4 main(float4 pos:SV_POSITION, float4 colour:COLOR0):SV_Target {
    return colour;
}`;

    const vertex1 = `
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
    float radius=max(1,.025*min(viewportSize.x,viewportSize.y));
    o.pos=Clip(.5*viewportSize+(corner*2-1)*radius);
    o.colour=float4(corner*2-1,saturate(frameStep*.5),0);
    return o;
}`;

    const pixel1 = `
float4 main(float4 pos:SV_POSITION,float4 v:COLOR0):SV_Target {
    float alpha=saturate(1-dot(abs(v.xy),float2(1,1)))*(3.0/32.0);
    return float4(0,0,0,1-pow(1-alpha,v.z));
}`;

    const feedback = `
Texture2D Previous : register(t0);
SamplerState PreviousSampler : register(s0);
cbuffer FeedbackConstants : register(b0) {
    float2 viewportSize;
    float time;
    float frameStep;
};
struct VS_OUTPUT {
    float4 clipSpacePos : SV_POSITION;
    float4 sceneSpacePos : SCENE_POS;
    float4 texelSpacePos : TEXEL_POS;
};
float3 HistoryWrap(float2 uv) {
    return Previous.SampleLevel(PreviousSampler, frac(uv), 0.0).rgb;
}
float2 WarpVertexUV(float2 uvOriginal, float2 size, float step30) {
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float2 vertexPos = float2(2.0 * uvOriginal.x - 1.0,
                              1.0 - 2.0 * uvOriginal.y);
    float mathX = 0.5 + vertexPos.x * aspect.x * 0.5;
    float mathY = 0.5 - vertexPos.y * aspect.y * 0.5;
    float zoom = 1.01035 + 0.01 * (
        0.6 * sin(0.3131 * time + 2.0) +
        0.4 * sin(-0.479 * time + 4.0));
    float rotation = 0.01 * (
        0.60 * sin(0.181 * time) + 0.09 * sin(-0.279 * time));
    float zoomStep = pow(max(zoom, 0.0001), step30);
    float rotationStep = rotation * step30;
    float2 uv = float2(
        0.5 + vertexPos.x * aspect.x * 0.5 / zoomStep,
        0.5 - vertexPos.y * aspect.y * 0.5 / zoomStep);
    float warpTime = time * 1.348;
    float4 factors = float4(
        11.68 + 4.0 * cos(warpTime * 1.413 + 10.0),
         8.77 + 3.0 * cos(warpTime * 1.113 +  7.0),
        10.54 + 3.0 * cos(warpTime * 1.233 +  3.0),
        11.49 + 4.0 * cos(warpTime * 0.933 +  5.0));
    const float warpScaleInverse = 1.0 / 1.160;
    float warpAmount = 0.08979 * 0.0035 * step30;
    float uDelta = sin(warpTime * 0.333 + warpScaleInverse *
        (vertexPos.x * factors.x - vertexPos.y * factors.w));
    uDelta += cos(warpTime * 0.753 - warpScaleInverse *
        (vertexPos.x * factors.y - vertexPos.y * factors.z));
    float vDelta = cos(warpTime * 0.375 - warpScaleInverse *
        (vertexPos.x * factors.z + vertexPos.y * factors.y));
    vDelta += sin(warpTime * 0.825 + warpScaleInverse *
        (vertexPos.x * factors.x + vertexPos.y * factors.w));
    uv += warpAmount * float2(uDelta, vDelta);
    float sineRotation;
    float cosineRotation;
    sincos(rotationStep, sineRotation, cosineRotation);
    float2 centered = uv - 0.5;
    uv = float2(cosineRotation * centered.x - sineRotation * centered.y,
                sineRotation * centered.x + cosineRotation * centered.y) + 0.5;
    float dx = (2.0 * cos(mathY * 29.37 - time * 1.9) +
                1.5 * cos(mathY * 77.55 - time * 2.1)) / size.x;
    float dy = (2.0 * cos(mathX * 33.21 - time * 1.7) +
                1.5 * cos(mathX * 78.32 - time * 2.4)) / size.y;
    uv -= float2(dx, dy) * step30;
    return 0.5 + (uv - 0.5) / aspect;
}
StructuredBuffer<float4> MeshData : register(t3);
float2 AtVertex(uint idx,float2 dims,float fraction){
    float4 data=MeshData[241u+idx];
    [branch] if(data.w==0){
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        return WarpVertexUV(coord,dims,fraction);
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
float4 main(VS_OUTPUT input) : SV_Target {
    float2 size = max(viewportSize, float2(1.0, 1.0));
    float step30 = max(frameStep * 0.5, 0.0005);
    float2 uvOriginal = input.sceneSpacePos.xy / size;
    float2 texelUv = input.texelSpacePos.xy;
    float2 meshUv = MeshUV(uvOriginal, size, step30);
    float2 uv = texelUv + (meshUv - uvOriginal);
    float3 result = HistoryWrap(texelUv);
    result = max(result, HistoryWrap(lerp(texelUv, uv, 0.2)));
    result = max(result, HistoryWrap(lerp(texelUv, uv, 0.4)));
    result = max(result, HistoryWrap(lerp(texelUv, uv, 0.6)));
    result = max(result, HistoryWrap(lerp(texelUv, uv, 0.8)));
    result = max(result, HistoryWrap(uv));
    float fadeLevels = 4.0 * step30;
    float fadePhase = frac(frac(time) * 120.0 + 0.381966);
    float fadeCorrection = floor(fadeLevels + fadePhase) - fadeLevels;
    result -= 0.016 * step30 + fadeCorrection / 255.0;
    return float4(saturate(result), 1.0);
}`;

    return {
        name: "0114", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 2054, groups: 1 },
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 479 },
                { vertex: vertex1, pixel: pixel1, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1 }
            ],
            directFeedback: true,
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            feedback
        }
    };
};
