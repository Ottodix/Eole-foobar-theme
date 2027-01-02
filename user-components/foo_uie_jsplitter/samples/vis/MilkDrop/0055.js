// MilkDrop 0055 — audio-reactive cellular raymarch.
//
// Original: original/0055.milk (PSVERSION_WARP=4, PSVERSION_COMP=3).
// The visible frame is generated entirely by the custom warp shader. The
// built-in mode-15 wave has zero alpha, no custom waves/shapes are enabled,
// and the custom composite is only GetPixel(uv). Consequently the legacy
// decay, echo, gamma and brighten/darken settings do not affect the image.
//
// The original per-frame code also simulates up to 150 strings in megabuf.
// None of that position/string state is read by the enabled warp or composite
// shader; only q1, q3 and q6..q10 are consumed, so the unused simulation is
// deliberately omitted. It advances EEL's global RNG, therefore beat-time
// random q7..q9 values are reproduced procedurally rather than byte-for-byte.
//
// Save the audio state at 30 Hz. Intermediate draws trace new rays using
// fractional smoothing and rotation, without advancing the five-step delay.
// Previous scene colour is never an input to the raymarch.

MilkDropPresets["0055"] = function (TARGET_FPS) {
    const updateIntervalMs = 17;
    const source = {
        leftChannel: 0,
        rightChannel: 1,
        durationMs: 40,
        points: 32, // Minimum PCM window. Band analysis uses the full 40 ms.
        relativeBandAnalysis: true
    };

    // Only the attenuated bands are used. Draw three pixels directly over
    // the new state after the warp has read the previous frame's bands.
    const vertex = `
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
float4 main(uint id : SV_VertexID) : SV_POSITION {
    float2 p = float2(id & 1, id >> 1) * float2(3, 1);
    return float4(p / viewportSize * float2(2, -2) + float2(-1, 1), 0, 1);
}`;

    const pack = `
float3 PackUnit(float value) {
    float3 packed=frac(min(saturate(value),.999999)*float3(1,255,65025));
    return packed-packed.yzz*float3(1.0/255.0,1.0/255.0,0);
}
float3 PackPositive(float value) {
    value=max(value,0.0);
    return PackUnit(value/(1.0+value));
}
`;
    const pixel = pack + `
Texture2D<float> RelativeBands : register(t2);
float4 main(float4 pos : SV_POSITION) : SV_Target {
    float value = RelativeBands.Load(int3((int)pos.x + 3, 0, 0)).r;
    return float4(PackPositive(value), 1.0);
}`;

    const controlPixels = 23;
    const stateLayout = `
static const int CONTROL_PIXELS = ${controlPixels};
int StateColumns() { return max(3, min(CONTROL_PIXELS, (int)viewportSize.x)); }
`;
    const warpShader = `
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
static const float PI=3.141592653589793;
static const float3 MAGIC=float3(.1725,.5333,.9137);
static const float3 MAGIC2=float3(.8275,.2314,.7294);
` + pack + stateLayout + `
// 0..2 hold attenuated bands, 3..4 volume, 5..10 the newest six tvol values.
static const int DELAY_BASE=5;
static const int VOLTIME_INDEX=11;
static const int SMOOTH_VOLUME_INDEX=12;
static const int BEAT_AGE_INDEX=13;
static const int BEAT_DELAY_INDEX=14;
static const int GRID_INDEX=15;
static const int FORM_TARGET_INDEX=16;
static const int FORM_SMOOTH_INDEX=17;
static const int SCALE_TARGET_INDEX=18;
static const int SCALE_SMOOTH_INDEX=19;
static const int BEAT_COUNTER_INDEX=20;
static const int MAGIC_INDEX=21;
static const int MAGIC2_INDEX=22;

float UnpackUnit(float3 packed){
    return dot(packed,float3(1,1.0/255.0,1.0/65025.0));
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
float4 State(int pixel){
    uint index=(uint)pixel, columns=(uint)StateColumns();
    return Previous.Load(int3(index%columns,index/columns,0));
}
float Audio(int band){return UnpackPositive(State(band).rgb);}
float Hash11(float value){return frac(sin(value*127.1+311.7)*43758.5453);}

float2x2 Rotate2D(float angle){
    float sn=sin(angle),cs=cos(angle);
    return float2x2(cs,-sn,sn,cs);
}

float3 RenderScene(float2 uv,float2 size,float q1,float q3,float q6,
                   float q7,float q8,float q9,float q10){
    float2 fragment=uv*size;
    float2 ray=(fragment*2.0-size)/size.y;
    float2x2 rotateXZ=Rotate2D(q6/3.0);
    float2x2 rotateXY=Rotate2D(q6/2.0);
    int steps=min(80,(int)ceil(q10));
    float3 output=0.0;

    // Each channel has its own distance accumulator and exit point.
    [loop] for(int channel=0;channel<3;++channel){
        float zOffset=(float)channel-1.0;
        float distanceAlongRay=0.0;
        float channelValue=0.0;
        [loop] for(int march=0;march<steps;++march){
            float3 p=float3(ray*distanceAlongRay,distanceAlongRay-8.0);
            if(abs(p.x)>=5.0) break;

            p.xz=mul(rotateXZ,p.xz);
            p.xy=mul(rotateXY,p.xy);
            float3 absolute=abs(p);
            float diagonal=dot(absolute,float3(.577,.577,.577))*q8;
            float shape=max(max(max(absolute.x,absolute.y),absolute.z),
                            diagonal)-(3.0+q3);

            // edgeDistance starts at 1 and only decreases. The folded grid
            // and sine terms therefore cannot exceed 0.9 and 0.7 respectively.
            float field=shape;
            [branch] if(shape<.9){
                float edgeDistance=1.0;
                float scale=q9;
                [unroll] for(int octave=0;octave<3;++octave){
                    float3 f=abs(frac(p*scale*.5)*2.0-1.0);
                    // Median of the three axes, equivalent to the least
                    // of the three pairwise maxima.
                    float nearest=min(max(f.x,f.y),max(min(f.x,f.y),f.z));
                    edgeDistance=min(edgeDistance,nearest/scale);
                    scale*=.6;
                }
                field=max(shape,edgeDistance-.1);
                // For shape >= -0.15, abs(sin(shape)) - 0.3 <= shape.
                [branch] if(shape<-.15)
                    field=max(field,abs(sin(shape))-.3);
            }
            float stepLength=.01+.15*abs(field+zOffset*.02-(float)march/130.0);
            distanceAlongRay+=stepLength;

            float light=.5+.5*sin((float)march*.3+zOffset*5.0);
            // No highlight can survive the smoothstep outside this interval.
            [branch] if(stepLength<.02){
                float3 grid=floor(p*q1);
                float3 cell=frac(p*q7)-.5;
                float randomPoint=frac(sin(dot(
                    grid,float3(127.0,312.0,75.0)))*43758.0);
                [branch] if(length(cell)<=randomPoint*.3+.1){
                    float randomAngle=frac(sin(dot(
                        grid,float3(44.0,78.0,123.0)))*127.0)*PI*2.0;
                    float surface=smoothstep(.02,.01,stepLength);
                    light+=surface*4.0*sin(randomAngle+(float)march*.4+zOffset*5.0);
                }
            }
            channelValue+=1.6/stepLength*light;
        }
        // Append R, G, then B without an indexed write that forces FXC
        // to unroll the outer loop and duplicate the entire raymarch.
        output=float3(output.yz,channelValue);
    }

    output=output*output/1.0e7;
    float3 exponential=exp(2.0*output);
    return (exponential-1.0)/(exponential+1.0);
}

float4 main(PSInput input) : SV_Target {
    float2 size=max(viewportSize,float2(1,1));
    float step30=max(frameStep*.5,.0001);
    int2 pixel=int2(floor(input.sceneSpacePos.xy));
    // The browser injects the outgoing preset into the new feedback history.
    // A single tolerant RGB sentinel can very rarely occur in that image and
    // make its ordinary pixels look like valid q/state registers. Require a
    // second independent sentinel so preset transitions cannot seed q6 with
    // arbitrary data and briefly send the raymarch into a rapid rotation.
    bool initialized=all(abs(State(MAGIC_INDEX).rgb-MAGIC)<.012) &&
                     all(abs(State(MAGIC2_INDEX).rgb-MAGIC2)<.012);

    float bassAtt=Audio(0),midAtt=Audio(1),trebAtt=Audio(2);
    float volume=sqrt(max(bassAtt+midAtt+trebAtt,0.0))/3.0;
    float previousVolume=initialized?UnpackPositive(State(4).rgb):0.0;
    float volumeRetention=pow(.9,step30);
    float smoothedPrevious=previousVolume*volumeRetention+
                           volume*(1.0-volumeRetention);

    float pvol=initialized?UnpackPositive(State(3).rgb):0.0;
    float pvolRetention=volume>pvol?pow(.5,step30):pow(28.0/30.0,step30);
    pvol=pvol*pvolRetention+volume*(1.0-pvolRetention);

    // At saved step n the queue contains tvol[n] through tvol[n-5].
    // At n+f the delayed signal lies between n-5 and n-4. Only full steps
    // advance the queue. A preview never becomes the next input.
    float delayedTvol=0.0;
    if(initialized){
        delayedTvol=UnpackSigned(State(DELAY_BASE+4).rgb);
        if(step30<1.0)
            delayedTvol=lerp(UnpackSigned(State(DELAY_BASE+5).rgb),delayedTvol,step30);
    }

    const float VOLTIME_PERIOD=188.4955592153876; // 60*PI
    float voltime=initialized
        ? UnpackUnit(State(VOLTIME_INDEX).rgb)*VOLTIME_PERIOD:0.0;
    float smoothVolume=initialized
        ? UnpackPositive(State(SMOOTH_VOLUME_INDEX).rgb):0.0;
    float myVolume=(bassAtt+midAtt+trebAtt)/3.0;
    smoothVolume=myVolume>smoothVolume
        ? myVolume:smoothVolume*pow(.98,step30);
    voltime=frac((voltime+smoothVolume*.0275*step30)/VOLTIME_PERIOD)*
            VOLTIME_PERIOD;

    float beatAge=initialized
        ? UnpackUnit(State(BEAT_AGE_INDEX).rgb)*4.0:0.0;
    float beatDelay=initialized?State(BEAT_DELAY_INDEX).r:
        (Hash11(floor(time*60.0)+1.17)>.5?.5:.25);
    float grid=initialized?floor(State(GRID_INDEX).r*16.0+.5):
        3.0+floor(Hash11(floor(time*60.0)+2.31)*6.0);
    float formTarget=initialized?State(FORM_TARGET_INDEX).r*3.0:
        .6+Hash11(floor(time*60.0)+3.47);
    // The persistent representation must not depend on the current dt.
    // A Draw interval crossing 1/30 s used to reinterpret these RGB values
    // between scalar and packed formats, abruptly changing q8 and q9.
    float formSmooth=initialized
        ? UnpackPositive(State(FORM_SMOOTH_INDEX).rgb):formTarget;
    float scaleTarget=initialized?State(SCALE_TARGET_INDEX).r*3.0:
        .6+Hash11(floor(time*60.0)+4.93)*1.5;
    float scaleSmooth=initialized
        ? UnpackPositive(State(SCALE_SMOOTH_INDEX).rgb):scaleTarget;
    float beatCounter=initialized
        ? floor(State(BEAT_COUNTER_INDEX).r*255.0+.5):0.0;

    beatAge=min(4.0,beatAge+step30/30.0);
    bool beat=beatAge>=beatDelay && myVolume>1.275;
    if(beat){
        beatAge=0.0;
        beatCounter=fmod(beatCounter+1.0,256.0);
        float seed=beatCounter*17.0+floor(time*30.0);
        grid=3.0+floor(Hash11(seed+11.3)*6.0);
        formTarget=.6+Hash11(seed+27.1);
        scaleTarget=.6+Hash11(seed+43.7)*1.5;
    }
    float smoothing30=7.25/30.0;
    float smoothing=1.0-pow(1.0-smoothing30,step30);
    formSmooth=lerp(formSmooth,formTarget,smoothing);
    scaleSmooth=lerp(scaleSmooth,scaleTarget,smoothing);

    float q1=pvol;
    float q3=delayedTvol+1.0;
    float q6=voltime;
    float q7=grid;
    float q8=formSmooth;
    float q9=scaleSmooth;
    float q10=30.0+abs(sin(voltime/5.0))*50.0;

    int stateIndex=pixel.y*StateColumns()+pixel.x;
    [branch] if(pixel.x<StateColumns() && stateIndex<CONTROL_PIXELS){
        if(stateIndex<3) return 0.0;
        if(stateIndex==3) return float4(PackPositive(pvol),1);
        if(stateIndex==4) return float4(PackPositive(smoothedPrevious),1);
        if(stateIndex==DELAY_BASE){
            float prev=initialized?UnpackSigned(State(DELAY_BASE).rgb):0.0;
            float tvol=prev*.8+(volume-smoothedPrevious)*(1.0-.8);
            return float4(PackSigned(tvol),1);
        }
        if(stateIndex<DELAY_BASE+6)
            return initialized?State(stateIndex-1):float4(PackSigned(0.0),1);
        if(stateIndex==VOLTIME_INDEX)
            return float4(PackUnit(voltime/VOLTIME_PERIOD),1);
        if(stateIndex==SMOOTH_VOLUME_INDEX)
            return float4(PackPositive(smoothVolume),1);
        if(stateIndex==BEAT_AGE_INDEX)return float4(PackUnit(beatAge/4.0),1);
        if(stateIndex==BEAT_DELAY_INDEX)return float4(beatDelay,0,0,1);
        if(stateIndex==GRID_INDEX)return float4(grid/16.0,0,0,1);
        if(stateIndex==FORM_TARGET_INDEX)return float4(formTarget/3.0,0,0,1);
        if(stateIndex==FORM_SMOOTH_INDEX)return float4(PackPositive(formSmooth),1);
        if(stateIndex==SCALE_TARGET_INDEX)return float4(scaleTarget/3.0,0,0,1);
        if(stateIndex==SCALE_SMOOTH_INDEX)return float4(PackPositive(scaleSmooth),1);
        if(stateIndex==BEAT_COUNTER_INDEX)return float4(beatCounter/255.0,0,0,1);
        if(stateIndex==MAGIC_INDEX)return float4(MAGIC,1);
        if(stateIndex==MAGIC2_INDEX)return float4(MAGIC2,1);
        return 0.0;
    }

    float2 uv=input.texelSpacePos.xy;
    return float4(saturate(RenderScene(
        uv,size,q1,q3,q6,q7,q8,q9,q10)),1.0);
}`;

    // Replace only the private pixels with scene pixels from below.
    const compShader = `
Texture2D Frame : register(t0);
cbuffer ImageConstants : register(b0) {
    float2 viewportSize;
    float time;
    float frameStep;
};
` + stateLayout + `
float4 main(float4 pos : SV_POSITION) : SV_Target {
    int2 p=int2(pos.xy);
    int cols=StateColumns();
    if(p.x<cols && p.y*cols+p.x<CONTROL_PIXELS){
        int rows=(int)(((uint)CONTROL_PIXELS+(uint)cols-1u)/(uint)cols);
        p.y+=rows;
        if(p.y>=(int)viewportSize.y) return float4(0,0,0,1);
    }
    return float4(Frame.Load(int3(p,0)).rgb,1);
}`;

    return {
        name: "0055", seedFeedback: false, sourceId: 5, source, updateIntervalMs,
        renderer: {
            geometry: [{ vertex, pixel, topology: 'triangle-strip', vertexCount: 4 }],
            feedback: warpShader, directFeedback: true,
            feedbackIntervalMs: 1000 / 30, feedbackPreview: true,
            post: compShader
        }
    };
};
