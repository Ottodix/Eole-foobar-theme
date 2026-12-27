// MilkDrop 0272 — Two 512-point walks. Each lane owns one forward/backward PCM recurrence.
// Only the 12 state texels survive a step. The post reads green from the pre-wave blur.
MilkDropPresets["0272"] = function (TARGET_FPS) {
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
static const float3 MAGIC=float3(.2078,.6824,.9412);
float4 State(int offset){return Previous.Load(int3(offset,0,0));}
float Band(int i){return max(0,RelativeBands.Load(int3(i,0,0)));}
float2 RawPair(int wave, int sampleIndex) {
    int leftIndex = wave == 0 ? 128 + sampleIndex : 256 + sampleIndex;
    int rightIndex = wave == 0 ? 384 + sampleIndex : 256 + sampleIndex;
    int last = max((int)pointCount - 1, 0);
    return clamp(float2(
        LeftPCM.Load(int3(clamp(leftIndex, 0, last), 0, 0)),
        RightPCM.Load(int3(clamp(rightIndex, 0, last), 0, 0))), -1.0, 1.0);
}
float3 PackUnit(float value) {
    float3 packed = frac(min(saturate(value), .999999) *
                         float3(1.0, 255.0, 65025.0));
    return packed - packed.yzz * float3(1.0 / 255.0, 1.0 / 255.0, 0.0);
}
float UnpackUnit(float3 value) {
    return dot(value, float3(1.0, 1.0 / 255.0, 1.0 / 65025.0));
}
float3 PackPositive(float value) {
    value = max(value, 0.0);
    return PackUnit(value / (1.0 + value));
}
float DecodePositive(float3 value) {
    float unit = min(UnpackUnit(value), .999999);
    return unit / max(1.0 - unit, .000001);
}
float4 PackTwoUnit12(float2 value) {
    float2 integer = floor(saturate(value) * 4095.0 + .5);
    float2 high = floor(integer / 256.0);
    float2 low = integer - high * 256.0;
    float joinedHigh = high.x * 16.0 + high.y;
    return float4(low.x / 255.0, low.y / 255.0,
                  joinedHigh / 255.0, 1.0);
}
float2 DecodeTwoUnit12(float4 packed) {
    float3 bytes = floor(saturate(packed.rgb) * 255.0 + .5);
    float highX = floor(bytes.z / 16.0);
    float highY = bytes.z - highX * 16.0;
    return float2(highX * 256.0 + bytes.x,
                  highY * 256.0 + bytes.y) / 4095.0;
}
bool Initialized() {
    return all(abs(State(0).rgb - MAGIC) < .012);
}
float3 QuantizeColor(float3 value) {
    return floor(saturate(value) * 255.0 + .5) / 255.0;
}
float QuantizeAlpha(float value) {
    return floor(saturate(value) * 255.0 + .5) / 255.0;
}
struct FrameData {
    float3 bands;
    float3 bandsAtt;
    float average;
    float peak;
    float age;
    float index;
    float p1;
    float p2;
    float q1;
    float q2;
    float pt;
    float trebDelta;
    float wave1Phase;
};
FrameData AdvanceFrame(bool initialized, float step30) {
    FrameData data;
    data.bands = float3(Band(0), Band(1), Band(2));
    data.bandsAtt = float3(Band(3), Band(4), Band(5));
    data.average = initialized ? DecodePositive(State(1).rgb) : 0.0;
    data.peak = initialized ? DecodePositive(State(2).rgb) : 0.0;
    data.age = initialized ? DecodePositive(State(3).rgb) : .101;
    data.index = initialized ? floor(State(4).r * 16.0 + .5) : 0.0;
    data.p1 = initialized ? DecodePositive(State(5).rgb) : 0.0;
    data.p2 = initialized ? DecodePositive(State(6).rgb) : 0.0;
    float oldPt = initialized ? DecodePositive(State(7).rgb) : 100.0;
    float oldTreb = initialized ? DecodePositive(State(9).rgb) : 0.0;
    float oldWave1Phase = initialized ? UnpackUnit(State(10).rgb) : 0.0;
    float decayMedium = pow(.69, step30);
    float decaySlow = pow(.9, step30);
    float beat = max(data.bands.x, max(data.bands.y, data.bands.z));
    data.average = data.average * decaySlow + beat * (1.0 - decaySlow);
    bool isBeat = beat > data.average + data.peak && data.age > .1;
    data.age = isBeat ? 0.0 : data.age + step30 / 30.0;
    data.peak = isBeat ? beat : data.peak * decayMedium;
    if (isBeat) data.index = fmod(data.index + 1.0, 16.0);
    bool quarterBeat = isBeat && fmod(data.index, 4.0) < .5;
    if (quarterBeat) data.p1 += 1.0;
    data.p2 = decayMedium * data.p2 + (1.0 - decayMedium) * data.p1;
    float rotation = data.p2 * PI / 4.0;
    data.q1 = cos(rotation);
    data.q2 = sin(rotation);
    data.pt = oldPt + data.q1 * .001 * step30;
    data.trebDelta = data.bands.z - oldTreb;
    data.wave1Phase = frac(oldWave1Phase + data.q1 * step30 * .25);
    return data;
}
float2 OldWalkPosition(int wave, bool initialized) {
    if (!initialized) return 0.0;
    return DecodeTwoUnit12(State(wave == 0 ? 8 : 11));
}
groupshared float2 pcm[1024];
float2 WarpVertex(float2 original, float2 size, float step30) {
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float2 vertex = float2(original.x * 2.0 - 1.0,
                           1.0 - original.y * 2.0);
    float radius = length(vertex * aspect);
    float zoom = pow(1.00496, step30);
    float2 uv = .5 + float2(vertex.x, -vertex.y) * aspect * .5 / zoom;
    uv = (uv - .5) / pow(float2(.99967, .99990), step30) + .5;
    float4 factors = float4(11.68, 8.77, 10.54, 11.49) +
        float4(4, 3, 3, 4) * cos(time * float4(1.413, 1.113, 1.233, .933) +
                                float4(10, 7, 3, 5));
    float2 scaled = vertex / 1.331;
    uv += .00016 * .0035 * step30 * float2(
        sin(time * .333 + scaled.x * factors.x - scaled.y * factors.w) +
        cos(time * .753 - scaled.x * factors.y + scaled.y * factors.z),
        cos(time * .375 - scaled.x * factors.z - scaled.y * factors.y) +
        sin(time * .825 + scaled.x * factors.x + scaled.y * factors.w));
    return .5 + (uv - .5) / aspect + .5 / size;
}

[numthreads(256,1,1)]
void main(uint i:SV_GroupIndex){
    uint width,height;
    Previous.GetDimensions(width,height);
    float2 dims=width>0u ? float2(width,height) : viewportSize;
    float fraction=frameStep*.5;

    [loop] for(uint idx=i;idx<1813u;idx+=256u) {
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        Wave[2060u+idx]=float4(WarpVertex(coord,dims,fraction),0,1);
    }

    if(i>=2u)return;
    uint wave=i;
    bool initialized=Initialized() && viewportSize.x>=12;
    float step30=min(frameStep*.5,1);
    FrameData data=AdvanceFrame(initialized,step30);
    uint start=wave*512u;
    float2 sm=RawPair(wave,0);
    pcm[start]=sm;
    [loop] for(int j=1;j<512;j++){
        sm=.7*sm+.3*RawPair(wave,j);
        pcm[start+j]=sm;
    }
    [loop] for(int j=510;j>=0;j--){
        sm=.7*sm+.3*pcm[start+j];
        pcm[start+j]=sm;
    }
    float2 walk=OldWalkPosition(wave,initialized);
    [loop] for(int sampleIndex=0;sampleIndex<512;sampleIndex++){
        float2 value=pcm[start+sampleIndex]*(.004*1.286*128.0);
        float2 pointPosition;
        float3 pointColor;
        float pointAlpha;
        if (wave == 0) {
            walk += float2(value.x * data.q2 * data.bands.z,
                           value.y * data.q2 * data.bands.x) * (.01 * step30);
        } else {
            walk += float2(value.x * data.trebDelta * data.bands.y,
                           value.y * data.trebDelta * data.bandsAtt.x) * (.01 * step30);
        }
        walk.x = walk.x > 1.0 ? 0.0 : (walk.x < 0.0 ? 1.0 : walk.x);
        walk.y = walk.y > 1.0 ? 0.0 : (walk.y < 0.0 ? 1.0 : walk.y);
         {
            pointPosition = float2(walk.x, walk.y + value.x * .01);
            if (wave == 0) {
                bool alternate = (sampleIndex & 1) != 0;
                float3 evenColor = float3(
                    sin(data.pt * data.bands.y) * .5 + .5,
                    tan(data.pt * data.bands.z) * .5 + .5,
                    cos(data.pt * data.bands.x) * .5 + .5);
                float3 oddColor = float3(data.bandsAtt.x * .45,
                                         data.bandsAtt.z * .4,
                                         data.bandsAtt.y * .5);
                pointColor = QuantizeColor(alternate ? evenColor : oddColor);
                pointAlpha = QuantizeAlpha(value.x * data.bands.x);
            } else {
                float gate = data.wave1Phase < .00001 ? 1.0 : 0.0;
                pointColor = QuantizeColor(float3(data.q1, gate * data.q1, data.q1));
                pointAlpha = QuantizeAlpha(.5);
            }
        }
        uint dest=12+2*(start+sampleIndex);
        Wave[dest]=float4(.5*viewportSize+float2(pointPosition.x-.5,.5-pointPosition.y)*max(viewportSize.x,viewportSize.y),0,1);
        Wave[dest+1]=float4(pointColor*pointAlpha,pointAlpha);
    }
    Wave[wave==0u?8u:11u]=PackTwoUnit12(walk);
    if(wave==0u){
        Wave[0]=float4(MAGIC, 1.0);
        Wave[1]=float4(PackPositive(data.average), 1.0);
        Wave[2]=float4(PackPositive(data.peak), 1.0);
        Wave[3]=float4(PackPositive(data.age), 1.0);
        Wave[4]=float4(data.index / 16.0, 0, 0, 1);
        Wave[5]=float4(PackPositive(data.p1), 1.0);
        Wave[6]=float4(PackPositive(data.p2), 1.0);
        Wave[7]=float4(PackPositive(data.pt), 1.0);
        Wave[9]=float4(PackPositive(data.bands.z), 1.0);
        Wave[10]=float4(PackUnit(data.wave1Phase), 1.0);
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
struct Sprite { float4 pos:SV_POSITION; float4 colour:COLOR0; };
Sprite main(uint id:SV_VertexID,uint k:SV_InstanceID) {
    float2 corner=float2(id&1u,id>>1u);
    Sprite o;
    float2 p=Wave[12u+2u*k].xy;
    o.pos=Clip(p+(corner-.5)*(viewportSize.x>=1024?3:2));
    o.colour=Wave[13u+2u*k];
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
    o.pos=Clip(corner*float2(12,1));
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
    return Wave[0u+(uint)p.x];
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
    if(uv.y*h<1.5 && uv.x*w<12.5)return 0;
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
    const vertical = darken => filter(false) + `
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
bool IsControl(int2 p){return p.y==0 && p.x<12;}
float3 HistoryTexel(int2 pixel, int2 dimensions) {
    pixel = clamp(pixel, int2(0, 0), dimensions - 1);
    return IsControl(pixel) ? 0.0 : Previous.Load(int3(pixel, 0)).rgb;
}
float3 History(float2 uv, float2 size) {
    int2 dimensions = max(int2(size), int2(1, 1));
    float2 texel = saturate(uv) * size - .5;
    int2 base = int2(floor(texel));
    float2 fraction = frac(texel);
    float3 top = lerp(HistoryTexel(base, dimensions),
        HistoryTexel(base + int2(1, 0), dimensions), fraction.x);
    float3 bottom = lerp(HistoryTexel(base + int2(0, 1), dimensions),
        HistoryTexel(base + int2(1, 1), dimensions), fraction.x);
    return lerp(top, bottom, fraction.y);
}
float Luminance(float3 color) {
    return dot(color, float3(.299, .587, .114));
}
float4 GrowLuminance(float2 uv, float2 probe, float2 size) {
    float2 sampleUV[4] = {
        uv + float2(probe.x, 0), uv - float2(probe.x, 0),
        uv + float2(0, probe.y), uv - float2(0, probe.y)
    };
    float3 samples[4];
    [fastopt]
    for (int index = 0; index < 4; ++index)
        samples[index] = History(sampleUV[index], size);
    return float4(Luminance(samples[0]), Luminance(samples[1]),
                  Luminance(samples[2]), Luminance(samples[3]));
}
float2 WarpVertex(float2 original, float2 size, float step30) {
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float2 vertex = float2(original.x * 2.0 - 1.0,
                           1.0 - original.y * 2.0);
    float radius = length(vertex * aspect);
    float zoom = pow(1.00496, step30);
    float2 uv = .5 + float2(vertex.x, -vertex.y) * aspect * .5 / zoom;
    uv = (uv - .5) / pow(float2(.99967, .99990), step30) + .5;
    float4 factors = float4(11.68, 8.77, 10.54, 11.49) +
        float4(4, 3, 3, 4) * cos(time * float4(1.413, 1.113, 1.233, .933) +
                                float4(10, 7, 3, 5));
    float2 scaled = vertex / 1.331;
    uv += .00016 * .0035 * step30 * float2(
        sin(time * .333 + scaled.x * factors.x - scaled.y * factors.w) +
        cos(time * .753 - scaled.x * factors.y + scaled.y * factors.z),
        cos(time * .375 - scaled.x * factors.z - scaled.y * factors.y) +
        sin(time * .825 + scaled.x * factors.x + scaled.y * factors.w));
    return .5 + (uv - .5) / aspect + .5 / size;
}
StructuredBuffer<float4> MeshData : register(t3);
float2 AtVertex(uint idx,float2 dims,float fraction){
    float4 data=MeshData[2060u+idx];
    [branch] if(data.w==0){
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);

        return WarpVertex(coord,dims,fraction);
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
    float2 size=viewportSize,pixel=input.sceneSpacePos.xy;
    if(IsControl(int2(pixel)))return Previous.Load(int3(int2(pixel),0));
    float step30=frameStep*.5;
    float2 original = pixel / size;
    float2 uv = MeshUV(original, size, step30);
    float2 probe = 3.0 / (size * size);
    float4 luminance = GrowLuminance(uv, probe, size);
    float2 gradient = float2(luminance.x - luminance.y,
                             luminance.z - luminance.w) * (2.3 * 1000.0 / 3.0);
    gradient = (saturate(gradient * .5 + .5) * 2.0 - 1.0) * 1.4;
    float decay = pow(.95, step30);
    float3 result = History(uv + gradient / size * step30, size) * decay;
    float decayLoss = 1.0 - decay;
    if (decayLoss < 1.0 / 32.0) {
        float stallLevel = decay * .5 / (255.0 * max(decayLoss, 1e-6));
        float nativeStallLevel = .95 * .5 / (255.0 * (1.0 - .95));
        float tick = floor(time * (60.0 / max(frameStep, .001)));
        float3 random = frac(sin(float3(
            dot(pixel, float2(12.9898, 78.233)) + tick * 19.193,
            dot(pixel, float2(39.346, 11.135)) + tick * 47.853,
            dot(pixel, float2(73.156, 52.235)) + tick * 83.155)) *
            43758.5453);
        float3 nativeTail = smoothstep(
            nativeStallLevel * .75, nativeStallLevel * 1.25, result);
        float3 vulnerable = nativeTail * (1.0 - smoothstep(
            stallLevel, stallLevel * 1.5, result));
        result += (random - .5) * vulnerable / 255.0;
        result = saturate(result);
    }
    return float4(saturate(result),1);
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
bool IsControl(float2 uv,float2 size){return uv.x*size.x<12.5 && uv.y*size.y<1.5;}
void Fields(float2 uv,float2 size,float2 origin,float2 scale,out float3 sharp,out float blur){
    sharp=IsControl(saturate(uv),size)?0:Frame.SampleLevel(BlurSampler,saturate(uv),0).rgb;
    blur=Soft1(uv).g;
}
float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1.0, 1.0));
    float2 uv = input.sceneSpacePos.xy / size;
    if (IsControl(uv, size)) return float4(0, 0, 0, 1);
    float2 scale = float2(ddx(input.texelSpacePos.x) * size.x,
                          ddy(input.texelSpacePos.y) * size.y);
    float2 origin = input.texelSpacePos.xy - uv * scale;
    float2 uv3 = float2(uv.x, 1.0 - uv.y);
    float2 d = 4.0 / size;
    float2 positions[10] = {
        uv, uv3,
        uv + float2(d.x, 0), uv - float2(d.x, 0),
        uv + float2(0, d.y), uv - float2(0, d.y),
        uv3 + float2(d.x, 0), uv3 - float2(d.x, 0),
        uv3 + float2(2.0 * d.x, d.y), uv3 - float2(0, d.y)
    };
    float3 sharpSamples[10];
    float blurSamples[10];
    [fastopt]
    for (int index = 0; index < 10; ++index)
        Fields(positions[index], size, origin, scale,
               sharpSamples[index], blurSamples[index]);
    float dx = blurSamples[2] - blurSamples[3];
    float dy = blurSamples[4] - blurSamples[5];
    float2 uvY = uv - float2(dx, dy) * .4;
    float dx3 = blurSamples[6] - blurSamples[7];
    float dy3 = blurSamples[8] - blurSamples[9];
    float2 uv3Y = uv3 - float2(dx3, dy3) * 1.36;
    float3 displacedSharp[2];
    float unusedBlur[2];
    Fields(uvY, size, origin, scale,
           displacedSharp[0], unusedBlur[0]);
    Fields(uv3Y, size, origin, scale,
           displacedSharp[1], unusedBlur[1]);
    float3 result = lerp(
        float3(2.0, 1.1, 1.8) * displacedSharp[0].x,
        lerp(float3(1.8, .4, 2.5), float3(2.8, 2.4, 0.0),
             sharpSamples[0].z),
        blurSamples[0] * .5);
    result = lerp(result, float3(1.4, 1.0, 2.3),
                  displacedSharp[0].z);
    float3 result3 = lerp(
        float3(2.9, .9, .5) * displacedSharp[1].x,
        lerp(float3(2.1, .9, 2.5), float3(1.9, .5, 1.9),
             sharpSamples[1].z),
        blurSamples[1] * 1.54);
    result3 = lerp(result3, float3(1.7, .5, 1.6),
                   displacedSharp[1].z);
    result += result - result3;
    return float4(saturate(result), 1.0);
}`;

    return {
        name: "0272", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 3873, groups: 1 },
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1024 },
                { vertex: vertex1, pixel: pixel1, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1 }
            ],
            passes: [
                { shader: horizontal(true), input: "warp", scale: 0.5 },
                { shader: vertical(true), input: 0, scale: 0.25 }
            ],
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            feedback,
            post: { shader: post, inputs: [1] }
        }
    };
};
