/**
 * PCM channel entry contained in {@link AudioFormat}.
 *
 * @typedef {Object} AudioChannelInfo
 * @property {number} Index
 *    Zero-based position of the channel in interleaved PCM samples. This value can be passed directly to visualization channel properties.
 * @property {number} Flag
 *    Speaker-position bit from {@link AudioFormat.ChannelConfig ChannelConfig}. Combining the flags of all channel entries produces the format's channel mask.
 * @property {Array<string>} Names
 *    Known lower-case names for this speaker position. The first value is the canonical full name; subsequent values are short or familiar aliases. The array is empty for an unknown channel flag.
 *    <table>
 *    <thead><tr><th>Canonical name</th><th>Aliases</th></tr></thead>
 *    <tbody>
 *    <tr><td><b>front-left</b></td><td><b>fl</b>, <b>left</b></td></tr>
 *    <tr><td><b>front-right</b></td><td><b>fr</b>, <b>right</b></td></tr>
 *    <tr><td><b>front-center</b></td><td><b>fc</b>, <b>center</b></td></tr>
 *    <tr><td><b>low-frequency-effects</b></td><td><b>lfe</b></td></tr>
 *    <tr><td><b>back-left</b></td><td><b>bl</b>, <b>rear-left</b></td></tr>
 *    <tr><td><b>back-right</b></td><td><b>br</b>, <b>rear-right</b></td></tr>
 *    <tr><td><b>front-center-left</b></td><td><b>fcl</b></td></tr>
 *    <tr><td><b>front-center-right</b></td><td><b>fcr</b></td></tr>
 *    <tr><td><b>back-center</b></td><td><b>bc</b>, <b>rear-center</b></td></tr>
 *    <tr><td><b>side-left</b></td><td><b>sl</b></td></tr>
 *    <tr><td><b>side-right</b></td><td><b>sr</b></td></tr>
 *    <tr><td><b>top-center</b></td><td><b>tc</b></td></tr>
 *    <tr><td><b>top-front-left</b></td><td><b>tfl</b></td></tr>
 *    <tr><td><b>top-front-center</b></td><td><b>tfc</b></td></tr>
 *    <tr><td><b>top-front-right</b></td><td><b>tfr</b></td></tr>
 *    <tr><td><b>top-back-left</b></td><td><b>tbl</b></td></tr>
 *    <tr><td><b>top-back-center</b></td><td><b>tbc</b></td></tr>
 *    <tr><td><b>top-back-right</b></td><td><b>tbr</b></td></tr>
 *    </tbody>
 *    </table>
 */

/**
 * Current visualization PCM-format snapshot returned by {@link vis.AudioFormat}.
 * It describes the post-processing stream received by visualizations and can therefore differ from the source file's format.
 *
 * @typedef {Object} AudioFormat
 * @property {number} SampleRate
 *    PCM sample rate in hertz.
 * @property {number} ChannelCount
 *    Number of interleaved PCM channels.
 * @property {number} ChannelConfig
 *    foobar2000 channel-mask value describing the speaker positions in the stream.
 * @property {Array<AudioChannelInfo>} Channels
 *    Channel entries ordered by PCM index. The array contains {@link AudioFormat.ChannelCount ChannelCount} entries.
 */

/**
 * Snapshot of the shared shader cache used by {@link vis.CreateAsync}.
 * Each unique DXBC program occupies one entry, whether compiled from HLSL
 * or supplied as bytecode. Explicit {@link d2d.Compile} and {@link d2d.CompileAsync}
 * calls bypass the cache. {@link ShaderCacheStats.Hits Hits},
 * {@link ShaderCacheStats.Misses Misses} and {@link ShaderCacheStats.Evictions Evictions}
 * accumulate during the process lifetime.
 *
 * @typedef {Object} ShaderCacheStats
 * @property {number} Entries Number of distinct DXBC programs retained in the cache.
 * @property {number} Bytes Approximate CPU bytes retained for DXBC and HLSL keys. Excludes GPU memory and container overhead.
 * @property {number} Hits Requests that matched a cached HLSL key or identical DXBC.
 * @property {number} Misses Requests without a completed match. Concurrent requests can share a compilation and still count as separate misses.
 * @property {number} Evictions Entries removed when limits are exceeded or reduced.
 */

