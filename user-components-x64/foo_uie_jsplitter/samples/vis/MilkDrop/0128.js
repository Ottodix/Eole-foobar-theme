// MilkDrop 0128 — noisy monochrome feedback, lava composite and a burned sprite.
// Build both Mode 7 strips once per saved step and take maximum coverage at crossings.
// Save the warp, sprite burn and white waves at 30 Hz. Preview draws use
// the same saved image and never accumulate extra noise or sprite blends.

MilkDropPresets["0128"] = function (TARGET_FPS) {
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
// Interleave left and right by vertex. Entry 2*j+c
// stores the point and midpoint, and the next endpoint is two entries ahead.
static const uint BINS = 480;
static const uint GRID = 64;
`;
    const meshOffset = 480 + 128 * 4;
    const meshShader = `
static const uint MESH = ${meshOffset}u;
float2 WarpVertexUV(float2 original,float2 size,float step30) {
    float2 aspect=min(float2(1,1),float2(size.x/size.y,size.y/size.x));
    float2 vertex=float2(2.0*original.x-1.0,1.0-2.0*original.y);
    float zoomStep=pow(1.00189,step30);
    float2 uv=float2(.5+vertex.x*aspect.x*.5/zoomStep,
                     .5-vertex.y*aspect.y*.5/zoomStep);
    float4 factors=float4(11.68+4*cos(time*1.413+10),8.77+3*cos(time*1.113+7),
                           10.54+3*cos(time*1.233+3),11.49+4*cos(time*.933+5));
    float2 scaled=vertex/3.138;
    float amount=.01*.0035*step30;
    float u=sin(time*.333+scaled.x*factors.x-scaled.y*factors.w)+
            cos(time*.753-scaled.x*factors.y+scaled.y*factors.z);
    float v=cos(time*.375-scaled.x*factors.z-scaled.y*factors.y)+
            sin(time*.825+scaled.x*factors.x+scaled.y*factors.w);
    uv+=amount*float2(u,v);
    return .5+(uv-.5)/aspect;
}
float MeshRadius(float2 original,float2 size) {
    float2 aspect=min(float2(1,1),float2(size.x/size.y,size.y/size.x));
    return length((original*2.0-1.0)*aspect);
}

float3 GridPoint(uint k, float2 size, float step30) {
    float2 uv = float2(k % 49u, k / 49u) / float2(48, 36);
    return float3(WarpVertexUV(uv,size,step30),MeshRadius(uv,size));
}
`;
    const compute = constants + layout + `
Texture2D<float> LeftPCM : register(t0);
Texture2D<float> RightPCM : register(t1);
RWStructuredBuffer<float4> Wave : register(u0);
// At most (576 + 240) / 2 samples contribute. Both channels share one scan.
groupshared float2 pcm[408];
groupshared float2 positions[480];
groupshared uint masks[2048];

` + meshShader + `
Texture2D<float4> Previous : register(t3);
[numthreads(512,1,1)]
void main(uint i : SV_GroupIndex) {
    uint gridW, gridH;
    Previous.GetDimensions(gridW,gridH);
    float2 gridSize = max(float2(gridW,gridH),1.0);
    [loop] for(uint gIndex=i; gIndex<49u*37u; gIndex+=512u)
        Wave[MESH+gIndex] = float4(GridPoint(gIndex,gridSize,max(frameStep*.5,.0001)),1);

    // Only stamp fresh PCM when the 30 Hz history advances (two 60 Hz units).
    // JSplitter clears the output before dispatch, so previews have empty
    // tile masks. The warp carries the previous wave between those stamps.
    if (frameStep < 2.0) return;

    float2 size = max(viewportSize, float2(1.0, 1.0));
    uint usable = min((uint)pointCount, 576u);
    uint dots = min(240u, min(usable, (uint)(size.x / 3.0)));
    uint offset = (usable - dots) / 2u;
    uint endSample = offset + dots;
    if (i < endSample) {
        pcm[i] = clamp(float2(LeftPCM.Load(int3(i,0,0)),
                              RightPCM.Load(int3(i,0,0))), -1.0, 1.0) * 1.351;
    }
    masks[i*4] = 0; masks[i*4+1] = 0; masks[i*4+2] = 0; masks[i*4+3] = 0;
    GroupMemoryBarrierWithGroupSync();

    // Retain the filter state accumulated BEFORE the visible window.
    // Evaluate the recurrence in order, stopping at the final visible sample.
    if (i == 0u && dots >= 3u) {
        const float smoothing = 0.630;
        float2 filtered = pcm[0];
        [loop] for (uint j=1u; j<endSample; ++j) {
            filtered = pcm[j] * (1.0 - smoothing) + filtered * smoothing;
            if (j >= offset) pcm[j] = filtered;
        }
    }
    GroupMemoryBarrierWithGroupSync();

    // Horizontal line from -1.1, wave_y squared separates the channels.
    if (i < dots && dots >= 3u) {
        float x = -1.1 + (2.2 / dots) * i;
        float2 y = 0.25 * pcm[offset+i] + float2(0.25, -0.25);
        float px = (x + 1.0) * 0.5 * size.x;
        positions[2*i]   = float2(px, (1.0 - y.x) * 0.5 * size.y);
        positions[2*i+1] = float2(px, (1.0 - y.y) * 0.5 * size.y);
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
            // Allow for all four thick-line offsets and the 1.25 px fringe.
            float2 lo = min(min(a,b),mid) - float2(1.26, 2.26);
            float2 hi = max(max(a,b),mid) + float2(2.26, 1.26);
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

    const headerVertex = constants + `
float4 main(uint id:SV_VertexID):SV_POSITION {
    float2 p=float2(id&1,id>>1);
    return float4(p/viewportSize*float2(2,-2)+float2(-1,1),0,1);
}`;
    const headerPixel = `
Texture2D<float> RelativeBands : register(t2);
float3 PackUnit(float value) {
    float3 packed=frac(min(saturate(value),.999999)*float3(1,255,65025));
    return packed-packed.yzz*float3(1.0/255.0,1.0/255.0,0);
}
float3 PackPositive(float value) {
    value=max(value,0.0);
    return PackUnit(value/(1.0+value));
}
float4 main(float4 p : SV_POSITION) : SV_Target {
    return float4(PackPositive(RelativeBands.Load(int3(4,0,0)).r), 1.0);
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

    const pixel = tile + `
// The four shifted copies and both channels share a single coverage maximum.
// Smoothstep is monotone, so only the nearest squared distance needs a sqrt.
float DistanceSquared(float2 p, float2 a, float2 b) {
    float2 ab = b - a;
    float t = saturate(dot(p - a, ab) / max(dot(ab, ab), 1e-5));
    float2 d = p - a - ab * t;
    return dot(d,d);
}
float ThickDistanceSquared(float2 p, float2 a, float2 b) {
    float d = DistanceSquared(p,a,b);
    d = min(d, DistanceSquared(p,a+float2(1,0),b+float2(1,0)));
    d = min(d, DistanceSquared(p,a+float2(1,-1),b+float2(1,-1)));
    return min(d, DistanceSquared(p,a+float2(0,-1),b+float2(0,-1)));
}
float NearestWord(float2 p, uint bits, uint baseIndex, float d) {
    [loop] while (bits != 0u && d > 0.15*0.15) {
        uint j = baseIndex + firstbitlow(bits);
        float4 pair = Wave[j];
        d = min(d, ThickDistanceSquared(p,pair.xy,pair.zw));
        d = min(d, ThickDistanceSquared(p,pair.zw,Wave[j+2].xy));
        bits &= bits-1u;
    }
    return d;
}
float NearestBlock(float2 p, uint4 mask, uint baseIndex, float d) {
    [branch] if (!any(mask) || d <= 0.15*0.15) return d;
    d = NearestWord(p, mask.x, baseIndex, d);
    d = NearestWord(p, mask.y, baseIndex+32u, d);
    d = NearestWord(p, mask.z, baseIndex+64u, d);
    return NearestWord(p, mask.w, baseIndex+96u, d);
}
float4 main(Tile t) : SV_Target {
    float2 p = t.position.xy;
    if (p.x < 1.0 && p.y < 1.0) return 0; // Keep the packed mid_att.
    float d = NearestBlock(p,t.m0,0u,1.25*1.25);
    d = NearestBlock(p,t.m1,128u,d);
    d = NearestBlock(p,t.m2,256u,d);
    d = NearestBlock(p,t.m3,384u,d);
    float coverage = 1.0 - smoothstep(0.15,1.25,sqrt(d));
    return float4(coverage.xxx,coverage);
}`;

    const warpShader = `
Texture2D Previous : register(t0);
Texture2D SpriteTexture : register(t1);
SamplerState SpriteSampler : register(s1);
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
float3 HistoryPoint(float2 uv,float2 size) {
    int2 dimensions=max(int2(size),int2(1,1));
    int2 pixel=min(int2(floor(frac(uv)*size)),dimensions-1);
    if(pixel.x==0&&pixel.y==0)return 0.0;
    return Previous.Load(int3(pixel,0)).rgb;
}
// One duplicated border texel implements wrap on the linear clamp sampler.
Texture2D<float4> Grain : register(t2);
SamplerState GrainSampler : register(s2);
float3 NoiseLq(float2 uv) {
    return Grain.SampleLevel(GrainSampler, (frac(uv)*256.0+1.0)/258.0, 0).rgb;
}
float2 RandomFrameOffset() {
    // Noise advances on the reference clock, independent of preview fraction.
    float frame=floor(max(time,0.0)*30.0);
    return frac(sin(frame*float2(12.9898,78.233)+float2(37.719,19.913))*43758.5453123);
}
` + meshShader + `
StructuredBuffer<float4> Wave : register(t3);

float3 MeshAt(uint v, float2 size, float step30) {
    float4 data = Wave[MESH+v];
    [branch] if (data.w == 0.0) return GridPoint(v,size,step30);
    return data.xyz;
}
float3 MeshUV(float2 uv, float2 size, float step30) {
    float2 scaled = saturate(uv) * float2(48,36);
    float2 cell = min(floor(scaled),float2(47,35));
    float2 f = scaled - cell;
    uint v = (uint)cell.x + (uint)cell.y * 49u;
    bool lower = f.x + f.y <= 1.0;
    float3 w = lower ? float3(1.0-f.x-f.y,f.x,f.y)
                     : float3(1.0-f.y,1.0-f.x,f.x+f.y-1.0);
    float3 a = MeshAt(lower ? v : v+1u,size,step30);
    float3 b = MeshAt(lower ? v+1u : v+49u,size,step30);
    float3 c = MeshAt(lower ? v+49u : v+50u,size,step30);
    return w.x*a + w.y*b + w.z*c;
}
float3 BurnSprite(float3 destination,float2 uv,float2 size,float step30) {
    float2 clip=float2(uv.x*2.0-1.0,1.0-uv.y*2.0);
    // The per-frame sprite program supplies the animated part of sx and sy.
    float scale=1.0+.1*sin(time*.5);
    // Embedded preset sprites store SpriteSX/SpriteSY as offsets from one;
    // DrawUserSprites therefore turns 0.88 into the multiplier 1.88.
    const float spriteScale=1.88;
    const float imageAspect=16.0/9.0;
    float viewportAspect=size.x/max(size.y,1.0);
    // Match the modern embedded-sprite path: normalize the static scale to
    // the larger viewport dimension, correct the image quad, translate it,
    // then normalize the completed quad to screen width.
    float maximumDimension=max(size.x,size.y);
    float2 halfExtent=scale*spriteScale*maximumDimension/max(size,float2(1,1));
    halfExtent.y/=imageAspect;
    float2 center=float2(-.450001,.08);
    if(viewportAspect>1.0) {
        halfExtent.y*=viewportAspect;
        center.y*=viewportAspect;
    } else {
        halfExtent.x/=viewportAspect;
        center.x/=viewportAspect;
    }
    // The modern sprite path is allowed to stretch the image independently
    // on each axis. Keep the animated native size where it covers the target,
    // but never let a texture edge enter the viewport at narrow/tall aspects.
    float2 edgeGuard=4.0/max(size,float2(1,1));
    halfExtent=max(halfExtent,1.0+abs(center)+edgeGuard);
    float2 local=(clip-center)/halfExtent;
    if(any(abs(local)>1.0))return destination;
    float2 spriteUv=float2(local.x*.5+.5,.5-local.y*.5);
    float3 source=SpriteTexture.Sample(SpriteSampler,spriteUv).rgb;
    // Blend 3: src*SRCCOLOR + dst*INVSRCCOLOR. Its fixed point is source;
    // exponentiating transmittance preserves one 30-Hz blend across substeps.
    float3 transmittance=pow(saturate(1.0-source),step30);
    return source*(1.0-transmittance)+destination*transmittance;
}
float4 main(PSInput input) : SV_Target {
    int2 pixel=int2(floor(input.sceneSpacePos.xy));
    if(pixel.x==0&&pixel.y==0)return Wave[MESH].w>0 ? float4(0,0,0,1) : Previous.Load(int3(0,0,0));
    float2 size=max(viewportSize,float2(1,1));
    float step30=max(frameStep*.5,.0001);
    float2 original=input.texelSpacePos.xy;
    float3 mesh=MeshUV(original,size,step30);
    float2 uv=mesh.xy;
    float2 noiseUv=RandomFrameOffset()+uv*size/256.0;
    float3 noise=NoiseLq(noiseUv)*2.0-1.0;
    float3 history=HistoryPoint(uv+noise.yz*.5/size,size);
    float radius=mesh.z;
    float gray=saturate((history.r+(.59-.2*radius)*noise.x-.5)*3.0+.25);
    float3 result=lerp(history,gray.xxx,saturate(step30));
    result=BurnSprite(result,original,size,step30);
    return float4(saturate(result),1.0);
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

    const compShader = image + `
Texture2D<float4> Blur1 : register(t4);
float UnpackUnit(float3 value){return dot(value,float3(1,1.0/255.0,1.0/65025.0));}
float DecodePositive(float3 value){float unit=min(UnpackUnit(value),.99999);return unit/max(1.0-unit,.00001);}
float3 Lava(float value){return saturate(float3(value,value*value,pow(max(value,0.0),5.0)));}
float4 main(PSInput input) : SV_Target {
    int2 pixel=int2(input.pos.xy);
    if(pixel.x==0&&pixel.y==0)return float4(0,0,0,1);
    float2 size=max(viewportSize,float2(1,1));
    float2 uv=input.tex.xy;
    float midAtt=DecodePositive(Frame.Load(int3(0,0,0)).rgb);
    float3 frame=Frame.Load(int3(pixel,0)).rgb;
    float3 blur=Blur1.SampleLevel(LinearFilter,uv,0).rgb;
    float getDist=1.0078125-frame.b-.015625*frame.g;
    float getDistB=1.0-blur.b;
    float bdist=min(getDist,getDistB);
    float3 result=saturate(1.0-bdist).xxx;
    float struc=lerp(frame.r,Blur1.SampleLevel(LinearFilter,float2(1,1),0).r,blur.r-.8);
    result+=Lava(struc)*(.2-pow(max(bdist,0.0),1.0+5.0*midAtt));
    return float4(saturate(result),1.0);
}`;

    return {
        name: "0128",
        sourceId: 5,
        source,
        updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: meshOffset + 49 * 37, groups: 1 },
            geometry: [
                { vertex: headerVertex, pixel: headerPixel, topology: 'triangle-strip', vertexCount: 4 },
                { vertex, pixel, topology: 'triangle-strip', vertexCount: 4, instanceCount: 64 * 64 }
            ],
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            passes: [
                { shader: horizontal, input: "warp", scale: 0.5 },
                { shader: vertical, input: 0, scale: 0.25 }
            ],
            feedback: {
                shader: warpShader,
                textures: [presetDir + "textures\\MilkDrop3_026.jpg", presetDir + "textures\\noise_lq.png"]
            },
            post: { shader: compShader, inputs: [1] }
        }
    };
};
