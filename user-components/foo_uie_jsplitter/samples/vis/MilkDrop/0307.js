// MilkDrop 0307 — Mode 4. Prime both PCM filters, then apply horizontal momentum before smoothing.
// The polar composite reads the clamped frame and the first warp blur.
MilkDropPresets["0307"] = function (TARGET_FPS) {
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
float2 Mode4Point(int vertex, int vertexCount, float leftSample,
                  float rightSample, float2 previous,
                  float2 previous2) {
    float2 nativePoint = float2(
        -1.0 + 2.0 * (float)vertex / (float)vertexCount +
            rightSample * 0.44,
        leftSample * 0.47);
    if (vertex > 1)
        nativePoint = nativePoint * 0.3 +
                      (previous * 2.0 - previous2) * 0.7;
    return nativePoint;
}
float2 ToPixels(float2 nativePoint, float2 size) {
    return float2((nativePoint.x + 1.0) * 0.5 * size.x,
                  (nativePoint.y + 1.0) * 0.5 * size.y);
}
groupshared float2 pcm[512];
groupshared float2 xy[480];
float2 WarpVertexUV(float2 uvOriginal, float2 size, float step30) {
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float2 vertexPos = float2(2.0 * uvOriginal.x - 1.0,
                              1.0 - 2.0 * uvOriginal.y);
    float zoom = pow(1.002, step30);
    float2 uv = 0.5 + (uvOriginal - 0.5) / zoom;
    float warpTime = time * 0.037;
    float4 factors = float4(
        11.68 + 4.0 * cos(warpTime * 1.413 + 10.0),
         8.77 + 3.0 * cos(warpTime * 1.113 +  7.0),
        10.54 + 3.0 * cos(warpTime * 1.233 +  3.0),
        11.49 + 4.0 * cos(warpTime * 0.933 +  5.0));
    float amount = 0.033 * 0.0035 * step30;
    const float scaleInverse = 1.0 / 0.015;
    float uDelta = sin(warpTime * 0.333 + scaleInverse *
        (vertexPos.x * factors.x - vertexPos.y * factors.w));
    uDelta += cos(warpTime * 0.753 - scaleInverse *
        (vertexPos.x * factors.y - vertexPos.y * factors.z));
    float vDelta = cos(warpTime * 0.375 - scaleInverse *
        (vertexPos.x * factors.z + vertexPos.y * factors.y));
    vDelta += sin(warpTime * 0.825 + scaleInverse *
        (vertexPos.x * factors.x + vertexPos.y * factors.w));
    uv += amount * float2(uDelta / aspect.x, vDelta / aspect.y);
    return uv;
}
[numthreads(512,1,1)]
void main(uint i:SV_GroupIndex) {
    uint width,height;
    Previous.GetDimensions(width,height);
    float2 dims=width>0u ? float2(width,height) : viewportSize;
    float fraction=frameStep*.5;
    [loop] for(uint idx=i;idx<1813u;idx+=512u) {
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        Wave[481u+idx]=float4(WarpVertexUV(coord,dims,fraction),0,1);
    }
    float2 size=viewportSize;
    int count=(int)pointCount;
    int usable = min(count, 576);
    int available = min(480, max(usable - 25, 0));
    int vertexCount = min(available, (int)floor(size.x / 3.0));
    // The warp needs the bass gate even when no new line is drawn.
    if(i==0u){
        float bass=RelativeBands.Load(int3(0,0,0)),att=RelativeBands.Load(int3(3,0,0));
        Wave[480]=float4(frameStep<2.0?0:vertexCount,saturate((bass/max(att,.00001)-.9)*13),0,0);
    }
    if(frameStep<2.0 || vertexCount<3)return;
    int sourceStart = max(count - usable, 0);
    int sampleOffset = max((available - vertexCount) >> 1, 0);
    if(i==0u){
        float2 p=0;
        [loop] for(int k=0;k<available+25;k++){
            float2 a=clamp(float2(LeftPCM.Load(int3(sourceStart+k,0,0)),RightPCM.Load(int3(sourceStart+k,0,0))),-1,1)*1.521;
            p=k==0?a:.9*p+.1*a;
            pcm[k]=p;
        }
        float2 prev=0,prev2=0;
        [loop] for(int k=0;k<vertexCount;k++){
            float2 value=Mode4Point(k,vertexCount,pcm[sampleOffset+k].x,pcm[sampleOffset+k+25].y,prev,prev2);
            xy[k]=ToPixels(value,size);
            prev2=prev; prev=value;
        }
    }
    GroupMemoryBarrierWithGroupSync();
    if(i<(uint)vertexCount){
        float2 m=.5*(-.15*xy[i>0u?i-1u:0u]+1.15*xy[i]+1.15*xy[min(i+1u,((uint)vertexCount-1u)) ]-.15*xy[min(i+2u,((uint)vertexCount-1u))]);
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
    uint layer=k/958u;
    uint j=k%958u;
    uint v=0u+(j>>1u);
    float4 pair=Wave[v];
    float2 a=(j&1u)?pair.zw:pair.xy;
    float2 b=(j&1u)?Wave[v+1u].xy:pair.zw;
    float2 shift=float2(layer==1u||layer==2u?1:0,layer>1u?-1:0);
    a+=shift; b+=shift;
    if(layer>0u && viewportSize.x<512) a=b=-10;
    if(v+1u>=(uint)Wave[480].x)a=b=-10;
    float4 ca=float4((82.0/255.0).xxx,0),cb=ca;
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
    // Blur1 captures the warped history before adding the current wave.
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
float2 WarpVertexUV(float2 uvOriginal, float2 size, float step30) {
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float2 vertexPos = float2(2.0 * uvOriginal.x - 1.0,
                              1.0 - 2.0 * uvOriginal.y);
    float zoom = pow(1.002, step30);
    float2 uv = 0.5 + (uvOriginal - 0.5) / zoom;
    float warpTime = time * 0.037;
    float4 factors = float4(
        11.68 + 4.0 * cos(warpTime * 1.413 + 10.0),
         8.77 + 3.0 * cos(warpTime * 1.113 +  7.0),
        10.54 + 3.0 * cos(warpTime * 1.233 +  3.0),
        11.49 + 4.0 * cos(warpTime * 0.933 +  5.0));
    float amount = 0.033 * 0.0035 * step30;
    const float scaleInverse = 1.0 / 0.015;
    float uDelta = sin(warpTime * 0.333 + scaleInverse *
        (vertexPos.x * factors.x - vertexPos.y * factors.w));
    uDelta += cos(warpTime * 0.753 - scaleInverse *
        (vertexPos.x * factors.y - vertexPos.y * factors.z));
    float vDelta = cos(warpTime * 0.375 - scaleInverse *
        (vertexPos.x * factors.z + vertexPos.y * factors.y));
    vDelta += sin(warpTime * 0.825 + scaleInverse *
        (vertexPos.x * factors.x + vertexPos.y * factors.w));
    uv += amount * float2(uDelta / aspect.x, vDelta / aspect.y);
    return uv;
}
float3 NormalizeDecay(float3 sample,float multiplier,float subtract,float step30){
    float decay=pow(multiplier,step30);
    return sample*decay-subtract*multiplier*(1.0-decay)/max(1.0-multiplier,0.000001);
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
StructuredBuffer<float4> MeshData : register(t3);
float2 AtVertex(uint idx,float2 dims,float fraction){
    float4 data=MeshData[481u+idx];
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
float4 main(PSInput input):SV_Target {
    float2 size=max(viewportSize,float2(1,1));
    float2 uv0=input.texelSpacePos.xy;
    float2 pos=input.sceneSpacePos.xy;
    float step30=max(frameStep*0.5,0.0001);
    float2 uv=uv0;
    float2 aspect=float2(min(size.x/size.y,1.0),min(size.y/size.x,1.0));
    float2 d=(uv0-0.5)*aspect;
    float rad=length(d)*2.0;
    float ang=atan2(d.y,d.x);
    uv=MeshUV(uv0,size,step30);
    float t=MeshData[480].y;
uv=lerp(uv0,uv,t*0.5);
float2 ray=normalize(uv0-.5+float2(1e-5,0));
float2 tangential=ray.yx*float2(1,-1);
uv+=(ray*cos(rad*50.0-time*8.0)*5.0+
     tangential*cos(ang*50.0-time*8.0)*5.0)/size*step30;
    float3 result=NormalizeDecay(Previous.SampleLevel(Filter,uv,0).rgb,.8,.01,step30);
    result=DitherDecay(result,pow(.8,step30),.04*(1-pow(.8,step30)),.8,.008,input.sceneSpacePos.xy);
    return float4(saturate(result),1.0);
}`;

    const post = `
SamplerState BlurSampler : register(s0);
Texture2D<float4> Level1 : register(t4);
float3 Soft1(float2 uv){return Level1.SampleLevel(BlurSampler,uv,0).rgb;}
Texture2D Frame : register(t0);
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
float4 main(PSInput input):SV_Target{
    float2 size=max(viewportSize,float2(1,1));
    float2 uv=input.texelSpacePos.xy;
    float2 aspect=float2(min(size.x/size.y,1.0),min(size.y/size.x,1.0));
    float2 p=(uv-0.5)*aspect;
    float rad=length(p)*2.0;
    float3 result=0.0;
    float2 polar=float2(rad,uv.y);
result=(Frame.SampleLevel(BlurSampler,polar,0).rgb+Soft1(polar))*float3(1.0,1.5,3.5);
    return float4(saturate(result),1.0);
}`;

    return {
        name: "0307", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 2294, groups: 1 },
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 3832 }
            ],
            passes: [
                { shader: horizontal, input: "warp", scale: 0.5 },
                { shader: vertical(true), input: 0, scale: 0.25 }
            ],
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            feedback,
            post: { shader: post, inputs: [1] }
        }
    };
};
