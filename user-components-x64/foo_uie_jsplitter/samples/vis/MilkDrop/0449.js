// MilkDrop 0449 — R234 / Purple Lava. Global .53/.47 source weights, spatial plasma for warp and composite.
// 16 and 480 valid PCM samples with a two-way filter. R32F stores the 49 x 37 plasma weights.
MilkDropPresets["0449"] = function (TARGET_FPS) {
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
groupshared float2 xy[16];
groupshared float2 pcm[496];
float2 Stereo(int j){
    int idx=clamp(max((int)pointCount-480,0)+j,0,max(0,(int)pointCount-1));
    return clamp(float2(LeftPCM.Load(int3(idx,0,0)),RightPCM.Load(int3(idx,0,0))),-1,1);
}
float PlasmaVertex(int2 target, float2 aspect) {
    int x0 = 0, x1 = 48, y0 = 0, y1 = 36;
    float dt = .25;
    float topLeft = .112, topRight = .841, bottomLeft = .010, bottomRight = .694;
    [fastopt] for (int level = 0; level < 8; ++level) {
        if (all(target == int2(x0, y0)))
            return topLeft;
        if (all(target == int2(x1, y0)))
            return topRight;
        if (all(target == int2(x0, y1)))
            return bottomLeft;
        if (all(target == int2(x1, y1)))
            return bottomRight;
        int middleX = (x0 + x1) >> 1, middleY = (y0 + y1) >> 1;
        bool wide = x1 - x0 >= 2, tall = y1 - y0 >= 2;
        float left = 0, right = 0, top = 0, bottom = 0;
        if (tall) {
            left = (topLeft + bottomLeft) * .5 + (x0 == 0 ? -.59 : -.776) * dt * aspect.y;
            right = (topRight + bottomRight) * .5 - .776 * dt * aspect.y;
            if (all(target == int2(x0, middleY)))
                return left;
            if (all(target == int2(x1, middleY)))
                return right;
        }
        if (wide) {
            top = (topLeft + topRight) * .5 + (y0 == 0 ? .682 : -.98) * dt * aspect.x;
            bottom = (bottomLeft + bottomRight) * .5 - .98 * dt * aspect.x;
            if (all(target == int2(middleX, y0)))
                return top;
            if (all(target == int2(middleX, y1)))
                return bottom;
        }
        if (wide && tall) {
            float centre = (left + right + top + bottom) * .25 + .388 * dt;
            if (all(target == int2(middleX, middleY)))
                return centre;
            bool useRight = target.x > middleX, useBottom = target.y > middleY;
            if (!useRight && !useBottom) {
                topRight = top;
                bottomLeft = left;
                bottomRight = centre;
                x1 = middleX;
                y1 = middleY;
            } else if (useRight && !useBottom) {
                topLeft = top;
                bottomLeft = centre;
                bottomRight = right;
                x0 = middleX;
                y1 = middleY;
            } else if (!useRight && useBottom) {
                topLeft = left;
                topRight = centre;
                bottomRight = bottom;
                x1 = middleX;
                y0 = middleY;
            } else {
                topLeft = centre;
                topRight = right;
                bottomLeft = bottom;
                x0 = middleX;
                y0 = middleY;
            }
            dt *= .5;
        } else
            return topLeft;
    }
    return topLeft;
}
float PlasmaMinimum(float2 aspect) {
    float3 basis = float3(1, aspect);
    return min(min(dot(float3(.1275625, -.245, 0), basis), dot(float3(.0817304687, -.0850917969, -.138763672), basis)),
               dot(float3(.0450625, 0, -.19359375), basis));
}
float PlasmaMaximum(float2 aspect) {
    float3 basis = float3(1, aspect);
    return max(max(dot(float3(.784046875, .1065625, 0), basis), .841),
               max(dot(float3(.829609375, .03196875, 0), basis), dot(float3(.81821875, .05328125, 0), basis)));
}
float PlasmaWeight(int2 vertex, float2 aspect, float minimum, float maximum) {
    float normalized = (PlasmaVertex(vertex, aspect) - minimum) / max(maximum - minimum, 1e-7);
    return saturate((normalized - .4610745) / .14665);
}
float2 BuiltInVertex(float2 original,
                     float2 size,
                     float zoom,
                     float rotation,
                     float2 centre,
                     float warpAmount,
                     float warpScale,
                     float warpSpeed,
                     float step30) {
    float2 aspect = min(float2(1, 1), float2(size.x / size.y, size.y / size.x));
    float2 vertex = float2(original.x * 2 - 1, 1 - original.y * 2);
    float zoomStep = pow(max(zoom, 1e-5), step30);
    float2 uv = float2(.5 + vertex.x * aspect.x * .5 / zoomStep, .5 - vertex.y * aspect.y * .5 / zoomStep);
    float2 delta = uv - centre;
    float c = cos(rotation * step30), s = sin(rotation * step30);
    uv = centre + float2(c * delta.x - s * delta.y, s * delta.x + c * delta.y);
    float4 factors = float4(11.68 + 4 * cos(time * 1.413 + 10),
                            8.77 + 3 * cos(time * 1.113 + 7),
                            10.54 + 3 * cos(time * 1.233 + 3),
                            11.49 + 4 * cos(time * .933 + 5));
    float amount = .0035 * warpAmount * step30;
    uv.x +=
        amount * (sin(time * warpSpeed * .333 + vertex.x * factors.x / warpScale - vertex.y * factors.w / warpScale) +
                  cos(time * warpSpeed * .753 - vertex.x * factors.y / warpScale + vertex.y * factors.z / warpScale));
    uv.y +=
        amount * (cos(time * warpSpeed * .375 - vertex.x * factors.z / warpScale - vertex.y * factors.y / warpScale) +
                  sin(time * warpSpeed * .825 + vertex.x * factors.x / warpScale + vertex.y * factors.w / warpScale));
    return .5 + (uv - .5) / aspect + .5 / size;
}
float2 P1Vertex(float2 original, float2 size, float step30, float bass, float bassAtt, float mid, float trebAtt) {
    float vol = (bass + mid) / 6;
    float rotation = .01 * (1 - trebAtt) + .03 * (.6 * sin(.381 * time) + .4 * sin(.479 * time));
    float2 centre = float2(.5 + .41 * (.6 * sin(.374 * time) + .4 * sin(.294 * time)),
                           .5 + .41 * (.6 * sin(.393 * time) + .4 * sin(.223 * time)));
    return BuiltInVertex(
        original, size, 1.0201 * (1 - .02 * bassAtt), rotation, centre, .81954 * vol, 16.217, 9.861, step30);
}
float2 P2Vertex(float2 original, float2 size, float step30, float bass) {
    float2 aspect = min(float2(1, 1), float2(size.x / size.y, size.y / size.x));
    float2 vertex = float2(original.x * 2 - 1, 1 - original.y * 2);
    float rad = length(vertex * aspect), ang = atan2(vertex.y * aspect.y, vertex.x * aspect.x);
    float zoom = .99245 + .02 * cos(rad * 16 + ang * 3 - time * 3.5) * (bass / 3 - rad);
    return BuiltInVertex(original, size, zoom, .0279 * (.8 - rad), float2(.5, .495), .36278, 4.365, 1, step30);
}
float3 BlendVertex(float2 coord,float2 dims,float step30,uint idx,float4 drive){
    float2 aspect=min(float2(1,1),dims/dims.yx);
    float b=PlasmaWeight(int2(idx%49u,idx/49u),aspect,PlasmaMinimum(aspect),PlasmaMaximum(aspect));
    float2 a=P1Vertex(coord,dims,step30,drive.x,drive.z,drive.y,drive.w);
    float2 z=P2Vertex(coord,dims,step30,drive.x);
    return float3(lerp(a,z,b),b);
}
[numthreads(512,1,1)]
void main(uint i:SV_GroupIndex){
    uint width,height;
    Previous.GetDimensions(width,height);
    float2 dims=width>0u ? float2(width,height) : viewportSize;
    float fraction=frameStep*.5;
    float4 drive=float4(RelativeBands.Load(int3(0,0,0)), RelativeBands.Load(int3(1,0,0)), RelativeBands.Load(int3(3,0,0)), RelativeBands.Load(int3(5,0,0)));
    [loop] for(uint idx=i;idx<1813u;idx+=512u) {
        float2 coord=float2(idx%49u,idx/49u)/float2(48,36);
        Wave[496u+idx]=float4(BlendVertex(coord,dims,fraction,idx,drive),1);
    }
    // Only the saved step emits new PCM. Previews still warp the last wave.
    if(frameStep<2.0)return;
    if(i<2u){
        int n=i==0?480:16;
        int start=i==0?0:232;
        int base=i==0?0:480;
        float2 v=Stereo(start);
        pcm[base]=v;
        [loop] for(int j=1;j<n;j++){
            v=lerp(Stereo(j+start),v,.7);
            pcm[base+j]=v;
        }
        [loop] for(int k=n-2;k>=0;k--){
            v=lerp(pcm[base+k],v,.7);
            pcm[base+k]=v;
        }
    }
    GroupMemoryBarrierWithGroupSync();
    float2 unit=max(viewportSize.x,viewportSize.y)*float2(1,-1);
    if(i<16u)xy[i]=.5*viewportSize+pcm[480u+i]*unit*2.446336;
    if(i<480u)Wave[i]=float4(.5*viewportSize+pcm[i]*unit*.410276,0,1);
    GroupMemoryBarrierWithGroupSync();
    if(i<16u){
        float2 m=.5*(-.15*xy[i>0u?i-1u:0u]+1.15*xy[i]+1.15*xy[min(i+1u,15u) ]-.15*xy[min(i+2u,15u)]);
        Wave[480u+i]=float4(xy[i],m);
    }
}`;

    const shader = `
Texture2D<float> LeftPCM : register(t0);
Texture2D<float> RightPCM : register(t1);
Texture2D<float> RelativeBands : register(t2);
cbuffer VisConstants : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
struct PSInput {
    float4 clipSpacePos : SV_POSITION;
    float4 sceneSpacePos : SCENE_POS;
};
float CircleCoordinate(float2 uv, float2 centre, float2 size) {
    return length((uv - centre) * size) * 2 / min(size.x, size.y);
}
float Coverage(float radius, float distanceToCentre, float2 size) {
    float feather = 2 / min(size.x, size.y);
    return 1 - smoothstep(radius - feather, radius + feather, distanceToCentre);
}
float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1, 1)), uv = input.sceneSpacePos.xy / size;
    int count = (int)pointCount;
    if (count < 480)
        return 0;
    float step30 = 1, bassAtt = max(RelativeBands.Load(int3(3, 0, 0)).r, 0),
          midAtt = max(RelativeBands.Load(int3(4, 0, 0)).r, 0);
    float d0 = CircleCoordinate(uv, float2(.5, .485), size);
    float shape0 = Coverage(.06623, d0, size) * saturate(1 - d0 / .06623);
    float4 p2 = float4(0, 0, 0, .1 * shape0 * .47);
    float phase = time * 15;
    [unroll] for (int instance = 0; instance < 4; ++instance) {
        float angle = time / (float)max(instance, 1) * .7 * (instance > 0 ? 1 : 0);
        float2 centre = float2(.5 + .225 * sin(angle), .5 + .3 * cos(angle));
        centre -= .4 * centre * float2(sin(time), cos(time));
        float radius = .1 * midAtt, dist = CircleCoordinate(uv, centre, size),
              radial = Coverage(radius, dist, size) * saturate(1 - dist / max(radius, 1e-6));
        float3 colour = .5 + .5 * sin(phase + float3(0, 4.188, 2.094));
        p2.rgb += colour * radial * step30 * .47;
    }
    float2 centre2 = float2(.5 + .225 * sin(time + 2.09), .5 + .3 * cos(time + 2.09));
    float radius2 = .1 * bassAtt, dist2 = CircleCoordinate(uv, centre2, size),
          radial2 = Coverage(radius2, dist2, size) * saturate(1 - dist2 / max(radius2, 1e-6));
    float3 colour2 =
        float3(.464 + .464 * sin(time * 13.92), .46 + .46 * sin(time * 13.8 + 3.6436), .5 + .5 * sin(phase + 2.094));
    p2.rgb += colour2 * radial2 * step30 * .47;
    return saturate(p2);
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
    o.pos=Clip(Wave[k].xy+(corner-.5)*(viewportSize.x>=1024?3:2));
    o.colour=float4(.9*.47,0,0,.47);
    if(frameStep<2.0)o.pos=float4(2,2,0,1);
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
struct Strip {
    float4 pos:SV_POSITION;
    nointerpolation float4 ca:COLOR0;
    nointerpolation float4 cb:COLOR1;
    float2 uv:TEXCOORD0;
    nointerpolation float span:TEXCOORD1;
};
Strip main(uint id:SV_VertexID,uint k:SV_InstanceID) {
    uint layer=k/30u;
    uint j=k%30u;
    uint v=480u+(j>>1u);
    float4 pair=Wave[v];
    float2 a=(j&1u)?pair.zw:pair.xy;
    float2 b=(j&1u)?Wave[v+1u].xy:pair.zw;
    float2 shift=float2(layer==1u||layer==2u?1:0,layer>1u?-1:0);
    a+=shift; b+=shift;
    if(layer>0u && viewportSize.x<512) a=b=-10;
    float4 ca=float4(.53,.53,.53,0),cb=ca;
    float span=length(b-a);
    float2 t=span>1e-6?(b-a)/span:float2(1,0);
    float2 q=float2((id&1u)?span+1.2:-1.2,(id&2u)?1.2:-1.2);
    Strip o;
    o.pos=Clip(a+t*q.x+float2(-t.y,t.x)*q.y);
    o.ca=ca; o.cb=cb;
    o.span=span; o.uv=q;
    if(frameStep<2.0)o.pos=float4(2,2,0,1);
    return o;
}`;

    const pixel1 = `
