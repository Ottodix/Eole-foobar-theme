// MilkDrop 0110 — wandering audio spiral in a rippling feedback field
//
// The preset has no custom waves or shapes. Its visible layers are:
//   geometry - the additive built-in mode-1 waveform and dark center;
//   feedback - the 48x36 mesh transform followed by the custom warp shader;
//   post     - the completed frame mixed with MilkDrop's first blur level.
// Save complete 30 Hz steps. Preview fractional motion, fading and wave
// energy from the last saved frame without accumulating preview errors.

// Loaded by Shader - MilkDrop ALL.js. The factory has no panel/timer side effects.
MilkDropPresets["0110"] = function (TARGET_FPS) {

    const updateIntervalMs = 17; // Audio analysis interval, independent of render FPS.

    const source = {
        leftChannel: 0,
        rightChannel: 1,
        durationMs: 40,
        points: 576,
        relativeBandAnalysis: true
    };

    // Capture the last 576 stereo pairs. Mode 1 reads R[i] and L[i+32]
    // from the start of that window for up to 240 vertices.
    const constants = `
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
`;
    const layout = `
// 240 point/midpoint pairs. Eight words for each of 64 rows and columns.
static const uint STYLE = 240;
static const uint CENTER = 241;
static const uint BINS = 242;
static const uint GRID = 64;
`;
    const meshOffset = 242 + 128 * 2;
    const mesh = `
static const uint MESH = ${meshOffset}u;
float2 WarpVertexUV(float2 uvOriginal, float2 size, float step30) {
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float2 vertexPos = float2(2.0 * uvOriginal.x - 1.0,
                              1.0 - 2.0 * uvOriginal.y);
    float mathX = 0.5 + vertexPos.x * aspect.x * 0.5;
    float mathY = 0.5 - vertexPos.y * aspect.y * 0.5;

    float zoom = 1.002 + 0.025 * (
        0.6 * sin(0.3131 * time + 2.0) +
        0.4 * sin(-0.479 * time + 4.0));
    float rotation = 0.02 * (
        0.60 * sin(0.181 * time) + 0.09 * sin(-0.279 * time));
    float zoomStep = pow(max(zoom, 0.0001), step30);
    float rotationStep = rotation * step30;

    float2 uv = float2(
        0.5 + vertexPos.x * aspect.x * 0.5 / zoomStep,
        0.5 - vertexPos.y * aspect.y * 0.5 / zoomStep);

    float warpTime = time * 1.348;
    float4 factors = float4(
        11.68 + 4.0 * cos(warpTime * 1.413 + 10.0),
         8.77 + 3.0 * cos(warpTime * 1.113 +  7.0),
        10.54 + 3.0 * cos(warpTime * 1.233 +  3.0),
        11.49 + 4.0 * cos(warpTime * 0.933 +  5.0));
    const float warpScaleInverse = 1.0 / 1.160;
    float warpAmount = 0.11951 * 0.0035 * step30;
    float uDelta = sin(warpTime * 0.333 + warpScaleInverse *
        (vertexPos.x * factors.x - vertexPos.y * factors.w));
    uDelta += cos(warpTime * 0.753 - warpScaleInverse *
        (vertexPos.x * factors.y - vertexPos.y * factors.z));
    float vDelta = cos(warpTime * 0.375 - warpScaleInverse *
        (vertexPos.x * factors.z + vertexPos.y * factors.y));
    vDelta += sin(warpTime * 0.825 + warpScaleInverse *
        (vertexPos.x * factors.x + vertexPos.y * factors.w));
    uv += warpAmount * float2(uDelta, vDelta);

    float sineRotation;
    float cosineRotation;
    sincos(rotationStep, sineRotation, cosineRotation);
    float2 centered = uv - 0.5;
    uv = float2(cosineRotation * centered.x - sineRotation * centered.y,
                sineRotation * centered.x + cosineRotation * centered.y) + 0.5;

    // The per-pixel equations reset dx/dy, then add two independent ripples
    // measured in source texels.
    float dx = (2.0 * cos(mathY * 29.37 - time * 1.9) +
                1.5 * cos(mathY * 77.55 - time * 2.1)) / size.x;
    float dy = (2.0 * cos(mathX * 33.21 - time * 1.7) +
                1.5 * cos(mathX * 78.32 - time * 2.4)) / size.y;
    uv -= float2(dx, dy) * step30;

    return 0.5 + (uv - 0.5) / aspect;
}

float3 MeshPoint(uint k, float2 size, float step30) {
    float2 uv = float2(k % 49u, k / 49u) / float2(48, 36);
    return float3(WarpVertexUV(uv, size, step30), 0);
}
`;
    const compute = constants + layout + mesh + `
Texture2D<float4> History : register(t3);
Texture2D<float> LeftPCM : register(t0);
Texture2D<float> RightPCM : register(t1);
Texture2D<float> RelativeBands : register(t2);
RWStructuredBuffer<float4> Wave : register(u0);
groupshared uint visibleWave;
groupshared float2 center;
groupshared float2 positions[240];
groupshared uint masks[1024];

float4 WaveStyle() {
    float relativeVolume = (
        RelativeBands.Load(int3(0, 0, 0)).r +
        RelativeBands.Load(int3(1, 0, 0)).r +
        RelativeBands.Load(int3(2, 0, 0)).r) * 0.333;
    float waveAlpha = saturate(
        1.193 * 1.25 * (relativeVolume - 0.97) / (1.95 - 0.97));
    if (waveAlpha < 0.004) waveAlpha = 0.0;
    // Modern DrawWave quantizes RGBA after the visibility test.
    waveAlpha = floor(waveAlpha * 255.0 + 0.5) / 255.0;
    if (waveAlpha == 0.0) return 0;

    float3 presetColor = saturate(float3(
        0.5 + 0.65 * (0.6 * sin(1.437 * time) +
                      0.4 * sin(0.970 * time)),
        0.5 + 0.65 * (0.6 * sin(1.344 * time) +
                      0.4 * sin(0.841 * time)),
        0.5 + 0.65 * (0.6 * sin(1.251 * time) +
                      0.4 * sin(1.055 * time))));
    float colorMaximum = max(max(presetColor.r, presetColor.g), presetColor.b);
    if (colorMaximum > 0.01) presetColor /= colorMaximum;
    presetColor = floor(saturate(presetColor) * 255.0 + 0.5) / 255.0;
    return float4(presetColor, waveAlpha);
}

float2 WaveCenter(float2 size) {
    float motionTime = time * 6.0;
    return size * float2(
        0.5 + 0.3 * (0.6 * sin(0.374 * motionTime) +
                     0.4 * sin(0.294 * motionTime)),
        0.5 + 0.3 * (0.6 * sin(0.393 * motionTime) +
                     0.4 * sin(0.223 * motionTime)));
}

float2 WavePoint(uint i, float2 size) {
    float left = clamp(LeftPCM.Load(int3(i+32,0,0)), -1.0, 1.0) * 1.085;
    float right = clamp(RightPCM.Load(int3(i,0,0)), -1.0, 1.0) * 1.085;
    float radius = 0.53 + 0.43 * right - 0.4;
    float angle = left * 1.57 + time * 2.3;
    float radiusPixels = 0.5 * min(size.x, size.y) * radius;
    return center + radiusPixels * float2(cos(angle), sin(angle));
}

[numthreads(256,1,1)]
void main(uint i : SV_GroupIndex) {
    // All lanes participate even when the wave is hidden.
    uint w, h;
    History.GetDimensions(w, h);
    float2 historySize = max(float2(w, h), 1.0);
    float step30 = max(frameStep * 0.5, 0.0005);
    [loop] for (uint kMesh = i; kMesh < 49u * 37u; kMesh += 256u)
        Wave[MESH + kMesh] = float4(MeshPoint(kMesh, historySize, step30), 1);

    float2 size = max(viewportSize, float2(1.0, 1.0));
    uint n = (uint)pointCount;
    uint dots = n > 32u ? min(240u,n-32u) : 0u;
    if (i == 0u) {
        float4 style = dots >= 3u ? WaveStyle() : float4(0,0,0,0);
        visibleWave = style.a > 0.0 ? 1u : 0u;
        Wave[STYLE] = style;
        center = visibleWave != 0u ? WaveCenter(size) : float2(0,0);
        Wave[CENTER] = float4(center,0,0);
    }
    GroupMemoryBarrierWithGroupSync();
    // All lanes reach each barrier, including for short or quiet input.
    bool visible = visibleWave != 0u;
    [branch] if (visible) {
        if (i < dots) positions[i] = WavePoint(i,size);
        masks[4*i] = 0; masks[4*i+1] = 0;
        masks[4*i+2] = 0; masks[4*i+3] = 0;
    }
    GroupMemoryBarrierWithGroupSync();
    if (visible && i < dots) {
        float2 a = positions[i], mid = a;
        if (i+1 < dots) {
            float2 below = positions[max(1u,i)-1];
            float2 b = positions[i+1], c = positions[min(i+2,dots-1)];
            mid = (-0.15 * below + 1.15 * a + 1.15 * b - 0.15 * c) * 0.5;
            float2 lo = min(min(a,b),mid) - 1.26;
            float2 hi = max(max(a,b),mid) + 1.26;
            uint2 first = (uint2)clamp(lo*GRID/size, 0, 63);
            uint2 last = (uint2)clamp(hi*GRID/size, 0, 63);
            uint word = i >> 5, flag = 1u << (i & 31);
            [loop] for (uint x=first.x; x<=last.x; ++x)
                InterlockedOr(masks[8*x + word], flag);
            [loop] for (uint y=first.y; y<=last.y; ++y)
                InterlockedOr(masks[8*(GRID+y) + word], flag);
        }
        Wave[i] = float4(a,mid);
    }
    GroupMemoryBarrierWithGroupSync();
    if (!visible) return;
    uint k = 4*i;
    Wave[BINS+i] = asfloat(uint4(masks[k],masks[k+1],masks[k+2],masks[k+3]));
}`;

    const tile = constants + layout + `
StructuredBuffer<float4> Wave : register(t3);
struct Tile {
    float4 position : SV_POSITION;
    nointerpolation uint4 m0 : TEXCOORD0;
    nointerpolation uint4 m1 : TEXCOORD1;
};
`;
    const vertex = tile + `
Tile main(uint id : SV_VertexID, uint instanceId : SV_InstanceID) {
    uint x = instanceId % GRID, y = instanceId / GRID;
    uint col = BINS + x*2, row = BINS + (GRID+y)*2;
    Tile t = (Tile)0;
    [branch] if (Wave[STYLE].a > 0.0) {
        t.m0 = asuint(Wave[col])   & asuint(Wave[row]);
        t.m1 = asuint(Wave[col+1]) & asuint(Wave[row+1]);
    }
    // Keep the dark diamond even when the wave is invisible. Combine both
    // layers in one source pixel, including where the two shapes intersect.
    float2 size = max(viewportSize, float2(1,1));
    float2 tileSize = size / GRID;
    float2 delta = abs((float2(x,y)+0.5)*tileSize - 0.5*size);
    float2 nearest = max(delta - 0.5*tileSize, 0.0);
    float radius = max(0.025 * min(size.x,size.y), 1.0);
    float2 uv = (float2(x,y) + float2(id&1,id>>1)) / GRID;
    t.position = float4(uv * float2(2,-2) + float2(-1,1), 0, 1);
    if (!any(t.m0|t.m1) && nearest.x + nearest.y > radius + 0.01)
        t.position = float4(2,2,0,1);
    return t;
}`;

    const pixel = tile + `
float DistanceToSegment(float2 p, float2 a, float2 b) {
    float2 ab = b - a;
    float t = saturate(dot(p - a, ab) / max(dot(ab, ab), 1e-5));
    return length(p - a - ab * t);
}

// Mode 1 takes the nearest segment at crossings. Once the core of a
// line covers the pixel, no later candidate can increase coverage.
float NearestWord(float2 p, uint bits, uint baseIndex, float nearest) {
    [loop] while (bits != 0u && nearest > 0.15) {
        uint j = baseIndex + firstbitlow(bits);
        float4 pair = Wave[j];
        float2 endPoint = Wave[j+1].xy;
        nearest = min(nearest, DistanceToSegment(p, pair.xy, pair.zw));
        nearest = min(nearest, DistanceToSegment(p, pair.zw, endPoint));
        bits &= bits-1u;
    }
    return nearest;
}

float NearestBlock(float2 p, uint4 mask, uint baseIndex, float nearest) {
    [branch] if (!any(mask) || nearest <= 0.15) return nearest;
    nearest = NearestWord(p, mask.x, baseIndex, nearest);
    nearest = NearestWord(p, mask.y, baseIndex+32u, nearest);
    nearest = NearestWord(p, mask.z, baseIndex+64u, nearest);
    return NearestWord(p, mask.w, baseIndex+96u, nearest);
}

float4 main(Tile t) : SV_Target {
    float2 size = max(viewportSize, float2(1.0, 1.0));
    float2 p = t.position.xy;
    float3 additiveWave = 0;
    [branch] if (any(t.m0|t.m1) &&
                 length(p - Wave[CENTER].xy) <= 0.31 * min(size.x,size.y)) {
        float nearest = NearestBlock(p, t.m0, 0u, 1.25);
        nearest = NearestBlock(p, t.m1, 128u, nearest);
        float coverage = 1.0 - smoothstep(0.15, 1.25, nearest);
        float4 style = Wave[STYLE];
        additiveWave = style.rgb * coverage * style.a * (frameStep * 0.5);
    }

    // DrawSprites applies bDarkenCenter after the additive waveform. The
    // triangle fan forms a small diamond with 3/32 opacity at its center.
    float radiusPixels = 0.025 * min(size.x, size.y);
    float diamond = saturate(1.0 -
        (abs(p.x - 0.5 * size.x) + abs(p.y - 0.5 * size.y)) /
        max(radiusPixels, 1.0));
    float darkAlpha30 = diamond * (3.0 / 32.0);
    float darkAlpha = darkAlpha30; // Fast path at the 30-Hz reference.
    [branch]
    if (darkAlpha30 > 0.0 && frameStep < 2.0)
        darkAlpha = 1.0 - pow(saturate(1.0 - darkAlpha30), frameStep * 0.5);

    // One source-over operation now reproduces additiveWave followed by the
    // black dark-center overlay: C + history*(1-A).
    return float4(additiveWave * (1.0 - darkAlpha), darkAlpha);
}`;

    const warpShader = `
Texture2D Previous : register(t0);
SamplerState PreviousSampler : register(s0);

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

float3 HistoryWrap(float2 uv) {
    return Previous.SampleLevel(PreviousSampler, frac(uv), 0.0).rgb;
}

` + mesh + `
StructuredBuffer<float4> Wave : register(t3);

float3 MeshAt(uint k, float2 size, float step30) {
    float4 p = Wave[MESH + k];
    // JSplitter skips compute during PCM gaps. Keep the warp moving.
    [branch] if (p.w == 0.0) return MeshPoint(k, size, step30);
    return p.xyz;
}

float3 MeshUV(float2 uv, float2 size, float step30) {
    float2 scaled = saturate(uv) * float2(48, 36);
    float2 cell = min(floor(scaled), float2(47, 35));
    float2 f = scaled - cell;
    uint v = (uint)cell.x + (uint)cell.y * 49u;
    bool lower = f.x + f.y <= 1.0;
    float3 w = lower ? float3(1.0 - f.x - f.y, f.x, f.y)
                     : float3(1.0 - f.y, 1.0 - f.x, f.x + f.y - 1.0);
    float3 a = MeshAt(lower ? v : v+1u, size, step30);
    float3 b = MeshAt(lower ? v+1u : v+49u, size, step30);
    float3 c = MeshAt(lower ? v+49u : v+50u, size, step30);
    return w.x * a + w.y * b + w.z * c;
}

float4 main(VS_OUTPUT input) : SV_Target {
    float2 size = max(viewportSize, float2(1.0, 1.0));
    float step30 = max(frameStep * 0.5, 0.0005);
    float2 uvOriginal = input.sceneSpacePos.xy / size;
    float2 texelUv = input.texelSpacePos.xy;
    float2 meshUv = MeshUV(uvOriginal, size, step30).xy;
    float2 uv = texelUv + (meshUv - uvOriginal);

    // The custom warp offsets the mesh result with two high-frequency cosine
    // fields. sampler_fw_main and GetPixel are both bilinear-wrap here.
    const float frequencyScale = 1.12;
    float2 dxy;
    dxy.x = cos(texelUv.y * 138.0 * frequencyScale - time) +
            cos(texelUv.y * 368.0 * frequencyScale - time * 5.0);
    dxy.y = cos(texelUv.x * 138.0 * frequencyScale - time) +
            cos(texelUv.x * 368.0 * frequencyScale - time * 5.0) + 0.15;
    float2 shiftedUv = uv + dxy / size * step30;

    float3 warped = HistoryWrap(shiftedUv);
    // Keep the mesh moving at display rate. Fade in the retained detail
    // after the maximum so fractional steps do not brighten the trails twice.
    float3 original = HistoryWrap(texelUv) * 0.8;
    float3 target = saturate(max(warped, original) - 0.004);
    return float4(lerp(target, warped, 1.0 - step30), 1.0);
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
    c*=.75+.25*saturate(5.0*sqrt(max(0.0,min(margin.x,margin.y))));
    return float4(c,1);
}`;

    const compShader = image + `
Texture2D<float4> Blur1 : register(t4);
float4 main(PSInput input) : SV_Target {
    float2 uv = input.tex.xy;
    float3 glow = Blur1.SampleLevel(LinearFilter, uv, 0).rgb;
    float3 result = Tap(uv) * 0.8 + glow * 0.7;
    return float4(saturate(result), 1.0);
}`;

    // Return the source settings and the ordinary CreateAsync renderer.
    return {
        name: "0110",
        sourceId: 5, // VisSourceType.Vectorscope
        source,
        updateIntervalMs,
        renderer: {
            compute: { shader: compute, count: meshOffset + 49 * 37, groups: 1 },
            geometry: [{
                vertex, pixel, topology: 'triangle-strip', vertexCount: 4, instanceCount: 64 * 64
            }],
            feedback: warpShader,
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            passes: [
                { shader: horizontal, input: "warp", scale: .5 },
                { shader: vertical, input: 0, scale: .25 }
            ],
            post: { shader: compShader, inputs: [1] }
        }
    };
};
