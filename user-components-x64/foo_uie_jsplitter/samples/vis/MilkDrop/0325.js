// MilkDrop 0325 — Mirrored PCM and recursive worms. Suppress the two faint vertical repeats.
// Build the mode-6 line and the 48x36 mesh in one compute group.
MilkDropPresets["0325"] = function (TARGET_FPS) {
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
float2 RawWavePoint(int vertex, int vertexCount, int sourceStart,
                    int sampleOffset, int count, float2 size) {
    int sampleIndex = min(count - 1,
        sourceStart + sampleOffset + vertex);
    float pcm = clamp(LeftPCM.Load(int3(sampleIndex, 0, 0)).r,
                      -1.0, 1.0) * 0.535;
    float xNdc = -1.1 + 2.2 * (float)vertex / (float)vertexCount;
    float yBeforeReverse = 0.038 + 0.25 * pcm;
    return float2((xNdc + 1.0) * 0.5 * size.x,
                  (1.0 + yBeforeReverse) * 0.5 * size.y);
}
groupshared float2 xy[240];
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
    float amount = 0.3 * 0.0035 * step30;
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
[numthreads(256,1,1)]
void main(uint i:SV_GroupIndex){
    uint width,height;
    Previous.GetDimensions(width,height);
    float2 dims=width>0u ? float2(width,height) : viewportSize;
    float fraction=frameStep*.5;
    [loop] for(uint idx=i;idx<1813u;idx+=256u) {
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        Wave[242u+idx]=float4(WarpVertexUV(coord,dims,fraction),0,1);
    }
    float2 size=viewportSize;
    int count=(int)pointCount;
    // Only the saved step emits new PCM. Previews still warp the last wave.
    if(frameStep<2.0)return;
    if(count<4)return;
    int n=min(min(count,240),max(2,(int)floor(size.x/3)));
    int offset=(min(count,480)-n)/2;
    if(i<(uint)n) xy[i]=RawWavePoint(i,n,max(0,count-576),offset,count,size);
    if(i==0u){
        Wave[241]=float4(n,0,0,0);
        float bass = max(RelativeBands.Load(int3(0, 0, 0)).r, 0.0);
        float mid = max(RelativeBands.Load(int3(1, 0, 0)).r, 0.0);
        float treb = max(RelativeBands.Load(int3(2, 0, 0)).r, 0.0);
        float relativeVolume = (bass + mid + treb) * 0.333;
        float waveAlpha = saturate(4.1 *
            (relativeVolume - 0.75) / (1.30 - 0.75));
        if(waveAlpha<.004)waveAlpha=0;
        Wave[240]=float4(waveAlpha.xxx,0);
    }
    GroupMemoryBarrierWithGroupSync();
    if(i<(uint)n){
        float2 m=.5*(-.15*xy[i>0u?i-1u:0u]+1.15*xy[i]+1.15*xy[min(i+1u,((uint)n-1u)) ]-.15*xy[min(i+2u,((uint)n-1u))]);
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
    float2 shift=float2(layer==1u||layer==2u?1:0,layer>1u?-1:0);
    a+=shift; b+=shift;
    if(layer>0u && viewportSize.x<512) a=b=-10;
    if(v+1u>=(uint)Wave[241].x)a=b=-10;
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
    c*=0.700+0.300*saturate(5.0*sqrt(max(0.0,min(margin.x,margin.y))));
` : ''}    return float4(c,1);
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
float3 HistoryWrap(float2 uv) {
    return Previous.SampleLevel(PreviousSampler, frac(uv), 0.0).rgb;
}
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
    float amount = 0.3 * 0.0035 * step30;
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
StructuredBuffer<float4> MeshData : register(t3);
float2 AtVertex(uint idx,float2 dims,float fraction){
    float4 data=MeshData[242u+idx];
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
    float2 baseUv = input.texelSpacePos.xy;
    float step30 = max(frameStep * 0.5, 0.0005);
    float2 meshUv = MeshUV(uvOriginal, size, step30);
    float2 uv = baseUv + (meshUv - uvOriginal);
    float3 noise = HistoryWrap(uv * 2.0);
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float radius = length((uvOriginal - 0.5) * aspect) * 2.0;
    float2 uv6 = uv * radius * noise.xy;
    float worms=saturate(.02/sqrt(max(abs(uv6.y-.2),1e-12)));
    // Restrict only the contribution from frac(uv*2). Do not clip the
    // PCM wave, the underlying history or its glow.
    float centralWormMask = 1.0 - smoothstep(
        0.18, 0.22, abs(uvOriginal.y - 0.5));
    worms *= centralWormMask;

    float3 crisp = HistoryWrap(uv);
    float decay = pow(0.88, step30);
    float3 perStep = 0.176 * worms - 0.02;
    float3 result = crisp * decay + perStep / (1.0 - 0.88) *
                    (1.0 - decay);
    if(perStep.x<0) result=DitherDecay(result,decay,-perStep.x/.12*(1-decay),.88,-perStep.x,input.sceneSpacePos.xy);
    return float4(saturate(result), 1.0);
}`;

    const post = `
SamplerState BlurSampler : register(s0);
Texture2D<float4> Level1 : register(t4);
float3 Soft1(float2 uv){return Level1.SampleLevel(BlurSampler,uv,0).rgb;}
Texture2D<float4> Level3 : register(t5);
float3 Soft3(float2 uv){return Level3.SampleLevel(BlurSampler,uv,0).rgb;}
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
float3 FrameClamp(float2 uv) {
    return Frame.SampleLevel(BlurSampler, saturate(uv), 0.0).rgb;
}
float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1.0, 1.0));
    float2 uv = input.texelSpacePos.xy;
    float2 mirrorUv = float2(1.0 - uv.x, uv.y);
    float3 mainSample = FrameClamp(uv);
    float3 mirrorSample = FrameClamp(mirrorUv);
    float3 blur1 = Soft1(uv);
    float3 blur1Mirror = Soft1(mirrorUv);
    float3 blur3 = Soft3(uv);
    float3 blur3Mirror = Soft3(mirrorUv);
    float3 result = mainSample.xxx + mirrorSample.xxx;
    float3 blurs = blur1.xxx + blur3.xxx +
                   blur1Mirror.xxx + blur3Mirror.xxx;
    float2 uv3 = (uv - 0.5) * (1.0 - blur1.zz) + 0.5;
    result += saturate(sqrt(max(FrameClamp(uv3).zzz, 0.0)) *
                       (1.0 - result.x * 2.0));
    result += saturate(sqrt(max(Soft1(uv3).zzz, 0.0)) *
                       (1.0 - result.x * 2.0));
    result = lerp(blurs, result, result);
    float3 roamCos = 0.5 + 0.5 * cos(
        time * float3(0.329, 1.293, 5.070) +
        float3(1.2, 3.9, 2.5));
    result = pow(max(result, 0.0), 0.8 + 4.0 * roamCos);
    float greenSum = FrameClamp(float2(uv.x, 1.0 - uv.y)).g +
                     FrameClamp(1.0 - uv).g;
    result += pow(max(greenSum, 0.0), float3(0.6, 0.95, 5.0));
    result = 1.0 - exp(-2.0 * result);
    return float4(saturate(result), 1.0);
}`;

    return {
        name: "0325", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 2055, groups: 1 },
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1912 }
            ],
            passes: [
                { shader: horizontal, input: "warp", scale: 0.5 },
                { shader: vertical(true), input: 0, scale: 0.25 },
                { shader: horizontal, input: 1, scale: 0.125 },
                { shader: vertical(false), input: 2, scale: 0.125 },
                { shader: horizontal, input: 3, scale: 0.0625 },
                { shader: vertical(false), input: 4, scale: 0.0625 }
            ],
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            feedback,
            post: { shader: post, inputs: [1, 5] }
        }
    };
};
