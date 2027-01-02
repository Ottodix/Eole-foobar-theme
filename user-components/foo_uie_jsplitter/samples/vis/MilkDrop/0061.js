// MilkDrop 0061 — Starship. Update 205 complex bins and reduce 85 envelopes once per dispatch.
// The octave terms read the old front. The selected BPM changes on the next step.
// Capture Blur1 before writing the 32×21 register block and the 481 dots.
MilkDropPresets["0061"] = function (TARGET_FPS) {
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
static const float LN2=.6931471805599453;
static const float3 MAGIC=float3(.1725,.5333,.9137);
static const int CONTROL_WIDTH=32;
static const int CONTROL_HEIGHT=21;
static const int DFT_BASE=32;
static const int DFT_BINS=205;
static const int DFT_STRIDE=3;
static const int MAXIND_INDEX=647;
static const int WAIT_INDEX=648;
static const int TREAL_INDEX=649;
static const int DTPREV_INDEX=650;
static const int BPMTIME_INDEX=651;
static const int QUALI_INDEX=652;
static const int SPEED_INDEX=653;
static const int TREL_INDEX=654;
static const int TMOV_INDEX=655;
static const int PROMAX_INDEX=656;
static const int MAGIC_INDEX=657;
float3 PackUnit(float value){
    float3 packed=frac(min(saturate(value),.999999)*float3(1,255,65025));
    return packed-packed.yzz*float3(1.0/255.0,1.0/255.0,0);
}
float UnpackUnit(float3 packed){
    return dot(packed,float3(1,1.0/255.0,1.0/65025.0));
}
float3 PackPositive(float value){
    value=max(value,0.0); return PackUnit(value/(1.0+value));
}
float UnpackPositive(float3 packed){
    float value=min(UnpackUnit(packed),.99999);
    return value/max(1.0-value,.00001);
}
float3 PackSigned(float value){
    return PackUnit(.5+.5*value/(1.0+abs(value)));
}
float UnpackSigned(float3 packed){
    float value=UnpackUnit(packed)*2.0-1.0;
    return value/max(1.0-abs(value),.00001);
}
int2 StateCoord(int index){return int2(index%CONTROL_WIDTH,index/CONTROL_WIDTH);}
float4 State(int index){return Previous.Load(int3(StateCoord(index),0));}
float Audio(int band){return UnpackPositive(State(band).rgb);}
float Frequency(int bin){return 75.0*exp(bin*LN2/60.0);}
float Weight(int bin){
    return min(2.0,1.0+sin(PI*bin/85.0)*3.0)*.5;
}
float DftEnvelope(int bin){
    return UnpackPositive(State(DFT_BASE+bin*DFT_STRIDE).rgb);
}
float DftReal(int bin){
    return UnpackSigned(State(DFT_BASE+bin*DFT_STRIDE+1).rgb);
}
float DftImag(int bin){
    return UnpackSigned(State(DFT_BASE+bin*DFT_STRIDE+2).rgb);
}
float2 AdvancedComplex(int bin,float dt,float treal,float tcorr,float excitation){
    float angular=2.0*PI/60.0*Frequency(bin);
    float decay=1.0-dt*angular*.013;
    float argument=treal*angular+tcorr*15000.0;
    float2 oldValue=float2(DftReal(bin),DftImag(bin));
    return oldValue*decay+excitation*float2(cos(argument),sin(argument))*(1.0-decay);
}
float PCMRight(int sampleIndex){
    int count=max((int)pointCount,1);
    int start=max(count-576,0);
    int index=start+clamp(sampleIndex,0,479);
    return RightPCM.Load(int3(index,0,0)).r;
}
float SmoothedRight(int sampleIndex){
    float sum=0.0;
    float weight=.5;
    [fastopt]
    for(int tap=0;tap<12;++tap){
        sum+=PCMRight(sampleIndex-tap)*weight;
        weight*=.5;
    }
    sum+=PCMRight(sampleIndex-12)*weight*2.0;
    return sum*28.599;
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
    return .5+.5*radius*float2(cos(angle)*aspectY,sin(angle)*aspectX);
}
float2 SmoothVertex(int outputVertex,float2 size){
    outputVertex=clamp(outputVertex,0,480);
    if(outputVertex==480) return NativeVertex(0,size);
    int base=outputVertex/2;
    if((outputVertex&1)==0) return NativeVertex(base,size);
    int below=max(base-1,0);
    int above=min(base+1,240);
    int above2=min(base+2,240);
    float2 p0=NativeVertex(below==240?0:below,size);
    float2 p1=NativeVertex(base==240?0:base,size);
    float2 p2=NativeVertex(above==240?0:above,size);
    float2 p3=NativeVertex(above2==240?0:above2,size);
    return (-.15*p0+1.15*p1+1.15*p2-.15*p3)*.5;
}
groupshared float envelopes[85];
[numthreads(512,1,1)]
void main(uint i:SV_GroupIndex) {
    bool initialized=distance(State(MAGIC_INDEX).rgb,MAGIC)<.01;
    float step30=max(frameStep*.5,.0001);
    float dt=step30/30.0;
    float previousDt=initialized?UnpackPositive(State(DTPREV_INDEX).rgb):0.0;
    float tcorr=frameStep>=2?dt-previousDt:0;
    float oldTreal=initialized?UnpackPositive(State(TREAL_INDEX).rgb):0.0;
    float treal=oldTreal+dt+tcorr*38.0;
    float excitation=2.0*Audio(3)+Audio(4)+Audio(5);
    if(i<481u && frameStep>=2 && pointCount>=4) {
        float2 position=SmoothVertex(i,viewportSize)*viewportSize;
        Wave[672u+i]=float4(position,1,0);
    }
    if(i==0u){
        float bass=max(RelativeBands.Load(int3(0,0,0)).r,0.0);
        float mid=max(RelativeBands.Load(int3(1,0,0)).r,0.0);
        float treb=max(RelativeBands.Load(int3(2,0,0)).r,0.0);
        float alpha=saturate(100.0*((bass+mid+treb)/3.0-.4)/.6);
        alpha=floor(alpha*255.0+.5)/255.0;
        Wave[1153]=float4(alpha,0,0,0);
    }
    if(i<6u) Wave[i]=float4(PackPositive(RelativeBands.Load(int3(i,0,0)).r),1);
    if(i<205u){
        uint offset=32u+3u*i;
        float2 advanced=0;
        float envelope=0;
        if(initialized){
            advanced=AdvancedComplex(i,dt,treal,tcorr,excitation);
            [branch] if(i<85u){
                float2 h1=float2(DftReal(i+60u),DftImag(i+60u));
                float2 h2=float2(DftReal(i+120u),DftImag(i+120u));
                float magnitude=sqrt(dot(advanced,advanced)+dot(h1,h1)+dot(h2,h2));
                float decay=exp(-1.5*dt);
                envelope=DftEnvelope(i)*decay+magnitude*(1-decay)*Weight(i);
            }
        }
        if(i<85u)envelopes[i]=envelope;
        Wave[offset]=float4(PackPositive(envelope),1);
        Wave[offset+1u]=float4(PackSigned(advanced.x),1);
        Wave[offset+2u]=float4(PackSigned(advanced.y),1);
    }
    GroupMemoryBarrierWithGroupSync();
    if(i!=0u)return;
    Wave[MAGIC_INDEX]=float4(MAGIC,1);
    if(!initialized){
        Wave[MAXIND_INDEX]=float4(40.0/255.0,0,0,1);
        Wave[SPEED_INDEX]=float4(PackPositive(.1),1);
        return;
    }
    int maxind=(int)floor(State(MAXIND_INDEX).r*255.0+.5);
    maxind=clamp(maxind,2,83);
    int promax=2;
    [loop] for(int j=3;j<85;j++)if(envelopes[j]>envelopes[promax])promax=min(j,83);
    float maxEnvelope=envelopes[maxind],promaxEnvelope=envelopes[promax];
    float wait=UnpackPositive(State(WAIT_INDEX).rgb);
    wait+=abs(maxEnvelope-promaxEnvelope)*dt*100.0;
    int selected=maxind;
    if(wait>abs((float)(promax-maxind))*80.0/60.0){maxind=promax;wait=0.0;}
    float selectedEnvelope=maxEnvelope;
    float bpm=Frequency(selected);
    float smoothing=exp(-2.0*dt);
    float bpmTime=(UnpackPositive(State(BPMTIME_INDEX).rgb))+
                  bpm/60.0*dt*4.0;
    float qualityOld=UnpackPositive(State(QUALI_INDEX).rgb);
    float quality=qualityOld*smoothing+(1.0-smoothing)*
                  min(3.0,max(0.0,selectedEnvelope*2.2));
    float speedOld=UnpackPositive(State(SPEED_INDEX).rgb);
    float speed=speedOld*smoothing+(1.0-smoothing)*bpm*.00045;
    float trel=(UnpackPositive(State(TREL_INDEX).rgb))+Audio(0)*dt;
    float tmov=(UnpackPositive(State(TMOV_INDEX).rgb))+speed*dt;
    Wave[MAXIND_INDEX]=float4(maxind/255.0,0,0,1);
    Wave[WAIT_INDEX]=float4(PackPositive(wait),1);
    Wave[TREAL_INDEX]=float4(PackPositive(treal),1);
    Wave[DTPREV_INDEX]=float4(PackPositive(dt),1);
    Wave[BPMTIME_INDEX]=float4(PackPositive(bpmTime),1);
    Wave[QUALI_INDEX]=float4(PackPositive(quality),1);
    Wave[SPEED_INDEX]=float4(PackPositive(speed),1);
    Wave[TREL_INDEX]=float4(PackPositive(trel),1);
    Wave[TMOV_INDEX]=float4(PackPositive(tmov),1);
    Wave[PROMAX_INDEX]=float4(promax/255.0,0,0,1);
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
    float4 p=Wave[672u+k];
    o.pos=Clip(p.xy+.5+(corner-.5)*2.8);
    o.colour=float4((corner-.5)*2.8,p.z*Wave[1153].x,0);
    return o;
}`;

    const pixel0 = `
float4 main(float4 p:SV_POSITION,float4 v:COLOR0):SV_Target{
    if(p.x<32 && p.y<21)discard;
    float opacity=v.z*(1-smoothstep(.85,1.35,max(abs(v.x),abs(v.y))));
    return opacity.xxxx;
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
    o.pos=Clip(corner*float2(32,21));o.colour=0;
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
float4 main(float4 p:SV_POSITION):SV_Target{
    return float4(Wave[(uint)p.x+32u*(uint)p.y].rgb,1);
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
    // Capture the warped history before writing the source geometry.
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
    c*=0.750+0.250*saturate(5.0*sqrt(max(0.0,min(margin.x,margin.y))));
` : ''}    return float4(c,1);
}`;

    const feedback = `
SamplerState BlurSampler : register(s0);
Texture2D<float4> Level1 : register(t4);
float3 Soft1(float2 uv){return Level1.SampleLevel(BlurSampler,uv,0).rgb;}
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
static const int CONTROL_WIDTH=32;
static const int CONTROL_HEIGHT=21;
int Wrap(int value,int count){int r=value%count;return r<0?r+count:r;}
float3 HistoryTexel(int2 pixel,int2 dimensions){
    pixel.x=Wrap(pixel.x,dimensions.x);
    pixel.y=Wrap(pixel.y,dimensions.y);
    if(pixel.x<CONTROL_WIDTH && pixel.y<CONTROL_HEIGHT){
        if(dimensions.x<=CONTROL_WIDTH)return 0;
        int fallbackX=min(CONTROL_WIDTH,dimensions.x-1);
        return Previous.Load(int3(fallbackX,pixel.y,0)).rgb;
    }
    return Previous.Load(int3(pixel,0)).rgb;
}
float3 History(float2 uv,float2 size){
    float2 q=frac(uv)*size;
    [branch] if(all(q>=.5)&&all(q<=size-.5)){
        if(q.y<21.5 && q.x<32.5){if(size.x<=32)return 0;q.x=32.5;}
        return Previous.SampleLevel(BlurSampler,q/size,0).rgb;
    }
    int2 dimensions=max(int2(size),int2(1,1));
    float2 xy=uv*size-.5;
    int2 base=int2(floor(xy)); float2 f=frac(xy);
    float3 top=lerp(HistoryTexel(base,dimensions),
                    HistoryTexel(base+int2(1,0),dimensions),f.x);
    float3 bottom=lerp(HistoryTexel(base+int2(0,1),dimensions),
                       HistoryTexel(base+int2(1,1),dimensions),f.x);
    return lerp(top,bottom,f.y);
}
float4 main(PSInput input):SV_Target{
    float2 size=viewportSize;
    float step30=frameStep*.5;
    if(input.sceneSpacePos.x<32 && input.sceneSpacePos.y<21)return float4(0,0,0,1);
    float2 uv=input.texelSpacePos.xy,texel=.7/size;
    float dx=History(uv+float2(texel.x,0),size).r-History(uv-float2(texel.x,0),size).r;
    float dy=History(uv+float2(0,texel.y),size).r-History(uv-float2(0,texel.y),size).r;
    float2 gradient=float2(dx,dy);
    float3 blur=Soft1(uv);
    float2 tailUv[3]={uv+gradient*.002*step30,uv*1.2,uv*2.0};
    float3 tailValue[3];
    [fastopt]
    for(int tailIndex=0;tailIndex<3;++tailIndex)
        tailValue[tailIndex]=History(tailUv[tailIndex],size);
    float3 crisp=tailValue[0];
    crisp-=(length(gradient)*.01+.014*blur)*step30;
    float3 result;
    result.r=max(.3,crisp.r);
    result.b=lerp(History(uv,size).b,tailValue[1].b*.8,step30);
    result.g=lerp(History(uv,size).g,saturate(tailValue[2].b*22.0),step30);
    return float4(saturate(result),1.0);
}`;

    // Only the bass term varies in the palette.
    const palette = Array.from({ length: 32 }, (_, i) => {
        const c = Math.fround(Math.cos(i));
        const rgb = [12, 2, 3].map(k => Math.cos(Math.fround(k * c)).toFixed(9));
        return 'float3(' + rgb.join(', ') + ')';
    }).join(',\n    ');

    // Match the tested XY lookup. Keep the large vertical scroll in the pixel
    // expression so the compiler can combine it with p.y before UV wrapping.
    const trails = `
static const float3 MAGIC=float3(.1725,.5333,.9137);
static const float PI=3.141592653589793;
static const int CONTROL_WIDTH=32;
static const int CONTROL_HEIGHT=21;
static const int BPMTIME_INDEX=651;
static const int QUALI_INDEX=652;
static const int SPEED_INDEX=653;
static const int TREL_INDEX=654;
static const int TMOV_INDEX=655;
float UnpackUnit(float3 packed){return dot(packed,float3(1,1.0/255.0,1.0/65025.0));}
float UnpackPositive(float3 packed){
    float value=min(UnpackUnit(packed),.99999);
    return value/max(1.0-value,.00001);
}
int2 StateCoord(int index){return int2(index%CONTROL_WIDTH,index/CONTROL_WIDTH);}
float4 State(int index){return Frame.Load(int3(StateCoord(index),0));}
float Audio(int band){return UnpackPositive(State(band).rgb);}
float3 TrailOffsets(float fi,float tmov){
    float2 phase=pow(float2(fi+1.0,fi+1.0),float2(17.0,23.0)/51.0)*tmov;
    return float3(.053*sin(phase)*float2(2.0,1.5),tmov*(1.0+frac(fi*PI)));
}
float MotionTime(bool ready){
    return 1333.0+(ready?UnpackPositive(State(TMOV_INDEX).rgb):0);
}`;

    // Keep the 16 x 6 layout of the reference pass. Post reads only X and Y.
    // With the 1333 time origin, reading back Z changes the texture coordinates.
    const prepare = image + trails + `
float main(PSInput input):SV_Target {
    uint2 pixel=uint2(input.pos.xy);
    if(pixel.x>=16u || pixel.y>=6u)return 0;
    bool ready=distance(State(657).rgb,MAGIC)<.01;
    float fi=float(pixel.x+16u*(pixel.y&1u));
    float3 drift=TrailOffsets(fi,MotionTime(ready));
    return pixel.y<2u?drift.x:(pixel.y<4u?drift.y:drift.z);
}`;

    const post = `
SamplerState Canvas:register(s0);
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
${trails}
Texture2D<float> Offsets : register(t4);
static const float3 Palette[32]={
    ${palette}
};
float3 ImageTexel(int2 pixel,int2 dimensions){
    if(pixel.x<CONTROL_WIDTH && pixel.y<CONTROL_HEIGHT){
        if(dimensions.x<=CONTROL_WIDTH)return 0;
        int fallbackX=min(CONTROL_WIDTH,dimensions.x-1);
        return Frame.Load(int3(fallbackX,pixel.y,0)).rgb;
    }
    return Frame.Load(int3(pixel,0)).rgb;
}
float3 GetPixel(float2 uv,float2 size){
    float2 q=frac(uv)*size;
    [branch] if(all(q>=.5)&&all(q<=size-.5)){
        if(q.y<21.5 && q.x<32.5){if(size.x<=32)return 0;q.x=32.5;}
        return Frame.SampleLevel(Canvas,q/size,0).rgb;
    }
    // Preserve the old interpolation weights in unwrapped space at the seam.
    int2 dimensions=int2(size);
    float2 xy=uv*size-.5;
    float2 f=frac(xy);
    int2 lo=int2(floor(xy))-int2(floor(uv))*dimensions;
    int2 hi=lo+1;
    lo+=(lo<0?dimensions:0);
    lo-=(lo>=dimensions?dimensions:0);
    hi-=(hi>=dimensions?dimensions:0);
    float3 top=lerp(ImageTexel(lo,dimensions),ImageTexel(int2(hi.x,lo.y),dimensions),f.x);
    float3 bottom=lerp(ImageTexel(int2(lo.x,hi.y),dimensions),ImageTexel(hi,dimensions),f.x);
    return lerp(top,bottom,f.y);
}
float4 main(PSInput input) : SV_Target {
    float2 size=max(viewportSize,float2(1,1));
    float2 aspect=float2(min(size.x/size.y,1.0),min(size.y/size.x,1.0));
    bool ready=distance(State(657).rgb,MAGIC)<.01;
    float bpmTime=ready?UnpackPositive(State(BPMTIME_INDEX).rgb):0;
    float quality=ready?UnpackPositive(State(QUALI_INDEX).rgb):0;
    float speedState=ready?UnpackPositive(State(SPEED_INDEX).rgb):.1;
    float trel=ready?UnpackPositive(State(TREL_INDEX).rgb):0;
    uint width,height;
    Offsets.GetDimensions(width,height);
    bool prepared=width>=16u && height>=6u;
    float tmov=MotionTime(ready);
    float rotation=PI*.17*atan(8.0*sin(time*.031+trel*.005))*
                   (1.0+.6*sin(bpmTime*.02));
    float sn=sin(rotation),cs=cos(rotation);
    float2 uv1=(input.texelSpacePos.xy-.5)*aspect+
               .02*float2(sin(time*.51),sin(time*.19));
    float zoom=1.5*2.5*aspect.y;
    float2 q=mul(uv1,float2x2(cs,sn,-sn,cs))/max(zoom,1e-5);
    float bassAtt=ready?Audio(3):0;
    float midAtt=ready?Audio(4):0;
    float speed=speedState*500.0;
    float vb=.007*sqrt(max(midAtt+.5,0.0))*max(quality-.3,0.0)*
             saturate(1.0+sin(bpmTime*PI/15.0));
    float zz=sin((time+bpmTime)/60.0)/3.0+.55;
    float2 beat=fmod(bpmTime*float2(1,2),32.0);
    float3 accumulation=0.0;
    [loop]
    for(int trailIndex=0;trailIndex<32;++trailIndex){
        float fi=(float)trailIndex;
        float j=fi/32.0;
        float3 drift;
        [branch] if(prepared){
            int2 address=int2(trailIndex&15,trailIndex>>4);
            drift=float3(Offsets.Load(int3(address,0)),
                         Offsets.Load(int3(address+int2(0,2),0)),
                         0.0);
        }else{
            drift=TrailOffsets(fi,tmov);
        }
        float2 p=q*(1.0-zz*j)+drift.xy;
        float3 color=Palette[trailIndex]+bassAtt;
        float2 uvt=p+float2(0.0,tmov*(1.0+frac(fi*PI)));
        float3 screen=GetPixel(3.25*frac(uvt.yx/aspect+.5),size);
        float safeSpeed=max(screen.r*speed,1e-5);
        float trail=1.0/max(length(max(p,p/float2(2.0,safeSpeed))),1e-5);
        accumulation+=(trail*screen.g*(-p.y))*.3*(trailIndex&1);
        accumulation+=trail*.0015*color;
        float2 delta=beat-fi;
        float2 pulse=saturate(1.0-delta*delta);
        [branch] if(any(pulse>0.0)){
            accumulation+=vb/max(length(p),1e-5)*(pulse.x+pulse.y*2.0*color);
        }
    }
    float3 result=1.0-exp(-(saturate(q.x)*float3(0,.6,1)*2.0+
                              pow(max(accumulation,0.0),1.8)/32.0));
    return float4(saturate(result),1.0);
}`;

    return {
        name: "0061", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 1154, groups: 1 },
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 481 },
                { vertex: vertex1, pixel: pixel1, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1 }
            ],
            passes: [
                { shader: horizontal, input: "warp", scale: 0.5 },
                { shader: vertical(false), input: 0, scale: 0.25 },
                { shader: prepare, input: "frame", scale: 1 / 16, format: "r32f" }
            ],
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            feedback: { shader: feedback, inputs: [1] },
            post: { shader: post, inputs: [2] }
        }
    };
};
