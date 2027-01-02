// MilkDrop 0119 — four 512-sample custom waves.
// Keep the zoom fixed from one feedback update to the next. Geometry
// follows the current audio even on intermediate frames. Two hidden
// texels store the zoom drive and its marker for the next interval.
MilkDropPresets["0119"] = function (TARGET_FPS) {

    const updateIntervalMs = 17; // Audio analysis interval, independent of render FPS.

    const source = {
        leftChannel: 0,
        rightChannel: 1,
        durationMs: 40,
        points: 32,
        relativeBandAnalysis: true
    };

    const constants = `
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep; // 60-Hz units, matched to feedback history cadence.
};

`;
    const zoomSlot = 1536 + 49 * 37;
    const layout = `
static const uint DOTS = 1024u;
static const uint MESH = 1536u;
static const uint ZOOM = ${zoomSlot}u;
float3 WarpVertexUV(float2 uvOriginal, float2 size, float q1,
                    float step30) {
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float2 vertexPos = float2(2.0 * uvOriginal.x - 1.0,
                              1.0 - 2.0 * uvOriginal.y);

    float radius = length(vertexPos * aspect);
    float zoom = max(0.99752 + radius * 0.1 * q1, 0.05);
    float zoomExponent = pow(0.99983, radius * 2.0 - 1.0);
    float zoomed = pow(zoom, zoomExponent);
    float zoomStep = pow(zoomed, step30);
    float2 uv = float2(
        0.5 + vertexPos.x * aspect.x * 0.5 / zoomStep,
        0.5 - vertexPos.y * aspect.y * 0.5 / zoomStep);

    // Built-in mesh warp: speed=1, scale=2.853, amount=.01565.
    float4 factors = float4(
        11.68 + 4.0 * cos(time * 1.413 + 10.0),
         8.77 + 3.0 * cos(time * 1.113 +  7.0),
        10.54 + 3.0 * cos(time * 1.233 +  3.0),
        11.49 + 4.0 * cos(time * 0.933 +  5.0));
    float2 scaledVertex = vertexPos * (1.0 / 2.853);
    float amount = 0.01565 * 0.0035 * step30;
    float uDelta = sin(time * 0.333 +
        scaledVertex.x * factors.x - scaledVertex.y * factors.w);
    uDelta += cos(time * 0.753 -
        scaledVertex.x * factors.y + scaledVertex.y * factors.z);
    float vDelta = cos(time * 0.375 -
        scaledVertex.x * factors.z - scaledVertex.y * factors.y);
    vDelta += sin(time * 0.825 +
        scaledVertex.x * factors.x + scaledVertex.y * factors.w);
    uv += amount * float2(uDelta, vDelta);
    return float3(0.5 + (uv - 0.5) / aspect, radius);
}

`;
    const compute = constants + layout + `
Texture2D<float> RelativeBands : register(t2);
Texture2D<float4> Previous : register(t3);
RWStructuredBuffer<float4> Wave : register(u0);
groupshared float2 positions[1024];

float Pose() {
    float bass = max(RelativeBands.Load(int3(0, 0, 0)).r, 0.0);
    float mid = max(RelativeBands.Load(int3(1, 0, 0)).r, 0.0);
    float treb = max(RelativeBands.Load(int3(2, 0, 0)).r, 0.0);
    float bassAtt = max(RelativeBands.Load(int3(3, 0, 0)).r, 0.0);
    float midAtt = max(RelativeBands.Load(int3(4, 0, 0)).r, 0.0);
    float trebAtt = max(RelativeBands.Load(int3(5, 0, 0)).r, 0.0);
    float weighted = 1.0 + 1.2 * bass + 0.4 * bassAtt +
                     0.1 * (treb + trebAtt + mid + midAtt);
    // Evaluate the preset's fps divisor on the reference clock.
    return 0.05 * pow(weighted, 6.0) / 30.0;
}

float2 ProjectArm(float sourceY, float tm, float turnOffset) {
    // The wrist transform in this preset is deliberately overwritten before
    // it is consumed. The remaining four transforms are transcribed directly.
    float angle = tm * 8.0 + turnOffset;
    float sineAngle;
    float cosineAngle;
    sincos(angle, sineAngle, cosineAngle);
    float x = sourceY * cosineAngle;
    float y = -sourceY * sineAngle;
    float z = -0.3;

    angle = 3.14 + sin(tm * 2.0 - 0.5) * 1.5;
    sincos(angle, sineAngle, cosineAngle);
    float nextY = y * sineAngle + z * cosineAngle;
    float nextZ = y * cosineAngle - z * sineAngle;
    y = nextY;
    z = nextZ;

    angle = -1.0 + cos(tm * 3.1 + 0.5);
    sincos(angle, sineAngle, cosineAngle);
    float nextX = x * sineAngle + y * cosineAngle;
    nextY = x * cosineAngle - y * sineAngle;
    x = nextX;
    y = nextY;

    z -= 0.35;
    angle = cos(tm * 2.3) * 1.75 - 1.05;
    sincos(angle, sineAngle, cosineAngle);
    nextX = x * sineAngle + z * cosineAngle;
    nextZ = x * cosineAngle - z * sineAngle;
    x = nextX;
    z = nextZ;

    angle = cos(tm) * 0.5 - 0.5;
    sincos(angle, sineAngle, cosineAngle);
    nextY = y * cosineAngle - z * sineAngle;
    nextZ = y * sineAngle + z * cosineAngle;
    y = nextY;
    z = nextZ + 2.0;
    return float2(x / z + 0.5, y / z * 1.3 + 0.5);
}

float2 ArmPoint(float sample, float q1, bool lower, bool firstInPair,
                float turnOffset) {
    float tm = q1 - sample * 0.2;
    float sourceY = (firstInPair ? 0.2 : 0.1) + 0.1 * sin(tm);
    if (lower)
        sourceY = -sourceY - 0.1;
    return ProjectArm(sourceY, tm, turnOffset);
}

float2 ToPixels(float2 position, float2 size) {
    float squareSize = max(size.x, size.y);
    // foo_vis_milk2 maps custom-wave y through y*-2+1; its 2D vertex
    // convention has Y=-1 at the top, so preset-space Y is inverted here.
    return 0.5 * size +
           float2(position.x - 0.5, 0.5 - position.y) * squareSize;
}

float2 SmoothPoint(float2 below, float2 current,
                   float2 above, float2 above2) {
    return (-0.15 * below + 1.15 * current +
            1.15 * above - 0.15 * above2) * 0.5;
}


// q1 can exceed one. Map it to [0,1) before packing in RGB8.
// Without a valid marker (initial draw or injection), use the live pose.
float ZoomDrive(float current) {
    if (viewportSize.x < 2.0) return current;
    float3 marker = Previous.Load(int3(1,0,0)).rgb;
    if (any(abs(marker - float3(.12,.59,.84)) >= .005)) return current;
    float unit = dot(Previous.Load(int3(0,0,0)).rgb,
                     float3(1,1.0/255.0,1.0/65025.0));
    return unit / max(1.0 - unit,.000001);
}

[numthreads(512,1,1)]
void main(uint i : SV_GroupIndex) {
    float2 size = max(viewportSize,1.0);
    float q1 = Pose();
    float drive = ZoomDrive(q1);
    if (i == 0u) {
        float3 enc = frac(min(q1/(1.0+q1),.999999)*float3(1,255,65025));
        Wave[ZOOM] = float4(enc - enc.yzz*float3(1.0/255,1.0/255,0),1);
    }
    float u = float(i)/511.0;
    bool first = (i & 1u)==0u;
    positions[i] = ArmPoint(u,q1,false,first,0.0);
    positions[i+512u] = ArmPoint(u,q1,true,first,0.0);
    GroupMemoryBarrierWithGroupSync();
    [unroll] for(uint arm=0; arm<2; ++arm){
        uint j = i + 512u*arm;
        float2 a = positions[j];
        float2 m = SmoothPoint(positions[i==0u ? j : j-1u],a,
                               positions[min(i+1u,511u)+512u*arm],
                               positions[min(i+2u,511u)+512u*arm]);
        Wave[j] = float4(ToPixels(a,size),ToPixels(m,size));
    }
    float t8 = floor(sin(time*2.0)*2.0+3.0);
    float4 dots = -10.0;
    if(sin((q1-u*.2)*128.0*t8)>0.0){
        dots.xy = ToPixels(ArmPoint(u,q1,false,first,1.0),size);
        dots.zw = ToPixels(ArmPoint(u,q1,true,first,1.0),size);
    }
    Wave[DOTS+i] = dots;
    uint w,h;
    Previous.GetDimensions(w,h);
    float2 dims = max(float2(w,h),1.0);
    [loop] for (uint v=i; v<49u*37u; v+=512u) {
        float2 uv = float2(v%49u,v/49u) / float2(48,36);
        Wave[MESH+v] = float4(WarpVertexUV(uv,dims,drive,max(frameStep*.5,.0005)),1);
    }
}`;

    const geometry = constants + layout + `
StructuredBuffer<float4> Wave : register(t3);
struct Varying {
    float4 pos : SV_POSITION;
    nointerpolation float4 colour : COLOR0;
    nointerpolation float4 endColour : COLOR1;
    float2 distanceAlong : TEXCOORD0;
    nointerpolation float extent : TEXCOORD1;
};
float4 Clip(float2 p){
    return float4(p/viewportSize*float2(2,-2)+float2(-1,1),0,1);
}
float4 Tint(uint j) {
    float3 phase = (j&1u)==0u ? float3(0,2.1,4.2) : float3(1.1,3.1,5.2);
    float u = float(j)/511.0;
    return float4(.5+.5*sin(time+phase),u*u);
}
`;
    const lineVS = geometry + `
Varying main(uint id:SV_VertexID, uint instance:SV_InstanceID) {
    uint halfIndex = instance%1022u;
    uint j = halfIndex>>1u;
    uint k = j + (instance/1022u)*512u;
    float4 pair = Wave[k];
    bool second = (halfIndex&1u)!=0u;
    float2 a = second ? pair.zw : pair.xy;
    float2 b = second ? Wave[k+1u].xy : pair.zw;
    float len = length(b-a);
    float2 tangent = len>1e-6 ? (b-a)/len : float2(1,0);
    float2 side = float2(-tangent.y,tangent.x);
    float x = (id & 1u) ? len+1.1 : -1.1;
    float y = (id & 2u) ? 1.1 : -1.1;
    Varying o;
    o.pos = Clip(a+tangent*x+side*y);
    o.distanceAlong = float2(x,y);
    o.extent = len;
    float4 ca=Tint(j), cb=second ? Tint(j+1u) : ca;
    o.colour = ca;
    o.endColour = cb;
    return o;
}`;
    const linePS = constants + `
float4 main(float4 pos:SV_POSITION, nointerpolation float4 ca:COLOR0, nointerpolation float4 cb:COLOR1,
            float2 xy:TEXCOORD0, nointerpolation float len:TEXCOORD1):SV_Target {
    float4 colour=lerp(ca,cb,saturate(xy.x/max(len,1e-5)));
    float2 delta=float2(xy.x-clamp(xy.x,0.0,len),xy.y);
    float coverage = 1.0-smoothstep(.15,1.10,length(delta));
    float a = coverage*saturate(colour.a);
    if(frameStep<2.0) a = 1.0-pow(1.0-a,frameStep*.5);
    return float4(saturate(colour.rgb)*a,a);
}`;
    const dotVS = geometry + `
Varying main(uint id:SV_VertexID, uint instance:SV_InstanceID) {
    uint j=instance%512u;
    float4 pair=Wave[DOTS+j];
    float2 p=instance<512u ? pair.xy : pair.zw;
    float width=viewportSize.x>=1024.0 ? 3.0 : 2.0;
    float2 corner=float2(id&1u,id>>1u)-.5;
    float u=float(j)/511.0;
    Varying o;
    o.pos=Clip(p+corner*width);
    o.colour=float4(Tint(1u).rgb*(instance<512u ? u : u*u)*(.5*frameStep),0);
    o.endColour=0;
    o.distanceAlong=0;
    o.extent=0;
    return o;
}`;
    const dotPS = `
float4 main(float4 pos:SV_POSITION,nointerpolation float4 colour:COLOR0):SV_Target {
    return colour;
}`;

    // Write after the ribbons and dots, outside the warp blur input.
    const zoomVS = constants + `
float4 main(uint id : SV_VertexID) : SV_POSITION {
    float2 p = float2(id & 1u,id >> 1u) * float2(2,1);
    if (viewportSize.x < 2.0) p = 0;
    return float4(p / viewportSize * float2(2,-2) + float2(-1,1),0,1);
}`;
    const zoomPS = `
StructuredBuffer<float4> Wave : register(t3);
float4 main(float4 p : SV_POSITION) : SV_Target {
    return p.x < 1 ? Wave[${zoomSlot}u] : float4(.12,.59,.84,1);
}`;

    const warpShader = `
Texture2D Previous : register(t0);

cbuffer FeedbackConstants : register(b0) {
    float2 viewportSize;
    float time;
    float frameStep;
};

struct VS_OUTPUT {
    float4 clipSpacePos : SV_POSITION;
    float4 sceneSpacePos : SCENE_POS;
    float4 texelSpacePos : TEXEL_POS;
};

` + layout + `
StructuredBuffer<float4> Wave : register(t3);

float3 MeshAt(uint v, float2 size, float step30) {
    float4 data = Wave[MESH+v];
    // Missing PCM skips compute. The background still advances.
    [branch] if (data.w == 0.0) {
        float q1 = 0.0;
        return WarpVertexUV(float2(v%49u,v/49u)/float2(48,36),size,q1,step30);
    }
    return data.xyz;
}

float3 Mesh(float2 uv, float2 size, float step30) {
    float2 scaled = saturate(uv) * float2(48,36);
    float2 cell = min(floor(scaled),float2(47,35));
    float2 f = scaled - cell;
    uint v = (uint)cell.x + (uint)cell.y * 49u;
    bool lower = f.x + f.y <= 1.0;
    float3 weight = lower ? float3(1.0-f.x-f.y,f.x,f.y)
                          : float3(1.0-f.y,1.0-f.x,f.x+f.y-1.0);
    float3 a = MeshAt(lower ? v : v+1u,size,step30);
    float3 b = MeshAt(lower ? v+1u : v+49u,size,step30);
    float3 c = MeshAt(lower ? v+49u : v+50u,size,step30);
    return weight.x*a + weight.y*b + weight.z*c;
}

float3 HistoryPointWrap(float2 uv, float2 size) {
    int2 dimensions = max(int2(size), int2(1, 1));
    float2 wrapped = frac(uv);
    int2 pixel = min(int2(floor(wrapped * size)), dimensions - 1);
    if (dimensions.x >= 2 && pixel.y == 0 && pixel.x < 2) return 0;
    return Previous.Load(int3(pixel, 0)).rgb;
}

// One duplicated border texel implements wrap on the linear clamp sampler.
Texture2D<float4> Grain : register(t1);
SamplerState GrainSampler : register(s1);
float3 NoiseLq(float2 uv) {
    return Grain.SampleLevel(GrainSampler, (frac(uv)*256.0+1.0)/258.0, 0).rgb;
}
float2 RandomFrameOffset() {
    float frame = floor(max(time, 0.0) * 30.0);
    return frac(sin(frame * float2(12.9898, 78.233) +
                    float2(37.719, 19.913)) * 43758.5453123);
}

float4 main(VS_OUTPUT input) : SV_Target {
    float2 size = max(viewportSize, float2(1.0, 1.0));
    float2 p = input.sceneSpacePos.xy;
    if (size.x >= 2.0 && p.y < 1.0 && p.x < 2.0) {
        if (Wave[MESH].w == 0.0) return Previous.Load(int3(int2(p),0));
        return float4(0,0,0,1);
    }
    float2 uvOriginal = p / size;
    float2 baseUv = input.texelSpacePos.xy;
    float step30 = max(frameStep * 0.5, 0.0005);

    float3 mesh = Mesh(uvOriginal,size,step30);
    float2 uv = baseUv + (mesh.xy - uvOriginal);
    // Custom warp shader. sampler_noise_lq is bilinear-wrap; sampler_pw_main
    // is point-wrap. The noise field changes on the 30 Hz clock.
    float2 noiseUv = RandomFrameOffset() + uv * size / 256.0;
    float3 noise = NoiseLq(noiseUv) * 2.0 - 1.0;
    float3 history = HistoryPointWrap(uv + noise.yz * 0.5 / size, size);
    float radius = mesh.z;
    float warped = history.r + (0.59 - 0.1 * radius) * noise.r;
    warped = saturate((warped - 0.5) * 3.0 + 0.25);

    // A fractional feedback step blends the nonlinear custom pass with its
    // input; at 30 Hz step30 is one and the preset body is reproduced exactly.
    float3 result = lerp(history, warped.xxx, saturate(step30));

    return float4(result,1);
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
float4 main(PSInput p) : SV_Target {
    if (viewportSize.x >= 2.0 && p.pos.x < 2 && p.pos.y < 1) return float4(0,0,0,1);
    float2 uv=p.tex.xy;
    float3 c=Tap(uv)+.4*Blur1.SampleLevel(LinearFilter,uv,0).rgb;
    return float4(saturate(pow(max(c,0.0),float3(.5,.8,1.7))),1);
}`;
    return {
        name: "0119", sourceId: 5, source, updateIntervalMs,
        renderer: {
            compute: { shader: compute, count: zoomSlot + 1, groups: 1 },
            geometry: [
                { vertex: lineVS, pixel: linePS, topology: "triangle-strip", vertexCount: 4, instanceCount: 2044 },
                { vertex: dotVS, pixel: dotPS, topology: "triangle-strip", vertexCount: 4, instanceCount: 1024 },
                { vertex: zoomVS, pixel: zoomPS, topology: "triangle-strip", vertexCount: 4 }
            ],
            feedbackIntervalMs: 1000 / 30, feedbackPreview: true,
            passes: [
                { shader: horizontal, input: "warp", scale: 0.5 },
                { shader: vertical, input: 0, scale: 0.25 }
            ],
            feedback: { shader: warpShader, textures: [presetDir + "textures\\noise_lq.png"] },
            post: { shader: compShader, inputs: [1] }
        }
    };
};