float4 main(float4 pos:SV_POSITION,nointerpolation float4 ca:COLOR0,
            nointerpolation float4 cb:COLOR1,float2 uv:TEXCOORD0,
            nointerpolation float span:TEXCOORD1):SV_Target {
    float4 c=lerp(ca,cb,saturate(uv.x/max(span,1e-6)));
    float d=length(float2(uv.x-clamp(uv.x,0.0,span),uv.y));
    return c*(1.0-smoothstep(.35,1.15,d));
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
    c*=0.757+0.243*saturate(5.0*sqrt(max(0.0,min(margin.x,margin.y))));
` : ''}    return float4(c,1);
}`;

    const mask = `
Texture2D Frame : register(t0);
SamplerState Filter : register(s0);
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
float PlasmaVertex(int2 target, float2 aspect) {
    int x0 = 0, x1 = 48, y0 = 0, y1 = 36;
    float dt = .25;
    float topLeft = .112, topRight = .841, bottomLeft = .010, bottomRight = .694;
    [fastopt] for (int level = 0; level < 8; ++level) {
        if (all(target == int2(x0, y0)))
            return topLeft;
        if (all(target == int2(x1, y0)))
            return topRight;
        if (all(target == int2(x0, y1)))
            return bottomLeft;
        if (all(target == int2(x1, y1)))
            return bottomRight;
        int middleX = (x0 + x1) >> 1, middleY = (y0 + y1) >> 1;
        bool wide = x1 - x0 >= 2, tall = y1 - y0 >= 2;
        float left = 0, right = 0, top = 0, bottom = 0;
        if (tall) {
            left = (topLeft + bottomLeft) * .5 + (x0 == 0 ? -.59 : -.776) * dt * aspect.y;
            right = (topRight + bottomRight) * .5 - .776 * dt * aspect.y;
            if (all(target == int2(x0, middleY)))
                return left;
            if (all(target == int2(x1, middleY)))
                return right;
        }
        if (wide) {
            top = (topLeft + topRight) * .5 + (y0 == 0 ? .682 : -.98) * dt * aspect.x;
            bottom = (bottomLeft + bottomRight) * .5 - .98 * dt * aspect.x;
            if (all(target == int2(middleX, y0)))
                return top;
            if (all(target == int2(middleX, y1)))
                return bottom;
        }
        if (wide && tall) {
            float centre = (left + right + top + bottom) * .25 + .388 * dt;
            if (all(target == int2(middleX, middleY)))
                return centre;
            bool useRight = target.x > middleX, useBottom = target.y > middleY;
            if (!useRight && !useBottom) {
                topRight = top;
                bottomLeft = left;
                bottomRight = centre;
                x1 = middleX;
                y1 = middleY;
            } else if (useRight && !useBottom) {
                topLeft = top;
                bottomLeft = centre;
                bottomRight = right;
                x0 = middleX;
                y1 = middleY;
            } else if (!useRight && useBottom) {
                topLeft = left;
                topRight = centre;
                bottomRight = bottom;
                x1 = middleX;
                y0 = middleY;
            } else {
                topLeft = centre;
                topRight = right;
                bottomLeft = bottom;
                x0 = middleX;
                y0 = middleY;
            }
            dt *= .5;
        } else
            return topLeft;
    }
    return topLeft;
}
float PlasmaMinimum(float2 aspect) {
    float3 basis = float3(1, aspect);
    return min(min(dot(float3(.1275625, -.245, 0), basis), dot(float3(.0817304687, -.0850917969, -.138763672), basis)),
               dot(float3(.0450625, 0, -.19359375), basis));
}
float PlasmaMaximum(float2 aspect) {
    float3 basis = float3(1, aspect);
    return max(max(dot(float3(.784046875, .1065625, 0), basis), .841),
               max(dot(float3(.829609375, .03196875, 0), basis), dot(float3(.81821875, .05328125, 0), basis)));
}
float PlasmaWeight(int2 vertex, float2 aspect, float minimum, float maximum) {
    float normalized = (PlasmaVertex(vertex, aspect) - minimum) / max(maximum - minimum, 1e-7);
    return saturate((normalized - .4610745) / .14665);
}
float4 main(PSInput input):SV_Target {
    int2 xy=int2(input.sceneSpacePos.xy);
    if(xy.x>48||xy.y>36)return 0;
    uint w,h;
    Frame.GetDimensions(w,h);
    float2 aspect=min(float2(1,1),float2(w,h)/float2(h,w));
    return float4(PlasmaWeight(xy,aspect,PlasmaMinimum(aspect),PlasmaMaximum(aspect)),0,0,1);
}
`;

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
float3 History(float2 uv,float2 size){
    return Previous.SampleLevel(BlurSampler,frac(uv),0).rgb;
}
StructuredBuffer<float4> MeshData : register(t3);
float3 AtVertex(uint idx,float2 dims,float fraction){
    float4 data=MeshData[496u+idx];
    if(data.w==0) return float3(float2(idx%49u,idx/49u)/float2(48,36),.47);
    return data.xyz;
}
float3 MeshUV(float2 uv,float2 size,float step30){
    float2 scaled=saturate(uv)*float2(48,36);
    float2 cell=min(floor(scaled),float2(47,35));
    float2 f=scaled-cell;
    uint v=(uint)cell.x+(uint)cell.y*49u;
    bool lo=f.x+f.y<=1;
    float3 w=lo?float3(1-f.x-f.y,f.x,f.y):float3(1-f.y,1-f.x,f.x+f.y-1);
    return w.x*AtVertex(lo?v:v+1u,size,step30)
          +w.y*AtVertex(lo?v+1u:v+49u,size,step30)
          +w.z*AtVertex(lo?v+49u:v+50u,size,step30);
}
float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1, 1)), original = input.sceneSpacePos.xy / size;
    float step30=min(frameStep*.5,1);
    float3 pose=MeshUV(original,size,step30);
    float2 uv=pose.xy;
    float blend=pose.z;
    float3 first = History(uv, size);
    float2 motion = uv - original;
    float3 p1 = History(original + motion * dot(first, float3(.299, .587, .114)), size);
    float multiplier = pow(.99, step30), subtract = .002 * (1 - multiplier) / (1 - .99);
    p1 = p1 * multiplier - subtract;
    float2 d = 4 / size;
    float2 blurUV[5] = {
        frac(uv + float2(d.x, 0)), frac(uv - float2(d.x, 0)), frac(uv + float2(0, d.y)), frac(uv - float2(0, d.y)), uv};
    float3 blurValue[5];
    [unroll] for (int blurIndex = 0; blurIndex < 5; ++blurIndex) blurValue[blurIndex] = Soft1(blurUV[blurIndex]);
    float3 dx = blurValue[0] - blurValue[1], dy = blurValue[2] - blurValue[3], b = blurValue[4], p2 = 0;
    float flow = step30;
    float2 sampleUV = uv + (float2(dx.y, dy.y) * 4 / size + float2(dx.x, dy.x) * 16 / size) * flow;
    p2.y = History(sampleUV, size).y;
    p2.y += (p2.y - b.y) * .042 * step30 - .00735 * step30;
    sampleUV = uv + (float2(dx.x, dy.x) * 4 / size + float2(dx.z, dy.z) * 16 / size) * flow;
    p2.x = History(sampleUV, size).x;
    p2.x += (p2.x - b.x) * .042 * step30 - .00735 * step30;
    sampleUV = uv + (float2(dx.z, dy.z) * 4 / size + float2(dx.y, dy.y) * 16 / size) * flow;
    p2.z = History(sampleUV, size).z;
    p2.z += (p2.z - b.z) * .042 * step30 - .00735 * step30;
    return float4(saturate(lerp(p1, p2, blend)), 1);
}`;

    const post = `
