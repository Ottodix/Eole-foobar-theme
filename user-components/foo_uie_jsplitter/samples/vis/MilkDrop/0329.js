// MilkDrop 0329 — Articulated ribbons, dotted tips and a pentagonal marker.
// Preserve all 512 samples per arm. The two half segments share the starting tint.
MilkDropPresets["0329"] = function (TARGET_FPS) {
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
static const float Q_PERIOD = 62.8318530718;
float UnpackUnitFloat(float3 encoded) {
    return dot(encoded, float3(1.0, 1.0 / 255.0, 1.0 / 65025.0));
}
float2 ProjectArm(float sourceY, float tm, float turnOffset) {
    float angle = tm * 8.0 + turnOffset;
    float sineAngle;
    float cosineAngle;
    sincos(angle, sineAngle, cosineAngle);
    float x = sourceY * cosineAngle;
    float y = -sourceY * sineAngle;
    float z = -0.3;
    angle = PI + sin(tm * 2.0 - 0.5) * 1.5;
    sincos(angle, sineAngle, cosineAngle);
    float nextY = y * sineAngle + z * cosineAngle;
    float nextZ = y * cosineAngle - z * sineAngle;
    y = nextY;
    z = nextZ;
    angle = -1.0 + cos(tm * 3.1 + 0.5);
    sincos(angle, sineAngle, cosineAngle);
    float nextX = x * sineAngle + y * cosineAngle;
    nextY = x * cosineAngle - y * sineAngle;
    x = nextX;
    y = nextY;
    z -= 0.35;
    angle = cos(tm * 2.3) * 1.75 - 1.05;
    sincos(angle, sineAngle, cosineAngle);
    nextX = x * sineAngle + z * cosineAngle;
    nextZ = x * cosineAngle - z * sineAngle;
    x = nextX;
    z = nextZ;
    angle = cos(tm) * 0.5 - 0.5;
    sincos(angle, sineAngle, cosineAngle);
    nextY = y * cosineAngle - z * sineAngle;
    nextZ = y * sineAngle + z * cosineAngle;
    y = nextY;
    z = nextZ + 2.0;
    return float2(x / z + 0.5, y / z * 1.3 + 0.5);
}
float2 ToPixels(float2 position, float2 size) {
    float squareSize = max(size.x, size.y);
    return 0.5 * size +
           float2(position.x - 0.5, 0.5 - position.y) * squareSize;
}
float2 SmoothPoint(float2 below, float2 current,
                   float2 above, float2 above2) {
    return (-0.15 * below + 1.15 * current +
            1.15 * above - 0.15 * above2) * 0.5;
}
float DecodePositive(float3 encoded) {
    float unit = min(UnpackUnitFloat(encoded), 0.99999);
    return unit / max(1.0 - unit, 0.00001);
}
float2 ArmPoint(float sample, float q1, bool lower, bool firstInPair,
                float turnOffset) {
    float tm = q1 - sample * 0.2;
    float sourceY = (firstInPair ? 0.2 : 0.1) + 0.1 * sin(tm);
    if (lower)
        sourceY = -sourceY - 0.1;
    return ProjectArm(sourceY, tm, turnOffset);
}
groupshared float2 pos[1024];
float DecodeAverage(float value) {
    return exp2(saturate(value) * 8.0) - 1.0;
}
float2 WarpVertexUV(float2 uvOriginal, float2 size, float q3,
                    float step30) {
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float2 vertexPos = float2(2.0 * uvOriginal.x - 1.0,
                              1.0 - 2.0 * uvOriginal.y);
    float zoom = max(1.0 + 0.01 * q3, 0.05);
    float2 uv = 0.5 + (uvOriginal - 0.5) / pow(zoom, step30);
    float4 factors = float4(
        11.68 + 4.0 * cos(time * 1.413 + 10.0),
         8.77 + 3.0 * cos(time * 1.113 +  7.0),
        10.54 + 3.0 * cos(time * 1.233 +  3.0),
        11.49 + 4.0 * cos(time * 0.933 +  5.0));
    float amount = 0.00052 * 0.0035 * step30;
    float uDelta = sin(time * 0.333 +
        vertexPos.x * factors.x - vertexPos.y * factors.w);
    uDelta += cos(time * 0.753 -
        vertexPos.x * factors.y + vertexPos.y * factors.z);
    float vDelta = cos(time * 0.375 -
        vertexPos.x * factors.z - vertexPos.y * factors.y);
    vDelta += sin(time * 0.825 +
        vertexPos.x * factors.x + vertexPos.y * factors.w);
    uv += amount * float2(uDelta / aspect.x, vDelta / aspect.y);
    return uv;
}
[numthreads(512,1,1)]
void main(uint i:SV_GroupIndex) {
    float step30=frameStep*.5;
    float2 size=viewportSize;
    float bass=DecodePositive(Previous.Load(int3(1,0,0)).rgb);
    float4 phaseState=Previous.Load(int3(3,0,0));
    bool initialized=phaseState.a>.5;
    float baseTime = UnpackUnitFloat(phaseState.rgb) * Q_PERIOD;
    float targetQ = (initialized?baseTime:0)+bass*.06;
    float oldQ = UnpackUnitFloat(Previous.Load(int3(6,0,0)).rgb)*Q_PERIOD;
    float deltaQ = targetQ-oldQ;
    float q1 = initialized && viewportSize.x>=7 && step30<1
        ? oldQ+(deltaQ-Q_PERIOD*round(deltaQ/Q_PERIOD))*step30 : targetQ;
    float volume=DecodePositive(Previous.Load(int3(0,0,0)).rgb);
    int slot=fmod(floor(max(time,0)),2)>.5?4:5;
    float2 history=Previous.Load(int3(slot,0,0)).rg;
    float avg=DecodeAverage(history.x);
    float q3=history.y*64>.5&&avg>1e-6?volume/avg:0;
    [loop] for(uint idx=i;idx<1813u;idx+=512u){
        float2 uv=float2(idx%49u,idx/49u)/float2(48,36);
        Wave[3072u+idx]=float4(WarpVertexUV(uv,size,q3,step30),0,1);
    }
    float u=float(i)/511;
    bool even=(i&1u)==0;
    float3 colour=.5+.5*sin(time+(even?float3(0,2.1,4.2):float3(1.1,3.1,5.2)));
    float t8=floor(sin(time*2)*2+3);
    bool lit=sin((q1-u*.2)*128*t8)>0;
    [unroll] for(uint arm=0;arm<2;arm++){
        uint j=i+512*arm;
        pos[j]=ToPixels(ArmPoint(u,q1,arm!=0,even,0),size);
        Wave[1024+j]=float4(colour,u*u);
        float2 p=ToPixels(ArmPoint(u,q1,arm!=0,even,1),size);
        Wave[2048+j]=float4(p,lit?(arm==0?u:u*u)*step30:0,1);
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
struct Strip {
    float4 pos:SV_POSITION;
    nointerpolation float4 ca:COLOR0;
    nointerpolation float4 cb:COLOR1;
    float2 uv:TEXCOORD0;
    nointerpolation float span:TEXCOORD1;
};
Strip main(uint id:SV_VertexID,uint k:SV_InstanceID) {
    uint arm=k/1022u;
    uint offset=arm*512u;
    k=k%1022u;
    uint layer=k/1022u;
    uint j=k%1022u;
    uint v=offset+(j>>1u);
    float4 pair=Wave[v];
    float2 a=(j&1u)?pair.zw:pair.xy;
    float2 b=(j&1u)?Wave[v+1u].xy:pair.zw;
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

    const pixel0 = `
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
float4 main(float4 pos:SV_POSITION,nointerpolation float4 ca:COLOR0,
            nointerpolation float4 cb:COLOR1,float2 uv:TEXCOORD0,
            nointerpolation float span:TEXCOORD1):SV_Target {
    if(pos.y<1 && pos.x<7) return 0;
    float4 c=lerp(ca,cb,saturate(uv.x/max(span,1e-6)));
    float d=length(float2(uv.x-clamp(uv.x,0.0,span),uv.y));
    float a=saturate(c.a)*(1.0-smoothstep(.15,1.10,d));
    if(frameStep<2)a=1-pow(1-a,frameStep*.5);
    return float4(c.rgb*a,a);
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
    float4 d=Wave[k+2048u];
    o.pos=Clip(d.xy+(corner-.5)*(viewportSize.x>=1024?3:2));
    o.colour=float4((.5+.5*sin(time+float3(1.1,3.1,5.2)))*d.z,0);
    return o;
}`;

    const pixel1 = `
float4 main(float4 pos:SV_POSITION, float4 colour:COLOR0):SV_Target {
    if(pos.y<1 && pos.x<7) return 0;
    return colour;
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
    o.pos=Clip(corner*float2(3,1));
    o.colour=0;
    return o;
}`;

    const pixel2 = `
Texture2D<float> RelativeBands : register(t2);
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
};
float3 PackUnitFloat(float value) {
    value = saturate(value);
    float3 encoded = frac(value * float3(1.0, 255.0, 65025.0));
    encoded -= encoded.yzz * float3(1.0 / 255.0, 1.0 / 255.0, 0.0);
    return encoded;
}
float3 PackPositive(float value) {
    return PackUnitFloat(max(value, 0.0) / (1.0 + max(value, 0.0)));
}
float4 main(float4 pixel:SV_POSITION) : SV_Target {
    float2 p = pixel.xy;
    if (p.y < 1.0 && p.x < 3.0) {
        float bass = max(RelativeBands.Load(int3(0, 0, 0)).r, 0.0);
        float mid = max(RelativeBands.Load(int3(1, 0, 0)).r, 0.0);
        float treb = max(RelativeBands.Load(int3(2, 0, 0)).r, 0.0);
        float bassAtt = max(RelativeBands.Load(int3(3, 0, 0)).r, 0.0);
        if (p.x < 1.0) {
            float volume = pow(bass + mid + treb, 2.0);
            return float4(PackPositive(volume), 1.0);
        }
        if (p.x < 2.0)
            return float4(PackPositive(bass), 1.0);
        return float4(PackPositive(bassAtt), 1.0);
    }
    return float4(0.0, 0.0, 0.0, 0.0);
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
    c*=0.700+0.300*saturate(5.0*sqrt(max(0.0,min(margin.x,margin.y))));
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
static const float Q_PERIOD = 62.8318530718;
float3 PackUnitFloat(float value) {
    value = frac(max(value, 0.0));
    float3 encoded = frac(value * float3(1.0, 255.0, 65025.0));
    encoded -= encoded.yzz * float3(1.0 / 255.0, 1.0 / 255.0, 0.0);
    return encoded;
}
float UnpackUnitFloat(float3 encoded) {
    return dot(encoded, float3(1.0, 1.0 / 255.0, 1.0 / 65025.0));
}
float DecodePositive(float3 encoded) {
    float unit = min(UnpackUnitFloat(encoded), 0.99999);
    return unit / max(1.0 - unit, 0.00001);
}
float EncodeAverage(float value) {
    return saturate(log2(1.0 + max(value, 0.0)) / 8.0);
}
float DecodeAverage(float value) {
    return exp2(saturate(value) * 8.0) - 1.0;
}
SamplerState ClampFilter : register(s0);
float3 HistoryClamp(float2 uv,float2 size){
    float2 pixel=uv*size;
    if(pixel.x<7.5 && pixel.y<1.5)return 0;
    return Previous.SampleLevel(ClampFilter,uv,0).rgb;
}
float2 WarpVertexUV(float2 uvOriginal, float2 size, float q3,
                    float step30) {
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float2 vertexPos = float2(2.0 * uvOriginal.x - 1.0,
                              1.0 - 2.0 * uvOriginal.y);
    float zoom = max(1.0 + 0.01 * q3, 0.05);
    float2 uv = 0.5 + (uvOriginal - 0.5) / pow(zoom, step30);
    float4 factors = float4(
        11.68 + 4.0 * cos(time * 1.413 + 10.0),
         8.77 + 3.0 * cos(time * 1.113 +  7.0),
        10.54 + 3.0 * cos(time * 1.233 +  3.0),
        11.49 + 4.0 * cos(time * 0.933 +  5.0));
    float amount = 0.00052 * 0.0035 * step30;
    float uDelta = sin(time * 0.333 +
        vertexPos.x * factors.x - vertexPos.y * factors.w);
    uDelta += cos(time * 0.753 -
        vertexPos.x * factors.y + vertexPos.y * factors.z);
    float vDelta = cos(time * 0.375 -
        vertexPos.x * factors.z - vertexPos.y * factors.y);
    vDelta += sin(time * 0.825 +
        vertexPos.x * factors.x + vertexPos.y * factors.w);
    uv += amount * float2(uDelta / aspect.x, vDelta / aspect.y);
    return uv;
}
StructuredBuffer<float4> Grid:register(t3);
float2 FetchWarp(float2 uv,float2 size,float q3,float step30){
    uint2 v=(uint2)round(uv*float2(48,36));
    float4 p=Grid[3072u+v.y*49u+v.x];
    if(p.w==0)return WarpVertexUV(uv,size,q3,step30);
    return p.xy;
}
float2 MeshUV(float2 uvOriginal, float2 size, float q3, float step30) {
    const float2 grid = float2(48.0, 36.0);
    float2 scaled = saturate(uvOriginal) * grid;
    float2 cell = min(floor(scaled), grid - 1.0);
    float2 f = scaled - cell;
    float2 corner00 = cell / grid;
    float2 corner10 = (cell + float2(1.0, 0.0)) / grid;
    float2 corner01 = (cell + float2(0.0, 1.0)) / grid;
    float2 corner11 = (cell + float2(1.0, 1.0)) / grid;
    bool lowerTriangle = f.x + f.y <= 1.0;
    float2 cornerA = lowerTriangle ? corner00 : corner10;
    float2 cornerB = lowerTriangle ? corner10 : corner01;
    float2 cornerC = lowerTriangle ? corner01 : corner11;
    float3 weight = lowerTriangle
        ? float3(1.0 - f.x - f.y, f.x, f.y)
        : float3(1.0 - f.y, 1.0 - f.x, f.x + f.y - 1.0);
    float2 a = FetchWarp(cornerA, size, q3, step30);
    float2 b = FetchWarp(cornerB, size, q3, step30);
    float2 c = FetchWarp(cornerC, size, q3, step30);
    return weight.x * a + weight.y * b + weight.z * c;
}
float2 ProjectArm(float sourceY, float tm, float turnOffset) {
    float angle = tm * 8.0 + turnOffset;
    float sineAngle;
    float cosineAngle;
    sincos(angle, sineAngle, cosineAngle);
    float x = sourceY * cosineAngle;
    float y = -sourceY * sineAngle;
    float z = -0.3;
    angle = PI + sin(tm * 2.0 - 0.5) * 1.5;
    sincos(angle, sineAngle, cosineAngle);
    float nextY = y * sineAngle + z * cosineAngle;
    float nextZ = y * cosineAngle - z * sineAngle;
    y = nextY;
    z = nextZ;
    angle = -1.0 + cos(tm * 3.1 + 0.5);
    sincos(angle, sineAngle, cosineAngle);
    float nextX = x * sineAngle + y * cosineAngle;
    nextY = x * cosineAngle - y * sineAngle;
    x = nextX;
    y = nextY;
    z -= 0.35;
    angle = cos(tm * 2.3) * 1.75 - 1.05;
    sincos(angle, sineAngle, cosineAngle);
    nextX = x * sineAngle + z * cosineAngle;
    nextZ = x * cosineAngle - z * sineAngle;
    x = nextX;
    z = nextZ;
    angle = cos(tm) * 0.5 - 0.5;
    sincos(angle, sineAngle, cosineAngle);
    nextY = y * cosineAngle - z * sineAngle;
    nextZ = y * sineAngle + z * cosineAngle;
    y = nextY;
    z = nextZ + 2.0;
    return float2(x / z + 0.5, y / z * 1.3 + 0.5);
}
float2 ToPixels(float2 position, float2 size) {
    float squareSize = max(size.x, size.y);
    return 0.5 * size +
           float2(position.x - 0.5, 0.5 - position.y) * squareSize;
}
float Cross2(float2 a, float2 b) {
    return a.x * b.y - a.y * b.x;
}
bool TriangleWeights(float2 p, float2 a, float2 b, float2 c,
                     out float3 weights) {
    float denominator = Cross2(b - a, c - a);
    if (abs(denominator) < 1e-5) {
        weights = 0.0;
        return false;
    }
    weights.y = Cross2(p - a, c - a) / denominator;
    weights.z = Cross2(b - a, p - a) / denominator;
    weights.x = 1.0 - weights.y - weights.z;
    return all(weights >= -0.0001);
}
float3 HandMarker(float2 p, float2 size, float q1) {
    float2 center = ToPixels(ProjectArm(0.1, q1, 0.0), size);
    if(any(abs(p-center)>.020*size))return 0;
    float geometryAngle = cos(q1) * 0.5 - 0.5 + PI * 0.25;
    float aspectY = size.x > size.y ? size.y / size.x : 1.0;
    const float radius = 0.03809;
    [unroll]
    for (int side = 0; side < 5; ++side) {
        float a0 = (float)side / 5.0 * PI * 2.0 + geometryAngle;
        float a1 = (float)(side + 1) / 5.0 * PI * 2.0 + geometryAngle;
        float2 vertex0 = center + 0.5 * radius * float2(
            size.x * aspectY * cos(a0), -size.y * sin(a0));
        float2 vertex1 = center + 0.5 * radius * float2(
            size.x * aspectY * cos(a1), -size.y * sin(a1));
        float3 weights;
        if (TriangleWeights(p, center, vertex0, vertex1, weights)) {
            float3 color = weights.x * float3(1.0, 1.0, 1.0) +
                (weights.y + weights.z) * float3(0.0, 0.6, 1.0);
            return color * weights.x;
        }
    }
    return 0.0;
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
    float2 uvOriginal = p / size;
    float2 baseUv = input.texelSpacePos.xy;
    float step30 = max(frameStep * 0.5, 0.0005);
    float volume = DecodePositive(Previous.Load(int3(0, 0, 0)).rgb);
    float bass = DecodePositive(Previous.Load(int3(1, 0, 0)).rgb);
    float bassAtt = DecodePositive(Previous.Load(int3(2, 0, 0)).rgb);
    float4 phaseState = Previous.Load(int3(3, 0, 0));
    bool initialized = phaseState.a > 0.5;
    float baseTime = UnpackUnitFloat(phaseState.rgb) * Q_PERIOD;
    float targetQ = (initialized?baseTime:0)+bass*.06;
    float oldQ = UnpackUnitFloat(Previous.Load(int3(6,0,0)).rgb)*Q_PERIOD;
    float deltaQ = targetQ-oldQ;
    float q1 = initialized && viewportSize.x>=7 && step30<1
        ? oldQ+(deltaQ-Q_PERIOD*round(deltaQ/Q_PERIOD))*step30 : targetQ;
    float nextBaseTime = initialized
        ? baseTime + (bass + bassAtt) * 0.03 * step30
        : 1000.0 + bassAtt * 0.03 * step30;
    float nextPhase = frac(nextBaseTime / Q_PERIOD);
    float4 state0 = Previous.Load(int3(4, 0, 0));
    float4 state1 = Previous.Load(int3(5, 0, 0));
    float average0 = DecodeAverage(state0.r);
    float average1 = DecodeAverage(state1.r);
    float count0 = saturate(state0.g) * 64.0;
    float count1 = saturate(state1.g) * 64.0;
    float previousSticky = state0.b > 0.5 ? 1.0 : 0.0;
    float sticky = fmod(floor(max(time, 0.0)), 2.0);
    bool edge = initialized && abs(sticky - previousSticky) > 0.5;
    if (sticky > 0.5) {
        average1 = (average1 * count1 + volume * step30) /
                   max(count1 + step30, step30);
        count1 = min(count1 + step30, 64.0);
        if (edge) {
            average1 = 0.0;
            count1 = 0.0;
        }
    } else {
        average0 = (average0 * count0 + volume * step30) /
                   max(count0 + step30, step30);
        count0 = min(count0 + step30, 64.0);
        if (edge) {
            average0 = 0.0;
            count0 = 0.0;
        }
    }
    float referenceAverage = sticky > 0.5 ? average0 : average1;
    float referenceCount = sticky > 0.5 ? count0 : count1;
    float q3 = referenceCount > 0.5 && referenceAverage > 1e-6
        ? volume / referenceAverage : 0.0;
    if (p.y < 1.0 && p.x < 7.0) {
        if(p.x>=6.0)return float4(PackUnitFloat(frac(targetQ/Q_PERIOD)),1);
        if (p.x < 3.0)
            return float4(0.0, 0.0, 0.0, 0.0);
        if (p.x < 4.0)
            return float4(PackUnitFloat(nextPhase), 1.0);
        if (p.x < 5.0)
            return float4(EncodeAverage(average0), count0 / 64.0,
                          sticky, 1.0);
        return float4(EncodeAverage(average1), count1 / 64.0,
                      0.0, 1.0);
    }
    float2 meshUv = MeshUV(uvOriginal, size, q3, step30);
    float gate=saturate((bass/max(bassAtt,1e-6)-.9)*13);
    float2 uv=baseUv+(meshUv-uvOriginal)*(.5*gate);
    float2 screenDelta=uvOriginal-.5;
    float2 tangent=normalize(screenDelta+float2(1e-8,0)).yx*float2(1,-1);
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float angle = atan2(screenDelta.y * aspect.y,
                        screenDelta.x * aspect.x);
    float displacement = cos(angle * 20.0 - time * 7.0) * 10.0 * step30;
    uv += tangent * displacement / size;
    float3 result = HistoryClamp(uv, size);
    float decay = pow(0.83, step30);
    result = result * decay - (0.004 * 0.83 / 0.17) * (1.0 - decay);
    result=DitherDecay(result,decay,(.004*.83/.17)*(1.0-decay),.83,.004*.83,input.sceneSpacePos.xy);
    result = saturate(result);
    result = saturate(result + HandMarker(p, size, q1) * step30);
    return float4(result,1);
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
        name: "0329", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 4885, groups: 1 },
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 2044 },
                { vertex: vertex1, pixel: pixel1, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1024 },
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