/**
 * Shader program accepted by {@link vis.CreateAsync} in any renderer stage.
 * A string must contain non-empty HLSL with entry point <b>main</b>.
 * Bytecode must be valid DXBC for the corresponding graphics stage (shader model 4.0, 4.1 or 5.0) or compute stage (<b>cs_5_0</b> with reflection data),
 * in a non-empty, non-shared buffer that has not been detached.
 * The GPU must support the chosen shader profile. Every program must follow
 * the source or image-pass input layout described in {@link module:Visualizations Visualization API}.
 * @typedef {string|Uint8Array|ArrayBuffer} VisualizationShaderCode
 */

/**
 * Optional object form for a {@link VisualizationShaderRenderer.feedback feedback} or {@link VisualizationShaderRenderer.post post} image pass.
 * A pass may also be supplied directly as {@link VisualizationShaderCode}
 * when no image files or offscreen results are needed. The main {@link VisualizationShaderRenderer.shader shader} stage does not use this object form.
 * @typedef {Object} VisualizationImagePass
 * @property {VisualizationShaderCode} shader Program that processes the preceding RGBA image at <b>t0</b> with sampler <b>s0</b>.
 * @property {Array<number>} [inputs] One to eight zero-based indices into {@link VisualizationShaderRenderer.passes passes}, bound in list order from t4 to t11. Use sampler s0. Feedback reads saved results and post reads current results. See <a href="module-Visualizations.html#offscreen-passes">Offscreen passes</a>.
 * @property {Array<string>} [textures] One to three non-empty image-file paths, bound in order at <b>t1–t3</b> with samplers <b>s1–s3</b>.
 *    Omit this property or use null for no files. Empty arrays are invalid. Direct feedback without passes disallows files. With passes, feedback may use at most two files when compute reads history at t3.
 *    Paths use the usual script image-path resolution. Files are loaded during asynchronous creation
 *    and retained as decoded image data. After a graphics-device reset, GPU textures are recreated from that data;
 *    files are not read again. To load changed file contents, create a new visualization. Each pass sees only its own images.
 */

/**
 * One intermediate image in <a href="module-Visualizations.html#offscreen-passes">Offscreen passes</a>.
 * A feedback or post pass selects results through {@link VisualizationImagePass.inputs inputs}.
 * @typedef {Object} VisualizationOffscreenPass
 * @property {VisualizationShaderCode} shader Pixel program. Read the selected image at t0 with linear clamp sampler s0. The b0 dimensions refer to this pass's output.
 * @property {string|number} [input="frame"] "frame" for the completed image including any injection, "warp" for the background before the source (requires feedback), or an earlier zero-based integer index to inherit its capture point.
 * @property {number} [scale=1] Fraction of each full target dimension, greater than 0 and at most 1. Round each dimension up to at least one pixel.
 * @property {string} [format="rgba16f"] "rgba16f" stores four half-precision channels. "r32f" stores one float. The 128 MiB limit includes extra copies retained for feedback.
 */

/**
 * One compute dispatch before the source image is drawn. Requires D3D feature level 11.0.
 * @typedef {Object} VisualizationComputePass
 * @property {VisualizationShaderCode} shader HLSL or <b>cs_5_0</b> DXBC with reflection data. Write <b>RWStructuredBuffer&lt;float4&gt;</b> at u0 using [numthreads(X, 1, 1)]. With direct feedback (including feedback with passes), reading the previous saved image at compute t3 makes the current compute result available at warp t3.
 * @property {number} count Number of float4 elements in the output buffer, an integer from 1 to 1048576.
 * @property {number} [groups] Thread groups along X, an integer from 1 to 65535. Defaults to ceil({@link VisualizationComputePass.count count} / X).
 */

