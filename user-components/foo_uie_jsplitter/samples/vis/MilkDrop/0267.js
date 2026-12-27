// MilkDrop 0267 — beat-steered feedback with orbiting additive discs.
//
// Original: original/0267.milk (PSVERSION_WARP=3, PSVERSION_COMP=3).
// Eleven custom-shape instances inject audio-reactive light into a nonlinear
// feedback field. The built-in mode-0 wave has alpha .001 and is below the
// modern renderer's visibility threshold. Blur1 uses only the green channel.
MilkDropPresets["0267"] = function (TARGET_FPS) {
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
`;
    const layout = `
static const uint MESH = 16u;
`;
    const compute = constants + layout + `
Texture2D<float> RelativeBands : register(t2);
Texture2D<float4> Previous : register(t3);
RWStructuredBuffer<float4> Scene : register(u0);
static const float3 MAGIC = float3(.1725, .5333, .9137);
static const int PRIVATE_WIDTH = 16;

float3 PackUnit(float value) {
    float3 packed = frac(min(saturate(value), .999999) *
                         float3(1.0, 255.0, 65025.0));
    return packed - packed.yzz *
        float3(1.0 / 255.0, 1.0 / 255.0, 0.0);
}
float UnpackUnit(float3 packed) {
    return dot(packed, float3(1.0, 1.0 / 255.0, 1.0 / 65025.0));
}
float3 PackPositive(float value) {
    value = max(value, 0.0);
    return PackUnit(value / (1.0 + value));
}
float UnpackPositive(float3 packed) {
    float value = min(UnpackUnit(packed), .99999);
    return value / max(1.0 - value, .00001);
}
float PackPositiveChannel(float value) {
    value = max(value, 0.0);
    return value / (1.0 + value);
}
float UnpackPositiveChannel(float packed) {
    packed = min(saturate(packed), .999);
    return packed / max(1.0 - packed, .001);
}
float3 PackPositiveChannels(float3 value) {
    value = max(value, 0.0);
    return value / (1.0 + value);
}
float3 UnpackPositiveChannels(float3 packed) {
    packed = min(saturate(packed), .999);
    return packed / max(1.0 - packed, .001);
}
float4 State(int index) {
    return Previous.Load(int3(index, 0, 0));
}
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
    float exponent = pow(1.21, radius * 2.0 - 1.0);
    float zoomStep = pow(max(zoom30, .05), exponent * step30);
    float2 stretchStep = pow(float2(1.14989, 1.09), step30);
    float2 target = .5 + (original - .5) * aspect;
    target = .5 + (target - .5) / zoomStep;
    target = center + (target - center) / stretchStep;
    float warpTime = time * 1.62;
    float4 factors = float4(
        11.68 + 4.0 * cos(warpTime * 1.413 + 10.0),
         8.77 + 3.0 * cos(warpTime * 1.113 + 7.0),
        10.54 + 3.0 * cos(warpTime * 1.233 + 3.0),
        11.49 + 4.0 * cos(warpTime * .933 + 5.0));
    // Built-in warp phases use the mesh's explicit Y-up vertex convention;
    // the resulting V displacement is then applied in texture space.
    float2 scaled = vertex / 1.846;
    float warpX = sin(warpTime * .333 + scaled.x * factors.x -
                      scaled.y * factors.w) +
                  cos(warpTime * .753 - scaled.x * factors.y +
                      scaled.y * factors.z);
    float warpY = cos(warpTime * .375 - scaled.x * factors.z -
                      scaled.y * factors.y) +
                  sin(warpTime * .825 + scaled.x * factors.x +
                      scaled.y * factors.w);
    target += .0086 * .0035 * step30 * float2(warpX, warpY);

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

float Band(int i) {return max(RelativeBands.Load(int3(i,0,0)).r,0.0);}
[numthreads(256,1,1)]
void main(uint i:SV_GroupIndex) {
    uint width,height;
    Previous.GetDimensions(width,height);
    float2 size=max(float2(width,height),1.0);
    float step30=max(frameStep*.5,.0001);
    bool initialized=all(abs(State(15).rgb-MAGIC)<.012);
    float bass=Band(0),mid=Band(1),treb=Band(2);
    float bassAtt=Band(3),midAtt=Band(4),trebAtt=Band(5);
    if(i<6u) Scene[i]=float4(PackPositive(Band(int(i))),1);
    float decMed = pow(.8, step30);
    float decSlow = pow(.862, step30);
    float beat = (bass + mid + treb) / 3.0;
    float average = initialized ? UnpackPositive(State(6).rgb) : 0.0;
    float peak = initialized ? UnpackPositive(State(7).rgb) : 0.0;
    float age = initialized ? UnpackPositive(State(8).rgb) : 0.0;
    average = average * decSlow + beat * (1.0 - decSlow);
    age += step30 / 30.0;
    bool isBeat = beat > .22 + average + peak && age > .22;
    if (isBeat) age = 0.0;
    peak = isBeat ? beat : peak * decMed;

    float4 indexState = State(9);
    // Fixed representatives of per_frame_init rand(8). State survives FPS
    // switches, so the values are selected only on a genuine preset reset.
    float index = initialized ? floor(indexState.r * 8.0 + .5) : 3.0;
    // Use the common rand(8) branch where bnot(index2 % 3) is initially
    // false. This starts at the preset's fixed off-centre (.44,.38), producing
    // the reference sideward sweep; later index wraps still enable the moving
    // centre periodically.
    float index2 = initialized ? floor(indexState.g * 8.0 + .5) : 5.0;
    if (isBeat) {
        index = fmod(index + 1.0, 8.0);
        if (index < .5) index2 = fmod(index2 + 1.0, 8.0);
    }
    float p1 = initialized ? UnpackPositive(State(10).rgb) : 0.0;
    float p2 = initialized ? UnpackPositive(State(11).rgb) : 0.0;
    if (isBeat && index < .5) p1 += 1.0;
    p2 = decMed * p2 + (1.0 - decMed) * p1;
    float rotationPhase = p2 * 3.330088212805 * .5;
    float q1 = cos(rotationPhase), q2 = sin(rotationPhase);

    // Fixed representative of per_frame_init trel=rand(10).
    float trel = initialized ? UnpackPositive(State(12).rgb) : 4.0;
    float trelFiltered = initialized ? UnpackPositive(State(13).rgb) : trel;
    float3 smoothBands = initialized
        ? UnpackPositiveChannels(State(14).rgb) : 0.0;
    // per_frame uses the preceding bass_/mid_/treb_ values for trel, then
    // updates the three filters later in the same frame.
    trel += dot(smoothBands, 1.0) * step30 / 90.0;
    trelFiltered = trelFiltered * decMed + (1.0 - decMed) * trel;
    float bandRetention = pow(.79, step30);
    smoothBands = smoothBands * bandRetention +
        (1.0 - bandRetention) * float3(bassAtt, midAtt, trebAtt);
    float rota = initialized ? UnpackPositiveChannel(indexState.b) : 0.0;
    rota = rota * decMed + (1.0 - decMed) * peak * .5;

    if(i==0u) {
        Scene[6] = float4(PackPositive(average), 1.0);
        Scene[7] = float4(PackPositive(peak), 1.0);
        Scene[8] = float4(PackPositive(age), 1.0);
        Scene[9] = float4(index / 8.0,
            index2 / 8.0, PackPositiveChannel(rota), 1.0);
        Scene[10] = float4(PackPositive(p1), 1.0);
        Scene[11] = float4(PackPositive(p2), 1.0);
        Scene[12] = float4(PackPositive(trel), 1.0);
        Scene[13] = float4(PackPositive(trelFiltered), 1.0);
        Scene[14] = float4(
            PackPositiveChannels(smoothBands), 1.0);
        Scene[15] = float4(MAGIC, 1.0);
    }

    float mask = fmod(index2, 3.0) < .5 ? 1.0 : 0.0;
    float2 center = float2(
        .44 + .25 * sin(trelFiltered * 12.0) * mask,
        .38 + .49 * cos(trelFiltered * 6.0) * mask);
    float zoom30 = .76 + .046 * q1 * (50.0 / 30.0);
    float rotation30 = (.032 * q1 + rota * q2 / 8.0) * (50.0 / 30.0);
    float2 translation30 = float2(.0144 * q1, .014 * q2) *
                           (50.0 / 30.0) * average;
    [loop] for(uint k=i;k<49u*37u;k+=256u) {
        float2 original=float2(k%49u,k/49u)/float2(48,36);
        Scene[MESH+k]=float4(WarpVertex(original,size,step30,center,zoom30,rotation30,translation30),0,1);
    }
}`;
    const headerVS=constants + `
float4 main(uint id:SV_VertexID):SV_POSITION {
    float2 p=float2(id&1u,id>>1u)*float2(16,1);
    return float4(p/viewportSize*float2(2,-2)+float2(-1,1),0,1);
}`;
    const headerPS=`
StructuredBuffer<float4> Scene : register(t3);
float4 main(float4 p:SV_POSITION):SV_Target {
    return float4(Scene[uint(p.x)].rgb,1);
}`;

    const fan = `
struct Fan {
    float4 pos:SV_POSITION;
    float weight:TEXCOORD0;
    nointerpolation float4 tint:COLOR0;
};
`;
    const fanVS = constants + fan + `
Texture2D<float> RelativeBands : register(t2);
float Quantize(float value) {
    return floor(saturate(value) * 255.0 + .5) / 255.0;
}
float3 Quantize(float3 value) {
    return floor(saturate(value) * 255.0 + .5) / 255.0;
}
Fan main(uint id:SV_VertexID,uint instance:SV_InstanceID) {
    float2 size=max(viewportSize,1.0);
    float step30=max(frameStep*.5,.0001);
    float bassAtt = max(RelativeBands.Load(int3(3, 0, 0)).r, 0.0);
    float midAtt = max(RelativeBands.Load(int3(4, 0, 0)).r, 0.0);
    float trebAtt = max(RelativeBands.Load(int3(5, 0, 0)).r, 0.0);

    // Keep the 30-Hz frame-driven colour equations smooth at higher rates.
    float frame30 = time * 30.0;
    float phase = frame30 * .5;
    // Above 120 Hz, preserve the established emission per second instead
    // of continuing the sqrt compensation with an ever-growing gain.
    float emission = saturate(step30) / sqrt(max(saturate(step30), .25));
    float2 center=.5;
    float radius=.06623;
    float4 tint=float4(0,0,0,Quantize(.1));
    if(instance>=1u && instance<=4u) {
        float3 color1 = Quantize(float3(
            .5 + .5 * sin(phase),
            .5 + .5 * sin(phase + 4.188),
            .66 + .66 * sin(frame30 * .66 + 2.2615)));
        int instance1=int(instance)-1;
        float orbit = (float)(instance1 != 0) * time /
                      max((float)instance1, 1.0);
        float x = .5 + .225 * sin(orbit * .7);
        float y = .54 + .36 * cos(orbit * .62);
        x -= .4 * x * sin(time);
        y -= .44 * y * cos(time);
        center=float2(x,y);
        radius=.1*midAtt;
        tint=float4(color1*emission,0);
    } else if(instance==5u) {
        float3 color2 = Quantize(float3(
            .5 + .5 * sin(phase),
            .427 + .427 * sin(frame30 * .427 + 3.9367),
            .5 + .5 * sin(phase + 2.094)));
        center=float2(.39+.1822*sin(time+1.693), .5+.3*cos(time+2.09));
        radius=.1*bassAtt;
        tint=float4(color2*emission,0);
    } else if(instance>5u) {
        int instance3=int(instance)-6;
        float3 color3 = Quantize(.5 + .5 * float3(
            sin(phase), sin(phase + 4.188), sin(phase + 2.094)));
        float orbit = (float)(instance3 != 0) * time /
                      max((float)instance3, 1.0);
        float x = .5 + .225 * sin(orbit);
        float y = .41 + .35 * cos(orbit);
        x += .47 * x * sin(time);
        y += .4 * y * cos(time);
        center=float2(x,y);
        radius=.07419*trebAtt;
        tint=float4(color3*emission,0);
    }
    uint sides=instance==0u?30u:40u;
    uint triangleIndex=id/3u,corner=id%3u;
    float angle=.78539816+(instance==0u?.12*frame30:0.0)
              +6.28318531*float((triangleIndex+(corner==2u?1u:0u))%sides)/float(sides);
    float rim=(corner==0u || triangleIndex>=sides)?0.0:1.0;
    Fan o;
    float2 offset=float2(cos(angle),sin(angle))*min(size.x,size.y)/size;
    o.pos=float4(center*2.0-1.0+offset*(rim*radius),0,1);
    o.weight=1.0-rim;
    o.tint=tint;
    return o;
}`;
    const fanPS = constants + fan + `
float4 main(Fan p):SV_Target {
    float alpha=p.weight*p.tint.a;
    if(alpha>0 && frameStep<1.9998) alpha=1.0-pow(saturate(1.0-alpha),max(frameStep*.5,.0001));
    return float4(p.tint.rgb*(p.weight*p.weight),alpha);
}`;

    // Draw the outer border after the shapes. It must not enter this
    // frame's pre-source Blur1 pass. ob_size=.012 in native clip space.
    const borderVS = `
float4 main(uint id:SV_VertexID,uint instance:SV_InstanceID):SV_POSITION {
    float2 p=float2(id&1u,id>>1u)*2.0-1.0;
    p.y=(.994+.006*p.y)*((instance&1u)?1.0:-1.0);
    return float4(instance>=2u?p.yx:p,0,1);
}`;
    const borderPS = `
float4 main(float4 pos:SV_POSITION):SV_Target {return float4(0,0,0,1);}
`;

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
    return float4(min(sum.g/36.6,.97),0,0,1);
}`;
    const vertical = filter + `
float4 main(PSInput input):SV_Target {
    float2 d=PixelSize();
    float2 p=input.tex.xy+float2(d.x,0);
    float2 axis=float2(0,d.y);
    float3 c=(14.2*Pair(p,axis*(12.8/14.2))
             +4.1*Pair(p,axis*(2.0+2.0/4.1)))/36.6;
    float2 margin=min(input.tex.xy,1.0-input.tex.xy);
    c*=1.0-.31+.31*saturate(5.0*sqrt(max(0.0,min(margin.x,margin.y))));
    return float4(c.r,0,0,1);
}`;

    const warpShader = image + layout + `
StructuredBuffer<float4> Scene : register(t3);
// One duplicated border texel implements wrap on the linear clamp sampler.
Texture2D<float4> Grain : register(t1);
SamplerState GrainSampler : register(s1);
float3 NoiseLq(float2 uv) {
    return Grain.SampleLevel(GrainSampler, (frac(uv)*256.0+1.0)/258.0, 0).rgb;
}
float Hash11(float value) {
    return frac(sin(value * 127.1 + 311.7) * 43758.5453);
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


float3 History(float2 uv,float2 size,bool wrapUV) {
    float2 p=wrapUV?frac(uv):saturate(uv);
    if(p.y*size.y<1.5 && p.x*size.x<16.5) {
        if(size.y<=1) return 0;
        p.y=1.5/size.y;
    }
    return Tap(p);
}
float4 main(PSInput input):SV_Target {
    float2 original=input.tex.xy;
    float2 size=max(viewportSize,1.0);
    if(input.pos.y<1 && input.pos.x<16) {
        if(Scene[MESH].w==0.0) return Frame.Load(int3(int2(input.pos.xy),0));
        return float4(0,0,0,1);
    }
    float step30=max(frameStep*.5,.0001);
    float2 uv=MeshUV(original);
    // The custom warp retains only twenty percent of built-in mesh motion.
    uv = lerp(original, uv, .2);

    float2 renderFrame = floor(time * 30.0).xx;
    float2 randomOffset = float2(
        Hash11(renderFrame.x * 1.13 + 14.1),
        Hash11(renderFrame.x * 1.27 + 29.7));
    float2 ditherUv = original * size / 256.0 * 1.5 + randomOffset;
    float3 displaced = History(uv, size, true);
    float luminance = dot(displaced, float3(.299, .587, .114));
    uv.y -= (luminance - .35) * (luminance - .4) *
            32.0 / size.y * step30;
    float3 result = History(saturate(uv), size, false) - .0011 * step30;
    result += (NoiseLq(ditherUv) - .5) * (.0038 * step30);

    return float4(saturate(result), 1.0);
}`;

    const compShader = image + `
Texture2D<float> Field : register(t4);
float Green(float2 uv){ return Field.SampleLevel(LinearFilter,uv,0); }
float4 main(PSInput input):SV_Target {
    if(input.pos.y<1 && input.pos.x<16) return float4(0,0,0,1);
    float2 uv=input.tex.xy;
    float2 d=4.0/viewportSize;
    float2 grad=float2(Green(uv+float2(d.x,0))-Green(uv-float2(d.x,0)),
                       Green(uv+float2(0,d.y))-Green(uv-float2(0,d.y)));
    float2 shifted=saturate(uv-.5*grad);
    if(shifted.y*viewportSize.y<1.5 && shifted.x*viewportSize.x<16.5)
        shifted.y=min(1.0,1.5/viewportSize.y);
    float3 col=lerp(float3(1.4,.8,2)*Tap(shifted).r,float3(1.6,2,3),Green(uv)*.05);
    return float4(saturate(lerp(col,float3(1,.1,-2),Frame.Load(int3(int2(input.pos.xy),0)).b)),1);
}`;
    return {
        name: "0267", sourceId: 5, source, updateIntervalMs,
        renderer: {
            compute: { shader: compute, count: 16 + 49 * 37, groups: 1 },
            geometry: [
                { vertex: fanVS, pixel: fanPS, topology: "triangle-list", vertexCount: 120, instanceCount: 11 },
                { vertex: borderVS, pixel: borderPS, topology: "triangle-strip", vertexCount: 4, instanceCount: 4 },
                { vertex: headerVS, pixel: headerPS, topology: "triangle-strip", vertexCount: 4 }
            ],
            feedbackIntervalMs: 1000 / 30, feedbackPreview: true,
            passes: [
                { shader: horizontal, input: "warp", scale: 0.5, format: "r32f" },
                { shader: vertical, input: 0, scale: 0.25, format: "r32f" }
            ],
            feedback: { shader: warpShader, textures: [presetDir + "textures\\noise_lq.png"] },
            post: { shader: compShader, inputs: [1] }
        }
    };
};
