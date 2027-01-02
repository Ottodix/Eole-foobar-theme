// MilkDrop 0204 — two 100-sided fans and a thick dotted Mode 0 wave.
// Full-size colour history, 30 Hz commits and fractional previews.
// Capture the warped image before drawing the new fans and dots. The
// composite sees both current blur levels. The next warp reads Blur1.
// The original q11..q29 gates never enable the noise branch.

MilkDropPresets["0204"] = function (TARGET_FPS) {
    const updateIntervalMs = 17;
    const source = {
        leftChannel: 0,
        rightChannel: 1,
        durationMs: 40,
        points: 1024,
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
// Entries 0..5 are two triples (centre/radius, centre colour, rim colour).
static const uint STYLE=6, DOTS=7, MESH=488;
float4 Quantize(float4 value){return floor(saturate(value)*255.0+.5)/255.0;}
`;

    const compute = constants + `
Texture2D<float> RightPCM : register(t1);
Texture2D<float> RelativeBands : register(t2);
RWStructuredBuffer<float4> Scene : register(u0);
groupshared float2 vertices[240];
Texture2D<float4> Previous : register(t3);
groupshared float opacity;

float PCMRight(int sampleIndex) {
    int count = max((int)pointCount, 1);
    int start = max(count - 576, 0);
    return RightPCM.Load(int3(start + clamp(sampleIndex, 0, 479), 0, 0)).r;
}
float SmoothedRight(int sampleIndex) {
    float sum = 0.0;
    float weight = .5;
    [fastopt]
    for (int tap = 0; tap < 12; ++tap) {
        sum += PCMRight(sampleIndex - tap) * weight;
        weight *= .5;
    }
    sum += PCMRight(sampleIndex - 12) * weight * 2.0;
    return sum * 28.599;
}
float2 NativeWaveVertex(int vertex, float2 size) {
    vertex = clamp(vertex, 0, 239);
    float radius = .5 + .4 * SmoothedRight(120 + vertex) - 1.0;
    if (vertex < 24) {
        float blend = .5 - .5 * cos((vertex / 24.0) * PI);
        float other = .5 + .4 * SmoothedRight(360 + vertex) - 1.0;
        radius = lerp(other, radius, blend);
    }
    float angle = (vertex / 239.0) * 6.28 + time * .2;
    float aspectX = min(size.x / size.y, 1.0);
    float aspectY = min(size.y / size.x, 1.0);
    return .5 + .5 * radius * float2(cos(angle) * aspectY,
                                     sin(angle) * aspectX);
}
void StoreDisc(uint i,float2 center,float radius,float4 inner,float4 outer){
    Scene[i]=float4(center,radius,0);
    Scene[i+1]=Quantize(inner);
    Scene[i+2]=Quantize(outer);
}

void Setup(float bass){
    float mid=max(RelativeBands.Load(int3(1,0,0)).r,0.0);
    float treb=max(RelativeBands.Load(int3(2,0,0)).r,0.0);
    float sounds=(bass+mid+treb)/3.0;
    StoreDisc(0,float2(.5+.207*cos(time*bass*.1),.5+.207*sin(time*bass*.1)),
        .40031*sounds*.6,
        float4(.5+.5*sin(bass),.5+.5*sin(mid),0,1),
        float4(.5,0,0,0));
    StoreDisc(3,float2(.5+.3*sin(time*bass),.5+.317*cos(time*bass)),
        .13465*(treb+mid)/3.0,
        float4(1,.09*cos((bass+mid)*1.37),0,1),
        float4(1,1+.09*sin((treb+mid)*1.23),0,.3));

    float alpha=frameStep>=2.0 ? saturate(100.0*(sounds-.4)/.6) : 0.0;
    float4 style=Quantize(float4(
        1.0+.4*(.6*sin(.933*time)+.4*sin(1.045*time)),
        1.0+.4*(.6*sin(.900*time)+.4*sin(.956*time)),
        1.0+.4*(.6*sin(.910*time)+.4*sin(.920*time)),alpha));
    Scene[STYLE]=style;
    opacity=style.a;
}

float2 WarpVertex(float2 original, float2 size, float bass, float step30) {
    float2 mesh = original * 2.0 - 1.0;
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float2 corrected = mesh * aspect;
    float radius = length(corrected);
    float angle = radius > 0.0 ? atan2(corrected.y, corrected.x) : 0.0;
    float zoom = 1.00951 + .023 *
        (.6 * sin(.339 * time) + .4 * sin(.276 * time));
    zoom -= max(.005, bass - 1.3) *
            sin(time * 2.0 + radius * 3.0) * sin(angle * 3.0);
    float zoomStep = pow(max(zoom, .01), step30);
    return .5 + (original - .5) / zoomStep + (.5 * step30) / size;
}

[numthreads(256,1,1)]
void main(uint i : SV_GroupIndex){
    float bass=max(RelativeBands.Load(int3(0,0,0)).r,0.0);
    if(i==0u)Setup(bass);
    GroupMemoryBarrierWithGroupSync();
    if(i<240u && opacity>0.0)
        vertices[i]=NativeWaveVertex(int(i),viewportSize);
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

    // Sample positions are in the previous image's texel units. The
    // first draw has no history and JSplitter skips its warp.
    uint w,h;
    Previous.GetDimensions(w,h);
    float2 size=max(float2(w,h),1.0);
    float step30=saturate(.5*frameStep);
    [loop] for(uint k=i;k<49u*37u;k+=256u){
        float2 xy=float2(k%49u,k/49u)/float2(48,36);
        Scene[MESH+k]=float4(WarpVertex(xy,size,bass,step30),0,1);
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
    // Each blur level uses a horizontal and vertical filter. All
    // alignments and tap distances use the size of the input texture.
    // Both levels store decoded colour, with b2 constrained by b1.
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
    return float4(min(sum/36.6,.98),1);
}`;
    const vertical = edge => filter + `
float4 main(PSInput input):SV_Target {
    float2 d=PixelSize();
    float2 p=input.tex.xy+float2(d.x,0);
    float2 axis=float2(0,d.y);
    float3 c=(14.2*Pair(p,axis*(12.8/14.2))
             +4.1*Pair(p,axis*(2.0+2.0/4.1)))/36.6;
${edge ? `    float2 margin=min(input.tex.xy,1.0-input.tex.xy);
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
StructuredBuffer<float4> Scene : register(t3);
static const uint MESH=488;
float2 MeshUV(float2 uv){
    float2 scaled=saturate(uv)*float2(48,36);
    uint2 cell=min(uint2(scaled),uint2(47,35));
    float2 f=scaled-float2(cell);
    uint k=MESH+cell.y*49u+cell.x;
    float2 right=Scene[k+1u].xy,down=Scene[k+49u].xy;
    if(f.x+f.y<=1.0)
        return (1.0-f.x-f.y)*Scene[k].xy+f.x*right+f.y*down;
    return (1.0-f.y)*right+(1.0-f.x)*down+(f.x+f.y-1.0)*Scene[k+50u].xy;
}
float4 main(PSInput input):SV_Target {
    // A gap in PCM leaves the compute buffer unbound.
    if(Scene[MESH].w==0.0)return Frame.Load(int3(int2(input.pos.xy),0));
    float2 uv=MeshUV(input.tex.xy);
    float step30=saturate(.5*frameStep);
    float2 d=4.0/viewportSize;
    float3 dx=Soft(frac(uv+float2(d.x,0)))-Soft(frac(uv-float2(d.x,0)));
    float3 dy=Soft(frac(uv+float2(0,d.y)))-Soft(frac(uv-float2(0,d.y)));
    float2 r=float2(dx.r,dy.r),g=float2(dx.g,dy.g),b=float2(dx.b,dy.b);
    float2 move=d*step30;
    float3 c=float3(Tap(frac(uv+(r+3.0*b)*move)).r,
                    Tap(frac(uv+(g+3.0*r)*move)).g,
                    Tap(frac(uv+(b+3.0*g)*move)).b);
    c+=((c-Soft(uv))*.042-.0055)*step30;
    return float4(saturate(c),1);
}`;

    const compShader = flow + `
Texture2D<float4> Blur2 : register(t5);
float4 main(PSInput input):SV_Target {
    float2 uv=input.tex.xy,d=1.0/viewportSize;
    float2 x=float2(d.x,0),y=float2(0,d.y);
    float2 slope=float2(Tap(frac(uv+x)).g-Tap(frac(uv-x)).g,
                        Tap(frac(uv+y)).g-Tap(frac(uv-y)).g);
    float2 dx=Soft(uv+2*x).rg-Soft(uv-2*x).rg;
    float2 dy=Soft(uv+2*y).rg-Soft(uv-2*y).rg;
    float curve=pow(.8*length(3.0*slope+float2(dx.g,dy.g)),.7);
    float green=Blur2.SampleLevel(LinearFilter,uv,0).g;
    float3 colour=(curve+.4*green-.1)*float3(4.3,.5,.7);
    float red=Tap(frac(uv+18.0*d*float2(dx.r,dy.r))).r;
    colour=lerp(colour,float3(.5,.1,0),red*6.0);
    colour=lerp(colour,1.0,Frame.Load(int3(int2(input.pos.xy),0)).b);
    return float4(saturate(colour),1);
}`;

    return {
        name: "0204",
        sourceId: 5,
        source,
        updateIntervalMs,
        renderer: {
            compute: { shader: compute, count: 488 + 49 * 37, groups: 1 },
            geometry: [
                { vertex: fanVS, pixel: colourPS, topology: "triangle-list", vertexCount: 300, instanceCount: 2 },
                { vertex: dotVS, pixel: colourPS, topology: "triangle-strip", vertexCount: 4, instanceCount: 481 }
            ],
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            passes: [
                { shader: horizontal, input: "warp", scale: .5 },
                { shader: vertical(true), input: 0, scale: .25 },
                { shader: horizontal, input: 1, scale: .125 },
                { shader: vertical(false), input: 2, scale: .125 }
            ],
            feedback: { shader: warpShader, inputs: [1] },
            post: { shader: compShader, inputs: [1, 3] }
        }
    };
};