/**
 * One instanced draw. Both stages use the source audio textures and constants.
 * @typedef {Object} VisualizationGeometryPass
 * @property {VisualizationShaderCode} vertex Vertex program. Inputs may use <b>SV_VertexID</b> and <b>SV_InstanceID</b>. Output must include <b>SV_POSITION</b> in clip space.
 * @property {VisualizationShaderCode} pixel Pixel program with matching interpolated inputs and premultiplied RGBA output at <b>SV_Target</b>.
 * @property {string} topology One of point-list, line-list, line-strip, triangle-list or triangle-strip.
 * @property {number} vertexCount Vertices per instance, a positive uint32 integer.
 * @property {number} [instanceCount=1] Instances per draw, a positive uint32 integer.
 * @property {string} [blend="normal"] normal uses premultiplied source-over. additive sums RGBA within the source image.
 */

/**
 * Renderer configuration for {@link vis.CreateAsync}. Source analysis settings
 * belong in the second argument. Shader output uses premultiplied RGBA.
 * @typedef {Object} VisualizationShaderRenderer
 * @property {VisualizationShaderCode} [shader] Pixel {@link VisualizationShaderRenderer.shader shader} for the source image. Required when {@link VisualizationShaderRenderer.geometry geometry} is omitted.
 * @property {VisualizationComputePass} [compute] Prepare a shared GPU buffer for the source {@link VisualizationShaderRenderer.shader shader} and {@link VisualizationShaderRenderer.geometry geometry}. Requires {@link VisualizationShaderRenderer.shader shader}, {@link VisualizationShaderRenderer.geometry geometry} or both.
 * @property {VisualizationGeometryPass|Array<VisualizationGeometryPass>} [geometry] One draw or an array of 1–4 draws in order after the optional source shader. Direct feedback draws onto warped history and requires normal blending.
 * @property {VisualizationShaderCode|VisualizationImagePass} [feedback] One image pass transforming previous history before the current source is composited over it. Omit or pass null to disable feedback.
 * @property {VisualizationShaderCode|VisualizationImagePass|Array<VisualizationShaderCode|VisualizationImagePass>} [post]
 *    One image pass or an array of 1–4 passes, executed in order after the current image is complete.
 *    Each reads the preceding image. With direct {@link VisualizationShaderRenderer.feedback feedback} or {@link VisualizationShaderRenderer.passes passes}, supply at most one {@link VisualizationShaderRenderer.post post}. Omit or pass null to disable {@link VisualizationShaderRenderer.post post}-processing.
 * @property {number} [feedbackIntervalMs=0] Feedback-history interval: 0 for every {@link Visualization#Draw Visualization.Draw}, or a finite number from 1 to 1000 milliseconds.
 *    A positive value requires {@link VisualizationShaderRenderer.feedback feedback}. Change it later through {@link Visualization#FeedbackIntervalMs Visualization.FeedbackIntervalMs}.
 *    This setting does not create a timer; missed intervals are skipped and post passes still run on each draw.
 * @property {boolean} [feedbackPreview=false] Preview fractional source and warp steps between saved frames. Requires {@link VisualizationShaderRenderer.feedback feedback}. Only active with a positive {@link VisualizationShaderRenderer.feedbackIntervalMs feedbackIntervalMs}.
 * @property {Array<VisualizationOffscreenPass>} [passes] One to eight offscreen images. Reference at least one via {@link VisualizationImagePass.inputs feedback.inputs} or {@link VisualizationImagePass.inputs post.inputs}. With {@link VisualizationShaderRenderer.feedback feedback} this automatically selects direct drawing. Without {@link VisualizationShaderRenderer.feedback feedback} use frame {@link VisualizationImagePass.inputs inputs} and one final {@link VisualizationShaderRenderer.post post}. See <a href="module-Visualizations.html#offscreen-passes">Offscreen passes</a>.
 * @property {boolean} [directFeedback=false] Draw directly over warped history. Requires {@link VisualizationShaderRenderer.feedback feedback}, normal {@link VisualizationShaderRenderer.geometry geometry} blending and at most one {@link VisualizationShaderRenderer.post post}. Without {@link VisualizationShaderRenderer.passes passes}, supply {@link VisualizationShaderRenderer.geometry geometry} and omit the source {@link VisualizationShaderRenderer.shader shader} and file textures. With {@link VisualizationShaderRenderer.passes passes}, source shaders and files are supported. See <a href="module-Visualizations.html#direct-feedback">Rendering paths</a>.
 * @property {boolean} [feedbackTransparent=false] Start and composite history over transparent black instead of opaque black, retaining shader alpha. A true value requires {@link VisualizationShaderRenderer.feedback feedback}.
 * @property {boolean} [stopOnPause=false] Freeze the last completed image, including post effects, while playback is paused.
 *    A frozen image is scaled on resize without reprocessing. When false, shaders continue to run using retained audio data.
 *    This setting does not stop native audio analysis or schedule panel repaints.
 */

