// MilkDrop 0132 — thick Mode 5 stereo dots and blue motion vectors.
// Insert the lattice before bilinear history filtering. Save full-strength
// dots at 30 Hz and animate the trails between saved frames.

MilkDropPresets["0132"] = function (TARGET_FPS) {
    const updateIntervalMs = 17; // Audio analysis interval, independent of render FPS.

    const source = {
        leftChannel: 0,
        rightChannel: 1,
        durationMs: 40,
        points: 576,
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
// One entry per Mode 5 vertex, with its smoothed midpoint in zw.
static const uint STYLE = 480;
static const uint BINS = 481;
static const uint GRID = 64;
`;
    const lattice = `
float SegmentDistance(float2 p, float2 a, float2 b) {
    float2 ab = b - a;
    float along = saturate(dot(p - a, ab) / max(dot(ab, ab), 1e-5));
    return length(p - a - ab * along);
}

float MotionVectorCoverage(float2 pixelCenter, float2 size) {
    // nMotionVectorsX/Y are exactly 64/48. With zero fractional counts and
    // zero offsets, the final column/row fail the source's <.9999 test.
    const float xDenominator = 63.25;
    const float yDenominator = 47.25;
    float xIndex = round(pixelCenter.x / size.x * xDenominator - 0.25);
    float yIndex = round(pixelCenter.y / size.y * yDenominator - 0.25);
    if (xIndex < 0.0 || xIndex > 62.0 ||
        yIndex < 0.0 || yIndex > 46.0)
        return 0.0;

    float2 start = float2(
        (xIndex + 0.25) / xDenominator * size.x,
        (yIndex + 0.25) / yDenominator * size.y);
    // mv_l=0 collapses the propagated displacement. DrawMotionVectors then
    // substitutes its minimum length: +1/textureWidth in both clip axes.
    float2 end = start + float2(1.0, size.y / size.x);
    return SegmentDistance(pixelCenter, start, end) <= 0.55 ? 1.0 : 0.0;
}
`;
    const meshOffset = 993;
    const meshShader = `
static const uint MESH = ${meshOffset}u;
float2 WarpVertexUV(float2 uvOriginal, float2 size) {
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float2 vertexPos = float2(2.0 * uvOriginal.x - 1.0,
                              1.0 - 2.0 * uvOriginal.y);
    float zoomStep = 0.99990;

    float2 uv = float2(
        0.5 + vertexPos.x * aspect.x * 0.5 / zoomStep,
        0.5 - vertexPos.y * aspect.y * 0.5 / zoomStep);

    float warpTime = time;
    float4 factors = float4(
        11.68 + 4.0 * cos(warpTime * 1.413 + 10.0),
         8.77 + 3.0 * cos(warpTime * 1.113 +  7.0),
        10.54 + 3.0 * cos(warpTime * 1.233 +  3.0),
        11.49 + 4.0 * cos(warpTime * 0.933 +  5.0));
    const float warpScaleInverse = 1.0;
    float warpAmount = 0.01000 * 0.0035;
    float uDelta = sin(warpTime * 0.333 + warpScaleInverse *
        (vertexPos.x * factors.x - vertexPos.y * factors.w));
    uDelta += cos(warpTime * 0.753 - warpScaleInverse *
        (vertexPos.x * factors.y - vertexPos.y * factors.z));
    float vDelta = cos(warpTime * 0.375 - warpScaleInverse *
        (vertexPos.x * factors.z + vertexPos.y * factors.y));
    vDelta += sin(warpTime * 0.825 + warpScaleInverse *
        (vertexPos.x * factors.x + vertexPos.y * factors.w));
    uv += warpAmount * float2(uDelta, vDelta);

    return 0.5 + (uv - 0.5) / aspect;
}


float2 GridPoint(uint k, float2 size, float step30) {
    float2 uv = float2(k % 49u, k / 49u) / float2(48, 36);
    return WarpVertexUV(uv,size);
}
`;
    const compute = constants + layout + `
Texture2D<float4> Previous : register(t3);
Texture2D<float> LeftPCM : register(t0);
Texture2D<float> RightPCM : register(t1);
Texture2D<float> RelativeBands : register(t2);
RWStructuredBuffer<float4> Wave : register(u0);
groupshared float2 pcm[512];
groupshared float2 positions[480];
groupshared uint masks[2048];
groupshared float alpha;

float2 WavePoint(float left, float leftAhead, float right,
                 float rightAhead, float2 size, float2 rotation) {
    float x = right * leftAhead + left * rightAhead;
    float y = right * right - leftAhead * leftAhead;
    float2 rotated = float2(
        x * rotation.x - y * rotation.y,
        x * rotation.y + y * rotation.x);
    return 0.5 * size + 0.5 * min(size.x, size.y)
        * float2(rotated.x, -rotated.y);
}

float2 SmoothPoint(float2 below, float2 current,
                   float2 above, float2 above2) {
    return (-0.15 * below + 1.15 * current +
            1.15 * above - 0.15 * above2) * 0.5;
}

float4 DotStyle(float2 size) {
    float3 presetColor = float3(0.7, 0.3, 0.0);
    float colorMaximum = max(max(presetColor.r, presetColor.g), presetColor.b);
    if (colorMaximum > 0.01) presetColor /= colorMaximum;

    float relativeVolume = (
        RelativeBands.Load(int3(0, 0, 0)).r +
        RelativeBands.Load(int3(1, 0, 0)).r +
        RelativeBands.Load(int3(2, 0, 0)).r) * 0.333;
    // MilkDrop's mode-5 switch attenuates only these four exact legacy
    // texture widths. Auto-exact textures of any other width retain 1.0.
    float textureAlpha = 1.0;
    if (abs(size.x - 256.0) < 0.5) textureAlpha = 0.07;
    else if (abs(size.x - 512.0) < 0.5) textureAlpha = 0.09;
    else if (abs(size.x - 1024.0) < 0.5) textureAlpha = 0.11;
    else if (abs(size.x - 2048.0) < 0.5) textureAlpha = 0.13;
    float waveAlpha = saturate(
        textureAlpha * (relativeVolume - 0.750) / (0.950 - 0.750));
    if (waveAlpha < 0.004) waveAlpha = 0.0;
    // Modern DrawWave rounds the vertex's RGBA after the visibility test.
    waveAlpha = floor(waveAlpha * 255.0 + 0.5) / 255.0;
    presetColor = floor(saturate(presetColor) * 255.0 + 0.5) / 255.0;

    return float4(presetColor, waveAlpha);
}

// Each bit covers one pair. Mark the two dot footprints independently,
// never the empty space along the chord between them.
void MarkDot(float2 p, uint i, float2 size) {
    float extent = size.x >= 512.0 ? 1.0 : 0.0;
    if (any(p < -0.06 - extent) || any(p > size + 0.06)) return;
    uint2 lo = (uint2)clamp((p - 0.56) * GRID / size, 0, 63);
    uint2 hi = (uint2)clamp((p + 0.56 + extent) * GRID / size, 0, 63);
    uint word = i >> 5, flag = 1u << (i & 31u);
    [loop] for (uint x=lo.x; x<=hi.x; ++x)
        InterlockedOr(masks[16*x + word], flag);
    [loop] for (uint y=lo.y; y<=hi.y; ++y)
        InterlockedOr(masks[16*(GRID+y) + word], flag);
}

` + meshShader + `
[numthreads(512,1,1)]
void main(uint i : SV_GroupIndex) {
    uint gridW, gridH;
    Previous.GetDimensions(gridW,gridH);
    float2 gridSize = max(float2(gridW,gridH),1.0);
    [loop] for(uint gIndex=i; gIndex<49u*37u; gIndex+=512u)
        Wave[MESH+gIndex] = float4(GridPoint(gIndex,gridSize,max(frameStep*.5,.0001)),0,1);

    // Dispatch starts with a cleared UAV. Empty masks suppress the geometry.
    if (frameStep < 2.0 || pointCount < 35.0) return;
    float2 size = max(viewportSize, float2(1,1));
    uint n = min(480u, (uint)pointCount - 32u);
    if (i == 0u) {
        float4 style = DotStyle(size);
        Wave[STYLE] = style;
        alpha = style.a;
    }

    // The vectorscope supplies the newest 576 samples. Mode 5 uses the
    // first 480 of these and their partners 32 samples ahead.
    if (i < n + 32u) {
        pcm[i] = clamp(float2(LeftPCM.Load(int3(i,0,0)).r,
                              RightPCM.Load(int3(i,0,0)).r), -1.0, 1.0) * 1.462;
    }
    masks[4*i]=0; masks[4*i+1]=0; masks[4*i+2]=0; masks[4*i+3]=0;
    GroupMemoryBarrierWithGroupSync();

    if (i == 0u && alpha > 0.0) {
        const float smoothing = 0.75;
        float2 filtered = pcm[0];
        [loop] for (uint j=1u; j<n+32u; ++j) {
            filtered = pcm[j] * (1.0 - smoothing) + filtered * smoothing;
            pcm[j] = filtered;
        }
    }
    GroupMemoryBarrierWithGroupSync();

    if (i < n && alpha > 0.0) {
        float sn, cs;
        sincos(time * 0.3, sn, cs);
        float2 a = pcm[i], b = pcm[i+32];
        positions[i] = WavePoint(a.x,b.x,a.y,b.y,size,float2(cs,sn));
    }
    GroupMemoryBarrierWithGroupSync();

    if (i < n && alpha > 0.0) {
        float2 p = positions[i];
        float2 mid = float2(-2.0,-2.0); // Last vertex has no midpoint.
        MarkDot(p,i,size);
        if (i+1u < n) {
            mid = SmoothPoint(positions[i==0u ? 0u : i-1u],p,
                              positions[i+1u],positions[min(i+2u,n-1u)]);
            MarkDot(mid,i,size);
        }
        Wave[i] = float4(p,mid);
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
float DotCoverage(float2 p, float2 dotPosition, float2 size) {
    float coverage = all(abs(p - dotPosition) <= 0.55) ? 1.0 : 0.0;
    if (size.x >= 512.0) {
        coverage += all(abs(p - (dotPosition + float2(1.0, 0.0))) <= 0.55)
            ? 1.0 : 0.0;
        coverage += all(abs(p - (dotPosition + float2(1.0, 1.0))) <= 0.55)
            ? 1.0 : 0.0;
        coverage += all(abs(p - (dotPosition + float2(0.0, 1.0))) <= 0.55)
            ? 1.0 : 0.0;
    }
    return coverage;
}
// Count overlaps before blending, preserving the original additive sum
// and the 0.55 px half-width even when many dots share one pixel.
uint CountWord(float2 p, uint bits, uint baseIndex) {
    uint count = 0u;
    [loop] while (bits != 0u) {
        uint j = baseIndex + firstbitlow(bits);
        float4 pair = Wave[j];
        count += (uint)DotCoverage(p,pair.xy,viewportSize);
        count += (uint)DotCoverage(p,pair.zw,viewportSize);
        bits &= bits - 1u;
    }
    return count;
}
uint CountBlock(float2 p, uint4 mask, uint baseIndex) {
    [branch] if (!any(mask)) return 0u;
    return CountWord(p,mask.x,baseIndex) + CountWord(p,mask.y,baseIndex+32u)
         + CountWord(p,mask.z,baseIndex+64u) + CountWord(p,mask.w,baseIndex+96u);
}
float4 main(Tile t) : SV_Target {
    float2 p = t.position.xy;
    uint count = CountBlock(p,t.m0,0u) + CountBlock(p,t.m1,128u)
               + CountBlock(p,t.m2,256u) + CountBlock(p,t.m3,384u);
    float4 style = Wave[STYLE];
    return float4(style.rgb * float(count) * style.a, 0.0);
}`;

    // Keep the visible frame clean. Save a separate copy with the vectors
    // for the following warp. Alpha stores the exact binary coverage.
    const fieldShader = lattice + `
Texture2D<float4> Frame : register(t0);
cbuffer ImageConstants : register(b0) {
    float2 viewportSize;
    float time;
    float frameStep;
};
float4 main(float4 pos : SV_POSITION) : SV_Target {
    float mask = MotionVectorCoverage(pos.xy,viewportSize);
    float3 rgb = Frame.Load(int3(int2(pos.xy),0)).rgb;
    return float4(lerp(rgb,float3(.2,.3,1.0),mask),mask);
}`;
    const warpShader = `
Texture2D<float4> Prepared : register(t4);
SamplerState LinearFilter : register(s0);
StructuredBuffer<float4> Wave : register(t3);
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

int WrapIndex(int value, int size) {
    if (value < 0) return value + size;
    if (value >= size) return value - size;
    return value;
}

float3 HistoryTexel(int2 pixel, int2 dimensions) {
    pixel.x = WrapIndex(pixel.x, dimensions.x);
    pixel.y = WrapIndex(pixel.y, dimensions.y);
    float3 history = Previous.Load(int3(pixel, 0)).rgb;
    float coverage = Prepared.Load(int3(pixel,0)).a;
    return lerp(history, float3(0.2,0.3,1.0),coverage);
}

float3 HistoryWrap(float2 uv, float2 size) {
    int2 dimensions = max(int2(size), int2(1, 1));
    float2 texel = frac(uv) * size - 0.5;
    int2 base = int2(floor(texel));
    float2 fraction = frac(texel);
    float3 top = lerp(HistoryTexel(base, dimensions),
                      HistoryTexel(base + int2(1, 0), dimensions),
                      fraction.x);
    float3 bottom = lerp(HistoryTexel(base + int2(0, 1), dimensions),
                         HistoryTexel(base + int2(1, 1), dimensions),
                         fraction.x);
    return lerp(top, bottom, fraction.y);
}

` + meshShader + `

float2 MeshAt(uint v, float2 size, float step30) {
    float4 data = Wave[MESH+v];
    [branch] if (data.w == 0.0) return GridPoint(v,size,step30);
    return data.xy;
}
float2 MeshUV(float2 uv, float2 size, float step30) {
    float2 scaled = saturate(uv) * float2(48,36);
    float2 cell = min(floor(scaled),float2(47,35));
    float2 f = scaled - cell;
    uint v = (uint)cell.x + (uint)cell.y * 49u;
    bool lower = f.x + f.y <= 1.0;
    float3 w = lower ? float3(1.0-f.x-f.y,f.x,f.y)
                     : float3(1.0-f.y,1.0-f.x,f.x+f.y-1.0);
    float2 a = MeshAt(lower ? v : v+1u,size,step30);
    float2 b = MeshAt(lower ? v+1u : v+49u,size,step30);
    float2 c = MeshAt(lower ? v+49u : v+50u,size,step30);
    return w.x*a + w.y*b + w.z*c;
}
float4 main(VS_OUTPUT input) : SV_Target {
    float2 size = max(viewportSize, float2(1.0, 1.0));
    float2 uvOriginal = input.sceneSpacePos.xy / size;
    float2 texelUv = input.texelSpacePos.xy;
    float2 uv = texelUv + (MeshUV(uvOriginal,size,1.0) - uvOriginal);
    float2 delta = uv - texelUv;
    float len = length(delta);
    float2 v = len > 1e-8 ? (delta / len) / size : 0.0;

    // Keep the full five samples on every draw. Only saved steps feed
    // back into the nonlinear maximum, so previews need no dithering.
    float2 p = frac(uv)*size;
    float3 result = 0.0;
    // Leave 3 pixels for the longest ray and 0.5 for its bilinear footprint.
    // At a seam, wrap the four texels individually as in 0.7.823.
    [branch] if (all(min(p,size-p)>3.52)) {
        result = Prepared.SampleLevel(LinearFilter,frac(uv),0).rgb;
        result = max(result,Prepared.SampleLevel(LinearFilter,frac(uv-v),0).rgb*.90);
        result = max(result,Prepared.SampleLevel(LinearFilter,frac(uv+v),0).rgb*.97);
        result = max(result,Prepared.SampleLevel(LinearFilter,frac(uv+2.0*v),0).rgb*.97);
        result = max(result,Prepared.SampleLevel(LinearFilter,frac(uv+3.0*v),0).rgb*.90);
    } else {
        [loop] for (int tap = -1; tap <= 3; ++tap) {
            float weight = tap == 0 ? 1.0 : (tap == -1 || tap == 3 ? 0.90 : 0.97);
            result = max(result, HistoryWrap(uv + float(tap)*v,size) * weight);
        }
    }
    result *= 0.92;
    if (frameStep < 2.0)
        result = lerp(Previous.Load(int3(int2(input.clipSpacePos.xy),0)).rgb,
                      result, frameStep * 0.5);
    return float4(saturate(result),1.0);
}`;

    const compShader = `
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
    float3 result = Frame.SampleLevel(
        Filter, saturate(input.texelSpacePos.xy), 0.0).rgb;
    return float4(saturate(result * 1.7), 1.0);
}`;

    return {
        name: "0132",
        sourceId: 5, // VisSourceType.Vectorscope
        source,
        updateIntervalMs,
        renderer: {
            compute: { shader: compute, count: meshOffset + 49 * 37, groups: 1 },
            geometry: [{
                vertex, pixel, topology: 'triangle-strip', vertexCount: 4, instanceCount: 64 * 64
            }],
            passes: [{ shader: fieldShader, input: "frame" }],
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            feedback: { shader: warpShader, inputs: [0] },
            post: compShader
        }
    };
};
