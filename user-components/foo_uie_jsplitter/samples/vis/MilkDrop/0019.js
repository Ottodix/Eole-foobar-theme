// MilkDrop 0019 — Five octaves of wrapping volume noise. Prepare 320 Z-interpolated lattice samples per draw.
// Emit the 63-sided red fan after capturing Blur1. Keep private pixels out of the field.
MilkDropPresets["0019"] = function (TARGET_FPS) {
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
static const float3 STATE_MAGIC = float3(.1725, .5333, .9137);
float3 PackUnit(float value) {
    float3 packed = frac(min(saturate(value), .999999) *
                         float3(1.0, 255.0, 65025.0));
    return packed - packed.yzz *
        float3(1.0 / 255.0, 1.0 / 255.0, 0.0);
}
float UnpackUnit(float3 packed) {
    return dot(packed, float3(1.0, 1.0 / 255.0, 1.0 / 65025.0));
}
float UnpackPositive(float3 packed) {
    float value = min(UnpackUnit(packed), .99999);
    return value / max(1.0 - value, .00001);
}
float4 State(int pixel) {
    return Previous.Load(int3(pixel, 0, 0));
}
float Audio(int band) {
    return UnpackPositive(State(band).rgb);
}
float3 HashVolume(float3 p) {
    p -= floor(p / 8.0) * 8.0;
    float3 random = frac(sin(float3(
        dot(p, float3(127.1, 311.7, 74.7)),
        dot(p, float3(269.5, 183.3, 246.1)),
        dot(p, float3(113.5, 271.9, 124.6)))) * 43758.5453123);
    return fmod(floor(random * 216.0) + 108.0, 256.0) / 255.0;
}
float3 PolarAtVertex(float2 uv, float2 aspect) {
    float2 vertex = float2(2.0 * uv.x - 1.0,
                            1.0 - 2.0 * uv.y) * aspect;
    return float3(uv, length(vertex));
}
float3 WarpVertex(float2 uvOriginal, float2 size, float volume,
                  float step30) {
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float2 vertex = float2(2.0 * uvOriginal.x - 1.0,
                            1.0 - 2.0 * uvOriginal.y);
    float zoom = pow(max(.9998 + .015 * volume, .0001), step30);
    float2 stretch = float2(pow(.9998, step30), 1.0);
    float2 uv = .5 + (uvOriginal - .5) / (zoom * stretch);
    float4 factors = float4(
        11.68 + 4.0 * cos(time * 1.413 + 10.0),
         8.77 + 3.0 * cos(time * 1.113 + 7.0),
        10.54 + 3.0 * cos(time * 1.233 + 3.0),
        11.49 + 4.0 * cos(time * .933 + 5.0));
    const float scaleInverse = 1.0 / 1.331;
    float u = sin(time * .333 + scaleInverse *
                  (vertex.x * factors.x - vertex.y * factors.w));
    u += cos(time * .753 - scaleInverse *
             (vertex.x * factors.y - vertex.y * factors.z));
    float v = cos(time * .375 - scaleInverse *
                  (vertex.x * factors.z + vertex.y * factors.y));
    v += sin(time * .825 + scaleInverse *
             (vertex.x * factors.x + vertex.y * factors.w));
    uv += .01 * .0035 * step30 * float2(u / aspect.x, v / aspect.y);
    uv += .5 * step30 / size;
    return float3(uv, PolarAtVertex(uvOriginal, aspect).z);
}
float3 Slice(uint k,float phase){
    float z=8*frac(phase*float(1u<<(k>>6u)));
    float3 cell=float3(k&7u,(k>>3u)&7u,floor(z));
    float f=frac(z);
    return lerp(HashVolume(cell),HashVolume(cell+float3(0,0,1)),f*f*(3-2*f));
}
float3 PackPositive(float value) {
    value = max(value, 0.0);
    return PackUnit(value / (1.0 + value));
}
[numthreads(512,1,1)]
void main(uint i:SV_GroupIndex){
    uint width,height;
    Previous.GetDimensions(width,height);
    float2 dims=width>0u ? float2(width,height) : viewportSize;
    float fraction=frameStep*.5;
    bool initialized = distance(State(15).rgb, STATE_MAGIC) < .02;
    float bass = initialized ? Audio(0) : 0.0;
    float mid = initialized ? Audio(1) : 0.0;
    float treb = initialized ? Audio(2) : 0.0;
    float volume = (bass + mid + treb) * .25;
    float q1 = initialized ? UnpackUnit(State(6).rgb) : 0.0;
    q1 = frac(q1 + volume * .01 * fraction);
    [loop] for(uint idx=i;idx<1813u;idx+=512u) {
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        Wave[336u+idx]=float4(WarpVertex(coord,dims,volume,fraction),1);
    }
    if(i<320u) Wave[i]=float4(Slice(i,q1),1);
    if(i<6u) Wave[320u+i]=float4(PackPositive(RelativeBands.Load(int3(i,0,0)).r),1);
    if(i==6u) Wave[326]=float4(PackUnit(q1),1);
    if(i==15u) Wave[335]=float4(STATE_MAGIC,1);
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
struct Fan {float4 pos:SV_POSITION;float2 values:TEXCOORD0;};
Fan main(uint id:SV_VertexID,uint k:SV_InstanceID){
    float a=3.40549+.785398163+6.283185307*(k+(id==2u?1u:0u))/63;
    float2 pos=viewportSize*.5;
    if(id!=0u)pos+=float2(cos(a),-sin(a))*(2.66549*.5*min(viewportSize.x,viewportSize.y));
    Fan o;
    o.pos=Clip(pos);
    o.values=id==0u?float2(77,8)/255:float2(128,0)/255;
    return o;
}`;

    const pixel0 = `
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
float4 main(float4 p:SV_POSITION,float2 v:TEXCOORD0):SV_Target {
    if(p.y<1&&p.x<16)discard;
    float alpha=1-pow(1-v.y,saturate(frameStep*.5));
    return float4(v.x*alpha,0,0,alpha);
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
    o.pos=Clip(corner*float2(16,1));
    o.colour=0;
    return o;
}`;

    const pixel1 = `
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
StructuredBuffer<float4> Wave : register(t3);
float4 main(float4 p:SV_POSITION):SV_Target {
    return Wave[320u+(uint)p.x];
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
static const float3 STATE_MAGIC = float3(.1725, .5333, .9137);
float3 PackUnit(float value) {
    float3 packed = frac(min(saturate(value), .999999) *
                         float3(1.0, 255.0, 65025.0));
    return packed - packed.yzz *
        float3(1.0 / 255.0, 1.0 / 255.0, 0.0);
}
float UnpackUnit(float3 packed) {
    return dot(packed, float3(1.0, 1.0 / 255.0, 1.0 / 65025.0));
}
float UnpackPositive(float3 packed) {
    float value = min(UnpackUnit(packed), .99999);
    return value / max(1.0 - value, .00001);
}
float4 State(int pixel) {
    return Previous.Load(int3(pixel, 0, 0));
}
float Audio(int band) {
    return UnpackPositive(State(band).rgb);
}
bool IsControlPixel(int2 pixel) {
    return pixel.y == 0 && pixel.x >= 0 && pixel.x < 16;
}
float3 HistoryTexel(int2 pixel, int2 dimensions) {
    pixel = clamp(pixel, int2(0, 0), dimensions - 1);
    if (IsControlPixel(pixel)) return 0.0;
    return Previous.Load(int3(pixel, 0)).rgb;
}
float3 HistoryClamp(float2 uv, float2 size) {
    int2 dimensions = max(int2(size), int2(1, 1));
    float2 texel = saturate(uv) * size - .5;
    int2 base = int2(floor(texel));
    float2 f = frac(texel);
    float3 top = lerp(HistoryTexel(base, dimensions),
                      HistoryTexel(base + int2(1, 0), dimensions), f.x);
    float3 bottom = lerp(HistoryTexel(base + int2(0, 1), dimensions),
                         HistoryTexel(base + int2(1, 1), dimensions), f.x);
    return lerp(top, bottom, f.y);
}
float3 HashVolume(float3 p) {
    p -= floor(p / 8.0) * 8.0;
    float3 random = frac(sin(float3(
        dot(p, float3(127.1, 311.7, 74.7)),
        dot(p, float3(269.5, 183.3, 246.1)),
        dot(p, float3(113.5, 271.9, 124.6)))) * 43758.5453123);
    return fmod(floor(random * 216.0) + 108.0, 256.0) / 255.0;
}
float3 Slice(uint k,float phase){
    float z=8*frac(phase*float(1u<<(k>>6u)));
    float3 cell=float3(k&7u,(k>>3u)&7u,floor(z));
    float f=frac(z);
    return lerp(HashVolume(cell),HashVolume(cell+float3(0,0,1)),f*f*(3-2*f));
}
float3 HashNoiseTexel(float2 p) {
    p -= floor(p / 256.0) * 256.0;
    float3 random = frac(sin(float3(
        dot(p, float2(127.1, 311.7)),
        dot(p, float2(269.5, 183.3)),
        dot(p, float2(419.2, 371.9)))) * 43758.5453123);
    return floor(random * 256.0) / 255.0;
}
float2 FrameNoiseOffset(float frameIndex) {
    return frac(sin(frameIndex * float2(12.9898, 78.233) +
                    float2(37.719, 11.135)) * 43758.5453123) * 256.0;
}
float3 NoiseTexture(float2 uvOriginal, float2 size, float frameIndex) {
    float2 texel = uvOriginal * size + FrameNoiseOffset(frameIndex) - .5;
    float2 base = floor(texel);
    float2 f = frac(texel);
    float3 n00 = HashNoiseTexel(base);
    float3 n10 = HashNoiseTexel(base + float2(1, 0));
    float3 n01 = HashNoiseTexel(base + float2(0, 1));
    float3 n11 = HashNoiseTexel(base + float2(1, 1));
    return lerp(lerp(n00, n10, f.x), lerp(n01, n11, f.x), f.y);
}
float3 PolarAtVertex(float2 uv, float2 aspect) {
    float2 vertex = float2(2.0 * uv.x - 1.0,
                            1.0 - 2.0 * uv.y) * aspect;
    return float3(uv, length(vertex));
}
float3 WarpVertex(float2 uvOriginal, float2 size, float volume,
                  float step30) {
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float2 vertex = float2(2.0 * uvOriginal.x - 1.0,
                            1.0 - 2.0 * uvOriginal.y);
    float zoom = pow(max(.9998 + .015 * volume, .0001), step30);
    float2 stretch = float2(pow(.9998, step30), 1.0);
    float2 uv = .5 + (uvOriginal - .5) / (zoom * stretch);
    float4 factors = float4(
        11.68 + 4.0 * cos(time * 1.413 + 10.0),
         8.77 + 3.0 * cos(time * 1.113 + 7.0),
        10.54 + 3.0 * cos(time * 1.233 + 3.0),
        11.49 + 4.0 * cos(time * .933 + 5.0));
    const float scaleInverse = 1.0 / 1.331;
    float u = sin(time * .333 + scaleInverse *
                  (vertex.x * factors.x - vertex.y * factors.w));
    u += cos(time * .753 - scaleInverse *
             (vertex.x * factors.y - vertex.y * factors.z));
    float v = cos(time * .375 - scaleInverse *
                  (vertex.x * factors.z + vertex.y * factors.y));
    v += sin(time * .825 + scaleInverse *
             (vertex.x * factors.x + vertex.y * factors.w));
    uv += .01 * .0035 * step30 * float2(u / aspect.x, v / aspect.y);
    uv += .5 * step30 / size;
    return float3(uv, PolarAtVertex(uvOriginal, aspect).z);
}
float Luminance(float3 color) {
    return dot(color, float3(.32, .49, .29));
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
float3 AtVertex(uint idx,float2 dims,float fraction){
    float4 data=MeshData[336u+idx];
    [branch] if(data.w==0){
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        bool initialized = distance(State(15).rgb, STATE_MAGIC) < .02;
    float bass = initialized ? Audio(0) : 0.0;
    float mid = initialized ? Audio(1) : 0.0;
    float treb = initialized ? Audio(2) : 0.0;
    float volume = (bass + mid + treb) * .25;
    float q1 = initialized ? UnpackUnit(State(6).rgb) : 0.0;
    q1 = frac(q1 + volume * .01 * fraction);
        return WarpVertex(coord,dims,volume,fraction);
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
float3 Node(uint2 cell,uint octave,float phase){
    uint k=(octave<<6u)+((cell.y&7u)<<3u)+(cell.x&7u);
    float4 v=MeshData[k];
    [branch] if(v.w==0)return Slice(k,phase);
    return v.rgb;
}
float3 NoiseVolume(float2 uv,uint octave,float phase){
    float2 p=frac(uv)*8;
    uint2 cell=(uint2)p;
    float2 f=frac(p);
    f=f*f*(3-2*f);
    return lerp(lerp(Node(cell,octave,phase),Node(cell+uint2(1,0),octave,phase),f.x),
                lerp(Node(cell+uint2(0,1),octave,phase),Node(cell+1u,octave,phase),f.x),f.y);
}
float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1.0, 1.0));
    float step30 = max(frameStep * .5, .0005);
    bool initialized = distance(State(15).rgb, STATE_MAGIC) < .02;
    float bass = initialized ? Audio(0) : 0.0;
    float mid = initialized ? Audio(1) : 0.0;
    float treb = initialized ? Audio(2) : 0.0;
    float volume = (bass + mid + treb) * .25;
    float q1 = initialized ? UnpackUnit(State(6).rgb) : 0.0;
    q1 = frac(q1 + volume * .01 * step30);
    if(input.sceneSpacePos.y<1 && input.sceneSpacePos.x<16)return float4(0,0,0,1);
    float2 uvOriginal = input.texelSpacePos.xy;
    float3 mesh = Grid(uvOriginal,size,step30);
    float2 uv = mesh.xy;
    float radial = mesh.z;
    float3 randomColor = 0.0;
    float frequency = 1.0;
    float amplitude = 1.0;
    [loop]
    for (int octave = 0; octave < 5; ++octave) {
        randomColor += NoiseVolume(uv * frequency,octave,q1) * amplitude;
        frequency *= 2.0;
        amplitude *= .5;
    }
    randomColor = randomColor * randomColor * randomColor;
    randomColor -= Soft1(uv);
    randomColor *= volume;
    float radialScale = 1.0 - randomColor.x * .05 * step30;
    float2 recursiveUv = .5 + (uv - .5) * radialScale;
    float3 color = HistoryClamp(recursiveUv,size);
    float frameIndex = floor(time*30);
    float3 frameNoise = NoiseTexture(uvOriginal, size, frameIndex);
    float3 noise2 = frameNoise + lerp(randomColor * 2.0, 2.0, radial);
    float injection = .5 * Luminance(cross(1.0 - color, noise2));
    if (step30 < 1.0) {
        float3 meanNoise = .5 + lerp(randomColor * 2.0, 2.0, radial);
        float drift = .5 * Luminance(cross(1.0 - color, meanNoise));
        float fluctuation = .5 * Luminance(cross(1.0 - color,
            frameNoise - .5));
        injection = drift * step30 + fluctuation * sqrt(step30);
    } else {
        injection *= step30;
    }
    color = (color + injection) * pow(.98, step30);
    color=DitherDecay(color,pow(.98,step30),0,.98,0,input.sceneSpacePos.xy);
    return float4(color, 1.0);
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
    float2 size = max(viewportSize, float2(1.0, 1.0));
    float2 uv = input.texelSpacePos.xy;
    int2 pixel = int2(floor(input.sceneSpacePos.xy));
    if (pixel.y == 0 && pixel.x >= 0 && pixel.x < 16)
        uv.y = 1.5 / size.y;
    float3 color = Frame.SampleLevel(Filter, uv, 0.0).rgb;
    color = (1.0 - color) * 1.14;
    color *= color;
    return float4(saturate(color), 1.0);
}`;

    return {
        name: "0019", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 2149, groups: 1 },
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-list', vertexCount: 3, instanceCount: 63 },
                { vertex: vertex1, pixel: pixel1, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1 }
            ],
            passes: [
                { shader: horizontal, input: "warp", scale: 0.5 },
                { shader: vertical(true), input: 0, scale: 0.25 }
            ],
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            feedback: { shader: feedback, inputs: [1] },
            post
        }
    };
};