/**
 * Creates visualizations and manages the per-panel native audio analysis service.<br>
 * For a guided introduction, see {@link module:Visualizations Visualization API}.
 * @namespace
 */
let vis = {
    /**
     * Shared native audio engine update interval, in milliseconds.<br>
     * Default: <b>16</b>. Accepts unsigned integer milliseconds from 1 to 4,294,967,295.
     * This controls the requested cadence of PCM acquisition and source updates during playback,
     * not the panel repaint interval or shader feedback cadence.
     * Spectrum can request FFT analysis less often using its <b>fftRateDivisor</b> setting
     * (runtime property <b>FftRateDivisor</b>), while level smoothing and peak dynamics continue
     * on every engine tick. Spectrogram requests FFT analysis at its <b>columnIntervalMs</b> cadence
     * (runtime property <b>ColumnIntervalMs</b>), limited by the engine update cadence.
     * Neither setting changes the shared engine interval.
     * @type {number}
     */
    UpdateIntervalMs: 16,

    /**
     * Returns a fresh snapshot of the PCM format currently received by the
     * panel's visualization engine, or <b>null</b> when there is no current
     * audio stream. See {@link AudioFormat} for the returned object properties.<br>
     * Channel names can be passed to visualization <b>Channel</b>,
     * <b>LeftChannel</b>, and <b>RightChannel</b> properties.<br>
     * Paused playback retains the last format. The property is <b>null</b> when
     * the engine has no current format, including stopped playback or before the
     * first audio chunk or while the analysis thread sleeps. Reading it does not create or start the visualization engine.
     * <p><b>Example:</b></p>
     * ```js
     * const format = vis.AudioFormat;
     * if (format) {
     *     for (const channel of format.Channels) {
     *         console.log(channel.Index + ": " + channel.Names.join(", "));
     *     }
     * }
     * ```
     * @type {?AudioFormat}
     * @readonly
     * @sourceFile ../../component/samples/vis/Builtin - Channel Explorer.js
     */
    AudioFormat: undefined,

    /**
     * HLSL compiler profile used by subsequent {@link vis.CreateAsync CreateAsync} calls in this panel.
     * Default: <b>"ps_4_0"</b>. Allowed: <b>"ps_4_0"</b>, <b>"ps_4_1"</b>, <b>"ps_5_0"</b>.
     * Geometry vertex programs use the matching vs_4_0, vs_4_1 or vs_5_0 profile.
     * With compute, source and geometry HLSL use shader model 5.0. Feedback also uses <b>ps_5_0</b> when compute reads saved history. Other feedback shaders, offscreen passes and post use the captured pixel profile. Changing it does not
     * alter pending compilations, existing visualizations or supplied DXBC.
     * The chosen profile must be supported by the GPU. This property does not
     * change the defaults of {@link d2d.Compile} or {@link d2d.CompileAsync}.
     * @type {string}
     * @see {@link vis.ShaderFlags}
     */
    ShaderTarget: "ps_4_0",

    /**
     * HLSL compiler flags used by subsequent {@link vis.CreateAsync CreateAsync} calls in this panel.
     * Default: <b>0x8008</b>, combining optimization level 3 and row-major matrix packing.
     * Accepts an unsigned 32-bit bitmask; see {@link module:Flags.D2DCompileFlags D2DCompileFlags}.
     * The mask is forwarded unchanged to the compiler for every HLSL stage in the call.
     * Like {@link vis.ShaderTarget ShaderTarget}, it is captured at creation time and does not affect supplied DXBC
     * or the separate defaults of {@link d2d.Compile} and {@link d2d.CompileAsync}.
     * Target and flags are part of the native shader-cache key.
     * @type {number}
     * @see {@link vis.ShaderTarget}
     */
    ShaderFlags: 0x8008,

    /**
     * Maximum number of distinct DXBC programs retained in the shared native
     * LRU cache. The default is <b>1024</b>. Accepts integers from <b>0</b> to
     * <b>4294967295</b>. Raising the limit does not preallocate entries or
     * change the byte limit.
     * The limit applies across all JSplitter panels and takes effect immediately.
     * Set to zero to disable this cache. Changing the value can evict entries,
     * but does not interrupt shader visualizations that are already running.
     * This setting is not persisted across foobar2000 restarts.
     * @type {number}
     * @see {@link vis.ShaderCacheMaxBytes}
     * @see {@link vis.ShaderCacheStats}
     */
    ShaderCacheMaxEntries: 1024,

    /**
     * Approximate CPU-memory limit for retained HLSL keys
     * and compiled or supplied DXBC in the shared native LRU cache, in <b>bytes</b>.
     * Default: <b>16777216</b> (16 MiB); allowed range: <b>0–1073741824</b>
     * (1 GiB). Both the byte limit and {@link vis.ShaderCacheMaxEntries ShaderCacheMaxEntries}
     * must be satisfied; zero in either property disables caching.
     * Changes take effect immediately and are not persisted across restarts.
     * Does not include GPU memory.
     * @type {number}
     * @see {@link vis.ShaderCacheStats}
     */
    ShaderCacheMaxBytes: 16777216,

    /**
     * Snapshot of the process-wide shader cache shared by HLSL and DXBC stages.
     * Each read creates a new object; the numbers are not live-updating
     * properties. See {@link ShaderCacheStats} for its five fields. Read the
     * limits separately via {@link vis.ShaderCacheMaxEntries ShaderCacheMaxEntries} and
     * {@link vis.ShaderCacheMaxBytes ShaderCacheMaxBytes}.
     * {@link d2d.Compile} and {@link d2d.CompileAsync} do not populate
     * this cache. Passing their result to {@link vis.CreateAsync CreateAsync} does.
     * <p><b>Example:</b></p>
     * ```js
     * const s = vis.ShaderCacheStats;
     * console.log(`${s.Entries}/${vis.ShaderCacheMaxEntries} shaders, ` +
     *     `${(s.Bytes / 1048576).toFixed(2)} MiB; ` +
     *     `${s.Hits} hits, ${s.Misses} misses, ${s.Evictions} evictions`);
     * ```
     * @type {ShaderCacheStats}
     * @readonly
     */
    ShaderCacheStats: undefined,

    /**
     * Creates a visualization with a built-in renderer or JavaScript drawing callback synchronously.<br>
     * <b>source_id</b> selects one of six native audio sources. Use a numeric
     * source ID (0–5) or a named constant from {@link module:Flags.VisSourceType VisSourceType}
     * after loading <b>docs/Flags.js</b> with {@link include}.
     * Omitted, null or undefined <b>source_params</b> and <b>renderer</b> use the defaults.
     * When a source snapshot is available, a callback receives <b>(gr, x, y, width, height, data)</b> when
     * {@link Visualization#Draw Visualization.Draw} is called; native analysis still prepares its data.
     * See {@link module:Visualizations Visualization API} for source settings,
     * built-in renderer settings and callback data. Use {@link vis.CreateAsync CreateAsync} for HLSL/DXBC renderers.
     * <p><b>Example:</b></p>
     * ```js
     * include('docs/Flags.js');
     * const waveform = vis.Create(VisSourceType.Waveform);
     * const envelope = vis.Create(VisSourceType.Waveform, { points: 256 }, { style: "envelope" });
     * ```
     * @param {number} source_id Numeric audio source ID (0-5). See {@link module:Flags.VisSourceType VisSourceType}
     * @param {Object} [source_params] Initial native source analysis settings or null. Set <b>active</b> to <b>false</b> to defer analysis until {@link Visualization#Active Visualization.Active} is enabled.
     * @param {Object|function} [renderer] Built-in display settings or JS drawing callback.
     * @returns {Visualization}
     * @sourceFile ../../component/samples/vis/Builtin - Waveform.js
     * @sourceFile ../../component/samples/vis/Builtin - Spectrum.js
     * @sourceFile ../../component/samples/vis/Builtin - Peak Meter.js
     * @sourceFile ../../component/samples/vis/Builtin - VU Meter.js
     * @sourceFile ../../component/samples/vis/Builtin - Spectrogram.js
     * @sourceFile ../../component/samples/vis/Builtin - Vectorscope.js
     * @sourceFile ../../component/samples/vis/Builtin - Interactive Showcase.js
     * @sourceFile ../../component/samples/vis/JS - Waveform.js
     * @sourceFile ../../component/samples/vis/JS - Spectrum.js
     * @sourceFile ../../component/samples/vis/JS - Peak Meter.js
     * @sourceFile ../../component/samples/vis/JS - VU Meter.js
     * @sourceFile ../../component/samples/vis/JS - Spectrogram.js
     * @sourceFile ../../component/samples/vis/JS - Vectorscope.js
     */
    Create: function (source_id, source_params, renderer) { },

    /**
     * Creates a shader visualization and returns a Promise resolving to it.
     * Requires a {@link VisualizationShaderRenderer}; built-in settings and JavaScript
     * drawing callbacks use {@link vis.Create Create} instead.
     * <p>HLSL stages are compiled off the UI thread using the current
     * {@link vis.ShaderTarget ShaderTarget} and {@link vis.ShaderFlags ShaderFlags} and
     * can be reused through the shared shader cache. Precompiled DXBC bypasses HLSL
     * compilation. Configuration, compilation and creation failures reject the Promise.</p>
     * <p>Draw only after the Promise resolves, with {@link window.DrawMode} set to 1
     * (Direct2D). Creation does not schedule repaints. Source runtime properties remain
     * available; shader programs and pipeline structure are fixed at creation time, while
     * {@link Visualization#FeedbackIntervalMs Visualization.FeedbackIntervalMs} remains adjustable.</p>
     * <p><b>Example:</b></p>
     * ```js
     * include('docs/Flags.js');
     * window.DrawMode = 1;
     * let visual = null;
     * // 'hlsl' contains a complete source shader; see the linked examples.
     * vis.CreateAsync(VisSourceType.Waveform, null, { shader: hlsl })
     *     .then(v => { visual = v; window.Repaint(); })
     *     .catch(e => console.log("Visualization creation failed: " + e));
     * ```
     * @param {number} source_id Numeric audio source ID (0–5). See {@link module:Flags.VisSourceType VisSourceType}
     * @param {Object} source_params Initial native source analysis settings, or null/undefined to use defaults. Set <b>active</b> to <b>false</b> to defer analysis until {@link Visualization#Active Visualization.Active} is enabled.
     * @param {VisualizationShaderRenderer} renderer Shader pipeline configuration.
     * @returns {Promise<Visualization>}
     * @sourceFile ../../component/samples/vis/Shader - Compute.js
     * @sourceFile ../../component/samples/vis/Shader - Geometry.js
     * @sourceFile ../../component/samples/vis/Shader - Waveform.js
     * @sourceFile ../../component/samples/vis/Shader - Spectrum.js
     * @sourceFile ../../component/samples/vis/Shader - Peak Meter.js
     * @sourceFile ../../component/samples/vis/Shader - VU Meter.js
     * @sourceFile ../../component/samples/vis/Shader - Spectrogram.js
     * @sourceFile ../../component/samples/vis/Shader - Vectorscope.js
     * @sourceFile ../../component/samples/vis/Shader - Image Post.js
     * @sourceFile ../../component/samples/vis/Shader - Feedback and Two Posts.js
     * @sourceFile ../../component/samples/vis/Shader - MilkDrop 0101.js
     * @sourceFile ../../component/samples/vis/Shader - MilkDrop ALL.js
     */
    CreateAsync: function (source_id, source_params, renderer) { }
};

