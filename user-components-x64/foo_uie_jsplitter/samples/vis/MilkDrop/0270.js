// MilkDrop 0270 — Orbiting emitters and a 30-sided recursive disc.
// Smooth the stereo line once, then draw the four offset strips. Blur precedes emission.
MilkDropPresets["0270"] = function (TARGET_FPS) {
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
static const float PI=3.14159265;
float2 PCM(int index, int start) {
    return clamp(float2(LeftPCM.Load(int3(start + index, 0, 0)),
                        RightPCM.Load(int3(start + index, 0, 0))), -1.0, 1.0)
           * 1.951;
}
float2 WaveVertex(float2 current, float2 ahead, float2 size) {
    float x = current.y * ahead.x + current.x * ahead.y;
    float y = current.y * current.y - ahead.x * ahead.x;
    float cs = cos(time * .3), sn = sin(time * .3);
    float2 aspect = min(float2(1, 1), float2(size.x / size.y, size.y / size.x));
    float2 native = float2(x * cs - y * sn, x * sn + y * cs) * aspect.yx;
    native += float2(.72, 0.0);
    return (native + 1.0) * .5 * size;
}
float3 Bands(int first) {
    return max(float3(RelativeBands.Load(int3(first, 0, 0)),
        RelativeBands.Load(int3(first + 1, 0, 0)),
        RelativeBands.Load(int3(first + 2, 0, 0))), 0.0);
}
float3 Quantize(float3 value) {
    return floor(saturate(value) * 255.0 + .5) / 255.0;
}
groupshared float2 xy[480];
groupshared float2 pcm[512];
float Unpack(float3 value) {
    return dot(value, float3(1, 1.0 / 255.0, 1.0 / 65025.0));
}
float DecodePositive(float3 value) {
    float v = min(Unpack(value), .999999);
    return v / max(1.0 - v, .000001);
}
float State(int index) {
    return DecodePositive(Previous.Load(int3(index, 0, 0)).rgb);
}
float4 Phases(float q8) {
    return float4(.62 * (.60 * sin(.374 * q8) + .40 * sin(.294 * q8)),
                  .738 * (.6 * sin(.3223 * q8) + .484 * sin(.2542 * q8)),
                  .539 * (.57 * sin(-.1914 * q8) + .368 * sin(.3895 * q8)),
                  .62 * (.60 * sin(.234 * q8) + .40 * sin(-.271 * q8)));
}
float2 WarpVertex(float2 uvOriginal, float2 size, float q8, float4 q, float step30) {
    float2 aspect = min(float2(1, 1), float2(size.x / size.y, size.y / size.x));
    float2 vertex = float2(uvOriginal.x * 2.0 - 1.0, 1.0 - uvOriginal.y * 2.0);
    float rad = length(vertex * aspect);
    float2 xy = .5 + float2(vertex.x, -vertex.y) * aspect * .5;
    float2 d = xy * 2.0 - 1.0 - q.xy;
    float angle = atan2(d.x, d.y + 1e-20);
    float mult = .008 / (length(d) + .4);
    float2 delta = mult * float2(sin(angle - 1.5), cos(angle - 1.64));
    d = xy * 2.0 - 1.0 - q.zw;
    angle = atan2(d.x, d.y + 1e-20);
    mult = .008 * sin(q8) / (length(d) + .4);
    delta += mult * float2(sin(angle + 1.5), cos(angle + 1.5));
    float zoom = pow(1.00496, pow(.80707, rad * 2.0 - 1.0) * step30);
    float2 uv = .5 + float2(vertex.x, -vertex.y) * aspect * .5 / zoom;
    uv = (uv - .5) / pow(float2(.99967, .99990), step30) + .5;
    float4 f = float4(11.68, 8.77, 10.54, 11.49) +
        float4(4, 3, 3, 4) * cos(time * float4(1.413, 1.113, 1.233, .933) +
                                float4(10, 7, 3, 5));
    uv += .00016 * .0035 * step30 * float2(
        sin(time * .333 + (vertex.x * f.x - vertex.y * f.w) / 1.331) +
        cos(time * .753 - (vertex.x * f.y - vertex.y * f.z) / 1.331),
        cos(time * .375 - (vertex.x * f.z + vertex.y * f.y) / 1.331) +
        sin(time * .825 + (vertex.x * f.x + vertex.y * f.w) / 1.331));
    float rotation = -.01 * rad * sin(q8) * step30;
    float sn = sin(rotation), cs = cos(rotation);
    float2 local = uv - .5;
    uv = .5 + float2(local.x * cs - local.y * sn, local.x * sn + local.y * cs);
    uv -= delta * step30;
    return .5 + (uv - .5) / aspect + .5 / size;
}
[numthreads(512,1,1)]
void main(uint i:SV_GroupIndex) {
    float2 size=viewportSize;
    float step30=min(frameStep*.5,1);
    float oldq8 = State(6);
    float previousQ8 = oldq8 + .11 * max(time - step30 / 30.0, 0.0);
    float sum = State(0) + State(3);
    float increment = sum > 1.8 ? min(previousQ8 + .25 * pow(max(sum - 1.0, 0.0), 5.0), 1.0) : 0.0;
    oldq8 += increment * step30;
    float q8 = oldq8 + .11 * time;
    float4 q=Phases(q8);
    [loop] for(uint j=i;j<1813u;j+=512u){
        float2 uv=float2(j%49u,j/49u)/float2(48,36);
        float2 partial=WarpVertex(uv,size,q8,q,step30);
        float2 full=step30>=1?partial:WarpVertex(uv,size,q8,q,1);
        Wave[481u+j]=float4(partial,full);
    }
    if(i==0u) {
        int start=max((int)pointCount-576,0);
        float2 a=PCM(0,start);
        pcm[0]=a;
        [loop] for(int k=1;k<512;k++){
            a=.9*a+.1*PCM(k,start);
            pcm[k]=a;
        }

    float volume = dot(Bands(0), .333);
    float alpha = 1.136;
    if (size.x == 256.0) alpha *= .07;
    else if (size.x == 512.0) alpha *= .09;
    else if (size.x == 1024.0) alpha *= .11;
    else if (size.x == 2048.0) alpha *= .13;
    alpha = saturate(alpha * (volume - 1.140) / (1.300 - 1.140));
        alpha=alpha<.004?0:floor(alpha*255+.5)/255;
    alpha = 1.0 - pow(saturate(1.0 - alpha), step30);
    float3 wave = float3(1, .83, 1.24) + float3(
        .350 * (.60 * sin(.980 * time) + .40 * sin(1.047 * time)),
        .4165 * (.534 * sin(1.0187 * time) + .352 * sin(1.1567 * time)),
        .350 * (.60 * sin(.814 * time) + .40 * sin(1.011 * time)));
        Wave[480]=float4(Quantize(wave)*alpha,alpha);
    }
    GroupMemoryBarrierWithGroupSync();
    if(i<480u)xy[i]=WaveVertex(pcm[i],pcm[i+32u],size);
    GroupMemoryBarrierWithGroupSync();
    if(i<480u){
        float2 m=.5*(-.15*xy[i>0u?i-1u:0u]+1.15*xy[i]+1.15*xy[min(i+1u,479u) ]-.15*xy[min(i+2u,479u)]);
        Wave[0+i]=float4(xy[i],m);
    }
}`;

    const shader = `
Texture2D<float> LeftPCM : register(t0);
Texture2D<float> RightPCM : register(t1);
Texture2D<float> RelativeBands : register(t2);
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
struct VS_OUTPUT {
    float4 clipSpacePos : SV_POSITION;
    float4 sceneSpacePos : SCENE_POS;
};
static const float PI = 3.141592653589793;
float3 PackPositive(float x) {
    x = max(x, 0.0);
    float3 v = frac(min(x / (1.0 + x), .999999) *
                    float3(1.0, 255.0, 65025.0));
    return v - v.yzz * float3(1.0 / 255.0, 1.0 / 255.0, 0.0);
}
float3 Quantize(float3 value) {
    return floor(saturate(value) * 255.0 + .5) / 255.0;
}
float3 Bands(int first) {
    return max(float3(RelativeBands.Load(int3(first, 0, 0)),
        RelativeBands.Load(int3(first + 1, 0, 0)),
        RelativeBands.Load(int3(first + 2, 0, 0))), 0.0);
}
float CenterTransmittance(float2 uv, float2 size, float step30) {
    float aspectY = min(size.y / size.x, 1.0);
    float diamond = abs(uv.x - .5) / (.025 * aspectY) +
                    abs(uv.y - .5) / .025;
    return pow(1.0 - (3.0 / 32.0) * saturate(1.0 - diamond), step30);
}
float3 OrbitingShape(float2 uv, float2 size, float2 center,
                    float radius, float3 centerColor) {
    float aspectY = min(size.y / size.x, 1.0);
    float2 local = float2((uv.x - center.x) / aspectY,
                          uv.y - (1.0 - center.y));
    if(any(abs(local)>radius*.5)) return 0;
    const float sector = 2.0 * PI / 40.0;
    float angle = frac((atan2(local.y, local.x) - PI * .25) / sector) *
                  sector - sector * .5;
    float boundary = radius * .5 * cos(sector * .5) /
                     max(cos(angle), .000001);
    float weight = saturate(1.0 - length(local) / max(boundary, .000001));
    return Quantize(centerColor) * weight * weight;
}
float4 main(VS_OUTPUT input) : SV_Target {
    float2 p = input.sceneSpacePos.xy;
    int2 pixel = int2(floor(p));
    if (pixel.y == 0 && pixel.x < 16) {
        if (pixel.x < 6)
            return float4(PackPositive(RelativeBands.Load(int3(pixel.x, 0, 0))), 1.0);
        return 0.0;
    }
    float2 size = max(viewportSize, float2(1, 1));
    float2 uv = p / size;
    float step30 = max(frameStep * .5, .0001);
    float3 att = Bands(3);
    float frame30 = time * 30.0;
    float3 rgb = OrbitingShape(uv, size,
        float2(.57 + .189 * sin(time), .5 + .3 * cos(time)),
        .1 * att.y, .5 + .5 * sin(frame30 * .5 + float3(0, 4.188, 2.094)));
    rgb += OrbitingShape(uv, size,
        float2(.5 + .225 * sin(time + 2.09), .45 + .25 * cos(time + 1.797)),
        .103 * att.x, float3(.4686 + .4686 * sin(frame30 * .4686),
        .612 + .612 * sin(frame30 * .612 + 3.2666),
        .5 + .5 * sin(frame30 * .5 + 2.094)));
    rgb += OrbitingShape(uv, size,
        float2(.44 + .216 * sin(time + 5.154), .5 + .3 * cos(time + 4.19)),
        .09 * att.z, .5 + .5 * sin(frame30 * .5 + float3(0, 4.188, 2.094)));
    rgb = saturate(rgb * step30);
    return float4(rgb*CenterTransmittance(uv,size,step30),0);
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
    float4 ca=Wave[480],cb=ca;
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
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
float CenterTransmittance(float2 uv, float2 size, float step30) {
    float aspectY = min(size.y / size.x, 1.0);
    float diamond = abs(uv.x - .5) / (.025 * aspectY) +
                    abs(uv.y - .5) / .025;
    return pow(1.0 - (3.0 / 32.0) * saturate(1.0 - diamond), step30);
}
float4 main(float4 p:SV_POSITION,nointerpolation float4 ca:COLOR0,
            nointerpolation float4 cb:COLOR1,float2 uv:TEXCOORD0,nointerpolation float span:TEXCOORD1):SV_Target {
    if(p.y<1 && p.x<16) return 0;
    float d=length(float2(uv.x-clamp(uv.x,0.0,span),uv.y));
    ca.rgb*=CenterTransmittance(p.xy/viewportSize,viewportSize,frameStep*.5);
    return ca*(1.0-smoothstep(.35,1.15,d));
}`;

    const image = first => `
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
${first ? `    uint w,h;
    Frame.GetDimensions(w,h);
    if(uv.y*h<1.5 && uv.x*w<16.5)return 0;
` : ''}    return Frame.SampleLevel(LinearFilter,uv,0).rgb;
}
`;
    // Blur1 captures the warped history before adding the current wave.
    // Tap distances use the dimensions of the preceding stage.
    const filter = first => image(first) + `
float2 PixelSize(){
    uint width,height;
    Frame.GetDimensions(width,height);
    return 1.0/float2(width,height);
}
float3 Pair(float2 uv,float2 offset){
    return Tap(uv-offset)+Tap(uv+offset);
}
`;
    const horizontal = first => filter(first) + `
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
    const vertical = (darken,limiter) => filter(false) + `
float4 main(PSInput input):SV_Target {
    float2 d=PixelSize();
    float2 p=input.tex.xy+float2(d.x,0);
    float2 axis=float2(0,d.y);
    float3 c=(14.2*Pair(p,axis*(12.8/14.2))
             +4.1*Pair(p,axis*(2.0+2.0/4.1)))/36.6;
${darken ? `    float2 margin=min(input.tex.xy,1.0-input.tex.xy);
    c*=0.705+0.295*saturate(5.0*sqrt(max(0.0,min(margin.x,margin.y))));
` : ''}    return float4(${limiter ? "min(c,.88)" : "c"},1);
}`;

    const feedback = `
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
static const float PI = 3.141592653589793;
float Unpack(float3 value) {
    return dot(value, float3(1, 1.0 / 255.0, 1.0 / 65025.0));
}
float DecodePositive(float3 value) {
    float v = min(Unpack(value), .999999);
    return v / max(1.0 - v, .000001);
}
float3 PackPositive(float value) {
    value = max(value, 0.0);
    float3 v = frac(min(value / (1.0 + value), .999999) *
                    float3(1, 255, 65025));
    return v - v.yzz * float3(1.0 / 255.0, 1.0 / 255.0, 0);
}
float State(int index) {
    return DecodePositive(Frame.Load(int3(index, 0, 0)).rgb);
}
bool IsControl(float2 uv, float2 size) {
    return uv.y * size.y < 1.5 && uv.x * size.x < 16.5;
}
float3 Image(float2 uv, float2 size, float2 origin, float2 scale) {
    uv = saturate(uv);
    if (IsControl(uv, size)) return 0.0;
    return Frame.SampleLevel(BlurSampler, origin + uv * scale, 0).rgb;
}
float2 MeshWeights(float2 uv, out float2 a, out float2 b, out float2 c,
                   out float3 weights) {
    const float2 grid = float2(48, 36);
    float2 scaled = saturate(uv) * grid;
    float2 cell = min(floor(scaled), grid - 1.0);
    float2 f = scaled - cell;
    bool lower = f.x + f.y <= 1.0;
    a = (cell + (lower ? float2(0, 0) : float2(1, 0))) / grid;
    b = (cell + (lower ? float2(1, 0) : float2(0, 1))) / grid;
    c = (cell + (lower ? float2(0, 1) : float2(1, 1))) / grid;
    weights = lower ? float3(1.0 - f.x - f.y, f.x, f.y) :
                      float3(1.0 - f.y, 1.0 - f.x, f.x + f.y - 1.0);
    return f;
}
float4 Phases(float q8) {
    return float4(.62 * (.60 * sin(.374 * q8) + .40 * sin(.294 * q8)),
                  .738 * (.6 * sin(.3223 * q8) + .484 * sin(.2542 * q8)),
                  .539 * (.57 * sin(-.1914 * q8) + .368 * sin(.3895 * q8)),
                  .62 * (.60 * sin(.234 * q8) + .40 * sin(-.271 * q8)));
}
float2 WarpVertex(float2 uvOriginal, float2 size, float q8, float4 q, float step30) {
    float2 aspect = min(float2(1, 1), float2(size.x / size.y, size.y / size.x));
    float2 vertex = float2(uvOriginal.x * 2.0 - 1.0, 1.0 - uvOriginal.y * 2.0);
    float rad = length(vertex * aspect);
    float2 xy = .5 + float2(vertex.x, -vertex.y) * aspect * .5;
    float2 d = xy * 2.0 - 1.0 - q.xy;
    float angle = atan2(d.x, d.y + 1e-20);
    float mult = .008 / (length(d) + .4);
    float2 delta = mult * float2(sin(angle - 1.5), cos(angle - 1.64));
    d = xy * 2.0 - 1.0 - q.zw;
    angle = atan2(d.x, d.y + 1e-20);
    mult = .008 * sin(q8) / (length(d) + .4);
    delta += mult * float2(sin(angle + 1.5), cos(angle + 1.5));
    float zoom = pow(1.00496, pow(.80707, rad * 2.0 - 1.0) * step30);
    float2 uv = .5 + float2(vertex.x, -vertex.y) * aspect * .5 / zoom;
    uv = (uv - .5) / pow(float2(.99967, .99990), step30) + .5;
    float4 f = float4(11.68, 8.77, 10.54, 11.49) +
        float4(4, 3, 3, 4) * cos(time * float4(1.413, 1.113, 1.233, .933) +
                                float4(10, 7, 3, 5));
    uv += .00016 * .0035 * step30 * float2(
        sin(time * .333 + (vertex.x * f.x - vertex.y * f.w) / 1.331) +
        cos(time * .753 - (vertex.x * f.y - vertex.y * f.z) / 1.331),
        cos(time * .375 - (vertex.x * f.z + vertex.y * f.y) / 1.331) +
        sin(time * .825 + (vertex.x * f.x + vertex.y * f.w) / 1.331));
    float rotation = -.01 * rad * sin(q8) * step30;
    float sn = sin(rotation), cs = cos(rotation);
    float2 local = uv - .5;
    uv = .5 + float2(local.x * cs - local.y * sn, local.x * sn + local.y * cs);
    uv -= delta * step30;
    return .5 + (uv - .5) / aspect + .5 / size;
}
StructuredBuffer<float4> Grid:register(t3);
float2 FetchWarp(float2 uv,float2 size,float q8,float4 q,float step30){
    uint2 v=(uint2)round(uv*float2(48,36));
    float4 p=Grid[481u+v.y*49u+v.x];
    if(all(p==0))return WarpVertex(uv,size,q8,q,step30);
    return step30>=1?p.zw:p.xy;
}
float2 MeshUV(float2 uv, float2 size, float q8, float4 q, float step30) {
    float2 a, b, c; float3 weight;
    MeshWeights(uv, a, b, c, weight);
    float2 corners[3] = { a, b, c };
    float2 transformed[3];
    [unroll]
    for (int i = 0; i < 3; ++i)
        transformed[i] = FetchWarp(corners[i], size, q8, q, step30);
    return transformed[0] * weight.x + transformed[1] * weight.y +
           transformed[2] * weight.z;
}
float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1, 1));
    float2 original = input.sceneSpacePos.xy / size;
    float2 scale = float2(ddx(input.texelSpacePos.x) * size.x,
                          ddy(input.texelSpacePos.y) * size.y);
    float2 origin = input.texelSpacePos.xy - original * scale;
    float step30 = max(frameStep * .5, .0001);
    float oldq8 = State(6);
    float previousQ8 = oldq8 + .11 * max(time - step30 / 30.0, 0.0);
    float sum = State(0) + State(3);
    float increment = sum > 1.8 ? min(previousQ8 + .25 * pow(max(sum - 1.0, 0.0), 5.0), 1.0) : 0.0;
    oldq8 += increment * step30;
    float q8 = oldq8 + .11 * time;
    if (original.y * size.y < 1.0 && original.x * size.x < 16.0) {
        int pixel = (int)floor(original.x * size.x);
        if (pixel < 6) return 0.0;
        return float4(pixel == 6 ? PackPositive(oldq8) : float3(0, 0, 0), 1.0);
    }
    float4 q = Phases(q8);
    float2 local = float2((original.x - .5) / min(size.y / size.x, 1.0), original.y - .5);
    float rotation = .02 + .6 * time;
    const float sector = 2.0 * PI / 30.0;
    float angle = frac((atan2(local.y, local.x) - rotation - PI * .25) / sector) *
                  sector - sector * .5;
    float boundary = .3 * cos(sector * .5) / max(cos(angle), .000001);
    float radial = length(local) / boundary;
    bool inDisc = radial < 1.0;
    float effectStep = inDisc ? 1.0 : step30;
    float2 uv = MeshUV(original, size, q8, q, effectStep);
    uv += .1 * float2(q.x + q.z, q.y + q.w) / 30.0 * effectStep;
    float2 uv6 = uv - .51;
    uv6 = mul(uv6, float2x2(q.x, q.y, q.z, q.w));
    float3 mus = (.24 / max(sqrt(abs(uv6.y)), 1e-15)) * float3(2, 1.1, 2);
    float3 sharp = Image(uv, size, origin, scale);
    float3 blur = Soft1(frac(uv));
    float decay = pow(.843, effectStep);
    float3 drive = (-.054 * blur + .052 * mus) * .843 - .01;
    float3 result = sharp * decay + drive * ((1.0 - decay) / (1.0 - .843));
    result = saturate(result);
    if (inDisc) {
        float cs = cos(rotation), sn = sin(rotation);
        float2 textureLocal = float2(cs * local.x + sn * local.y,
                                     -sn * local.x + cs * local.y);
        float2 textureUV = .5 + textureLocal * (1.0 / .6) *
            float2(min(size.y / size.x, 1.0), 1.0);
        float shapeAlpha = lerp(252.0 / 255.0, 1.0, radial);
        shapeAlpha = 1.0 - pow(saturate(1.0 - shapeAlpha), effectStep);
        float3 tint = pow(lerp(float3(1, 250.0 / 255.0, 1), 1.0, radial), effectStep);
        result = lerp(result, Image(textureUV, size, origin, scale) * tint, shapeAlpha);
        if (step30 < .9999)
            result = lerp(Image(original, size, origin, scale), result, step30);
    }
    float diamond = abs(local.x) / .025 + abs(local.y) / .025;
    result *= pow(1.0 - (3.0 / 32.0) * saturate(1.0 - diamond), step30);
    return float4(saturate(result), 1.0);
}`;

    const post = `
SamplerState BlurSampler : register(s0);
Texture2D<float4> Level1 : register(t4);
float3 Soft1(float2 uv){return Level1.SampleLevel(BlurSampler,uv,0).rgb;}
Texture2D<float4> Level2 : register(t5);
float3 Soft2(float2 uv){return Level2.SampleLevel(BlurSampler,uv,0).rgb;}
Texture2D<float4> Level3 : register(t6);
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
static const float PI = 3.141592653589793;
bool IsControl(float2 uv, float2 size) {
    return uv.y * size.y < 1.5 && uv.x * size.x < 16.5;
}
float3 Image(float2 uv, float2 size, float2 origin, float2 scale) {
    uv = saturate(uv);
    if (IsControl(uv, size)) return 0.0;
    return Frame.SampleLevel(BlurSampler, origin + uv * scale, 0).rgb;
}
float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1, 1));
    float2 uv = input.sceneSpacePos.xy / size;
    float2 scale = float2(ddx(input.texelSpacePos.x) * size.x,
                          ddy(input.texelSpacePos.y) * size.y);
    float2 origin = input.texelSpacePos.xy - uv * scale;
    if (IsControl(uv, size)) return float4(0, 0, 0, 1);
    float3 base = Soft1(uv)+Soft2(uv)+Soft3(uv)+Image(uv, size, origin, scale) * .8 - .4;
    float a = base.x / 4.0, b = base.y / 4.0, c = base.z / 4.0;
    c = c + b + a * b;
    a = a + c + a * c;
    base = .3 * a;
    float3 result = base * (1.3 - base) * (.7 - base) * 2.0 * float3(2.2, .4, 1.2) +
                    base * base * float3(2.9, 2.5, .8);
    result /= float3(2.1, -.8, 2.6);
    result *= 1.5;
    return float4(saturate(result), 1.0);
}`;

    return {
        name: "0270", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 2294, groups: 1 },
            shader,
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 3832 }
            ],
            passes: [
                { shader: horizontal(true), input: "warp", scale: 0.5 },
                { shader: vertical(true), input: 0, scale: 0.25 },
                { shader: horizontal(false), input: 1, scale: 0.125 },
                { shader: vertical(false,true), input: 2, scale: 0.125 },
                { shader: horizontal(false), input: 3, scale: 0.0625 },
                { shader: vertical(false,true), input: 4, scale: 0.0625 }
            ],
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            feedback: { shader: feedback, inputs: [1] },
            post: { shader: post, inputs: [1, 3, 5] }
        }
    };
};
