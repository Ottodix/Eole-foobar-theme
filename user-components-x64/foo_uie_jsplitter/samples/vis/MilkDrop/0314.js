// MilkDrop 0314 — Four complete dotted arms, one hexagonal marker and an interpolated polar mesh.
MilkDropPresets["0314"] = function (TARGET_FPS) {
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
float UnpackUnitFloat(float3 encoded) {
    return dot(encoded, float3(1.0, 1.0 / 255.0, 1.0 / 65025.0));
}
float2 ProjectPoint(float sourceY, float tm, float spinAngle) {
    float sineAngle;
    float cosineAngle;
    sincos(spinAngle, sineAngle, cosineAngle);
    float x = sourceY * cosineAngle;
    float y = -sourceY * sineAngle + 0.2 + 0.1 * sin(tm);
    float z = 0.0;
    float angle = sin(tm * 2.0);
    sincos(angle, sineAngle, cosineAngle);
    float nextX = x;
    float nextY = y * sineAngle + z * cosineAngle;
    float nextZ = y * cosineAngle - z * sineAngle;
    angle = tm * 8.0;
    sincos(angle, sineAngle, cosineAngle);
    x = nextX * sineAngle + nextY * cosineAngle;
    y = nextX * cosineAngle - nextY * sineAngle;
    z = nextZ - 0.3;
    angle = PI + sin(tm * 2.0 - 0.5) * 2.5;
    sincos(angle, sineAngle, cosineAngle);
    nextX = x;
    nextY = y * sineAngle + z * cosineAngle;
    nextZ = y * cosineAngle - z * sineAngle;
    x = nextX * sineAngle + nextY * cosineAngle;
    y = nextX * cosineAngle - nextY * sineAngle;
    z = nextZ - 0.35;
    angle = cos(tm) * 1.75 - 1.05;
    sincos(angle, sineAngle, cosineAngle);
    nextX = x * sineAngle + z * cosineAngle;
    nextY = y;
    nextZ = x * cosineAngle - z * sineAngle;
    angle = cos(tm);
    sincos(angle, sineAngle, cosineAngle);
    x = nextX;
    y = nextY * cosineAngle - nextZ * sineAngle;
    z = nextY * sineAngle + nextZ * cosineAngle + 1.5;
    return float2(x / z + 0.5, y / z * 1.3 + 0.5);
}
float2 WavePoint(float sample, bool highPoint, float q1,
                 float phaseOffset, float spinRate,
                 float jitter, float spread) {
    float tm = q1 - sample * 0.8 + phaseOffset;
    float sourceY = (highPoint ? 0.5 : -0.5) * spread * sample;
    float spinAngle = tm * spinRate +
        sin(tm * 76.0 + time * 4.0) * jitter;
    return ProjectPoint(sourceY, tm, spinAngle);
}
float2 ToPixels(float2 position, float2 size) {
    float squareSize = max(size.x, size.y);
    return 0.5 * size +
           float2(position.x - 0.5, 0.5 - position.y) * squareSize;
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
float2 PolarAtVertex(float2 uv, float2 aspect) {
    float2 vertex = float2(2.0 * uv.x - 1.0,
                            1.0 - 2.0 * uv.y) * aspect;
    float rad = length(vertex);
    float ang = rad < 1e-6 ? 0.0 : atan2(vertex.y, vertex.x);
    return float2(rad, ang);
}
float4 MeshVertex(float2 uv, float2 size, float step30,
                  float2 aspect) {
    return float4(WarpVertexUV(uv, size, step30),
                  PolarAtVertex(uv, aspect));
}
[numthreads(512,1,1)]
void main(uint i:SV_GroupIndex){
    float step30=frameStep*.5;
    float2 aspect=min(1.0,viewportSize/viewportSize.yx);
    [loop] for(uint k=i;k<1813u;k+=512u)
        Wave[2048+k]=MeshVertex(float2(k%49u,k/49u)/float2(48,36),viewportSize,step30,aspect);
    float phaseIncrement=UnpackUnitFloat(Previous.Load(int3(0,0,0)).rgb);
    float previousPhase = UnpackUnitFloat(
        Previous.Load(int3(3, 0, 0)).rgb);
    float phase = frac(previousPhase + phaseIncrement * step30);
    float q1 = phase * TWO_PI;
    float u=float(i)/511;
    bool first=(i&1u)==0;
    [unroll] for(uint k=0u;k<4u;k++){
        float rate=k==0u?20:k==1u?-29:k==2u?23:-4;
        float spread=k==0u?.1:k==1u?.2:k==2u?.4:.6;
        float2 pt=WavePoint(u,first,q1,-.01*k,rate,k<2u?.4:k==2u?.3:.2,spread);
        Wave[k*512u+i]=float4(ToPixels(pt,viewportSize),1-pow(u,step30),1);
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
    float4 d=Wave[k];
    uint index=k>>9u;
    float3 colour=index==0u?float3(1,1,.7):index==1u?float3(1,.9,.8):index==2u?float3(1,.72,.1):float3(1,.7,.5);
    o.pos=Clip(d.xy+(corner-.5)*(viewportSize.x>=1024?3:2));
    o.colour=float4(colour*d.z,d.z);
    return o;
}`;

    const pixel0 = `
float4 main(float4 pos:SV_POSITION, float4 colour:COLOR0):SV_Target {
    if(pos.y<1 && pos.x<4) return 0;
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
    o.pos=Clip(corner*float2(3,1));
    o.colour=0;
    return o;
}`;

    const pixel1 = `
Texture2D<float> RelativeBands : register(t2);
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
};
float3 PackUnitFloat(float value) {
    value = frac(max(value, 0.0));
    float3 encoded = frac(value * float3(1.0, 255.0, 65025.0));
    encoded -= encoded.yzz * float3(1.0 / 255.0, 1.0 / 255.0, 0.0);
    return encoded;
}
float3 PackPositive(float value) {
    value = max(value, 0.0);
    float unit = value / (1.0 + value);
    float3 encoded = frac(unit * float3(1.0, 255.0, 65025.0));
    encoded -= encoded.yzz * float3(1.0 / 255.0, 1.0 / 255.0, 0.0);
    return encoded;
}
float4 main(float4 pixel:SV_POSITION) : SV_Target {
    float2 p = pixel.xy;
    if (p.y < 1.0 && p.x < 4.0) {
        float bass = max(RelativeBands.Load(int3(0, 0, 0)).r, 0.0);
        float bassAtt = max(RelativeBands.Load(int3(3, 0, 0)).r, 0.0);
        if (p.x < 1.0) {
            float midAtt = max(RelativeBands.Load(int3(4, 0, 0)).r, 0.0);
            float trebAtt = max(RelativeBands.Load(int3(5, 0, 0)).r, 0.0);
            float volume = (bassAtt + midAtt + trebAtt) * 0.20;
            const float TWO_PI = 6.28318530718;
            float phaseIncrement = volume * volume * 0.1 / TWO_PI;
            return float4(PackUnitFloat(phaseIncrement), 1.0);
        }
        if (p.x < 2.0)
            return float4(PackPositive(bass), 1.0);
        if (p.x < 3.0)
            return float4(PackPositive(bassAtt), 1.0);
        return float4(0.0, 0.0, 0.0, 0.0);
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
    if(uv.y*h<1.5 && uv.x*w<4.5)return 0;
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
float DecodePositive(float3 encoded) {
    float unit = min(UnpackUnitFloat(encoded), 0.99999);
    return unit / max(1.0 - unit, 0.00001);
}
SamplerState ClampFilter : register(s0);
float3 HistoryClamp(float2 uv,float2 size){
    float2 pixel=uv*size;
    if(pixel.x<4.5 && pixel.y<1.5)return 0;
    return Previous.SampleLevel(ClampFilter,uv,0).rgb;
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
float2 PolarAtVertex(float2 uv, float2 aspect) {
    float2 vertex = float2(2.0 * uv.x - 1.0,
                            1.0 - 2.0 * uv.y) * aspect;
    float rad = length(vertex);
    float ang = rad < 1e-6 ? 0.0 : atan2(vertex.y, vertex.x);
    return float2(rad, ang);
}
float4 MeshVertex(float2 uv, float2 size, float step30,
                  float2 aspect) {
    return float4(WarpVertexUV(uv, size, step30),
                  PolarAtVertex(uv, aspect));
}
StructuredBuffer<float4> Grid:register(t3);
float4 VertexAt(float2 uv,float2 size,float dt,float2 aspect){
    uint2 k=(uint2)round(uv*float2(48,36));
    float4 data=Grid[2048u+k.y*49u+k.x];
    if(all(data==0))return MeshVertex(uv,size,dt,aspect);
    return data;
}
float4 MeshData(float2 uvOriginal, float2 size, float step30) {
    const float2 grid = float2(48.0, 36.0);
    float2 scaled = saturate(uvOriginal) * grid;
    float2 cell = min(floor(scaled), grid - 1.0);
    float2 f = scaled - cell;
    float2 corner00 = cell / grid;
    float2 corner10 = (cell + float2(1.0, 0.0)) / grid;
    float2 corner01 = (cell + float2(0.0, 1.0)) / grid;
    float2 corner11 = (cell + float2(1.0, 1.0)) / grid;
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    bool lowerTriangle = f.x + f.y <= 1.0;
    float2 cornerA = lowerTriangle ? corner00 : corner10;
    float2 cornerB = lowerTriangle ? corner10 : corner01;
    float2 cornerC = lowerTriangle ? corner01 : corner11;
    float3 weight = lowerTriangle
        ? float3(1.0 - f.x - f.y, f.x, f.y)
        : float3(1.0 - f.y, 1.0 - f.x, f.x + f.y - 1.0);
    float4 a = VertexAt(cornerA, size, step30, aspect);
    float4 b = VertexAt(cornerB, size, step30, aspect);
    float4 c = VertexAt(cornerC, size, step30, aspect);
    return weight.x * a + weight.y * b + weight.z * c;
}
float2 ProjectPoint(float sourceY, float tm, float spinAngle) {
    float sineAngle;
    float cosineAngle;
    sincos(spinAngle, sineAngle, cosineAngle);
    float x = sourceY * cosineAngle;
    float y = -sourceY * sineAngle + 0.2 + 0.1 * sin(tm);
    float z = 0.0;
    float angle = sin(tm * 2.0);
    sincos(angle, sineAngle, cosineAngle);
    float nextX = x;
    float nextY = y * sineAngle + z * cosineAngle;
    float nextZ = y * cosineAngle - z * sineAngle;
    angle = tm * 8.0;
    sincos(angle, sineAngle, cosineAngle);
    x = nextX * sineAngle + nextY * cosineAngle;
    y = nextX * cosineAngle - nextY * sineAngle;
    z = nextZ - 0.3;
    angle = PI + sin(tm * 2.0 - 0.5) * 2.5;
    sincos(angle, sineAngle, cosineAngle);
    nextX = x;
    nextY = y * sineAngle + z * cosineAngle;
    nextZ = y * cosineAngle - z * sineAngle;
    x = nextX * sineAngle + nextY * cosineAngle;
    y = nextX * cosineAngle - nextY * sineAngle;
    z = nextZ - 0.35;
    angle = cos(tm) * 1.75 - 1.05;
    sincos(angle, sineAngle, cosineAngle);
    nextX = x * sineAngle + z * cosineAngle;
    nextY = y;
    nextZ = x * cosineAngle - z * sineAngle;
    angle = cos(tm);
    sincos(angle, sineAngle, cosineAngle);
    x = nextX;
    y = nextY * cosineAngle - nextZ * sineAngle;
    z = nextY * sineAngle + nextZ * cosineAngle + 1.5;
    return float2(x / z + 0.5, y / z * 1.3 + 0.5);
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
    float2 centerUv = ProjectPoint(0.0, q1,
        q1 * 20.0 + sin(q1 * 76.0 + time * 4.0) * 0.4);
    float2 center = float2(centerUv.x, 1.0 - centerUv.y) * size;
    if(any(abs(p-center)>.024*size))return 0;
    float geometryAngle = cos(q1) + PI * 0.25;
    float aspectY = size.x > size.y ? size.y / size.x : 1.0;
    const float radius = 0.04556;
    [unroll]
    for (int side = 0; side < 6; ++side) {
        float a0 = (float)side / 6.0 * TWO_PI + geometryAngle;
        float a1 = (float)(side + 1) / 6.0 * TWO_PI + geometryAngle;
        float2 vertex0 = center + 0.5 * radius * float2(
            size.x * aspectY * cos(a0), -size.y * sin(a0));
        float2 vertex1 = center + 0.5 * radius * float2(
            size.x * aspectY * cos(a1), -size.y * sin(a1));
        float3 weights;
        if (TriangleWeights(p, center, vertex0, vertex1, weights)) {
            return float3(1.0, 0.7, 0.3) * 0.7 *
                   weights.x * weights.x;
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
    float phaseIncrement = UnpackUnitFloat(
        Previous.Load(int3(0, 0, 0)).rgb);
    float bass = DecodePositive(Previous.Load(int3(1, 0, 0)).rgb);
    float bassAtt = DecodePositive(Previous.Load(int3(2, 0, 0)).rgb);
    float previousPhase = UnpackUnitFloat(
        Previous.Load(int3(3, 0, 0)).rgb);
    float phase = frac(previousPhase + phaseIncrement * step30);
    float q1 = phase * TWO_PI;
    if (p.y < 1.0 && p.x < 4.0) {
        if (p.x < 3.0)
            return float4(0.0, 0.0, 0.0, 0.0);
        return float4(PackUnitFloat(phase), 1.0);
    }
    float4 meshData = MeshData(uvOriginal, size, step30);
    float2 meshUv = meshData.xy;
    float gate = saturate((bass / max(bassAtt, 1e-6) - 0.9) * 13.0);
    float2 gatedUv = lerp(uvOriginal, meshUv, gate * 0.5);
    float2 uv = baseUv + (gatedUv - uvOriginal);
    float2 radialDirection = normalize(uvOriginal - 0.5 +
        float2(1e-8, 0.0));
    float2 tangentialDirection = radialDirection.yx * float2(1.0, -1.0);
    float radius = meshData.z;
    float angle = meshData.w;
    uv += radialDirection *
        (cos(radius * 30.0 - time * 7.0) * 5.0 * step30) / size;
    uv += tangentialDirection *
        (cos(angle * 30.0 - time * 7.0) * 5.0 * step30) / size;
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
    return pixel.x < 4.5 && pixel.y < 1.5;
}
float3 FrameClamp(float2 uv, float2 size) {
    uv = saturate(uv);
    if (IsControlPixel(uv, size)) return 0.0;
    return Frame.SampleLevel(BlurSampler, uv, 0.0).rgb;
}
float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1.0, 1.0));
    if (input.sceneSpacePos.x < 4.5 && input.sceneSpacePos.y < 1.5)
        return float4(0.0, 0.0, 0.0, 1.0);
    float2 uv = input.texelSpacePos.xy;
    float3 result = FrameClamp(uv, size) + Soft1(uv) * 0.4;
    result = pow(max(result, 0.0), float3(0.5, 0.8, 1.7));
    return float4(saturate(result), 1.0);
}`;

    return {
        name: "0314", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 3861, groups: 1 },
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 2048 },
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
