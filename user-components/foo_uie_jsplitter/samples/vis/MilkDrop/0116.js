// MilkDrop 0116 — twin diagonal waveforms through a checker-warped field
//
// The preset has no custom waves or shapes. Its visible layers are:
//   geometry - the additive built-in mode-7 left/right waveform pair;
//   feedback - the 48x36 mesh transform and alternating-pixel custom warp;
//   post     - the absolute difference between the frame and Blur1.
// Save one full checker warp and wave every 1/30 second. Faster draws
// preview a fraction of that step from the last saved frame. They keep
// the full checker footprint and never feed their rounding back into history.

// Loaded by Shader - MilkDrop ALL.js. The factory has no panel/timer side effects.
MilkDropPresets["0116"] = function (TARGET_FPS) {

    const updateIntervalMs = 17; // Audio analysis interval, independent of render FPS.

    const source = {
        leftChannel: 0,
        rightChannel: 1,
        durationMs: 40,
        points: 576,
        relativeBandAnalysis: false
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
// Interleave left and right in the original accumulation order. Entry 2*j+c
// stores the point and midpoint, and the next endpoint is two entries ahead.
static const uint STYLE = 480;
static const uint BINS = 481;
static const uint GRID = 64;
`;
    const meshOffset = 481 + 128 * 4;
    const mesh = `
static const uint MESH = ${meshOffset}u;
float2 WarpVertexUV(float2 uvOriginal, float2 aspect) {
    float2 vertexPos = float2(2.0 * uvOriginal.x - 1.0,
                              1.0 - 2.0 * uvOriginal.y);

    const float zoomStep = 0.970;
    float2 uv = float2(
        0.5 + vertexPos.x * aspect.x * 0.5 / zoomStep,
        0.5 - vertexPos.y * aspect.y * 0.5 / zoomStep);

    float warpTime = time * 0.556;
    float4 factors = float4(
        11.68 + 4.0 * cos(warpTime * 1.413 + 10.0),
         8.77 + 3.0 * cos(warpTime * 1.113 +  7.0),
        10.54 + 3.0 * cos(warpTime * 1.233 +  3.0),
        11.49 + 4.0 * cos(warpTime * 0.933 +  5.0));
    const float warpScaleInverse = 1.0 / 0.451;
    float warpAmount = 2.37248 * 0.0035;
    float uDelta = sin(warpTime * 0.333 + warpScaleInverse *
        (vertexPos.x * factors.x - vertexPos.y * factors.w));
    uDelta += cos(warpTime * 0.753 - warpScaleInverse *
        (vertexPos.x * factors.y - vertexPos.y * factors.z));
    float vDelta = cos(warpTime * 0.375 - warpScaleInverse *
        (vertexPos.x * factors.z + vertexPos.y * factors.y));
    vDelta += sin(warpTime * 0.825 + warpScaleInverse *
        (vertexPos.x * factors.x + vertexPos.y * factors.w));
    uv += warpAmount * float2(uDelta, vDelta);

    float rotation = -0.020 + 0.020 * (
        0.60 * sin(0.381 * time) + 0.40 * sin(0.579 * time));
    float2 rotationCenter = float2(
        0.500 + 0.110 * (0.60 * sin(0.374 * time) +
                         0.40 * sin(0.294 * time)),
        0.500 + 0.110 * (0.60 * sin(0.393 * time) +
                         0.40 * sin(0.223 * time)));
    float sineRotation;
    float cosineRotation;
    sincos(rotation, sineRotation, cosineRotation);
    float2 centered = uv - rotationCenter;
    uv = float2(cosineRotation * centered.x - sineRotation * centered.y,
                sineRotation * centered.x + cosineRotation * centered.y) +
         rotationCenter;

    return 0.5 + (uv - 0.5) / aspect;
}

float RadiusAtMeshVertex(float2 uv, float2 aspect) {
    float2 vertex = float2(2.0 * uv.x - 1.0, 1.0 - 2.0 * uv.y);
    return length(vertex * aspect);
}

float3 MeshPoint(uint k, float2 size, float step30) {
    float2 uv = float2(k % 49u, k / 49u) / float2(48, 36);
    float2 aspect = min(float2(1,1), float2(size.x/size.y, size.y/size.x));
    return float3(WarpVertexUV(uv, aspect), RadiusAtMeshVertex(uv, aspect));
}
`;
    const compute = constants + layout + mesh + `
Texture2D<float4> History : register(t3);
Texture2D<float> LeftPCM : register(t0);
Texture2D<float> RightPCM : register(t1);
RWStructuredBuffer<float4> Wave : register(u0);
// At most (576 + 240) / 2 samples contribute. Both channels share one scan.
groupshared float2 pcm[408];
groupshared float2 positions[480];
groupshared uint masks[2048];

float2 ToPixels(float2 nativePoint, float2 size) {
    // DrawWave negates native Y immediately before submitting its vertices.
    return float2((nativePoint.x + 1.0) * 0.5 * size.x,
                  (1.0 - nativePoint.y) * 0.5 * size.y);
}

void WavePoints(int vertex, float2 amplitudes, float2 edgeStart,
                float2 lineStep, float2 perpendicular, float2 size,
                out float2 leftPoint, out float2 rightPoint) {
    float2 base = edgeStart + lineStep * vertex;
    // wave_y=.45 becomes a channel separation of wave_y squared.
    const float separation = 0.2025;
    leftPoint = ToPixels(base + perpendicular *
        (0.25 * amplitudes.x + separation), size);
    rightPoint = ToPixels(base + perpendicular *
        (0.25 * amplitudes.y - separation), size);
}

float3 WaveColor() {
    float3 presetColor = saturate(float3(
        0.860 + 0.200 * (0.60 * sin(1.517 * time) +
                         0.40 * sin(1.580 * time)),
        0.610 + 0.200 * (0.60 * sin(1.088 * time) +
                         0.40 * sin(1.076 * time)),
        0.290 + 0.200 * (0.60 * sin(1.037 * time) +
                         0.40 * sin(0.922 * time))));
    float colorMaximum = max(max(presetColor.r, presetColor.g), presetColor.b);
    if (colorMaximum > 0.01) presetColor /= colorMaximum;
    // Modern DrawWave rounds vertex RGB to UNORM8 after normalization.
    presetColor = floor(saturate(presetColor) * 255.0 + 0.5) / 255.0;

    return presetColor;
}

[numthreads(512,1,1)]
void main(uint i : SV_GroupIndex) {
    // All lanes participate even when the wave is hidden.
    uint w, h;
    History.GetDimensions(w, h);
    float2 historySize = max(float2(w, h), 1.0);
    float step30 = max(frameStep * 0.5, 0.0005);
    [loop] for (uint kMesh = i; kMesh < 49u * 37u; kMesh += 512u)
        Wave[MESH + kMesh] = float4(MeshPoint(kMesh, historySize, step30), 1);

    // JSplitter clears the tile masks before dispatch. During previews
    // the checker warp carries the saved strips without adding new PCM.
    if (frameStep < 2.0) return;

    float2 size = max(viewportSize, float2(1.0, 1.0));
    uint usable = min((uint)pointCount, 576u);
    uint dots = min(240u, min(usable, (uint)(size.x / 3.0)));
    uint offset = (usable - dots) / 2u;
    uint endSample = offset + dots;
    if (i < endSample) {
        pcm[i] = clamp(float2(LeftPCM.Load(int3(i,0,0)),
                              RightPCM.Load(int3(i,0,0))), -1.0, 1.0) * 1.372;
    }
    masks[i*4] = 0; masks[i*4+1] = 0; masks[i*4+2] = 0; masks[i*4+3] = 0;
    GroupMemoryBarrierWithGroupSync();

    // Retain the filter state accumulated BEFORE the visible window.
    // Evaluate the recurrence in order, stopping at the final visible sample.
    if (i == 0u) {
        Wave[STYLE] = float4(WaveColor(), (float)dots);
        if (dots >= 3u) {
            const float smoothing = 0.171;
            float2 filtered = pcm[0];
            [loop] for (uint j=1u; j<endSample; ++j) {
                filtered = pcm[j] * (1.0 - smoothing) + filtered * smoothing;
                if (j >= offset) pcm[j] = filtered;
            }
        }
    }
    GroupMemoryBarrierWithGroupSync();

    // Mode 7 first clips an angle-adjustable six-unit line to +/-1.1. Since
    // wave_x=.5 places it at the origin, the two clipped ends are symmetric.
    const float angle = -0.2512; // 1.57 * fWaveParam (-.160)
    float2 direction = float2(cos(angle), sin(angle));
    float halfLength = min(1.1 / max(abs(direction.x), 1e-5),
                           1.1 / max(abs(direction.y), 1e-5));
    float2 edgeStart = -direction * halfLength;
    float2 edgeEnd = direction * halfLength;
    float2 lineStep = (edgeEnd - edgeStart) / max(1u, dots);
    float lineAngle = atan2(lineStep.y, lineStep.x);
    float2 perpendicular = float2(cos(lineAngle + 1.57),
                                  sin(lineAngle + 1.57));

    if (i < dots) {
        float2 left, right;
        WavePoints((int)i, pcm[offset+i], edgeStart, lineStep, perpendicular, size,
                   left, right);
        positions[2*i] = left;
        positions[2*i+1] = right;
    }
    GroupMemoryBarrierWithGroupSync();

    if (dots >= 3u && i < 2*dots) {
        float2 a = positions[i], mid = a;
        if (i+2 < 2*dots) {
            // Clamp at the ends without crossing from one channel to the other.
            float2 below = positions[i >= 2u ? i-2u : i];
            float2 b = positions[i+2];
            float2 c = positions[i+4 < 2*dots ? i+4 : i+2];
            mid = (-0.15 * below + 1.15 * a + 1.15 * b - 0.15 * c) * 0.5;
            // Cover both halves and the 1.25 px antialiasing fringe.
            float2 lo = min(min(a,b),mid) - 1.26;
            float2 hi = max(max(a,b),mid) + 1.26;
            uint2 first = (uint2)clamp(lo*GRID/size, 0, 63);
            uint2 last = (uint2)clamp(hi*GRID/size, 0, 63);
            uint word = i >> 5, flag = 1u << (i & 31);
            [loop] for (uint x=first.x; x<=last.x; ++x)
                InterlockedOr(masks[16*x + word], flag);
            [loop] for (uint y=first.y; y<=last.y; ++y)
                InterlockedOr(masks[16*(GRID+y) + word], flag);
        }
        Wave[i] = float4(a,mid);
    }
    GroupMemoryBarrierWithGroupSync();
    uint k = 4*i;
    Wave[BINS+i] = asfloat(uint4(masks[k],masks[k+1],masks[k+2],masks[k+3]));
}`;

    const tile = layout + `
StructuredBuffer<float4> Wave : register(t3);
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
    t.m0 = asuint(Wave[col])   & asuint(Wave[row]);
    t.m1 = asuint(Wave[col+1]) & asuint(Wave[row+1]);
    t.m2 = asuint(Wave[col+2]) & asuint(Wave[row+2]);
    t.m3 = asuint(Wave[col+3]) & asuint(Wave[row+3]);
    float2 uv = (float2(x,y) + float2(id&1,id>>1)) / GRID;
    t.position = float4(uv * float2(2,-2) + float2(-1,1), 0, 1);
    if (!any(t.m0|t.m1|t.m2|t.m3))
        t.position = float4(2,2,0,1);
    return t;
}`;

    const pixel = constants + tile + `
float DistanceToSegment(float2 p, float2 a, float2 b) {
    float2 ab = b - a;
    float t = saturate(dot(p - a, ab) / max(dot(ab, ab), 1e-5));
    return length(p - a - ab * t);
}

// Contributions are additive. Visit every candidate in increasing order,
// even after coverage reaches one so faint crossings retain their brightness.
float AddWord(float2 p, uint bits, uint baseIndex, float coverage) {
    [loop] while (bits != 0u) {
        uint j = baseIndex + firstbitlow(bits);
        float4 pair = Wave[j];
        float2 endPoint = Wave[j+2].xy;
        coverage += 1.0 - smoothstep(0.15, 1.25, DistanceToSegment(p, pair.xy, pair.zw));
        coverage += 1.0 - smoothstep(0.15, 1.25, DistanceToSegment(p, pair.zw, endPoint));
        bits &= bits-1u;
    }
    return coverage;
}

float AddBlock(float2 p, uint4 mask, uint baseIndex, float coverage) {
    [branch] if (!any(mask)) return coverage;
    coverage = AddWord(p, mask.x, baseIndex, coverage);
    coverage = AddWord(p, mask.y, baseIndex+32u, coverage);
    coverage = AddWord(p, mask.z, baseIndex+64u, coverage);
    return AddWord(p, mask.w, baseIndex+96u, coverage);
}

float4 main(Tile t) : SV_Target {
    float2 p = t.position.xy;
    float coverage = AddBlock(p,t.m0,0u,0.0);
    coverage = AddBlock(p,t.m1,128u,coverage);
    coverage = AddBlock(p,t.m2,256u,coverage);
    coverage = AddBlock(p,t.m3,384u,coverage);
    if (coverage == 0.0) return 0;
    float3 presetColor = Wave[STYLE].rgb;
    // Mode 7 uses alpha 1 without volume modulation and additive blending.
    float3 additiveWave = presetColor.rgb * coverage *
                          (frameStep * 0.5);
    return float4(additiveWave, 0.0);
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
    // Preserve the full reference footprint on both checker branches.
    // Only the preview mixes the full warp with the last saved frame.
    float3 mapped = MeshUV(uvOriginal, size, step30);
    float radius = mapped.z;
    float2 meshUv = mapped.xy;
    float2 uv = texelUv + (meshUv - uvOriginal);

    // The custom warp replaces the mesh coordinate on alternating pixels with
    // a .91 center zoom. uv_orig includes MilkDrop's texel alignment.
    const float customZoom = 0.91;
    float2 uv2 = (texelUv - 0.5) * customZoom + 0.5;
    float2 pix = texelUv * size;
    float evenOdd = saturate(2.0 * frac(
        (pix.x + pix.y) * 0.5 + 0.25));
    uv = lerp(uv, uv2, evenOdd);

    float retention30 = 0.8 + 0.17 * saturate(radius * 5.0);
    float3 result = HistoryWrap(uv) * retention30;
    [branch] if (step30 < 1.0)
        result = lerp(HistoryWrap(texelUv), result, step30);
    return float4(saturate(result), 1.0);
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
    float3 result = abs(Tap(uv) - glow) * 3.80;
    return float4(saturate(result), 1.0);
}`;

    // Return the source settings and the ordinary CreateAsync renderer.
    return {
        name: "0116",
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
