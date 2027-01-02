// MilkDrop 0308 — Liquid field. The first blur drives displacement. The last pass reads Blur1 and Blur3.
// Build the warp mesh in compute. Fetch the mode-6 line directly in the vertex shader.
MilkDropPresets["0308"] = function (TARGET_FPS) {
    const source = {
        "leftChannel": 0,
        "rightChannel": 1,
        "durationMs": 40,
        "points": 1024,
        "relativeBandAnalysis": true
    };
    const compute = `
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
Texture2D<float4> Previous : register(t3);
RWStructuredBuffer<float4> Wave : register(u0);
float2 VertexRadXY(float2 original, float2 size, out float x, out float y) {
    float2 aspect = min(float2(1, 1), float2(size.x / size.y, size.y / size.x));
    float2 vertex = float2(original.x * 2 - 1, 1 - original.y * 2);
    x = vertex.x * .5 * aspect.x + .5;
    y = vertex.y * -.5 * aspect.y + .5;
    return float2(length(vertex * aspect), atan2(vertex.y * aspect.y, vertex.x * aspect.x));
}
float2 WarpVertex(float2 original, float2 size, float step30) {
    float x, y;
    float2 ra = VertexRadXY(original, size, x, y);
    float2 q12 =
        .62 * float2(.6 * sin(.374 * time) + .4 * sin(.294 * time), .6 * sin(.393 * time) + .4 * sin(.223 * time));
    float2 q34 =
        .62 * float2(.6 * sin(-.174 * time) + .4 * sin(.364 * time), .6 * sin(.234 * time) + .4 * sin(-.271 * time));
    float2 delta = (float2(x, y) + ra.x) * 2 - 1 - q12;
    float angle = atan2(delta.x, delta.y), mult = .008 / (length(delta) + .4);
    float2 push = mult * float2(sin(angle - 1.5) / 4, cos(angle - 1.5) / 4);
    delta = (1 - ra.x) * 2 - 1 - q34;
    angle = atan2(delta.x, delta.y);
    mult = .008 / (length(delta) + .4);
    push += mult * float2(sin(angle + .5) / 3, cos(angle + .5) / 3);
    float2 aspect = min(float2(1, 1), float2(size.x / size.y, size.y / size.x));
    float2 vertex = float2(original.x * 2 - 1, 1 - original.y * 2);
    float zoom = pow(1.00496, step30), sx = pow(.99967, step30), sy = pow(.99990, step30);
    float2 uv = float2(.5 + vertex.x * aspect.x * .5 / zoom, .5 - vertex.y * aspect.y * .5 / zoom);
    uv = (uv - .5) / float2(sx, sy) + .5;
    float4 factors = float4(11.68 + 4 * cos(time * 1.413 + 10),
                            8.77 + 3 * cos(time * 1.113 + 7),
                            10.54 + 3 * cos(time * 1.233 + 3),
                            11.49 + 4 * cos(time * .933 + 5));
    float amount = .00016 * .0035 * step30 / 1.331;
    uv.x += amount * (sin(time * .333 + (vertex.x * factors.x - vertex.y * factors.w) / 1.331) +
                      cos(time * .753 - (vertex.x * factors.y - vertex.y * factors.z) / 1.331));
    uv.y += amount * (cos(time * .375 - (vertex.x * factors.z + vertex.y * factors.y) / 1.331) +
                      sin(time * .825 + (vertex.x * factors.x + vertex.y * factors.w) / 1.331));
    uv -= push * step30;
    return .5 + (uv - .5) / aspect + .5 / size;
}
[numthreads(256,1,1)]
void main(uint i:SV_GroupIndex){
    uint width,height;
    Previous.GetDimensions(width,height);
    float2 dims=width>0u ? float2(width,height) : viewportSize;
    float fraction=frameStep*.5;
    [loop] for(uint idx=i;idx<1813u;idx+=256u) {
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        Wave[idx]=float4(WarpVertex(coord,dims,fraction),0,1);
    }
}`;

    const vertex0 = `
Texture2D<float> LeftPCM : register(t0);
Texture2D<float> RelativeBands : register(t2);
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
float PCM(int index, int count) {
    int start = max(count - 576, 0);
    return clamp(LeftPCM.Load(int3(clamp(start + index, 0, count - 1), 0, 0)).r, -1, 1);
}
float2 RawPoint(int index, int n, int offset, int count, float2 size) {
    index = clamp(index, 0, n - 1);
    float x = -1.1 + 2.2 * (float)index / (float)n;
    float y = -.25 * (PCM(offset + index, count) * 4.96);
    return float2((x + 1) * .5 * size.x, (1 - y) * .5 * size.y);
}
float4 WaveColour(){
    float bass = max(RelativeBands.Load(int3(0, 0, 0)).r, 0), mid = max(RelativeBands.Load(int3(1, 0, 0)).r, 0),
          treb = max(RelativeBands.Load(int3(2, 0, 0)).r, 0), volume = (bass + mid + treb) / 3;
    float3 color;
    if (bass > 1.15)
        color = float3(
            3 * (1 - bass) + abs(sin(time * .3) * .1), 1 - abs(sin(time * .3) * .1), .5 + abs(sin(time * .3) * .1));
    else if (treb > 1)
        color = float3(0, .6 + .1 * sin(time * 1.123), .7 + .1 * sin(time * 1.123));
    else
        color = float3(sin(time / 2.5) / 10 + .65, sin(time / 2.5) / 10 + .3, .3 - treb - sin(time / 2.5) / 10);
    color = saturate(color);
    color /= max(max(color.r, color.g), max(color.b, .01));
    color = floor(color * 255 + .5) / 255;
    float waveAlpha = saturate(100 * (volume - 2) / (.95 - 2));
    if (waveAlpha < .004)
        waveAlpha=0;
    waveAlpha = floor(waveAlpha * 255 + .5) / 255;
    return float4(color*waveAlpha,waveAlpha);
}
float4 Clip(float2 p) {
    return float4(p/viewportSize*float2(2,-2)+float2(-1,1),0,1);
}
struct Strip {
    float4 pos:SV_POSITION;
    nointerpolation float4 colour:COLOR0;
    float2 uv:TEXCOORD0;
    nointerpolation float span:TEXCOORD1;
};
Strip main(uint id:SV_VertexID,uint k:SV_InstanceID) {
    Strip o=(Strip)0;
    o.pos=float4(2,2,0,1);
    uint layer=k/478u,j=k%478u;
    int v=(int)(j>>1u);
    int count=(int)pointCount;
    int n=min(min(240,count),(int)floor(viewportSize.x/3));
    if(frameStep<2 || v+1>=n || (layer>0u && viewportSize.x<512))return o;
    // Use the central part of the 480-sample window, even with a short PCM buffer.
    int offset=(min(480,count)-n)/2;
    float2 prev=RawPoint(v-1,n,offset,count,viewportSize);
    float2 p=RawPoint(v,n,offset,count,viewportSize);
    float2 next=RawPoint(v+1,n,offset,count,viewportSize);
    float2 last=RawPoint(v+2,n,offset,count,viewportSize);
    float2 mid=.5*(-.15*prev+1.15*p+1.15*next-.15*last);
    float2 shift=float2(layer==1u||layer==2u?1:0,layer>1u?-1:0);
    float2 a=((j&1u)?mid:p)+shift;
    float2 b=((j&1u)?next:mid)+shift;
    float span=length(b-a);
    float2 t=span>1e-6?(b-a)/span:float2(1,0);
    float2 q=float2((id&1u)?span+1.2:-1.2,(id&2u)?1.2:-1.2);
    o.pos=Clip(a+t*q.x+float2(-t.y,t.x)*q.y);
    o.colour=WaveColour();
    o.span=span; o.uv=q;
    return o;
}`;

    const pixel0 = `
float4 main(float4 pos:SV_POSITION,nointerpolation float4 colour:COLOR0,
            float2 uv:TEXCOORD0,nointerpolation float span:TEXCOORD1):SV_Target {
    float d=length(float2(uv.x-clamp(uv.x,0.0,span),uv.y));
    return colour*(1.0-smoothstep(.15,1.1,d));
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
    const vertical = darken => filter + `
float4 main(PSInput input):SV_Target {
    float2 d=PixelSize();
    float2 p=input.tex.xy+float2(d.x,0);
    float2 axis=float2(0,d.y);
    float3 c=(14.2*Pair(p,axis*(12.8/14.2))
             +4.1*Pair(p,axis*(2.0+2.0/4.1)))/36.6;
${darken ? `    float2 margin=min(input.tex.xy,1.0-input.tex.xy);
    c*=0.750+0.250*saturate(5.0*sqrt(max(0.0,min(margin.x,margin.y))));
` : ''}    return float4(c,1);
}`;

    const feedback = `
SamplerState BlurSampler : register(s0);
Texture2D<float4> Level1 : register(t4);
float3 Soft1(float2 uv){return Level1.SampleLevel(BlurSampler,uv,0).rgb;}
Texture2D Previous : register(t0);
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
Texture2D Grain:register(t1);
SamplerState GrainSampler:register(s1);
float3 NoiseLQ(float2 uv,float2 size){
    return Grain.SampleLevel(GrainSampler,(frac(uv*size/256)*256+1)/258,0).rgb;
}
float2 VertexRadXY(float2 original, float2 size, out float x, out float y) {
    float2 aspect = min(float2(1, 1), float2(size.x / size.y, size.y / size.x));
    float2 vertex = float2(original.x * 2 - 1, 1 - original.y * 2);
    x = vertex.x * .5 * aspect.x + .5;
    y = vertex.y * -.5 * aspect.y + .5;
    return float2(length(vertex * aspect), atan2(vertex.y * aspect.y, vertex.x * aspect.x));
}
float2 WarpVertex(float2 original, float2 size, float step30) {
    float x, y;
    float2 ra = VertexRadXY(original, size, x, y);
    float2 q12 =
        .62 * float2(.6 * sin(.374 * time) + .4 * sin(.294 * time), .6 * sin(.393 * time) + .4 * sin(.223 * time));
    float2 q34 =
        .62 * float2(.6 * sin(-.174 * time) + .4 * sin(.364 * time), .6 * sin(.234 * time) + .4 * sin(-.271 * time));
    float2 delta = (float2(x, y) + ra.x) * 2 - 1 - q12;
    float angle = atan2(delta.x, delta.y), mult = .008 / (length(delta) + .4);
    float2 push = mult * float2(sin(angle - 1.5) / 4, cos(angle - 1.5) / 4);
    delta = (1 - ra.x) * 2 - 1 - q34;
    angle = atan2(delta.x, delta.y);
    mult = .008 / (length(delta) + .4);
    push += mult * float2(sin(angle + .5) / 3, cos(angle + .5) / 3);
    float2 aspect = min(float2(1, 1), float2(size.x / size.y, size.y / size.x));
    float2 vertex = float2(original.x * 2 - 1, 1 - original.y * 2);
    float zoom = pow(1.00496, step30), sx = pow(.99967, step30), sy = pow(.99990, step30);
    float2 uv = float2(.5 + vertex.x * aspect.x * .5 / zoom, .5 - vertex.y * aspect.y * .5 / zoom);
    uv = (uv - .5) / float2(sx, sy) + .5;
    float4 factors = float4(11.68 + 4 * cos(time * 1.413 + 10),
                            8.77 + 3 * cos(time * 1.113 + 7),
                            10.54 + 3 * cos(time * 1.233 + 3),
                            11.49 + 4 * cos(time * .933 + 5));
    float amount = .00016 * .0035 * step30 / 1.331;
    uv.x += amount * (sin(time * .333 + (vertex.x * factors.x - vertex.y * factors.w) / 1.331) +
                      cos(time * .753 - (vertex.x * factors.y - vertex.y * factors.z) / 1.331));
    uv.y += amount * (cos(time * .375 - (vertex.x * factors.z + vertex.y * factors.y) / 1.331) +
                      sin(time * .825 + (vertex.x * factors.x + vertex.y * factors.w) / 1.331));
    uv -= push * step30;
    return .5 + (uv - .5) / aspect + .5 / size;
}
StructuredBuffer<float4> MeshData : register(t3);
float2 AtVertex(uint idx,float2 dims,float fraction){
    float4 data=MeshData[idx];
    [branch] if(data.w==0){
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        return WarpVertex(coord,dims,fraction);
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
float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1, 1)), original = input.sceneSpacePos.xy / size;
    float step30 = max(frameStep * .5, .0001);
    float2 uv = MeshUV(original, size, step30);
    float3 a = Previous.SampleLevel(BlurSampler,uv,0).rgb, b = Soft1(uv) * 10;
    float2 uv2 = uv + (a - b).xy / size * 3 * step30;
    float3 result = Previous.SampleLevel(BlurSampler,uv2,0).rgb + (NoiseLQ(original, size) * 3 - 1) * .002 * step30 - .001 * step30;
    return float4(saturate(result), 1);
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
float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1, 1)), uv = input.sceneSpacePos.xy / size;
    float3 sharp = Frame.SampleLevel(BlurSampler,uv,0).rgb, b1 = Soft1(uv);
    float3 result = lerp(b1.r + Soft3(uv).r, sharp.r, sqrt(max(sharp.r, 0))) * 2.7;
    float2 uv3 = (uv - .5) * (1 - b1.b) + .5;
    result += saturate(sqrt(max(Frame.SampleLevel(BlurSampler,uv3,0).rgb.b, 0)) * (1 - b1.r - result.r));
    result += saturate(sqrt(max(Soft1(uv3).b, 0)) * (1 - b1.r - result.r));
    result = pow(max(result, 0), float3(.9, .7, .6)) * 1.25 - .25;
    result -= sharp.g;
    result *= result;
    result -= .19;
    return float4(saturate(result), 1);
}`;

    return {
        name: "0308", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 1813, groups: 1 },
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1912 }
            ],
            passes: [
                { shader: horizontal, input: "warp", scale: 0.5 },
                { shader: vertical(true), input: 0, scale: 0.25 },
                { shader: horizontal, input: 1, scale: 0.125 },
                { shader: vertical(false), input: 2, scale: 0.125 },
                { shader: horizontal, input: 3, scale: 0.0625 },
                { shader: vertical(false), input: 4, scale: 0.0625 }
            ],
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            feedback: { shader: feedback, inputs: [1], textures: [presetDir + "textures\\noise_lq.png"] },
            post: { shader: post, inputs: [1, 5] }
        }
    };
};
