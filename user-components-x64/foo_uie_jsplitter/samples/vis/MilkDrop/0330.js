// MilkDrop 0330 — Custom lava. Keep continuous per-draw history, the palette and the original three-segment coverage.
// The flight coefficient is independent of the PCM envelope and decay. Filter the completed frame at full resolution.
MilkDropPresets["0330"] = function (TARGET_FPS) {
    const source = {
        "leftChannel": 0,
        "rightChannel": 1,
        "durationMs": 40,
        "points": 1024,
        "relativeBandAnalysis": true
    };
    const flight = 0.30; // 0.34 in 0.7.830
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
float PCM(int index, int count) {
    int start = max(count - 576, 0);
    return clamp(LeftPCM.Load(int3(clamp(start + index, 0, count - 1), 0, 0)).r, -1, 1);
}
float SmoothedPCM(int index, int count) {
    index = clamp(index, 0, 575);
    float value = 0, weight = 1;
    [fastopt] for (int tap = 0; tap < 24; ++tap) {
        int sampleIndex = index - tap;
        if (sampleIndex < 0)
            break;
        if (sampleIndex == 0) {
            value += PCM(0, count) * 1.351 * weight;
            break;
        }
        value += PCM(sampleIndex, count) * .49987 * weight;
        weight *= .63;
    }
    return value;
}
float2 WavePoint(int index, int n, float smoothed, float2 size) {
    float x = -1.1 + 2.2 * (float)index / (float)n, y = .25 * smoothed;
    return float2((x + 1) * .5 * size.x, (1 - y) * .5 * size.y);
}
float3 PackPositive(float x) {
    x = max(x, 0);
    x = x / (1 + x);
    float3 v = frac(min(x, .999999) * float3(1, 255, 65025));
    return v - v.yzz * float3(1.0 / 255, 1.0 / 255, 0);
}
float2 WarpVertex(float2 original, float2 size, float motionStep, float cadenceStep) {
    float2 aspect = min(float2(1, 1), float2(size.x / size.y, size.y / size.x));
    float2 vertex = float2(original.x * 2 - 1, 1 - original.y * 2);
    float y = vertex.y * -.5 * aspect.y + .5;
    float zoom = pow(1.3345, motionStep);
    float2 uv = float2(.5 + vertex.x * aspect.x * .5 / zoom, .5 - vertex.y * aspect.y * .5 / zoom);
    float4 factors = float4(11.68 + 4 * cos(time * 1.413 + 10),
                            8.77 + 3 * cos(time * 1.113 + 7),
                            10.54 + 3 * cos(time * 1.233 + 3),
                            11.49 + 4 * cos(time * .933 + 5));
    float amount = .0035 * motionStep;
    uv.x += amount * (sin(time * .333 + vertex.x * factors.x - vertex.y * factors.w) +
                      cos(time * .753 - vertex.x * factors.y + vertex.y * factors.z));
    uv.y += amount * (cos(time * .375 - vertex.x * factors.z - vertex.y * factors.y) +
                      sin(time * .825 + vertex.x * factors.x + vertex.y * factors.w));
    float dy = y < .4 ? -.007 : (y > .6 ? .007 : 0);
    uv.y -= dy * motionStep;
    return .5 + (uv - .5) / aspect + .5 / size * cadenceStep;
}
[numthreads(256,1,1)]
void main(uint i:SV_GroupIndex) {
    uint width,height;
    Previous.GetDimensions(width,height);
    float2 dims=width>0u ? float2(width,height) : viewportSize;
    float fraction=max(frameStep*.5,.0001)*${flight};
    [loop] for(uint idx=i;idx<1813u;idx+=256u) {
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        Wave[967u+idx]=float4(WarpVertex(coord,dims,fraction,fraction),0,1);
    }
    float2 size=viewportSize;
    int count=(int)pointCount;
    if(i<6u) Wave[960u+i]=float4(PackPositive(RelativeBands.Load(int3(i,0,0)).r),1);
    if(count<576 || size.x<6)return;
    float volume = (RelativeBands.Load(int3(0, 0, 0)).r + RelativeBands.Load(int3(1, 0, 0)).r +
                    RelativeBands.Load(int3(2, 0, 0)).r) /
                   3;
    float waveAlpha = saturate(1.059 * (volume - .71) / (1.30 - .71));
    if (waveAlpha < .004)
        waveAlpha=0;
    waveAlpha = floor(waveAlpha * 255 + .5) / 255;
    int n = min(240, max(2, (int)floor(size.x / 3))), offset = (480 - n) / 2;
    if(waveAlpha==0 || i>=(uint)(n-1))return;
    int first=(int)i-2,previousVertex=max(0,first);
    float smoothed=SmoothedPCM(offset+previousVertex,count);
    float2 pts[6];
    [unroll] for(int j=0;j<6;j++) {
        int vertex=clamp(first+j,0,n-1);
        if(vertex>previousVertex)
            smoothed=PCM(offset+vertex,count)*.49987+smoothed*.63;
        pts[j]=WavePoint(vertex,n,smoothed,size);
        previousVertex=vertex;
    }
    float lo=pts[1].y,hi=lo;
    [unroll] for(int k=0;k<3;k++){
        float2 a=pts[k+1],b=pts[k+2];
        float2 m=(-.15*pts[k]+1.15*a+1.15*b-.15*pts[k+3])*.5;
        lo=min(lo,min(b.y,m.y)); hi=max(hi,max(b.y,m.y));
        Wave[i*4u+k]=float4(a,m);
    }
    Wave[i*4u+3u]=float4(pts[4],lo-2.2,hi+1.2);
    if(i==0u) Wave[966]=float4(waveAlpha,n,0,1);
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
    o.pos=Clip(corner*viewportSize); o.colour=0;
    return o;
}`;

    const pixel0 = `
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
StructuredBuffer<float4> Wave : register(t3);
float SegmentDistance(float2 p, float2 a, float2 b) {
    float2 ab = b - a;
    float t = saturate(dot(p - a, ab) / max(dot(ab, ab), 1e-7));
    return length(p - a - ab * t);
}
float4 main(float4 pos:SV_POSITION):SV_Target{
    int2 id=int2(pos.xy);
    if(id.y==0 && id.x<6)return Wave[960u+id.x];
    float waveAlpha=Wave[966].x;
    if(waveAlpha==0)return 0;
    float2 size=viewportSize,pixel=pos.xy;
    int n=(int)Wave[966].y;
    float projected = ((pixel.x / size.x) + .05) / 1.1 * n;
    int centre=clamp((int)floor(projected),0,n-2);
    uint base=4u*centre;
    float4 last=Wave[base+3u];
    [branch] if(pixel.y<last.z || pixel.y>last.w)return 0;
    float4 nearest=1e6;
    float4 pair=Wave[base];
    [unroll] for(int localSegment=0;localSegment<3;localSegment++) {
        float2 current=pair.xy,midpoint=pair.zw;
        pair=localSegment==2?last:Wave[base+localSegment+1u];
        float2 above=pair.xy;
        float2 a[2] = {current, midpoint}, b[2] = {midpoint, above};
        [unroll] for (int side = 0; side < 2; ++side) {
            nearest.x = min(nearest.x, SegmentDistance(pixel, a[side], b[side]));
            if (size.x >= 512) {
                nearest.y = min(nearest.y, SegmentDistance(pixel, a[side] + float2(1, 0), b[side] + float2(1, 0)));
                nearest.z = min(nearest.z, SegmentDistance(pixel, a[side] + float2(1, -1), b[side] + float2(1, -1)));
                nearest.w = min(nearest.w, SegmentDistance(pixel, a[side] + float2(0, -1), b[side] + float2(0, -1)));
            }
        }
    }
    float4 part = 1 - smoothstep(.15, 1.1, nearest);
    float alpha=waveAlpha*(1-(1-part.x)*(1-part.y)*(1-part.z)*(1-part.w));
    return alpha.xxxx;
}`;

    const feedback = `
Texture2D Previous : register(t0);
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
int WrapIndex(int x, int n) {
    int q = x % n;
    return q < 0 ? q + n : q;
}
float3 Texel(int2 p, int2 d) {
    p = int2(WrapIndex(p.x, d.x), WrapIndex(p.y, d.y));
    if (p.y == 0 && p.x < 6)
        return 0;
    return Previous.Load(int3(p, 0)).rgb;
}
float3 History(float2 uv, float2 size) {
    int2 d = max(int2(size), int2(1, 1));
    float2 xy = frac(uv) * size - .5;
    int2 b = int2(floor(xy));
    float2 f = frac(xy);
    return lerp(
        lerp(Texel(b, d), Texel(b + int2(1, 0), d), f.x), lerp(Texel(b + int2(0, 1), d), Texel(b + 1, d), f.x), f.y);
}
float3 CubicHistory(float3 a, float3 b, float3 c, float3 d, float t) {
    return b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}
float3 HistoryCatmullRow(int2 b, int py, int2 dimensions, float fraction) {
    return CubicHistory(Texel(b + int2(-1, py), dimensions),
                        Texel(b + int2(0, py), dimensions),
                        Texel(b + int2(1, py), dimensions),
                        Texel(b + int2(2, py), dimensions),
                        fraction);
}
float3 HistoryCatmull(float2 uv, float2 size) {
    int2 dimensions = max(int2(size), int2(1, 1));
    float2 xy = frac(uv) * size - .5;
    int2 b = int2(floor(xy));
    float2 f = frac(xy);
    float3 row0 = HistoryCatmullRow(b, -1, dimensions, f.x), row1 = HistoryCatmullRow(b, 0, dimensions, f.x),
           row2 = HistoryCatmullRow(b, 1, dimensions, f.x), row3 = HistoryCatmullRow(b, 2, dimensions, f.x);
    return CubicHistory(row0, row1, row2, row3, f.y);
}
float3 HistoryCadence(float2 uv, float2 size, float step30) {
    float3 bilinearValue = History(uv, size), reconstructed = bilinearValue;
    [branch] if (step30 < .999) {
        float3 cubicValue = HistoryCatmull(uv, size);
        reconstructed = lerp(bilinearValue, cubicValue, saturate(1 - step30));
    }
    return reconstructed;
}
float Luminance(float3 value) {
    return dot(value, float3(.32, .49, .29));
}
float2 WarpVertex(float2 original, float2 size, float motionStep, float cadenceStep) {
    float2 aspect = min(float2(1, 1), float2(size.x / size.y, size.y / size.x));
    float2 vertex = float2(original.x * 2 - 1, 1 - original.y * 2);
    float y = vertex.y * -.5 * aspect.y + .5;
    float zoom = pow(1.3345, motionStep);
    float2 uv = float2(.5 + vertex.x * aspect.x * .5 / zoom, .5 - vertex.y * aspect.y * .5 / zoom);
    float4 factors = float4(11.68 + 4 * cos(time * 1.413 + 10),
                            8.77 + 3 * cos(time * 1.113 + 7),
                            10.54 + 3 * cos(time * 1.233 + 3),
                            11.49 + 4 * cos(time * .933 + 5));
    float amount = .0035 * motionStep;
    uv.x += amount * (sin(time * .333 + vertex.x * factors.x - vertex.y * factors.w) +
                      cos(time * .753 - vertex.x * factors.y + vertex.y * factors.z));
    uv.y += amount * (cos(time * .375 - vertex.x * factors.z - vertex.y * factors.y) +
                      sin(time * .825 + vertex.x * factors.x + vertex.y * factors.w));
    float dy = y < .4 ? -.007 : (y > .6 ? .007 : 0);
    uv.y -= dy * motionStep;
    return .5 + (uv - .5) / aspect + .5 / size * cadenceStep;
}
StructuredBuffer<float4> MeshData : register(t3);
float2 AtVertex(uint idx,float2 dims,float fraction){
    float4 data=MeshData[967u+idx];
    [branch] if(data.w==0){
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        return WarpVertex(coord,dims,fraction,fraction);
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
float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1, 1)), original = input.sceneSpacePos.xy / size;
    float step30 = max(frameStep * .5, .0001), motionCadence = step30 * ${flight};
    int2 pixel = int2(floor(input.sceneSpacePos.xy));
    if (pixel.y == 0 && pixel.x < 6)
        return 0;
    float2 uv = MeshUV(original, size, motionCadence);
    float3 first = HistoryCadence(uv, size, step30);
    float2 motion = uv - original;
    float3 recursive = HistoryCadence(original + motion * Luminance(first), size, step30);
    float multiplier = pow(.99, step30), subtract = .002 * (1 - multiplier) / (1 - .99);
    float3 result=recursive*multiplier-subtract;
    result=DitherDecay(result,multiplier,subtract,.99,.002,input.sceneSpacePos.xy);
    return float4(saturate(result),1);
}`;

    const horizontal = `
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
float3 Image(float2 uv, float2 size) {
    uv = saturate(uv);
    float2 pixel = floor(uv * size);
    if (pixel.y == 0 && pixel.x < 6)
        return 0;
    return Frame.SampleLevel(Filter, uv, 0).rgb;
}
float3 Blur1H(float2 uv, float2 size) {
    const float4 weights = float4(7.8, 6.4, 3.1, 1), offsets = float4(.974358974, 2.90625, 4.774193548, 6.6);
    float3 value = 0;
    uv += 1 / size;
    [loop] for (int tap = 0; tap < 4; ++tap) {
        float2 d = float2(offsets[tap] / size.x, 0);
        value += (Image(uv + d, size) + Image(uv - d, size)) * weights[tap];
    }
    return value * .027322404;
}
float4 main(PSInput input):SV_Target {
    return float4(Blur1H(input.texelSpacePos.xy,viewportSize),1);
}
`;
    const post = `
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
float UnpackPositive(float3 v) {
    float x = dot(v, float3(1, 1.0 / 255, 1.0 / 65025));
    return x / max(1 - x, 1e-6);
}
float3 Image(float2 uv, float2 size) {
    uv = saturate(uv);
    float2 pixel = floor(uv * size);
    if (pixel.y == 0 && pixel.x < 6)
        return 0;
    return Frame.SampleLevel(Filter, uv, 0).rgb;
}
Texture2D<float4> Rows:register(t4);
float3 Row(float2 uv) {return Rows.SampleLevel(Filter,uv,0).rgb;}
float3 Blur1(float2 uv, float2 size) {
    const float2 weights = float2(14.2, 4.1), offsets = float2(.901408451, 2.487804878);
    float3 value = 0;
    float2 aligned = uv + float2(2 / size.x, 0);
    [loop] for (int tap = 0; tap < 2; ++tap) {
        float2 d = float2(0, offsets[tap] * 2 / size.y);
        value += (Row(aligned+d) + Row(aligned-d)) * weights[tap];
    }
    return value * .027322404;
}
float3 Palette(float2 uv, float value) {
    float phase = time * .11 + dot(uv - .5, float2(2.4, -1.7)) + value * 2.2;
    return .5 + .5 * cos(phase + float3(0, 2.0943951, 4.1887902));
}
float3 LavaColour(float value, float2 uv) {
    float3 warm = saturate(float3(value, value * value, pow(max(value, 0), 5)));
    float luminance = dot(warm, float3(.299, .587, .114));
    float3 colour = luminance * (.35 + 1.3 * Palette(uv, value));
    return saturate(lerp(warm, colour, .52));
}
float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1, 1)), uv = input.sceneSpacePos.xy / size;
    float3 sharp = Image(uv, size), blur = Blur1(uv, size);
    float dist = 1.0078125 - sharp.b - .015625 * sharp.g, blurDistance = 1 - blur.b, bdist = min(dist, blurDistance);
    float3 sky = .8 * saturate(3 * bdist - 2);
    float3 result = saturate(sky * bdist);
    float structure = lerp(sharp.r, Blur1((uv - .5) / 5 + .5, size).r, blur.r - .8);
    float midAtt = UnpackPositive(Frame.Load(int3(4, 0, 0)).rgb);
    result += LavaColour(structure, uv) * (2 - pow(max(bdist, 0), 1 + 180 * midAtt));
    return float4(saturate(result), 1);
}`;

    return {
        name: "0330", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 2780, groups: 1 },
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1 }
            ],
            passes: [{ shader: horizontal, input: "frame", scale: 1 }],
            feedback,
            post: { shader: post, inputs: [0] }
        }
    };
};