SamplerState BlurSampler : register(s0);
Texture2D<float4> Level1 : register(t4);
float3 Soft1(float2 uv){return Level1.SampleLevel(BlurSampler,uv,0).rgb;}
Texture2D<float4> Level2 : register(t5);
float3 Soft2(float2 uv){return Level2.SampleLevel(BlurSampler,uv,0).rgb;}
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
float PlasmaVertex(int2 target, float2 aspect) {
    int x0 = 0, x1 = 48, y0 = 0, y1 = 36;
    float dt = .25;
    float topLeft = .112, topRight = .841, bottomLeft = .010, bottomRight = .694;
    [fastopt] for (int level = 0; level < 8; ++level) {
        if (all(target == int2(x0, y0)))
            return topLeft;
        if (all(target == int2(x1, y0)))
            return topRight;
        if (all(target == int2(x0, y1)))
            return bottomLeft;
        if (all(target == int2(x1, y1)))
            return bottomRight;
        int middleX = (x0 + x1) >> 1, middleY = (y0 + y1) >> 1;
        bool wide = x1 - x0 >= 2, tall = y1 - y0 >= 2;
        float left = 0, right = 0, top = 0, bottom = 0;
        if (tall) {
            left = (topLeft + bottomLeft) * .5 + (x0 == 0 ? -.59 : -.776) * dt * aspect.y;
            right = (topRight + bottomRight) * .5 - .776 * dt * aspect.y;
            if (all(target == int2(x0, middleY)))
                return left;
            if (all(target == int2(x1, middleY)))
                return right;
        }
        if (wide) {
            top = (topLeft + topRight) * .5 + (y0 == 0 ? .682 : -.98) * dt * aspect.x;
            bottom = (bottomLeft + bottomRight) * .5 - .98 * dt * aspect.x;
            if (all(target == int2(middleX, y0)))
                return top;
            if (all(target == int2(middleX, y1)))
                return bottom;
        }
        if (wide && tall) {
            float centre = (left + right + top + bottom) * .25 + .388 * dt;
            if (all(target == int2(middleX, middleY)))
                return centre;
            bool useRight = target.x > middleX, useBottom = target.y > middleY;
            if (!useRight && !useBottom) {
                topRight = top;
                bottomLeft = left;
                bottomRight = centre;
                x1 = middleX;
                y1 = middleY;
            } else if (useRight && !useBottom) {
                topLeft = top;
                bottomLeft = centre;
                bottomRight = right;
                x0 = middleX;
                y1 = middleY;
            } else if (!useRight && useBottom) {
                topLeft = left;
                topRight = centre;
                bottomRight = bottom;
                x1 = middleX;
                y0 = middleY;
            } else {
                topLeft = centre;
                topRight = right;
                bottomLeft = bottom;
                x0 = middleX;
                y0 = middleY;
            }
            dt *= .5;
        } else
            return topLeft;
    }
    return topLeft;
}
float PlasmaMinimum(float2 aspect) {
    float3 basis = float3(1, aspect);
    return min(min(dot(float3(.1275625, -.245, 0), basis), dot(float3(.0817304687, -.0850917969, -.138763672), basis)),
               dot(float3(.0450625, 0, -.19359375), basis));
}
float PlasmaMaximum(float2 aspect) {
    float3 basis = float3(1, aspect);
    return max(max(dot(float3(.784046875, .1065625, 0), basis), .841),
               max(dot(float3(.829609375, .03196875, 0), basis), dot(float3(.81821875, .05328125, 0), basis)));
}
float PlasmaWeight(int2 vertex, float2 aspect, float minimum, float maximum) {
    float normalized = (PlasmaVertex(vertex, aspect) - minimum) / max(maximum - minimum, 1e-7);
    return saturate((normalized - .4610745) / .14665);
}
Texture2D<float> Weights:register(t6);
float Weight(int2 v, float2 aspect,float lo,float hi){
    uint w,h;
    Weights.GetDimensions(w,h);
    [branch] if(w>=49u&&h>=37u)return Weights.Load(int3(v,0));
    return PlasmaWeight(v,aspect,lo,hi);
}
float PlasmaMask(float2 uv, float2 size) {
    const float2 grid = float2(48, 36);
    float2 aspect = min(float2(1, 1), float2(size.x / size.y, size.y / size.x));
    float minimum = PlasmaMinimum(aspect), maximum = PlasmaMaximum(aspect);
    float2 scaled = saturate(uv) * grid, cell = min(floor(scaled), grid - 1), f = scaled - cell;
    bool lower = f.x + f.y <= 1;
    int2 c0 = int2(lower ? cell : cell + float2(1, 0)), c1 = int2(lower ? cell + float2(1, 0) : cell + float2(0, 1)),
         c2 = int2(lower ? cell + float2(0, 1) : cell + 1);
    float3 weights = lower ? float3(1 - f.x - f.y, f.x, f.y) : float3(1 - f.y, 1 - f.x, f.x + f.y - 1);
    int2 vertices[3] = {c0, c1, c2};
    float result = 0;
    [unroll] for (int corner = 0; corner < 3; ++corner) result +=
        weights[corner] * Weight(vertices[corner], aspect, minimum, maximum);
    return result;
}
float2 TextureUV(float2 uv, float2 origin, float2 scale) {
    return origin + uv * scale;
}
float3 Image(float2 uv, float2 size, float2 origin, float2 scale) {
    uv = saturate(uv);
    return Frame.SampleLevel(BlurSampler, TextureUV(uv, origin, scale), 0).rgb;
}
float3 Composite(float2 uv, float2 size, float2 origin, float2 scale, bool second) {
    float2 d = 1 / size;
    float3 dx = Image(uv + float2(d.x, 0), size, origin, scale) - Image(uv - float2(d.x, 0), size, origin, scale),
           dy = Image(uv + float2(0, d.y), size, origin, scale) - Image(uv - float2(0, d.y), size, origin, scale);
    float2 dz = float2(dx.y, dy.y) * 3;
    d = 2 / size;
    dx = Soft1(uv + float2(d.x, 0)) - Soft1(uv - float2(d.x, 0));
    dy = Soft1(uv + float2(0, d.y)) - Soft1(uv - float2(0, d.y));
    dz += float2(dx.y, dy.y);
    float3 result =
        (pow(length(dz) * (second ? .9 : .8), .7) + Soft2(uv).y * (second ? .6 : .4) - .1) *
        (second ? float3(3.3, 2.5, .7) : float3(3.3, .5, .7));
    result = lerp(result,
                  second ? float3(.6, .1, 0) : float3(.2, .1, 0),
                  Image(uv + float2(dx.x, dy.x) / size * 18, size, origin, scale).x * 6);
    result = lerp(result, 1, Image(uv, size, origin, scale).z);
    if (second)
        result -= .07;
    return saturate(result);
}
float4 main(PSInput input) : SV_Target {
    float2 size = max(viewportSize, float2(1, 1)), uv = input.sceneSpacePos.xy / size;
    float2 scale = float2(ddx(input.texelSpacePos.x) * size.x, ddy(input.texelSpacePos.y) * size.y),
           origin = input.texelSpacePos.xy - uv * scale;
    return float4(
        lerp(Composite(uv, size, origin, scale, false), Composite(uv, size, origin, scale, true), PlasmaMask(uv, size)),
        1);
}`;

    return {
        name: "0449", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            compute: { shader: compute, count: 2309, groups: 1 },
            shader,
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 480 },
                { vertex: vertex1, pixel: pixel1, topology: 'triangle-strip', vertexCount: 4, instanceCount: 120 }
            ],
            passes: [
                { shader: horizontal, input: "warp", scale: 0.5 },
                { shader: vertical(true), input: 0, scale: 0.25 },
                { shader: horizontal, input: 1, scale: 0.125 },
                { shader: vertical(false), input: 2, scale: 0.125 },
                { shader: mask, input: "frame", scale: 0.125, format: "r32f" }
            ],
            feedbackIntervalMs: 1000 / 30,
            feedbackPreview: true,
            feedback: { shader: feedback, inputs: [1] },
            post: { shader: post, inputs: [1, 3, 4] }
        }
    };
};
