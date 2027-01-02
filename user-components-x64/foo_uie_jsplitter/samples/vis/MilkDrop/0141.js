// MilkDrop 0141 — four 100-sided fans, thick outline and a Mode 0 dot wave.
// Capture the warped history before the overlays. Retain only levels 1 and 3.
// All three original image files are sampled only by the composite.
MilkDropPresets["0141"] = function (TARGET_FPS) {
    const updateIntervalMs = 17;
    const textureDir = presetDir + "textures\\";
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
static const float PI=3.141592653589793;
static const float TWO_PI=6.283185307179586;
// Entries 0..11 are four triples (centre/radius, centre colour, rim colour).
static const uint STYLE=12, DOTS=13;
float4 Quantize(float4 value){return floor(saturate(value)*255.0+.5)/255.0;}
`;

    const meshOffset = 494;
    const meshShader = `
static const uint MESH = ${meshOffset}u;
float2 VertexUV(float2 original,float2 size,float step30){
    float2 aspect=min(float2(1,1),float2(size.x/size.y,size.y/size.x));
    float2 d=(original-.5)*2.0;
    float rad=length(d*aspect);
    float ang=dot(d,d)<1e-12?0.0:atan2(-d.y*aspect.y,d.x*aspect.x);
    float zoom=1.007+.01*sin(sin(2.0*(sqrt(3.0)-rad)*ang));
    float exponent=pow(1.001,rad*2.0-1.0);
    float zoomStep=pow(max(zoom,.001),exponent*step30);
    return .5+(original-.5)/zoomStep+.5*step30/size;
}

float2 GridPoint(uint k, float2 size, float step30) {
    float2 uv = float2(k % 49u, k / 49u) / float2(48, 36);
    return VertexUV(uv,size,step30);
}
`;
    const compute = constants + `
Texture2D<float> RightPCM : register(t1);
Texture2D<float> RelativeBands : register(t2);
RWStructuredBuffer<float4> Scene : register(u0);
groupshared float2 vertices[240];
groupshared float opacity;

float PCMRight(int sampleIndex){
    // The input retains the newest 576 samples. A short texture reads zero
    // beyond its end, just as in the original Load path.
    return RightPCM.Load(int3(clamp(sampleIndex,0,479),0,0)).r;
}
float SmoothedRight(int sampleIndex){
    float sum=0.0,weight=.5;
    [fastopt]
    for(int tap=0;tap<12;++tap){
        sum+=PCMRight(sampleIndex-tap)*weight;
        weight*=.5;
    }
    sum+=PCMRight(sampleIndex-12)*weight*2.0;
    return sum*27.455;
}
float2 WaveCenter(){
    return float2(
        .5+.2*(.60*sin(2.121*time)+.5*sin(1.621*time)),
        .5+.2*(.60*sin(1.742*time)+.5*sin(2.322*time)));
}
float2 NativeVertex(int vertex,float2 size){
    vertex=clamp(vertex,0,239);
    float radius=.5+.4*SmoothedRight(120+vertex)-1.0;
    if(vertex<24){
        float blend=.5-.5*cos((vertex/24.0)*PI);
        float other=.5+.4*SmoothedRight(360+vertex)-1.0;
        radius=lerp(other,radius,blend);
    }
    float angle=(vertex/239.0)*6.28+time*.2;
    float aspectX=min(size.x/size.y,1.0);
    float aspectY=min(size.y/size.x,1.0);
    return WaveCenter()+.5*radius*float2(cos(angle)*aspectY,
                                        sin(angle)*aspectX);
}

void StoreDisc(uint i,float2 center,float radius,float4 inner,float4 outer){
    Scene[i]=float4(center,radius,0);
    Scene[i+1]=Quantize(inner);
    Scene[i+2]=Quantize(outer);
}

void Setup(){
    float bass=max(RelativeBands.Load(int3(0,0,0)).r,0.0);
    float mid=max(RelativeBands.Load(int3(1,0,0)).r,0.0);
    float treb=max(RelativeBands.Load(int3(2,0,0)).r,0.0);
    float sounds=(bass+mid+treb)/3.0;
    float2 center0=float2(.455+.207*cos(time*bass*.1),
                          .5+.2029*sin(time*bass*.09));
    StoreDisc(0,center0,.49203*sounds*.6,
        float4(.5+sin(bass)*.5,.5+sin(mid)*.5,0,1),
        float4(.57,0,0,0));

    float2 center1=float2(.5+.3*sin(time*bass),.5+.317*cos(time*bass));
    StoreDisc(3,center1,.13465*(treb+mid)/3.0,
        float4(1,.09*cos((bass+mid)*1.37),0,1),
        float4(1,1+.09*sin((treb+mid)*1.23),0,.318));

    float oscillation=sin(time*16.28);
    StoreDisc(6,float2(.5,.5),.4,
        float4(1,1,1,.19),
        float4(.5+.25*oscillation-bass,
               .445+1.25*oscillation-bass,.94,0));

    float2 center3=float2(.475+.407*tan(time*bass*.1),
                          .5+.4029*sin(time*bass*.09));
    float radius3=.22388*sounds*.3;
    StoreDisc(9,center3,radius3,
        float4(1+sin(bass)*bass,tan(mid)*bass,0,.66),
        float4(0,1,1,1));

    float alpha=frameStep>=2.0 ? saturate(100.0*(sounds-.4)/.6) : 0.0;
    float3 waveColor=saturate(float3(
        1+.2*(.60*sin(.823*time)+.40*sin(.916*time)),
        1+.5*(.60*sin(.900*time)+.40*sin(1.023*time)),
        1+.5*(.60*sin(.808*time)+.40*sin(.949*time))));
    float4 style=Quantize(float4(waveColor,alpha));
    Scene[STYLE]=style;
    opacity=style.a;
}

` + meshShader + `
Texture2D<float4> Previous : register(t3);
[numthreads(256,1,1)]
void main(uint i : SV_GroupIndex){
    uint gridW, gridH;
    Previous.GetDimensions(gridW,gridH);
    float2 gridSize = max(float2(gridW,gridH),1.0);
    [loop] for(uint gIndex=i; gIndex<49u*37u; gIndex+=256u)
        Scene[MESH+gIndex] = float4(GridPoint(gIndex,gridSize,max(frameStep*.5,.0001)),0,1);

    if(i==0u)Setup();
    GroupMemoryBarrierWithGroupSync();
    if(i<240u && opacity>0.0)
        vertices[i]=NativeVertex(int(i),viewportSize);
    GroupMemoryBarrierWithGroupSync();
    if(i<240u && opacity>0.0){
        float2 a=vertices[i==0u?0u:i-1u];
        float2 b=vertices[i];
        float2 c=vertices[i==239u?0u:i+1u];
        float2 d=vertices[i>=238u?0u:i+2u];
        Scene[DOTS+2u*i]=float4(b,0,1);
        Scene[DOTS+2u*i+1u]=float4((-.15*a+1.15*b+1.15*c-.15*d)*.5,0,1);
        if(i==0u)Scene[DOTS+480u]=float4(b,0,1);
    }

}`;

    const vertex = constants + `
StructuredBuffer<float4> Scene : register(t3);
struct Vertex {
    float4 pos : SV_POSITION;
    float4 colour : COLOR0;
};
float4 Clip(float2 uv){
    return float4(uv*float2(2,-2)+float2(-1,1),0,1);
}
`;
    const fanVS = vertex + `
Vertex main(uint id:SV_VertexID,uint instance:SV_InstanceID){
    uint base=instance*3u;
    float3 disc=Scene[base].xyz;
    uint part=id%3u;
    float2 uv=disc.xy;
    if(part!=0u){
        uint side=(id/3u+part-1u)%100u;
        float angle=.25*PI+float(side)*(TWO_PI/100.0);
        float2 r=.5*disc.z*min(viewportSize.x,viewportSize.y)/viewportSize;
        uv+=r*float2(cos(angle),sin(angle));
    }
    Vertex v;
    v.pos=Clip(uv);
    v.colour=Scene[base+(part==0u?1u:2u)];
    return v;
}`;
    // Two-pixel outline on the last fan. Use a contiguous annulus.
    const borderVS = vertex + `
Vertex main(uint id:SV_VertexID) {
    float3 shape=Scene[9].xyz;
    float angle=.25*PI+float((id>>1u)%100u)*(TWO_PI/100.0);
    float radius=.5*shape.z*min(viewportSize.x,viewportSize.y);
    float r=max(0.0,radius+((id&1u)==0u?-1.0:1.0));
    Vertex v;
    v.pos=Clip(shape.xy+r*float2(cos(angle),sin(angle))/viewportSize);
    v.colour=Quantize(float4(1,.46,1,.45));
    return v;
}`;
    const dotVS = vertex + `
Vertex main(uint id:SV_VertexID,uint instance:SV_InstanceID){
    Vertex v;
    v.colour=Scene[STYLE];
    v.pos=float4(2,2,0,1);
    if(v.colour.a>0.0){
        // The four thick-wave pixel offsets form a 2x2 square.
        float2 p=floor(Scene[DOTS+instance].xy*viewportSize);
        float2 corner=2.0*float2(id&1u,id>>1u);
        v.pos=Clip((p+corner)/viewportSize);
    }
    return v;
}`;
    const colourPS = constants + `
float4 main(float4 pos:SV_POSITION,float4 colour:COLOR0):SV_Target {
    float a=colour.a;
    if(frameStep<2.0)a=1.0-pow(saturate(1.0-a),.5*frameStep);
    return float4(colour.rgb*a,a);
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
    c*=.75+.25*saturate(5.0*sqrt(max(0.0,min(margin.x,margin.y))));
` : ''}    return float4(c,1);
}`;

    const flow = image + `
Texture2D<float4> Blur1 : register(t4);
float3 Soft(float2 uv){
    return Blur1.SampleLevel(LinearFilter,uv,0).rgb;
}
`;
    const warpShader = flow + `
Texture2D<float4> Blur3 : register(t5);
// One duplicated border texel implements wrap on the linear clamp sampler.
Texture2D<float4> Grain : register(t1);
SamplerState GrainSampler : register(s1);
float3 NoiseLq(float2 uv) {
    return Grain.SampleLevel(GrainSampler, (frac(uv)*256.0+1.0)/258.0, 0).rgb;
}
float2 FrameNoiseOffset(float frameIndex){
    return frac(sin(frameIndex*float2(12.9898,78.233)+float2(37.719,11.135))*43758.5453123)*256.0;
}

` + meshShader + `
StructuredBuffer<float4> Scene : register(t3);

float2 MeshAt(uint v, float2 size, float step30) {
    float4 data = Scene[MESH+v];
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

float4 main(PSInput input) : SV_Target {
    float2 size=viewportSize;
    float step30=saturate(frameStep*.5);
    float2 uvOriginal=input.tex.xy;
    float2 uv=MeshUV(uvOriginal,size,step30);
    float2 d=8.0/size;
    float3 dx=Soft(uv+float2(d.x,0))-Soft(uv-float2(d.x,0));
    float3 dy=Soft(uv+float2(0,d.y))-Soft(uv-float2(0,d.y));
    float3 grain=NoiseLq((uvOriginal*size+FrameNoiseOffset(floor(time*30.0)))/256.0)-.5;
    float2 flowStep=step30/size;
    float2 uvBlue=uv+float2(dx.b,dy.b)*4.0*flowStep;
    float2 uvRed=uv-float2(dx.r,dy.r)*flowStep;
    float blue=Tap(frac(uvBlue)).b;
    blue-=(blue-Blur3.SampleLevel(LinearFilter,uvBlue,0).b)*.02*step30;
    blue+=grain.b*.1*sqrt(step30)-.008*step30;
    float red=Tap(frac(uvRed)).r;
    red+=(red-Blur3.SampleLevel(LinearFilter,uvRed,0).r)*.4*step30+.006*step30;
    float2 uvGreen=uv+float2(dot(dx,float3(-8,4,8)),dot(dy,float3(-8,4,8)))*flowStep;
    float green=Tap(uvGreen).g;
    green*=1.0+red*.1*step30;
    green-=(.004+saturate(blue)*.012)*step30;
    return float4(saturate(float3(red,green,blue)),1);
}`;

    const compShader = flow + `
Texture2D Texture001 : register(t1);
Texture2D Texture003 : register(t2);
Texture2D Texture008 : register(t3);
SamplerState Sampler001 : register(s1);
SamplerState Sampler003 : register(s2);
SamplerState Sampler008 : register(s3);
float3 Sample001(float2 uv){return Texture001.Sample(Sampler001,frac(uv)).rgb;}
float3 Sample003(float2 uv){return Texture003.Sample(Sampler003,frac(uv)).rgb;}
float3 Sample008(float2 uv){return Texture008.Sample(Sampler008,frac(uv)).rgb;}
float4 main(PSInput input) : SV_Target {
    float2 size=max(viewportSize,float2(1,1));
    float2 uv=input.tex.xy;
    float3 initial=Tap(uv);
    float2 texc=.37+.55*initial.xy;
    float2 d=22.0/size;
    float2 pivot=float2(1,0);
    float2 bgUv=pivot+(uv-pivot)*.992;
    float2 midUv=pivot+(uv-pivot)*.996;
    float dx=Soft(uv+float2(d.x,0)).g-Soft(uv-float2(d.x,0)).g;
    float dy=Soft(uv+float2(0,d.y)).g-Soft(uv-float2(0,d.y)).g;
    float3 blur1Bg=Soft(bgUv);
    float2 myUv=uv+float2(dx,dy)*.2;
    float3 result=lerp(float3(0,0,.2),float3(.3,0,1),Tap(bgUv).g);
    result=lerp(result,float3(1,1,0),
        max(blur1Bg.b*1.5,Tap(midUv).b));
    result*=1.0-blur1Bg.r*2.0;
    result=lerp(result,float3(1,.01,.4),initial.r);
    float3 re=Sample008(myUv)-Sample008(texc);
    re=lerp(Sample003(myUv),re,result.r);
    result=lerp(re,1.0-re,result.g)/1.2+
           Sample001(texc)*result.g;
    return float4(saturate(result),1.0);
}`;

    return {
        name: "0141",
        sourceId: 5,
        source,
        updateIntervalMs,
        renderer: {
            compute: { shader: compute, count: meshOffset + 49 * 37, groups: 1 },
            geometry: [
                { vertex: fanVS, pixel: colourPS, topology: "triangle-list", vertexCount: 300, instanceCount: 4 },
                { vertex: borderVS, pixel: colourPS, topology: "triangle-strip", vertexCount: 202 },
                { vertex: dotVS, pixel: colourPS, topology: "triangle-strip", vertexCount: 4, instanceCount: 481 }
            ],
            feedbackIntervalMs: 1000 / 30, feedbackPreview: true,
            passes: [
                { shader: horizontal, input: "warp", scale: 0.5 },
                { shader: vertical(true), input: 0, scale: 0.25 },
                { shader: horizontal, input: 1, scale: 0.125 },
                { shader: vertical(false), input: 2, scale: 0.125 },
                { shader: horizontal, input: 3, scale: 0.0625 },
                { shader: vertical(false), input: 4, scale: 0.0625 }
            ],
            feedback: { shader: warpShader, inputs: [1,5], textures: [textureDir + "noise_lq.png"] },
            post: {
                shader: compShader,
                inputs: [1],
                textures: [
                    textureDir + "MilkDrop3_001.jpg",
                    textureDir + "MilkDrop3_003.jpg",
                    textureDir + "MilkDrop3_008.jpg"
                ]
            }
        }
    };
};
