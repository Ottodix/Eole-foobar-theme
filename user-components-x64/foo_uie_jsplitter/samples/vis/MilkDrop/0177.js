// MilkDrop 0177 — Bipolar lens. The opaque lines1 decal covers the entire viewport at every aspect ratio.
// Keep the texture-backed feedback and update the audio registers, orbiting fans and borders every draw.
MilkDropPresets["0177"] = function (TARGET_FPS) {
    const source = {
        "leftChannel": 0,
        "rightChannel": 1,
        "durationMs": 40,
        "points": 1024,
        "relativeBandAnalysis": true
    };
    const vertex0 = `
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
Texture2D<float> RelativeBands:register(t2);
struct Fan { float4 pos:SV_POSITION;float4 colour:COLOR0; };
Fan main(uint id:SV_VertexID,uint k:SV_InstanceID){
    float2 center=.5;
    float radius=.06623,angle=time*.6;
    float4 style=float4(0,0,0,26.0/255);
    float a=.785398163+angle+6.283185307*(k+(id==2u?1u:0u))/30;
    float2 pos=float2(center.x,1-center.y)*viewportSize;
    if(id!=0u)pos+=.5*min(viewportSize.x,viewportSize.y)*radius*float2(cos(a),sin(a));
    Fan o;
    o.pos=float4(pos/viewportSize*float2(2,-2)+float2(-1,1),0,1);
    o.colour=id==0u?style:0;
    return o;
}`;

    const pixel0 = `
float4 main(float4 p:SV_POSITION,float4 c:COLOR0):SV_Target{
    if(p.y<1 && p.x<16)discard;
    return c;
}`;

    const vertex1 = `
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
Texture2D<float> RelativeBands:register(t2);
struct Fan { float4 pos:SV_POSITION;float4 colour:COLOR0;float weight:TEXCOORD0; };
Fan main(uint id:SV_VertexID,uint k:SV_InstanceID){
    float2 center=.5;
    float radius=.06623,angle=time*.6;
    float4 style=float4(0,0,0,26.0/255);
    uint shape=k/40u;
    bool group1=shape<4u;
    uint j=group1?shape:(shape==4u?0u:shape-5u);
    float orbit=shape==4u?time+2.09:(j?time/max(j,1u)*(group1?.7:1):0);
    center+=float2(.225*sin(orbit),.3*cos(orbit));
    if(shape!=4u)center*=1+(group1?-.4:.4)*float2(sin(time),cos(time));
    uint band=group1?4u:(shape==4u?3u:5u);
    radius=(shape>4u?.07419:.1)*max(RelativeBands.Load(int3(band,0,0)).r,0);
    angle=0;
    style=float4(floor((.5+.5*sin(time*15+float3(0,4.188,2.094)))*255+.5)/255,0);
    float a=.785398163+angle+6.283185307*(k%40u+(id==2u?1u:0u))/40;
    float2 pos=float2(center.x,1-center.y)*viewportSize;
    if(id!=0u)pos+=.5*min(viewportSize.x,viewportSize.y)*radius*float2(cos(a),sin(a));
    Fan o;
    o.pos=float4(pos/viewportSize*float2(2,-2)+float2(-1,1),0,1);
    o.colour=id==0u?style:0;
    o.weight=id==0u?1:0;
    return o;
}`;

    const pixel1 = `
float4 main(float4 p:SV_POSITION,float4 c:COLOR0,float weight:TEXCOORD0):SV_Target{
    if(p.y<1 && p.x<16)discard;
    return c*weight;
}`;

    const vertex2 = `
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
float4 Clip(float2 p) {
    return float4(p/viewportSize*float2(2,-2)+float2(-1,1),0,1);
}
struct Sprite { float4 pos:SV_POSITION; float4 colour:COLOR0; };
Sprite main(uint id:SV_VertexID,uint k:SV_InstanceID) {
    float2 corner=float2(id&1u,id>>1u);
    Sprite o;
    float2 t=corner;
    if(k<2u)t.y=(k==0u?0:.95)+t.y*.05;
    else t=float2((k==2u?0:.95)+t.x*.05,.05+.90*t.y);
    o.pos=Clip(t*viewportSize);
    o.colour=0;
    return o;
}`;

    const pixel2 = `
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
float4 main(float4 p:SV_POSITION):SV_Target{
    if(p.y<1&&p.x<16)discard;
    float2 uv=p.xy/viewportSize;
    return any(min(uv,1-uv)<.025)?float4(0,0,0,.6):float4(.4,0,0,.4);
}`;

    const vertex3 = `
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
float4 Clip(float2 p) {
    return float4(p/viewportSize*float2(2,-2)+float2(-1,1),0,1);
}
struct Sprite { float4 pos:SV_POSITION; float4 colour:COLOR0; };
Sprite main(uint id:SV_VertexID,uint k:SV_InstanceID) {
    float2 corner=float2(id&1u,id>>1u);
    Sprite o;
    o.pos=Clip(corner*float2(6,1));o.colour=0;
    return o;
}`;

    const pixel3 = `
Texture2D<float> RelativeBands : register(t2);
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
float3 PackUnit(float value) {
    float3 packed = frac(min(saturate(value), .999999) *
                         float3(1.0, 255.0, 65025.0));
    return packed - packed.yzz *
        float3(1.0 / 255.0, 1.0 / 255.0, 0.0);
}
float3 PackPositive(float value) {
    value = max(value, 0.0);
    return PackUnit(value / (1.0 + value));
}
float4 main(float4 p:SV_POSITION):SV_Target{
    return float4(PackPositive(RelativeBands.Load(int3((uint)p.x,0,0)).r),1);
}`;

    const feedback = `
Texture2D Previous : register(t0);
Texture2D SpriteTexture : register(t1);
SamplerState SpriteSampler : register(s1);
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
static const float3 MAGIC_A = float3(.1725, .5333, .9137);
static const float3 MAGIC_B = float3(.8275, .2314, .6745);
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
float3 PackSigned(float value) {
    return PackUnit(.5 + .5 * value / (1.0 + abs(value)));
}
float UnpackSigned(float3 packed) {
    float mapped = UnpackUnit(packed) * 2.0 - 1.0;
    return mapped / max(1.0 - abs(mapped), .00001);
}
float4 State(int index) {
    return Previous.Load(int3(index, 0, 0));
}
float Audio(int band) {
    return UnpackPositive(State(band).rgb);
}
float3 BurnSprite(float2 uv, float2 size) {
    const float spriteScale = 1.78;
    const float imageAspect = 1000.0 / 1109.0;
    float2 halfExtent = spriteScale.xx;
    halfExtent.x *= imageAspect;
    float viewportAspect = size.x / max(size.y, 1.0);
    float2 center = float2(-.0375, -.0375);
    if (viewportAspect > 1.0) {
        halfExtent.y *= viewportAspect;
        center.y *= viewportAspect;
    } else {
        halfExtent.x /= viewportAspect;
        center.x /= viewportAspect;
    }
    float2 clip = float2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
    float2 local = (clip - center) / halfExtent;
    float2 spriteUv = float2(local.x * .5 + .5, .5 - local.y * .5);
    float3 source = SpriteTexture.SampleLevel(SpriteSampler,spriteUv,0).rgb;
    return source * (128.0 / 255.0);
}
float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1.0, 1.0));
    float step30 = max(frameStep * .5, .0001);
    int2 pixel = int2(floor(input.sceneSpacePos.xy));
    [branch] if (pixel.y == 0 && pixel.x < PRIVATE_WIDTH) {
        bool initialized =
            all(abs(State(14).rgb - MAGIC_A) < .012) &&
            all(abs(State(15).rgb - MAGIC_B) < .012);
        float bass = initialized ? Audio(0) : 0.0;
        float mid = initialized ? Audio(1) : 0.0;
        float treb = initialized ? Audio(2) : 0.0;
        float retention = pow(.99, step30);
        float inputWeight = 2.0 * (1.0 - retention);
        float bb = (initialized ? UnpackPositive(State(6).rgb) : 0.0) *
                   retention + bass * inputWeight;
        float mm = (initialized ? UnpackPositive(State(7).rgb) : 0.0) *
                   retention + mid * inputWeight;
        float tt = (initialized ? UnpackPositive(State(8).rgb) : 0.0) *
                   retention + treb * inputWeight;
        float maximum = max(max(bb, mm), tt);
        float minimum = min(min(bb, mm), tt);
        float range = maximum - minimum;
        float3 normalized = range > .000001
            ? (float3(bb, mm, tt) - minimum) / range : 0.0;
        float bm = initialized ? UnpackSigned(State(9).rgb) : 0.0;
        float mt = initialized ? UnpackSigned(State(10).rgb) : 0.0;
        bm += (normalized.x - normalized.y) *
              (2.0 / 30.0) * step30;
        mt += (normalized.y - normalized.z) *
              (2.0 / 30.0) * step30;
        if (pixel.x < 6) return 0.0;
        if (pixel.x == 6) return float4(PackPositive(bb), 1.0);
        if (pixel.x == 7) return float4(PackPositive(mm), 1.0);
        if (pixel.x == 8) return float4(PackPositive(tt), 1.0);
        if (pixel.x == 9) return float4(PackSigned(bm), 1.0);
        if (pixel.x == 10) return float4(PackSigned(mt), 1.0);
        if (pixel.x == 14) return float4(MAGIC_A, 1.0);
        if (pixel.x == 15) return float4(MAGIC_B, 1.0);
        return 0.0;
    }
    float2 original = input.texelSpacePos.xy;
    float3 result=BurnSprite(original,size);
    return float4(saturate(result), 1.0);
}`;

    const post = `
SamplerState LinearSampler:register(s0);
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
static const float INV_TWO_PI = .159154943091895;
static const int PRIVATE_WIDTH = 16;
float UnpackUnit(float3 packed) {
    return dot(packed, float3(1.0, 1.0 / 255.0, 1.0 / 65025.0));
}
float UnpackSigned(float3 packed) {
    float mapped = UnpackUnit(packed) * 2.0 - 1.0;
    return mapped / max(1.0 - abs(mapped), .00001);
}
int WrapIndex(int value, int count) {
    int wrapped = value % count;
    return wrapped < 0 ? wrapped + count : wrapped;
}
float3 CanvasTexel(int2 pixel, int2 dimensions) {
    pixel = int2(WrapIndex(pixel.x, dimensions.x),
                 WrapIndex(pixel.y, dimensions.y));
    if (pixel.y == 0 && pixel.x < PRIVATE_WIDTH) return 0.0;
    return Frame.Load(int3(pixel, 0)).rgb;
}
float3 Canvas(float2 uv, float2 size) {
    float2 tap=frac(uv),loc=tap*size;
    [branch] if(all(loc>=.5) && all(loc<=size-.5) && (loc.y>=1.5 || loc.x>=16.5))
        return Frame.SampleLevel(LinearSampler,tap,0).rgb;
    int2 dimensions = max(int2(size), int2(1, 1));
    float2 texel = uv * size - .5;
    int2 base = int2(floor(texel));
    float2 f = frac(texel);
    float3 top = lerp(CanvasTexel(base, dimensions),
        CanvasTexel(base + int2(1, 0), dimensions), f.x);
    float3 bottom = lerp(CanvasTexel(base + int2(0, 1), dimensions),
        CanvasTexel(base + int2(1, 1), dimensions), f.x);
    return lerp(top, bottom, f.y);
}
float2 ComplexDivide(float2 numerator, float2 denominator) {
    float divisor = max(dot(denominator, denominator), 1e-8);
    return float2(
        numerator.x * denominator.x + numerator.y * denominator.y,
        numerator.y * denominator.x - numerator.x * denominator.y) /
        divisor;
}
float2 Polar(float2 domain, float2 center) {
    float2 c = domain - center;
    return float2(atan2(c.x, c.y), max(length(c), 1e-7));
}
float2 PolarLog(float2 domain, float2 center, float fins,
                float logFactor, float2 coordinate) {
    float2 polar = Polar(domain, center);
    return float2(polar.x * fins + coordinate.x,
                  logFactor * log(1.0 / polar.y) + coordinate.y);
}
float2 Moebius(float2 domain, float2 zeroPoint,
               float2 infinityPoint, float zoom) {
    return ComplexDivide((domain - zeroPoint) * zoom,
                         domain - infinityPoint) + .5;
}
float2 BipolarLog(float2 domain, float2 northPole, float2 southPole,
                  float fins, float logFactor, float2 coordinate) {
    float2 transformed = Moebius(domain, northPole, southPole, 1.0);
    return PolarLog(transformed, .5, fins, logFactor, coordinate) *
           float2(INV_TWO_PI, 1.0);
}
float2 LensHalfSphere(float2 domain, float2 position,
                      float radius, float refractivity) {
    float2 polar = Polar(domain, position);
    float cone = saturate(1.0 - polar.y / radius);
    float halfSphere = sqrt(max(0.0, 1.0 - (cone - 1.0) * (cone - 1.0)));
    float angle = atan2(1.0 - cone, halfSphere);
    float refractedAngle = angle -
        asin(clamp(sin(angle) / refractivity, -1.0, 1.0));
    float cosine = cos(refractedAngle);
    cosine = abs(cosine) < 1e-6 ? (cosine < 0.0 ? -1e-6 : 1e-6) : cosine;
    float distance = 1.0 - cone -
        sin(refractedAngle) * halfSphere / cosine;
    float2 refracted = position +
        float2(sin(polar.x), cos(polar.x)) * distance * radius;
    return polar.y < radius ? refracted : domain;
}
float2 MirrorCut(float2 uv) {
    return .5 + (1.0 - abs(frac(uv * .5) * 2.0 - 1.0) - .5) * .995;
}
float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1.0, 1.0));
    float2 aspect = min(float2(1.0, 1.0),
                        float2(size.x / size.y, size.y / size.x));
    float bm = UnpackSigned(Frame.Load(int3(9, 0, 0)).rgb);
    float mt = UnpackSigned(Frame.Load(int3(10, 0, 0)).rgb);
    float2 coordinate = float2(-bm, .1 * mt);
    float2 uv = .5 + (input.texelSpacePos.xy - .5) *
                       float2(1.0 / aspect.y, 1.0 / aspect.x);
    uv = BipolarLog(uv, float2(0.0, .5), float2(1.0, .5),
                    4.0, .55, coordinate);
    uv = MirrorCut(uv);
    uv = LensHalfSphere(uv, .5, .5, 3.0).yx;
    uv = BipolarLog(uv, float2(0.0, .5), float2(1.0, .5),
                    4.0, .55, coordinate).yx;
    uv = MirrorCut(uv);
    return float4(saturate(Canvas(uv, size) * 1.8), 1.0);
}`;

    return {
        name: "0177", seedFeedback: false, sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-list', vertexCount: 3, instanceCount: 30 },
                { vertex: vertex1, pixel: pixel1, topology: 'triangle-list', vertexCount: 3, instanceCount: 400 },
                { vertex: vertex2, pixel: pixel2, topology: 'triangle-strip', vertexCount: 4, instanceCount: 4 },
                { vertex: vertex3, pixel: pixel3, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1 }
            ],
            feedback: { shader: feedback, textures: [presetDir + "textures\\lines1.jpg"] },
            post
        }
    };
};
