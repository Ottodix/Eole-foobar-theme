// MilkDrop 0380 — 99 x 21 folds, four 512-dot walks. Deterministic RNG and cloud seed.
// The walks advance in compute once per pose. Blur2 reads the warped scene.
MilkDropPresets["0380"] = function (TARGET_FPS) {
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
float UnpackPositive(float3 packed) {
    float unit = min(dot(packed, float3(1, 1.0 / 255, 1.0 / 65025)), .999999);
    return unit / (1 - unit);
}
float3 PackPositive(float value) {
    value = max(value, 0);
    value = value / (1 + value);
    float3 packed = frac(min(value, .999999) * float3(1, 255, 65025));
    return packed - packed.yzz * float3(1.0 / 255, 1.0 / 255, 0);
}
float ReadControl(int index) {
    return UnpackPositive(Previous.Load(int3(index, 0, 0)).rgb);
}
float Advance(float oldValue, float drive, float rate, float step30) {
    float keep = pow(saturate(.95 - drive * rate), step30), target = drive * rate / max(.05 + drive * rate, 1e-7);
    return oldValue * keep + target * (1 - keep);
}
float Random01(float frameIndex, float waveIndex, float sampleIndex) {
    return frac(sin(dot(float3(frameIndex, waveIndex, sampleIndex), float3(12.9898, 78.233, 37.719))) * 43758.5453);
}
void WalkPoint(inout float2 position,
               inout int direction,
               int waveIndex,
               int sampleIndex,
               float frameIndex,
               float bass,
               float treb) {
    int oldDirection = direction;
    direction = (direction + (int)floor(Random01(frameIndex, waveIndex, sampleIndex) * 4)) % 4;
    if (direction == oldDirection)
        direction = (direction + 1) % 4;
    float leftStep = waveIndex == 3 ? .0019 : .002, downStep = waveIndex == 1 ? .0018 : .002;
    position.x += (direction == 0 ? .002 * bass : 0) - (direction == 1 ? leftStep * bass : 0);
    position.y += (direction == 2 ? .002 * treb : 0) - (direction == 3 ? downStep * treb : 0);
    float upperX = waveIndex == 3 ? .95 : .9, resetX = waveIndex == 3 ? .47 : .5, upperY = waveIndex == 2 ? .83 : .9,
          resetY = waveIndex == 2 ? .45 : .5;
    if (position.x > upperX)
        position.x = resetX;
    if (position.x < .1)
        position.x = .5;
    if (position.y > upperY)
        position.y = resetY;
    if (position.y < .1)
        position.y = .5;
}
float2 PointPixel(float2 position, float2 size) {
    float2 inverseAspect = max(float2(1, 1), float2(size.y / size.x, size.x / size.y));
    float2 screen = float2(.5 + (position.x - .5) * inverseAspect.x, .5 + (.5 - position.y) * inverseAspect.y);
    return screen * size;
}
float Quantize(float value) {
    return floor(saturate(value) * 255 + .5) / 255;
}
[numthreads(4,1,1)]
void main(uint i:SV_GroupIndex){
    float bass=max(0,RelativeBands.Load(int3(0,0,0)));
    float treb=max(0,RelativeBands.Load(int3(2,0,0)));
    float step30=frameStep*.5;
    if(i<3u){
        float att=RelativeBands.Load(int3(i+3,0,0));
        float v=Advance(ReadControl(i*2),att*att,.02,step30);
        float vv=Advance(ReadControl(i*2+1),v,.01,step30);
        Wave[i*2]=float4(PackPositive(saturate(v)),1);
        Wave[i*2+1]=float4(PackPositive(saturate(vv)),1);
        Wave[18+i]=float4(vv,0,0,1);
    }
    int j=6+3*i;
    float2 p=float2(ReadControl(j),ReadControl(j+1));
    int dir=(int)round(ReadControl(j+2));
    float tick=floor(time*30+.5);
    [loop] for(int k=0;k<512;k++){
        WalkPoint(p,dir,i,k,tick,bass,treb);
        Wave[25u+512u*i+k]=float4(PointPixel(p,viewportSize),0,1);
    }
    Wave[j]=float4(PackPositive(p.x),1);
    Wave[j+1]=float4(PackPositive(p.y),1);
    Wave[j+2]=float4(PackPositive(dir),1);
    float3 col=i==0u?float3(Quantize(.5*bass),1,1):
        i==1u?float3(1,Quantize(.5*treb),1):
        i==2u?float3(Quantize(.87),1,1):float3(1,1,1);
    Wave[21u+i]=float4(col*Quantize(.1*bass),0);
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
    float scale=viewportSize.x>=1024?3:2;
    o.pos=Clip(Wave[k+25u].xy+(corner-.5)*scale);
    o.colour=Wave[21u+(k>>9u)];
    return o;
}`;

    const pixel0 = `
float4 main(float4 pos:SV_POSITION, float4 colour:COLOR0):SV_Target {
    return colour;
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
    o.pos=Clip(corner*float2(18,1));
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
    const horizontal = codes => filter + `
float4 main(PSInput input):SV_Target {
    float2 d=PixelSize();
    float2 p=input.tex.xy+d;
    float2 axis=float2(d.x,0);
    float3 sum=7.8*Pair(p,axis*(7.6/7.8))
              +6.4*Pair(p,axis*(2.0+5.8/6.4))
              +3.1*Pair(p,axis*(4.0+2.4/3.1))
              +    Pair(p,axis*6.6);
    return float4(sum${codes ? '*(1.0/255.0)' : ''}/36.6,1);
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

    // Pass q23 through two BGRA8 pixels to the one-third-resolution field
    // before the full-size dots and control row overwrite those pixels.
    const phase = `
StructuredBuffer<float4> Wave : register(t3);
float4 main(float4 pos:SV_POSITION):SV_Target {
    if (pos.y>=1 || pos.x>=2) return float4(0,0,0,1);
    uint bits=asuint((Wave[18].x+Wave[19].x+Wave[20].x)*10);
    uint word=pos.x<1 ? bits : bits>>16u;
    return float4(float(word&255u)/255.0,float((word>>8u)&255u)/255.0,1,1);
}`;
    const field = `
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

float3 HSV(float h, float s, float v) {
    float4 K = float4(1, 2.0 / 3, 1.0 / 3, 3);
    float3 p = abs(frac(h + K.xyz) * 6 - K.www);
    return v * lerp(K.xxx, saturate(p - K.xxx), s);
}
float3x3 Rotate3D(float angle, float3 axis) {
    axis = normalize(axis);
    float s = sin(angle), c = cos(angle), oc = 1 - c;
    return float3x3(oc * axis.x * axis.x + c,
                    oc * axis.x * axis.y - axis.z * s,
                    oc * axis.z * axis.x + axis.y * s,
                    oc * axis.x * axis.y + axis.z * s,
                    oc * axis.y * axis.y + c,
                    oc * axis.y * axis.z - axis.x * s,
                    oc * axis.z * axis.x - axis.y * s,
                    oc * axis.y * axis.z + axis.x * s,
                    oc * axis.z * axis.z + c);
}
float4 main(PSInput input) : SV_Target {
    float2 size=viewportSize;
    uint width,height;
    Previous.GetDimensions(width,height);
    uint3 lo=uint3(round(Previous.Load(int3(0,0,0)).rgb*255.0));
    // Cleared history on the initial draw, like the original direct path.
    if (lo.z==0u) return float4(0,0,0,1);
    uint2 hi=uint2(round(Previous.Load(int3(1,0,0)).rg*255.0));
    float q23=asfloat(lo.x | (lo.y<<8u) | (hi.x<<16u) | (hi.y<<24u));
    float aspect=float(width)/float(height);
    float2 uv = (input.sceneSpacePos.xy / size - .5) * float2(aspect, 1);
    float3 output = 0;
    float ray = 0, scaleFactor = 0, distanceField = 0;
    float3 axis = float3(2 + sin(time * .5) * 2, 1, 1);
    float3x3 rotation = Rotate3D(time * .5 - 8, axis);
    float3 rayDir=mul(float3(uv*3,1),rotation);
    [loop] for (int rayIndex = 0; rayIndex < 99; ++rayIndex) {
        scaleFactor = 2;
        float3 p = rayDir*ray;
        p.z = fmod(time * .5 + q23 / 1.047 + p.z, scaleFactor) - scaleFactor;
        p.x += .6;
        [unroll] for (int fold = 0; fold < 21; ++fold) {
            p = abs(p.zyx) - 1;
            distanceField = dot(p, p);
            scaleFactor /= distanceField;
            p /= distanceField + .03;
        }
        ray -= p.z / scaleFactor * .5 + .002;
        output +=
            1e-5 + HSV(p.y, p.y * 5 + distanceField, 3) * 9e-6 * scaleFactor / max(distanceField * distanceField, 1e-8);
    }
    return float4(round(saturate(output)*255.0),1);
}`;

    // Store integer codes in FP16. Resolve only the field, then run the
    // original four blur stages with exactly the same pixel offsets.
    const resolve = image + `
float4 main(PSInput input):SV_Target {
    return float4(round(Tap(input.tex.xy)),1);
}`;
    const post = `Texture2D<float4> Field : register(t5);
SamplerState BlurSampler : register(s0);
Texture2D<float4> Level2 : register(t4);
float3 Soft2(float2 uv){return Level2.SampleLevel(BlurSampler,uv,0).rgb;}
Texture2D Frame : register(t0);
Texture2D Clouds : register(t1);
SamplerState CloudFilter : register(s1);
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
static const float CLOUD_SCALE = 0.313378900;
float2 TextureUV(float2 uv, float2 origin, float2 scale) {
    return origin + uv * scale;
}
float3 Image(float2 uv, float2 size, float2 origin, float2 scale) {
    uv = saturate(uv);
    float2 pixel = floor(uv * size);
    if (pixel.y == 0 && pixel.x < 18)
        uv = float2(18.5, pixel.y) / size;
    float2 pos=TextureUV(uv, origin, scale);
    float3 dots=Frame.SampleLevel(BlurSampler,pos,0).rgb;
    float3 base=Field.SampleLevel(BlurSampler,pos,0).rgb/255.0;
    return saturate(base+dots);
}
float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1, 1)), uv = input.sceneSpacePos.xy / size;
    float2 scale = float2(ddx(input.texelSpacePos.x) * size.x, ddy(input.texelSpacePos.y) * size.y),
           origin = input.texelSpacePos.xy - uv * scale;
    float3 coordinates = Image(uv, size, origin, scale) + Soft2(uv);
    float2 aspect = min(float2(1, 1), float2(size.x / size.y, size.y / size.x));
    float2 cloudUV = coordinates.xy * CLOUD_SCALE + uv * float2(1, -1) * aspect;
    float3 result = Clouds.SampleLevel(CloudFilter, frac(cloudUV), 0).rgb;
    return float4(result * result, 1);
}`;

    return {
        // History contains private controls and dots. Start with clean controls.
        name: "0380", seedFeedback: false, sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 2073, groups: 1 },
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 2048 },
                { vertex: vertex1, pixel: pixel1, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1 }
            ],
            passes: [
                { shader: field, input: "warp", scale: 1 / 3 },
                { shader: resolve, input: 0, scale: 1 },
                { shader: horizontal(true), input: 1, scale: 0.5 },
                { shader: vertical(true), input: 2, scale: 0.25 },
                { shader: horizontal(false), input: 3, scale: 0.125 },
                { shader: vertical(false), input: 4, scale: 0.125 }
            ],
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            feedback: phase,
            post: { shader: post, inputs: [5, 1], textures: [presetDir + "textures\\clouds.jpg"] }
        }
    };
};
