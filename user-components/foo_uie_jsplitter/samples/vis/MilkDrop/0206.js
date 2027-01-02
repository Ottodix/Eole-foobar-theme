// MilkDrop 0206 — Thick spiral with live stereo samples and volume-driven uniform stretch.
// Cache the prior frame luminance for displacement. Post reads five exact texels.
MilkDropPresets["0206"] = function (TARGET_FPS) {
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
static const float PI=3.141592653589793;
static const float TWO_PI=6.283185307179586;
static const float3 MAGIC=float3(0.1725,0.5333,0.9137);
float3 PackUnit(float x) {
    float3 v=frac(min(saturate(x),0.999999)*float3(1,255,65025));
    return v-v.yzz*float3(1.0/255.0,1.0/255.0,0);
}
float UnpackUnit(float3 v){return dot(v,float3(1,1.0/255,1.0/65025));}
float3 PackPositive(float x){ x=max(x,0.0);return PackUnit(x/(1+x)); }
float UnpackPositive(float3 v){float x=min(UnpackUnit(v),0.99999);return x/max(1.0-x,0.00001);}
float4 State(int x){return Previous.Load(int3(x,0,0));}
groupshared float2 xy[240];
groupshared float2 stereo[272];
float2 BuiltinUV(float2 uv, float2 size,float timeValue,float2 center,
                 float zoom,float rotation,float2 stretch,float2 translate,
                 float warpAmount,float warpScale,float step30){
    float2 delta=uv-center;
    float2 target=center+delta/max(zoom,0.0001)/max(abs(stretch),float2(0.01,0.01));
    float c=cos(rotation),s=sin(rotation);
    target=center+float2(c*(target.x-center.x)-s*(target.y-center.y),
                         s*(target.x-center.x)+c*(target.y-center.y));
    target+=translate;
    float2 wave=(target-0.5)/max(warpScale,0.01);
    float2 w=float2(sin(timeValue*0.333+wave.x*11.68-wave.y*11.49)+cos(timeValue*0.753-wave.x*8.77+wave.y*10.54),
                    cos(timeValue*0.375-wave.x*10.54-wave.y*8.77)+sin(timeValue*0.825+wave.x*11.68+wave.y*11.49));
    target+=w*(warpAmount*0.0035);
    return uv+(target-uv)*step30;
}
float2 Pose(float2 p,float2 size,float fraction,float t,float volumeArg){
    float rot=log(p.x+.1)*(p.x+.1)*.1;
    float2 centre=float2(.5+.2*sin(t),.5-.2*sin(1.2*t));
    float scale=.97078+.02*volumeArg;
    return BuiltinUV(p,size,time,centre,1.0298,rot,float2(scale,scale),0,.01,.403,fraction);
}
[numthreads(256,1,1)]
void main(uint i:SV_GroupIndex){
    uint width,height;
    Previous.GetDimensions(width,height);
    float2 dims=width>0u ? float2(width,height) : viewportSize;
    float fraction=frameStep*.5;
    float att=(RelativeBands.Load(int3(3,0,0))+RelativeBands.Load(int3(4,0,0))+RelativeBands.Load(int3(5,0,0)))/3;
    bool valid=all(abs(State(2).rgb-MAGIC)<.012);
    float volume=lerp(att,valid?UnpackPositive(State(0).rgb):0,pow(.9,fraction));
    float music=frac((valid?UnpackUnit(State(1).rgb):0)+volume*.01*fraction/(20*PI));
    [loop] for(uint idx=i;idx<1813u;idx+=256u) {
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        Wave[244u+idx]=float4(Pose(coord,dims,fraction,music*(20*PI),volume),0,1);
    }
    uint n=(uint)clamp((int)pointCount-32,0,240);
    if(i==0u){
        Wave[2057]=float4(n,0,0,0);
        int first=max((int)pointCount-576,0);
        float2 v=0;
        [loop] for(int j=0;j<272;j++){
            int index=min(first+j,max(0,(int)pointCount-1));
            float2 samplePair=clamp(float2(LeftPCM.Load(int3(index,0,0)),RightPCM.Load(int3(index,0,0))),-1,1)*.43;
            v=j==0?samplePair:lerp(samplePair,v,.9);
            stereo[j]=v;
        }
        float3 waveColor=saturate(float3(
                0.5+0.5*(0.6*sin(time*1.3)+0.4*sin(time*0.98)),
                0.5+0.5*(0.6*sin(time*1.2)+0.4*sin(time*0.6)),
                0.5+0.5*(0.6*sin(time*1.1)+0.4*sin(time*0.78))));
            waveColor=floor(waveColor*255.0+0.5)/255.0;
        Wave[240]=float4(waveColor,1);
                Wave[241]=float4(PackPositive(volume),1);
                Wave[242]=float4(PackUnit(music),1);
                Wave[243]=float4(MAGIC,1);
    }
    GroupMemoryBarrierWithGroupSync();
    if(i<n){
        float angle=stereo[i+32u].x*1.57+time*2.3;
        float radius=.53+.43*stereo[i].y+(-1+.6*volume);
        xy[i]=.5*viewportSize+.5*min(viewportSize.x,viewportSize.y)*radius*float2(cos(angle),-sin(angle));
    }
    GroupMemoryBarrierWithGroupSync();
    if(i<n){
        float2 m=.5*(-.15*xy[i>0u?i-1u:0u]+1.15*xy[i]+1.15*xy[min(i+1u,(n-1u)) ]-.15*xy[min(i+2u,(n-1u))]);
        Wave[0+i]=float4(xy[i],m);
    }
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
struct Strip {
    float4 pos:SV_POSITION;
    nointerpolation float4 ca:COLOR0;
    nointerpolation float4 cb:COLOR1;
    float2 uv:TEXCOORD0;
    nointerpolation float span:TEXCOORD1;
};
Strip main(uint id:SV_VertexID,uint k:SV_InstanceID) {
    uint layer=k/478u;
    uint j=k%478u;
    uint v=0u+(j>>1u);
    float4 pair=Wave[v];
    float2 a=(j&1u)?pair.zw:pair.xy;
    float2 b=(j&1u)?Wave[v+1u].xy:pair.zw;
    float2 shift=float2(layer==1u||layer==2u?1:0,layer>1u?-1:0);
    a+=shift; b+=shift;
    if(layer>0u && viewportSize.x<512) a=b=-10;
    if(v+1u>=(uint)Wave[2057].x)a=b=-10;
    float4 ca=Wave[240],cb=ca;
    float span=length(b-a);
    float2 t=span>1e-6?(b-a)/span:float2(1,0);
    float2 q=float2((id&1u)?span+1.2:-1.2,(id&2u)?1.2:-1.2);
    Strip o;
    o.pos=Clip(a+t*q.x+float2(-t.y,t.x)*q.y);
    o.ca=ca; o.cb=cb;
    o.span=span; o.uv=q;
    return o;
}`;

    const pixel0 = `
float4 main(float4 pos:SV_POSITION,nointerpolation float4 ca:COLOR0,
            nointerpolation float4 cb:COLOR1,float2 uv:TEXCOORD0,
            nointerpolation float span:TEXCOORD1):SV_Target {
    float4 c=lerp(ca,cb,saturate(uv.x/max(span,1e-6)));
    float d=length(float2(uv.x-clamp(uv.x,0.0,span),uv.y));
    return c*(1.0-smoothstep(.35,1.15,d));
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
    o.pos=Clip(corner*float2(3,1));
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
    return Wave[241u+(uint)p.x];
}`;

    const luminance = `
Texture2D<float4> Frame:register(t0);
float4 main(float4 p:SV_POSITION):SV_Target{
    float3 rgb=p.y<1&&p.x<3?0:Frame.Load(int3(int2(p.xy),0)).rgb;
    return float4(dot(rgb,float3(.299,.587,.114)),0,0,1);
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
float Hash11(float a) {return frac(sin(a*127.1+311.7)*43758.5453);}
Texture2D<float4> NoiseLQ:register(t1);
Texture2D<float> Brightness:register(t4);
SamplerState LinearFilter:register(s0);
SamplerState NoiseFilter:register(s1);
float3 History(float2 uv,float2 size){
    float2 pixel=uv*size;
    if(pixel.y<1.5 && pixel.x<3.5)return 0;
    return Previous.SampleLevel(LinearFilter,uv,0).rgb;
}
StructuredBuffer<float4> MeshData : register(t3);
float2 AtVertex(uint idx,float2 dims,float fraction){
    float4 data=MeshData[244u+idx];
    [branch] if(data.w==0){
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        return coord;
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
float4 main(PSInput input):SV_Target {
    float2 size=viewportSize;
    float2 uv0=input.texelSpacePos.xy;
    float step30=frameStep*.5;
    float2 p=input.sceneSpacePos.xy;
    if(p.y<1&&p.x<3&&MeshData[244].w==0)return Previous.Load(int3(int2(p),0));
    float2 uv=MeshUV(uv0,size,step30);
    float rad=2*length((uv0-.5)*min(float2(1,1),size/size.yx));
    float tick=floor(time*30);
    float2 jitter=float2(Hash11(tick*1.13+14.1),Hash11(tick*1.27+29.7));
    uint w,h;
    NoiseLQ.GetDimensions(w,h);
    float3 noise=NoiseLQ.SampleLevel(NoiseFilter,(frac(p*1.5/(float2(w,h)-2)+jitter)*(float2(w,h)-2)+1)/float2(w,h),0).rgb-.5;
    uv=lerp(uv,uv0,1.3-rad+noise.r*.15);
    float lum=Brightness.SampleLevel(LinearFilter,saturate(uv),0);
    uv.y-=(lum-.35)*(lum-.4)*64*step30/size.y;
    return float4(saturate(History(saturate(uv),size)+(.0038*noise-.0011)*step30),1);
}`;

    const post = `
Texture2D Frame : register(t0);
cbuffer ImageConstants : register(b0) {
    float2 viewportSize;
    float time;
    float frameStep;
};
struct PSInput {
    float4 clipSpacePos:SV_POSITION;
    float4 sceneSpacePos:SCENE_POS;
    float4 texelSpacePos:TEXEL_POS;
};
float3 Pixel(int2 p,int2 size){
    if(p.x<0)p.x+=size.x;
    if(p.y<0)p.y+=size.y;
    if(p.x>=size.x)p.x-=size.x;
    if(p.y>=size.y)p.y-=size.y;
    if(p.y==0&&p.x<3)return 0;
    return Frame.Load(int3(p,0)).rgb;
}
float4 main(PSInput input):SV_Target{
    float2 uv=input.texelSpacePos.xy;
    int2 p=int2(input.sceneSpacePos.xy),size=int2(viewportSize);
    float3 current=Pixel(p,size);
    float dx=Pixel(p-int2(1,0),size).r-Pixel(p+int2(1,0),size).r;
    float dy=Pixel(p-int2(0,1),size).r-Pixel(p+int2(0,1),size).r;
    float3 result;
float2 gradient=float2(dx,dy);
float2 seed=(uv-.5)*0.0+0.3*cos((uv-.5)*2.0)-gradient;
float dots=saturate(.04/max(length(seed),0.0001));
float2 seed2=0.3*cos(seed*12.0)-9.0*gradient;
float dots2=saturate(.04/max(length(seed2),0.0001));
result=float3(dots,dots,dots)+current*12.0*dots2;
    return float4(saturate(result),1.0);
}`;

    return {
        name: "0206", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 2058, groups: 1 },
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1912 },
                { vertex: vertex1, pixel: pixel1, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1 }
            ],
            passes: [{ shader: luminance, input: "frame", format: "r32f" }],
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            feedback: { shader: feedback, inputs: [0], textures: [presetDir + "textures\\noise_lq.png"] },
            post
        }
    };
};
