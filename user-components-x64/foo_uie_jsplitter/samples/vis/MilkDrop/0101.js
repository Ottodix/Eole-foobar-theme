// MilkDrop 0101 — Mode 1. Prime the left filter by 32 samples and emit 479 strip vertices.
// Use the Y-up spiral convention and keep the three feather taps.
MilkDropPresets["0101"] = function (TARGET_FPS) {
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
groupshared float2 xy[240];
groupshared float2 stereo[272];
float2 WarpVertexUV(float2 uvOriginal, float2 size) {
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float2 vertexPos = float2(2.0 * uvOriginal.x - 1.0,
                              1.0 - 2.0 * uvOriginal.y);
    float step30 = max(frameStep * 0.5, 0.0005);
    float zoom = 1.065 + 0.013 * (
        0.6 * sin(0.339 * time) + 0.4 * sin(0.276 * time));
    float rotation = 0.020 * (
        0.6 * sin(0.381 * time) + 0.4 * sin(0.579 * time));
    rotation += 0.020 * (sin(2.134 * time) +
                          sin(1.7134 * time) + sin(2.834 * time));
    float cx = 0.5 + 0.003 * (
        0.6 * sin(0.471 * time) + 0.4 * sin(0.297 * time));
    float cy = 0.5 + 0.003 * (
        0.6 * sin(0.379 * time) + 0.4 * sin(0.351 * time));
    float dx = 0.002 * (
        0.6 * sin(0.234 * time) + 0.4 * sin(0.277 * time));
    dx += 0.0025 * (sin(1.134 * time) +
                    sin(0.7134 * time) + sin(2.334 * time));
    float dy = 0.0025 * (sin(1.8834 * time) +
                         sin(1.0144 * time) + sin(1.334 * time));
    float zoomStep = pow(max(zoom, 0.0001), step30);
    float rotationStep = rotation * step30;
    float2 uv = float2(
        0.5 + vertexPos.x * aspect.x * 0.5 / zoomStep,
        0.5 - vertexPos.y * aspect.y * 0.5 / zoomStep);
    float warpTime = time;
    float4 factors = float4(
        11.68 + 4.0 * cos(warpTime * 1.413 + 10.0),
         8.77 + 3.0 * cos(warpTime * 1.113 +  7.0),
        10.54 + 3.0 * cos(warpTime * 1.233 +  3.0),
        11.49 + 4.0 * cos(warpTime * 0.933 +  5.0));
    float warpAmount = 0.014587 * 0.0035;
    float uDelta = sin(warpTime * 0.333 +
        vertexPos.x * factors.x - vertexPos.y * factors.w);
    uDelta += cos(warpTime * 0.753 -
        vertexPos.x * factors.y + vertexPos.y * factors.z);
    float vDelta = cos(warpTime * 0.375 -
        vertexPos.x * factors.z - vertexPos.y * factors.y);
    vDelta += sin(warpTime * 0.825 +
        vertexPos.x * factors.x + vertexPos.y * factors.w);
    uv += warpAmount * step30 * float2(uDelta, vDelta);
    float sineRotation = sin(rotationStep);
    float cosineRotation = cos(rotationStep);
    float2 centered = uv - float2(cx, cy);
    uv = float2(cosineRotation * centered.x - sineRotation * centered.y,
                sineRotation * centered.x + cosineRotation * centered.y) +
         float2(cx, cy);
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
        Wave[241u+idx]=float4(WarpVertexUV(coord,dims),0,1);
    }
    // Only the saved step emits new PCM. Previews still warp the last wave.
    if(frameStep<2.0)return;
    uint n=(uint)clamp((int)pointCount-32,0,240);
    if(i==0u){
        Wave[2054]=float4(n,0,0,0);
        int first=max((int)pointCount-576,0);
        float2 v=0;
        [loop] for(int j=0;j<272;j++){
            int index=min(first+j,max(0,(int)pointCount-1));
            float2 samplePair=clamp(float2(LeftPCM.Load(int3(index,0,0)),RightPCM.Load(int3(index,0,0))),-1,1)*3.586525;
            v=j==0?samplePair:lerp(samplePair,v,.9);
            stereo[j]=v;
        }
        float3 presetColor = float3(
                0.7 + 0.2 * (0.9 * sin(2.753 * time) +
                             0.4 * sin(2.315 * time + 1.0)),
                0.65 + 0.1 * (0.9 * sin(3.183 * time + 3.0) +
                              0.4 * sin(2.006 * time + 4.0)),
                0.7 + 0.1 * (0.9 * sin(2.393 * time + 5.0) +
                             0.4 * sin(2.733 * time + 2.0)));
            presetColor = saturate(presetColor);
            presetColor /= max(max(presetColor.r, presetColor.g),
                               max(presetColor.b, 1e-4));
            float3 visibleColor = floor(saturate(presetColor) * 255.0 + 0.5) / 255.0;
            float relativeVolume = (
                RelativeBands.Load(int3(0, 0, 0)).r +
                RelativeBands.Load(int3(1, 0, 0)).r +
                RelativeBands.Load(int3(2, 0, 0)).r) * 0.333;
            float waveAlpha = saturate(
                1.200006 * 1.25 * (relativeVolume - 0.97) / (1.67 - 0.97));
            if (waveAlpha < 0.004) waveAlpha = 0.0;
            waveAlpha = floor(waveAlpha * 255.0 + 0.5) / 255.0;
        Wave[240]=float4(visibleColor*waveAlpha,waveAlpha);
    }
    GroupMemoryBarrierWithGroupSync();
    if(i<n){
        float angle=stereo[i+32u].x*1.57+time*2.3;
        float radius=.53+.43*stereo[i].y+(-.28);
        xy[i]=.5*viewportSize+.5*min(viewportSize.x,viewportSize.y)*radius*float2(cos(angle),-sin(angle));
    }
    GroupMemoryBarrierWithGroupSync();
    if(i<n){
        float2 m=.5*(-.15*xy[i>0u?i-1u:0u]+1.15*xy[i]+1.15*xy[min(i+1u,(n-1u)) ]-.15*xy[min(i+2u,(n-1u))]);
        Wave[0+i]=float4(xy[i],m);
    }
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
struct Strip {
    float4 pos:SV_POSITION;
    nointerpolation float4 ca:COLOR0;
    nointerpolation float4 cb:COLOR1;
    float2 uv:TEXCOORD0;
    nointerpolation float span:TEXCOORD1;
};
Strip main(uint id:SV_VertexID,uint k:SV_InstanceID) {
    uint layer=k/478u;
    uint j=k%478u;
    uint v=0u+(j>>1u);
    float4 pair=Wave[v];
    float2 a=(j&1u)?pair.zw:pair.xy;
    float2 b=(j&1u)?Wave[v+1u].xy:pair.zw;
    if(v+1u>=(uint)Wave[2054].x)a=b=-10;
    float4 ca=Wave[240],cb=ca;
    float span=length(b-a);
    float2 t=span>1e-6?(b-a)/span:float2(1,0);
    float2 q=float2((id&1u)?span+1.2:-1.2,(id&2u)?1.2:-1.2);
    Strip o;
    o.pos=Clip(a+t*q.x+float2(-t.y,t.x)*q.y);
    o.ca=ca; o.cb=cb;
    o.span=span; o.uv=q;
    return o;
}`;

    const pixel0 = `
float4 main(float4 pos:SV_POSITION,nointerpolation float4 ca:COLOR0,
            nointerpolation float4 cb:COLOR1,float2 uv:TEXCOORD0,
            nointerpolation float span:TEXCOORD1):SV_Target {
    float4 c=lerp(ca,cb,saturate(uv.x/max(span,1e-6)));
    float d=length(float2(uv.x-clamp(uv.x,0.0,span),uv.y));
    return c*(1.0-smoothstep(.35,1.15,d));
}`;

    const feedback = `
Texture2D Previous : register(t0);
SamplerState PreviousSampler : register(s0);
cbuffer WarpConstants : register(b0) {
    float2 viewportSize;
    float time;
    float frameStep;
};
struct VS_OUTPUT {
    float4 clipSpacePos : SV_POSITION;
    float4 sceneSpacePos : SCENE_POS;
    float4 texelSpacePos : TEXEL_POS;
};
float3 HistoryWrapped(float2 uv) {
    return Previous.SampleLevel(PreviousSampler, frac(uv), 0.0).rgb;
}
float2 WarpVertexUV(float2 uvOriginal, float2 size) {
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float2 vertexPos = float2(2.0 * uvOriginal.x - 1.0,
                              1.0 - 2.0 * uvOriginal.y);
    float step30 = max(frameStep * 0.5, 0.0005);
    float zoom = 1.065 + 0.013 * (
        0.6 * sin(0.339 * time) + 0.4 * sin(0.276 * time));
    float rotation = 0.020 * (
        0.6 * sin(0.381 * time) + 0.4 * sin(0.579 * time));
    rotation += 0.020 * (sin(2.134 * time) +
                          sin(1.7134 * time) + sin(2.834 * time));
    float cx = 0.5 + 0.003 * (
        0.6 * sin(0.471 * time) + 0.4 * sin(0.297 * time));
    float cy = 0.5 + 0.003 * (
        0.6 * sin(0.379 * time) + 0.4 * sin(0.351 * time));
    float dx = 0.002 * (
        0.6 * sin(0.234 * time) + 0.4 * sin(0.277 * time));
    dx += 0.0025 * (sin(1.134 * time) +
                    sin(0.7134 * time) + sin(2.334 * time));
    float dy = 0.0025 * (sin(1.8834 * time) +
                         sin(1.0144 * time) + sin(1.334 * time));
    float zoomStep = pow(max(zoom, 0.0001), step30);
    float rotationStep = rotation * step30;
    float2 uv = float2(
        0.5 + vertexPos.x * aspect.x * 0.5 / zoomStep,
        0.5 - vertexPos.y * aspect.y * 0.5 / zoomStep);
    float warpTime = time;
    float4 factors = float4(
        11.68 + 4.0 * cos(warpTime * 1.413 + 10.0),
         8.77 + 3.0 * cos(warpTime * 1.113 +  7.0),
        10.54 + 3.0 * cos(warpTime * 1.233 +  3.0),
        11.49 + 4.0 * cos(warpTime * 0.933 +  5.0));
    float warpAmount = 0.014587 * 0.0035;
    float uDelta = sin(warpTime * 0.333 +
        vertexPos.x * factors.x - vertexPos.y * factors.w);
    uDelta += cos(warpTime * 0.753 -
        vertexPos.x * factors.y + vertexPos.y * factors.z);
    float vDelta = cos(warpTime * 0.375 -
        vertexPos.x * factors.z - vertexPos.y * factors.y);
    vDelta += sin(warpTime * 0.825 +
        vertexPos.x * factors.x + vertexPos.y * factors.w);
    uv += warpAmount * step30 * float2(uDelta, vDelta);
    float sineRotation = sin(rotationStep);
    float cosineRotation = cos(rotationStep);
    float2 centered = uv - float2(cx, cy);
    uv = float2(cosineRotation * centered.x - sineRotation * centered.y,
                sineRotation * centered.x + cosineRotation * centered.y) +
         float2(cx, cy);
    uv -= float2(dx, dy) * step30;
    return 0.5 + (uv - 0.5) / aspect;
}
StructuredBuffer<float4> MeshData : register(t3);
float2 AtVertex(uint idx,float2 dims,float fraction){
    float4 data=MeshData[241u+idx];
    [branch] if(data.w==0){
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        return WarpVertexUV(coord,dims);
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
    float2 uvOriginal = input.sceneSpacePos.xy / size;
    float2 warped = MeshUV(uvOriginal,size,frameStep*.5);
    float2 uv = input.texelSpacePos.xy + (warped - uvOriginal);
    float step30 = max(frameStep * 0.5, 0.0005);
    // Sliding the two side taps apart makes their maximum pulse at 30 Hz.
    // Move all three with the mesh and fade in the full-radius contribution.
    float feather = 8.0 * length(1.0 / size);
    float3 center = HistoryWrapped(uv);
    float3 result = max(center, HistoryWrapped((uv - 0.5) * (1.0 - feather) + 0.5));
    result = max(result, HistoryWrapped((uv - 0.5) * (1.0 + feather) + 0.5));
    float3 target = saturate(result - 0.034);
    return float4(lerp(target, center, 1.0 - step30), 1.0);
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
    float2 uv = input.texelSpacePos.xy;
    float3 result = Frame.SampleLevel(Filter, uv, 0.0).rgb;
    const float scale = 0.9;
    float2 shift = 0.05 * scale * float2(
        cos(uv.y / scale * 27.0 * 0.5),
        sin(uv.x / scale * 39.0 * 0.5));
    float3 shifted = Frame.SampleLevel(Filter, saturate(uv + shift), 0.0).zyx;
    return float4(max(result, shifted), 1.0);
}`;

    return {
        name: "0101", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 2055, groups: 1 },
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 478 }
            ],
            directFeedback: true,
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            feedback,
            post
        }
    };
};
