// MilkDrop 0146 — compute the beat state, four 512-point walks and warp grid.
// Keep only the next walk seeds and beat state in the first 23 texels.
// The warp and composite sample the previous and current blur levels respectively.
MilkDropPresets["0146"] = function (TARGET_FPS) {
    const updateIntervalMs = 17; // Audio cadence, independent of the display.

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
`;

    const packing = `
float3 PackUnitFloat(float value) {
    float3 encoded = frac(min(saturate(value), 0.999999) *
                          float3(1.0, 255.0, 65025.0));
    encoded -= encoded.yzz * float3(1.0 / 255.0, 1.0 / 255.0, 0.0);
    return encoded;
}
float3 PackPositive(float value) {
    value = max(value, 0.0);
    return PackUnitFloat(value / (1.0 + value));
}

`;

    const layout = `
static const uint PATHS=23u;
static const uint MESH=PATHS+4u*512u;
`;

    const compute = constants + layout + packing + `
Texture2D<float4> Previous : register(t3);
RWStructuredBuffer<float4> Scene : register(u0);
Texture2D<float> RelativeBands : register(t2);
static const float TWO_PI = 6.2831853071796;

float UnpackUnitFloat(float3 encoded) {
    return dot(encoded, float3(1.0, 1.0 / 255.0, 1.0 / 65025.0));
}
float DecodePositive(float3 encoded) {
    float v = min(UnpackUnitFloat(encoded), 0.99999);
    return v / max(1.0 - v, 0.00001);
}
float3 State(int index) {
    return Previous.Load(int3(index, 0, 0)).rgb;
}
float Hash11(float p) {
    return frac(sin(p * 127.1 + 311.7) * 43758.5453123);
}
// Reproduce the preset's four per-point recurrences. ma is a phase and mx/my
// are saved per-wave across frames. Native custom-wave y is inverted at the
// rasterization step, not here. The low/high reflection order is preserved.
void WaveParameters(int wave, float3 bands,
                    out float rate, out float speed, out float gate) {
    float bass = bands.x, mid = bands.y, treb = bands.z;
    if (wave == 0) {
        rate = 3.1415 * 0.01 * ((bass > 1.0 ? bass : 0.0) -
                                (treb > 1.0 ? treb : 0.0));
        speed = 0.0002;
        gate = bass + mid + treb > 0.8 ? 1.0 : 0.0;
    } else if (wave == 1) {
        rate = 3.1415 * 0.05 * ((bass > 1.0 ? bass : 0.0) -
                                (mid > 1.0 ? mid : 0.0));
        speed = 0.0001;
        gate = bass + mid + treb > 0.1 ? 1.0 : 0.0;
    } else if (wave == 2) {
        rate = 3.1415 * 0.01 * ((mid > 1.0 ? mid : 0.0) -
                                (treb > 1.0 ? treb : 0.0));
        speed = 0.0004;
        gate = bass + mid + treb > 0.3 ? 1.0 : 0.0;
    } else {
        rate = 3.1415 * 0.02 * ((bass > 0.5 ? bass : 0.0) -
                                (treb > 0.5 ? treb : 0.0));
        speed = 0.0008;
        gate = bass + mid + treb > 0.2 ? 1.0 : 0.0;
    }
}
float3 ReadWaveState(int wave, bool initialized) {
    if (!initialized) return 0.0;
    int statePixel = 10 + wave * 3;
    float x = UnpackUnitFloat(State(statePixel));
    float y = UnpackUnitFloat(State(statePixel + 1));
    float ma = UnpackUnitFloat(State(statePixel + 2)) * TWO_PI;
    return float3(x, y, ma);
}

float2 WaveToPixels(float2 position, float2 size) {
    float side = max(size.x, size.y);
    return 0.5 * size + float2(position.x - 0.5, 0.5 - position.y) * side;
}
// Each of four lanes advances one complete recurrence in sample order.
void WalkWave(uint wave, float3 bands, bool initialized) {
    float rate, speed, gate;
    WaveParameters(wave, bands, rate, speed, gate);
    float3 startState = ReadWaveState(wave, initialized);
    float2 position = startState.xy;
    float phase = startState.z;
    float s, c, ds, dc;
    sincos(phase, s, c);
    sincos(rate, ds, dc);
    [loop]
    for (int i = 0; i < 512; ++i) {
        float nextS = s * dc + c * ds;
        float nextC = c * dc - s * ds;
        s = nextS;
        c = nextC;
        position += speed * float2(c, s);
        if (position.x > 0.9) position.x = 0.9 - position.x;
        if (position.y > 0.9) position.y = 0.9 - position.y;
        if (position.x < 0.1) position.x = 0.9 + position.x;
        if (position.y < 0.1) position.y = 0.9 + position.y;
        Scene[PATHS+wave*512u+uint(i)] = float4(WaveToPixels(position,viewportSize),gate,1);
    }
    uint state = 10u + wave * 3u;
    float ma = frac((phase + rate * 512) / TWO_PI + 10.0) * TWO_PI;
    Scene[state] = float4(PackUnitFloat(position.x), 1.0);
    Scene[state+1] = float4(PackUnitFloat(position.y), 1.0);
    Scene[state+2] = float4(PackUnitFloat(ma / TWO_PI), 1.0);
}

// The built-in warp is applied at 48x36 mesh vertices and then interpolated.
float2 WarpVertexUV(float2 original, float2 size, float2 motion,
                    float zoom, float rot, float step30) {
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float2 centered = original * 2.0 - 1.0;
    centered.y = -centered.y;
    float radius = length(centered * aspect);
    float exponent = pow(3.04777, radius * 2.0 - 1.0);
    float zoomStep = pow(max(zoom, 0.05), exponent * step30);
    float2 v = centered * aspect / zoomStep;
    float angle = rot * step30;
    float cs = cos(angle), sn = sin(angle);
    float2 uv = 0.5 + float2(v.x, -v.y) * 0.5;
    float4 factors = float4(
        11.68 + 4.0 * cos(time * 1.413 + 10.0),
         8.77 + 3.0 * cos(time * 1.113 +  7.0),
        10.54 + 3.0 * cos(time * 1.233 +  3.0),
        11.49 + 4.0 * cos(time * 0.933 +  5.0));
    float2 s = centered; // fWarpScale=1, fWarpAnimSpeed=1
    float amount = 0.01605 * 0.0035 * step30;
    float wx = sin(time * 0.333 + s.x * factors.x - s.y * factors.w) +
               cos(time * 0.753 - s.x * factors.y + s.y * factors.z);
    float wy = cos(time * 0.375 - s.x * factors.z - s.y * factors.y) +
               sin(time * 0.825 + s.x * factors.x + s.y * factors.w);
    uv += amount * float2(wx, wy);
    // Rotate in top-down texture space after the built-in warp.
    float2 delta = uv - .5;
    uv = .5 + float2(delta.x*cs - delta.y*sn, delta.x*sn + delta.y*cs);
    uv -= motion * step30;
    return 0.5 + (uv - 0.5) / aspect;
}

[numthreads(256,1,1)]
void main(uint i : SV_GroupIndex) {
    float2 size = max(viewportSize, float2(1,1));
    float step30 = clamp(frameStep * 0.5, 0.0001, 1.0);
    // Guard against reading the previous preset's GPU history as state.
    bool initialized = all(abs(State(22) -
        float3(0.118, 0.831, 0.447)) < 0.012);
    float3 bands = max(0.0,float3(RelativeBands.Load(int3(0,0,0)).r,
                                  RelativeBands.Load(int3(1,0,0)).r,
                                  RelativeBands.Load(int3(2,0,0)).r));
    float mean = initialized ? DecodePositive(State(3)) : 0.0;
    float peak = initialized ? DecodePositive(State(4)) : 0.0;
    float age = initialized ? UnpackUnitFloat(State(5)) * 4.0 : min(time,4.0);
    float z = initialized ? UnpackUnitFloat(State(6)) : 0.0;
    float r = initialized ? UnpackUnitFloat(State(7)) * 2.0 - 1.0 : 0.0;
    float dx = initialized ? UnpackUnitFloat(State(8)) * 2.0 - 1.0 : 0.0;
    float dy = initialized ? UnpackUnitFloat(State(9)) * 2.0 - 1.0 : 0.0;

    // per_frame beat detector. q11..q18/q23..q32 are computed in the .milk
    // but are never consumed by its enabled renderer and are therefore omitted.
    float beat = max(bands.x, max(bands.y, bands.z));
    float slowRetention = pow(0.99, step30);
    mean = mean * slowRetention + beat * (1.0 - slowRetention);
    age = min(4.0, age + step30 / 30.0);
    bool isBeat = beat > 0.5 + mean + peak && age > 0.2;
    peak = isBeat ? beat : peak * pow(0.9, step30);
    if (isBeat) {
        age = 0.0;
        dx = Hash11(time * 18.137 + 6.2) * 2.0 - 1.0;
        dy = Hash11(time * 16.791 + 20.3) * 2.0 - 1.0;
        r = Hash11(time * 14.219 + 3.8) * 2.0 - 1.0;
        z = Hash11(time * 12.527 + 42.8);
    }
    if (i == 0u) {
        Scene[3] = float4(PackPositive(mean),1);
        Scene[4] = float4(PackPositive(peak),1);
        Scene[5] = float4(PackUnitFloat(age/4.0),1);
        Scene[6] = float4(PackUnitFloat(z),1);
        Scene[7] = float4(PackUnitFloat((r+1.0)*0.5),1);
        Scene[8] = float4(PackUnitFloat((dx+1.0)*0.5),1);
        Scene[9] = float4(PackUnitFloat((dy+1.0)*0.5),1);
        Scene[22] = float4(0.118,0.831,0.447,1);
    }
    float zoom = 1.03 + z * 0.06;
    float rot = r * 0.06;
    float2 motion = float2(dx,dy) * 0.01;
    [loop] for (uint v=i; v<49u*37u; v+=256u) {
        float2 c = float2(v%49u,v/49u) / float2(48,36);
        Scene[MESH+v] = float4(WarpVertexUV(c,size,motion,zoom,rot,step30),0,1);
    }
    if (i<4u) WalkWave(i,bands,initialized);
 }`;

    const headerVS=constants + `
float4 main(uint id:SV_VertexID):SV_POSITION {
    float2 p=float2(id&1u,id>>1u)*float2(23,1);
    return float4(p/viewportSize*float2(2,-2)+float2(-1,1),0,1);
}`;
    const headerPS=`
StructuredBuffer<float4> Scene : register(t3);
float4 main(float4 p:SV_POSITION):SV_Target {
    return float4(Scene[uint(p.x)].rgb,1);
}`;

    const lineVS=constants+layout+`
StructuredBuffer<float4> Scene : register(t3);
struct Output {
    float4 pos : SV_POSITION;
    float3 colour : COLOR0;
    float2 local : TEXCOORD0;
    nointerpolation float extent : TEXCOORD1;
};
Output main(uint id:SV_VertexID,uint instance:SV_InstanceID) {
    uint wave=instance/511u;
    uint k=PATHS+wave*512u+instance%511u;
    float3 a=Scene[k].xyz;
    float2 d=Scene[k+1u].xy-a.xy;
    float len=length(d);
    float2 t=len>1e-6?d/len:float2(1,0);
    float x=(id&1u)?len+1.55:-1.55;
    float y=(id&2u)?1.55:-1.55;
    float2 p=a.xy+x*t+y*float2(-t.y,t.x);
    Output o;
    o.pos=a.z>0?float4(p/viewportSize*float2(2,-2)+float2(-1,1),0,1):float4(2,2,0,1);
    o.colour=wave==0u?float3(1,0,0):wave==1u?float3(0,0,1):wave==2u?float3(0,1,0):float3(1,0,1);
    o.local=float2(x,y);
    o.extent=len;
    return o;
}`;
    const linePS=constants+`
float4 main(float4 p:SV_POSITION,float3 colour:COLOR0,
            float2 xy:TEXCOORD0,nointerpolation float len:TEXCOORD1):SV_Target {
    float dist=length(float2(xy.x-clamp(xy.x,0.0,len),xy.y));
    float a=1.0-smoothstep(.55,1.55,dist);
    return float4(colour*a*saturate(frameStep*.5),0);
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
    return float4(c,1);
}`;

    const warpShader = image + layout + `
StructuredBuffer<float4> Scene : register(t3);
Texture2D<float4> Blur1 : register(t4);
Texture2D<float4> Blur3 : register(t5);
// One duplicated border texel implements wrap on the linear clamp sampler.
Texture2D<float4> Grain : register(t1);
SamplerState GrainSampler : register(s1);
float3 NoiseLq(float2 uv) {
    return Grain.SampleLevel(GrainSampler, (frac(uv)*256.0+1.0)/258.0, 0).rgb;
}
float Hash11(float p) {
    return frac(sin(p * 127.1 + 311.7) * 43758.5453123);
}
float2 RandomOffset(float now) {
    // All fractions of one 30 Hz step share the reference noise clock.
    float frame = floor(now * 30.0);
    return float2(Hash11(frame * 1.123 + 12.8),
                  Hash11(frame * 2.031 + 94.2));
}
float2 MeshUV(float2 original) {
    float2 scaled = saturate(original)*float2(48,36);
    float2 cell = min(floor(scaled),float2(47,35));
    float2 f = scaled-cell;
    uint v = MESH + uint(cell.x) + uint(cell.y)*49u;
    bool lower = f.x+f.y<=1.0;
    float3 w = lower ? float3(1.0-f.x-f.y,f.x,f.y)
                     : float3(1.0-f.y,1.0-f.x,f.x+f.y-1.0);
    float4 a = Scene[lower?v:v+1u];
    if (a.w==0.0) return original;
    float2 b = Scene[lower?v+1u:v+49u].xy;
    float2 c = Scene[lower?v+49u:v+50u].xy;
    return w.x*a.xy + w.y*b + w.z*c;
}


float3 History(float2 uv) {
    float2 p=frac(uv);
    // Only an edge or the private row requires special treatment.
    float2 size=viewportSize;
    if(p.y*size.y<1.5 && p.x*size.x<23.5){
        if(size.y<=1) return 0;
        p.y=1.5/size.y;
    }
    return Tap(p);
}
float4 main(PSInput input):SV_Target {
    float2 size=viewportSize;
    float step30=saturate(frameStep*.5);
    if(input.pos.y<1 && input.pos.x<23){
        if(Scene[MESH].w==0)return Frame.Load(int3(int2(input.pos.xy),0));
        return float4(0,0,0,1);
    }
    float2 xy=input.tex.xy,uv=MeshUV(xy);
    float2 x=float2(8.0/size.x,0),y=float2(0,8.0/size.y);
    float3 dx=Blur1.SampleLevel(LinearFilter,uv+x,0).rgb-Blur1.SampleLevel(LinearFilter,uv-x,0).rgb;
    float3 dy=Blur1.SampleLevel(LinearFilter,uv+y,0).rgb-Blur1.SampleLevel(LinearFilter,uv-y,0).rgb;
    float2 move=2.0*step30/size;
    float2 r=lerp(xy,uv,.1)+float2(dx.r,dy.r)*move;
    float2 g=lerp(xy,uv,.3)+float2(dx.g,dy.g)*move;
    float2 b=lerp(xy,uv,.1)+float2(dx.b,dy.b)*move;
    float3 c=float3(History(r).r,History(g).g,History(b).b);
    float3 wide=float3(Blur3.SampleLevel(LinearFilter,r,0).r,
                       Blur3.SampleLevel(LinearFilter,g,0).g,
                       Blur3.SampleLevel(LinearFilter,b,0).b);
    float3 grain=NoiseLq(xy*size*(1.2/256.0)+RandomOffset(time))-.5;
    c=lerp(c,wide,.01*step30)-.004*step30+grain*.1*sqrt(step30);
    return float4(saturate(c),1);
}`;
    const compShader = image + `
Texture2D<float4> Blur1 : register(t4);
float3 Glow(float2 uv){
    return Blur1.SampleLevel(LinearFilter,uv,0).rgb;
}
float3 Visible(float2 uv){
    float2 p=frac(uv);
    if(p.y*viewportSize.y<1.5 && p.x*viewportSize.x<23.5){
        if(viewportSize.y<=1)return 0;
        p.y=1.5/viewportSize.y;
    }
    return Tap(p);
}
float4 main(PSInput input):SV_Target {
    float2 uv=input.tex.xy;
    float2 x=float2(8.0/viewportSize.x,0),y=float2(0,8.0/viewportSize.y);
    float3 dx=Glow(uv+x)-Glow(uv-x);
    float3 dy=Glow(uv+y)-Glow(uv-y);
    float2 uvZ=uv-float2(dx.z,dy.z)*.2;
    float2 uvY=uv-float2(dx.y,dy.y)*.04;
    float emboss=1+dy.y-dx.y+2*(dy.z-dx.z);
    float3 c=lerp(float3(.2,0,.1),float3(.8,.6,0),Visible(uvZ).y)*emboss;
    c=lerp(c,float3(.2,0,.4),Glow(uvY).x*1.4);
    c=lerp(c,float3(1,.9,.8),Visible(uv).z);
    return float4(saturate(c),1);
}`;
    return {
        name: "0146", sourceId: 5, source, updateIntervalMs,
        renderer: {
            compute: { shader: compute, count: 23 + 4 * 512 + 49 * 37, groups: 1 },
            geometry: [
                { vertex: lineVS, pixel: linePS, topology: "triangle-strip", vertexCount: 4, instanceCount: 2044 },
                { vertex: headerVS, pixel: headerPS, topology: "triangle-strip", vertexCount: 4 }
            ],
            feedbackIntervalMs: 1000 / 30, feedbackPreview: true,
            passes: [
                { shader: horizontal, input: "warp", scale: 0.5 },
                { shader: vertical, input: 0, scale: 0.25 },
                { shader: horizontal, input: 1, scale: 0.125 },
                { shader: vertical, input: 2, scale: 0.125 },
                { shader: horizontal, input: 3, scale: 0.0625 },
                { shader: vertical, input: 4, scale: 0.0625 }
            ],
            feedback: { shader: warpShader, inputs: [1,5], textures: [presetDir + "textures\\noise_lq.png"] },
            post: { shader: compShader, inputs: [1] }
        }
    };
};
