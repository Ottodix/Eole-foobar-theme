// MilkDrop 0288 — Four independent walks, 512 + 1024 + 256 + 256 red polygons.
// Use point-wrap history and the wrapped noise texture. Blur1 and Blur3 both use red.
MilkDropPresets["0288"] = function (TARGET_FPS) {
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
static const float TWO_PI=6.28318530718;
float UnpackUnit(float3 packed) {
    return dot(packed, float3(1, 1.0 / 255.0, 1.0 / 65025.0));
}
float3 PackUnit(float value) {
    float3 p = frac(min(saturate(value), .999999) * float3(1, 255, 65025));
    return p - p.yzz * float3(1.0 / 255.0, 1.0 / 255.0, 0);
}
int InstanceCount(int family) {
    return family == 0 ? 512 : (family == 1 ? 1024 : 256);
}
float Speed(int family) {
    return family == 0 ? .0002 : (family == 1 ? .0001 : (family == 2 ? .0004 : .0008));
}
float Radius(int family) {
    return .5 * (family == 0 ? .01220 : (family == 1 ? .01489 : .01525));
}
float Delta(int family, float bass, float mid, float treb) {
    return family == 0   ? ((bass > 1 ? .031415 * bass : 0) - (treb > 1 ? .031415 * treb : 0))
           : family == 1 ? ((bass > 1 ? .157075 * bass : 0) - (mid > 1 ? .157075 * mid : 0))
           : family == 2 ? ((mid > 1 ? .031415 * mid : 0) - (treb > 1 ? .031415 * treb : 0))
                         : ((bass > .5 ? .06283 * bass : 0) - (treb > .5 ? .06283 * treb : 0));
}
float Gate(int family, float sum) {
    return sum>(family==0?.8:family==1?.1:family==2?.3:.2)?1:0;
}
void Boundary(inout float value) {
    if (value > .9)
        value = .9 - value;
    if (value < .1)
        value = .9 + value;
}
void AdvanceOne(inout float ma, inout float2 position, float delta, float speed) {
    ma += delta;
    position += speed * float2(cos(ma), sin(ma));
    Boundary(position.x);
    Boundary(position.y);
}
float ReadState(int family, int component) {
    return UnpackUnit(Previous.Load(int3(family * 3 + component, 0, 0)).rgb);
}
void LoadState(int family, out float ma, out float2 position) {
    ma = ReadState(family, 0) * TWO_PI;
    position = float2(ReadState(family, 1), ReadState(family, 2));
}
float2 VertexUV(float2 original, float2 size, float step30) {
    float2 aspect = min(float2(1, 1), float2(size.x / size.y, size.y / size.x));
    float2 vertex = float2(original.x * 2 - 1, 1 - original.y * 2);
    float2 center = .5 + .210 * float2(.6 * sin(.374 * time) + .4 * sin(.294 * time),
                                       .6 * sin(.393 * time) + .4 * sin(.223 * time));
    float2 translate =
        .003 * float2(.6 * sin(.234 * time) + .4 * sin(.277 * time), .6 * sin(.284 * time) + .4 * sin(.247 * time));
    float rotation = .010 * (.6 * sin(.381 * time) + .4 * sin(.579 * time)) * step30;
    float zoom = pow(1.023, step30);
    float2 uv = float2(.5 + vertex.x * aspect.x * .5 / zoom, .5 - vertex.y * aspect.y * .5 / zoom);
    float4 f = float4(11.68 + 4 * cos(time * 1.413 + 10),
                      8.77 + 3 * cos(time * 1.113 + 7),
                      10.54 + 3 * cos(time * 1.233 + 3),
                      11.49 + 4 * cos(time * .933 + 5));
    float invScale = 1.0 / 3.138, amount = .12262 * .0035 * step30;
    uv.x += amount * (sin(time * .333 + invScale * (vertex.x * f.x - vertex.y * f.w)) +
                      cos(time * .753 - invScale * (vertex.x * f.y - vertex.y * f.z)));
    uv.y += amount * (cos(time * .375 - invScale * (vertex.x * f.z + vertex.y * f.y)) +
                      sin(time * .825 + invScale * (vertex.x * f.x + vertex.y * f.w)));
    float2 d = uv - center;
    float sn = sin(rotation), cs = cos(rotation);
    uv = center + float2(cs * d.x - sn * d.y, sn * d.x + cs * d.y) - translate * step30;
    return .5 + (uv - .5) / aspect + .5 / size;
}
float VertexRad(float2 original, float2 size) {
    float2 aspect = min(float2(1, 1), float2(size.x / size.y, size.y / size.x));
    float2 vertex = float2(original.x * 2 - 1, 1 - original.y * 2);
    return length(vertex * aspect);
}

[numthreads(256,1,1)]
void main(uint i:SV_GroupIndex){
    uint width,height;
    Previous.GetDimensions(width,height);
    float2 dims=width>0u ? float2(width,height) : viewportSize;
    float fraction=1;

    [loop] for(uint idx=i;idx<1813u;idx+=256u) {
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        Wave[2061u+idx]=float4(float3(VertexUV(coord,dims,fraction),VertexRad(coord,dims)),1);
    }

    if(i>=4u)return;
    uint family=i;
    float ma; float2 p;
    if(all(abs(Previous.Load(int3(12,0,0)).rgb-float3(.1725,.5333,.9137))<.005))
        LoadState(family,ma,p);
    else { ma=0; p=0; }
    float bass=RelativeBands.Load(int3(0,0,0));
    float mid=RelativeBands.Load(int3(1,0,0));
    float treb=RelativeBands.Load(int3(2,0,0));
    // Emit a growing prefix of each path. The next commit still runs all
    // 2048 steps from the same four saved positions and angles.
    int n=InstanceCount(family);
    if(frameStep<2.0)n=(int)floor(n*frameStep*.5);
    float delta=Delta(family,bass,mid,treb);
    float speed=Speed(family);
    float radius=Radius(family)*min(viewportSize.x,viewportSize.y)*Gate(family,bass+mid+treb);
    uint base=13u+(family==0u?0u:family==1u?512u:family==2u?1536u:1792u);
    [loop] for(int k=0;k<n;k++){
        AdvanceOne(ma,p,delta,speed);
        Wave[base+k]=float4(viewportSize*float2(p.x,1-p.y),radius,family==1u?23:14);
    }
    Wave[family*3]=float4(PackUnit(frac(ma/TWO_PI)),1);
    Wave[family*3+1]=float4(PackUnit(p.x),1);
    Wave[family*3+2]=float4(PackUnit(p.y),1);
    if(family==0u) Wave[12]=float4(.1725,.5333,.9137,1);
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
    float4 item=Wave[13+k];
    o.pos=Clip(item.xy+item.z*(2*corner-1));
    o.colour=item;
    return o;
}`;

    const pixel0 = `
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
float4 main(float4 p:SV_POSITION,float4 item:COLOR0):SV_Target{
    float2 d=p.xy-item.xy;
    float sector=6.28318530718/max(item.w,1);
    float angle=sector*(frac((atan2(-d.y,d.x+1e-9)-.78539816-(item.w>20?.43982:0))/sector)-.5);
    float inside=step(length(d)*cos(angle),item.z*cos(sector*.5));
    // In a preview the leading stroke belongs to both sides of the colour
    // blend. White in GB encodes a unit tone-map input. Preserve saved RGB.
    if(frameStep<2.0)return float4(inside,inside,inside,inside);
    return float4(inside,0,0,0);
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
    o.pos=Clip(corner*float2(13,1));
    o.colour=0;
    return o;
}`;

    const pixel1 = `
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
StructuredBuffer<float4> Wave : register(t3);
float4 main(float4 p:SV_POSITION):SV_Target {
    return Wave[0u+(uint)p.x];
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
    if(uv.y*h<1.5 && uv.x*w<13.5)return 0;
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
    c*=0.750+0.250*saturate(5.0*sqrt(max(0.0,min(margin.x,margin.y))));
` : ''}    return float4(c,saturate(frameStep*.5));
}`;

    const feedback = `
Texture2D<float4> LastBlur1 : register(t4);
Texture2D<float4> LastBlur3 : register(t5);
Texture2D Previous : register(t0);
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
Texture2D<float4> Grain:register(t1);
SamplerState GrainFilter:register(s1);
float4 Noise(float2 uv,float2 size){
    // Aim all previews at the upcoming noise tick.
    float tick=floor(time*30+(1-saturate(frameStep*.5)));
    float2 seed=frac(sin(tick*float2(12.9898,78.233)+float2(37.719,19.913))*43758.5453);
    float2 p=seed+uv*size/256;
    float3 g=Grain.SampleLevel(GrainFilter,(frac(p)*256+1)/258,0).rgb;
    float a=Grain.SampleLevel(GrainFilter,(frac(p+.317)*256+1)/258,0).r;
    return float4(g,a)*2-1;
}
int WrapIndex(int value, int count) {
    int wrapped = value % count;
    return wrapped < 0 ? wrapped + count : wrapped;
}
float3 Texel(int2 pixel, int2 dimensions) {
    pixel.x = WrapIndex(pixel.x, dimensions.x);
    pixel.y = WrapIndex(pixel.y, dimensions.y);
    if (pixel.y == 0 && pixel.x < 13)
        pixel.x = min(13, dimensions.x - 1);
    return Previous.Load(int3(pixel, 0)).rgb;
}
float3 HistoryPoint(float2 uv, float2 size) {
    int2 dimensions = max(int2(size), int2(1, 1));
    return Texel(int2(floor(frac(uv) * size)), dimensions);
}
float2 VertexUV(float2 original, float2 size, float step30) {
    float2 aspect = min(float2(1, 1), float2(size.x / size.y, size.y / size.x));
    float2 vertex = float2(original.x * 2 - 1, 1 - original.y * 2);
    float2 center = .5 + .210 * float2(.6 * sin(.374 * time) + .4 * sin(.294 * time),
                                       .6 * sin(.393 * time) + .4 * sin(.223 * time));
    float2 translate =
        .003 * float2(.6 * sin(.234 * time) + .4 * sin(.277 * time), .6 * sin(.284 * time) + .4 * sin(.247 * time));
    float rotation = .010 * (.6 * sin(.381 * time) + .4 * sin(.579 * time)) * step30;
    float zoom = pow(1.023, step30);
    float2 uv = float2(.5 + vertex.x * aspect.x * .5 / zoom, .5 - vertex.y * aspect.y * .5 / zoom);
    float4 f = float4(11.68 + 4 * cos(time * 1.413 + 10),
                      8.77 + 3 * cos(time * 1.113 + 7),
                      10.54 + 3 * cos(time * 1.233 + 3),
                      11.49 + 4 * cos(time * .933 + 5));
    float invScale = 1.0 / 3.138, amount = .12262 * .0035 * step30;
    uv.x += amount * (sin(time * .333 + invScale * (vertex.x * f.x - vertex.y * f.w)) +
                      cos(time * .753 - invScale * (vertex.x * f.y - vertex.y * f.z)));
    uv.y += amount * (cos(time * .375 - invScale * (vertex.x * f.z + vertex.y * f.y)) +
                      sin(time * .825 + invScale * (vertex.x * f.x + vertex.y * f.w)));
    float2 d = uv - center;
    float sn = sin(rotation), cs = cos(rotation);
    uv = center + float2(cs * d.x - sn * d.y, sn * d.x + cs * d.y) - translate * step30;
    return .5 + (uv - .5) / aspect + .5 / size;
}
float VertexRad(float2 original, float2 size) {
    float2 aspect = min(float2(1, 1), float2(size.x / size.y, size.y / size.x));
    float2 vertex = float2(original.x * 2 - 1, 1 - original.y * 2);
    return length(vertex * aspect);
}
StructuredBuffer<float4> MeshData : register(t3);
float3 AtVertex(uint idx,float2 dims,float fraction){
    float4 data=MeshData[2061u+idx];
    [branch] if(data.w==0){
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);

        return float3(VertexUV(coord,dims,fraction),VertexRad(coord,dims));
    }
    return data.xyz;
}
float3 MeshUV(float2 uv,float2 size,float step30){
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



float4 main(PSInput input):SV_Target{
    float2 size=viewportSize,uv0=input.texelSpacePos.xy;
    int2 pixel=int2(input.clipSpacePos.xy);
    if(pixel.y==0 && pixel.x<13)return Previous.Load(int3(pixel,0));
    float3 pose=MeshUV(uv0,size,1);
    float2 uv=pose.xy;
    float phase=saturate(frameStep*.5);
    // Carry the last frame along the mesh flow. Use the same moving
    // coordinates for the old sharp image, its halos and the new noise.
    if(frameStep<2.0)uv=lerp(uv0,uv,phase);
    float4 n=Noise(uv,size);
    float2 recursive = uv + n.zw / size * .5;
    if(frameStep<2.0)recursive=uv+n.zw/size*(.5*phase);
    float3 displaced = HistoryPoint(recursive, size);
    float radius = pose.z;
    float3 nativeWarp = saturate((displaced + (.59 - .2 * radius) * n.xyz - .5) * 3 + .25).r.xxx;
    if(frameStep>=2.0)return float4(nativeWarp,1);
    // Keep the point-wrapped history sharp. Only the blur field uses linear reads.
    float oldValue=HistoryPoint(uv,size).r;
    float2 blurUv=frac(uv);
    float oldBlur=LastBlur1.SampleLevel(Filter,blurUv,0).r+LastBlur3.SampleLevel(Filter,blurUv,0).r;
    float packed=round(saturate(lerp(oldBlur,oldValue,oldValue))*65535.0);
    float hi=floor(packed/256.0);
    return float4(nativeWarp.r,hi/255.0,(packed-hi*256.0)/255.0,1);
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
float4 main(PSInput input):SV_Target{
    float2 uv=input.texelSpacePos.xy;
    if(input.clipSpacePos.y<1 && input.clipSpacePos.x<13)return float4(0,0,0,1);
    float value=Frame.SampleLevel(BlurSampler,uv,0).r;
    float blur=Soft1(uv).r+Soft3(uv).r;
    float mixed = lerp(blur, value, value);
    float3 result = pow(max(mixed, 0), float3(.3, .9, 8)) * 1.25 - .25;
    // The pass carries the history phase. Post itself receives the display clock.
    float phase=Level1.Load(int3(0,0,0)).a;
    if(phase<1.0){
        float3 current=Frame.Load(int3(int2(input.clipSpacePos.xy),0)).rgb;
        float previous=dot(current.gb,float2(256,1))/257.0;
        float3 oldColor=pow(max(previous,0),float3(.3,.9,8))*1.25-.25;
        result=lerp(saturate(oldColor),saturate(result),phase);
    }
    return float4(saturate(result), 1);
}`;

    return {
        name: "0288", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 3874, groups: 1 },
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 2048 },
                { vertex: vertex1, pixel: pixel1, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1 }
            ],
            passes: [
                { shader: horizontal(true), input: "warp", scale: 0.5 },
                { shader: vertical(true), input: 0, scale: 0.25 },
                { shader: horizontal(false), input: 1, scale: 0.125 },
                { shader: vertical(false), input: 2, scale: 0.125 },
                { shader: horizontal(false), input: 3, scale: 0.0625 },
                { shader: vertical(false), input: 4, scale: 0.0625 }
            ],
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            feedback: { shader: feedback, inputs: [1, 5], textures: [presetDir + "textures\\noise_lq.png"] },
            post: { shader: post, inputs: [1, 5] }
        }
    };
};
