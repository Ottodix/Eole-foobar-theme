// MilkDrop 0246 — chromatically driven painterly advection.
// Mesh, wave and current bands share a dispatch. No hidden pixels.
MilkDropPresets["0246"] = function (TARGET_FPS) {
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
// 480 entries with position.xy and following midpoint.zw, then RGBA.
// The remaining entries are 64 column and 64 row masks, four uint4 each.
// Each bit represents one pair of segments. Each axis needs 479 bits.
static const uint STYLE = 480;
static const uint BINS = 481;
static const uint GRID = 64;
`;
    const meshOffset = 994;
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
    float exponent = pow(1.0, radius * 2.0 - 1.0);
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
    float2 scaled = vertex / 1.331;
    float warpX = sin(warpTime * .333 + scaled.x * factors.x -
                      scaled.y * factors.w) +
                  cos(warpTime * .753 - scaled.x * factors.y +
                      scaled.y * factors.z);
    float warpY = cos(warpTime * .375 - scaled.x * factors.z -
                      scaled.y * factors.y) +
                  sin(warpTime * .825 + scaled.x * factors.x +
                      scaled.y * factors.w);
    target += .02944 * .0035 * step30 * float2(warpX, warpY);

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
    float rot=-.014;
    float cx=.5+.110*(.6*sin(.374*time)+.4*sin(.294*time));
    float cy=.5+.110*(.6*sin(.393*time)+.4*sin(.223*time));
    float dx=.005*(.6*sin(.173*time)+.4*sin(.223*time));
    return WarpVertex(original,size,step30,float2(cx,cy),1.004,rot,float2(dx,0));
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
groupshared float2 pcm[512];
groupshared float2 positions[480];
groupshared uint masks[2048];

float2 WavePoint(float left,float leftAhead,float right,float rightAhead,
                 float2 center,float2 size,float2 rotation){
    float x=right*leftAhead+left*rightAhead;
    float y=right*right-leftAhead*leftAhead;
    float2 rotated=float2(x*rotation.x-y*rotation.y,
                          x*rotation.y+y*rotation.x);
    return center+.5*min(size.x,size.y)*float2(rotated.x,-rotated.y);
}
float2 SmoothMidpoint(float2 below,float2 current,
                      float2 above,float2 above2){
    return (-.15*below+1.15*current+1.15*above-.15*above2)*.5;
}
float4 WaveStyle(float2 size) {
    float volume=(RelativeBands.Load(int3(0,0,0)).r+
                  RelativeBands.Load(int3(1,0,0)).r+
                  RelativeBands.Load(int3(2,0,0)).r)/3.0;
    float textureAlpha=1.0;
    if(abs(size.x-256.0)<.5)textureAlpha=.07;
    else if(abs(size.x-512.0)<.5)textureAlpha=.09;
    else if(abs(size.x-1024.0)<.5)textureAlpha=.11;
    else if(abs(size.x-2048.0)<.5)textureAlpha=.13;
    float waveAlpha=saturate(1.714*textureAlpha*(volume-.75)/(.95-.75));
    if(waveAlpha<.004)waveAlpha=0.0;
    waveAlpha=floor(waveAlpha*255.0+.5)/255.0;
    if(waveAlpha==0.0) return 0;
    // 0246 per_frame_1..3: exactly the three original color expressions.
    float3 color=saturate(float3(
        .65+.35*(.60*sin(3.980*time)+.40*sin(11.047*time)),
        .65+.35*(.60*sin(.835*time)+.40*sin(1.081*time)),
        .65+.35*(.60*sin(.814*time)+.40*sin(1.011*time))));
    float maximum=max(max(color.r,color.g),color.b);
    if(maximum>.01)color/=maximum;
    color=floor(color*255.0+.5)/255.0;
    return float4(color,waveAlpha);
}

` + meshShader + `
Texture2D<float4> Previous : register(t3);
[numthreads(512,1,1)]
void main(uint i : SV_GroupIndex) {
    if(i==0u) Wave[993u]=float4(RelativeBands.Load(int3(0,0,0)).r,RelativeBands.Load(int3(2,0,0)).r,0,1);
    uint gridW, gridH;
    Previous.GetDimensions(gridW,gridH);
    float2 gridSize = max(float2(gridW,gridH),1.0);
    [loop] for(uint gIndex=i; gIndex<49u*37u; gIndex+=512u)
        Wave[MESH+gIndex] = float4(GridPoint(gIndex,gridSize,max(frameStep*.5,.0001)),0,1);

    uint count = (uint)pointCount;
    // Vectorscope returns the newest 576 consecutive stereo pairs at most.
    // Keep the same 512-sample window, including short capture buffers.
    uint n = min(count,512u);
    uint dots = n > 32 ? n - 32 : 0;
    float2 size = max(viewportSize,float2(1,1));
    if(i==0) {
        float4 style = WaveStyle(size);
        drawWave = style.a>0 && dots>=3 ? 1u : 0u;
        Wave[STYLE] = drawWave!=0 ? style : float4(0,0,0,0);
    }
    // All lanes reach each barrier. A zero-alpha wave needs no PCM, filtering,
    // point or tile data.
    GroupMemoryBarrierWithGroupSync();
    bool visible = drawWave!=0;
    [branch] if(visible) {
        if(i<n) pcm[i] = clamp(float2(LeftPCM.Load(int3(i,0,0)),
                                       RightPCM.Load(int3(i,0,0))),-1,1)*1.139;
        masks[i*4]=0; masks[i*4+1]=0; masks[i*4+2]=0; masks[i*4+3]=0;
    }
    GroupMemoryBarrierWithGroupSync();
    if(visible && i==0) {
        float2 filtered = pcm[0];
        [loop] for(uint j=1;j<n;j++) {
            filtered = pcm[j]*.9 + filtered*.1;
            pcm[j] = filtered;
        }
    }
    GroupMemoryBarrierWithGroupSync();
    if(visible && i<dots) {
        float2 rotation = float2(cos(2.0*time),sin(2.0*time));
        float2 center = .5*size+.25*min(size.x,size.y)*float2(rotation.x,-rotation.y);
        float2 a=pcm[i], b=pcm[i+32];
        positions[i]=WavePoint(a.x,b.x,a.y,b.y,center,size,rotation);
    }
    GroupMemoryBarrierWithGroupSync();
    if(visible && i<dots) {
        float2 a=positions[i], mid=a;
        if(i+1<dots) {
            float2 b=positions[i+1];
            mid=SmoothMidpoint(positions[max(1u,i)-1],a,b,positions[min(i+2,dots-1)]);
            // Include both halves and the full anti-alias footprint. Clamp bins
            // at the viewport edge. False positives only cost a distance test.
            float2 lo=min(min(a,b),mid)-1.26;
            float2 hi=max(max(a,b),mid)+1.26;
            uint2 beginBin=(uint2)clamp(lo*GRID/size,0,63);
            uint2 endBin=(uint2)clamp(hi*GRID/size,0,63);
            uint word=i>>5, bitValue=1u<<(i&31);
            [loop] for(uint x=beginBin.x;x<=endBin.x;x++)
                InterlockedOr(masks[x*16+word],bitValue);
            [loop] for(uint y=beginBin.y;y<=endBin.y;y++)
                InterlockedOr(masks[(GRID+y)*16+word],bitValue);
        }
        Wave[i]=float4(a,mid);
    }
    GroupMemoryBarrierWithGroupSync();
    if(!visible) return;
    uint k=i*4;
    Wave[BINS+i]=asfloat(uint4(masks[k],masks[k+1],masks[k+2],masks[k+3]));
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
Tile main(uint id:SV_VertexID,uint instanceId:SV_InstanceID) {
    uint x=instanceId%GRID, y=instanceId/GRID;
    uint col=BINS+x*4, row=BINS+(GRID+y)*4;
    Tile t=(Tile)0;
    [branch] if(Wave[STYLE].a==0) {
        t.position=float4(2,2,0,1);
        return t;
    }
    t.m0=asuint(Wave[col])   & asuint(Wave[row]);
    t.m1=asuint(Wave[col+1]) & asuint(Wave[row+1]);
    t.m2=asuint(Wave[col+2]) & asuint(Wave[row+2]);
    t.m3=asuint(Wave[col+3]) & asuint(Wave[row+3]);
    float2 uv=(float2(x,y)+float2(id&1,id>>1))/GRID;
    t.position=float4(uv*float2(2,-2)+float2(-1,1),0,1);
    if(!any(t.m0|t.m1|t.m2|t.m3))
        t.position=float4(2,2,0,1);
    return t;
}`;
    const pixel = constants + tile + `
float DistanceToSegment(float2 p,float2 a,float2 b){
    float2 v=b-a;
    return length(p-a-v*saturate(dot(p-a,v)/max(dot(v,v),1e-5)));
}
float AddCoverage(float2 p,uint bits,uint startIndex,float coverage) {
    [loop] while(bits!=0 && coverage<1) {
        uint j=startIndex+firstbitlow(bits);
        float4 pair=Wave[j];
        float2 endPoint=Wave[j+1].xy;
        coverage+=1.0-smoothstep(.15,1.25,DistanceToSegment(p,pair.xy,pair.zw));
        coverage+=1.0-smoothstep(.15,1.25,DistanceToSegment(p,pair.zw,endPoint));
        bits &= bits-1u;
    }
    return coverage;
}
// Keep accesses to the four PS inputs and their components static for FXC.
float AddBlock(float2 p,uint4 mask,uint baseIndex,float coverage) {
    [branch] if(coverage>=1.0 || !any(mask)) return coverage;
    coverage=AddCoverage(p,mask.x,baseIndex,coverage);
    coverage=AddCoverage(p,mask.y,baseIndex+32u,coverage);
    coverage=AddCoverage(p,mask.z,baseIndex+64u,coverage);
    return AddCoverage(p,mask.w,baseIndex+96u,coverage);
}
float4 main(Tile t):SV_Target {
    float2 p=t.position.xy;
    float2 size=max(viewportSize,float2(1,1));
    float2 center=.5*size+.25*min(size.x,size.y)*float2(cos(2*time),-sin(2*time));
    if(length(p-center)>1.6*min(size.x,size.y)) return 0;

    // Visit pairs in the original order. Apply opacity once per pixel, even
    // at crossings and shared endpoints. Empty tiles never reach this stage.
    float coverage=AddBlock(p,t.m0,0u,0.0);
    coverage=AddBlock(p,t.m1,128u,coverage);
    coverage=AddBlock(p,t.m2,256u,coverage);
    coverage=AddBlock(p,t.m3,384u,coverage);
    float4 style=Wave[STYLE];
    float alpha30=saturate(coverage)*style.a;
    float alpha=alpha30;
    [branch] if(frameStep<2.0)
        alpha=1.0-pow(saturate(1.0-alpha30),frameStep*.5);
    return float4(style.rgb*alpha,alpha);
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
    float2 reactive=Wave[993u].xy;
    float bass=reactive.x,treb=reactive.y;
    float2 uv=MeshUV(uv0,size,step30);
    float2 t=.005+.045*saturate(float2(bass,treb)-1.0);
    float2 delta=1.0/size;
    float2 preview=lerp(uv,uv0,-1.0)+delta;
    float3 blurred=HistoryLinear(preview,size);
    float2 offset=(blurred.xy-0.37)*t;
    float q1=cos(time*2.0),q2=sin(time*2.0);
    uv+=float2(offset.x*q1+offset.y*q2,
               offset.x*q2-offset.y*q1)*step30;

    float3 result=HistoryLinear(uv,size)-0.004*step30;

    return float4(saturate(result),1.0);
}`;
    return {
        name: "0246", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: meshOffset + 49 * 37, groups: 1 },
            geometry: [
                { vertex, pixel, topology: 'triangle-strip', vertexCount: 4, instanceCount: 64 * 64 }
            ],
            // Commit at 30 Hz. Faster draws use the existing fractional warp
            // and wave opacity without writing back into the next step.
            feedback: warpShader, directFeedback: true,
            feedbackIntervalMs: 1000 / 30, feedbackPreview: true
        }
    };
};
