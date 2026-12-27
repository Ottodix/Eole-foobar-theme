// MilkDrop 0362 — XorDev rings. Rasterize the 48×36 mesh directly, no recursive image or control pixels.
MilkDropPresets["0362"] = function (TARGET_FPS) {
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
float2 WarpVertex(float2 original, float2 size) {
    float2 aspect = min(float2(1, 1), float2(size.x / size.y, size.y / size.x));
    float2 vertex = float2(original.x * 2 - 1, 1 - original.y * 2);
    float zoom = 1.00496;
    float2 uv = float2(.5 + vertex.x * aspect.x * .5 / zoom, .5 - vertex.y * aspect.y * .5 / zoom);
    uv = (uv - .5) / float2(.99967, .99990) + .5;
    float4 factors = float4(11.68 + 4 * cos(time * 1.413 + 10),
                            8.77 + 3 * cos(time * 1.113 + 7),
                            10.54 + 3 * cos(time * 1.233 + 3),
                            11.49 + 4 * cos(time * .933 + 5));
    float amount = .00016 * .0035 / 1.331;
    uv.x += amount * (sin(time * .333 + (vertex.x * factors.x - vertex.y * factors.w) / 1.331) +
                      cos(time * .753 - (vertex.x * factors.y - vertex.y * factors.z) / 1.331));
    uv.y += amount * (cos(time * .375 - (vertex.x * factors.z + vertex.y * factors.y) / 1.331) +
                      sin(time * .825 + (vertex.x * factors.x + vertex.y * factors.w) / 1.331));
    return .5 + (uv - .5) / aspect + .5 / size;
}
struct Cell { float4 pos:SV_POSITION; float2 uv:TEXCOORD0; };
Cell main(uint id:SV_VertexID,uint k:SV_InstanceID) {
    float2 corner=float2(k%48u+(id&1u),k/48u+(id>>1u))/float2(48,36);
    Cell cell;
    cell.pos=float4(corner*float2(2,-2)+float2(-1,1),0,1);
    cell.uv=WarpVertex(corner,viewportSize);
    return cell;
}`;

    const pixel0 = `
Texture2D<float> B : register(t2);
cbuffer C : register(b0) {
    float2 viewportSize;
    float time;
    float pointCount;
    float frameStep;
};
float4 main(float4 pos:SV_POSITION,float2 uv:TEXCOORD0):SV_Target {
    float bassAtt=B.Load(int3(3,0,0)).r, trebAtt=B.Load(int3(5,0,0)).r;
    float2 size=viewportSize;
    float3 FC = float3(uv * size, bassAtt);
    float q1 = .62 * (.6 * sin(.374 * time) + .4 * sin(.294 * time));
    float q3 = .62 * (.6 * sin(-.174 * time) + .4 * sin(.364 * time));
    float q4 = .62 * (.6 * sin(.234 * time) + .4 * sin(-.271 * time));
    const float PI = 3.80132711084, PI2 = 7.222521510596;
    float3 o = 0;
    float3 dir=normalize(FC * 2 + q3 - float3(size.x, size.y, size.y));
    float3 p = 0;
    float z = 0, f = 0;
    [fastopt] for (int iter = 0; iter < 30; ++iter) {
        float index = iter + 1;
        f = .002 + abs(length(p.xy) - 4 + q1 + dot(cos(p), sin(p).yzx)) / 8;
        z += f;
        o += (1.5 + bassAtt / 3 + sin(index * .2 * trebAtt / 6 + z + time + float3(5, 1, 2))) / f / 4;
        p = z * dir;
        p.z -= time;
        [unroll] for (int j = 1; j <= 6; ++j) {
            float jf = (float)j;
            p += sin(round(p.yxz * PI2) / PI * jf + q4) / jf;
        }
    }
    return float4(saturate(tanh(o.rgb / 1000)), 1);
}`;

    return {
        name: "0362", sourceId: 5, source, updateIntervalMs: 17,
        renderer: {
            geometry: [
                { vertex: vertex0, pixel: pixel0, topology: 'triangle-strip', vertexCount: 4, instanceCount: 1728 }
            ]
        }
    };
};
