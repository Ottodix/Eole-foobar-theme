// EEL computes the colour before updating vol. Retain that one-step delay.
// MilkDrop 0282 — Mode 6. Draw the four width offsets as strips. Retain Blur1 for displacement and add Blur2 for display.
MilkDropPresets["0282"] = function (TARGET_FPS) {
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
float PCM(int logicalIndex, int sourceStart, int available, int count) {
    logicalIndex = clamp(logicalIndex, 0, available - 1);
    int sampleIndex = clamp(sourceStart + logicalIndex, 0, count - 1);
    return clamp(LeftPCM.Load(int3(sampleIndex, 0, 0)).r, -1.0, 1.0);
}
float SmoothedPCM(int logicalIndex, int sourceStart, int available, int count) {
    float value = 0.0;
    float weight = 1.0;
    [fastopt]
    for (int tap = 0; tap < 8; ++tap) {
        int index = logicalIndex - tap;
        if (index < 0) break;
        float pcmValue = PCM(index, sourceStart, available, count) * 2.28;
        if (index == 0) {
            value += pcmValue * weight;
            break;
        }
        value += pcmValue * .793 * weight;
        weight *= .207;
    }
    return value;
}
void WaveLine(out float2 edge0, out float2 edge1,
              out float2 direction, out float2 perpendicular) {
    float angle = 1.57 * .22;
    direction = float2(cos(angle), sin(angle));
    perpendicular = float2(-direction.y, direction.x);
    float halfLength = min(3.0, 1.1 / max(abs(direction.x), abs(direction.y)));
    edge0 = -direction * halfLength;
    edge1 = direction * halfLength;
}
float2 WavePoint(int vertex, int vertexCount, int sampleOffset,
                 int sourceStart, int available, int count, float2 size) {
    float2 edge0, edge1, direction, perpendicular;
    WaveLine(edge0, edge1, direction, perpendicular);
    int clampedVertex = clamp(vertex, 0, vertexCount - 1);
    float2 position = edge0 + (edge1 - edge0) *
        ((float)clampedVertex / (float)vertexCount);
    position += perpendicular * .25 * SmoothedPCM(
        sampleOffset + clampedVertex, sourceStart, available, count);
    return float2((position.x + 1.0) * .5 * size.x,
                  (1.0 - position.y) * .5 * size.y);
}
groupshared float2 xy[240];
float2 BuiltinUV(float2 uv, float2 size, float step30) {
    float2 aspect = min(float2(1, 1),
                        float2(size.x / size.y, size.y / size.x));
    float2 vertex = float2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
    float radius = length(vertex * aspect);
    float fullZoom = pow(.99980, pow(.99950, radius * 2.0 - 1.0));
    float zoom = pow(fullZoom, step30);
    float2 stretch = pow(float2(1.00980, 1.0), step30);
    float2 local = (uv - .5) * aspect / zoom;
    local /= max(stretch, .0001);
    float angle = .011 * step30;
    float sine = sin(angle), cosine = cos(angle);
    local = float2(cosine * local.x - sine * local.y,
                   sine * local.x + cosine * local.y);
    float2 transformed = .5 + local + float2(0, .008) * step30;
    return .5 + (transformed - .5) / aspect + (.5 * step30) / size;
}
[numthreads(256,1,1)]
void main(uint i:SV_GroupIndex){
    uint width,height;
    Previous.GetDimensions(width,height);
    float2 dims=width>0u ? float2(width,height) : viewportSize;
    float fraction=frameStep*.5;
    [loop] for(uint idx=i;idx<1813u;idx+=256u) {
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        Wave[241u+idx]=float4(BuiltinUV(coord,dims,fraction),0,1);
    }
    if(frameStep<2 || pointCount<4)return;
    int count=(int)pointCount;
    float2 size=viewportSize;
    int usable = min(count, 576);
    if (usable < 4) return;
    int sourceStart = max(count - usable, 0);
    int available = min(usable, 480);
    int vertexCount = min(240, max(2, (int)floor(size.x / 3.0)));
    vertexCount = min(vertexCount, available);
    int sampleOffset = max((available - vertexCount) >> 1, 0);
    uint n=(uint)vertexCount;
    if(i<n)xy[i]=WavePoint(i,vertexCount,sampleOffset,sourceStart,available,count,size);
    GroupMemoryBarrierWithGroupSync();
    if(i>=n)return;
    float2 m=.5*(-.15*xy[i?i-1u:0u]+1.15*xy[i]+1.15*xy[min(i+1u,n-1u)]-.15*xy[min(i+2u,n-1u)]);
    Wave[i]=float4(xy[i],m);
    if(i!=0u)return;
    float bass = max(RelativeBands.Load(int3(0, 0, 0)).r, 0.0);
    float mid = max(RelativeBands.Load(int3(1, 0, 0)).r, 0.0);
    float treb = max(RelativeBands.Load(int3(2, 0, 0)).r, 0.0);
    float volume = (bass + mid + treb) * .25;
    volume *= volume;
    float packed=volume/(1+volume);
    float3 v=frac(min(.999999,packed)*float3(1,255,65025));
    Wave[2054]=float4(v-v.yzz*float3(1.0/255,1.0/255,0),1);
    float3 marker=float3(.1725,.5333,.9137);
    Wave[2055]=float4(marker,1);
    float old=dot(Previous.Load(int3(0,0,0)).rgb,float3(1,1.0/255,1.0/65025));
    volume=distance(Previous.Load(int3(1,0,0)).rgb,marker)<.01?old/max(1-old,1e-6):0;
    float3 color = saturate(float3(
        1.0 + 1.3 * cos(volume * 150.0),
        1.0 + .5 * tan(volume * 35.0),
        1.0 + .3 * sin(volume * 20.0)));
    color /= max(max(color.r, color.g), max(color.b, .01));
    color = floor(color * 255.0 + .5) / 255.0;
    Wave[240]=float4(color,n);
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
    float4 style=Wave[240];
    if(v+1u>=(uint)style.w)a=b=-10;
    float4 ca=float4(style.rgb,1),cb=ca;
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

    const stateVS = `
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
// Draw the outer border over the wave, after the warp blur capture.
// Four disjoint strips keep the 80% attenuation uniform at the corners.
// Write the two private texels last so the border cannot fade the volume.
struct Sprite { float4 pos:SV_POSITION; nointerpolation float4 colour:COLOR0; };
Sprite main(uint id:SV_VertexID,uint k:SV_InstanceID) {
    float2 corner=float2(id&1u,id>>1u);
    Sprite o;
    if(k<4u) {
        float2 edge=ceil(viewportSize*.005-.5);
        float2 extent=k<2u ? float2(viewportSize.x,edge.y)
                          : float2(edge.x,viewportSize.y-2*edge.y);
        float2 start=k<2u ? float2(0,k==0u?0:viewportSize.y-edge.y)
                         : float2(k==2u?0:viewportSize.x-edge.x,edge.y);
        o.pos=Clip(start+corner*extent);
        o.colour=float4(0,0,0,1.0-pow(.2,frameStep*.5));
    } else {
        uint slot=k-4u;
        o.pos=Clip(float2(slot,0)+corner);
        o.colour=Wave[2054u+slot];
    }
    return o;
}
`;
    const statePS = `
float4 main(float4 p:SV_POSITION,nointerpolation float4 colour:COLOR0):SV_Target {
    return colour;
}
`;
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
    // Capture the warped history before writing the source geometry.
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
SamplerState BlurSampler : register(s0);
Texture2D<float4> Level1 : register(t4);
float3 Soft1(float2 uv){return Level1.SampleLevel(BlurSampler,uv,0).rgb;}
Texture2D Previous : register(t0);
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
float2 BuiltinUV(float2 uv, float2 size, float step30) {
    float2 aspect = min(float2(1, 1),
                        float2(size.x / size.y, size.y / size.x));
    float2 vertex = float2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
    float radius = length(vertex * aspect);
    float fullZoom = pow(.99980, pow(.99950, radius * 2.0 - 1.0));
    float zoom = pow(fullZoom, step30);
    float2 stretch = pow(float2(1.00980, 1.0), step30);
    float2 local = (uv - .5) * aspect / zoom;
    local /= max(stretch, .0001);
    float angle = .011 * step30;
    float sine = sin(angle), cosine = cos(angle);
    local = float2(cosine * local.x - sine * local.y,
                   sine * local.x + cosine * local.y);
    float2 transformed = .5 + local + float2(0, .008) * step30;
    return .5 + (transformed - .5) / aspect + (.5 * step30) / size;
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
    float4 data=MeshData[241u+idx];
    [branch] if(data.w==0){
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        return BuiltinUV(coord,dims,fraction);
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
float3 ReadImage(float2 uv){
    float2 p=uv*viewportSize;
    if(p.y<1.5 && p.x<2.5)return 0;
    return Previous.SampleLevel(BlurSampler,uv,0).rgb;
}
float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1, 1));
    float2 original = input.sceneSpacePos.xy / size;
    float step30 = max(frameStep * .5, .0001);
    float2 uv = MeshUV(original, size, step30);
    float3 rc = ReadImage(uv) + Soft1(uv);
    float scale = 1.0 + rc.g * .02;
    float2 fullUv;
    fullUv.x = .5 + (uv.x - .5) * scale;
    fullUv.y = .5 + (uv.y - 1.5) * scale + pow(max(rc.r, 0.0), .004);
    float2 delta=fullUv-uv;
    float2 recursiveUv=frac(uv+(delta-round(delta))*step30);
    float3 result = ReadImage(recursiveUv);
    // The preset assigns q10, q11, q12 in wr, wb, wg order.
    float3 cycleColor = .5 + .4 * float3(
        .6 * sin(time * 1.1) + .4 * sin(time * .8),
        .6 * sin(time * 1.6) + .4 * sin(time * .5),
        .6 * sin(time * 1.34) + .4 * sin(time * .4));
    float3 noise2 = cycleColor * result.r;
    result += saturate(cross(result, noise2)) * step30;
    result *= pow(.985, step30);
    result=DitherDecay(result,pow(.985,step30),0,.985,0,input.sceneSpacePos.xy);
    return float4(saturate(result), 1.0);
}`;

    const post = `
SamplerState BlurSampler : register(s0);
Texture2D<float4> Level2 : register(t4);
float3 Soft2(float2 uv){return Level2.SampleLevel(BlurSampler,uv,0).rgb;}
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
float4 main(PSInput input):SV_Target {
    float2 uv=input.texelSpacePos.xy;
    if(input.sceneSpacePos.y<1 && input.sceneSpacePos.x<2)uv.y=1.5/viewportSize.y;
    return float4(saturate(Frame.SampleLevel(BlurSampler,uv,0).rgb+Soft2(uv)),1);
}`;

    return {
        name: "0282", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 2056, groups: 1 },
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1912 },
                { vertex: stateVS, pixel: statePS, topology: 'triangle-strip', vertexCount: 4, instanceCount: 6 }
            ],
            passes: [
                { shader: horizontal, input: "warp", scale: 0.5 },
                { shader: vertical(true), input: 0, scale: 0.25 },
                { shader: horizontal, input: 1, scale: 0.125 },
                { shader: vertical(false), input: 2, scale: 0.125 }
            ],
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            feedback: { shader: feedback, inputs: [1] },
            post: { shader: post, inputs: [3] }
        }
    };
};
