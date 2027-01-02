// MilkDrop 0310 — Two textured discs, two point clouds and two 512-point PCM rings.
// Seven history texels hold the beat detector, phase and star advance.
MilkDropPresets["0310"] = function (TARGET_FPS) {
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
static const float PI = 3.14159265359;
static const float TWO_PI = 6.28318530718;
float3 PackUnitFloat(float value) {
    value = frac(max(value, 0.0));
    float3 encoded = frac(value * float3(1.0, 255.0, 65025.0));
    encoded -= encoded.yzz * float3(1.0 / 255.0, 1.0 / 255.0, 0.0);
    return encoded;
}
float UnpackUnitFloat(float3 encoded) {
    return dot(encoded, float3(1.0, 1.0 / 255.0, 1.0 / 65025.0));
}
float3 PackPositive(float value) {
    value = max(value, 0.0);
    float unit = value / (1.0 + value);
    float3 encoded = frac(unit * float3(1.0, 255.0, 65025.0));
    encoded -= encoded.yzz * float3(1.0 / 255.0, 1.0 / 255.0, 0.0);
    return encoded;
}
float DecodePositive(float3 encoded) {
    float unit = min(UnpackUnitFloat(encoded), 0.99999);
    return unit / max(1.0 - unit, 0.00001);
}
float2 WaveToPixels(float2 position, float2 size) {
    float square = max(size.x, size.y);
    return float2((position.x - 0.5) * square + size.x * 0.5,
                  (0.5 - position.y) * square + size.y * 0.5);
}
float2 ReadWaveform(int j){
    int count=max((int)pointCount,1);
    int start=max(0,count-576)+max(0,(min(576,count)-512)/2);
    int k=min(count-1,start+j);
    return clamp(float2(LeftPCM.Load(int3(k,0,0)),RightPCM.Load(int3(k,0,0))),-1,1);
}
void RingPoint(float samplePosition, bool secondPlane, float q1,
               float2 size, out float2 position, out float alpha) {
    int originalIndex = (int)round(samplePosition * 511.0);
    float2 waveform = ReadWaveform(originalIndex) * 0.513024;
    float gate = sin(20.0 * 6.2831 * samplePosition + time * 16.0) > 0.0 ? 1.0 : 0.0;
    float ax = (1.58 + 1.5 * gate * abs(waveform.x)) *
               cos(6.2831 * samplePosition);
    float ay = secondPlane ? 0.0 :
        1.3 * (1.58 + 1.5 * gate * abs(waveform.y)) *
        sin(6.2831 * samplePosition);
    float az = secondPlane ?
        1.2 * (1.58 + 1.5 * gate * abs(waveform.y)) *
        sin(6.2831 * samplePosition) : 0.0;
    float sineQ;
    float cosineQ;
    sincos(q1, sineQ, cosineQ);
    float vy = ay * cosineQ - az * sineQ;
    float vz = ay * sineQ + az * cosineQ;
    float denominator = max(abs(vz - 10.0), 0.0001);
    position = WaveToPixels(float2(ax, vy) / denominator + 0.5, size);
    float facing = secondPlane ?
        cos(-1.57) * ax + sin(-1.57) * sineQ * vy :
        cos( 1.57) * ax + sin( 1.57) * sineQ * vy;
    alpha = gate * (facing > 0.0 ? 1.0 : 0.07);
}
float2 SmoothPoint(float2 previous, float2 current,
                   float2 next, float2 afterNext) {
    return (-0.15 * previous + 1.15 * current +
             1.15 * next - 0.15 * afterNext) * 0.5;
}
groupshared float2 pos[1024];
float2 WarpVertexUV(float2 uvOriginal, float2 size, float bass,
                    float bassAtt, float step30) {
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
    float audioGate = saturate((bass / max(bassAtt, 0.00001) - 0.9) * 13.0);
    return lerp(uvOriginal, uv, audioGate * 0.5);
}

[numthreads(512,1,1)]
void main(uint i:SV_GroupIndex){
    uint width,height;
    Previous.GetDimensions(width,height);
    float2 dims=width>0u ? float2(width,height) : viewportSize;
    float fraction=frameStep*.5;
    float2 audio=float2(RelativeBands.Load(int3(0,0,0)), RelativeBands.Load(int3(3,0,0)));
    [loop] for(uint idx=i;idx<1813u;idx+=512u) {
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        Wave[3080u+idx]=float4(WarpVertexUV(coord,dims,audio.x,audio.y,fraction),0,1);
    }

    float2 size=viewportSize;
    float step30=frameStep*.5;
    float dt=step30/30;
    float bass = max(RelativeBands.Load(int3(0,0,0)),0);
    float mid = max(RelativeBands.Load(int3(1,0,0)),0);
    float treb = max(RelativeBands.Load(int3(2,0,0)),0);
    float bassAtt = max(RelativeBands.Load(int3(3,0,0)),0);
    float midAtt = max(RelativeBands.Load(int3(4,0,0)),0);
    float trebAtt = max(RelativeBands.Load(int3(5,0,0)),0);
    float phase = UnpackUnitFloat(Previous.Load(int3(0, 0, 0)).rgb);
    float meanBassAtt = DecodePositive(Previous.Load(int3(1, 0, 0)).rgb);
    float peakBassAtt = DecodePositive(Previous.Load(int3(2, 0, 0)).rgb);
    float beatRate = DecodePositive(Previous.Load(int3(3, 0, 0)).rgb);
    float beatAge = DecodePositive(Previous.Load(int3(4, 0, 0)).rgb);
    float3 flags = Previous.Load(int3(5, 0, 0)).rgb;
    bool initialized = abs(flags.r-.76)<.005 && viewportSize.x>=7;
    bool previousBeat = flags.g > 0.5;
    int stateCode = (int)round(saturate(flags.b) * 3.0);
    int mode = stateCode % 2;
    int parity = stateCode / 2;
    float advance = UnpackUnitFloat(
        Previous.Load(int3(6, 0, 0)).rgb) * 2.0;
    if (!initialized) {
        phase = 0.0;
        meanBassAtt = 0.0;
        peakBassAtt = 0.0;
        beatRate = 0.0;
        beatAge = 0.0;
        previousBeat = false;
        mode = 0;
        parity = 0;
        advance = 0.0;
    }
    float volume = 0.3 * (bass + mid);
    if (beatRate == 0.0 || volume < 0.01) beatRate = 1.0;
    float ageBeforeReset = initialized ? beatAge + dt : 0.0;
    float meanRetention = pow(0.9, step30);
    meanBassAtt = meanBassAtt * meanRetention +
                  bassAtt * (1.0 - meanRetention);
    peakBassAtt = max(bassAtt, peakBassAtt);
    if (previousBeat && ageBeforeReset < 2.0 * beatRate) {
        float beatRetention = pow(0.9, step30);
        beatRate = beatRate * beatRetention +
                   ageBeforeReset * (1.0 - beatRetention);
    }
    beatRate = max(beatRate, 0.1);
    peakBassAtt = previousBeat ? bassAtt : peakBassAtt *
        pow(ageBeforeReset > 2.0 * beatRate ? 0.95 : 0.995, step30);
    beatAge = previousBeat ? 0.0 : ageBeforeReset;
    peakBassAtt = max(peakBassAtt, 1.1 * meanBassAtt);
    bool beat = volume > 0.8 &&
        peakBassAtt - bassAtt < 0.05 * peakBassAtt &&
        beatAge > 0.1 + 0.5 * (beatRate - 0.1);
    if (beat) {
        parity = 1 - parity;
        if (parity == 0) mode = 1 - mode;
    }
    float flip = mode != 0 ? 1.0 : -1.0;
    float audioMotion = (bassAtt + midAtt + trebAtt) * 0.25;
    audioMotion *= audioMotion;
    phase = frac(phase + audioMotion * 0.04 * flip * step30 / TWO_PI + 1.0);
    float q1 = phase * TWO_PI;
    advance += 0.005 * step30;
    if (advance > 2.0) advance = 0.0;
    if(i==0u){
        Wave[3072]=float4(bass,bassAtt,0,1);
        Wave[3073]=float4(PackUnitFloat(phase),1);
        Wave[3074]=float4(PackPositive(meanBassAtt),1);
        Wave[3075]=float4(PackPositive(peakBassAtt),1);
        Wave[3076]=float4(PackPositive(beatRate),1);
        Wave[3077]=float4(PackPositive(beatAge),1);
        Wave[3078]=float4(.76,beat?1:0,(mode+2*parity)/3.0,1);
        Wave[3079]=float4(PackUnitFloat(advance*.5),1);
    }
    {
        float samplePosition = i / 511.0;
        float s = samplePosition * 6.28;
        float xp = 0.20 * (sin(s) + sin(s * 0.34) +
                           sin(s * 24.3) + sin(s * 13.8));
        float yp = 0.20 * (cos(s) + sin(s * 0.24) +
                           cos(s * 17.4) + sin(s * 37.7));
        float zp = 0.25 * (cos(s) + cos(s * 5.24) +
                           cos(s * 47.4) + cos(s * 27.7));
        zp += 1.0 - advance;
        if (zp < 0.0) zp += 2.0;
        float alpha = saturate(1.0 - zp * 0.5);
        zp *= 0.7;
        float safeZ = abs(zp) < 0.0001 ? (zp < 0.0 ? -0.0001 : 0.0001) : zp;
        float2 center = WaveToPixels(float2(xp / safeZ + 0.5,
                                            yp / safeZ + 0.5), size);
        Wave[2048+i]=float4(center,alpha,size.x>=1024?2:1);
    }
    {
        float sineQ=sin(q1),cosineQ=cos(q1);
        float samplePosition = i / 511.0;
        float ax = 5.0 * (sin(100.0 * samplePosition + 1.865) + 1.0) *
            sin(300.0 * 6.2831 * samplePosition + 3.14 * samplePosition);
        float ay = 5.0 * (sin(100.0 * samplePosition + 5.23) + 1.0) *
            cos(200.0 * 6.2831 * samplePosition + 3.14 * samplePosition + 0.1454);
        float az = 5.0 * (sin(100.0 * samplePosition + 0.234) + 1.0) *
            sin(400.0 * 6.2831 * samplePosition + 3.14 * samplePosition + 1.84);
        float vy = ay * cosineQ - az * sineQ;
        float vz = ay * sineQ + az * cosineQ;
        float denominator = max(abs(vz - 10.0), 0.0001);
        float2 center = WaveToPixels(float2(ax, vy) / denominator + 0.5, size);
        float alpha = vz > 0.0 ? saturate(0.05 * (5.0 - abs(vz))) : 0.0;
        Wave[2560+i]=float4(center,alpha,size.x>=1024?3:2);
    }
    [unroll] for(uint plane=0;plane<2;plane++){
        float2 pointPos;
        float light;
        RingPoint(float(i)/511,plane!=0u,q1,size,pointPos,light);
        uint k=i+plane*512;
        pos[k]=pointPos;
        Wave[1024+k]=float4(float3(1,.5,.1)*light*step30,0);
    }
    GroupMemoryBarrierWithGroupSync();
    [unroll] for(uint arm=0u;arm<2u;arm++){
        uint base=arm*512u;
        uint j=i+base;
        float2 m=SmoothPoint(pos[i==0u?j:j-1u],pos[j],
                    pos[base+min(i+1u,511u)],pos[base+min(i+2u,511u)]);
        Wave[j]=float4(pos[j],m);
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
    float4 dotData=Wave[k+2048u];
    o.pos=Clip(dotData.xy+dotData.w*(corner-.5));
    o.colour=float4((dotData.z*frameStep*.5).xxx,0);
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
struct Strip {
    float4 pos:SV_POSITION;
    nointerpolation float4 ca:COLOR0;
    nointerpolation float4 cb:COLOR1;
    float2 uv:TEXCOORD0;
    nointerpolation float span:TEXCOORD1;
};
Strip main(uint id:SV_VertexID,uint k:SV_InstanceID) {
    uint arm=k/4088u;
    uint offset=arm*512u;
    k=k%4088u;
    uint layer=k/1022u;
    uint j=k%1022u;
    uint v=offset+(j>>1u);
    float4 pair=Wave[v];
    float2 a=(j&1u)?pair.zw:pair.xy;
    float2 b=(j&1u)?Wave[v+1u].xy:pair.zw;
    float2 shift=float2(layer==1u||layer==2u?1:0,layer>1u?1:0);
    a+=shift; b+=shift;
    float4 ca=Wave[1024u+v];
    float4 cb=Wave[1024u+v+(j&1u)];
    float span=length(b-a);
    float2 t=span>1e-6?(b-a)/span:float2(1,0);
    float2 q=float2((id&1u)?span+1.2:-1.2,(id&2u)?1.2:-1.2);
    Strip o;
    o.pos=Clip(a+t*q.x+float2(-t.y,t.x)*q.y);
    o.ca=ca; o.cb=cb;
    o.span=span; o.uv=q;
    return o;
}`;

    const pixel1 = `
float4 main(float4 pos:SV_POSITION,nointerpolation float4 ca:COLOR0,
            nointerpolation float4 cb:COLOR1,float2 uv:TEXCOORD0,
            nointerpolation float span:TEXCOORD1):SV_Target {
    float4 c=lerp(ca,cb,saturate(uv.x/max(span,1e-6)));
    float d=length(float2(uv.x-clamp(uv.x,0.0,span),uv.y));
    return c*(1.0-smoothstep(.35,1.15,d));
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
    o.pos=Clip(corner*float2(7,1));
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
    return Wave[3073u+(uint)p.x];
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
    if(uv.y*h<1.5 && uv.x*w<7.5)return 0;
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
static const float PI = 3.14159265359;
static const float TWO_PI = 6.28318530718;
static const int CONTROL_WIDTH = 7;
static const int CONTROL_HEIGHT = 1;
bool IsControlPixel(int2 pixel) {
    return pixel.x >= 0 && pixel.x < CONTROL_WIDTH &&
           pixel.y >= 0 && pixel.y < CONTROL_HEIGHT;
}
SamplerState ClampFilter : register(s0);
float3 HistoryClamp(float2 uv,float2 size){
    float2 pixel=uv*size;
    if(pixel.x<7.5 && pixel.y<1.5)return 0;
    return Previous.SampleLevel(ClampFilter,uv,0).rgb;
}
float2 WarpVertexUV(float2 uvOriginal, float2 size, float bass,
                    float bassAtt, float step30) {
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
    float audioGate = saturate((bass / max(bassAtt, 0.00001) - 0.9) * 13.0);
    return lerp(uvOriginal, uv, audioGate * 0.5);
}
StructuredBuffer<float4> MeshData : register(t3);
float2 AtVertex(uint idx,float2 dims,float fraction){
    float4 data=MeshData[3080u+idx];
    [branch] if(data.w==0){
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        float2 audio=0;
        return WarpVertexUV(coord,dims,audio.x,audio.y,fraction);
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

float2 PolarAtMeshVertex(float2 uv, float2 aspect) {
    float2 vertex = float2(2.0 * uv.x - 1.0, 1.0 - 2.0 * uv.y);
    float2 corrected = vertex * aspect;
    return float2(length(corrected), atan2(corrected.y, corrected.x));
}
float UnwrapAngle(float angle, float reference) {
    float delta = angle - reference;
    if (delta > PI) angle -= TWO_PI;
    if (delta < -PI) angle += TWO_PI;
    return angle;
}
float2 MeshPolar(float2 uvOriginal, float2 size) {
    const float2 grid = float2(48.0, 36.0);
    float2 scaled = saturate(uvOriginal) * grid;
    float2 cell = min(floor(scaled), grid - 1.0);
    float2 f = scaled - cell;
    float2 corner00 = cell / grid;
    float2 corner10 = (cell + float2(1.0, 0.0)) / grid;
    float2 corner01 = (cell + float2(0.0, 1.0)) / grid;
    float2 corner11 = (cell + 1.0) / grid;
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float2 a;
    float2 b;
    float2 c;
    float3 weights;
    if (f.x + f.y <= 1.0) {
        a = PolarAtMeshVertex(corner00, aspect);
        b = PolarAtMeshVertex(corner10, aspect);
        c = PolarAtMeshVertex(corner01, aspect);
        weights = float3(1.0 - f.x - f.y, f.x, f.y);
    } else {
        a = PolarAtMeshVertex(corner10, aspect);
        b = PolarAtMeshVertex(corner01, aspect);
        c = PolarAtMeshVertex(corner11, aspect);
        weights = float3(1.0 - f.y, 1.0 - f.x,
                         f.x + f.y - 1.0);
    }
    b.y = UnwrapAngle(b.y, a.y);
    c.y = UnwrapAngle(c.y, a.y);
    return a * weights.x + b * weights.y + c * weights.z;
}
float Cross2(float2 a, float2 b) {
    return a.x * b.y - a.y * b.x;
}
float3 TexturedShape(float2 p, float2 size, float radius,
                     float geometryAngle, float textureAngle,
                     float textureZoom, float3 innerColor,
                     float3 outerColor, float innerAlpha,
                     float outerAlpha) {
    float aspectY = size.x > size.y ? size.y / size.x : 1.0;
    float2 local = float2(
        (p.x - size.x * 0.5) / max(size.x * 0.5 * radius * aspectY, 0.00001),
        (p.y - size.y * 0.5) / max(size.y * 0.5 * radius, 0.00001));
    float theta = atan2(local.y, local.x);
    float sectorFloat = frac((theta - geometryAngle) / TWO_PI) * 60.0;
    int side = min((int)floor(sectorFloat), 59);
    float a0 = geometryAngle + TWO_PI * side / 60.0;
    float a1 = geometryAngle + TWO_PI * (side + 1) / 60.0;
    float2 v0 = float2(cos(a0), sin(a0));
    float2 v1 = float2(cos(a1), sin(a1));
    float denominator = Cross2(v0, v1);
    float w0 = Cross2(local, v1) / denominator;
    float w1 = Cross2(v0, local) / denominator;
    float wc = 1.0 - w0 - w1;
    if (w0 < 0.0 || w1 < 0.0 || wc < 0.0) return 0.0;
    float t0 = TWO_PI * side / 60.0 + textureAngle;
    float t1 = TWO_PI * (side + 1) / 60.0 + textureAngle;
    float2 tex0 = 0.5 + 0.5 * float2(
        aspectY * cos(t0) / textureZoom, sin(t0) / textureZoom);
    float2 tex1 = 0.5 + 0.5 * float2(
        aspectY * cos(t1) / textureZoom, sin(t1) / textureZoom);
    float2 textureUv = wc * 0.5 + w0 * tex0 + w1 * tex1;
    float edgeWeight = w0 + w1;
    float3 diffuse = lerp(innerColor, outerColor, edgeWeight);
    float alpha = lerp(innerAlpha, outerAlpha, edgeWeight);
    return HistoryClamp(textureUv, size) * diffuse * saturate(alpha);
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
    float2 p = input.sceneSpacePos.xy;
    int2 pixel = int2(floor(p));
    float step30 = max(frameStep * 0.5, 0.0001);
    if(IsControlPixel(pixel))return Previous.Load(int3(pixel,0));

    float bass=MeshData[3072].x;
    float2 uvOriginal = input.texelSpacePos.xy;
    float2 uv = MeshUV(uvOriginal,size,step30);
    float2 screenDelta = uvOriginal - 0.5;
    float2 uvDirection = normalize(screenDelta +
        float2(0.000001, 0.0));
    float2 tangent = uvDirection.yx * float2(1.0, -1.0);
    float2 meshPolar = MeshPolar(uvOriginal, size);
    float radius = meshPolar.x;
    float angle = meshPolar.y;
    uv += uvDirection * cos(radius * 50.0 - time * 8.0) *
          5.0 * step30 / size;
    uv += tangent * cos(angle * 50.0 - time * 8.0) *
          5.0 * step30 / size;
    float decay = pow(0.8, step30);
    float3 result = HistoryClamp(uv, size) * decay - 0.04 * (1.0 - decay);
    result=DitherDecay(result,decay,.04*(1-decay),.8,.008,input.sceneSpacePos.xy);
    result = saturate(result);
    result += TexturedShape(p, size, 0.55924,
        1.88496 + PI * 0.25, 0.69115 + PI * 0.25, 2.34866,
        float3(1.0, 0.1, 1.0), float3(1.0, 0.05, 0.4), 0.2, 0.0) *
        step30;
    result = saturate(result);
    result += TexturedShape(p, size, 1.54304,
        6.28319 + PI * 0.25, bass + PI * 0.25, 0.30546,
        float3(0.0, 0.5, 0.6), 0.0, 0.4, 0.8) * step30;
    result = saturate(result);
    return float4(saturate(result),1);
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
bool IsControlPixel(float2 uv, float2 size) {
    float2 pixel = uv * size;
    return pixel.x < 7.5 && pixel.y < 1.5;
}
float3 FrameClamp(float2 uv, float2 size) {
    uv = saturate(uv);
    if (IsControlPixel(uv, size)) return 0.0;
    return Frame.SampleLevel(BlurSampler, uv, 0.0).rgb;
}
float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1.0, 1.0));
    if (input.sceneSpacePos.x < 7.5 && input.sceneSpacePos.y < 1.5)
        return float4(0.0, 0.0, 0.0, 1.0);
    float2 uv = input.texelSpacePos.xy;
    float2 mirrorUv = float2(1.0 - uv.x, uv.y);
    float3 mainSample = FrameClamp(uv, size);
    float3 mirrorSample = FrameClamp(mirrorUv, size);
    float3 blur1 = Soft1(uv);
    float3 blur1Mirror = Soft1(mirrorUv);
    float3 blur3 = Soft3(uv);
    float3 blur3Mirror = Soft3(mirrorUv);
    float3 result = mainSample.xxx + mirrorSample.xxx;
    float3 blurs = blur1.xxx + blur3.xxx +
                   blur1Mirror.xxx + blur3Mirror.xxx;
    float2 uv3 = (uv - 0.5) * (1.0 - blur1.zz) + 0.5;
    result += saturate(sqrt(max(FrameClamp(uv3, size).zzz, 0.0)) *
                       (1.0 - result.x * 2.0));
    result += saturate(sqrt(max(Soft1(uv3).zzz, 0.0)) *
                       (1.0 - result.x * 2.0));
    result = lerp(blurs, result, result);
    float3 roamCos = 0.5 + 0.5 * cos(
        time * float3(0.329, 1.293, 5.070) +
        float3(1.2, 3.9, 2.5));
    result = pow(max(result, 0.0), 0.5 + 4.0 * roamCos);
    float greenSum = FrameClamp(float2(uv.x, 1.0 - uv.y), size).g +
                     FrameClamp(1.0 - uv, size).g;
    result += pow(max(greenSum, 0.0), float3(0.6, 0.95, 5.0));
    result = 1.0 - exp(-2.0 * result);
    return float4(saturate(result), 1.0);
}`;

    return {
        name: "0310", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 4893, groups: 1 },
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1024 },
                { vertex: vertex1, pixel: pixel1, topology: 'triangle-strip', vertexCount: 4, instanceCount: 8176 },
                { vertex: vertex2, pixel: pixel2, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1 }
            ],
            passes: [
                { shader: horizontal(true), input: "warp", scale: 0.5 },
                { shader: vertical(true), input: 0, scale: 0.25 },
                { shader: horizontal(false), input: 1, scale: 0.125 },
                { shader: vertical(false), input: 2, scale: 0.125 },
                { shader: horizontal(false), input: 3, scale: 0.0625 },
                { shader: vertical(false), input: 4, scale: 0.0625 }
            ],
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            feedback,
            post: { shader: post, inputs: [1, 5] }
        }
    };
};
