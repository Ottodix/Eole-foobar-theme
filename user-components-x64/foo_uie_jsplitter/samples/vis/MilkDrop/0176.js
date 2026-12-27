// MilkDrop 0176 — Star warp. One 84-sided fan and 41 independent point trials per saved frame.
// The radial warp folds the image. Resolve a complete step before blending
// with the last saved image so previews never sample a different fold.
MilkDropPresets["0176"] = function (TARGET_FPS) {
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
float Hash12(float2 p) {
    return frac(sin(dot(p, float2(127.1, 311.7))) * 43758.5453);
}
static const float PI = 3.141592653589793;
static const float TWO_PI = 6.283185307179586;
static const float MUSIC_PERIOD = 31.41592653589793; 
static const float3 MAGIC = float3(0.1725, 0.5333, 0.9137);
static const int PRIVATE_WIDTH = 6;
float3 PackUnit(float x) {
    float3 v = frac(min(saturate(x), 0.999999) *
                    float3(1.0, 255.0, 65025.0));
    return v - v.yzz * float3(1.0 / 255.0, 1.0 / 255.0, 0.0);
}
float UnpackUnit(float3 v) {
    return dot(v, float3(1.0, 1.0 / 255.0, 1.0 / 65025.0));
}
float DecodePositive(float3 rgb) {
    float a = min(UnpackUnit(rgb), 0.99999);
    return a / max(1.0 - a, 0.00001);
}
float3 State(int x) {
    return Previous.Load(int3(x, 0, 0)).rgb;
}
float TargetTime() {
    return time + (1.0 - saturate(frameStep * 0.5)) / 30.0;
}
float2 VertexWarp(float2 original, float2 size, float2 q,
                  float step30) {
    float targetTime = TargetTime();
    float x = original.x;
    float y = 1.0 - original.y;
    float deltaX = x - 0.5 - q.x;
    float deltaY = y - 0.5 + q.y;
    float rd = length(float2(deltaX * 2.0, deltaY * 1.5));
    float denominator = abs(deltaX) > 1e-6 ? deltaX :
                        (deltaX < 0.0 ? -1e-6 : 1e-6);
    float ag = atan(deltaY / denominator);
    float star = sin(ag * 6.0 + targetTime) * ((2.0 - rd) - ag) / 5.0;
    float zm = 1.0 + star / 20.0;
    float stretch = zm * rd;
    stretch = abs(stretch) < 0.0001 ?
        (stretch < 0.0 ? -0.0001 : 0.0001) : stretch;
    float2 centre = float2(0.5 + q.x, 0.5 + q.y);
    float zoom = 0.99951;
    float2 uv = 0.5 + (original - 0.5) / zoom;
    uv = centre + (uv - centre) / stretch;
    float2 vertex = float2(2.0 * original.x - 1.0,
                           1.0 - 2.0 * original.y);
    float4 factors = float4(
        11.68 + 4.0 * cos(targetTime * 1.413 + 10.0),
         8.77 + 3.0 * cos(targetTime * 1.113 + 7.0),
        10.54 + 3.0 * cos(targetTime * 1.233 + 3.0),
        11.49 + 4.0 * cos(targetTime * 0.933 + 5.0));
    float2 w = vertex / 1.331;
    float wx = sin(targetTime * 0.333 + w.x * factors.x - w.y * factors.w) +
               cos(targetTime * 0.753 - w.x * factors.y + w.y * factors.z);
    float wy = cos(targetTime * 0.375 - w.x * factors.z - w.y * factors.y) +
               sin(targetTime * 0.825 + w.x * factors.x + w.y * factors.w);
    uv += 0.010 * 0.0035 * float2(wx, -wy);
    return lerp(original, uv, saturate(step30));
}
float3 PackPositive(float x) {
    x = max(x, 0.0);
    return PackUnit(x / (1.0 + x));
}
[numthreads(256,1,1)]
void main(uint i:SV_GroupIndex) {
    uint width,height;
    Previous.GetDimensions(width,height);
    float2 dims=width>0u ? float2(width,height) : viewportSize;
    float phase = saturate(frameStep * .5);
    float fraction = max(frameStep * .5, 1.0);
    float targetTime = TargetTime();
    float3 signature = State(5);
    bool initialized = all(abs(signature - MAGIC) < float3(0.012, 0.012, 0.012));
    float mid = initialized?DecodePositive(State(0)):0;
    float bass = initialized?DecodePositive(State(1)):0;
    float previousPhase = initialized ? UnpackUnit(State(2)) : 0.0;
    float music = frac(previousPhase +
        (0.05 / MUSIC_PERIOD) * mid * mid * mid * fraction);
    float musicTime = music * MUSIC_PERIOD;
    float2 q = float2(0.6 * cos(musicTime * 0.6),
                      0.6 * sin(musicTime * 0.4));
    [loop] for(uint idx=i;idx<1813u;idx+=256u) {
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        Wave[44u+idx]=float4(VertexWarp(coord,dims,q,fraction),0,1);
    }
    if(i<2u)Wave[i]=float4(PackPositive(RelativeBands.Load(int3(1u-i,0,0)).r),1);
    if(i==0u) {
        float2 center=float2(.5+.34*sin(.3*targetTime)+.1*sin(2.3*targetTime),.5-.34*cos(.3*targetTime)-.1*cos(2.3*targetTime));
        Wave[2]=float4(center*dims,.5*(.16777+bass)*min(dims.x,dims.y),phase);
    }
    if(i<41u){
        float2 seed=float2(i,floor(targetTime*30));
        float2 randPos=float2(Hash12(seed+9),Hash12(seed+47));
        float2 xy=floor(randPos*1001)*.001;
        Wave[i+3]=float4(floor(xy*dims),floor(Hash12(seed+85)*1001)>900?.5*phase:0,1);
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
struct Fan {float4 pos:SV_POSITION;float4 colour:COLOR0;};
Fan main(uint id:SV_VertexID,uint k:SV_InstanceID){
    float4 info=Wave[2];
    float a=.785398163+6.283185307*(k+(id==2u?1u:0u))/84;
    Fan o;
    o.pos=Clip(info.xy+(id==0u?float2(0,0):info.z*float2(cos(a),sin(a))));
    o.colour=float4(0,0,id==0u?.12*info.w:0,0);
    return o;
}`;

    const pixel0 = `
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
float4 main(float4 p:SV_POSITION,float4 colour:COLOR0):SV_Target {
    float2 uv=p.xy/viewportSize;
    if((p.y<1&&p.x<6)||any(min(uv,1-uv)<.0025))discard;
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
    float4 pointData=Wave[3u+k];
    o.pos=Clip(pointData.xy+corner);
    o.colour=float4(0,pointData.z,0,0);
    return o;
}`;

    const vertex2 = `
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

    const pixel2 = `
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
SamplerState LinearSampler:register(s0);
Texture2D Previous : register(t0);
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
static const float PI = 3.141592653589793;
static const float TWO_PI = 6.283185307179586;
static const float MUSIC_PERIOD = 31.41592653589793; 
static const float3 MAGIC = float3(0.1725, 0.5333, 0.9137);
static const int PRIVATE_WIDTH = 6;
float3 PackUnit(float x) {
    float3 v = frac(min(saturate(x), 0.999999) *
                    float3(1.0, 255.0, 65025.0));
    return v - v.yzz * float3(1.0 / 255.0, 1.0 / 255.0, 0.0);
}
float UnpackUnit(float3 v) {
    return dot(v, float3(1.0, 1.0 / 255.0, 1.0 / 65025.0));
}
float DecodePositive(float3 rgb) {
    float a = min(UnpackUnit(rgb), 0.99999);
    return a / max(1.0 - a, 0.00001);
}
float3 State(int x) {
    return Previous.Load(int3(x, 0, 0)).rgb;
}
int WrapIndex(int index, int count) {
    int wrapped = index % count;
    return wrapped < 0 ? wrapped + count : wrapped;
}
float3 Texel(int2 p, int2 dim) {
    p.x = WrapIndex(p.x, dim.x);
    p.y = WrapIndex(p.y, dim.y);
    if (p.y == 0 && p.x < PRIVATE_WIDTH) return 0.0;
    return Previous.Load(int3(p, 0)).rgb;
}
float3 History(float2 uv, float2 size) {
    float2 tap=frac(uv),loc=tap*size;
    [branch] if(all(loc>=.5) && all(loc<=size-.5) && (loc.y>=1.5 || loc.x>=6.5))
        return Previous.SampleLevel(LinearSampler,tap,0).rgb;
    int2 dim = max(int2(size), int2(1, 1));
    float2 coord = uv * size - 0.5;
    int2 p = int2(floor(coord));
    float2 f = frac(coord);
    float3 top = lerp(Texel(p, dim), Texel(p + int2(1, 0), dim), f.x);
    float3 bottom = lerp(Texel(p + int2(0, 1), dim),
                         Texel(p + int2(1, 1), dim), f.x);
    return lerp(top, bottom, f.y);
}
float Hash11(float value) {
    return frac(sin(value * 127.1 + 311.7) * 43758.5453);
}
float3 NoiseTexel(int2 p) {
    float2 v = float2(WrapIndex(p.x, 256), WrapIndex(p.y, 256));
    return frac(sin(float3(
        dot(v, float2(127.1, 311.7)),
        dot(v, float2(269.5, 183.3)),
        dot(v, float2(419.2, 371.9)))) * 43758.5453);
}
float3 NoiseLQ(float2 uv) {
    float2 coord = frac(uv) * 256.0 - 0.5;
    int2 base = int2(floor(coord));
    float2 f = frac(coord);
    float3 a = lerp(NoiseTexel(base), NoiseTexel(base + int2(1, 0)), f.x);
    float3 b = lerp(NoiseTexel(base + int2(0, 1)),
                    NoiseTexel(base + int2(1, 1)), f.x);
    return lerp(a, b, f.y);
}
float TargetTime() {
    return time + (1.0 - saturate(frameStep * 0.5)) / 30.0;
}
float2 VertexWarp(float2 original, float2 size, float2 q,
                  float step30) {
    float targetTime = TargetTime();
    float x = original.x;
    float y = 1.0 - original.y;
    float deltaX = x - 0.5 - q.x;
    float deltaY = y - 0.5 + q.y;
    float rd = length(float2(deltaX * 2.0, deltaY * 1.5));
    float denominator = abs(deltaX) > 1e-6 ? deltaX :
                        (deltaX < 0.0 ? -1e-6 : 1e-6);
    float ag = atan(deltaY / denominator);
    float star = sin(ag * 6.0 + targetTime) * ((2.0 - rd) - ag) / 5.0;
    float zm = 1.0 + star / 20.0;
    float stretch = zm * rd;
    stretch = abs(stretch) < 0.0001 ?
        (stretch < 0.0 ? -0.0001 : 0.0001) : stretch;
    float2 centre = float2(0.5 + q.x, 0.5 + q.y);
    float zoom = 0.99951;
    float2 uv = 0.5 + (original - 0.5) / zoom;
    uv = centre + (uv - centre) / stretch;
    float2 vertex = float2(2.0 * original.x - 1.0,
                           1.0 - 2.0 * original.y);
    float4 factors = float4(
        11.68 + 4.0 * cos(targetTime * 1.413 + 10.0),
         8.77 + 3.0 * cos(targetTime * 1.113 + 7.0),
        10.54 + 3.0 * cos(targetTime * 1.233 + 3.0),
        11.49 + 4.0 * cos(targetTime * 0.933 + 5.0));
    float2 w = vertex / 1.331;
    float wx = sin(targetTime * 0.333 + w.x * factors.x - w.y * factors.w) +
               cos(targetTime * 0.753 - w.x * factors.y + w.y * factors.z);
    float wy = cos(targetTime * 0.375 - w.x * factors.z - w.y * factors.y) +
               sin(targetTime * 0.825 + w.x * factors.x + w.y * factors.w);
    uv += 0.010 * 0.0035 * float2(wx, -wy);
    return lerp(original, uv, saturate(step30));
}
StructuredBuffer<float4> MeshData : register(t3);
float2 AtVertex(uint idx,float2 dims,float fraction){
    float4 data=MeshData[44u+idx];
    [branch] if(data.w==0){
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        float3 signature = State(5);
    bool initialized = all(abs(signature - MAGIC) < float3(0.012, 0.012, 0.012));
    float mid = initialized?DecodePositive(State(0)):0;
    float bass = initialized?DecodePositive(State(1)):0;
    float previousPhase = initialized ? UnpackUnit(State(2)) : 0.0;
    float music = frac(previousPhase +
        (0.05 / MUSIC_PERIOD) * mid * mid * mid * fraction);
    float musicTime = music * MUSIC_PERIOD;
    float2 q = float2(0.6 * cos(musicTime * 0.6),
                      0.6 * sin(musicTime * 0.4));
        return VertexWarp(coord,dims,q,fraction);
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
float3 InnerBorderColor(float counter1, float counter2, float color) {
    int c = (int)color;
    float r = c == 1 || c == 2 || c == 3 ? 1.0 :
              c == 4 ? sin(counter2 + 2.1) :
              c == 5 || c == 6 ? 0.0 : sin(counter1);
    float g = c == 1 ? 0.0 :
              c == 2 ? sin(counter2 * 0.5) :
              c == 3 ? sin((counter1 + 1.75) * 0.4) :
              c == 4 || c == 5 ? 1.0 :
              c == 6 ? sin(counter2 + 2.0) : 0.0;
    float b = c == 1 ? sin(counter1 + 2.1) :
              c == 2 || c == 3 || c == 4 ? 0.0 :
              c == 5 ? sin(counter1) : 1.0;
    return saturate(float3(0.5 * r, 0.5 * g, b));
}
float4 main(VS_OUTPUT input) : SV_Target {
    float2 size = max(viewportSize, float2(1.0, 1.0));
    float2 p = input.sceneSpacePos.xy;
    float2 original = p / size;
    float phase = saturate(frameStep * 0.5);
    float step30 = max(frameStep * 0.5, 1.0);
    float targetTime = TargetTime();
    float frameIndex = floor(targetTime * 30.0);
    float3 signature = State(5);
    bool initialized = all(abs(signature - MAGIC) < float3(0.012, 0.012, 0.012));
    float mid = initialized?DecodePositive(State(0)):0;
    float bass = DecodePositive(State(1));
    float previousPhase = initialized ? UnpackUnit(State(2)) : 0.0;
    float music = frac(previousPhase +
        (0.05 / MUSIC_PERIOD) * mid * mid * mid * step30);
    float musicTime = music * MUSIC_PERIOD;
    float2 q = float2(0.6 * cos(musicTime * 0.6),
                      0.6 * sin(musicTime * 0.4));
    float4 counters = Previous.Load(int3(3, 0, 0));
    float c1 = initialized ? floor(counters.r * 5.0 + 0.5) * 0.2 : 0.0;
    float c2 = initialized ? floor(counters.g * 5.0 + 0.5) * 0.2 : 0.0;
    float color = initialized ? floor(counters.b * 8.0 + 0.5) : 0.0;
    bool delay2 = initialized && counters.a > 0.5;
    float tick = fmod(floor(max(targetTime, 0.0) * 30.0), 256.0);
    float oldTick = floor(State(4).r * 255.0 + 0.5);
    if (!initialized || abs(tick - oldTick) > 0.5) {
        c1 = c2 >= 0.999 ? (c1 >= 0.999 ? 0.0 : c1 + 0.2) : 1.0;
        c2 = c1 >= 0.999 ? (c2 >= 0.999 ? 0.0 : c2 + 0.2) : 1.0;
        int delay1 = delay2 ? 1 :
            (((int)color % 2) == 1
                ? (c1 >= 0.999 ? 2 : 0)
                : (c2 >= 0.999 ? 2 : 0));
        delay2 = delay1 == 2;
        color = color > 7.0 ? 0.0 :
                (delay1 == 1 ? color + 1.0 : color);
    }
    if (p.y < 1.0 && p.x >= 0.0 && p.x < PRIVATE_WIDTH) {
        if (p.x < 2.0) return 0.0;
        if (p.x < 3.0) return float4(PackUnit(music), 1.0);
        if (p.x < 4.0) return float4(c1, c2, color / 8.0,
                                    delay2 ? 1.0 : 0.0);
        if (p.x < 5.0) return float4(tick / 255.0, 0.0, 0.0, 1.0);
        return float4(MAGIC, 1.0);
    }
    float2 mesh = MeshUV(original,size,step30);
    float2 uv = input.texelSpacePos.xy + (mesh - original);
    float3 blurry = History(uv + 1.0 / size, size);
    uv += (blurry.xy - 0.37) * (0.01*step30);
    float3 result = History(uv, size);
    float2 randomOffset = float2(Hash11(frameIndex * 1.123 + 12.8),
                                 Hash11(frameIndex * 2.031 + 94.2));
    result += (NoiseLQ(original * 4.0 + randomOffset) * 2.0 - 1.0) *
              (0.02 * step30);
    float angle = all(original==.5)?0:atan2(original.y - 0.5, original.x - 0.5);
    result += cos(angle * 17.0 + targetTime * 12.0) * (0.15 * step30);
    float edge = min(min(original.x, original.y),
                     min(1.0 - original.x, 1.0 - original.y));
    if (edge < 0.0025) {
        float3 border = InnerBorderColor(c1, c2, color);
        result = border;
    }
    // Load the saved texel at this pixel, without a second resampling.
    // Geometry adds its fraction of the new fan and dots afterwards.
    [branch] if (phase < 1.0) {
        float3 old = Previous.Load(int3(int2(p), 0)).rgb;
        result = lerp(old, saturate(result), phase);
    }
    return float4(saturate(result), 1.0);
}`;

    const post = `
SamplerState LinearSampler:register(s0);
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
int WrapIndex(int index, int count) {
    int wrapped = index % count;
    return wrapped < 0 ? wrapped + count : wrapped;
}
float3 Pixel(int2 p, int2 dim) {
    p.x = WrapIndex(p.x, dim.x);
    p.y = WrapIndex(p.y, dim.y);
    return p.y == 0 && p.x < 6 ? 0.0 :
           Frame.Load(int3(p, 0)).rgb;
}
float3 SampleCanvas(float2 uv, float2 size) {
    float2 tap=frac(uv),loc=tap*size;
    [branch] if(all(loc>=.5) && all(loc<=size-.5) && (loc.y>=1.5 || loc.x>=6.5))
        return Frame.SampleLevel(LinearSampler,tap,0).rgb;
    int2 dim = max(int2(size), int2(1, 1));
    float2 coord = uv * size - 0.5;
    int2 base = int2(floor(coord));
    float2 f = frac(coord);
    float3 top = lerp(Pixel(base, dim),
                      Pixel(base + int2(1, 0), dim), f.x);
    float3 bottom = lerp(Pixel(base + int2(0, 1), dim),
                         Pixel(base + int2(1, 1), dim), f.x);
    return lerp(top, bottom, f.y);
}
float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1.0, 1.0));
    float2 uv = input.texelSpacePos.xy;
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float2 p = (uv - 0.5) * aspect;
    const float angleA = 6.28 * 0.333;
    const float angleB = 6.28 * 0.667;
    float sa, ca, sb, cb;
    sincos(angleA, sa, ca);
    sincos(angleB, sb, cb);
    float2 uv2 = float2(p.x * ca - p.y * sa,
                        p.x * sa + p.y * ca) + 0.5;
    float2 uv3 = float2(p.x * cb - p.y * sb,
                        p.x * sb + p.y * cb) + 0.5;
    float3 result = SampleCanvas(p + 0.5, size);
    result = max(result, SampleCanvas(uv2, size));
    result = max(result, SampleCanvas(uv3, size));
    return float4(saturate(result), 1.0);
}`;

    return {
        name: "0176", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 1857, groups: 1 },
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-list', vertexCount: 3, instanceCount: 84 },
                { vertex: vertex1, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 41 },
                { vertex: vertex2, pixel: pixel2, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1 }
            ],
            directFeedback: true,
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            feedback,
            post
        }
    };
};
