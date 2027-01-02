// MilkDrop 0218 — Two textured pentagons, mirrored thick ribbons and the outer border.
// Preserve all 512 samples per arm. The two half segments share the starting tint.
MilkDropPresets["0218"] = function (TARGET_FPS) {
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
static const float PI = 3.14159265359;
static const float TWO_PI = 6.28318530718;
static const float Q_PERIOD = 628.318530718;
float UnpackUnitFloat(float3 encoded) {
    return dot(encoded, float3(1.0, 1.0 / 255.0, 1.0 / 65025.0));
}
float2 ProjectArm(float sourceY, float cosTm,
                  float sinEight, float cosEight,
                  float sinTwoMinusHalf, float cosThreeOnePlusHalf,
                  float cosTwoThree) {
    float x = sourceY * cosEight;
    float y = -sourceY * sinEight;
    float z = -0.3;
    float angle = PI + sinTwoMinusHalf * 1.5;
    float sineAngle;
    float cosineAngle;
    sincos(angle, sineAngle, cosineAngle);
    float nextY = y * sineAngle + z * cosineAngle;
    float nextZ = y * cosineAngle - z * sineAngle;
    y = nextY;
    z = nextZ;
    angle = -1.0 + cosThreeOnePlusHalf;
    sincos(angle, sineAngle, cosineAngle);
    float nextX = x * sineAngle + y * cosineAngle;
    nextY = x * cosineAngle - y * sineAngle;
    x = nextX;
    y = nextY;
    z -= 0.35;
    angle = cosTwoThree * 1.75 - 1.05;
    sincos(angle, sineAngle, cosineAngle);
    nextX = x * sineAngle + z * cosineAngle;
    nextZ = x * cosineAngle - z * sineAngle;
    x = nextX;
    z = nextZ;
    angle = cosTm * 0.5 - 0.5;
    sincos(angle, sineAngle, cosineAngle);
    nextY = y * cosineAngle - z * sineAngle;
    nextZ = y * sineAngle + z * cosineAngle;
    y = nextY;
    z = nextZ + 2.0;
    return float2(x / z + 0.5, y / z * 1.3 + 0.5);
}
float2 ToPixels(float2 position, float2 size) {
    float squareSize = max(size.x, size.y);
    return 0.5 * size +
           float2(position.x - 0.5, 0.5 - position.y) * squareSize;
}
float2 SmoothPoint(float2 below, float2 current,
                   float2 above, float2 above2) {
    return (-0.15 * below + 1.15 * current +
            1.15 * above - 0.15 * above2) * 0.5;
}
void ArmPairs(float sample, float q1,
              out float2 upperA, out float2 upperB,
              out float2 lowerA, out float2 lowerB) {
    float tm = q1 - sample * 0.2;
    float sinTm;
    float cosTm;
    float sinEight;
    float cosEight;
    sincos(tm, sinTm, cosTm);
    sincos(tm * 8.0, sinEight, cosEight);
    float sinTwoMinusHalf = sin(tm * 2.0 - 0.5);
    float cosThreeOnePlusHalf = cos(tm * 3.1 + 0.5);
    float cosTwoThree = cos(tm * 2.3);
    upperA = ProjectArm(0.2 + 0.1 * sinTm, cosTm,
        sinEight, cosEight, sinTwoMinusHalf, cosThreeOnePlusHalf, cosTwoThree);
    upperB = ProjectArm(0.1 + 0.1 * sinTm, cosTm,
        sinEight, cosEight, sinTwoMinusHalf, cosThreeOnePlusHalf, cosTwoThree);
    lowerA = ProjectArm(-0.3 - 0.1 * sinTm, cosTm,
        sinEight, cosEight, sinTwoMinusHalf, cosThreeOnePlusHalf, cosTwoThree);
    lowerB = ProjectArm(-0.2 - 0.1 * sinTm, cosTm,
        sinEight, cosEight, sinTwoMinusHalf, cosThreeOnePlusHalf, cosTwoThree);
}
float3 PairColor(float2 a, float2 b) {
    float2 delta = a - b;
    float magnitude = max(length(delta), 1e-5);
    float angle = abs(asin(clamp(delta.x / magnitude, -1.0, 1.0)));
    float colorAngle;
    if (delta.x < 0.0)
        colorAngle = delta.y < 0.0 ? -angle : PI + angle;
    else
        colorAngle = delta.y < 0.0 ? angle : PI - angle;
    return 0.5 + 0.5 * sin(colorAngle + float3(0.0, 1.047197, 2.094395));
}
// Motion belongs to the two complete images. The textures inside each
// recursive copy always use the original full-step sampling transform.
float2 FaceCenter(float q) {
    return .5 + .05 * float2(sin(.5*q),-cos(.63*q));
}
float2 Rotate(float2 v,float2 cs) {
    return float2(cs.x*v.x-cs.y*v.y,cs.y*v.x+cs.x*v.y);
}
float2 Orientation(float q) {
    float a=sin(.15*q);
    return float2(cos(a),sin(a));
}
float OuterWeight(float2 local) {
    // The five normals are half a side beyond the first vertex at pi/4.
    float d=0;
    [unroll] for(int side=0;side<5;side++){
        float angle=PI*.25+(side+.5)*(TWO_PI/5);
        d=max(d,dot(local,float2(cos(angle),sin(angle))));
    }
    return smoothstep(.94,1.18,d/(.5*1.06779*cos(PI/5)));
}
void PrepareMotion(uint i,float2 size,float q0,float qt,float q1,float t,float dq) {
    float2 aspect=float2(min(size.y/size.x,1.0),1);
    // A transition can inject ordinary image colours into the phase header.
    // Bound centre speed plus tip speed against the feather band. Fade to
    // the original stationary blend before the transport mesh can fold.
    float band=(1.18-.94)*.5*1.06779*cos(PI/5);
    float travel=dq*(length(float2(.025/aspect.x,.0315))+.5*1.06779*.15);
    float strength=1-smoothstep(.3*band,.7*band,travel);
    float2 center=FaceCenter(qt),c0=FaceCenter(q0),c1=FaceCenter(q1);
    float2 inv=Orientation(qt)*float2(1,-1);
    float2 rot0=Orientation(q0),rot1=Orientation(q1);
    float s0=pow(1.1,-t),s1=1.1*s0;
    // The two coordinate pairs follow the same moving detail. At the
    // outside both endpoints read exactly the same zoomed history texel.
    [loop] for(uint j=i;j<1813u;j+=512u){
        float2 uv=float2(j%49u,j/49u)/float2(48,36);
        float2 local=Rotate((uv-center)/aspect,inv);
        float outer=OuterWeight(local);
        float2 p0=lerp(c0+aspect*Rotate(local,rot0)*s0,.5+(uv-.5)*s0,outer);
        float2 p1=lerp(c1+aspect*Rotate(local,rot1)*s1,.5+(uv-.5)*s1,outer);
        Wave[2048u+j]=strength*float4(p0-uv,p1-uv);
    }
}
groupshared float2 pos[1024];
[numthreads(512,1,1)]
void main(uint i:SV_GroupIndex) {
    float step30=frameStep*.5;
    float2 size=viewportSize;
    float previousPhase = UnpackUnitFloat(Previous.Load(int3(1, 0, 0)).rgb);
    float phaseIncrement = UnpackUnitFloat(Previous.Load(int3(0, 0, 0)).rgb);
    float phase = frac(previousPhase + phaseIncrement * step30);
    float q1 = phase * Q_PERIOD;
    float u=float(i)/511;
    bool even=(i&1u)==0;
    float2 a,b,c,d;
    ArmPairs(u,q1,a,b,c,d);
    pos[i]=even?a:b;
    pos[i+512]=even?c:d;
    GroupMemoryBarrierWithGroupSync();
    [unroll] for(uint arm=0;arm<2;arm++){
        uint j=i+arm*512u;
        uint odd=arm*512u+(i>0?((i-1u)|1u):1u);
        float3 tint=i==0u?.5+.5*sin(float3(0,1.047197,2.094395)):PairColor(pos[odd-1u],pos[odd]);
        Wave[1024+j]=float4(tint,i==0u?0:1-u);
    }
    GroupMemoryBarrierWithGroupSync();
    pos[i]=ToPixels(a*(even?1:0)+b*(even?0:1),size);
    pos[i+512]=ToPixels(even?c:d,size);
    GroupMemoryBarrierWithGroupSync();
    [unroll] for(uint arm=0u;arm<2u;arm++){
        uint base=arm*512u;
        uint j=i+base;
        float2 m=SmoothPoint(pos[i==0u?j:j-1u],pos[j],
                    pos[base+min(i+1u,511u)],pos[base+min(i+2u,511u)]);
        Wave[j]=float4(pos[j],m);
    }
    if(step30<1.0){
        PrepareMotion(i,size,previousPhase*Q_PERIOD,q1,
            frac(previousPhase+phaseIncrement)*Q_PERIOD,step30,phaseIncrement*Q_PERIOD);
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
    uint arm=k/4088u;
    uint offset=arm*512u;
    k=k%4088u;
    uint layer=k/1022u;
    uint j=k%1022u;
    uint v=offset+(j>>1u);
    float4 pair=Wave[v];
    float2 a=(j&1u)?pair.zw:pair.xy;
    float2 b=(j&1u)?Wave[v+1u].xy:pair.zw;
    float2 shift=float2(layer==1u||layer==2u?1:0,layer>1u?1:0);
    a+=shift; b+=shift;
    float4 ca=Wave[1024u+v];
    float4 cb=Wave[1024u+v+(j&1u)];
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
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
float4 main(float4 pos:SV_POSITION,nointerpolation float4 ca:COLOR0,
            nointerpolation float4 cb:COLOR1,float2 uv:TEXCOORD0,
            nointerpolation float span:TEXCOORD1):SV_Target {
    if(pos.y<1 && pos.x<2) return 0;
    float4 c=lerp(ca,cb,saturate(uv.x/max(span,1e-6)));
    float d=length(float2(uv.x-clamp(uv.x,0.0,span),uv.y));
    float a=saturate(c.a)*(1.0-smoothstep(.15,1.10,d));
    // The committed ribbons are already part of the old image.
    // Fade in the newly projected strokes as their positions advance.
    a*=saturate(frameStep*.5);
    return float4(c.rgb*a,a);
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
    o.pos=Clip(corner*viewportSize);
    o.colour=float4(0,0,0,1-pow(.7,frameStep*.5));
    return o;
}`;

    const pixel1 = `
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
float4 main(float4 p:SV_POSITION,float4 colour:COLOR0):SV_Target{
    float2 uv=p.xy/viewportSize;
    if(p.y<1&&p.x<2)return 0;
    return any(min(uv,1-uv)<.025)?colour:0;
}`;

    const vertex2 = `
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
    o.pos=Clip(corner*float2(1,1));
    o.colour=0;
    return o;
}`;

    const pixel2 = `
Texture2D<float> RelativeBands : register(t2);
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
};
float3 PackUnitFloat(float value) {
    value = frac(max(value, 0.0));
    float3 encoded = frac(value * float3(1.0, 255.0, 65025.0));
    encoded -= encoded.yzz * float3(1.0 / 255.0, 1.0 / 255.0, 0.0);
    return encoded;
}
float4 main(float4 pixel:SV_POSITION) : SV_Target {
    float2 p = pixel.xy;
    if (p.y < 1.0 && p.x < 2.0) {
        if (p.x < 1.0) {
            float bassAtt = max(RelativeBands.Load(int3(3, 0, 0)).r, 0.0);
            float midAtt = max(RelativeBands.Load(int3(4, 0, 0)).r, 0.0);
            float trebAtt = max(RelativeBands.Load(int3(5, 0, 0)).r, 0.0);
            float volume = (bassAtt + midAtt + trebAtt) * 0.25;
            const float qPeriod = 628.318530718;
            float phaseIncrement = 0.04 * volume * volume / qPeriod;
            return float4(PackUnitFloat(phaseIncrement), 1.0);
        }
        return float4(0.0, 0.0, 0.0, 0.0);
    }
    return float4(0.0, 0.0, 0.0, 0.0);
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
    if(uv.y*h<1.5 && uv.x*w<2.5)return 0;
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
` : ''}    return float4(c,1);
}`;

    const feedback = `
StructuredBuffer<float4> Motion : register(t3);
float4 MotionOffsets(float2 uv) {
    float2 grid=saturate(uv)*float2(48,36);
    float2 cell=min(floor(grid),float2(47,35));
    float2 f=grid-cell;
    uint j=2048u+(uint)cell.x+(uint)cell.y*49u;
    bool lo=f.x+f.y<=1;
    float3 w=lo?float3(1-f.x-f.y,f.x,f.y):float3(1-f.y,1-f.x,f.x+f.y-1);
    return w.x*Motion[lo?j:j+1u]+w.y*Motion[lo?j+1u:j+49u]+w.z*Motion[lo?j+49u:j+50u];
}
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
static const float PI = 3.14159265359;
static const float TWO_PI = 6.28318530718;
static const float Q_PERIOD = 628.318530718;
float3 PackUnitFloat(float value) {
    value = frac(max(value, 0.0));
    float3 encoded = frac(value * float3(1.0, 255.0, 65025.0));
    encoded -= encoded.yzz * float3(1.0 / 255.0, 1.0 / 255.0, 0.0);
    return encoded;
}
float UnpackUnitFloat(float3 encoded) {
    return dot(encoded, float3(1.0, 1.0 / 255.0, 1.0 / 65025.0));
}
int WrapIndex(int value, int size) {
    if (value < 0) return value + size;
    if (value >= size) return value - size;
    return value;
}
float3 HistoryTexel(int2 pixel, int2 dimensions, bool wrap) {
    if (wrap) {
        pixel.x = WrapIndex(pixel.x, dimensions.x);
        pixel.y = WrapIndex(pixel.y, dimensions.y);
    } else {
        pixel = clamp(pixel, int2(0, 0), dimensions - 1);
    }
    if (pixel.y == 0 && pixel.x < 2) return 0.0;
    return Previous.Load(int3(pixel, 0)).rgb;
}
float3 SampleHistory(float2 uv, float2 size, bool wrap) {
    int2 dimensions = max(int2(size), int2(1, 1));
    float2 texel = uv * size - 0.5;
    int2 base = int2(floor(texel));
    float2 fraction = frac(texel);
    float3 top = lerp(HistoryTexel(base, dimensions, wrap),
                      HistoryTexel(base + int2(1, 0), dimensions, wrap),
                      fraction.x);
    float3 bottom = lerp(HistoryTexel(base + int2(0, 1), dimensions, wrap),
                         HistoryTexel(base + int2(1, 1), dimensions, wrap),
                         fraction.x);
    return lerp(top, bottom, fraction.y);
}
float3 HistoryClamp(float2 uv, float2 size) {
    return SampleHistory(uv, size, false);
}
float3 HistoryWrap(float2 uv, float2 size) {
    return SampleHistory(uv, size, true);
}
float3 BlendNormal(float3 destination, float3 sourceColor,
                   float sourceAlpha) {
    sourceAlpha = saturate(sourceAlpha);
    return sourceColor * sourceAlpha +
           destination * (1.0 - sourceAlpha);
}
float TemporalAlpha(float alpha30, float step30) {
    return 1.0 - pow(saturate(1.0 - alpha30), step30);
}
float Cross2(float2 a, float2 b) {
    return a.x * b.y - a.y * b.x;
}
bool TriangleWeights(float2 p, float2 a, float2 b, float2 c,
                     out float3 weights) {
    float denominator = Cross2(b - a, c - a);
    if (abs(denominator) < 1e-5) {
        weights = float3(0.0, 0.0, 0.0);
        return false;
    }
    weights.y = Cross2(p - a, c - a) / denominator;
    weights.z = Cross2(b - a, p - a) / denominator;
    weights.x = 1.0 - weights.y - weights.z;
    return all(weights >= -0.0001);
}
bool ShapeSample(float2 p, float2 size, float q1, float textureZoom,
                 float edgeAlpha, out float3 sample,
                 out float vertexAlpha) {
    sample = 0.0;
    vertexAlpha = 0.0;
    float2 centerUv = float2(
        0.5 + 0.05 * sin(q1 * 0.5),
        0.5 + 0.05 * cos(q1 * 0.63));
    float2 center = float2(centerUv.x, 1.0 - centerUv.y) * size;
    float geometryAngle = sin(q1 * 0.15) + PI * 0.25;
    float aspectY = size.x > size.y ? size.y / size.x : 1.0;
    const float radius = 1.06779;
    bool found = false;
    [unroll]
    for (int side = 0; side < 5; ++side) {
        float t0 = (float)side / 5.0;
        float t1 = (float)(side + 1) / 5.0;
        float a0 = t0 * TWO_PI + geometryAngle;
        float a1 = t1 * TWO_PI + geometryAngle;
        float2 vertex0 = center + 0.5 * radius * float2(
            size.x * aspectY * cos(a0), size.y * sin(a0));
        float2 vertex1 = center + 0.5 * radius * float2(
            size.x * aspectY * cos(a1), size.y * sin(a1));
        float3 weights;
        if (!found && TriangleWeights(p, center, vertex0, vertex1, weights)) {
            float textureAngle0 = t0 * TWO_PI + PI * 0.25;
            float textureAngle1 = t1 * TWO_PI + PI * 0.25;
            float2 texture0 = float2(
                0.5 + 0.5 * aspectY * cos(textureAngle0) / textureZoom,
                0.5 + 0.5 * sin(textureAngle0) / textureZoom);
            float2 texture1 = float2(
                0.5 + 0.5 * aspectY * cos(textureAngle1) / textureZoom,
                0.5 + 0.5 * sin(textureAngle1) / textureZoom);
            float2 textureUv = weights.x * 0.5 +
                               weights.y * texture0 + weights.z * texture1;
            sample = HistoryClamp(textureUv, size);
            vertexAlpha = weights.x +
                          edgeAlpha * (weights.y + weights.z);
            found = true;
        }
    }
    return found;
}
float4 main(VS_OUTPUT input) : SV_Target {
    float2 size = max(viewportSize, float2(1.0, 1.0));
    float2 p = input.sceneSpacePos.xy;
    float2 uv = p / size;
    float step30 = max(frameStep * 0.5, 0.0005);
    float previousPhase = UnpackUnitFloat(Previous.Load(int3(1, 0, 0)).rgb);
    float phaseIncrement = UnpackUnitFloat(Previous.Load(int3(0, 0, 0)).rgb);
    float phase = frac(previousPhase + phaseIncrement * step30);
    if (p.y < 1.0 && p.x >= 1.0 && p.x < 2.0)
        return float4(PackUnitFloat(phase), 1.0);
    // Always resolve both textured faces in the complete 30 Hz pose.
    // A partial rotation here would reveal the perimeter on every other draw.
    float fraction=step30;
    float2 oldUv=uv;
    [branch] if(fraction<1.0){
        // A missing audio dispatch leaves t3 unbound. Zero offsets recover
        // the stationary image blend without reading stale mesh positions.
        float4 offsets=MotionOffsets(uv);
        oldUv+=offsets.xy;
        uv+=offsets.zw;
        p=uv*size;
        phase=frac(previousPhase+phaseIncrement);
        step30=1.0;
    }
    float q1 = phase * Q_PERIOD;
    float zoom = pow(1.1, step30);
    float2 warpedUv = 0.5 + (uv - 0.5) / zoom;
    float3 result = HistoryWrap(warpedUv, size);
    float3 shapeSample;
    float shapeVertexAlpha;
    if (ShapeSample(p, size, q1, 0.74186, 1.0,
                    shapeSample, shapeVertexAlpha))
        result = BlendNormal(result, shapeSample,
            TemporalAlpha(shapeVertexAlpha, step30));
    if (ShapeSample(p, size, q1, 0.77977, 0.0,
                    shapeSample, shapeVertexAlpha))
        result = BlendNormal(result, shapeSample,
            TemporalAlpha(shapeVertexAlpha, step30));
    // Use the same temporal weights on both sides of the shape boundary.
    if(fraction<1.0){
        float3 oldFrame=HistoryClamp(oldUv,size);
        result=lerp(oldFrame,saturate(result),fraction);
    }
    return float4(saturate(result), 1.0);
}`;

    const post = `
SamplerState BlurSampler : register(s0);
Texture2D<float4> Level1 : register(t4);
float3 Soft1(float2 uv){return Level1.SampleLevel(BlurSampler,uv,0).rgb;}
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
bool IsControlPixel(float2 uv, float2 size) {
    float2 pixel = uv * size;
    return pixel.x < 2.5 && pixel.y < 1.5;
}
float3 FrameWrap(float2 uv, float2 size) {
    uv = frac(uv);
    if (IsControlPixel(uv, size)) return float3(0.0, 0.0, 0.0);
    return Frame.SampleLevel(BlurSampler, uv, 0.0).rgb;
}
float2 HashVolume(float3 p) {
    p -= floor(p / 8.0) * 8.0;
    return frac(sin(float2(
        dot(p, float3(127.1, 311.7, 74.7)),
        dot(p, float3(269.5, 183.3, 246.1)))) * 43758.5453123);
}
float2 NoiseVolume(float3 uvw) {
    float3 p = frac(uvw) * 8.0;
    float3 cell = floor(p);
    float3 f = frac(p);
    f = f * f * (3.0 - 2.0 * f);
    float2 n000 = HashVolume(cell + float3(0.0, 0.0, 0.0));
    float2 n100 = HashVolume(cell + float3(1.0, 0.0, 0.0));
    float2 n010 = HashVolume(cell + float3(0.0, 1.0, 0.0));
    float2 n110 = HashVolume(cell + float3(1.0, 1.0, 0.0));
    float2 n001 = HashVolume(cell + float3(0.0, 0.0, 1.0));
    float2 n101 = HashVolume(cell + float3(1.0, 0.0, 1.0));
    float2 n011 = HashVolume(cell + float3(0.0, 1.0, 1.0));
    float2 n111 = HashVolume(cell + float3(1.0, 1.0, 1.0));
    float2 n00 = lerp(n000, n100, f.x);
    float2 n10 = lerp(n010, n110, f.x);
    float2 n01 = lerp(n001, n101, f.x);
    float2 n11 = lerp(n011, n111, f.x);
    return lerp(lerp(n00, n10, f.y), lerp(n01, n11, f.y), f.z);
}
float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1.0, 1.0));
    if (input.sceneSpacePos.x < 2.5 && input.sceneSpacePos.y < 1.5)
        return float4(0.0, 0.0, 0.0, 1.0);
    float2 uv = input.texelSpacePos.xy;
    float3 noisePosition = float3(uv * 3.3, 0.3 + time * 0.3);
    float2 noise = NoiseVolume(noisePosition);
    float2 refractedUv = uv + (noise * 2.0 - 1.0) * 13.0 / size;
    float3 color = FrameWrap(refractedUv, size);
    color += Soft1(uv) * 0.4;
    color = pow(max(color, 0.0), float3(0.5, 0.8, 1.7));
    return float4(saturate(color), 1.0);
}`;

    return {
        name: "0218", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 3861, groups: 1 },
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 8176 },
                { vertex: vertex1, pixel: pixel1, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1 },
                { vertex: vertex2, pixel: pixel2, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1 }
            ],
            passes: [
                { shader: horizontal(true), input: "warp", scale: 0.5 },
                { shader: vertical(true), input: 0, scale: 0.25 }
            ],
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            feedback,
            post: { shader: post, inputs: [1] }
        }
    };
};
