// MilkDrop 0190 — XY oscillation. Use the complete Mode 1 line and the native 7/6/8 posterization before decay.
MilkDropPresets["0190"] = function (TARGET_FPS) {
    const source = {
        "leftChannel": 0,
        "rightChannel": 1,
        "durationMs": 40,
        "points": 1024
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
float2 WarpVertexUV(float2 uvOriginal, float2 size) {
    float step30 = max(frameStep * 0.5, 0.0005);
    float2 p = uvOriginal - float2(0.5, 0.5);
    float2 aspect = float2(size.x / size.y, 1.0);
    float2 polar = p * aspect;
    float2 milkAspect = min(float2(1.0, 1.0),
                            float2(size.x / size.y, size.y / size.x));
    float rad = length(2.0 * p * milkAspect);
    float ang = rad>1e-7 ? atan2(-polar.y, polar.x) : 0;
    float zoom = 0.999513;
    zoom += 0.05 * (sin(6.0 * ang) +
        0.3 * sin(sin(time * 2.0 * sin(time) * rad)) - 0.1 * cos(rad));
    if (rad < 0.5)
        zoom -= 0.05 * (1.0 - rad);
    zoom = max(0.35, zoom);
    float rot = 0.5 * sin(0.5 - rad) * cos(0.02 * (0.5 - rad) + time);
    float sx = 1.0;
    float sy = 1.0;
    if (sin(time) < 0.0)
        sx += 0.01 * (0.99 - rad) * sin(0.733 * time);
    if (sin(time) > 0.0)
        sy += 0.01 * (0.99 - rad) * cos(0.953 * time);
    float2 uv = (polar / max(float2(sx, sy) *
        pow(zoom, step30), float2(0.1, 0.1))) / aspect + 0.5;
    float warpTime = time;
    float2 vertexPos = float2(2.0 * uvOriginal.x - 1.0,
                              1.0 - 2.0 * uvOriginal.y);
    float4 factors = float4(
        11.68 + 4.0 * cos(warpTime * 1.413 + 10.0),
         8.77 + 3.0 * cos(warpTime * 1.113 +  7.0),
        10.54 + 3.0 * cos(warpTime * 1.233 +  3.0),
        11.49 + 4.0 * cos(warpTime * 0.933 +  5.0));
    float warpAmount = 0.0101 * 0.0035 * step30;
    float scaleInverse = 1.0 / 1.331;
    float uDelta = sin(warpTime * 0.333 + scaleInverse *
        (vertexPos.x * factors.x - vertexPos.y * factors.w));
    uDelta += cos(warpTime * 0.753 - scaleInverse *
        (vertexPos.x * factors.y - vertexPos.y * factors.z));
    float vDelta = cos(warpTime * 0.375 - scaleInverse *
        (vertexPos.x * factors.z + vertexPos.y * factors.y));
    vDelta += sin(warpTime * 0.825 + scaleInverse *
        (vertexPos.x * factors.x + vertexPos.y * factors.w));
    uv += warpAmount * float2(uDelta, -vDelta);
    float theta = rot * step30;
    float s = sin(theta);
    float c = cos(theta);
    float2 v = (uv - 0.5) * aspect;
    float2 rotated = float2(c * v.x - s * v.y,
                             s * v.x + c * v.y);
    return rotated / aspect + 0.5;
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
    if(frameStep<2 || pointCount<35)return;
    uint n=min((uint)pointCount-32u,240u);
    uint start=(uint)max(pointCount-576,0);
    if(i<n){
        float l=clamp(LeftPCM.Load(int3(start+i+32u,0,0)).r,-1,1);
        float r=clamp(RightPCM.Load(int3(start+i,0,0)).r,-1,1);
        float a=l*1.285746*1.57+time*2.3;
        float radius=.53+.43*r*1.285746;
        xy[i]=.5*viewportSize+.5*min(viewportSize.x,viewportSize.y)*radius*float2(cos(a),sin(a));
    }
    GroupMemoryBarrierWithGroupSync();
    if(i>=n)return;
    float2 m=.5*(-.15*xy[i?i-1u:0u]+1.15*xy[i]+1.15*xy[min(i+1u,n-1u)]-.15*xy[min(i+2u,n-1u)]);
    Wave[i]=float4(xy[i],m);
    if(i!=0u)return;
    float3 rgb = saturate(float3(0.65, 0.65, 0.65) +
        0.5 * sin(time * float3(1.13, 1.23, 1.33)));
    rgb /= max(max(rgb.r, rgb.g), max(rgb.b, 1e-4));
    rgb = floor(saturate(rgb) * 255.0 + 0.5) / 255.0;
    Wave[240]=float4(rgb,n);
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
    float4 style=Wave[240];
    if(v+1u>=(uint)style.w)a=b=-10;
    float4 ca=float4(style.rgb,1),cb=ca;
    float span=length(b-a);
    float2 t=span>1e-6?(b-a)/span:float2(1,0);
    float2 q=float2((id&1u)?span+1.5:-1.5,(id&2u)?1.5:-1.5);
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
    return c*(1.0-smoothstep(.15,1.45,d));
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
float3 History(float2 uv) {
    return Previous.SampleLevel(PreviousSampler, uv, 0.0).rgb;
}
float2 WarpVertexUV(float2 uvOriginal, float2 size) {
    float step30 = max(frameStep * 0.5, 0.0005);
    float2 p = uvOriginal - float2(0.5, 0.5);
    float2 aspect = float2(size.x / size.y, 1.0);
    float2 polar = p * aspect;
    float2 milkAspect = min(float2(1.0, 1.0),
                            float2(size.x / size.y, size.y / size.x));
    float rad = length(2.0 * p * milkAspect);
    float ang = rad>1e-7 ? atan2(-polar.y, polar.x) : 0;
    float zoom = 0.999513;
    zoom += 0.05 * (sin(6.0 * ang) +
        0.3 * sin(sin(time * 2.0 * sin(time) * rad)) - 0.1 * cos(rad));
    if (rad < 0.5)
        zoom -= 0.05 * (1.0 - rad);
    zoom = max(0.35, zoom);
    float rot = 0.5 * sin(0.5 - rad) * cos(0.02 * (0.5 - rad) + time);
    float sx = 1.0;
    float sy = 1.0;
    if (sin(time) < 0.0)
        sx += 0.01 * (0.99 - rad) * sin(0.733 * time);
    if (sin(time) > 0.0)
        sy += 0.01 * (0.99 - rad) * cos(0.953 * time);
    float2 uv = (polar / max(float2(sx, sy) *
        pow(zoom, step30), float2(0.1, 0.1))) / aspect + 0.5;
    float warpTime = time;
    float2 vertexPos = float2(2.0 * uvOriginal.x - 1.0,
                              1.0 - 2.0 * uvOriginal.y);
    float4 factors = float4(
        11.68 + 4.0 * cos(warpTime * 1.413 + 10.0),
         8.77 + 3.0 * cos(warpTime * 1.113 +  7.0),
        10.54 + 3.0 * cos(warpTime * 1.233 +  3.0),
        11.49 + 4.0 * cos(warpTime * 0.933 +  5.0));
    float warpAmount = 0.0101 * 0.0035 * step30;
    float scaleInverse = 1.0 / 1.331;
    float uDelta = sin(warpTime * 0.333 + scaleInverse *
        (vertexPos.x * factors.x - vertexPos.y * factors.w));
    uDelta += cos(warpTime * 0.753 - scaleInverse *
        (vertexPos.x * factors.y - vertexPos.y * factors.z));
    float vDelta = cos(warpTime * 0.375 - scaleInverse *
        (vertexPos.x * factors.z + vertexPos.y * factors.y));
    vDelta += sin(warpTime * 0.825 + scaleInverse *
        (vertexPos.x * factors.x + vertexPos.y * factors.w));
    uv += warpAmount * float2(uDelta, -vDelta);
    float theta = rot * step30;
    float s = sin(theta);
    float c = cos(theta);
    float2 v = (uv - 0.5) * aspect;
    float2 rotated = float2(c * v.x - s * v.y,
                             s * v.x + c * v.y);
    return rotated / aspect + 0.5;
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
float3 DitherDecay(float3 value, float retention, float subtraction,
                   float nativeRetention, float nativeSubtraction, float2 pixel) {
    if (frameStep >= 2.0) return value;
    const float halfCode = .5 / 255.0;
    float loss = max(1.0-retention,0.0);
    float nativeLoss = max(1.0-nativeRetention,0.0);
    float ceiling = loss > 1e-7
        ? max(0.0,(halfCode*retention-subtraction)/max(loss,1e-7))
        : (subtraction < halfCode ? 1.0 : 0.0);
    float nativeFloor = nativeLoss > 1e-7
        ? max(0.0,(halfCode*nativeRetention-nativeSubtraction)/max(nativeLoss,1e-7))
        : (nativeSubtraction < halfCode ? 1.0 : 0.0);
    if (ceiling <= nativeFloor) return value;
    float3 aboveNative = nativeFloor > 0
        ? smoothstep(nativeFloor,nativeFloor+1.0/255.0,value) : 1.0;
    float3 vulnerable = aboveNative * (1.0-smoothstep(
        ceiling,ceiling+max(ceiling*.35,1.0/255.0),value));
    float tick = floor(time*(60.0/max(frameStep,.001)));
    float3 noise = frac(sin(float3(
        dot(floor(pixel),float2(12.9898,78.233))+tick*19.193,
        dot(floor(pixel),float2(39.346,11.135))+tick*47.853,
        dot(floor(pixel),float2(73.156,52.235))+tick*83.155))*43758.5453);
    return value+(noise-.5)*vulnerable/255.0;
}
float4 main(VS_OUTPUT input) : SV_Target {
    float2 size = max(viewportSize, float2(1.0, 1.0));
    float2 uvOriginal = input.sceneSpacePos.xy / size;
    float2 uv = MeshUV(uvOriginal, size, frameStep*.5);
    float2 baseUV = input.texelSpacePos.xy;
    float2 fetch = baseUV + (uv - uvOriginal);
    float2 trailing = lerp(fetch, baseUV, 0.33);
    float step30 = max(frameStep * 0.5, 0.0005);
    float3 ret = max(History(fetch),
                     History(trailing) * pow(0.95, step30));
    float3 levels=float3(7,6,8);
    ret=lerp(ret,floor(ret*levels+.25)/levels,.1*step30);
    float center = 1.0 - saturate(length(uv - uvOriginal) * 40.0);
    float decay = pow(0.99, step30);
    float bias30 = 0.0025 + center * 0.003;
    ret = ret * decay - bias30 / 0.01 * (1.0 - decay);
    ret=DitherDecay(ret,decay,bias30/.01*(1-decay),.99,bias30,input.sceneSpacePos.xy);
    return float4(saturate(ret), 1.0);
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
float3 SampleFrame(float2 uv) {
    if (any(uv < float2(0.0, 0.0)) || any(uv > float2(1.0, 1.0)))
        return float3(0.0, 0.0, 0.0);
    return Frame.SampleLevel(Filter, uv, 0.0).rgb;
}
float4 main(PSInput p) : SV_Target {
    float2 uv = p.texelSpacePos.xy;
    float2 shift = 0.06 * float2(cos(uv.y * 13.5), sin(uv.x * 19.5));
    float3 result = max(SampleFrame(uv), SampleFrame(uv + shift));
    return float4(result, 1.0);
}`;

    return {
        name: "0190", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 2054, groups: 1 },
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
