// MilkDrop 0304 — Recursive flower. Seed from the outgoing picture. Keep q4/q5 and the marker out of all blur levels.
// Blur1 feeds the next warp. The mirrored composite combines the current red levels 1 and 3.
MilkDropPresets["0304"] = function (TARGET_FPS) {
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
static const float PI = 3.141592653589793;
static const float TWO_PI = 6.283185307179586;
static const int CONTROL_PIXELS = 9;
static const float3 Signature=float3(.1725,.5333,.9137);
float UnpackUnit(float3 p) {
    return dot(p, float3(1, 1.0 / 255, 1.0 / 65025));
}
float3 PackUnit(float x) {
    float3 p = frac(min(saturate(x), .999999) * float3(1, 255, 65025));
    return p - p.yzz * float3(1.0 / 255, 1.0 / 255, 0);
}
float UnpackPositive(float3 p) {
    float x = min(UnpackUnit(p), .999999);
    return x / max(1 - x, 1e-6);
}
float3 PackPositive(float x) {
    x = max(x, 0);
    return PackUnit(x / (1 + x));
}
float StatePositive(int x) {
    return UnpackPositive(Previous.Load(int3(x, 0, 0)).rgb);
}
float2 VertexRadAng(float2 uv, float2 size) {
    float2 aspect = min(float2(1, 1), float2(size.x / size.y, size.y / size.x));
    float2 d = (uv - .5) * aspect;
    return float2(length(d) * 2, dot(d, d) < 1e-12 ? 0 : atan2(-d.y, d.x));
}
float2 WarpVertex(float2 uv, float2 size, float bass, float mid, float treb, float q4, float q5, float step30) {
    float2 aspect = min(float2(1, 1), float2(size.x / size.y, size.y / size.x));
    float2 ra = VertexRadAng(uv, size);
    float zoom = 1 + sin(ra.y * 5 - q5) * .04 * bass;
    float rotation = .01 * sin(ra.x * TWO_PI * 2 - q4 * 4) * (mid + treb);
    float zs = pow(max(zoom, .01), step30), rs = rotation * step30, sn = sin(rs), cs = cos(rs);
    float2 p = .5 + (uv - .5) * aspect;
    float2 d = (p - .5) / zs;
    p = .5 + float2(cs * d.x - sn * d.y, sn * d.x + cs * d.y);
    return .5 + (p - .5) / aspect;
}
[numthreads(256,1,1)]
void main(uint i:SV_GroupIndex){
    uint width,height;
    Previous.GetDimensions(width,height);
    float2 dims=width>0u ? float2(width,height) : viewportSize;
    float fraction=frameStep*.5;
    bool valid=distance(Previous.Load(int3(8,0,0)).rgb,Signature)<.01;
    float bass=valid?StatePositive(0):0,mid=valid?StatePositive(1):0,treb=valid?StatePositive(2):0;
    float q4=(valid?StatePositive(6):0)+fraction/30*(treb+mid)*.5;
    float q5=(valid?StatePositive(7):0)+fraction/30*bass;
    [loop] for(uint idx=i;idx<1813u;idx+=256u) {
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        Wave[9u+idx]=float4(float3(WarpVertex(coord,dims,bass,mid,treb,q4,q5,fraction),VertexRadAng(coord,dims).x),1);
    }
    if(i<6u)Wave[i]=float4(PackPositive(RelativeBands.Load(int3(i,0,0)).r),1);
    if(i==6u)Wave[i]=float4(PackPositive(q4),1);
    if(i==7u)Wave[i]=float4(PackPositive(q5),1);
    if(i==8u)Wave[i]=float4(Signature,1);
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
    o.pos=Clip(corner*float2(9,1));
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
static const float PI = 3.141592653589793;
static const float TWO_PI = 6.283185307179586;
static const int CONTROL_PIXELS = 9;
static const float3 Signature=float3(.1725,.5333,.9137);
float UnpackUnit(float3 p) {
    return dot(p, float3(1, 1.0 / 255, 1.0 / 65025));
}
float3 PackUnit(float x) {
    float3 p = frac(min(saturate(x), .999999) * float3(1, 255, 65025));
    return p - p.yzz * float3(1.0 / 255, 1.0 / 255, 0);
}
float UnpackPositive(float3 p) {
    float x = min(UnpackUnit(p), .999999);
    return x / max(1 - x, 1e-6);
}
float3 PackPositive(float x) {
    x = max(x, 0);
    return PackUnit(x / (1 + x));
}
float StatePositive(int x) {
    return UnpackPositive(Previous.Load(int3(x, 0, 0)).rgb);
}
float3 HistoryTexel(int2 p, int2 d) {
    p = clamp(p, int2(0, 0), d - 1);
    if (p.y == 0 && p.x < CONTROL_PIXELS)
        return 0;
    return Previous.Load(int3(p, 0)).rgb;
}
float3 History(float2 uv, float2 size) {
    int2 d = max(int2(size), int2(1, 1));
    float2 xy = saturate(uv) * size - .5;
    int2 b = int2(floor(xy));
    float2 f = frac(xy);
    float3 a = lerp(HistoryTexel(b, d), HistoryTexel(b + int2(1, 0), d), f.x);
    float3 c = lerp(HistoryTexel(b + int2(0, 1), d), HistoryTexel(b + 1, d), f.x);
    return lerp(a, c, f.y);
}
float2 VertexRadAng(float2 uv, float2 size) {
    float2 aspect = min(float2(1, 1), float2(size.x / size.y, size.y / size.x));
    float2 d = (uv - .5) * aspect;
    return float2(length(d) * 2, dot(d, d) < 1e-12 ? 0 : atan2(-d.y, d.x));
}
float2 WarpVertex(float2 uv, float2 size, float bass, float mid, float treb, float q4, float q5, float step30) {
    float2 aspect = min(float2(1, 1), float2(size.x / size.y, size.y / size.x));
    float2 ra = VertexRadAng(uv, size);
    float zoom = 1 + sin(ra.y * 5 - q5) * .04 * bass;
    float rotation = .01 * sin(ra.x * TWO_PI * 2 - q4 * 4) * (mid + treb);
    float zs = pow(max(zoom, .01), step30), rs = rotation * step30, sn = sin(rs), cs = cos(rs);
    float2 p = .5 + (uv - .5) * aspect;
    float2 d = (p - .5) / zs;
    p = .5 + float2(cs * d.x - sn * d.y, sn * d.x + cs * d.y);
    return .5 + (p - .5) / aspect;
}
StructuredBuffer<float4> MeshData : register(t3);
float3 AtVertex(uint idx,float2 dims,float fraction){
    float4 data=MeshData[9u+idx];
    [branch] if(data.w==0){
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        bool valid=distance(Previous.Load(int3(8,0,0)).rgb,Signature)<.01;
    float bass=valid?StatePositive(0):0,mid=valid?StatePositive(1):0,treb=valid?StatePositive(2):0;
    float q4=(valid?StatePositive(6):0)+fraction/30*(treb+mid)*.5;
    float q5=(valid?StatePositive(7):0)+fraction/30*bass;
        return float3(WarpVertex(coord,dims,bass,mid,treb,q4,q5,fraction),VertexRadAng(coord,dims).x);
    }
    return data.xyz;
}
float3 Grid(float2 uv,float2 size,float step30){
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
float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1, 1)), original = input.sceneSpacePos.xy / size;
    int2 pixel = int2(floor(input.sceneSpacePos.xy));
    float step30 = max(frameStep * .5, .0001), seconds = step30 / 30;
    if(pixel.y==0 && pixel.x<CONTROL_PIXELS)return float4(0,0,0,1);
    float3 info=Grid(original,size,step30);
    float2 uv=info.xy;
    float radius=info.z;
    float blurMix = step30 >= .9999 ? .2 : 1 - pow(.8, step30);
    float3 base = lerp(History(uv, size), Soft1(uv), blurMix);
    float denominator = max(1.4 * radius, 1e-6);
    float3 result;
    if (step30 >= .9999)
        result = base * base / denominator;
    else {
        float powerDelta = exp2(step30) - 1;
        result = base * pow(max(base / denominator, 1e-6), powerDelta);
    }
    return float4(saturate(result), 1);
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
bool IsControl(float2 uv, float2 size) {
    float2 p = uv * size;
    return p.x < 9.5 && p.y < 1.5;
}
float4 main(PSInput input):SV_Target {
    float2 uv=input.texelSpacePos.xy,mirror=1-uv;
    if(IsControl(uv,viewportSize))return float4(0,0,0,1);
    float value=Frame.SampleLevel(BlurSampler,uv,0).r;
    if(!IsControl(mirror,viewportSize))value+=Frame.SampleLevel(BlurSampler,mirror,0).r;
    float blurs=Soft1(uv).r+Soft3(uv).r+Soft1(mirror).r+Soft3(mirror).r;
    float mixed = lerp(blurs, value, value);
    return float4(saturate(pow(max(mixed, 0), float3(5, 1, .5))), 1);
}`;

    return {
        name: "0304", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 1822, groups: 1 },
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1 }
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
            feedback: { shader: feedback, inputs: [1] },
            post: { shader: post, inputs: [1, 5] }
        }
    };
};
