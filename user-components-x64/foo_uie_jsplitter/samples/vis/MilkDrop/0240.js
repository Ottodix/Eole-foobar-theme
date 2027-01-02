// MilkDrop 0240 — colour-age transfer and diffusion dithering.
// Mode 7 has no PCM smoothing. Build both strips once from the centred
// window and draw their additive contributions over the warped history.
// Save at 30 Hz. Preview draws never feed noise or colour back into history.
MilkDropPresets["0240"] = function (TARGET_FPS) {
    const source = {
        leftChannel: 0, rightChannel: 1, durationMs: 40,
        points: 576, relativeBandAnalysis: true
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
    const meshShader = `
static const uint MESH = ${meshOffset}u;
float2 WarpVertex(float2 original, float2 size, float step30,
                  float2 center, float zoom30, float rotation30,
                  float2 translation30) {
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    // Modern MilkDrop first enters its aspect-corrected mesh space. Zoom is
    // centred on .5; only stretch and rotation use the preset cx/cy.
    float2 vertex = float2(2.0 * original.x - 1.0,
                           1.0 - 2.0 * original.y);
    float radius = length(vertex * aspect);
    float exponent = pow(2.00676, radius * 2.0 - 1.0);
    float zoomStep = pow(max(zoom30, .05), exponent * step30);
    float2 target = .5 + (original - .5) * aspect;
    target = .5 + (target - .5) / zoomStep;
    float warpTime = time;
    float4 factors = float4(
        11.68 + 4.0 * cos(warpTime * 1.413 + 10.0),
         8.77 + 3.0 * cos(warpTime * 1.113 + 7.0),
        10.54 + 3.0 * cos(warpTime * 1.233 + 3.0),
        11.49 + 4.0 * cos(warpTime * .933 + 5.0));
    // Built-in warp phases use the mesh's explicit Y-up vertex convention;
    // the resulting V displacement is then applied in texture space.
    float2 scaled = vertex / 3.138;
    float warpX = sin(warpTime * .333 + scaled.x * factors.x -
                      scaled.y * factors.w) +
                  cos(warpTime * .753 - scaled.x * factors.y +
                      scaled.y * factors.z);
    float warpY = cos(warpTime * .375 - scaled.x * factors.z -
                      scaled.y * factors.y) +
                  sin(warpTime * .825 + scaled.x * factors.x +
                      scaled.y * factors.w);
    target += .04298 * .0035 * step30 * float2(warpX, warpY);

    // MilkDrop's mesh order is zoom, stretch, ordinary warp, rotation, then
    // translation. dx/dy describe visible motion, so they are subtracted
    // from the lookup UV; adding them reverses the accumulated sweep.
    float rotation = rotation30 * step30;
    float cs = cos(rotation), sn = sin(rotation);
    float2 delta = target - center;
    target = center + float2(cs * delta.x - sn * delta.y,
                             sn * delta.x + cs * delta.y);
    target -= translation30 * step30;
    return .5 + (target - .5) / aspect;
}
float2 Pose(float2 original,float2 size,float step30) {
    // bass_thresh never exceeds 2. The residual branch requires 2.13.
    float movementX=0.003*(0.6*sin(0.234*time)+0.4*sin(0.277*time));
    float movementY=0.003*(0.6*sin(0.284*time)+0.4*sin(0.247*time));
    float cx=.5+.110*(.6*sin(.374*time)+.4*sin(.294*time));
    float cy=.5+.110*(.6*sin(.393*time)+.4*sin(.223*time));
    float rot=.010*(.6*sin(.381*time)+.4*sin(.579*time));
    return WarpVertex(original,size,step30,float2(cx,cy),1.033,rot,float2(movementX,movementY));
}
float Hash12(float2 p) {return frac(sin(dot(p,float2(127.1,311.7)))*43758.5453);}
float Hash11(float a) {return frac(sin(a*127.1+311.7)*43758.5453);}
float3 Noise(float2 uv){
    float2 base=floor(frac(uv)*256.0); float2 f=frac(frac(uv)*256.0);
    float3 a=float3(Hash12(base),Hash12(base+13.7),Hash12(base+23.1));
    float3 b=float3(Hash12(base+float2(1,0)),Hash12(base+float2(1,0)+13.7),Hash12(base+float2(1,0)+23.1));
    float3 c=float3(Hash12(base+float2(0,1)),Hash12(base+float2(0,1)+13.7),Hash12(base+float2(0,1)+23.1));
    float3 d=float3(Hash12(base+float2(1,1)),Hash12(base+float2(1,1)+13.7),Hash12(base+float2(1,1)+23.1));
    return lerp(lerp(a,b,f.x),lerp(c,d,f.x),f.y);
}
float3 Dither(float2 pixel) {
    float visualFrame=floor(time*30.0);
    float2 randFrame=float2(Hash11(visualFrame*1.13+14.1),
                            Hash11(visualFrame*1.27+29.7));
    return Noise(pixel/256.0+randFrame);
}

float2 GridPoint(uint k, float2 size, float step30) {
    float2 uv = float2(k % 49u, k / 49u) / float2(48, 36);
    return Pose(uv,size,step30);
}
`;
    const compute = constants + layout + `
Texture2D<float> LeftPCM : register(t0);
Texture2D<float> RightPCM : register(t1);
Texture2D<float> RelativeBands : register(t2);
RWStructuredBuffer<float4> Wave : register(u0);
groupshared uint drawWave;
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
    // wave_y=.48 becomes a channel separation of wave_y squared.
    const float separation = 0.2304;
    leftPoint = ToPixels(base + perpendicular *
        (0.25 * amplitudes.x + separation), size);
    rightPoint = ToPixels(base + perpendicular *
        (0.25 * amplitudes.y - separation), size);
}

float WaveAlpha() {
    float volume = (RelativeBands.Load(int3(0,0,0)).r +
                    RelativeBands.Load(int3(1,0,0)).r +
                    RelativeBands.Load(int3(2,0,0)).r) / 3.0;
    float alpha = saturate(2.929 * (volume - 1.15) / (1.33 - 1.15));
    return alpha < 0.004 ? 0.0 : floor(alpha * 255.0 + 0.5) / 255.0;
}

` + meshShader + `
Texture2D<float4> Previous : register(t3);
[numthreads(512,1,1)]
void main(uint i : SV_GroupIndex, uint3 group : SV_GroupID) {
    // Group zero builds the wave and mesh. All other groups share one
    // periodic 256-square dither field, regardless of screen resolution.
    if(group.x!=0u) {
        uint n=(group.x-1u)*512u+i;
        Wave[MESH+1813u+n]=float4(Dither(float2(n&255u,n>>8u)+.5),1);
        return;
    }
    uint gridW, gridH;
    Previous.GetDimensions(gridW,gridH);
    float2 gridSize = max(float2(gridW,gridH),1.0);
    [loop] for(uint gIndex=i; gIndex<49u*37u; gIndex+=512u)
        Wave[MESH+gIndex] = float4(GridPoint(gIndex,gridSize,max(frameStep*.5,.0001)),0,1);

    float2 size = max(viewportSize, float2(1.0, 1.0));
    uint count = (uint)pointCount;
    uint dots = min(240u, min(count, (uint)(size.x / 3.0)));
    if (i == 0u) {
        float alpha = dots >= 3u ? WaveAlpha() : 0.0;
        drawWave = alpha > 0.0 ? 1u : 0u;
        Wave[STYLE] = float4(1, 0, 0, alpha);
    }
    GroupMemoryBarrierWithGroupSync();

    // A hidden wave leaves old bin data untouched. The vertex shader
    // checks STYLE before reading any of it. Every lane reaches both barriers.
    bool visible = drawWave != 0u;
    [branch] if (visible) {
        masks[i*4] = 0; masks[i*4+1] = 0; masks[i*4+2] = 0; masks[i*4+3] = 0;
        if (i < dots) {
            uint index = (count - dots) / 2u + i;
            float2 pcm = clamp(float2(LeftPCM.Load(int3(index,0,0)),
                                      RightPCM.Load(int3(index,0,0))), -1.0, 1.0) * 1.231;
            // Mode 7 first clips an angle-adjustable six-unit line to +/-1.1. Since
            // wave_x=.5 places it at the origin, the two clipped ends are symmetric.
            const float angle = 0.471; // 1.57 * fWaveParam (+.300)
            float2 direction = float2(cos(angle), sin(angle));
            float halfLength = min(1.1 / max(abs(direction.x), 1e-5),
                                   1.1 / max(abs(direction.y), 1e-5));
            float2 edgeStart = -direction * halfLength;
            float2 edgeEnd = direction * halfLength;
            float2 lineStep = (edgeEnd - edgeStart) / max(1u, dots);
            float lineAngle = atan2(lineStep.y, lineStep.x);
            float2 perpendicular = float2(cos(lineAngle + 1.57),
                                          sin(lineAngle + 1.57));
            float2 left, right;
            WavePoints((int)i, pcm, edgeStart, lineStep, perpendicular, size, left, right);
            positions[2*i] = left;
            positions[2*i+1] = right;
        }
    }
    GroupMemoryBarrierWithGroupSync();

    if (visible && i < 2*dots) {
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
    if (!visible) return;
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
    [branch] if (Wave[STYLE].a == 0.0) {
        t.position = float4(2,2,0,1);
        return t;
    }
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
    return float4(coverage * Wave[STYLE].a * (frameStep * 0.5), 0, 0, 0);
}`;

    const warpShader = `Texture2D Previous : register(t0);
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
SamplerState LinearFilter : register(s0);
int Wrap(int i,int count){int k=i%count;return k<0?k+count:k;}
// History advances at 30 Hz. A preview samples that same saved frame once
// per lookup, so its filtering and rounding cannot compound across draws.
int2 Neighbours(int b,int n){
    if(n<=1)return int2(0,0);
    [branch] if(b<0 || b>=n)b=Wrap(b,n);
    return int2(b,b+1>=n?0:b+1);
}
float3 ReadHistory(int x,int y){
    return Previous.Load(int3(x,y,0)).rgb;
}
float3 HistoryLinear(float2 uv,float2 size){
    uv=frac(uv);
    [branch] if(all(min(uv,1.0-uv)*size>=.5))
        return Previous.SampleLevel(LinearFilter,uv,0).rgb;
    float2 xy=uv*size-0.5;
    int2 b=int2(floor(xy));
    float2 f=frac(xy);
    int2 xs=Neighbours(b.x,int(size.x)),ys=Neighbours(b.y,int(size.y));
    float3 a=lerp(ReadHistory(xs.x,ys.x),ReadHistory(xs.y,ys.x),f.x);
    float3 btm=lerp(ReadHistory(xs.x,ys.y),ReadHistory(xs.y,ys.y),f.x);
    return lerp(a,btm,f.y);
}
` + meshShader + `
StructuredBuffer<float4> Wave : register(t3);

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
float4 main(PSInput input):SV_Target {
    float2 size=max(viewportSize,float2(1,1));
    float2 uv0=input.texelSpacePos.xy;
    float step30=max(frameStep*0.5,0.0001);
    float2 uv=MeshUV(uv0,size,step30);
    float3 base=HistoryLinear(uv,size);
    float sum=max(base.r+base.g+base.b,0.00001);
    float3 normalizedColor=base/sum;
    float zoom=dot(normalizedColor,float3(1.0,0.985,0.95));
    // Apply the colour-dependent zoom fractionally on preview frames.
    float zoomStep=pow(max(zoom,0.0001),step30);
    float3 result=HistoryLinear((uv-.5)*zoomStep+.5,size);
    float amount=0.02*step30;
    float3 transfer=saturate((result-0.05)*99.0);
    transfer.yz*=saturate((0.1-result.xy)*99.0);
    result+=transfer.xxx*float3(-1,1,0)*amount*0.7;
    result+=transfer.yyy*float3(0,-1,1)*amount*4.0;
    result+=transfer.zzz*float3(0,0,-1)*amount;
    uint2 pixelIndex=uint2(input.clipSpacePos.xy)&255u;
    float4 grain=Wave[MESH+1813u+pixelIndex.y*256u+pixelIndex.x];
    [branch] if(grain.w==0.0) grain.rgb=Dither(input.clipSpacePos.xy);
    result+=(grain.rgb-0.5)*(5.0/256.0)*float3(1,3,8)*sqrt(step30);
    return float4(saturate(result),1.0);
}`;

    // The composite reads the current pixel only.
    const compShader = `
Texture2D Frame : register(t0);
float4 main(float4 pos : SV_POSITION) : SV_Target {
    int2 pixelPos = int2(pos.xy);
    float3 bands = Frame.Load(int3(pixelPos,0)).rgb;
    float lum = dot(bands,float3(.299,.587,.114));
    float3 result = lum * lerp(float3(1,1,1),float3(.2,.5,1),bands.r) * 1.7;
    return float4(saturate(result),1.0);
}`;
    return {
        name: "0240", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: meshOffset + 49 * 37 + 256 * 256, groups: 129 },
            geometry: [
                { vertex, pixel, topology: 'triangle-strip', vertexCount: 4, instanceCount: 64 * 64 }
            ],
            feedback: warpShader, directFeedback: true,
            feedbackIntervalMs: 1000 / 30, feedbackPreview: true,
            post: compShader
        }
    };
};
