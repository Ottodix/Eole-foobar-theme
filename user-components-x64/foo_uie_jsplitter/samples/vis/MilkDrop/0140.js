// MilkDrop 0140 — 410 translucent 20-gons on a rotating sphere.
// Project each shape once. Blend fills and borders in instance order,
// with the same UNORM8 rounding after each operation as the pixel port.
// Save history at 30 Hz. Preview the current rotation and the complete
// warp from the last saved frame. Fractional zoom would add extra copies.

MilkDropPresets["0140"] = function (TARGET_FPS) {

    const updateIntervalMs = 33; // Audio analysis interval, independent of render FPS.

    const source = {
        leftChannel: 0,
        rightChannel: 1,
        durationMs: 66,
        points: 32, // Only t2 is sampled. Keep the same 66 ms input window for band analysis.
        relativeBandAnalysis: true
    };

    const constants = `
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
`;
    const layout = `
static const uint STYLE = 410;
static const uint BINS = 411;
static const uint GRID = 64;
static const uint MESH = BINS + 128 * 4;
static const float PI = 3.14159265358979323846;
static const float sector = 2.0 * PI / 20.0;
static const float halfSector = 0.5 * sector;
static const float geometryAngle = PI * 0.25;

float ColorNorm(float value) {
    return floor(saturate(value) * 255.0 + 0.5) / 255.0;
}
`;
    const projection = `
float2 WarpVertexUV(float2 uvOriginal, float2 size) {
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    // MilkDrop's mesh coordinates use bottom-up Y; convert the shader's
    // top-down screen coordinates before applying the native warp equations.
    float2 vertexPos = float2(2.0 * uvOriginal.x - 1.0,
                              1.0 - 2.0 * uvOriginal.y);
    float2 uv = float2(
        0.5 + vertexPos.x * aspect.x * 0.5,
        0.5 - vertexPos.y * aspect.y * 0.5);

    float2 center = float2(0.5, 0.5);
    uv = (uv - center) / float2(1.81670, 1.79871) + center;

    float warpTime = time;
    float4 factors = float4(
        11.68 + 4.0 * cos(warpTime * 1.413 + 10.0),
         8.77 + 3.0 * cos(warpTime * 1.113 +  7.0),
        10.54 + 3.0 * cos(warpTime * 1.233 +  3.0),
        11.49 + 4.0 * cos(warpTime * 0.933 +  5.0));
    float warpAmount = 0.80322 * 0.0035;
    float uDelta = sin(warpTime * 0.333 +
        vertexPos.x * factors.x - vertexPos.y * factors.w);
    uDelta += cos(warpTime * 0.753 -
        vertexPos.x * factors.y + vertexPos.y * factors.z);
    float vDelta = cos(warpTime * 0.375 -
        vertexPos.x * factors.z - vertexPos.y * factors.y);
    vDelta += sin(warpTime * 0.825 +
        vertexPos.x * factors.x + vertexPos.y * factors.w);
    uv += warpAmount * float2(uDelta, vDelta);

    float rotation = 0.004;
    float rotationSine;
    float rotationCosine;
    sincos(rotation, rotationSine, rotationCosine);
    float2 centered = uv - center;
    uv = float2(
        rotationCosine * centered.x - rotationSine * centered.y,
        rotationSine * centered.x + rotationCosine * centered.y) + center;

    uv -= float2(-0.012, -0.004);
    uv = 0.5 + (uv - 0.5) / aspect;
    return uv;
}
`;
    const compute = constants + layout + projection + `
Texture2D<float> RelativeBands : register(t2);
Texture2D<float4> Previous : register(t3);
RWStructuredBuffer<float4> Scene : register(u0);
groupshared uint masks[2048];
groupshared float4 angles[21];
static const float nc = 20.248456731316587; // sqrt(410)

// Use the port's original recurrence, including the exact reset at longitude 20.
// xy are longitude sine/cosine and zw are latitude sine/cosine.
void BuildAngles() {
    float4 stepAngle;
    sincos(6.28 / nc, stepAngle.x, stepAngle.y);
    sincos(3.14 / nc, stepAngle.z, stepAngle.w);
    float4 angle = float4(0,1,0,1);
    angles[0] = angle;
    [loop] for (uint j = 1u; j <= 20u; ++j) {
        angle = float4(angle.x * stepAngle.y + angle.y * stepAngle.x,
                       angle.y * stepAngle.y - angle.x * stepAngle.x,
                       angle.z * stepAngle.w + angle.w * stepAngle.z,
                       angle.w * stepAngle.w - angle.z * stepAngle.z);
        angles[j] = angle;
    }
}

// Bounds include the original radial rejection margin. Row and column
// masks intersect in the vertex shader to form a 64 x 64 tile grid.
void Mark(uint i, float2 center, float radius, float2 size) {
    float aspectY = min(1.0, size.y / size.x);
    float scale = max(0.5 * min(size.x,size.y),1.0);
    float2 extent = 0.5 * float2(aspectY,1) * (radius + 1.0 / scale) + 0.02 / size;
    if (any(center + extent < 0.0) || any(center - extent > 1.0)) return;
    uint2 lo = (uint2)clamp((center - extent) * GRID, 0, 63);
    uint2 hi = (uint2)clamp((center + extent) * GRID, 0, 63);
    uint word = i >> 5, flag = 1u << (i & 31u);
    [loop] for (uint x=lo.x; x<=hi.x; ++x)
        InterlockedOr(masks[16*x + word], flag);
    [loop] for (uint y=lo.y; y<=hi.y; ++y)
        InterlockedOr(masks[16*(GRID+y) + word], flag);
}

void Project(uint i, float2 size) {
    float bass = max(RelativeBands.Load(int3(0, 0, 0)).r, 0.0);
    float treb = max(RelativeBands.Load(int3(2, 0, 0)).r, 0.0);
    float bassAtt = max(RelativeBands.Load(int3(3, 0, 0)).r, 0.0);
    float trebAtt = max(RelativeBands.Load(int3(5, 0, 0)).r, 0.0);

    float radius = 0.005 + bass / 100.0;
    float projectionSize = 0.3 + bassAtt / 300.0;
    float zTranslation = bassAtt / 70.0;
    if (i == 0u)
        Scene[STYLE] = float4(radius, radius * cos(halfSector),
            ColorNorm(abs(trebAtt / 5.0 - bass)), ColorNorm(treb * 0.7 - bass * 0.5));

    float q1Sine;
    float q1Cosine;
    float q2Sine;
    float q2Cosine;
    sincos(time / 5.0, q1Sine, q1Cosine);
    sincos(time / 6.0, q2Sine, q2Cosine);

    // EEL truncates sqrt(410) only for the modulo, not the division.
    float2 longitude = angles[i % 20u].xy;
    float2 latitude = angles[(uint)(float(i) / nc)].zw;
    float xs = longitude.x * latitude.x;
    float ys = longitude.y * latitude.x;
    float zs = latitude.y;
    float y1 = ys * q1Cosine - zs * q1Sine;
    float z1 = ys * q1Sine + zs * q1Cosine;
    float x1 = z1 * q2Sine + xs * q2Cosine;
    float z2 = z1 * q2Cosine - xs * q2Sine;
    float z3 = z2 + zTranslation;
    float denominator = 1.0 + z3 * projectionSize;
    float shapeX = 0.5 + projectionSize * x1 / denominator;
    float shapeY = 0.5 + projectionSize * y1 / denominator;

    // Custom shapes use vertexY = presetY * -2 + 1. MilkDrop's 2D
    // vertex space has Y=-1 at the top, so the screen center is (x, 1-y).
    float2 centerUv = float2(shapeX, 1.0 - shapeY);
    Scene[i] = float4(centerUv,ColorNorm(float(i)/410.0),z3 < 0.0 ? 1.0 : 0.0);
    Mark(i,centerUv,radius,size);
}

[numthreads(512,1,1)]
void main(uint i : SV_GroupIndex, uint3 group : SV_GroupID) {
    float2 size = max(viewportSize,float2(1,1));
    if (group.x != 0u) {
        // Four groups cover the 49 x 37 vertices. No warp on a fresh history.
        uint w,h;
        Previous.GetDimensions(w,h);
        uint v = (group.x-1u)*512u + i;
        if (w > 0u && h > 0u && v < 49u*37u) {
            float2 uv = float2(v%49u,v/49u) / float2(48,36);
            Scene[MESH+v] = float4(WarpVertexUV(uv,size),0,1);
        }
        return;
    }
    uint k = 4u*i;
    masks[k] = 0u; masks[k+1] = 0u; masks[k+2] = 0u; masks[k+3] = 0u;
    if (i == 0u) BuildAngles();
    GroupMemoryBarrierWithGroupSync();
    if (i < 410u) Project(i,size);
    GroupMemoryBarrierWithGroupSync();
    Scene[BINS+i] = asfloat(uint4(masks[k],masks[k+1],masks[k+2],masks[k+3]));
}`;

    const tile = layout + `
StructuredBuffer<float4> Scene : register(t3);
struct Tile {
    float4 position : SV_POSITION;
    nointerpolation uint4 m0 : TEXCOORD0;
    nointerpolation uint4 m1 : TEXCOORD1;
    nointerpolation uint4 m2 : TEXCOORD2;
    nointerpolation uint4 m3 : TEXCOORD3;
};
`;
    const vertex = tile + `
Tile main(uint id : SV_VertexID, uint instanceId : SV_InstanceID) {
    uint x = instanceId % GRID, y = instanceId / GRID;
    uint col = BINS + x*4, row = BINS + (GRID+y)*4;
    Tile t = (Tile)0;
    t.m0 = asuint(Scene[col])   & asuint(Scene[row]);
    t.m1 = asuint(Scene[col+1]) & asuint(Scene[row+1]);
    t.m2 = asuint(Scene[col+2]) & asuint(Scene[row+2]);
    t.m3 = asuint(Scene[col+3]) & asuint(Scene[row+3]);
    float2 uv = (float2(x,y) + float2(id&1,id>>1)) / GRID;
    t.position = float4(uv * float2(2,-2) + float2(-1,1), 0, 1);
    if (!any(t.m0|t.m1|t.m2|t.m3))
        t.position = float4(2,2,0,1);
    return t;
}`;

    const pixel = constants + tile + `

void CompositeOver(float3 color, float alpha, inout float4 dst) {
    float4 next = float4(color * alpha, alpha) + dst * (1.0 - alpha);
    next = floor(saturate(next) * 255.0 + 0.5) / 255.0;
    dst = float4(min(next.rgb,next.a),next.a);
}

void Polygon(float4 shape, float4 style, float2 screenUv, float aspectY,
             float pixelScale, inout float4 dst) {
    float2 clipDelta = 2.0 * (screenUv - shape.xy);
    float2 local = float2(clipDelta.x / aspectY,clipDelta.y);
    float radial = length(local);
    if (radial > style.x + 1.0 / max(pixelScale,1.0)) return;

    float angle = atan2(local.y,local.x);
    float withinSector = frac((angle - geometryAngle) / sector);
    float edgeDelta = withinSector * sector - halfSector;
    float projectedRadius = radial * cos(edgeDelta);
    float signedEdgePixels = (style.y - projectedRadius) * pixelScale;
    if (signedEdgePixels >= 0.0) {
        float edgeWeight = saturate(projectedRadius / max(style.y,0.000001));
        float3 centerColor = float3(shape.z,style.z,1.0);
        float3 outerColor = float3(0.0,0.0,style.w);
        float alpha = saturate(lerp(shape.w,ColorNorm(0.1),edgeWeight));
        CompositeOver(lerp(centerColor,outerColor,edgeWeight),alpha,dst);
    }
    if (abs(signedEdgePixels) <= 0.5)
        CompositeOver(1.0,ColorNorm(0.006),dst);
}

float4 main(Tile t) : SV_Target {
    float2 size = max(viewportSize,float2(1,1));
    float2 screenUv = t.position.xy / size;
    float aspectY = min(1.0,size.y / size.x);
    float pixelScale = 0.5 * min(size.x,size.y);
    float4 style = Scene[STYLE];
    float4 dst = 0.0;
    // Ordered source-over requires increasing instance indices. Only
    // 26 bits of the last word are used (instances 384 through 409).
    [loop] for (uint word=0u; word<13u; ++word) {
        uint4 block = word < 4u ? t.m0 : word < 8u ? t.m1 : word < 12u ? t.m2 : t.m3;
        uint bits = block[word & 3u];
        [loop] while (bits != 0u) {
            uint i = word * 32u + firstbitlow(bits);
            Polygon(Scene[i],style,screenUv,aspectY,pixelScale,dst);
            bits &= bits - 1u;
        }
    }
    return dst;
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
    const vertical = filter + `
float4 main(PSInput input):SV_Target {
    float2 d=PixelSize();
    float2 p=input.tex.xy+float2(d.x,0);
    float2 axis=float2(0,d.y);
    float3 c=(14.2*Pair(p,axis*(12.8/14.2))
             +4.1*Pair(p,axis*(2.0+2.0/4.1)))/36.6;
    float2 margin=min(input.tex.xy,1.0-input.tex.xy);
    c*=1.0-.25+.25*saturate(5.0*sqrt(max(0.0,min(margin.x,margin.y))));
    return float4(c,1);
}`;

    const warpShader = `
Texture2D Image : register(t0);
SamplerState Filter : register(s0);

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

Texture2D<float4> Blur1 : register(t4);

${layout}
${projection}
StructuredBuffer<float4> Scene : register(t3);

float2 MeshAt(uint v, float2 size) {
    float4 stored = Scene[MESH+v];
    // A PCM gap leaves t3 unbound. The background still advances.
    [branch] if (stored.w == 0.0)
        return WarpVertexUV(float2(v%49u,v/49u) / float2(48,36),size);
    return stored.xy;
}

float2 MeshUV(float2 uvOriginal, float2 size) {
    float2 scaled = saturate(uvOriginal) * float2(48,36);
    float2 cell = min(floor(scaled),float2(47,35));
    float2 f = scaled - cell;
    uint v = (uint)cell.x + (uint)cell.y * 49u;
    // Diagonal 00--11. Both triangles share the first and last corner.
    bool right = f.x >= f.y;
    float2 a = MeshAt(v,size);
    float2 b = MeshAt(right ? v+1u : v+49u,size);
    float2 c = MeshAt(v+50u,size);
    return right ? (1.0-f.x)*a + (f.x-f.y)*b + f.y*c
                 : (1.0-f.y)*a + (f.y-f.x)*b + f.x*c;
}

float4 main(VS_OUTPUT input) : SV_Target {
    float2 size = max(viewportSize, float2(1.0, 1.0));
    float2 uvOriginal = input.sceneSpacePos.xy / size;
    float2 texelUv = input.texelSpacePos.xy;
    float2 meshUv = MeshUV(uvOriginal, size);
    float2 uv = texelUv + (meshUv - uvOriginal);

    float3 history = Image.SampleLevel(Filter, uv, 0).rgb;
    float3 glow = Blur1.SampleLevel(Filter, uv, 0).rgb;
    float3 result = (history + glow * 0.4) * 0.41;
    return float4(saturate(result), 1.0);
}`;

    const compShader = `
Texture2D Image : register(t0);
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

Texture2D<float4> Blur1 : register(t4);

float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1.0, 1.0));
    float2 uv = input.texelSpacePos.xy;
    float3 glow = Blur1.SampleLevel(Filter, uv, 0).rgb;
    float3 result = (Image.Load(int3(int2(input.clipSpacePos.xy),0)).rgb + glow) * 2.70;
    return float4(saturate(result), 1.0);
}`;

    return {
        name: "0140",
        sourceId: 5, // VisSourceType.Vectorscope
        source,
        updateIntervalMs,
        renderer: {
            compute: { shader: compute, count: 411 + 128 * 4 + 49 * 37, groups: 5 },
            geometry: [{
                vertex, pixel, topology: 'triangle-strip', vertexCount: 4, instanceCount: 64 * 64
            }],
            passes: [
                { shader: horizontal, input: "warp", scale: 0.5 },
                { shader: vertical, input: 0, scale: 0.25 }
            ],
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            feedback: { shader: warpShader, inputs: [1] },
            post: { shader: compShader, inputs: [1] }
        }
    };
};
