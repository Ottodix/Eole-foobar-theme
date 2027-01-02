include('docs/Flags.js');
window.DrawMode = 1;
vis.UpdateIntervalMs = 16;

// Two stereo traces. A single thread walks the PCM window once because each
// filtered pair depends on the previous pair. Both instances share that result.
const points = 1024;
const compute = `
Texture2D<float> LeftPCM : register(t0);
Texture2D<float> RightPCM : register(t1);
RWStructuredBuffer<float4> Trace : register(u0);

[numthreads(1, 1, 1)]
void main() {
    uint count, stride;
    Trace.GetDimensions(count, stride);
    float2 filtered = 0;
    [loop] for (uint i = 0; i < count; ++i) {
        float2 pcm = float2(LeftPCM.Load(int3(i, 0, 0)), RightPCM.Load(int3(i, 0, 0)));
        filtered = lerp(filtered, pcm, 0.35);
        float x = 2.0 * i / (count - 1) - 1.0;
        Trace[i] = float4(x, filtered, saturate(abs(pcm.x - pcm.y)));
    }
}`;

const vertex = `
StructuredBuffer<float4> Trace : register(t3);
struct Vertex {
    float4 position : SV_POSITION;
    float3 color : COLOR0;
};
Vertex main(uint id : SV_VertexID, uint channel : SV_InstanceID) {
    float4 p = Trace[id];
    float y = channel == 0 ? 0.5 + 0.46 * p.y : -0.5 + 0.46 * p.z;
    Vertex v;
    v.position = float4(p.x, y, 0, 1);
    v.color = lerp(float3(0.18, 0.88, 0.93), float3(1.0, 0.55, 0.25), p.w);
    return v;
}`;
const pixel = `
float4 main(float4 position : SV_POSITION, float3 color : COLOR0) : SV_Target {
    return float4(color, 1);
}`;

let waveform = null;
vis.CreateAsync(VisSourceType.Vectorscope, { points, durationMs: 40 }, {
    compute: { shader: compute, count: points, groups: 1 },
    geometry: { vertex, pixel, topology: 'line-strip', vertexCount: points, instanceCount: 2 },
    stopOnPause: true
}).then(value => {
    waveform = value;
    window.Repaint();
}).catch(error => console.log('Compute example failed — ' + error));

function on_paint(gr) {
    const w = window.Width, h = window.Height;
    if (w <= 0 || h <= 0) return;
    gr.FillSolidRect(0, 0, w, h, 0xff09141c);
    if (waveform) waveform.Draw(gr, 0, 0, w, h);
}

setInterval(() => { if (waveform) window.Repaint(); }, 33);