/**
 * Object returned by {@link vis.Create} and {@link vis.CreateAsync}.
 * This is a documentation-only instance description, not a constructor exposed by
 * the {@link vis} namespace. A visualization retains its native audio subscription while alive.<br>
 * Source runtime properties are exposed directly on this object; built-in renderers
 * add their renderer properties to the same object. See
 * {@link module:Visualizations Visualization API} for the complete property tables.
 * @hideconstructor
 */
class Visualization {
    /**
     * Draws this visualization within the specified rectangle. Call from
     * {@link module:Callbacks.on_paint on_paint} using the current graphics context.
     * The method does not change {@link vis.UpdateIntervalMs} or schedule another repaint.
     * With shader feedback enabled, it also advances history when a step is due.<br>
     * Built-in and JavaScript callback renderers support GDI and Direct2D; shader
     * renderers created with {@link vis.CreateAsync CreateAsync} require Direct2D.
     * @param {D2DGraphics|GdiGraphics} gr Current drawing context.
     * @param {number} x Left edge in panel pixels.
     * @param {number} y Top edge in panel pixels.
     * @param {number} width Destination width in pixels.
     * @param {number} height Destination height in pixels.
     */
    Draw(gr, x, y, width, height) { }

    /**
     * Numeric native source type used to create this visualization. See {@link module:Flags.VisSourceType VisSourceType}
     * @type {number}
     * @readonly
     */
    SourceType = undefined;

    /**
     * Renderer family: built-in, JavaScript callback, or shader. See {@link module:Flags.VisRendererType VisRendererType}
     * @type {number}
     * @readonly
     */
    RendererType = undefined;

    /**
     * Controls native audio analysis for this visualization. The default is <b>true</b>.
     * Set <b>active</b> to <b>false</b> in the source options to create an inactive visualization.
     * Setting this property to <b>false</b> preserves settings and the last published data.
     * {@link Visualization#Draw Draw} can still render the last available snapshot and advance shader feedback.
     * Stop requesting repaints separately when hiding a view.
     * The shared analysis thread sleeps while all visualizations are inactive and wakes when one becomes active.
     * Analysis resumes at the current playback position without processing the missed interval.
     * @type {boolean}
     * @sourceFile ../../component/samples/vis/Builtin - Spectrum.js
     * @example
     * const spectrum = vis.Create(VisSourceType.Spectrum, { active: false });
     * spectrum.Active = window.IsVisible;
     */
    Active = true;

    /**
     * Shader visualizations only. Read or set the history interval in milliseconds.
     * Zero updates history on each {@link Visualization#Draw Draw}. A positive value (1–1000, including fractions) requires feedback.
     * Changing the interval resets the schedule while preserving history and pending injection.
     * See <a href="module-Visualizations.html#feedback-interval-ms">Feedback update rate</a>.
     * @type {number}
     */
    FeedbackIntervalMs = 0;

    /**
     * Shader visualizations with feedback only. Copies the bitmap now and queues it
     * for the next full history update after the source, before frame passes and post.
     * A later call replaces the pending copy. Previews leave it pending.
     * See <a href="module-Visualizations.html#inject-feedback">Bitmap injection</a>.
     * @param {D2DBitmap} bitmap Nonempty image on the same Direct2D device, at most 4096 pixels per side and 4,194,304 pixels in total.
     */
    InjectFeedback(bitmap) { }

    /**
     * Diagnostic information about this visualization and its native audio
     * engine. The engine reports <b>subscribers</b>, <b>activeSubscribers</b>, <b>sleeping</b> and <b>updates</b> alongside source and feedback statistics.
     * @type {string}
     * @readonly
     */
    DebugInfo = undefined;
}
