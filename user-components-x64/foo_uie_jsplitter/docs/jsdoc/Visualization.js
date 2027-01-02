/**
 * <p>JSplitter provides a visualization API built around reusable audio sources and renderers. A <b>source</b> prepares audio measurements; a <b>renderer</b> turns them into a picture. Six native sources are available: Waveform, Spectrum, Peak Meter, VU Meter, Spectrogram, and Vectorscope. Each source can use its built-in renderer or provide data to a custom JavaScript or shader renderer.</p>
 * <p>This article covers both approaches: it starts with the built-in visualizations and their settings, then explains how the same sources can be used with custom renderers.</p>
 * <h2>How the analysis engine works</h2>
 * <p>Each panel has one native analysis engine shared by its visualizations. It starts with the first visualization, stops after the last one is released, and performs audio analysis on a dedicated thread.</p>
 * <p>Active sources request only the measurements they need, and compatible analysis work is reused automatically. Set {@link Visualization#Active Visualization.Active} independently on any built-in, JavaScript or shader visualization. With no active sources, the thread waits without polling the playback clock or reading PCM. Set <b>active</b> to <b>false</b> in the source options to start with analysis disabled. {@link vis.UpdateIntervalMs} controls the requested shared engine update cadence; the default is <b>16 ms</b>. Individual sources may perform analysis less often while continuing to update their presentation dynamics on each engine tick. Panel repainting is independent: scripts request repaints and {@link Visualization#Draw Visualization.Draw} renders the latest available snapshot.</p>
 * <h2>Creating your first visualization</h2>
 * <p>Start playback and run this complete script in a panel. It creates one waveform, draws it in the paint callback and requests regular repaints:</p>
 * ```js
 * include('docs/Flags.js');
 * // Create a waveform visualization with default settings and built-in renderer.
 * const waveform = vis.Create(VisSourceType.Waveform);
 *
 * // Match the background as well, so theme-colored content remains visible.
 * const backgroundColor = window.InstanceType === UIInstanceType.DefaultUI ?
 *     window.GetColourDUI(ColourTypeDUI.background) : window.GetColourCUI(ColourTypeCUI.background);
 *
 * function on_paint(gr) {
 *     const w = window.Width, h = window.Height;
 *     gr.FillSolidRect(0, 0, w, h, backgroundColor);
 *     if (w > 0 && h > 0) waveform.Draw(gr, 0, 0, w, h);
 * }
 *
 * setInterval(() => window.Repaint(), 33); // Request roughly 30 FPS presentation.
 * ```
 * <p>{@link include include} loads the named constants used by the script. {@link module:Callbacks.on_paint on_paint} paints the panel, {@link Visualization#Draw Visualization.Draw} draws the latest visualization snapshot inside the specified rectangle, and the timer requests another paint with {@link window.Repaint Repaint}. A visualization does not clear the panel, so draw the background before calling {@link Visualization#Draw Visualization.Draw}. The built-in renderer uses the active UI text color by default; the example therefore uses the matching DUI/CUI background color.</p>
 * <h2>Sources and renderers</h2>
 * <p>Audio reaches the engine as <b>PCM</b> (Pulse-Code Modulation): successive amplitude samples for each channel.</p>
 * <p>{@link vis.Create vis.Create} creates a visualization from one of JSplitter's native audio sources.</p>
 *
 * ```text
 * Create(source_id[, source_params, renderer])
 * ```
 *
 * <p><b>source_id</b> selects which audio source to use. It is a numeric source ID from 0 to 5; for readability, use the corresponding {@link module:Flags.VisSourceType VisSourceType} constants.</p>
 * <p><b>source_params</b> configures the source analysis. Available settings depend on the selected source and are listed with each visualization below. Omit the argument, or pass null or undefined, to use the source defaults.</p>
 * ```js
 * const spectrum = vis.Create(VisSourceType.Spectrum, { fftSize: 2048 });
 * ```
 * <p><b>renderer</b> controls how the source data is displayed. With {@link vis.Create Create}, pass either a built-in renderer settings object or a JavaScript drawing callback. Omit the argument, or pass null or undefined, to use the default built-in renderer.</p>
 * ```js
 * const waveform = vis.Create(VisSourceType.Waveform, null, { style: "line", lineWidth: 2 });
 * ```
 * <p>The returned {@link Visualization} object has {@link Visualization#Draw Visualization.Draw}, which draws inside the specified rectangle in panel pixels. The visualization does not schedule repaints by itself, so the script requests them with {@link window.Repaint window.Repaint}. Create the visualization once, outside {@link module:Callbacks.on_paint on_paint}.</p>
 * <div class="doc-note"><b>Built-in renderers support both GDI and Direct2D.</b> They draw through the graphics context passed to {@link Visualization#Draw Visualization.Draw}. JavaScript callback renderers likewise use the panel's current GDI or Direct2D context. Only shader renderers created with {@link vis.CreateAsync CreateAsync} require Direct2D ({@link window.DrawMode} = 1).</div>
 * <h3>Changing settings at runtime</h3>
 * <p>The returned {@link Visualization} object exposes settings that can be inspected and changed at runtime. The tables below pair creation settings with their corresponding runtime properties. Unless noted otherwise, exposed settings are readable and writable.</p>
 * <p>Source and renderer settings are exposed on the same visualization object. Source properties remain available with every renderer type. Built-in renderer properties are exposed only by built-in visualizations; JavaScript callbacks perform their own drawing, while shader visualizations expose only their shader-specific renderer properties.</p>
 * ```js
 * const waveform = vis.Create(VisSourceType.Waveform, { points: 256 }, { style: "envelope" });
 * waveform.Points = 512;
 * waveform.Style = "line";
 * ```
 * <p>Creation settings use lower camel case, such as <b>fftSize</b>; the corresponding runtime properties use JSplitter property naming, such as <b>FftSize</b>. Changing a runtime property updates the running visualization.</p>
 * <p id="built-in-opacity">All six built-in renderers support <b>opacity</b> at creation time and the live <b>Opacity</b> property (0–1; default 1). It controls transparency of the completed visualization, including its effects and markers. JavaScript callback and shader renderers do not expose this property.</p>
 * ```js
 * const waveform = vis.Create(VisSourceType.Waveform, null, { opacity: 0.5 });
 * waveform.Opacity = 0.8; // Change output transparency without recreating it.
 * ```
 * <p>On the returned visualization object, {@link Visualization#SourceType Visualization.SourceType}, {@link Visualization#RendererType Visualization.RendererType}, and {@link Visualization#DebugInfo Visualization.DebugInfo} are read-only.</p>
 * <h3>Selecting source channels</h3>
 * <p>Waveform, Spectrum, Peak Meter, VU Meter, and Spectrogram use <b>channel</b> to select the audio input. Vectorscope uses <b>leftChannel</b> and <b>rightChannel</b> instead.</p>
 * <p>A channel selector accepts a channel name or PCM index:</p>
 * ```js
 * const left = vis.Create(VisSourceType.Waveform, { channel: "left" });
 * const second = vis.Create(VisSourceType.Waveform, { channel: 1 });
 * ```
 * <p>The same selector can be changed later through <b>Channel</b>:</p>
 * ```js
 * left.Channel = "right";
 * ```
 * <table class="vis-settings" style="table-layout:fixed;width:100%"><colgroup><col style="width:28%"><col style="width:72%"></colgroup>
 * <thead><tr><th>Selector</th><th>Meaning</th></tr></thead>
 * <tbody>
 * <tr><td><b>"mix"</b></td><td>Mix all available channels to mono. This is the default.</td></tr>
 * <tr><td>Channel name</td><td>Select a speaker position such as <b>"left"</b>, <b>"right"</b>, or <b>"rear-left"</b>.</td></tr>
 * <tr><td>Non-negative integer</td><td>Select a fixed PCM channel index.</td></tr>
 * </tbody></table>
 * <p>To inspect the channels available in the current stream, use {@link vis.AudioFormat}. Its {@link AudioFormat.Channels Channels} array lists them in PCM index order with their known names:</p>
 * ```js
 * const format = vis.AudioFormat;
 * if (format) {
 *     for (const channel of format.Channels) {
 *         console.log(channel.Index, channel.Names);
 *     }
 * }
 * ```
 * <p>{@link vis.AudioFormat} describes the current post-processing PCM stream, so it may differ from the source file after DSP, downmixing, or upmixing. It is <b>null</b> when no current audio format is available. See {@link AudioFormat} for the complete object.</p>
 * <p>Vectorscope uses two selectors instead: <b>leftChannel</b> and <b>rightChannel</b> at creation time, and <b>LeftChannel</b> and <b>RightChannel</b> at runtime. They accept channel names or PCM indices, but not <b>"mix"</b>:</p>
 * ```js
 * const vectorscope = vis.Create(VisSourceType.Vectorscope, {
 *     leftChannel: "left",
 *     rightChannel: "right"
 * });
 * ```
 * <h2>Built-in visualizations</h2>
 * <p>JSplitter provides a built-in renderer for each native visualization source. The sections below show creation examples, screenshots, and the corresponding source and renderer settings.</p>
 * <p><b>Interactive showcase:</b> <a href="source-samples-vis-Builtin---Interactive-Showcase.js.html">Builtin - Interactive Showcase.js</a> places all six built-in visualization types in one live grid.</p>
 * <p>Colors in JavaScript settings use <b>0xAARRGGBB</b>. Where a renderer default is described as <b>UI text color</b>, it is initialized from the current DUI/CUI text color when the visualization is created.</p>
 * <h3>Waveform</h3>
 * <p>A waveform displays the recent audio signal as amplitude over time. Its center line represents zero amplitude, with positive and negative excursions on either side. A line trace reveals the oscillations; an envelope makes the signal’s minimum and maximum excursions easier to see at high sample densities.</p>
 * ```js
 * const waveform = vis.Create(
 *     VisSourceType.Waveform,
 *     { points: 384, durationMs: 220, smoothing: 0.25 },
 *     { style: "line", color: 0xff63a4ff, gain: 1.35, glowStrength: 0.5, glowRadius: 4 }
 * );
 * ```
 * <figure class="vis-figure"><img src="assets/vis/waveform.png" alt="Waveform: amplitude variations over a PCM window." loading="lazy"><figcaption>Waveform: amplitude variations over a PCM window.</figcaption></figure>
 * <h4>Source — {@link module:Flags.VisSourceType VisSourceType.Waveform}</h4>
 * <p>The Waveform source prepares either a resampled center trace or a min/max envelope. The built-in line renderer and shader renderer use the center trace; the built-in envelope renderer uses the min/max data. A JavaScript callback receives all three arrays.</p>
 * <table class="vis-settings vis-settings-four" style="table-layout:fixed;width:100%"><colgroup><col style="width:22%"><col style="width:22%"><col style="width:12%"><col style="width:20%"><col style="width:24%"></colgroup>
 * <thead>
 * <tr>
 * <th>Setting</th>
 * <th>Runtime property</th>
 * <th>Default</th>
 * <th>Allowed values</th>
 * <th>Description</th>
 * </tr>
 * </thead>
 * <tbody>
 * <tr>
 * <td><b>active</b></td>
 * <td>{@link Visualization#Active Visualization.Active}</td>
 * <td>true</td>
 * <td>true or false</td>
 * <td>Set to false to pause audio analysis for this source and keep its last data available for drawing.</td>
 * </tr>
 * <tr>
 * <td><b>channel</b></td>
 * <td><b>Channel</b></td>
 * <td>"mix"</td>
 * <td><b>"mix"</b>, channel name, or non-negative PCM index</td>
 * <td>Select the audio input using the channel selector described above. An unavailable channel produces silence.</td>
 * </tr>
 * <tr>
 * <td><b>points</b></td>
 * <td><b>Points</b></td>
 * <td>"auto"</td>
 * <td>Integer 16–4096 or "auto"</td>
 * <td>Resolution of the returned waveform. Automatic mode follows drawing width; a fixed count does not.</td>
 * </tr>
 * <tr>
 * <td><b>durationMs</b></td>
 * <td><b>DurationMs</b></td>
 * <td>300</td>
 * <td>Integer 20–2000 ms</td>
 * <td>How much of the recent PCM signal to show, in milliseconds. Short windows reveal individual oscillations; longer ones show more of the recent signal.</td>
 * </tr>
 * <tr>
 * <td><b>smoothing</b></td>
 * <td><b>Smoothing</b></td>
 * <td>0</td>
 * <td>Finite number 0–1</td>
 * <td>Spatial smoothing applied to the generated waveform. Zero preserves the unsmoothed shape; larger values soften abrupt variations.</td>
 * </tr>
 * <tr>
 * <td><b>circular</b></td>
 * <td><b>Circular</b> (shader only)</td>
 * <td>false</td>
 * <td>true or false</td>
 * <td>Requests periodic/closed waveform sampling for custom renderers. It is honored at creation time by JavaScript callbacks and shader renderers; only shader visualizations expose it as a runtime property. The built-in waveform renderer ignores it.</td>
 * </tr>
 * </tbody>
 * </table>
 * <p><b>Runtime-only:</b> <b>ActualPoints</b> is read-only and reports the effective waveform point count. When <b>Points</b> is "auto", this value follows the current drawing width; with a fixed <b>Points</b> value, it reports that fixed count.</p>
 * <h4>Built-in renderer</h4>
 * <p>The built-in renderer draws either the central trace or the min/max envelope. It can also change the displayed amplitude, stroke width and glow without changing PCM data.</p>
 * <table class="vis-settings vis-settings-four" style="table-layout:fixed;width:100%"><colgroup><col style="width:22%"><col style="width:22%"><col style="width:12%"><col style="width:20%"><col style="width:24%"></colgroup>
 * <thead>
 * <tr>
 * <th>Setting</th>
 * <th>Runtime property</th>
 * <th>Default</th>
 * <th>Allowed values</th>
 * <th>Description</th>
 * </tr>
 * </thead>
 * <tbody>
 * <tr>
 * <td><b>style</b></td>
 * <td><b>Style</b></td>
 * <td>"line"</td>
 * <td>"line" or "envelope"</td>
 * <td>"line" draws the central sample trace; "envelope" shows each interval’s minimum and maximum as vertical strokes.</td>
 * </tr>
 * <tr>
 * <td><b>color</b></td>
 * <td><b>Color</b></td>
 * <td>UI text color</td>
 * <td>32-bit ARGB integer (0x00000000–0xFFFFFFFF)</td>
 * <td>Color used for drawing, in ARGB format; does not change native audio analysis.</td>
 * </tr>
 * <tr>
 * <td><b>gain</b></td>
 * <td><b>Gain</b></td>
 * <td>1</td>
 * <td>Finite number: 0 &lt; value ≤ 16</td>
 * <td>Visual amplitude multiplier; the raw PCM data is unchanged.</td>
 * </tr>
 * <tr>
 * <td><b>lineWidth</b></td>
 * <td><b>LineWidth</b></td>
 * <td>1</td>
 * <td>Finite number: 0 &lt; value ≤ 16 px</td>
 * <td>Thickness of the trace, in pixels.</td>
 * </tr>
 * <tr>
 * <td><b>glowStrength</b></td>
 * <td><b>GlowStrength</b></td>
 * <td>0</td>
 * <td>Finite number: 0–1</td>
 * <td>Controls the intensity of the soft glow; zero disables it.</td>
 * </tr>
 * <tr>
 * <td><b>glowRadius</b></td>
 * <td><b>GlowRadius</b></td>
 * <td>0</td>
 * <td>Finite number: 0–32 px</td>
 * <td>Radius of the optional glow, in pixels.</td>
 * </tr>
 * <tr>
 * <td><b>opacity</b></td>
 * <td><b>Opacity</b></td>
 * <td>1</td>
 * <td>Finite number: 0–1</td>
 * <td>Transparency of the completed visualization, including its effects and markers.</td>
 * </tr>
 * </tbody>
 * </table>
 * <p><b>Sample:</b> <a href="source-samples-vis-Builtin---Waveform.js.html">Builtin - Waveform.js</a>.</p>
 * <h3>Spectrum</h3>
 * <p>A spectrum shows how strongly different frequency regions are present in the current audio. Each vertical band represents a range of frequencies; its height indicates the current magnitude, while an optional marker shows a recently held peak. It is useful for observing the distribution of bass, midrange and treble over time.</p>
 * ```js
 * const spectrum = vis.Create(
 *     VisSourceType.Spectrum,
 *     { fftSize: 4096, bands: 96, maxFrequency: 20000, minDb: -78, peakHoldMs: 180 },
 *     {
 *         colorMode: "gradient", gap: 1,
 *         ranges: [
 *             { to: -36, color: 0xff63a4ff },
 *             { to: -18, color: 0xff63d471 },
 *             { to: -6,  color: 0xffffd166 },
 *             { to: 0,   color: 0xffff5d73 }
 *         ]
 *     }
 * );
 * ```
 * <figure class="vis-figure"><img src="assets/vis/spectrum.png" alt="Spectrum: levels and held peaks across frequency bands." loading="lazy"><figcaption>Spectrum: levels and held peaks across frequency bands.</figcaption></figure>
 * <h4>Source — {@link module:Flags.VisSourceType VisSourceType.Spectrum}</h4>
 * <p>The Spectrum source groups FFT data into frequency bands, then applies gain, dB normalization, smoothing, and peak hold. Current levels and peaks are normalized to 0–1; they are <b>not</b> calibrated peak-dBFS measurements.</p>
 * <table class="vis-settings vis-settings-four" style="table-layout:fixed;width:100%"><colgroup><col style="width:22%"><col style="width:22%"><col style="width:12%"><col style="width:20%"><col style="width:24%"></colgroup>
 * <thead>
 * <tr>
 * <th>Setting</th>
 * <th>Runtime property</th>
 * <th>Default</th>
 * <th>Allowed values</th>
 * <th>Description</th>
 * </tr>
 * </thead>
 * <tbody>
 * <tr>
 * <td><b>active</b></td>
 * <td>{@link Visualization#Active Visualization.Active}</td>
 * <td>true</td>
 * <td>true or false</td>
 * <td>Set to false to pause audio analysis for this source and keep its last data available for drawing.</td>
 * </tr>
 * <tr>
 * <td><b>channel</b></td>
 * <td><b>Channel</b></td>
 * <td>"mix"</td>
 * <td><b>"mix"</b>, channel name, or non-negative PCM index</td>
 * <td>Select the audio input using the channel selector described above. An unavailable channel produces silence.</td>
 * </tr>
 * <tr>
 * <td><b>fftSize</b></td>
 * <td><b>FftSize</b></td>
 * <td>4096</td>
 * <td>Power of two: 256–16384</td>
 * <td>Fourier-transform length, in samples. By default the source uses up to this many real PCM samples; <b>fftWindowDurationMs</b> can select fewer samples and zero-pad the remaining FFT input. Increasing the transform length alone with a fixed shorter PCM window does not increase the actual frequency resolution.</td>
 * </tr>
 * <tr>
 * <td><b>bands</b></td>
 * <td><b>Bands</b></td>
 * <td>64</td>
 * <td>Integer 4–4096</td>
 * <td>Number of frequency-band values produced by the source. With automatic bar width, the built-in renderer draws up to this many bars, limited by the available width. With a fixed bar width, the source data may be resampled to match the renderer geometry.</td>
 * </tr>
 * <tr>
 * <td><b>fftWindow</b></td>
 * <td><b>FftWindow</b></td>
 * <td>"nuttall4b"</td>
 * <td>"nuttall4b" or "hann"</td>
 * <td>Symmetric FFT window function applied before the transform. Nuttall4b suppresses spectral leakage more strongly; Hann has a narrower main lobe. Both use coherent-gain amplitude normalization. Changing the window forces new target levels on the next audio tick without resetting level or peak dynamics. Compatible FFT results are shared only when the channel, transform size, window function and requested window duration match.</td>
 * </tr>
 * <tr>
 * <td><b>fftWindowDurationMs</b></td>
 * <td><b>FftWindowDurationMs</b></td>
 * <td>0</td>
 * <td>Integer 0–2000 ms (0 = automatic)</td>
 * <td>Maximum duration of the real PCM window used for the Spectrum FFT. Zero preserves the automatic window of up to <b>fftSize</b> samples. A positive value selects up to the corresponding number of samples (rounded to the nearest sample), limited by <b>fftSize</b> and available PCM. The window remains centered on the playback-time anchor. The chosen window function and coherent-gain normalization are applied to the real samples before the remaining FFT input is zero-padded. The FFT length, frequency-bin spacing, shared PCM acquisition and update cadence do not change. Shorter windows can respond to transients more quickly at the expense of true frequency resolution. A runtime change forces new target levels on the next audio tick without resetting level or peak dynamics.</td>
 * </tr>
 * <tr>
 * <td><b>fftRateDivisor</b></td>
 * <td><b>FftRateDivisor</b></td>
 * <td>1</td>
 * <td>Integer 1–64</td>
 * <td>Divides the Spectrum FFT analysis rate relative to {@link vis.UpdateIntervalMs}. During steady playback, a value of N requests FFT analysis and recalculation of target band levels once every N engine ticks. Attack/release smoothing and peak dynamics continue on every tick using the latest targets. A value of 1 analyzes on every audio tick. Configuration or audio format changes and resuming playback force a fresh analysis. This setting does not change shared PCM acquisition, other sources, or panel repainting.</td>
 * </tr>
 * <tr>
 * <td><b>minFrequency</b></td>
 * <td><b>MinFrequency</b></td>
 * <td>40</td>
 * <td>Finite Hz: 0 &lt; value &lt; <b>maxFrequency</b></td>
 * <td>Lower boundary of the requested frequency range, in hertz.</td>
 * </tr>
 * <tr>
 * <td><b>maxFrequency</b></td>
 * <td><b>MaxFrequency</b></td>
 * <td>23000</td>
 * <td>Finite Hz: value &gt; <b>minFrequency</b></td>
 * <td>Upper boundary of the requested frequency range, in hertz. The effective range is clamped to frequencies representable by the current sample rate and FFT configuration.</td>
 * </tr>
 * <tr>
 * <td><b>minDb</b></td>
 * <td><b>MinDb</b></td>
 * <td>-72</td>
 * <td>Finite dB: −160 ≤ value &lt; <b>maxDb</b></td>
 * <td>Low end of the FFT magnitude-to-display conversion. It is a relative FFT dB scale, not a calibrated peak dBFS measurement.</td>
 * </tr>
 * <tr>
 * <td><b>maxDb</b></td>
 * <td><b>MaxDb</b></td>
 * <td>0</td>
 * <td>Finite dB: <b>minDb</b> &lt; value ≤ +24</td>
 * <td>Upper reference of the FFT magnitude-to-display conversion. The normalized source values are capped at 0.98.</td>
 * </tr>
 * <tr>
 * <td><b>gain</b></td>
 * <td><b>Gain</b></td>
 * <td>1</td>
 * <td>Finite number &gt; 0</td>
 * <td>Multiplier applied to FFT amplitudes before their conversion into decibels; affects the data reported by the source.</td>
 * </tr>
 * <tr>
 * <td><b>attackMs</b></td>
 * <td><b>AttackMs</b></td>
 * <td>18</td>
 * <td>Finite number ≥ 0 ms</td>
 * <td>Response time when the measured level rises; smaller values react faster.</td>
 * </tr>
 * <tr>
 * <td><b>releaseMs</b></td>
 * <td><b>ReleaseMs</b></td>
 * <td>120</td>
 * <td>Finite number ≥ 0 ms</td>
 * <td>Response time when the measured level falls; larger values decay more slowly.</td>
 * </tr>
 * <tr>
 * <td><b>peakHoldMs</b></td>
 * <td><b>PeakHoldMs</b></td>
 * <td>150</td>
 * <td>Finite number ≥ 0 ms</td>
 * <td>Time for which a detected peak remains held before descending.</td>
 * </tr>
 * <tr>
 * <td><b>peakGravity</b></td>
 * <td><b>PeakGravity</b></td>
 * <td>3</td>
 * <td>Finite number ≥ 0</td>
 * <td>Acceleration applied to a held peak as it falls after the hold period.</td>
 * </tr>
 * </tbody>
 * </table>
 * <p>For example, an 8 ms engine interval and <b>fftRateDivisor: 2</b> request FFT-derived target updates every 16 ms (about 62.5 Hz), while level and peak dynamics are updated every 8 ms (about 125 Hz). These are nominal rates, not guaranteed frame rates.</p>
 * ```js
 * vis.UpdateIntervalMs = 8;
 * const spectrum = vis.Create(VisSourceType.Spectrum, {
 *     fftSize: 4096,
 *     fftRateDivisor: 2,
 *     fftWindow: "hann",
 *     fftWindowDurationMs: 60
 * });
 * ```
 * <p>At 44.1 kHz, this configuration analyzes 2646 real samples and zero-pads to 4096. At 96 kHz it uses at most 4096 real samples, so the effective duration is about 42.7 ms. The duration is a cap, not a request to increase <b>fftSize</b>.</p>
 * <p>The divisor reduces the work requested by this Spectrum source; it does not reduce the shared engine's PCM acquisition cadence. Other active sources can still request fresh audio measurements on every tick. Compatible FFT results may be shared by sources, so the total number of FFT computations performed by the engine depends on all active sources. Repaint scheduling remains the script's responsibility.</p>
 * <h4>Built-in renderer</h4>
 * <p>The built-in renderer turns analyzed bands into bars, colors them according to the chosen dB zones, and optionally draws peak markers. Bar spacing and segment geometry do not change the underlying analysis.</p>
 * <table class="vis-settings vis-settings-four" style="table-layout:fixed;width:100%"><colgroup><col style="width:22%"><col style="width:22%"><col style="width:12%"><col style="width:20%"><col style="width:24%"></colgroup>
 * <thead>
 * <tr>
 * <th>Setting</th>
 * <th>Runtime property</th>
 * <th>Default</th>
 * <th>Allowed values</th>
 * <th>Description</th>
 * </tr>
 * </thead>
 * <tbody>
 * <tr>
 * <td><b>barWidth</b></td>
 * <td><b>BarWidth</b></td>
 * <td>0</td>
 * <td>Integer 0–64 px (0 = automatic)</td>
 * <td>Zero sizes bars automatically to the draw width; a positive value fixes their width in pixels. Source band count is unchanged.</td>
 * </tr>
 * <tr>
 * <td><b>gap</b></td>
 * <td><b>Gap</b></td>
 * <td>1</td>
 * <td>Integer 0–64 px</td>
 * <td>Horizontal spacing between bars.</td>
 * </tr>
 * <tr>
 * <td><b>ranges</b></td>
 * <td><b>Ranges</b></td>
 * <td>Entire dB range in UI text color</td>
 * <td>1–256 {to, color} entries; increasing to in −160…+24; 32-bit ARGB colors</td>
 * <td>Color zones specified by to thresholds in dB of the source scale. Entries must be strictly increasing. The final entry may cover the upper part of the source range.</td>
 * </tr>
 * <tr>
 * <td><b>colorMode</b></td>
 * <td><b>ColorMode</b></td>
 * <td>"gradient"</td>
 * <td>"gradient" or "discrete"</td>
 * <td>Controls smooth color blending versus separate, LED-like color zones; independent of segment spacing.</td>
 * </tr>
 * <tr>
 * <td><b>segmentSize</b></td>
 * <td><b>SegmentSize</b></td>
 * <td>6</td>
 * <td>Integer 0–1024 px (0 = automatic)</td>
 * <td>Height of a vertical segment, in pixels. Zero requests automatic sizing for segmented geometry.</td>
 * </tr>
 * <tr>
 * <td><b>segmentGap</b></td>
 * <td><b>SegmentGap</b></td>
 * <td>0</td>
 * <td>Integer 0–64 px</td>
 * <td>Spacing between vertical segments, in pixels. Zero produces a continuous shape.</td>
 * </tr>
 * <tr>
 * <td><b>showPeak</b></td>
 * <td><b>ShowPeak</b></td>
 * <td>true</td>
 * <td>true or false</td>
 * <td>Choose whether the built-in renderer draws the held peak marker.</td>
 * </tr>
 * <tr>
 * <td><b>peakColor</b></td>
 * <td><b>PeakColor</b></td>
 * <td>UI text color</td>
 * <td>32-bit ARGB integer (0x00000000–0xFFFFFFFF)</td>
 * <td>ARGB color of the held peak marker; default follows the UI text color.</td>
 * </tr>
 * <tr>
 * <td><b>peakSize</b></td>
 * <td><b>PeakSize</b></td>
 * <td>1</td>
 * <td>Integer 1–64 px</td>
 * <td>Thickness of the held peak marker in gradient mode. In discrete mode, the peak aligns to a full segment.</td>
 * </tr>
 * <tr>
 * <td><b>opacity</b></td>
 * <td><b>Opacity</b></td>
 * <td>1</td>
 * <td>Finite number: 0–1</td>
 * <td>Transparency of the completed visualization, including its effects and markers.</td>
 * </tr>
 * </tbody>
 * </table>
 * <p>This Spectrum uses three distinct color zones:</p>
 * ```js
 * const spectrum = vis.Create(VisSourceType.Spectrum, { bands: 32 }, {
 *     colorMode: "discrete",
 *     ranges: [
 *         { to: -18, color: 0xff66cc88 },
 *         { to: -6,  color: 0xffffcc55 },
 *         { to: 0,   color: 0xffff6655 }
 *     ],
 *     segmentSize: 6,
 *     segmentGap: 1
 * });
 * ```
 * <p>Each <b>to</b> is an upper threshold on the source's dB scale: green through −18 dB, yellow through −6 dB and red above that up to 0 dB. Thresholds must increase. <b>colorMode</b> selects distinct zones or a gradient; <b>segmentGap</b> independently introduces gaps in the bar geometry.</p>
 * <p><b>Runtime-only:</b> <b>ActualBars</b> is read-only and reports the number of bars selected by the built-in renderer for the current drawing width.</p>
 * <p><b>Sample:</b> <a href="source-samples-vis-Builtin---Spectrum.js.html">Builtin - Spectrum.js</a>.</p>
 * <h3>Peak Meter</h3>
 * <p>A peak meter follows the strongest instantaneous amplitude of the selected audio channel. A filled bar indicates the current level, an optional held marker shows a recent maximum, and a separate indicator can report clipping. It is suited to checking transient levels and overloads.</p>
 * ```js
 * const peakMeter = vis.Create(
 *     VisSourceType.PeakMeter,
 *     { channel: "left", minDb: -60, maxDb: 0, releaseMs: 150 },
 *     {
 *         colorMode: "gradient",
 *         ranges: [
 *             { to: -18, color: 0xff63d471 },
 *             { to: -6,  color: 0xffffd166 },
 *             { to: 0,   color: 0xffff5d73 }
 *         ]
 *     }
 * );
 * ```
 * <figure class="vis-figure"><img src="assets/vis/peak-meter.png" alt="Peak Meter: instantaneous level and held peak." loading="lazy"><figcaption>Peak Meter: instantaneous level and held peak.</figcaption></figure>
 * <h4>Source — {@link module:Flags.VisSourceType VisSourceType.PeakMeter}</h4>
 * <p>The Peak Meter source applies attack/release behavior, retains the recent maximum, and tracks clipping. The renderer only decides which of these values to show.</p>
 * <table class="vis-settings vis-settings-four" style="table-layout:fixed;width:100%"><colgroup><col style="width:22%"><col style="width:22%"><col style="width:12%"><col style="width:20%"><col style="width:24%"></colgroup>
 * <thead>
 * <tr>
 * <th>Setting</th>
 * <th>Runtime property</th>
 * <th>Default</th>
 * <th>Allowed values</th>
 * <th>Description</th>
 * </tr>
 * </thead>
 * <tbody>
 * <tr>
 * <td><b>active</b></td>
 * <td>{@link Visualization#Active Visualization.Active}</td>
 * <td>true</td>
 * <td>true or false</td>
 * <td>Set to false to pause audio analysis for this source and keep its last data available for drawing.</td>
 * </tr>
 * <tr>
 * <td><b>channel</b></td>
 * <td><b>Channel</b></td>
 * <td>"mix"</td>
 * <td><b>"mix"</b>, channel name, or non-negative PCM index</td>
 * <td>Select the audio input using the channel selector described above. An unavailable channel produces silence.</td>
 * </tr>
 * <tr>
 * <td><b>minDb</b></td>
 * <td><b>MinDb</b></td>
 * <td>-60</td>
 * <td>Finite dB: −160 ≤ value &lt; <b>maxDb</b></td>
 * <td>Lower end of the peak meter scale, in dBFS.</td>
 * </tr>
 * <tr>
 * <td><b>maxDb</b></td>
 * <td><b>MaxDb</b></td>
 * <td>0</td>
 * <td>Finite dB: <b>minDb</b> &lt; value ≤ +24</td>
 * <td>Upper end of the peak meter scale, in dBFS.</td>
 * </tr>
 * <tr>
 * <td><b>attackMs</b></td>
 * <td><b>AttackMs</b></td>
 * <td>0</td>
 * <td>Finite number ≥ 0 ms</td>
 * <td>Response time when the measured level rises; smaller values react faster.</td>
 * </tr>
 * <tr>
 * <td><b>releaseMs</b></td>
 * <td><b>ReleaseMs</b></td>
 * <td>150</td>
 * <td>Finite number ≥ 0 ms</td>
 * <td>Response time when the measured level falls; larger values decay more slowly.</td>
 * </tr>
 * <tr>
 * <td><b>peakHoldMs</b></td>
 * <td><b>PeakHoldMs</b></td>
 * <td>500</td>
 * <td>Finite number ≥ 0 ms</td>
 * <td>Time for which a detected peak remains held before descending.</td>
 * </tr>
 * <tr>
 * <td><b>peakGravity</b></td>
 * <td><b>PeakGravity</b></td>
 * <td>3</td>
 * <td>Finite number ≥ 0</td>
 * <td>Acceleration applied to a held peak as it falls after the hold period.</td>
 * </tr>
 * <tr>
 * <td><b>clipHoldMs</b></td>
 * <td><b>ClipHoldMs</b></td>
 * <td>1000</td>
 * <td>Integer 0–60000 ms</td>
 * <td>How long the clipping flag stays active after detection; it is a source property even if the renderer hides the indicator.</td>
 * </tr>
 * </tbody>
 * </table>
 * <h3>VU Meter</h3>
 * <p>A VU meter provides a slower indication of program level rather than following the signal's instantaneous highest sample. Its detector and response resemble a traditional VU instrument, so it moves more steadily than a peak meter. The reading is shown relative to a configurable 0 VU reference.</p>
 * ```js
 * const vuMeter = vis.Create(
 *     VisSourceType.VUMeter,
 *     { channel: "left", referenceDbfs: -18, minVu: -20, maxVu: 3 },
 *     {
 *         colorMode: "gradient",
 *         ranges: [
 *             { to: -10, color: 0xff63d471 },
 *             { to: 0,   color: 0xffffd166 },
 *             { to: 3,   color: 0xffff5d73 }
 *         ]
 *     }
 * );
 * ```
 * <figure class="vis-figure"><img src="assets/vis/vu-meter.png" alt="VU Meter: a slower response to program level." loading="lazy"><figcaption>VU Meter: a slower response to program level.</figcaption></figure>
 * <h4>Source — {@link module:Flags.VisSourceType VisSourceType.VUMeter}</h4>
 * <p>The VU Meter source applies a VU detector and configurable response behavior. At the default calibration, a sine whose peak is −18 dBFS reads 0 VU; this is not an instantaneous sample-peak reading.</p>
 * <table class="vis-settings vis-settings-four" style="table-layout:fixed;width:100%"><colgroup><col style="width:22%"><col style="width:22%"><col style="width:12%"><col style="width:20%"><col style="width:24%"></colgroup>
 * <thead>
 * <tr>
 * <th>Setting</th>
 * <th>Runtime property</th>
 * <th>Default</th>
 * <th>Allowed values</th>
 * <th>Description</th>
 * </tr>
 * </thead>
 * <tbody>
 * <tr>
 * <td><b>active</b></td>
 * <td>{@link Visualization#Active Visualization.Active}</td>
 * <td>true</td>
 * <td>true or false</td>
 * <td>Set to false to pause audio analysis for this source and keep its last data available for drawing.</td>
 * </tr>
 * <tr>
 * <td><b>channel</b></td>
 * <td><b>Channel</b></td>
 * <td>"mix"</td>
 * <td><b>"mix"</b>, channel name, or non-negative PCM index</td>
 * <td>Select the audio input using the channel selector described above. An unavailable channel produces silence.</td>
 * </tr>
 * <tr>
 * <td><b>referenceDbfs</b></td>
 * <td><b>ReferenceDbfs</b></td>
 * <td>-18</td>
 * <td>Finite number −96…0 dBFS</td>
 * <td>Peak dBFS level of a reference sine wave giving 0 VU; −18 dBFS by default.</td>
 * </tr>
 * <tr>
 * <td><b>minVu</b></td>
 * <td><b>MinVu</b></td>
 * <td>-20</td>
 * <td>Finite VU: −160 ≤ value &lt; <b>maxVu</b></td>
 * <td>Lower end of the displayed VU scale, where normalized level 0 occurs.</td>
 * </tr>
 * <tr>
 * <td><b>maxVu</b></td>
 * <td><b>MaxVu</b></td>
 * <td>3</td>
 * <td>Finite VU: <b>minVu</b> &lt; value ≤ +24</td>
 * <td>Upper end of the displayed VU scale, where normalized level 1 occurs.</td>
 * </tr>
 * <tr>
 * <td><b>attackMs</b></td>
 * <td><b>AttackMs</b></td>
 * <td>300</td>
 * <td>Finite number ≥ 0 ms</td>
 * <td>Response time when the measured level rises; smaller values react faster.</td>
 * </tr>
 * <tr>
 * <td><b>releaseMs</b></td>
 * <td><b>ReleaseMs</b></td>
 * <td>300</td>
 * <td>Finite number ≥ 0 ms</td>
 * <td>Response time when the measured level falls; larger values decay more slowly.</td>
 * </tr>
 * <tr>
 * <td><b>peakHoldMs</b></td>
 * <td><b>PeakHoldMs</b></td>
 * <td>500</td>
 * <td>Finite number ≥ 0 ms</td>
 * <td>Time for which a detected peak remains held before descending.</td>
 * </tr>
 * <tr>
 * <td><b>peakGravity</b></td>
 * <td><b>PeakGravity</b></td>
 * <td>3</td>
 * <td>Finite number ≥ 0</td>
 * <td>Acceleration applied to a held peak as it falls after the hold period.</td>
 * </tr>
 * </tbody>
 * </table>
 * <h4>Built-in renderer — Peak Meter and VU Meter</h4>
 * <p>Peak Meter and VU Meter share the same horizontal bar renderer. It maps the source reading to a bar, optionally draws a held marker, and interprets color thresholds in the source's own scale. Peak Meter additionally supports a clipping indicator.</p>
 * <table class="vis-settings vis-settings-four" style="table-layout:fixed;width:100%"><colgroup><col style="width:22%"><col style="width:22%"><col style="width:12%"><col style="width:20%"><col style="width:24%"></colgroup>
 * <thead>
 * <tr>
 * <th>Setting</th>
 * <th>Runtime property</th>
 * <th>Default</th>
 * <th>Allowed values</th>
 * <th>Description</th>
 * </tr>
 * </thead>
 * <tbody>
 * <tr>
 * <td><b>ranges</b></td>
 * <td><b>Ranges</b></td>
 * <td>UI text color to the source maximum</td>
 * <td>1–256 {to, color} entries; increasing to in −160…+24; 32-bit ARGB colors</td>
 * <td>Color zones specified by ordered <b>to</b> thresholds in the source scale: dBFS for Peak Meter and VU for VU Meter.</td>
 * </tr>
 * <tr>
 * <td><b>colorMode</b></td>
 * <td><b>ColorMode</b></td>
 * <td>"gradient"</td>
 * <td>"gradient" or "discrete"</td>
 * <td>Controls smooth color blending versus separate, LED-like color zones; independent of segment spacing.</td>
 * </tr>
 * <tr>
 * <td><b>segmentSize</b></td>
 * <td><b>SegmentSize</b></td>
 * <td>6</td>
 * <td>Integer 0–1024 px (0 = automatic)</td>
 * <td>Width of a segment along the horizontal level axis, in pixels. Zero requests automatic sizing for segmented geometry.</td>
 * </tr>
 * <tr>
 * <td><b>segmentGap</b></td>
 * <td><b>SegmentGap</b></td>
 * <td>0</td>
 * <td>Integer 0–64 px</td>
 * <td>Horizontal spacing between segments, in pixels. Zero produces a continuous bar.</td>
 * </tr>
 * <tr>
 * <td><b>peakColor</b></td>
 * <td><b>PeakColor</b></td>
 * <td>UI text color</td>
 * <td>32-bit ARGB integer (0x00000000–0xFFFFFFFF)</td>
 * <td>ARGB color of the held peak marker; default follows the UI text color.</td>
 * </tr>
 * <tr>
 * <td><b>peakSize</b></td>
 * <td><b>PeakSize</b></td>
 * <td>1</td>
 * <td>Finite number: 0 &lt; value ≤ 64 px</td>
 * <td>Thickness of the held peak marker in gradient mode. In discrete mode, the peak aligns to a full segment.</td>
 * </tr>
 * <tr>
 * <td><b>showPeak</b></td>
 * <td><b>ShowPeak</b></td>
 * <td>Peak Meter: true<br>VU Meter: false</td>
 * <td>true or false</td>
 * <td>Choose whether the built-in renderer draws the held peak marker.</td>
 * </tr>
 * <tr>
 * <td><b>showClip</b></td>
 * <td><b>ShowClip</b></td>
 * <td>false</td>
 * <td>Peak Meter only; true or false</td>
 * <td>Enables a separate visual clipping indicator; the clipping state itself comes from the Peak Meter source.</td>
 * </tr>
 * <tr>
 * <td><b>clipWidth</b></td>
 * <td><b>ClipWidth</b></td>
 * <td>4</td>
 * <td>Peak Meter only; finite number: 0 &lt; value ≤ 64 px</td>
 * <td>Width of the clipping indicator, in pixels.</td>
 * </tr>
 * <tr>
 * <td><b>clipColor</b></td>
 * <td><b>ClipColor</b></td>
 * <td>0xffff3030</td>
 * <td>Peak Meter only; 32-bit ARGB integer (0x00000000–0xFFFFFFFF)</td>
 * <td>ARGB color of the clipping indicator.</td>
 * </tr>
 * <tr>
 * <td><b>opacity</b></td>
 * <td><b>Opacity</b></td>
 * <td>1</td>
 * <td>Finite number: 0–1</td>
 * <td>Transparency of the completed visualization, including its effects and markers.</td>
 * </tr>
 * </tbody>
 * </table>
 * <p>The same <b>ranges</b> syntax used by Spectrum applies here, but the thresholds use the selected meter's units. For example, create a VU meter with green through its 0 VU reference and red above it:</p>
 * ```js
 * const meter = vis.Create(VisSourceType.VUMeter, null, {
 *     colorMode: "discrete",
 *     ranges: [
 *         { to: 0, color: 0xff66cc88 },
 *         { to: 3, color: 0xffff6655 }
 *     ]
 * });
 * ```
 * <p><b>Samples:</b> <a href="source-samples-vis-Builtin---Peak-Meter.js.html">Builtin - Peak Meter.js</a>; <a href="source-samples-vis-Builtin---VU-Meter.js.html">Builtin - VU Meter.js</a>.</p>
 * <h3>Spectrogram</h3>
 * <p>A spectrogram shows how audio frequency content changes over time. Frequency is one axis, time is the other, and brightness or color encodes spectral intensity. Harmonics appear as repeated bands and short events as localized patterns, making it useful for examining evolving sound.</p>
 * ```js
 * const spectrogram = vis.Create(
 *     VisSourceType.Spectrogram,
 *     {
 *         fftSize: 4096, columnIntervalMs: 16,
 *         minFrequency: 40, maxFrequency: 20000, minDb: -84, scale: "log"
 *     },
 *     { style: "scrolling", palette: "inferno" }
 * );
 * ```
 * <figure class="vis-figure"><img src="assets/vis/spectrogram.png" alt="Spectrogram: frequency content over time." loading="lazy"><figcaption>Spectrogram: frequency content over time.</figcaption></figure>
 * <h4>Source — {@link module:Flags.VisSourceType VisSourceType.Spectrogram}</h4>
 * <p>The Spectrogram source accumulates FFT magnitudes as a time history. Frequency range, scale, gain, and dB limits determine how that history is interpreted for display.</p>
 * <table class="vis-settings vis-settings-four" style="table-layout:fixed;width:100%"><colgroup><col style="width:22%"><col style="width:22%"><col style="width:12%"><col style="width:20%"><col style="width:24%"></colgroup>
 * <thead>
 * <tr>
 * <th>Setting</th>
 * <th>Runtime property</th>
 * <th>Default</th>
 * <th>Allowed values</th>
 * <th>Description</th>
 * </tr>
 * </thead>
 * <tbody>
 * <tr>
 * <td><b>active</b></td>
 * <td>{@link Visualization#Active Visualization.Active}</td>
 * <td>true</td>
 * <td>true or false</td>
 * <td>Set to false to pause audio analysis for this source and keep its last data available for drawing.</td>
 * </tr>
 * <tr>
 * <td><b>channel</b></td>
 * <td><b>Channel</b></td>
 * <td>"mix"</td>
 * <td><b>"mix"</b>, channel name, or non-negative PCM index</td>
 * <td>Select the audio input using the channel selector described above. An unavailable channel produces silence.</td>
 * </tr>
 * <tr>
 * <td><b>fftSize</b></td>
 * <td><b>FftSize</b></td>
 * <td>4096</td>
 * <td>Power of two: 256–16384</td>
 * <td>Fourier-transform length in samples. With automatic window duration, larger transforms can improve frequency resolution at the expense of temporal resolution. With a shorter explicit PCM window, increasing the transform length alone does not improve true frequency resolution.</td>
 * </tr>
 * <tr>
 * <td><b>fftWindow</b></td>
 * <td><b>FftWindow</b></td>
 * <td>"nuttall4b"</td>
 * <td>"nuttall4b" or "hann"</td>
 * <td>Symmetric FFT window function. Nuttall4b suppresses sidelobes more strongly; Hann has a narrower main lobe. Both use coherent-gain amplitude normalization. Changing this setting starts a new spectral history.</td>
 * </tr>
 * <tr>
 * <td><b>fftWindowDurationMs</b></td>
 * <td><b>FftWindowDurationMs</b></td>
 * <td>0</td>
 * <td>Integer 0–2000 ms (0 = automatic)</td>
 * <td>Maximum duration of the real PCM window. Zero retains the automatic window of up to <b>fftSize</b> samples. Positive values select up to the requested number of samples, limited by <b>fftSize</b> and available PCM. The centered real samples are windowed and normalized, then zero-padded if necessary. Shorter windows improve temporal localization at the expense of frequency resolution. Changing this setting starts a new spectral history. Matching Spectrum and Spectrogram FFT requests share the same cached result within an engine tick.</td>
 * </tr>
 * <tr>
 * <td><b>columnIntervalMs</b></td>
 * <td><b>ColumnIntervalMs</b></td>
 * <td>16</td>
 * <td>Integer 8–250 ms</td>
 * <td>Requested interval between spectral-history columns (and FFT requests). Actual analysis is limited by the engine update cadence; missed intervals can repeat the previous column. This controls column spacing, not the PCM window duration. Smaller intervals sample changes more frequently but do not improve the intrinsic temporal resolution of the FFT window.</td>
 * </tr>
 * <tr>
 * <td><b>minFrequency</b></td>
 * <td><b>MinFrequency</b></td>
 * <td>50</td>
 * <td>Finite Hz: 0 &lt; value &lt; <b>maxFrequency</b></td>
 * <td>Lower boundary of the requested frequency range, in hertz.</td>
 * </tr>
 * <tr>
 * <td><b>maxFrequency</b></td>
 * <td><b>MaxFrequency</b></td>
 * <td>20000</td>
 * <td>Finite Hz: value &gt; <b>minFrequency</b></td>
 * <td>Upper boundary of the requested frequency range, in hertz. The effective range is clamped to frequencies representable by the current sample rate and FFT configuration.</td>
 * </tr>
 * <tr>
 * <td><b>scale</b></td>
 * <td><b>Scale</b></td>
 * <td>"log"</td>
 * <td>"log" or "linear"</td>
 * <td>Maps the frequency axis. Logarithmic allocates more space to low frequencies; linear uses equal spacing per hertz.</td>
 * </tr>
 * <tr>
 * <td><b>minDb</b></td>
 * <td><b>MinDb</b></td>
 * <td>-78</td>
 * <td>Finite dB: −160 ≤ value &lt; <b>maxDb</b></td>
 * <td>Low end of the spectrogram intensity scale; lower magnitudes are suppressed.</td>
 * </tr>
 * <tr>
 * <td><b>maxDb</b></td>
 * <td><b>MaxDb</b></td>
 * <td>0</td>
 * <td>Finite dB: <b>minDb</b> &lt; value ≤ +24</td>
 * <td>High end of the spectrogram intensity scale; larger magnitudes become fully saturated.</td>
 * </tr>
 * <tr>
 * <td><b>gain</b></td>
 * <td><b>Gain</b></td>
 * <td>1</td>
 * <td>Finite number &gt; 0</td>
 * <td>Multiplier applied to FFT magnitudes before converting them to decibels and display intensity.</td>
 * </tr>
 * </tbody>
 * </table>
 * <p><b>Runtime-only:</b> <b>Columns</b> is read-only and reports the current retained spectrogram-history capacity in columns.</p>
 * <h4>Built-in renderer</h4>
 * <p>The built-in renderer maps the prepared history to a scrolling or stationary display and chooses its palette. Brightness is already determined by the source's frequency and dB configuration.</p>
 * <table class="vis-settings vis-settings-four" style="table-layout:fixed;width:100%"><colgroup><col style="width:22%"><col style="width:22%"><col style="width:12%"><col style="width:20%"><col style="width:24%"></colgroup>
 * <thead>
 * <tr>
 * <th>Setting</th>
 * <th>Runtime property</th>
 * <th>Default</th>
 * <th>Allowed values</th>
 * <th>Description</th>
 * </tr>
 * </thead>
 * <tbody>
 * <tr>
 * <td><b>style</b></td>
 * <td><b>Style</b></td>
 * <td>"scrolling"</td>
 * <td>"scrolling" or "stationary"</td>
 * <td>Controls whether history scrolls continuously or is written from left to right in repeating stationary sweeps. A new stationary sweep overwrites the current image from the left while retaining only the untouched part of the immediately previous sweep.</td>
 * </tr>
 * <tr>
 * <td><b>palette</b></td>
 * <td><b>Palette</b></td>
 * <td>"grayscale"</td>
 * <td>"grayscale" or "inferno"</td>
 * <td>Selects a theme-independent grayscale palette or a multicolor intensity palette.</td>
 * </tr>
 * <tr>
 * <td><b>color</b></td>
 * <td><b>Color</b></td>
 * <td>0xffc2c2c2</td>
 * <td>32-bit ARGB integer (0x00000000–0xFFFFFFFF)</td>
 * <td>Foreground color used by the grayscale palette, in ARGB format; ignored by the inferno palette.</td>
 * </tr>
 * <tr>
 * <td><b>backgroundColor</b></td>
 * <td><b>BackgroundColor</b></td>
 * <td>0xff202020</td>
 * <td>32-bit ARGB integer (0x00000000–0xFFFFFFFF)</td>
 * <td>Low-intensity color of the grayscale palette, in ARGB format; ignored by the inferno palette. It does not fill areas without recorded history.</td>
 * </tr>
 * <tr>
 * <td><b>opacity</b></td>
 * <td><b>Opacity</b></td>
 * <td>1</td>
 * <td>Finite number: 0–1</td>
 * <td>Transparency of the completed visualization, including its effects and markers.</td>
 * </tr>
 * </tbody>
 * </table>
 * <p>Areas not yet filled with recorded history are transparent in both scrolling and stationary modes. Columns with valid measurements below <b>minDb</b> still use the lowest color of the selected palette: <b>backgroundColor</b> for grayscale, or the darkest inferno color. This distinguishes missing history from low signal levels.</p>
 * <p>In stationary mode, each wrap retains only the current and immediately previous sweep; older data is discarded. Resizing preserves retained history, so narrowing can hide columns that reappear when widened, but discarded sweeps cannot be restored. Scrolling mode likewise keeps its retained columns across viewport size changes.</p>
 * <p><b>Sample:</b> <a href="source-samples-vis-Builtin---Spectrogram.js.html">Builtin - Spectrogram.js</a>.</p>
 * <h3>Vectorscope</h3>
 * <p>A vectorscope displays the relationship between the left and right channels of a stereo signal. Paired PCM samples form points or a connected trace in a two-dimensional field. The resulting shape helps illustrate channel similarity, stereo width and phase relationship.</p>
 * ```js
 * const vectorscope = vis.Create(
 *     VisSourceType.Vectorscope,
 *     { leftChannel: "left", rightChannel: "right", points: 1024, durationMs: 40 },
 *     {
 *         mode: "points", color: 0xff55d6d9, pointSize: 1.5,
 *         glowStrength: 0.25, glowRadius: 3, persistenceMs: 300
 *     }
 * );
 * ```
 * <figure class="vis-figure"><img src="assets/vis/vectorscope.png" alt="Vectorscope: the relationship between stereo channels." loading="lazy"><figcaption>Vectorscope: the relationship between stereo channels.</figcaption></figure>
 * <h4>Source — {@link module:Flags.VisSourceType VisSourceType.Vectorscope}</h4>
 * <p>The Vectorscope source extracts synchronized samples from two channels. For a pair (L, R), the conventional plot uses x = (L − R) / 2 and y = (L + R) / 2: equal-channel samples lie on the vertical axis, while opposite-polarity samples extend horizontally.</p>
 * <table class="vis-settings vis-settings-four" style="table-layout:fixed;width:100%"><colgroup><col style="width:22%"><col style="width:22%"><col style="width:12%"><col style="width:20%"><col style="width:24%"></colgroup>
 * <thead>
 * <tr>
 * <th>Setting</th>
 * <th>Runtime property</th>
 * <th>Default</th>
 * <th>Allowed values</th>
 * <th>Description</th>
 * </tr>
 * </thead>
 * <tbody>
 * <tr>
 * <td><b>active</b></td>
 * <td>{@link Visualization#Active Visualization.Active}</td>
 * <td>true</td>
 * <td>true or false</td>
 * <td>Set to false to pause audio analysis for this source and keep its last data available for drawing.</td>
 * </tr>
 * <tr>
 * <td><b>leftChannel</b></td>
 * <td><b>LeftChannel</b></td>
 * <td>0</td>
 * <td>Channel name or PCM index 0–31; <b>"mix"</b> is not accepted</td>
 * <td>Select the left input. An unavailable channel produces silence.</td>
 * </tr>
 * <tr>
 * <td><b>rightChannel</b></td>
 * <td><b>RightChannel</b></td>
 * <td>1</td>
 * <td>Channel name or PCM index 0–31; <b>"mix"</b> is not accepted</td>
 * <td>Select the right input. If it is unavailable, the source reuses the selected left value; with the default 0/1 selection, mono input becomes L = R.</td>
 * </tr>
 * <tr>
 * <td><b>durationMs</b></td>
 * <td><b>DurationMs</b></td>
 * <td>40</td>
 * <td>Integer 10–500 ms</td>
 * <td>Duration of the recent stereo PCM window in milliseconds. A longer window retains more successive sample pairs.</td>
 * </tr>
 * <tr>
 * <td><b>points</b></td>
 * <td><b>Points</b></td>
 * <td>1024</td>
 * <td>Integer 32–8192</td>
 * <td>Maximum count of synchronized stereo sample pairs made available for drawing.</td>
 * </tr>
 * <tr>
 * <td><b>relativeBandAnalysis</b></td>
 * <td><b>RelativeBandAnalysis</b> (read-only)</td>
 * <td>false</td>
 * <td>true or false</td>
 * <td>Enable relative bass, mid, and treble controls for custom JavaScript or shader renderers. The built-in Vectorscope renderer ignores them. This option is chosen at creation time; <b>RelativeBandAnalysis</b> reports the choice.</td>
 * </tr>
 * </tbody>
 * </table>
 * <h4>Built-in renderer</h4>
 * <p>The built-in renderer converts stereo sample pairs into points or connected lines, with optional glow and persistence. It controls the drawing geometry rather than altering the selected PCM channels.</p>
 * <table class="vis-settings vis-settings-four" style="table-layout:fixed;width:100%"><colgroup><col style="width:22%"><col style="width:22%"><col style="width:12%"><col style="width:20%"><col style="width:24%"></colgroup>
 * <thead>
 * <tr>
 * <th>Setting</th>
 * <th>Runtime property</th>
 * <th>Default</th>
 * <th>Allowed values</th>
 * <th>Description</th>
 * </tr>
 * </thead>
 * <tbody>
 * <tr>
 * <td><b>color</b></td>
 * <td><b>Color</b></td>
 * <td>UI text color</td>
 * <td>32-bit ARGB integer (0x00000000–0xFFFFFFFF)</td>
 * <td>Color used for drawing, in ARGB format; does not change native audio analysis.</td>
 * </tr>
 * <tr>
 * <td><b>mode</b></td>
 * <td><b>Mode</b></td>
 * <td>"points"</td>
 * <td>"points" or "lines"</td>
 * <td>"points" draws fading PCM points; "lines" connects successive pairs into a trace.</td>
 * </tr>
 * <tr>
 * <td><b>scale</b></td>
 * <td><b>Scale</b></td>
 * <td>1</td>
 * <td>Finite number: 0 &lt; value ≤ 16</td>
 * <td>Changes only the displayed amplitude; the PCM source is unchanged.</td>
 * </tr>
 * <tr>
 * <td><b>aspectScale</b></td>
 * <td><b>AspectScale</b></td>
 * <td>true</td>
 * <td>true or false</td>
 * <td>When true, use the entire rectangle in each direction. When false, use the shorter dimension to preserve the aspect of the stereo figure.</td>
 * </tr>
 * <tr>
 * <td><b>pointSize</b></td>
 * <td><b>PointSize</b></td>
 * <td>1</td>
 * <td>Finite number 1–16 px</td>
 * <td>Diameter of plotted points, in pixels.</td>
 * </tr>
 * <tr>
 * <td><b>lineWidth</b></td>
 * <td><b>LineWidth</b></td>
 * <td>1</td>
 * <td>Finite number: 0 &lt; value ≤ 16 px</td>
 * <td>Thickness of the trace, in pixels.</td>
 * </tr>
 * <tr>
 * <td><b>glowStrength</b></td>
 * <td><b>GlowStrength</b></td>
 * <td>0.4</td>
 * <td>Finite number: 0–1</td>
 * <td>Controls the intensity of the soft glow; zero disables it.</td>
 * </tr>
 * <tr>
 * <td><b>glowRadius</b></td>
 * <td><b>GlowRadius</b></td>
 * <td>4</td>
 * <td>Finite number: 0–32 px</td>
 * <td>Radius of the optional glow, in pixels.</td>
 * </tr>
 * <tr>
 * <td><b>persistenceMs</b></td>
 * <td><b>PersistenceMs</b></td>
 * <td>300</td>
 * <td>Integer 1–2000 ms</td>
 * <td>Approximate time in milliseconds over which older strokes fade.</td>
 * </tr>
 * <tr>
 * <td><b>opacity</b></td>
 * <td><b>Opacity</b></td>
 * <td>1</td>
 * <td>Finite number: 0–1</td>
 * <td>Transparency of the completed visualization, including its effects and markers.</td>
 * </tr>
 * </tbody>
 * </table>
 * <p><b>Sample:</b> <a href="source-samples-vis-Builtin---Vectorscope.js.html">Builtin - Vectorscope.js</a>.</p>
 * <h2>Custom JavaScript renderers</h2>
 * <p>To use a custom JavaScript renderer, pass the renderer callback as the third argument to {@link vis.Create Create}, instead of a built-in renderer settings object. When a source snapshot is available, the callback runs when your script calls {@link Visualization#Draw Visualization.Draw}. It receives the drawing context <b>gr</b>, the drawing rectangle <b>x, y, w, h</b>, and a <b>data</b> object containing the source's current measurements.</p>
 * <p>Numeric source data is passed to JavaScript renderer callbacks through reusable typed arrays such as <b>Float32Array</b>. Source-specific scalar metadata may also be present.</p>
 * ```js
 * include('docs/Flags.js');
 * const visual = vis.Create(VisSourceType.PeakMeter, null, (gr, x, y, w, h, data) => {
 *     const level = data.levels[0];
 *     gr.FillSolidRect(x, y, level * w, h, 0xff66ccaa);
 * });
 *
 * function on_paint(gr) {
 *     const w = window.Width, h = window.Height;
 *     gr.FillSolidRect(0, 0, w, h, 0xff101010);
 *     if (w > 0 && h > 0) visual.Draw(gr, 0, 0, w, h);
 * }
 * setInterval(() => window.Repaint(), 33);
 * ```
 * <p>Peak Meter provides one normalized level in <b>data.levels</b>; read it as <b>data.levels[0]</b> and multiply it by the rectangle width to obtain the bar width. The source already handles measurement and smoothing.</p>
 * <p>This is a complete script. JavaScript callback renderers can use both {@link GdiGraphics GDI} and {@link D2DGraphics Direct2D} drawing methods appropriate to the current graphics context. The callback runs on the drawing thread, not on the audio-analysis thread.</p>
 * <p>Passing a callback replaces only the renderer. The selected native source is still the same source described above, so its <b>source runtime properties</b> remain available on the returned object. For example, a custom Spectrum callback can still read or change <b>Bands</b>, <b>FftSize</b>, and the other Spectrum source properties. Built-in renderer properties such as <b>ColorMode</b> or <b>Gap</b> do not apply because the callback performs the drawing itself.</p>
 * <p>Values that conceptually represent a single number or boolean state still use one-element typed arrays—for example, the Peak Meter clipping flag is read as <b>data.clipped[0]</b>. Spectrogram also exposes scalar metadata describing its history ring.</p>
 * <p><b>Data lifetime:</b> the visualization owns and reuses these buffers. Their contents are refreshed before a drawing callback when new analysis data is available; a source-size change can replace a buffer. Treat them as the current source state rather than permanent snapshots. Read the values you need during the callback; if you need to preserve a particular frame for later use, copy the relevant data into your own storage.</p>
 * <p>The sections below describe the callback data for each source. Unless marked as a complete script, each snippet replaces only the renderer callback body shown above. Source settings remain in the second argument; analyzed data is provided through <b>data</b>.</p>
 * <h3>Waveform data</h3>
 * <table class="vis-settings" style="table-layout:fixed;width:100%"><colgroup><col style="width:24%"><col style="width:23%"><col style="width:53%"></colgroup><thead><tr><th>Field</th><th>Type</th><th>Meaning</th></tr></thead><tbody>
 * <tr><td><b>line</b></td><td>Float32Array</td><td>Resampled center trace, with signed amplitudes approximately from −1 to 1.</td></tr>
 * <tr><td><b>min</b></td><td>Float32Array</td><td>Minimum PCM amplitude observed in each corresponding interval.</td></tr>
 * <tr><td><b>max</b></td><td>Float32Array</td><td>Maximum PCM amplitude observed in each corresponding interval.</td></tr>
 * </tbody></table>
 * <p>The three arrays have the same length. The min/max envelope retains excursions that a single resampled point might miss, especially at narrow display widths. The following callback draws the center trace: sample index selects X; amplitude +1 maps to the top, 0 to the center and −1 to the bottom.</p>
 * ```js
 * const { line } = data;
 * if (line.length < 2) return;
 * const amplitudeY = value => y + (1 - value) * h / 2;
 * for (let i = 1; i < line.length; ++i) {
 *     const x0 = x + (i - 1) * w / (line.length - 1);
 *     const x1 = x + i * w / (line.length - 1);
 *     gr.DrawLine(x0, amplitudeY(line[i - 1]),
 *                 x1, amplitudeY(line[i]), 1, 0xff66ccaa);
 * }
 * ```
 * <p><b>Sample:</b> <a href="source-samples-vis-JS---Waveform.js.html">JS - Waveform.js</a> — draws both the resampled line and its min/max envelope.</p>
 * <h3>Spectrum data</h3>
 * <table class="vis-settings" style="table-layout:fixed;width:100%"><colgroup><col style="width:24%"><col style="width:23%"><col style="width:53%"></colgroup><thead><tr><th>Field</th><th>Type</th><th>Meaning</th></tr></thead><tbody>
 * <tr><td><b>levels</b></td><td>Float32Array</td><td>Current normalized magnitude for each frequency band. The array length is <b>bands</b>.</td></tr>
 * <tr><td><b>peaks</b></td><td>Float32Array</td><td>Held peak for each corresponding frequency band. The array length is <b>bands</b>.</td></tr>
 * </tbody></table>
 * <p>Both arrays use the source's <b>minDb</b>/<b>maxDb</b> range on a normalized 0–1 scale; levels and peaks are capped at 0.98. The same index refers to the same frequency band in both arrays.</p>
 * ```js
 * const { levels, peaks } = data;
 * if (!levels.length) return;
 * const bandWidth = w / levels.length;
 * for (let i = 0; i < levels.length; ++i) {
 *     const left = x + i * bandWidth;
 *     const height = levels[i] * h;
 *     const peakY = y + (1 - peaks[i]) * h;
 *     gr.FillSolidRect(left, y + h - height, bandWidth, height, 0xff66ccaa);
 *     gr.DrawLine(left, peakY, left + bandWidth, peakY, 1, 0xffffffff);
 * }
 * ```
 * <p><b>Sample:</b> <a href="source-samples-vis-JS---Spectrum.js.html">JS - Spectrum.js</a> — draws both levels and held peaks.</p>
 * <h3>Peak Meter data</h3>
 * <table class="vis-settings" style="table-layout:fixed;width:100%"><colgroup><col style="width:24%"><col style="width:23%"><col style="width:53%"></colgroup><thead><tr><th>Field</th><th>Type</th><th>Meaning</th></tr></thead><tbody>
 * <tr><td><b>levels</b></td><td>Float32Array(1)</td><td>Current level, normalized to 0–1 over the configured <b>minDb</b>/<b>maxDb</b> range.</td></tr>
 * <tr><td><b>peaks</b></td><td>Float32Array(1)</td><td>Held maximum on the same normalized meter scale.</td></tr>
 * <tr><td><b>clipped</b></td><td>Float32Array(1)</td><td>Numeric clipping flag: element 0 is 1 while clipping is detected or retained by <b>clipHoldMs</b>, otherwise 0.</td></tr>
 * </tbody></table>
 * <p>Read element 0 from each array. The clipping flag is separate from the meter scale and should be treated as an on/off state.</p>
 * ```js
 * const level = data.levels[0];    // 0..1, current bar position.
 * const peak = data.peaks[0];      // 0..1, held marker.
 * const clipping = data.clipped[0] !== 0;
 * gr.FillSolidRect(x, y, level * w, h, clipping ? 0xffff6655 : 0xff66ccaa);
 * const peakX = x + peak * (w - 1);
 * gr.DrawLine(peakX, y, peakX, y + h, 1, 0xffffffff);
 * ```
 * <p><b>Sample:</b> <a href="source-samples-vis-JS---Peak-Meter.js.html">JS - Peak Meter.js</a> — shows the level, held peak and clipping lamp.</p>
 * <h3>VU Meter data</h3>
 * <table class="vis-settings" style="table-layout:fixed;width:100%"><colgroup><col style="width:24%"><col style="width:23%"><col style="width:53%"></colgroup><thead><tr><th>Field</th><th>Type</th><th>Meaning</th></tr></thead><tbody>
 * <tr><td><b>levels</b></td><td>Float32Array(1)</td><td>Current VU position, normalized to 0–1 over the source's <b>minVu</b>/<b>maxVu</b> scale.</td></tr>
 * <tr><td><b>peaks</b></td><td>Float32Array(1)</td><td>Held VU marker on the same normalized scale.</td></tr>
 * </tbody></table>
 * <p>Unlike the Peak Meter, these values describe the slower VU measurement rather than a peak-based dBFS level, and there is no clipping field. To draw a 0 VU reference mark, map zero with (0 - <b>minVu</b>) / (<b>maxVu</b> - <b>minVu</b>); the current reading is already normalized.</p>
 * ```js
 * const vu = data.levels[0];
 * const held = data.peaks[0];
 * const minVu = -20, maxVu = 3; // Source defaults; use your configured range.
 * const zeroVu = (0 - minVu) / (maxVu - minVu);
 * gr.FillSolidRect(x, y, vu * w, h, 0xff66ccaa);
 * const zeroX = x + zeroVu * (w - 1);
 * const heldX = x + held * (w - 1);
 * gr.DrawLine(zeroX, y, zeroX, y + h, 1, 0xff888888);
 * gr.DrawLine(heldX, y, heldX, y + h, 1, 0xffffffff);
 * ```
 * <p><b>Sample:</b> <a href="source-samples-vis-JS---VU-Meter.js.html">JS - VU Meter.js</a> — uses both VU values.</p>
 * <h3>Spectrogram data</h3>
 * <p>Unlike the other sources, the spectrogram supplies a <b>history of FFT columns</b>, not merely one recent set of values. That history is kept in a circular buffer: older physical slots are reused as new audio arrives. The callback reports the data plus the information needed to reconstruct its chronological order.</p>
 * <table class="vis-settings" style="table-layout:fixed;width:100%"><colgroup><col style="width:24%"><col style="width:23%"><col style="width:53%"></colgroup><thead><tr><th>Field</th><th>Type</th><th>Meaning</th></tr></thead><tbody>
 * <tr><td><b>columns</b></td><td>Float32Array</td><td>Linear FFT magnitudes, stored column-major: one entire spectrum per physical history slot.</td></tr>
 * <tr><td><b>fftBins</b></td><td>number</td><td>Number of FFT magnitude values in each column.</td></tr>
 * <tr><td><b>sampleRate</b></td><td>number</td><td>Current audio sample rate in Hz, needed to turn bin positions into frequencies.</td></tr>
 * <tr><td><b>capacityColumns</b></td><td>number</td><td>Total number of physical column slots allocated in the history ring.</td></tr>
 * <tr><td><b>validColumns</b></td><td>number</td><td>Number of populated slots, from zero up to <b>capacityColumns</b>.</td></tr>
 * <tr><td><b>nextColumn</b></td><td>number</td><td>Physical slot where the next FFT column will be written; <b>not</b> the newest column.</td></tr>
 * <tr><td><b>full</b></td><td>boolean</td><td>Signals that the retained history has been rebuilt and a cached display may need a complete redraw.</td></tr>
 * </tbody></table>
 * <p>An FFT <b>bin</b> is one frequency measurement. The bins run from zero frequency to half the sample rate (the <b>Nyquist frequency</b>); adjacent bins are separated by <b>sampleRate / (2 × (fftBins − 1))</b> hertz.</p>
 * <p>Read a magnitude using <b>columns[column * fftBins + bin]</b>. While the ring is not full, populated columns begin at physical slot 0. Once full, the oldest physical column is at <b>nextColumn</b> and the newest is <b>(nextColumn - 1 + capacityColumns) % capacityColumns</b>. Use <b>validColumns</b> when deciding how much history to show; do not assume unpopulated slots contain valid audio.</p>
 * <p>Start with a history of one frequency: this callback plots the FFT bin nearest 1000 Hz from oldest to newest. Convert its linear magnitude to decibels with <b>20 × log10(magnitude)</b>, then map the configured dB range to 0–1. The small positive floor avoids taking the logarithm of zero. Use your source settings if they differ from the defaults shown.</p>
 * ```js
 * const { columns, fftBins, sampleRate, capacityColumns, validColumns, nextColumn } = data;
 * if (!validColumns || fftBins < 2 || sampleRate <= 0) return;
 * // One FFT bin near 1000 Hz; fftBins includes zero and the Nyquist bin.
 * const bin = Math.min(fftBins - 1, Math.round(1000 * 2 * (fftBins - 1) / sampleRate));
 * const minDb = -78, maxDb = 0, gain = 1; // Source defaults.
 * const oldest = validColumns < capacityColumns ? 0 : nextColumn;
 * const columnWidth = w / validColumns;
 * for (let n = 0; n < validColumns; ++n) {
 *     const slot = (oldest + n) % capacityColumns;
 *     const magnitude = columns[slot * fftBins + bin] * gain;
 *     const db = 20 * Math.log10(Math.max(magnitude, 1e-12));
 *     const level = Math.max(0, Math.min(1, (db - minDb) / (maxDb - minDb)));
 *     const height = level * h;
 *     gr.FillSolidRect(x + n * columnWidth, y + h - height,
 *                      columnWidth, height, 0xff66ccaa);
 * }
 * ```
 * <p>This example redraws the available history and stretches it across the rectangle. A full spectrogram repeats the magnitude-to-intensity conversion for multiple frequencies and maps intensity to color. The linked sample adds a frequency scale, a fixed scrolling speed, and a cached bitmap updated only for new columns.</p>
 * <p><b>Sample:</b> <a href="source-samples-vis-JS---Spectrogram.js.html">JS - Spectrogram.js</a> — implements the ring mapping, palette, offscreen image and incremental updates.</p>
 * <h3>Vectorscope data</h3>
 * <p><b>left</b> and <b>right</b> describe the stereo waveform used to draw the vectorscope trace. Optional <b>relativeBands</b> serves a different purpose: it gives a custom renderer simple signals with which to animate color, size, glow, zoom, or other effect parameters in response to the music. It follows changes within three broad frequency regions relative to their usual levels, rather than reporting absolute volume.</p>
 * <table class="vis-settings" style="table-layout:fixed;width:100%"><colgroup><col style="width:24%"><col style="width:23%"><col style="width:53%"></colgroup><thead><tr><th>Field</th><th>Type</th><th>Meaning</th></tr></thead><tbody>
 * <tr><td><b>left</b></td><td>Float32Array</td><td>Signed PCM samples from the selected left channel, approximately −1 to 1.</td></tr>
 * <tr><td><b>right</b></td><td>Float32Array</td><td>Signed PCM samples from the selected right channel, approximately −1 to 1.</td></tr>
 * <tr><td><b>relativeBands</b></td><td>Float32Array(6), when enabled</td><td>Music-reactive controls in the order <b>bass</b>, <b>mid</b>, <b>treb</b>, <b>bass_att</b>, <b>mid_att</b>, <b>treb_att</b>. Values are non-negative ratios relative to each band's long-term level; 1 represents its usual activity. See <b>Optional relative band controls</b> below.</td></tr>
 * </tbody></table>
 * <p>The <b>left</b> and <b>right</b> arrays have equal length, and their entries at index <b>i</b> belong to the same stereo audio frame. The example draws one point per pair around the rectangle center. Positive vertical amplitude moves upward, so subtract it from the center Y coordinate. Connect adjacent pairs only if you intend to show a continuous trace.</p>
 * ```js
 * const { left, right } = data;
 * const radius = Math.max(0, Math.min(w, h) / 2 - 1);
 * for (let i = 0; i < left.length; ++i) {
 *     const sx = (left[i] - right[i]) / 2;
 *     const sy = (left[i] + right[i]) / 2;
 *     const px = x + w / 2 + sx * radius;
 *     const py = y + h / 2 - sy * radius;
 *     gr.FillSolidRect(px, py, 1, 1, 0xff66ccaa);
 * }
 * ```
 * <p><b>Sample:</b> <a href="source-samples-vis-JS---Vectorscope.js.html">JS - Vectorscope.js</a> — visualizes the paired channels and their stereo axes.</p>
 * <h4>Optional relative band controls</h4>
 * <p>Set <b>relativeBandAnalysis: true</b> in the Vectorscope source settings to obtain <b>relativeBands</b>. The engine analyzes the two selected channels separately and combines their frequency magnitudes, so opposite-polarity stereo signals do not cancel out as they could in a mono mix. It also maintains the reference levels and attack/release smoothing; your renderer can use the resulting controls directly.</p>
 * <table class="vis-settings"><thead><tr><th>Control</th><th>Approximate frequency range</th><th>Smoothed control</th></tr></thead><tbody>
 * <tr><td><b>bass</b></td><td>0–200 Hz</td><td><b>bass_att</b></td></tr>
 * <tr><td><b>mid</b></td><td>200–4000 Hz</td><td><b>mid_att</b></td></tr>
 * <tr><td><b>treb</b></td><td>4000–20000 Hz</td><td><b>treb_att</b></td></tr>
 * </tbody></table>
 * <p>A value of 1 is the band's usual level; values above 1 indicate stronger activity. Sustained activity gradually becomes part of that reference, so a band held at a consistently high absolute level tends back toward 1 instead of remaining permanently above it. These are relative controls, not dBFS readings or beat-detection events. The reference adapts quickly for about 1.67 seconds after a reset, then more slowly. Very quiet input uses the neutral value 1, so it should not be interpreted as an absolute silence detector.</p>
 * <p>Keep <b>durationMs</b> separate from {@link vis.UpdateIntervalMs}: the former selects the PCM window, while the latter requests how often analysis runs. Changing the window can change the timing of the band response. Sources with the same selected channel pair and duration share the reference history. Stopped playback resets it; on pause, the retained PCM is still analyzed and the relative values can continue to change.</p>
 * <p>This complete JavaScript example draws three horizontal bars: bass, mid and treble from top to bottom. Each colored bar follows the immediate value; a white marker follows its smoothed counterpart, and a short gray tick marks the reference level 1. The callback uses only <b>relativeBands</b>, so it does not need to draw the stereo PCM trace.</p>
 * ```js
 * include('docs/Flags.js');
 *
 * const colors = [0xffff7766, 0xff77cc88, 0xff77aaff];
 * const bandsView = vis.Create(VisSourceType.Vectorscope, {
 *     relativeBandAnalysis: true
 * }, (gr, x, y, w, h, data) => {
 *     const bands = data.relativeBands;
 *     const rowHeight = h / 3;
 *     for (let i = 0; i < 3; ++i) {
 *         const top = y + (i + 0.15) * rowHeight;
 *         const height = rowHeight * 0.7;
 *         // Display 0..2: the usual level (1) is halfway across.
 *         const current = Math.min(bands[i], 2) / 2;
 *         const smoothed = Math.min(bands[i + 3], 2) / 2;
 *         gr.FillSolidRect(x, top, current * w, height, colors[i]);
 *         const referenceX = Math.round(x + w / 2);
 *         gr.DrawLine(referenceX, top + height - 5, referenceX, top + height,
 *                     1, 0xff888888); // Reference level: 1.
 *         const markerX = Math.round(x + smoothed * (w - 1));
 *         gr.DrawLine(markerX, top, markerX, top + height, 1, 0xffffffff);
 *     }
 * });
 *
 * function on_paint(gr) {
 *     const w = window.Width, h = window.Height;
 *     gr.FillSolidRect(0, 0, w, h, 0xff101010);
 *     if (w > 0 && h > 0) bandsView.Draw(gr, 0, 0, w, h);
 * }
 * setInterval(() => window.Repaint(), 33);
 * ```
 * <p>Indices 0–2 select <b>bass</b>, <b>mid</b> and <b>treb</b>; adding 3 selects the matching <b>_att</b> value. The display caps values at 2 only to keep the drawing inside the rectangle; the source data remains unchanged and may exceed 2. During playback, compare the colored bar with the white marker to see the smoothing. You can use the same values to control a shape's size or color instead of drawing bars.</p>
 * <p>JavaScript callbacks are useful for custom layouts, labels and geometry using familiar drawing operations. For effects that calculate a color for every pixel, a shader is another way to render the same native source.</p>
 * <h2>Custom HLSL renderers</h2>
 * You can draw a visualization in JavaScript by telling a graphics object where to put lines and shapes. Now imagine pointing at one pixel on the panel. Given its position and the sound playing now, what color should it be?
 *
 * <h3 id="hlsl-first-meter">Tutorial · Build a glowing waveform</h3>
 * Start here if you know a little JavaScript and have never written a shader. You will draw a circle, turn a volume reading into a bar, then connect audio samples into a moving line. The last lessons give the line a fading trail and a glow. You can stop at any step and use that script as a starting point.
 * <div class="hlsl-flow"><figure class="vis-figure vis-diagram"><a href="assets/vis/hlsl-overview.png"><img src="assets/vis/hlsl-overview.png" alt="The same signal as a green trace, a colored trace with trails and a glowing trace."></a><figcaption>Three stages of the project, calculated from the lesson formulas with fixed test values. Your track will produce a different shape.</figcaption></figure></div>
 * <b>What you need.</b> Use a spare JSplitter panel so you can replace its script safely. Open the panel script editor, start a track and keep the foobar2000 console available for errors. Apply the script after each edit. The first script switches the panel to Direct2D, the graphics backend used for these examples. The track supplies the audio. You do not need any image files.
 *
 * <b>How to follow along.</b> Step 1 is a whole panel script. Each later code block changes part of the preceding script. The link under each step opens the complete result for that step. You can also load any one file from <b>samples/vis/HLSL</b>. If you experiment with a value, restore it before continuing.
 *
 * <b>Shortcuts.</b> Start with <a href="#1-create-a-visualization-that-fills-its-rectangle">a solid color</a>, jump to <a href="#hlsl-wave">a live waveform</a> or open <a href="source-samples-vis-HLSL-11-Glow.js.html">11-Glow.js</a>. To test yourself, try the <a href="#hlsl-ring">pulsing ring project</a>. For API details go to the <a href="#hlsl-reference">reference</a>.
 * <h4 id="1-create-a-visualization-that-fills-its-rectangle">1. Paint the panel a single color</h4>
 * A <b>shader</b> is a small program that runs on the graphics processor (GPU). We write it in <b>High-Level Shader Language (HLSL)</b>. JavaScript creates the visualization and decides when to draw. The <b>source</b> supplies audio measurements. The <b>renderer</b> describes how to turn them into an image.
 *
 * For now the renderer contains just a <b>pixel shader</b>. Think of the GPU calling its <b>main</b> function once for each pixel in the drawing rectangle. Many pixels can run in parallel. A call has its own local variables and cannot count on its neighbor having finished. There is no loop over the screen in your script.
 *
 * Paste this entire script into the editor.
 * ```js
 * include('docs/Flags.js');
 * window.DrawMode = 1; // Shader visualizations require Direct2D.
 *
 * const shader = `
 * float4 main() : SV_Target {
 *     return float4(0.4, 0.9, 0.6, 1.0);
 * }`;
 *
 * const renderer = { shader };
 * let visual = null;
 * vis.CreateAsync(VisSourceType.PeakMeter, null, renderer)
 *     .then(v => { visual = v; window.Repaint(); })
 *     .catch(e => console.log("Visualization creation failed: " + e));
 *
 * function on_paint(gr) {
 *     const w = window.Width, h = window.Height;
 *     gr.FillSolidRect(0, 0, w, h, 0xff101010);
 *     if (visual && w > 0 && h > 0) visual.Draw(gr, 0, 0, w, h);
 * }
 * setInterval(() => window.Repaint(), 33);
 * ```
 * <b>Check.</b> The panel should turn green and stay green regardless of volume. If you see only dark gray, the background paint worked. Look for a creation error in the console and check that playback is running before changing the color.
 *
 * <b>When the script fails.</b> If JavaScript reports a syntax error, check both backticks and the braces around the renderer. If the console says shader compilation failed, start with the first compiler error. A location such as <b>(5,12)</b> points to a line and column inside the HLSL text. A blank line after the opening backtick counts. If the shader uses a shared header, count its lines too.
 *
 * <b>How the script works</b>
 * <ul>
 * <li>{@link include} loads the names of the available audio sources from <b>docs/Flags.js</b>. Set {@link window.DrawMode} to <b>1</b> to select Direct2D.</li>
 * <li>The two backticks delimit a JavaScript string. Only the text inside them is HLSL. JSplitter compiles this text into a GPU program.</li>
 * <li>A <b>float</b> is a number that can have a fractional part. A <b>float4</b> groups four of them into a vector. Here they are red, green, blue and opacity (alpha), each from 0 to 1. The last value, 1, makes the pixel opaque.</li>
 * <li>The label after the function, <b>SV_Target</b>, tells the GPU what the result means. Such labels are called <b>semantics</b>. This one means “write this color to the output image”.</li>
 * <li><b>{ shader }</b> is JavaScript shorthand for <b>{ shader: shader }</b>. {@link vis.CreateAsync} receives a source type, its settings (<b>null</b> for defaults) and the renderer. Peak Meter measures the sound level. Our first shader ignores it.</li>
 * <li>A <b>Promise</b> represents work that will finish later. On success <b>.then</b> stores the visualization in <b>visual</b>. On failure <b>.catch</b> prints the error in the console. The timer asks for a repaint about every 33 milliseconds. In {@link module:Callbacks.on_paint on_paint}, {@link Visualization#Draw Visualization.Draw} runs the renderer using the latest data.</li>
 * </ul>
 * <b>Try it.</b> Change the return value to <b>float4(1, 0, 0, 1)</b>. You should see a solid red rectangle.
 *
 * <b>Complete script</b> · <a href="source-samples-vis-HLSL-01-Fill.js.html">01-Fill.js</a>
 * <h4 id="2-give-each-pixel-a-position">2. Make color depend on position</h4>
 * In steps 2–4 replace the entire text <b>between the backticks</b> in <b>const shader</b>. Keep the backticks and JavaScript around it.
 *
 * HLSL gives variables and function arguments explicit types. In <b>float x</b>, the word <b>float</b> names the type and <b>x</b> names the variable. The type before <b>main</b> describes its result. HLSL statements end in a semicolon. We will now give the function an input as well. A <b>struct</b> groups named fields. Here <b>PS</b> is our name for that group and <b>p</b> is the value passed to <b>main</b>. Keep the <b>SV_POSITION</b> field for the GPU. JSplitter provides local pixel coordinates through <b>SCENE_POS</b>. X increases to the right and Y increases downwards.
 *
 * Every pixel also needs the same width and height. JSplitter passes these in a <b>constant buffer</b>, a group of values shared during a draw. A <b>register</b> is a numbered connection to a resource. <b>register(b0)</b> means constant buffer number zero. Its first two numbers form a <b>float2</b> named <b>viewportSize</b>.
 * ```hlsl
 * cbuffer Params : register(b0) {
 *     float2 viewportSize;
 * };
 * struct PS {
 *     float4 clipSpacePos : SV_POSITION;
 *     float4 sceneSpacePos : SCENE_POS;
 * };
 * float4 main(PS p) : SV_Target {
 *     float x = p.sceneSpacePos.x / max(viewportSize.x, 1.0);
 *     return float4(x, 0.4, 0.2, 1.0);
 * }
 * ```
 * The <b>cbuffer</b> declaration describes the constant buffer. The suffix <b>.x</b> picks the first component, <b>.y</b> the second and <b>.xy</b> both. <b>max</b> selects the larger value and keeps the divisor at least 1. A pixel near X = 200 in an 800-pixel panel has a <b>normalized</b> X of about 0.25. The midpoint is always about 0.5, even after resizing.
 *
 * <b>Check.</b> Red increases from left to right while green and blue stay constant. Try replacing both occurrences of <b>.x</b> in the calculation with <b>.y</b>. Predict the direction first.
 *
 * <b>Complete script</b> · <a href="source-samples-vis-HLSL-02-Gradient.js.html">02-Gradient.js</a>
 * <h4 id="hlsl-circle">3. Draw a circle with a soft edge</h4>
 * How do you draw a circle when you can only choose one pixel’s color? Ask how far this pixel is from the center. Use pixel distances so the circle stays round in a wide panel.
 * <div class="hlsl-flow"><figure class="vis-figure vis-diagram"><a href="assets/vis/hlsl-coords.svg"><img src="assets/vis/hlsl-coords.svg" alt="In an 800 × 400 panel the offset from (400, 200) to (480, 140) is (80, −60). Its length is 100 pixels."></a><figcaption>A pixel on the circle is one radius from the center. The vertical offset is negative because the pixel is above the center.</figcaption></figure></div>
 * Subtracting half the panel size moves the origin to its center. Vector arithmetic works component by component. For example, half of (800, 400) is (400, 200). The function <b>length</b> turns the horizontal and vertical offsets into a distance. Choose a radius of one quarter of the shorter side with <b>min</b>.
 * ```hlsl
 * cbuffer Params : register(b0) {
 *     float2 viewportSize;
 * };
 * struct PS {
 *     float4 clipSpacePos : SV_POSITION;
 *     float4 sceneSpacePos : SCENE_POS;
 * };
 * float4 main(PS p) : SV_Target {
 *     float2 offset = p.sceneSpacePos.xy - viewportSize * 0.5;
 *     float radius = min(viewportSize.x, viewportSize.y) * 0.25;
 *     float d = length(offset);
 *     float a = 1.0 - smoothstep(radius - 0.5, radius + 0.5, d);
 *     return float4(0.4, 0.9, 0.6, 1.0) * a;
 * }
 * ```
 * <b>smoothstep(low, high, d)</b> returns 0 below the lower edge, 1 above the upper edge and a smooth transition between them. Subtracting from 1 makes the inside opaque. A one-pixel transition softens the staircase along a curved edge. This is <b>antialiasing</b>.
 *
 * JSplitter expects <b>premultiplied alpha</b>. Multiply the color channels by the opacity as well. At half coverage the green in step 1 becomes (0.2, 0.45, 0.3, 0.5). At zero coverage the result is transparent black, so the panel background shows through.
 *
 * <b>Check.</b> Resize the panel. The circle should stay centered and round. For a ring, replace <b>float d = length(offset);</b> with <b>float d = abs(length(offset) - radius);</b> and use <b>smoothstep(2.0, 3.0, d)</b>. The absolute value measures distance from the circumference on either side.
 *
 * <b>Complete script</b> · <a href="source-samples-vis-HLSL-03-Circle.js.html">03-Circle.js</a>
 * <h4 id="3-read-one-audio-value">4. Let the sound control a bar</h4>
 * A <b>texture</b> is a grid of values. One cell is a <b>texel</b>. Our Peak Meter supplies its current level between 0 and 1 in a one-cell texture. <b>Texture2D&lt;float&gt;</b> means one number per cell. The letter <b>t</b> selects a read-only resource, so <b>t0</b> and <b>b0</b> can both exist in the same program.
 *
 * <b>Load</b> reads one exact cell. An <b>int</b> is a whole number. The <b>int3</b> argument holds three integers for column, row and resolution level. They start at 0. Level 0 is the original resolution. To draw a horizontal bar, compare the pixel’s X with the level times the panel width.
 * ```hlsl
 * Texture2D<float> Level : register(t0);
 * cbuffer Params : register(b0) {
 *     float2 viewportSize;
 * };
 * struct PS {
 *     float4 clipSpacePos : SV_POSITION;
 *     float4 sceneSpacePos : SCENE_POS;
 * };
 * float4 main(PS p) : SV_Target {
 *     float level = Level.Load(int3(0, 0, 0));
 *     float alpha = p.sceneSpacePos.x < level * viewportSize.x ? 1.0 : 0.0;
 *     return float4(0.4 * alpha, 0.9 * alpha, 0.6 * alpha, alpha);
 * }
 * ```
 * The expression <b>condition ? a : b</b> works like the JavaScript conditional operator. With a level of 0.25 and a width of 800, pixels to the left of X = 200 are green. The rest are transparent.
 *
 * <b>Check.</b> The bar extends from the left and changes length during playback. If the bar looks stuck, temporarily set <b>level</b> to 0.25 inside <b>main</b>. A fixed quarter-width bar confirms that the drawing math works. Restore the texture read afterwards.
 *
 * <b>Try it.</b> For a bar that rises from the bottom, replace the comparison with <b>p.sceneSpacePos.y &gt; (1.0 - level) * viewportSize.y</b>. Think about why the test uses greater than.
 *
 * <b>Complete script</b> · <a href="source-samples-vis-HLSL-04-Meter.js.html">04-Meter.js</a>
 * <h4 id="hlsl-wave">5. Connect samples into a waveform</h4>
 * A level tells us how strong the sound is. A <b>waveform</b> also shows its shape over time. Each sample is a signed number, normally between −1 and +1. We will draw zero at the center and positive values above it.
 *
 * <b>Change the JavaScript first.</b> Replace just the line that begins with {@link vis.CreateAsync}. Keep the following <b>.then</b> and <b>.catch</b>. Request 128 points spanning 40 milliseconds of audio.
 * ```js
 * vis.CreateAsync(VisSourceType.Waveform, { points: 128, durationMs: 40 }, renderer)
 * ```
 * The Waveform source now puts a row of samples at <b>t0</b>. Its constant buffer starts with width, height, time in seconds and point count. Keep <b>time</b> even though we will not use it. The GPU reads fields by position, and skipping it would put the count in the wrong place.
 *
 * There are 127 intervals between 128 points. Multiply normalized X by 127 to locate a pixel along the row. For a position of 12.25, read samples 12 and 13 and go one quarter of the way between their values. This is <b>linear interpolation</b>. HLSL spells it <b>lerp(left, right, 0.25)</b>.
 * <div class="hlsl-flow"><figure class="vis-figure vis-diagram"><a href="assets/vis/hlsl-sample.svg"><img src="assets/vis/hlsl-sample.svg" alt="A quarter of the way from sample 12 at −0.4 to sample 13 at +0.4, the interpolated value is −0.2."></a><figcaption>The two blue points are stored values. The orange point is the value calculated for this pixel.</figcaption></figure></div>
 * <b>Replace the HLSL</b> inside <b>shader</b>. The first half finds the height of the trace. The second half decides how close our pixel is to it.
 * ```hlsl
 * Texture2D<float> Samples : register(t0);
 * cbuffer Params : register(b0) {
 *     float2 viewportSize;
 *     float time;
 *     float pointCount;
 * };
 * struct PS {
 *     float4 pos : SV_POSITION;
 *     float4 scene : SCENE_POS;
 * };
 * float4 main(PS p) : SV_Target {
 *     int n = int(pointCount);
 *     if (n < 2) return float4(0, 0, 0, 0);
 *
 *     float u = saturate(p.scene.x / viewportSize.x);
 *     float pos = u * (n - 1);
 *     int i = min(int(pos), n - 2);
 *     float left = Samples.Load(int3(i, 0, 0));
 *     float right = Samples.Load(int3(i + 1, 0, 0));
 *     float value = lerp(left, right, pos - i);
 *
 *     float y = (0.5 - 0.4 * value) * viewportSize.y;
 *     float dx = viewportSize.x / (n - 1);
 *     float dy = (right - left) * 0.4 * viewportSize.y;
 *     float d = abs(p.scene.y - y) * dx / length(float2(dx, dy));
 *     float a = 1.0 - smoothstep(1.0, 2.0, d);
 *     return float4(0.4, 0.9, 0.6, 1.0) * a;
 * }
 * ```
 * <ul>
 * <li><b>saturate</b> confines a number to 0–1. <b>int(pos)</b> drops the fractional part here. The largest allowed left index is <b>n − 2</b> so the right neighbor is always valid. At the right edge we use the final pair with a weight of 1.</li>
 * <li>A value of +1 gives Y = 10% of the height. Zero gives 50% and −1 gives 90%. This leaves space above and below the trace.</li>
 * <li><b>abs</b> gives a positive distance on either side of the line. A fixed vertical thickness looks thinner on a steep slope. Multiplying by horizontal span divided by segment length converts the gap into perpendicular distance. For a flat segment the ratio is 1.</li>
 * </ul>
 * <b>Check.</b> During a quiet passage the trace should approach the center. To test the mapping, temporarily replace the result of <b>lerp</b> with 0.5. Expect a horizontal line 30% of the way down. Restore the interpolation before continuing.
 *
 * <b>Complete script</b> · <a href="source-samples-vis-HLSL-05-Waveform.js.html">05-Waveform.js</a>
 * <h4 id="hlsl-color">6. Color the peaks and soften the line</h4>
 * Keep step 5 through the calculation of <b>d</b>. Replace the last two statements inside <b>main</b>, starting with <b>float a</b>. Keep its closing brace.
 *
 * A <b>float3</b> can hold red, green and blue together. The same <b>lerp</b> that joined two samples can mix two colors. Use the magnitude of the signal so both positive and negative peaks warm up.
 * ```hlsl
 *     float3 cool = float3(0.08, 0.85, 1.0);
 *     float3 warm = float3(1.0, 0.28, 0.12);
 *     float3 rgb = lerp(cool, warm, saturate(abs(value) * 1.5));
 *     float core = 1.0 - smoothstep(1.0, 2.0, d);
 *     float halo = 0.32 * (1.0 - smoothstep(0.0, 8.0, d));
 *     float a = max(core, halo);
 *     return float4(rgb * a, a);
 * ```
 * <b>Check.</b> The line is cyan near the center, orange at strong peaks and surrounded by a faint halo. The bright center fades out by two pixels. The halo extends to eight. Both come from the same distance calculation.
 *
 * <b>Try it.</b> Change 1.5 to 3.0 to bring out the warm color in quieter music. Change 0.32 to 0 to inspect the core alone.
 *
 * <b>Complete script</b> · <a href="source-samples-vis-HLSL-06-Color.js.html">06-Color.js</a>
 * <h4 id="hlsl-trail">7. Give the waveform a fading trail</h4>
 * So far the shader has seen only the current sound. A <b>pass</b> is one stage of rendering. A <b>feedback</b> pass reads the last saved picture, called <b>history</b>, and turns it into a background for the new drawing. The source draws over this background. The combined picture is a <b>frame</b>. Saving it gives the next draw something to read.
 *
 * In this new program the resource at <b>t0</b> is an image with four channels per texel. Its constant buffer puts <b>frameStep</b>, the duration of the step in units of 1/60 second, immediately after time. Registers are local to a program. The source still sees samples and a point count.
 *
 * <b>Keep the waveform shader.</b> Replace the JavaScript line <b>const renderer = { shader };</b> with the block below. The string <b>imageHeader</b> holds the declarations that our image shaders will share. The plus sign joins two strings before compilation.
 * ```js
 * const imageHeader = `
 * Texture2D<float4> Image : register(t0);
 * SamplerState ImageSampler : register(s0);
 * cbuffer ImageConstants : register(b0) {
 *     float2 viewportSize;
 *     float time;
 *     float frameStep;
 * };
 * struct Pixel {
 *     float4 pos : SV_POSITION;
 *     float4 scene : SCENE_POS;
 *     float4 tex : TEXEL_POS;
 * };
 * `;
 *
 * const feedback = imageHeader + `
 * float4 main(Pixel p) : SV_Target {
 *     float4 old = Image.SampleLevel(ImageSampler, p.tex.xy, 0);
 *     return old * 0.90;
 * }`;
 *
 * const renderer = { shader, feedback };
 * ```
 * <b>How the read works.</b> The <b>TEXEL_POS</b> field supplies the location to read. <b>p.tex.xy</b> takes its first two components, often called U and V. A <b>sampler</b> at <b>s0</b> tells the GPU how to combine neighboring texels. <b>SampleLevel</b> uses that sampler, the location and the desired resolution level. Here 0 selects the original image.
 *
 * Imagine a row of cells holding 0 and 1. <b>Load</b> picks a cell by its integer address. With linear filtering, <b>SampleLevel</b> halfway between their centers gives 0.5. This lets the next lesson move the image by fractions of a pixel.
 *
 * <b>Check.</b> The first frame has no trail. Each later draw keeps 90% of the previous values, then adds the new trace on top. After ten such updates a mark that received no new color retains roughly 35% of its brightness. Try 0.70 for a shorter trail. If you see no trail at all, check that the source returns zero alpha away from the line. An opaque source covers the background.
 *
 * <b>Complete script</b> · <a href="source-samples-vis-HLSL-07-Trail.js.html">07-Trail.js</a>
 * <h4 id="hlsl-motion">8. Move the trail</h4>
 * The transformed background is the <b>warp</b>. To move a mark down by three pixels, ask each output pixel to fetch the old color from three rows <em>above</em> it. A mark at row 20 then appears at row 23.
 *
 * Replace the two statements inside the <b>feedback</b> function. <b>uint</b> holds a nonnegative integer. <b>GetDimensions</b> writes the input texture width and height into the two variables. Texture coordinates span one unit over the full texture, so one row is <b>1.0 / h</b>. Use the supplied location as the starting point even when the image occupies only part of a texture.
 * ```hlsl
 *     uint w, h;
 *     Image.GetDimensions(w, h);
 *     float2 uv = p.tex.xy - float2(0.0, 3.0 / h);
 *     float4 old = Image.SampleLevel(ImageSampler, uv, 0);
 *     return old * 0.90;
 * ```
 * <b>Check.</b> The fresh trace still follows the current samples while the copies drift down. Reverse the minus sign before <b>float2</b> to send them up. Restore it and try changing the repaint delay from 33 to 16 milliseconds. Notice how the drift and fading now depend on how often the renderer runs. Step 9 fixes both.
 *
 * <b>Complete script</b> · <a href="source-samples-vis-HLSL-08-Motion.js.html">08-Motion.js</a>
 * <h4 id="hlsl-timing">9. Keep the same speed at different frame rates</h4>
 * Three things have their own timing. Audio analysis updates the samples. The panel requests repaints. The renderer decides which draws save a new frame. We want the trail to travel 90 pixels per second and keep 90% of its brightness every 1/30 second.
 *
 * A <b>full step</b> updates history. A <b>preview</b> draws an intermediate image from the last save and leaves the save intact. Set the history interval to 1000/30 milliseconds and allow previews between updates. Each draw receives the distance in time from the last saved boundary in <b>frameStep</b> units.
 *
 * Replace the <b>feedback</b> and <b>renderer</b> declarations together. Keep <b>imageHeader</b>. Set the delay in {@link setInterval} to 16 milliseconds to request roughly 60 frames per second (FPS). A timer only requests a repaint. Actual timing varies.
 * ```js
 * const feedback = imageHeader + `
 * float4 main(Pixel p) : SV_Target {
 *     uint w, h;
 *     Image.GetDimensions(w, h);
 *     float2 uv = p.tex.xy - float2(0.0, 1.5 * frameStep / h);
 *     float4 old = Image.SampleLevel(ImageSampler, uv, 0);
 *     return old * pow(0.90, frameStep / 2.0);
 * }`;
 *
 * const renderer = {
 *     shader,
 *     feedback,
 *     feedbackIntervalMs: 1000 / 30,
 *     feedbackPreview: true
 * };
 * ```
 * <b>Why these numbers?</b> In 1/60 second the image should travel 90/60 = 1.5 pixels. At 30 updates per second a full step is 2 units, so it moves 3 pixels. Fading compounds. <b>pow(base, exponent)</b> raises the base to a power. Half a step uses the square root of 0.90, because two such factors multiply to 0.90.
 *
 * <table class="vis-settings"><thead><tr><th>Draw at a steady 120 FPS</th><th><b>frameStep</b></th><th>Offset from last save</th><th>Save?</th></tr></thead><tbody>
 * <tr><td>First preview</td><td>0.5</td><td>0.75 px</td><td>No</td></tr>
 * <tr><td>Second preview</td><td>1</td><td>1.5 px</td><td>No</td></tr>
 * <tr><td>Third preview</td><td>1.5</td><td>2.25 px</td><td>No</td></tr>
 * <tr><td>Full step</td><td>2</td><td>3 px</td><td>Yes</td></tr>
 * </tbody></table>
 * <b>Check.</b> Compare timer delays of 33, 16 and 8 milliseconds. Watch the speed of the background trail, which should stay similar. The latest audio can still change the shape of the foreground on every draw. At 75 FPS the number of previews per save varies. The formula still uses elapsed time.
 *
 * You now have a complete visualization. Keep <a href="source-samples-vis-HLSL-09-Timing.js.html">09-Timing.js</a> as a small starting point. The remaining steps show how to split the work and add a wider glow.
 *
 * <b>Complete script</b> · <a href="source-samples-vis-HLSL-09-Timing.js.html">09-Timing.js</a>
 * <h4 id="hlsl-geometry">10a. Draw a strip around each segment</h4>
 * The pixel shader in step 9 computes the distance to a line even in empty corners. With {@link VisualizationShaderRenderer.geometry geometry} we can describe a narrow strip around each segment. The GPU determines which pixels the strip covers. This process is called <b>rasterization</b>. Only those pixels need our color calculation.
 *
 * A <b>vertex</b> is a corner. A <b>vertex shader</b> places the corners, and a <b>pixel shader</b> colors the covered area. The rule for joining corners is called the {@link VisualizationGeometryPass.topology topology}. A <b>triangle strip</b> joins four vertices into two triangles. We repeat this shape once per segment. Each repetition is called an <b>instance</b>.
 * <div class="hlsl-flow"><figure class="vis-figure vis-diagram"><a href="assets/vis/hlsl-strip.svg"><img src="assets/vis/hlsl-strip.svg" alt="Two triangles share vertices 1 and 2 and extend eight pixels on each side of the trace."></a><figcaption>Vertices 0, 1 and 2 form the first triangle. Vertices 2, 1 and 3 form the second. The orange line runs through the strip.</figcaption></figure></div>
 * <b>Replace the entire JavaScript declaration</b> <b>const shader = …</b> with the next two blocks in order. Keep <b>imageHeader</b>, feedback and the timer.
 *
 * The GPU supplies vertex number <b>v</b> from 0 to 3 and segment number <b>id</b> from 0 to 126. The expression <b>v &amp; 1u</b> takes the lowest bit of an unsigned number. It selects the left endpoint for vertices 0 and 2 and the right endpoint for 1 and 3. The first pair sits above the trace and the second below.
 * ```js
 * const vertex = `
 * Texture2D<float> Samples : register(t0);
 * cbuffer Params : register(b0) {
 *     float2 viewportSize;
 *     float time;
 *     float pointCount;
 * };
 * struct Out {
 *     float4 pos : SV_POSITION;
 *     float2 data : TEXCOORD0;
 * };
 * Out main(uint v : SV_VertexID, uint id : SV_InstanceID) {
 *     Out o;
 *     int i = int(id);
 *     if (i + 1 >= int(pointCount)) {
 *         o.pos = float4(2, 2, 0, 1);
 *         o.data = float2(0, 0);
 *         return o;
 *     }
 *     float left = Samples.Load(int3(i, 0, 0));
 *     float right = Samples.Load(int3(i + 1, 0, 0));
 *     float side = float(v & 1u);
 *     float edge = (v < 2u) ? -8.0 : 8.0;
 *     float dx = viewportSize.x / (pointCount - 1.0);
 *     float dy = (right - left) * 0.4 * viewportSize.y;
 *     float value = lerp(left, right, side);
 *     float x = (i + side) * dx;
 *     float y = (0.5 - 0.4 * value) * viewportSize.y;
 *     y += edge * length(float2(dx, dy)) / dx;
 *     float2 uv = float2(x, y) / viewportSize;
 *     o.pos = float4(2.0 * uv.x - 1.0, 1.0 - 2.0 * uv.y, 0, 1);
 *     o.data = float2(edge, value);
 *     return o;
 * }`;
 * ```
 * The output <b>o.pos</b> uses the GPU’s <b>clip space</b>. With the last component set to 1, the visible X and Y coordinates run from −1 to +1. The top of our panel has Y = 0 pixels but Y = +1 in clip space. This explains the subtraction in <b>1.0 - 2.0 * uv.y</b>.
 *
 * The halo needs eight pixels on each side. The vertex shader widens the vertical offset on steep slopes using the inverse of the correction from step 5. The <b>TEXCOORD0</b> label connects two values from the vertex output to the pixel input. The GPU interpolates them across each triangle. Halfway between −8 and +8, the signed distance is zero. The second value carries the local signal height.
 * ```js
 * const pixel = `
 * float4 main(float4 pos : SV_POSITION, float2 data : TEXCOORD0) : SV_Target {
 *     float d = abs(data.x);
 *     float value = data.y;
 *     float3 cool = float3(0.08, 0.85, 1.0);
 *     float3 warm = float3(1.0, 0.28, 0.12);
 *     float3 rgb = lerp(cool, warm, saturate(abs(value) * 1.5));
 *     float core = 1.0 - smoothstep(1.0, 2.0, d);
 *     float halo = 0.32 * (1.0 - smoothstep(0.0, 8.0, d));
 *     float a = max(core, halo);
 *     return float4(rgb * a, a);
 * }`;
 *
 * const geometry = {
 *     vertex, pixel, topology: "triangle-strip",
 *     vertexCount: 4, instanceCount: 127
 * };
 * ```
 * In <b>const renderer</b> replace the {@link VisualizationShaderRenderer.shader shader} property with {@link VisualizationShaderRenderer.geometry geometry}. Leave the 128-point source unchanged. There are 127 segments, so {@link VisualizationGeometryPass.instanceCount instanceCount} is 127.
 *
 * <b>Check.</b> The result should look similar to step 9. For a quick experiment set {@link VisualizationGeometryPass.instanceCount instanceCount} to 16. Only the leftmost 16 segments should appear. Restore 127. Geometry helps most when the shapes cover a small part of the screen. A wide glow or a very steep trace can cover more pixels than you expect.
 *
 * <b>Complete script</b> · <a href="source-samples-vis-HLSL-10a-Geometry.js.html">10a-Geometry.js</a>
 * <h4 id="hlsl-compute">10b. Smooth the samples once before drawing</h4>
 * A <b>compute shader</b> runs calculations before drawing. A <b>thread</b> runs one copy of its function. Here each thread averages a sample with its two neighbors. The four vertices of a strip and the adjacent strips can reuse the result. This optional step needs Direct3D feature level 11.0 or higher. To skip it, continue from step 10a and omit <b>compute,</b> in the step 11 renderer.
 *
 * Insert this JavaScript before <b>const vertex</b>. A <b>structured buffer</b> is an array of entries with a fixed layout. JSplitter provides a writable array of <b>float4</b> values at <b>u0</b>. We need only the first component.
 * ```js
 * const prepare = `
 * Texture2D<float> Samples : register(t0);
 * cbuffer Params : register(b0) {
 *     float2 viewportSize;
 *     float time;
 *     float pointCount;
 * };
 * RWStructuredBuffer<float4> Result : register(u0);
 * [numthreads(64, 1, 1)]
 * void main(uint3 id : SV_DispatchThreadID) {
 *     int i = int(id.x);
 *     int n = int(pointCount);
 *     if (i >= n) return;
 *     float a = Samples.Load(int3(max(i - 1, 0), 0, 0));
 *     float b = Samples.Load(int3(i, 0, 0));
 *     float c = Samples.Load(int3(min(i + 1, n - 1), 0, 0));
 *     float value = 0.25 * a + 0.50 * b + 0.25 * c;
 *     Result[i] = float4(value, 0, 0, 0);
 * }`;
 * const compute = { shader: prepare, count: 128 };
 * ```
 * <b>numthreads(64, 1, 1)</b> groups 64 threads together. JSplitter launches two groups to cover 128 entries. <b>id.x</b> is the index across all groups. The guard ignores surplus threads. At either end we repeat the nearest valid sample. For input values 0, 1, 0 the middle output becomes 0.5. This smooths neighboring points in the same waveform. It does not mix different frames.
 *
 * In the vertex shader only, replace the declaration of <b>Samples</b> with this read-only view of the result at <b>t3</b>.
 * ```hlsl
 * StructuredBuffer<float4> Result : register(t3);
 * ```
 * Replace the two <b>Samples.Load</b> statements in that vertex shader with these reads. Keep the original audio reads inside <b>prepare</b>.
 * ```hlsl
 *     float left = Result[i].x;
 *     float right = Result[i + 1].x;
 * ```
 * Finally add {@link VisualizationShaderRenderer.compute compute} immediately before {@link VisualizationShaderRenderer.geometry geometry} in <b>renderer</b>.
 *
 * <b>Check.</b> Sharp peaks should be rounder. To compare against the same drawing path, change the averaging expression to <b>float value = b;</b>. Restore the weights for step 11. A separate compute stage has a cost. Measure both versions before keeping this extra stage for a small filter.
 *
 * <b>Complete script</b> · <a href="source-samples-vis-HLSL-10b-Compute.js.html">10b-Compute.js</a>
 * <h4 id="hlsl-glow">11. Add a wide glow without blurring the line</h4>
 * We want the current trace <em>and</em> its trail to glow. Keep the full-size frame sharp. An <b>offscreen pass</b> writes an extra image that another program can read. A <b>post</b> pass changes the displayed picture after history has been saved. Combining the two lets the glow surround the picture without feeding it back and getting brighter on every update.
 *
 * Insert both declarations just above <b>const renderer</b>. The first program averages four nearby colors into a smaller image. The second reads the full frame at <b>t0</b> and the soft copy at <b>t4</b>. The suffix <b>.rgb</b> takes the three color components. In HLSL <b>.rgba</b> names the same components as <b>.xyzw</b>. Reordering them, for example with <b>.bgra</b>, swaps red and blue.
 * ```js
 * const blur = imageHeader + `
 * float4 main(Pixel p) : SV_Target {
 *     float2 uv = p.tex.xy;
 *     float2 d = 1.0 / viewportSize;
 *     return 0.25 * (
 *         Image.SampleLevel(ImageSampler, uv + float2(-d.x, -d.y), 0) +
 *         Image.SampleLevel(ImageSampler, uv + float2( d.x, -d.y), 0) +
 *         Image.SampleLevel(ImageSampler, uv + float2(-d.x,  d.y), 0) +
 *         Image.SampleLevel(ImageSampler, uv + float2( d.x,  d.y), 0));
 * }`;
 *
 * const finish = imageHeader + `
 * Texture2D<float4> Soft : register(t4);
 * float4 main(Pixel p) : SV_Target {
 *     float2 uv = p.tex.xy;
 *     float3 sharp = Image.SampleLevel(ImageSampler, uv, 0).rgb;
 *     float3 haze = Soft.SampleLevel(ImageSampler, uv, 0).rgb;
 *     return float4(sharp + (1.0 - sharp) * haze * 0.65, 1.0);
 * }`;
 * ```
 * Replace the whole renderer declaration with the following object.
 * ```js
 * const renderer = {
 *     compute, geometry,
 *     feedback,
 *     feedbackIntervalMs: 1000 / 30,
 *     feedbackPreview: true,
 *     passes: [{ input: "frame", scale: 0.25, shader: blur }],
 *     post: { shader: finish, inputs: [0] }
 * };
 * ```
 * <b>input: "frame"</b> selects the image after source drawing. {@link VisualizationOffscreenPass.scale scale}: <b>0.25</b> makes a 480 × 270 result for a 1920 × 1080 panel. The blur runs at one sixteenth the pixel count. Its <b>viewportSize</b> refers to that smaller target, so one step there spans about four full-size pixels.
 *
 * {@link VisualizationImagePass.inputs inputs}: <b>[0]</b> gives post the result of the first offscreen pass. The first extra image is always at <b>t4</b>. The engine draws the source directly over the feedback background when these passes are present. <b>1.0 - sharp</b> measures the room left in each color channel. Bright pixels receive less extra light. We choose an opaque final image here.
 *
 * <b>Check.</b> Set 0.65 to 0 to remove just the wide glow. The narrow halo from step 6 remains. Restore 0.65 and try a scale of 0.5. The glow becomes narrower because the sampling offset is measured in output pixels. The full frame and its saved history retain their original dimensions.
 *
 * <b>Complete script</b> · <a href="source-samples-vis-HLSL-11-Glow.js.html">11-Glow.js</a>
 * <h4 id="hlsl-own">Make it yours</h4>
 * Start from <a href="source-samples-vis-HLSL-09-Timing.js.html">09-Timing.js</a>. Make a trace that travels to the left at 45 pixels per second, turns gold at either peak and uses a one-second half-life for fading. Change one thing at a time. First watch the direction, then compare the colors and finally check the trail at two repaint rates.
 *
 * <b>Check your solution.</b> A leftward shift reads from the right. One unit of <b>frameStep</b> lasts 1/60 second, so the offset is 45/60 = 0.75 pixels per unit. In <b>feedback</b>, keep <b>GetDimensions</b> and replace the last three statements. In the source try <b>float3(1.0, 0.72, 0.12)</b> for <b>warm</b>.
 * ```hlsl
 *     float2 uv = p.tex.xy + float2(0.75 * frameStep / w, 0.0);
 *     float4 old = Image.SampleLevel(ImageSampler, uv, 0);
 *     return old * pow(0.5, frameStep / 60.0);
 * ```
 * <b>Next challenge.</b> Make two mirrored traces. In step 5 use the smaller of the distances to <b>y</b> and <b>viewportSize.y - y</b>. Both traces should meet at the center during silence. For independent left and right channels use the <a href="#vectorscope-2">Vectorscope inputs</a>.
 * <h4 id="hlsl-ring">Independent project · Build a pulsing ring</h4>
 * Go back to <a href="source-samples-vis-HLSL-01-Fill.js.html">01-Fill.js</a>. Use the same panel code to make a different visualization. Draw a gold ring centered in the panel. Its radius should grow from 15% to 40% of the shorter side as the sound gets louder. Keep a constant stroke width and a transparent center. Try writing the shader before looking at the solution.
 *
 * <b>Plan the three decisions.</b> Which source gives you one value per draw? Which quantity should depend on the sound? What must be true of a pixel for it to lie on the ring?
 *
 * <b>Hint.</b> The original script already selects Peak Meter. Use the texture read from <a href="#3-read-one-audio-value">step 4</a> and the center calculation from <a href="#hlsl-circle">step 3</a>. A point two pixels inside the circle is just as close to its edge as a point two pixels outside.
 *
 * <b>One solution.</b> Replace only the HLSL string contents in step 1.
 * ```hlsl
 * Texture2D<float> Level : register(t0);
 * cbuffer Params : register(b0) { float2 viewportSize; };
 * struct PS {
 *     float4 pos : SV_POSITION;
 *     float4 scene : SCENE_POS;
 * };
 * float4 main(PS p) : SV_Target {
 *     float level = Level.Load(int3(0, 0, 0));
 *     float side = min(viewportSize.x, viewportSize.y);
 *     float radius = side * lerp(0.15, 0.40, level);
 *     float fromCenter = length(p.scene.xy - 0.5 * viewportSize);
 *     float fromRing = abs(fromCenter - radius);
 *     float a = 1.0 - smoothstep(2.0, 3.0, fromRing);
 *     return float4(1.0, 0.72, 0.12, 1.0) * a;
 * }
 * ```
 * <b>Check.</b> In an 800 × 400 panel the radius should be 60, 110 and 160 pixels for levels 0, 0.5 and 1. Try each fixed value first. Resize the panel and check that the ring stays round. Restore the texture read and add the fading trail from step 7 without changing the ring shader.
 *
 * <b>Design your own version.</b> Decide what the sound controls. Hold the radius at 25% and change the thickness instead. Or leave the shape fixed and use <b>lerp</b> to move between two colors. A useful way to debug either design is to draw the measured level as a gray field with <b>return float4(level, level, level, 1);</b> before working on the shape.
 * <h3 id="hlsl-reference">Reference · Follow a frame through the renderer</h3>
 * Start with the diagram to see how the pieces fit together. Then follow one draw from the latest audio measurements to the panel. The examples use <a href="source-samples-vis-HLSL-04-Meter.js.html">04-Meter.js</a> so that each change has a visible effect. Keep the creation and paint code unless the example says otherwise.
 *
 * <b>Quick links.</b> <a href="#hlsl-draw">One draw</a> · <a href="#source-shader-input-reference">Audio inputs</a> · <a href="#shader-renderer-settings">Settings</a> · <a href="#performance-considerations">Performance</a> · <a href="#hlsl-troubleshooting">Troubleshooting</a> · <a href="#complete-milkdrop-example-and-preset-browser">Complete example</a>
 * <h3>Shader pipeline</h3>
 * A <b>pass</b> is one stage of work on the GPU. Start with the shortest path. The audio analyzer supplies measurements. A <b>source pixel shader</b> turns them into a picture that fills the drawing rectangle. The panel displays it. To draw individual shapes, use {@link VisualizationShaderRenderer.geometry geometry}. To prepare values for many pixels or shapes at once, run a {@link VisualizationShaderRenderer.compute compute} pass before drawing.
 *
 * For a trail, keep the previous picture as <b>history</b>. A {@link VisualizationShaderRenderer.feedback feedback} shader transforms that picture into the background for the next one. We call this background the <b>warp</b>, even when the shader only fades the old pixels. The new drawing goes over the warp. A script can also queue a bitmap to be drawn on top of the source. This is called <b>injection</b>.
 *
 * The combined picture is the <b>frame</b>. A <b>full step</b> updates history with this frame. Between steps a <b>preview</b> can show intermediate motion without updating history. A {@link VisualizationShaderRenderer.post post} shader changes the picture on its way to the panel. Its output stays out of the history loop.
 *
 * An <b>image pass</b> reads a picture as a texture. Feedback and post are image passes. An <b>offscreen pass</b> is another kind of image pass. It makes a separate result, such as a blurred copy of the warp or frame, for another shader to read.
 * <div class="hlsl-flow"><figure class="vis-figure vis-diagram"><a href="assets/vis/pipeline.svg" title="Open the full-size diagram"><img src="assets/vis/pipeline.svg" alt="Audio drives the source. Feedback supplies its background. A full step saves the frame before post."></a><figcaption>The top row follows the current image to the panel. The purple loop shows how the next draw gets its background. A preview reads history and leaves it unchanged.</figcaption></figure></div>
 * <h4 id="hlsl-draw">Following one {@link Visualization#Draw Visualization.Draw} call</h4>
 * Imagine a meter with a fading trail, a title queued for injection and a final color adjustment. The diagram follows the pictures. This table follows the work inside one {@link Visualization#Draw Visualization.Draw} call when a full step is due. Skip any stage you have left out.
 * <table class="vis-settings"><colgroup><col style="width:28%"><col style="width:72%"></colgroup><thead><tr><th>Stage</th><th>What happens on this step</th></tr></thead><tbody>
 * <tr><td>1. Select the inputs</td><td>Use the latest available measurements and the last saved frame. If compute is enabled, it can prepare shared values such as the length of the bar.</td></tr>
 * <tr><td>2. Prepare the source</td><td>The <b>ordinary</b> path draws the bar into a separate image now. The <b>direct</b> path waits until the background is ready and draws the bar there in step 4.</td></tr>
 * <tr><td>3. Prepare the background</td><td>Clear the target. If history exists, feedback fades it. Offscreen passes that read <b>warp</b> now see the faded trail alone. On the first step they see the cleared background.</td></tr>
 * <tr><td>4. Add the drawing</td><td>Place the prepared source over the warp or draw directly onto it. Within the source, the rectangle shader runs first, then geometry in list order.</td></tr>
 * <tr><td>5. Finish the frame</td><td>Draw the queued title once over the bar. Offscreen passes that read <b>frame</b> now see the trail, bar and title together.</td></tr>
 * <tr><td>6. Keep and display</td><td>History gets the frame before color adjustment, along with any extra results selected for future feedback. Post adjusts the color for display. On the next step the title fades with the bar.</td></tr>
 * </tbody></table>
 * <b>Try tracing a second draw.</b> If it is a preview, start again from the saved frame. Leave any newly queued title pending and discard the temporary frame after display. If previews are disabled and no step is due, reuse the saved image and its results. Post can still run. With feedback disabled, skip the history loop entirely. A post shader can still change the displayed picture.
 *
 * The rest of the reference follows the data through these stages. Use the <a href="#direct-feedback">path table</a> to check which combinations are available and the <a href="#feedback-interval-ms">timing table</a> to predict what runs between saves.
 * <h3>Source shader input reference</h3>
 * In the JavaScript API the <b>source</b> selects a native audio analyzer. The source drawing stages receive its measurements. All six sources supply a constant buffer at <b>b0</b> and one or more textures at <b>t0</b> through <b>t2</b>. These slot numbers apply to this program. A later program can bind different data to the same numbers.
 *
 * Except for Spectrogram, the buffer contains five floats in this order. You may omit trailing fields. Keep every field before the last one you read, even if unused.
 * ```hlsl
 * cbuffer VisConstants : register(b0) {
 *     float2 viewportSize; // Drawing width and height in pixels
 *     float time;          // Animation time in seconds
 *     float sourceCount;   // Number of elements in the source
 *     float frameStep;     // Duration of this step in units of 1/60 second
 * };
 * ```
 * Names are local to HLSL. For example, <b>pointCount</b> and <b>bandCount</b> below both refer to the fourth float. A <b>frameStep</b> of 2 represents 1/30 second. The <a href="#feedback-interval-ms">timing rules</a> explain when this differs from the interval between repaints.
 *
 * Every audio texture uses one 32-bit float per cell (<b>R32F</b>). Use <b>Texture2D&lt;float&gt;</b> and <b>Load</b> for exact reads. The following fragments show declarations and reads together. For each one, keep the field names in the buffer consistent with the names used by the fragment. Put texture and buffer declarations above <b>main</b> and the calculations inside it. Here <b>input</b> is the pixel argument and <b>i</b> is an integer from 0 to <b>sourceCount − 1</b>. Each linked sample contains a complete program.
 * <h4>Waveform</h4>
 * <b>t0</b> contains the recent waveform as signed PCM values. A horizontal pixel can select one source sample like this:
 *
 * ```hlsl
 * Texture2D<float> Samples : register(t0);
 * int count = max((int)pointCount, 1);
 * int i = clamp((int)(input.sceneSpacePos.x / max(viewportSize.x, 1.0) * count), 0, count - 1);
 * float amplitude = Samples.Load(int3(i, 0, 0)).r;
 * ```
 * <table class="vis-settings" style="table-layout:fixed;width:100%"><colgroup><col style="width:20%"><col style="width:26%"><col style="width:54%"></colgroup><thead><tr><th>Input</th><th>Layout</th><th>Contents</th></tr></thead><tbody>
 * <tr><td><b>t0</b></td><td><b>pointCount</b> × 1 R32F</td><td>Signed resampled waveform values, approximately −1 to 1.</td></tr>
 * <tr><td><b>b0 count</b></td><td><b>pointCount</b></td><td>Number of valid waveform samples.</td></tr>
 * </tbody></table>
 * Map +1 to the top, 0 to the center and −1 to the bottom. Only the center trace is uploaded. JavaScript callbacks also receive the minimum and maximum envelope.
 *
 * <b>Sample:</b> <a href="source-samples-vis-Shader---Waveform.js.html">Shader - Waveform.js</a>.
 *
 * <h4>Spectrum</h4>
 * <b>t0</b> and <b>t1</b> use the same band index:
 *
 * ```hlsl
 * Texture2D<float> Levels : register(t0);
 * Texture2D<float> Peaks  : register(t1);
 * float level = Levels.Load(int3(i, 0, 0)).r;
 * float peak  = Peaks.Load(int3(i, 0, 0)).r;
 * ```
 * <table class="vis-settings" style="table-layout:fixed;width:100%"><colgroup><col style="width:20%"><col style="width:26%"><col style="width:54%"></colgroup><thead><tr><th>Input</th><th>Layout</th><th>Contents</th></tr></thead><tbody>
 * <tr><td><b>t0</b></td><td><b>bandCount</b> × 1 R32F</td><td>Current normalized FFT-band levels.</td></tr>
 * <tr><td><b>t1</b></td><td><b>bandCount</b> × 1 R32F</td><td>Held peaks for the same bands.</td></tr>
 * <tr><td><b>b0 count</b></td><td><b>bandCount</b></td><td>Number of valid bands in both textures.</td></tr>
 * </tbody></table>
 * Values use the source's <b>minDb</b>/<b>maxDb</b> range on a normalized 0–1 scale and are capped at 0.98. Source frequency settings define what each band represents. The shader decides where to place each band on screen.
 *
 * <b>Sample:</b> <a href="source-samples-vis-Shader---Spectrum.js.html">Shader - Spectrum.js</a>.
 *
 * <h4>Peak Meter</h4>
 * The meter exposes its current level, held peak and clipping state as three 1×1 textures:
 *
 * ```hlsl
 * Texture2D<float> Level : register(t0);
 * Texture2D<float> Peak  : register(t1);
 * Texture2D<float> Clip  : register(t2);
 * float level = Level.Load(int3(0, 0, 0)).r;
 * float peak  = Peak.Load(int3(0, 0, 0)).r;
 * bool clipped = Clip.Load(int3(0, 0, 0)).r != 0.0;
 * ```
 * <table class="vis-settings" style="table-layout:fixed;width:100%"><colgroup><col style="width:20%"><col style="width:26%"><col style="width:54%"></colgroup><thead><tr><th>Input</th><th>Layout</th><th>Contents</th></tr></thead><tbody>
 * <tr><td><b>t0</b></td><td>1 × 1 R32F</td><td>Current normalized level, 0–1.</td></tr>
 * <tr><td><b>t1</b></td><td>1 × 1 R32F</td><td>Held peak position, 0–1.</td></tr>
 * <tr><td><b>t2</b></td><td>1 × 1 R32F</td><td>Numeric clipping flag: 0 or 1.</td></tr>
 * <tr><td><b>b0 count</b></td><td><b>sourceCount</b> = 1</td><td>Single meter value set.</td></tr>
 * </tbody></table>
 * The source already applies its attack/release, peak hold and clipping hold behavior. The shader only renders the resulting values.
 *
 * <b>Sample:</b> <a href="source-samples-vis-Shader---Peak-Meter.js.html">Shader - Peak Meter.js</a>.
 *
 * <h4>VU Meter</h4>
 * VU Meter uses the same first two slots for its current and held readings:
 *
 * ```hlsl
 * Texture2D<float> VU   : register(t0);
 * Texture2D<float> Hold : register(t1);
 * float current = VU.Load(int3(0, 0, 0)).r;
 * float marker  = Hold.Load(int3(0, 0, 0)).r;
 * ```
 * <table class="vis-settings" style="table-layout:fixed;width:100%"><colgroup><col style="width:20%"><col style="width:26%"><col style="width:54%"></colgroup><thead><tr><th>Input</th><th>Layout</th><th>Contents</th></tr></thead><tbody>
 * <tr><td><b>t0</b></td><td>1 × 1 R32F</td><td>Current normalized VU reading over the configured <b>minVu</b>..<b>maxVu</b> range.</td></tr>
 * <tr><td><b>t1</b></td><td>1 × 1 R32F</td><td>Held VU marker on the same normalized scale.</td></tr>
 * <tr><td><b>t2</b></td><td>1 × 1 R32F</td><td>Reserved auxiliary slot containing zero. VU Meter does not expose clipping.</td></tr>
 * <tr><td><b>b0 count</b></td><td><b>sourceCount</b> = 1</td><td>Single meter value set.</td></tr>
 * </tbody></table>
 * The source performs the VU measurement and smoothing. A 0 VU reference tick is a display convention, not another input value.
 *
 * <b>Sample:</b> <a href="source-samples-vis-Shader---VU-Meter.js.html">Shader - VU Meter.js</a>.
 *
 * <h4>Spectrogram</h4>
 * Spectrogram is the exception to the one-row texture layout. <b>t0</b> is a 2D circular history: X is time and Y is frequency, with high frequencies at the top. The shader receives the ring position in an extended <b>b0</b>:
 *
 * ```hlsl
 * Texture2D<float> History : register(t0);
 * cbuffer VisConstants : register(b0) {
 *     float2 viewportSize;
 *     float time;
 *     float sourceCount;      // 1
 *     float textureWidth;
 *     float textureHeight;
 *     float nextColumn;       // Next physical write slot.
 *     float validColumns;
 *     float scrollPixels;
 *     float reserved0;
 *     float reserved1;
 *     float reserved2;
 *     float4 reservedColor;
 * };
 * ```
 * The fragment below aligns valid columns to the right and wraps at the end of the texture. Use it inside a pixel shader returning float4.
 *
 * ```hlsl
 * int width = max((int)textureWidth, 1);
 * int height = max((int)textureHeight, 1);
 * int x = clamp((int)(input.sceneSpacePos.x / max(viewportSize.x, 1.0) * width), 0, width - 1);
 * int row = clamp((int)(input.sceneSpacePos.y / max(viewportSize.y, 1.0) * height), 0, height - 1);
 * // During startup the newest valid columns are aligned to the right.
 * if (x < width - (int)validColumns) return float4(0, 0, 0, 0);
 * int physicalX = (int)validColumns < width
 *     ? x - (width - (int)validColumns)
 *     : ((int)nextColumn + x) % width;
 * float level = History.Load(int3(physicalX, row, 0)).r;
 * ```
 * <table class="vis-settings" style="table-layout:fixed;width:100%"><colgroup><col style="width:20%"><col style="width:26%"><col style="width:54%"></colgroup><thead><tr><th>Input</th><th>Layout</th><th>Contents</th></tr></thead><tbody>
 * <tr><td><b>t0</b></td><td>2D R32F history texture</td><td>Circular timeline of normalized spectral intensities. Columns are time slots; rows are frequency cells.</td></tr>
 * <tr><td><b>b0</b></td><td>16 floats</td><td>Viewport, time, texture dimensions, ring position, valid-column count and fractional scroll position.</td></tr>
 * </tbody></table>
 * Texture values are already normalized: 0 corresponds to <b>minDb</b> and 1 to <b>maxDb</b>. Before the ring fills, only <b>validColumns</b> slots contain history. The complete sample also uses <b>scrollPixels</b> for smooth scrolling. One display-history column represents 20 ms on the fixed 50 px/s display timeline, independently of the source's <b>columnIntervalMs</b>.
 *
 * <b>Sample:</b> <a href="source-samples-vis-Shader---Spectrogram.js.html">Shader - Spectrogram.js</a>.
 *
 * <h4>Vectorscope</h4>
 * <b>t0</b> and <b>t1</b> contain synchronized left/right PCM samples. Read the same index from both, then convert the pair to vectorscope coordinates:
 *
 * ```hlsl
 * Texture2D<float> Left  : register(t0);
 * Texture2D<float> Right : register(t1);
 * float L = Left.Load(int3(i, 0, 0)).r;
 * float R = Right.Load(int3(i, 0, 0)).r;
 * float2 xy = float2((L - R) * 0.5, (L + R) * 0.5);
 * ```
 * <table class="vis-settings" style="table-layout:fixed;width:100%"><colgroup><col style="width:20%"><col style="width:26%"><col style="width:54%"></colgroup><thead><tr><th>Input</th><th>Layout</th><th>Contents</th></tr></thead><tbody>
 * <tr><td><b>t0</b></td><td><b>pointCount</b> × 1 R32F</td><td>Signed PCM samples from the selected left channel, approximately −1 to 1.</td></tr>
 * <tr><td><b>t1</b></td><td><b>pointCount</b> × 1 R32F</td><td>Corresponding samples from the selected right channel.</td></tr>
 * <tr><td><b>t2</b></td><td>9 × 1 R32F when enabled</td><td>Relative and absolute bass/mid/treble analysis; see below.</td></tr>
 * <tr><td><b>b0 count</b></td><td><b>pointCount</b></td><td>Number of synchronized stereo sample pairs.</td></tr>
 * </tbody></table>
 * With <b>relativeBandAnalysis: true</b> in the Vectorscope source settings, <b>t2</b> is also bound:
 *
 * ```hlsl
 * Texture2D<float> Bands : register(t2);
 * float bass = Bands.Load(int3(0, 0, 0)).r;
 * float mid  = Bands.Load(int3(1, 0, 0)).r;
 * float treb = Bands.Load(int3(2, 0, 0)).r;
 * float bassAtt = Bands.Load(int3(3, 0, 0)).r;
 * ```
 * Indices 0–2 are the immediate <b>bass</b>, <b>mid</b> and <b>treb</b> levels relative to their long-term averages. Indices 3–5 are the attack/release-smoothed versions. A value of 1 matches the adaptive long-term reference level, and the relative values are not clamped to 0–1. Indices 6–8 contain the corresponding immediate absolute magnitude sums.
 *
 * <b>Sample:</b> <a href="source-samples-vis-Shader---Vectorscope.js.html">Shader - Vectorscope.js</a>.
 * <h3 id="source-drawing">Drawing the source</h3>
 * Start with the data for a single draw. If several shapes need the same calculation, prepare it once in compute. Draw a rectangle, individual shapes or both. The three sections below use the same meter to show where the work happens.
 * <h4 id="compute-pass">Compute pass</h4>
 * A <b>compute shader</b> runs a group of GPU threads to fill a buffer before drawing. For example, smooth many audio samples once, then read the results in several drawing programs. The compute program uses the same source constants and audio textures. It writes an array of four-float entries through writable slot <b>u0</b>. The source pixel shader and both geometry stages read this array at <b>t3</b>.
 *
 * In <a href="source-samples-vis-HLSL-04-Meter.js.html">04-Meter.js</a>, replace <b>const renderer = { shader };</b> with this block. It squares the meter level, so an input of 0.5 now fills one quarter of the width. One thread writes one entry. For a single multiplication, the step 4 shader alone is cheaper.
 * ```js
 * const prepare = `
 * Texture2D<float> Level : register(t0);
 * RWStructuredBuffer<float4> Result : register(u0);
 * [numthreads(1, 1, 1)]
 * void main() {
 *     float v = Level.Load(int3(0, 0, 0));
 *     Result[0] = float4(v * v, 0, 0, 1);
 * }`;
 * const drawLevel = `
 * StructuredBuffer<float4> Result : register(t3);
 * cbuffer Params : register(b0) { float2 viewportSize; };
 * struct PS { float4 pos : SV_POSITION; float4 scene : SCENE_POS; };
 * float4 main(PS p) : SV_Target {
 *     float a = p.scene.x < viewportSize.x * Result[0].x ? 1.0 : 0.0;
 *     return float4(0.4, 0.9, 0.6, 1.0) * a;
 * }`;
 * const renderer = { compute: { shader: prepare, count: 1 }, shader: drawLevel };
 * ```
 * The host launches the compute program once per source render. A launch is called a <b>dispatch</b>. {@link VisualizationComputePass.count count} sets the number of buffer entries, independent of the number of threads. JSplitter clears the buffer before each dispatch. It holds no persistent state.
 * <table class="vis-settings"><colgroup><col style="width:29%"><col style="width:71%"></colgroup><thead><tr><th>Property</th><th>Meaning</th></tr></thead><tbody>
 * <tr><td>{@link VisualizationComputePass.shader shader}</td><td>Required program with [numthreads(X, 1, 1)], where X is 1–1024. Write RWStructuredBuffer&lt;float4&gt; at u0.</td></tr>
 * <tr><td>{@link VisualizationComputePass.count count}</td><td>Required integer from 1 to 1,048,576. Each entry occupies 16 bytes on the GPU.</td></tr>
 * <tr><td>{@link VisualizationComputePass.groups groups}</td><td>Integer from 1 to 65,535. The default is {@link VisualizationComputePass.count count} divided by X, rounded up. If this exceeds the limit, increase X or explicitly distribute the work over fewer {@link VisualizationComputePass.groups groups}.</td></tr>
 * </tbody></table>
 * For an element per thread, take <b>uint3 id : SV_DispatchThreadID</b> in <b>main</b> and return when <b>id.x</b> reaches the entry count. A partial last group still launches all its threads. If a calculation depends on the previous element, one thread can loop over the entries. Setting <b>groups: 1</b> launches one whole group.
 *
 * Compute needs Direct3D feature level 11.0 or later. Only the listed resources and the optional <a href="#compute-history">saved image</a> are available. Read audio with <b>Load</b>. See <a href="source-samples-vis-Shader---Compute.js.html">Shader - Compute.js</a> for a stereo example.
 * <h4 id="source-pixel-shader">Source pixel shader</h4>
 * The {@link VisualizationShaderRenderer.shader shader} property selects the pixel program for the whole drawing rectangle. The host supplies the corners. The same program runs at each output pixel and returns its color and opacity. In the example above, <b>drawLevel</b> reads the value at <b>Result[0].x</b>. A pixel to the left of the bar end returns green. A pixel to the right returns transparent black.
 *
 * To see the difference, restore <b>const renderer = { shader };</b> in the meter. Now the original program reads the level directly from the audio texture and an input of 0.5 fills half the width. In both versions even the transparent region runs the pixel shader. That is a good fit for a gradient or a fractal. For a few narrow shapes, the next example limits the work to the area they cover.
 * <h4 id="geometry-passes">Geometry passes</h4>
 * A geometry pass pairs a <b>vertex shader</b>, which positions the corners of a shape, with a <b>pixel shader</b>, which colors its covered pixels. The {@link VisualizationGeometryPass.topology topology} tells the GPU how to connect the vertices. An <b>instance</b> is one repetition of the shape. JSplitter issues one <b>DrawInstanced</b> call per pass. There is no {@link VisualizationGeometryPass.vertex vertex} buffer or separate HLSL geometry-shader stage.
 *
 * Start again from <a href="source-samples-vis-HLSL-04-Meter.js.html">04-Meter.js</a> and replace only the renderer declaration with this block. It draws the meter as a four-vertex strip of two triangles. It reads the level in the vertex shader. The GPU supplies <b>SV_VertexID</b> from 0 to 3. The low bit selects left or right, and the next bit selects bottom or top. In clip space the visible X and Y range is −1 to +1 when W is 1.
 * ```js
 * const meterStrip = {
 *     topology: "triangle-strip",
 *     vertexCount: 4,
 *     vertex: `
 * Texture2D<float> Level : register(t0);
 * float4 main(uint id : SV_VertexID) : SV_POSITION {
 *     float level = Level.Load(int3(0, 0, 0));
 *     float x = float(id & 1u) * level;
 *     float y = float(id >> 1u);
 *     return float4(2.0 * x - 1.0, 2.0 * y - 1.0, 0.0, 1.0);
 * }`,
 *     pixel: `
 * float4 main() : SV_Target {
 *     return float4(0.4, 0.9, 0.6, 1.0);
 * }`
 * };
 * const renderer = { geometry: meterStrip };
 * ```
 * Both programs can read the same audio textures and constants. Generate vertex positions from <b>SV_VertexID</b> and, for repeated shapes, <b>SV_InstanceID</b>. Both start at zero. Match any extra vertex outputs to the pixel inputs. Both triangle winding orders are visible.
 * <table class="vis-settings"><colgroup><col style="width:29%"><col style="width:71%"></colgroup><thead><tr><th>Property</th><th>Meaning</th></tr></thead><tbody>
 * <tr><td>{@link VisualizationGeometryPass.vertex vertex}, {@link VisualizationGeometryPass.pixel pixel}</td><td>Required programs for the two stages. Both have entry point main when supplied as text.</td></tr>
 * <tr><td>{@link VisualizationGeometryPass.topology topology}</td><td>Required. Choose point-list, line-list, line-strip, triangle-list or triangle-strip.</td></tr>
 * <tr><td>{@link VisualizationGeometryPass.vertexCount vertexCount}</td><td>Required number of vertices per instance, 1–4,294,967,295.</td></tr>
 * <tr><td>{@link VisualizationGeometryPass.instanceCount instanceCount}</td><td>Number of instances, 1–4,294,967,295. Default 1. Both counts are fixed at creation. Check the live source count before reading a variable-length source.</td></tr>
 * <tr><td>{@link VisualizationGeometryPass.blend blend}</td><td>Default "normal" draws the new color over the existing one according to alpha. "additive" sums RGBA in the source target. Direct drawing over history requires "normal".</td></tr>
 * </tbody></table>
 * Supply one descriptor or an array of 1–4. If present, {@link VisualizationShaderRenderer.shader shader} fills the rectangle first. Geometry then draws in array order. With geometry alone the separate source image starts transparent. With direct feedback the shapes go over the warp instead.
 *
 * See <a href="source-samples-vis-Shader---Geometry.js.html">Shader - Geometry.js</a> for separate instances driven by stereo samples.
 * <h3>The image-pass interface</h3>
 * Switching from audio to an image changes the meaning of the slots. In the next examples <b>t0</b> holds an RGBA image. A <b>texel</b> is one stored pixel of a texture. A <b>sampler</b> defines how to read between pixels and at the boundary. Linear filtering blends neighboring texels. Clamping extends the nearest edge beyond the image. Bind it at <b>s0</b>. <b>SampleLevel</b> uses this sampler at a specified mip level. Use level 0 here. Use <b>Load</b> for an exact integer texel instead.
 *
 * Use this shared header for the image examples below. Return to the original <a href="source-samples-vis-HLSL-04-Meter.js.html">04-Meter.js</a> and insert it once, before the <b>renderer</b> declaration. JavaScript concatenates the header and each new <b>main</b> function into a separate shader.
 * ```js
 * const imageHeader = `
 * Texture2D<float4> Image : register(t0);
 * SamplerState ImageSampler : register(s0);
 * cbuffer ImageConstants : register(b0) {
 *     float2 viewportSize;
 *     float time;
 *     float frameStep;
 * };
 * struct Pixel {
 *     float4 pos : SV_POSITION;
 *     float4 scene : SCENE_POS;
 *     float4 tex : TEXEL_POS;
 * };
 * `;
 * ```
 * <table class="vis-settings"><colgroup><col style="width:29%"><col style="width:71%"></colgroup><thead><tr><th>Input</th><th>Meaning</th></tr></thead><tbody>
 * <tr><td>t0, s0</td><td>Primary image and sampler. Feedback reads saved history. Post starts with the frame being displayed. An offscreen shader reads its selected input.</td></tr>
 * <tr><td>b0, floats 1–2</td><td>Width and height of this pass’s output in pixels.</td></tr>
 * <tr><td>b0, floats 3–4</td><td>Animation time in seconds and <b>frameStep</b> in 60 Hz units. Image passes have no <b>sourceCount</b>. Their step is float 4, compared with float 5 for most source shaders.</td></tr>
 * <tr><td>SCENE_POS</td><td>Output position in local pixels, available as <b>p.scene.xy</b> in the example.</td></tr>
 * <tr><td>TEXEL_POS</td><td>Input sampling coordinates, available as <b>p.tex.xy</b>.</td></tr>
 * </tbody></table>
 * <div class="doc-note"><b>Two coordinate systems.</b> Use <b>p.tex.xy</b> to read the supplied image. Use <b>p.scene.xy / viewportSize</b> to locate the output pixel in the drawing rectangle. A Direct2D image can occupy only part of its backing texture. For a one-texel offset, get the input dimensions with <b>Image.GetDimensions(w, h)</b> and divide the offset by <b>float2(w, h)</b>. Direct3D offscreen images cover the normalized 0–1 range.</div>
 * <h4 id="adding-feedback">Feedback and history</h4>
 * Keep <b>shader</b> and <a href="#the-image-pass-interface">imageHeader</a>. Replace the renderer line with this block. The feedback shader reads the previous saved frame. Multiplying all four components by the same factor fades both color and coverage. At 60 updates per second each step keeps about 96% of the previous image. At 30 it keeps about 92% (0.96 squared).
 * ```js
 * const fadeFeedback = imageHeader + `
 * float4 main(Pixel p) : SV_Target {
 *     float4 old = Image.SampleLevel(ImageSampler, p.tex.xy, 0);
 *     return old * pow(0.96, frameStep);
 * }`;
 * const renderer = { shader, feedback: fadeFeedback };
 * ```
 * On the first step there is no history. The engine clears the destination and skips the feedback shader. Later it draws the transformed history onto the cleared background and composites the current source over it. Each full step saves the result before post.
 *
 * The bar leaves a trail when the level drops because pixels outside the bar are transparent. An opaque full-screen source hides the warp. Default history has an opaque black background. Set {@link VisualizationShaderRenderer.feedbackTransparent feedbackTransparent}: <b>true</b> for transparent black if you want the panel to show through. See <a href="source-samples-vis-Shader---Feedback-and-Two-Posts.js.html">Shader - Feedback and Two Posts.js</a>.
 * <h4 id="adding-a-post-pass">Post-processing</h4>
 * Keep <b>shader</b>, <b>imageHeader</b> and <a href="#adding-feedback">fadeFeedback</a>. Replace just the renderer line again. This shader swaps the red and blue channels while preserving opacity. Watch the trail as the bar shrinks. Both the bar and its trail change color together because the swap happens once on display. If the swap went into feedback instead, the same saved pixels would switch colors on successive steps.
 * ```js
 * const colorPost = imageHeader + `
 * float4 main(Pixel p) : SV_Target {
 *     return Image.SampleLevel(ImageSampler, p.tex.xy, 0).bgra;
 * }`;
 * const renderer = { shader, feedback: fadeFeedback, post: colorPost };
 * ```
 * The first post reads the finished frame. With an array of posts each later one reads the preceding result. The ordinary path accepts one to four posts. The <a href="#direct-feedback">direct paths</a> accept at most one. See <a href="source-samples-vis-Shader---Image-Post.js.html">Shader - Image Post.js</a>.
 *
 * For a color change without a trail, remove {@link VisualizationShaderRenderer.feedback feedback}: <b>fadeFeedback</b> from the object. Post still runs on the current frame.
 * <h3 id="hlsl-external-images">Bitmaps and external textures</h3>
 * To make an image fade and move with a trail, inject it once. To use the same image on every draw, give the shader a file texture.
 * <h4 id="inject-feedback">Injecting a bitmap into feedback history</h4>
 * Use the meter with feedback for this example. To leave a title in the trail, queue a {@link D2DBitmap} once after the feedback visualization is ready. Put the following statements inside the creation callback after assigning <b>visual</b>. For a title that stays sharp and never enters history, draw it after {@link Visualization#Draw Visualization.Draw} on each repaint instead.
 * ```js
 * // 'visual' was created with vis.CreateAsync() and feedback enabled.
 * const w = 640, h = 128;
 * const bitmap = d2d.CreateImage(w, h);
 * const bg = bitmap.GetGraphics();
 * try {
 *     bg.DrawString('Now playing', d2d.Font('Segoe UI', 30),
 *         0xffffffff, 20, 20, w - 40, 64);
 * } finally {
 *     bitmap.ReleaseGraphics(bg);
 * }
 * visual.InjectFeedback(bitmap);
 * ```
 * {@link Visualization#InjectFeedback Visualization.InjectFeedback} copies the pixels immediately on the GPU. You can change or release the original bitmap afterwards. The method returns no value. It neither draws nor requests a repaint. A second call replaces the pending copy.
 *
 * On the next <b>full</b> step, the engine scales the bitmap to the whole drawing rectangle and composites it over the source before saving. Match the aspect ratio to avoid stretching. Previews leave it pending. Use a nonempty bitmap from the same Direct2D device, up to 4096 pixels on each side and 4,194,304 pixels in total. A GDI bitmap, an invalid size or missing feedback causes an error. A device change can discard a pending copy.
 * <h4>Adding image files to a pass</h4>
 * For a mask that stays attached to a shader, use the object form <b>{ shader, textures }</b> of {@link VisualizationShaderRenderer.feedback feedback} or {@link VisualizationShaderRenderer.post post}. The file is a separate texture. The main image remains at <b>t0</b>. Start with the <a href="#adding-feedback">fading meter</a>. Keep {@link VisualizationImagePass.shader shader}, <b>imageHeader</b> and <b>fadeFeedback</b> and replace the renderer declaration. Supply an existing mask file. White keeps the picture, black hides it.
 * ```js
 * const maskPost = imageHeader + `
 * Texture2D<float4> Mask : register(t1);
 * SamplerState MaskFilter : register(s1);
 * float4 main(Pixel p) : SV_Target {
 *     float4 c = Image.SampleLevel(ImageSampler, p.tex.xy, 0);
 *     float2 uv = p.scene.xy / max(viewportSize, 1.0);
 *     return c * Mask.SampleLevel(MaskFilter, uv, 0).r;
 * }`;
 * const renderer = {
 *     shader, feedback: fadeFeedback,
 *     post: { shader: maskPost, textures: ["images/mask.png"] }
 * };
 * ```
 * List one to three nonempty paths per image pass. They follow the script image-path rules and bind in list order at <b>t1–t3</b> with samplers <b>s1–s3</b>. Omit {@link VisualizationImagePass.textures textures} or use <b>null</b> for no files. Each pass sees only its own list. When using direct feedback without offscreen passes, omit file textures. See the <a href="#direct-feedback">path table</a> for the combinations that support them.
 *
 * JSplitter reads and decodes files during asynchronous creation. Each file must fit the 64 MiB file limit and the 64 MiB decoded-image limit. A device change reuses the decoded data. Recreate the visualization to pick up edited files. To repeat an image, apply <b>frac</b> to its coordinates in HLSL.
 * <h3 id="offscreen-passes">Offscreen passes</h3>
 * Use {@link VisualizationShaderRenderer.passes renderer.passes} when several pixels or stages need the same expensive intermediate image, for example a blurred copy. A pass writes to its own texture. The full-size picture continues unchanged until a shader explicitly samples the extra result. Reducing {@link VisualizationOffscreenPass.scale scale} saves work in that pass only.
 *
 * Provide an array of 1–8 {@link VisualizationOffscreenPass} objects. Each reads one image at <b>t0</b> through a sampler with linear filtering and clamped edges at <b>s0</b>. Each has its own <a href="#the-image-pass-interface">image constants</a> and destination size. There are two capture points.
 * <div class="hlsl-flow"><figure class="vis-figure vis-diagram"><a href="assets/vis/offscreen.svg" title="Open the full-size diagram"><img src="assets/vis/offscreen.svg" alt="Warp passes see the background alone. Frame passes see the source and any injected bitmap before post."></a><figcaption>Choose <b>warp</b> to filter just the background or <b>frame</b> to include the new drawing. Both captures precede post-processing.</figcaption></figure></div>
 * <table class="vis-settings"><colgroup><col style="width:29%"><col style="width:71%"></colgroup><thead><tr><th>Pass input</th><th>Image supplied at t0</th></tr></thead><tbody>
 * <tr><td>"warp"</td><td>Warped history before drawing the source and before bitmap injection. Requires feedback.</td></tr>
 * <tr><td>"frame" (default)</td><td>Completed frame after source drawing and any injection, before post. Works with or without feedback.</td></tr>
 * <tr><td>Earlier index</td><td>Output of that pass at its own resolution. For example, input: 0 reads the first descriptor’s result.</td></tr>
 * </tbody></table>
 * A numeric {@link VisualizationOffscreenPass.input input} selects an earlier element by its zero-based index. It inherits that element's capture point. Within each capture point the engine runs passes in array order. A warp chain runs before source drawing even when a frame descriptor appears earlier in the array. On the first draw a warp chain sees the cleared background.
 *
 * The singular {@link VisualizationOffscreenPass.input input} picks what one offscreen pass reads. The plural {@link VisualizationImagePass.inputs inputs} lists which results a feedback or post shader receives in addition to its normal image. Start again from <a href="source-samples-vis-HLSL-04-Meter.js.html">04-Meter.js</a> with just <a href="#the-image-pass-interface">imageHeader</a> added. Replace the renderer line. It builds a soft red-channel mask with two small filters and adds a glow behind the bar.
 * ```js
 * const horizontal = imageHeader + `
 * float main(Pixel p) : SV_Target {
 *     uint w, h;
 *     Image.GetDimensions(w, h);
 *     float2 dx = float2(2.0 / w, 0);
 *     float2 uv = p.tex.xy;
 *     return 0.25 * Image.SampleLevel(ImageSampler, uv - dx, 0).r
 *          + 0.50 * Image.SampleLevel(ImageSampler, uv, 0).r
 *          + 0.25 * Image.SampleLevel(ImageSampler, uv + dx, 0).r;
 * }`;
 * const vertical = imageHeader + `
 * float main(Pixel p) : SV_Target {
 *     uint w, h;
 *     Image.GetDimensions(w, h);
 *     float2 dy = float2(0, 2.0 / h);
 *     float2 uv = p.tex.xy;
 *     return 0.25 * Image.SampleLevel(ImageSampler, uv - dy, 0).r
 *          + 0.50 * Image.SampleLevel(ImageSampler, uv, 0).r
 *          + 0.25 * Image.SampleLevel(ImageSampler, uv + dy, 0).r;
 * }`;
 * const glow = imageHeader + `
 * Texture2D<float> Soft : register(t4);
 * float4 main(Pixel p) : SV_Target {
 *     float4 c = Image.SampleLevel(ImageSampler, p.tex.xy, 0);
 *     float a = saturate(Soft.SampleLevel(ImageSampler, p.tex.xy, 0));
 *     return c + (1.0 - c.a) * a * float4(0.3, 0.8, 0.6, 1);
 * }`;
 * const renderer = {
 *     shader,
 *     passes: [
 *         { shader: horizontal, input: "frame", scale: 0.5, format: "r32f" },
 *         { shader: vertical, input: 0, scale: 0.5, format: "r32f" }
 *     ],
 *     post: { shader: glow, inputs: [1] }
 * };
 * ```
 * The horizontal pass reads the full frame. The vertical pass reads result 0. Both write 960 × 540 at a 1920 × 1080 output. Post still receives the sharp full-size frame at <b>t0</b>. The first entry of {@link VisualizationImagePass.inputs inputs} binds result 1 at <b>t4</b>. To check the result, temporarily return <b>float4(a, a, a, 1)</b> from <b>glow</b>. The edge should be soft. Restore the original return statement to see the sharp bar over its glow.
 * <h4 id="offscreen-bindings">Binding results and retaining history</h4>
 * At least one result must appear in {@link VisualizationImagePass.inputs feedback.inputs} or {@link VisualizationImagePass.inputs post.inputs}. Supply 1–8 valid integer indices for each list you use. Binding order follows the list, so {@link VisualizationImagePass.inputs inputs}: <b>[5, 1]</b> maps result 5 to <b>t4</b> and result 1 to <b>t5</b>. The last possible slot is <b>t11</b>. Reuse <b>s0</b> to sample these textures. The image files keep their separate slots.
 * <table class="vis-settings"><colgroup><col style="width:29%"><col style="width:71%"></colgroup><thead><tr><th>Consumer</th><th>Which result it sees</th></tr></thead><tbody>
 * <tr><td>{@link VisualizationImagePass.inputs feedback.inputs}</td><td>Selected outputs retained with the last saved frame. Read them alongside the previous frame at t0.</td></tr>
 * <tr><td>{@link VisualizationImagePass.inputs post.inputs}</td><td>Selected outputs for the frame being displayed. Read them alongside the current frame at t0.</td></tr>
 * </tbody></table>
 * For a full step, feedback can use only <b>previously saved</b> results because the new ones do not yet exist. Post uses the <b>current</b> results, including temporary preview results. A draw that only presents history reuses the saved frame and its results. After a resize the engine reconstructs the initial inputs from transferred color history.
 *
 * See <a href="source-samples-vis-MilkDrop-0267.js.html">samples/vis/MilkDrop/0267.js</a> for two single-channel filters rooted at <b>warp</b>. In <a href="source-samples-vis-MilkDrop-0380.js.html">0380.js</a> the fractal runs at one third of each dimension, the next pass returns to full size and post uses {@link VisualizationImagePass.inputs inputs}: <b>[5, 1]</b> together with an image file.
 * <h4 id="offscreen-storage">Dimensions, format and memory</h4>
 * {@link VisualizationOffscreenPass.scale scale} defaults to 1 and must be greater than 0 and at most 1. Multiply each full target dimension by the scale, round up and use at least one pixel. Chaining two half-scale passes keeps both at half size. For quarter size set the second scale to 0.25. Read input dimensions from <b>t0</b> and use <b>viewportSize</b> for the destination.
 *
 * <b>rgba16f</b> (default) holds four half-precision channels, 8 bytes per pixel. <b>r32f</b> holds one 32-bit float, 4 bytes per pixel. Write a scalar or use the red channel. Read it with <b>Texture2D&lt;float&gt;</b> or <b>.r</b>.
 *
 * The combined offscreen output budget is <b>128 MiB</b>. For each pass multiply its width, height and bytes per pixel. Count it twice if referenced by {@link VisualizationImagePass.inputs feedback.inputs}, since the saved and working textures coexist. A post-only result needs one texture. Sum across all passes. This limit is separate from the size limit for feedback history. With no feedback the full source surface must fit the device's maximum bitmap size.
 * <h3 id="direct-feedback">Choosing a rendering path</h3>
 * In the ordinary feedback path, JSplitter first prepares a separate source image. It draws that image over the warped history using <b>source-over</b> blending. The visible color is the premultiplied source color plus the underlying color times one minus source alpha.
 *
 * The <b>direct</b> path uses Direct3D 11 to draw the source into the same target as the warp. It avoids a separate source image and its 8-bit rounding. Overlapping primitives can therefore produce slightly different colors. Direct image sampling uses linear interpolation with clamped edges. Geometry and compute on their own do not select direct feedback.
 * <table class="vis-settings"><colgroup><col style="width:26%"><col style="width:39%"><col style="width:35%"></colgroup><thead><tr><th>Renderer</th><th>Source and blending</th><th>Images</th></tr></thead><tbody>
 * <tr><td>Ordinary</td><td>{@link VisualizationShaderRenderer.shader shader}, {@link VisualizationShaderRenderer.geometry geometry} or both. An optional compute program runs before the source. Feedback is optional.</td><td>Up to 4 posts. Feedback and each {@link VisualizationShaderRenderer.post post} can have up to 3 files.</td></tr>
 * <tr><td>{@link VisualizationShaderRenderer.directFeedback directFeedback}: true without {@link VisualizationShaderRenderer.passes passes}</td><td>Requires {@link VisualizationShaderRenderer.feedback feedback} and 1–4 normal {@link VisualizationShaderRenderer.geometry geometry} draws. Omit {@link VisualizationShaderRenderer.shader shader}. Compute is optional.</td><td>At most 1 {@link VisualizationShaderRenderer.post post}. No image files.</td></tr>
 * <tr><td>{@link VisualizationShaderRenderer.passes passes} with {@link VisualizationShaderRenderer.feedback feedback}</td><td>Direct drawing is automatic. {@link VisualizationShaderRenderer.shader shader}, {@link VisualizationShaderRenderer.geometry geometry} or both. Geometry must use normal blending. Compute is optional.</td><td>At most 1 {@link VisualizationShaderRenderer.post post}. Files allowed. Both warp and frame captures are available.</td></tr>
 * <tr><td>{@link VisualizationShaderRenderer.passes passes} without {@link VisualizationShaderRenderer.feedback feedback}</td><td>{@link VisualizationShaderRenderer.shader shader}, {@link VisualizationShaderRenderer.geometry geometry} or both. Additive {@link VisualizationShaderRenderer.geometry geometry} is allowed. Omit {@link VisualizationShaderRenderer.directFeedback directFeedback} or set it to false.</td><td>Frame captures only. Supply one {@link VisualizationShaderRenderer.post post} with {@link VisualizationImagePass.inputs inputs} to consume the results. Files are allowed.</td></tr>
 * </tbody></table>
 * To try direct feedback, start with <a href="#geometry-passes">meterStrip</a>. Add just the declarations for <a href="#the-image-pass-interface">imageHeader</a>, <a href="#adding-feedback">fadeFeedback</a> and <a href="#adding-a-post-pass">colorPost</a>. Replace the renderer declaration with the following object.
 * ```js
 * const renderer = {
 *     geometry: meterStrip,
 *     feedback: fadeFeedback,
 *     directFeedback: true,
 *     post: colorPost
 * };
 * ```
 * <h4 id="compute-history">Reading saved history in compute</h4>
 * Direct feedback lets compute read the previous saved image before the warp. The compiler must find an actual read at <b>t3</b> in the compute program. A declaration that gets optimized away does not enable this binding. The engine reports <b>computeHistory=true</b> in {@link Visualization#DebugInfo Visualization.DebugInfo}. This is a diagnostic flag, not a renderer option.
 * <table class="vis-settings"><colgroup><col style="width:29%"><col style="width:71%"></colgroup><thead><tr><th>Program</th><th>Binding at t3</th></tr></thead><tbody>
 * <tr><td>Compute</td><td>Texture2D&lt;float4&gt; containing the previous saved frame, available only with direct feedback. Use Load. The current output goes to u0.</td></tr>
 * <tr><td>Source and geometry</td><td>StructuredBuffer&lt;float4&gt; containing the current compute output whenever compute is present.</td></tr>
 * <tr><td>Feedback</td><td>The same structured buffer only when compute reads saved history. Otherwise this slot is available to a third file where supported.</td></tr>
 * <tr><td>Post</td><td>A third file if supplied and supported. No structured buffer.</td></tr>
 * </tbody></table>
 * For example, compute can read the brightness of a state pixel, write a new parameter to <b>Result[0]</b> and let feedback use that parameter immediately. The first compute read has no saved image and returns zero. The first warp is skipped. Previews read the saved image, never another preview. If missing audio skips compute, the warp receives no compute buffer for that draw. Keep persistent values in history if they must survive a dispatch.
 *
 * Feedback can use at most two file textures when its <b>t3</b> carries the compute result. Post has its own file slots and cannot read the compute buffer. In <a href="source-samples-vis-MilkDrop-0119.js.html">samples/vis/MilkDrop/0119.js</a> two reserved texels carry the zoom control and its marker. Keep control pixels out of visible sampling and check their values after a resize or injection.
 * <h3 id="feedback-interval-ms">Feedback timing and previews</h3>
 * Three clocks affect a moving picture. {@link vis.UpdateIntervalMs} requests audio analysis. Your repaint logic determines when {@link Visualization#Draw Visualization.Draw} runs. {@link VisualizationShaderRenderer.feedbackIntervalMs feedbackIntervalMs} determines when a draw can advance history. None of these clocks starts a repaint timer for the others.
 *
 * By default (<b>0</b>) every eligible draw advances history. For a fixed interval use a finite number from 1 to 1000 milliseconds, including fractions. A positive value requires feedback. Keep <a href="#adding-a-post-pass">colorPost</a> and <a href="#adding-feedback">fadeFeedback</a> from the fading meter with post-processing, then replace the renderer declaration. Here the history runs at about 30 Hz. To see previews, also change the timer delay at the bottom of 04-Meter.js to <b>1000 / 120</b>.
 * ```js
 * const renderer = {
 *     shader, feedback: fadeFeedback, post: colorPost,
 *     feedbackIntervalMs: 1000 / 30,
 *     feedbackPreview: true
 * };
 * ```
 * <table class="vis-settings"><colgroup><col style="width:29%"><col style="width:71%"></colgroup><thead><tr><th>Draw</th><th>Work and result</th></tr></thead><tbody>
 * <tr><td>Full step</td><td>Render the source and background, include any queued bitmap, save history, then show the frame through any post shader.</td></tr>
 * <tr><td>Between steps, previews off</td><td>Reuse the saved frame. Skip compute, source drawing, feedback and offscreen work. Post can still animate.</td></tr>
 * <tr><td>Between steps, previews on</td><td>Render from the last save into a temporary target with the latest available audio. Run the applicable offscreen passes and post. Do not consume a queued bitmap or replace the save.</td></tr>
 * </tbody></table>
 * No update occurs until a draw. When the panel falls behind, the engine skips missed ticks. It can reuse an unchanged audio snapshot on a scheduled step. {@link VisualizationShaderRenderer.feedbackPreview feedbackPreview} defaults to false and requires feedback when true. It has no effect at interval zero. Enabling previews costs another render on each intermediate draw.
 * <h4 id="step-units">Using time and <b>frameStep</b></h4>
 * <b>time</b> is the animation clock in seconds. Use it for an absolute phase. <b>frameStep</b> describes a duration in 60 Hz units. Multiply a rate per second by <b>frameStep / 60</b>, or a change designed for 30 Hz by <b>frameStep / 2</b>. Spectrogram has its own source layout without this field.
 * <table class="vis-settings"><colgroup><col style="width:29%"><col style="width:71%"></colgroup><thead><tr><th>Stage or draw</th><th>Value of <b>frameStep</b></th></tr></thead><tbody>
 * <tr><td>Display</td><td>Elapsed milliseconds between draws × 0.06, clamped to 0.001–6. Post always receives this value. It also drives rendering without feedback and per-draw feedback.</td></tr>
 * <tr><td>Fixed full step</td><td>Configured interval in milliseconds × 0.06, clamped to 0.001–60. Used by the source stages, feedback and offscreen passes where the layout provides a step.</td></tr>
 * <tr><td>Preview</td><td>Milliseconds since the last scheduled boundary × 0.06, clamped to 0.001 through the full step. Each preview uses the full elapsed fraction since that boundary.</td></tr>
 * </tbody></table>
 * At steady 120 Hz with 30 Hz history, the source and warp receive approximately <b>0.5, 1, 1.5, 2</b>. The first three renders all start from the same saved image. The fourth saves the next one. Post receives approximately <b>0.5</b> each time. Other rates work too. At 75 Hz, expect different numbers of intermediate draws from one interval to the next.
 *
 * Use previews when the shader can express partial motion. Scale displacement and fading with the step. Drawing a fresh, full-strength audio trace on each preview can cause flicker even when the background moves smoothly. Compare with previews off and check the saved frames separately. Nonlinear feedback and repeated filtering can change the look when the history rate changes.
 *
 * Change the running schedule with {@link Visualization#FeedbackIntervalMs Visualization.FeedbackIntervalMs}. This keeps history, queued injection and the animation clock. A different value resets the schedule on the next eligible draw. Assigning the same value leaves it intact. This property does not request a repaint. Without feedback it reads zero and accepts only zero.
 * ```js
 * // Run after creation, for example in a command handler.
 * visual.FeedbackIntervalMs = 1000 / 60;
 * console.log(visual.FeedbackIntervalMs);
 * visual.FeedbackIntervalMs = 0; // Follow each Draw again.
 * ```
 * <h4>Pause, resizing and history lifetime</h4>
 * With {@link VisualizationShaderRenderer.stopOnPause stopOnPause}: <b>false</b>, draws can keep advancing feedback using retained data. With <b>true</b>, pause freezes the completed picture including post. {@link Visualization#Active Visualization.Active} controls analysis independently. Stop repainting a hidden panel if you also want to stop GPU work.
 *
 * During a live resize with feedback the engine temporarily scales the last picture. Once the size settles it transfers the saved history to the new surface and resumes. With no feedback an unfrozen visualization draws directly at its new size. A frozen frame simply scales. Feedback surfaces must fit both limits, 4096 pixels per side and 4,194,304 pixels total.
 *
 * Each visualization owns its history. Panel and bitmap graphics on the same Direct2D device share that instance's state. Creating a new instance or changing device starts fresh. If Waveform or Vectorscope temporarily lacks audio samples, the engine skips source drawing and compute. Existing history can still evolve.
 * <h3>Shader renderer settings</h3>
 * Use {@link VisualizationShaderRenderer} as the third argument of {@link vis.CreateAsync}. At least one of {@link VisualizationShaderRenderer.shader shader} and {@link VisualizationShaderRenderer.geometry geometry} is required. Omit unused optional stages. An empty array is invalid wherever a nonempty list is required. Configure these settings at creation. Only the history interval below has a corresponding writable renderer property.
 * <table class="vis-settings"><colgroup><col style="width:27%"><col style="width:14%"><col style="width:59%"></colgroup><thead><tr><th>Setting</th><th>Default</th><th>Contract</th></tr></thead><tbody>
 * <tr><td><a href="#source-pixel-shader">shader</a></td><td>Omitted</td><td>One full-rectangle source pixel program. Required without {@link VisualizationShaderRenderer.geometry geometry}.</td></tr>
 * <tr><td><a href="#compute-pass">compute</a></td><td>Omitted</td><td>One {@link VisualizationComputePass} producing the shared drawing buffer.</td></tr>
 * <tr><td><a href="#geometry-passes">geometry</a></td><td>Omitted</td><td>One {@link VisualizationGeometryPass} or an ordered array of 1–4.</td></tr>
 * <tr><td><a href="#adding-feedback">feedback</a></td><td>Off</td><td>One image program or {@link VisualizationImagePass}. Omit or use null to disable it.</td></tr>
 * <tr><td><a href="#offscreen-passes">passes</a></td><td>Omitted</td><td>Array of 1–8 {@link VisualizationOffscreenPass} descriptors. At least one output must be referenced. Selects the direct image path.</td></tr>
 * <tr><td><a href="#adding-a-post-pass">post</a></td><td>Off</td><td>One image program or descriptor, or an array of 1–4. Direct paths allow at most one. Omit or use null to disable it.</td></tr>
 * <tr><td><a href="#direct-feedback">directFeedback</a></td><td>false</td><td>Enables direct composition with {@link VisualizationShaderRenderer.feedback feedback}. Automatic when {@link VisualizationShaderRenderer.passes passes} and {@link VisualizationShaderRenderer.feedback feedback} are both present. Check the path table above.</td></tr>
 * <tr><td>{@link VisualizationShaderRenderer.feedbackTransparent feedbackTransparent}</td><td>false</td><td>True requires {@link VisualizationShaderRenderer.feedback feedback}. Changes background alpha from opaque to transparent.</td></tr>
 * <tr><td><a href="#feedback-interval-ms">feedbackIntervalMs</a></td><td>0</td><td>Every draw at 0, or 1–1000 ms with {@link VisualizationShaderRenderer.feedback feedback}. Runtime property {@link Visualization#FeedbackIntervalMs Visualization.FeedbackIntervalMs}.</td></tr>
 * <tr><td>{@link VisualizationShaderRenderer.feedbackPreview feedbackPreview}</td><td>false</td><td>True requires {@link VisualizationShaderRenderer.feedback feedback}. Only a positive interval can produce previews.</td></tr>
 * <tr><td><a href="#pause-resizing-and-history-lifetime">stopOnPause</a></td><td>false</td><td>Freeze the completed picture on pause when true.</td></tr>
 * </tbody></table>
 * <h3>Compilation and shader reuse</h3>
 * A shader stage accepts HLSL source text or compiled Direct3D bytecode (<b>DXBC</b>). Start with HLSL. {@link vis.CreateAsync} compiles it asynchronously and rejects the Promise on compilation errors. Use a supported profile, the compiler's choice of shader stage and shader model.
 * <h4>Automatic compilation and shader cache</h4>
 * Each call captures {@link vis.ShaderTarget} (default <b>ps_4_0</b>) and {@link vis.ShaderFlags} (default <b>0x8008</b>, optimization level 3 and row-major matrices). Profile prefixes <b>ps</b>, <b>vs</b> and <b>cs</b> mean pixel, vertex and compute respectively.
 * <table class="vis-settings"><colgroup><col style="width:29%"><col style="width:71%"></colgroup><thead><tr><th>HLSL stage</th><th>Profile used by {@link vis.CreateAsync}</th></tr></thead><tbody>
 * <tr><td>Source and geometry pixels</td><td>Selected ps_4_0, ps_4_1 or ps_5_0. With compute, ps_5_0.</td></tr>
 * <tr><td>Geometry vertices</td><td>Matching vs_4_0, vs_4_1 or vs_5_0. With compute, vs_5_0.</td></tr>
 * <tr><td>Compute</td><td>cs_5_0. Precompiled compute programs must retain reflection data so the host can inspect bindings and group size.</td></tr>
 * <tr><td>Feedback</td><td>Selected pixel profile. If compute reads history, the warp uses ps_5_0 for the structured buffer.</td></tr>
 * <tr><td>Offscreen and post</td><td>Selected pixel profile, including when compute is present.</td></tr>
 * </tbody></table>
 * {@link vis.CreateAsync CreateAsync} uses one in-memory <b>least recently used (LRU) cache</b> for HLSL and precompiled DXBC across all JSplitter panels. Each entry holds one distinct DXBC program and its reflection data. Identical bytecode shares an entry across stages, panels and presets.
 *
 * HLSL lookup uses the exact source, profile and compiler flags. A new source must be compiled once, even if its output matches cached DXBC. In that case the new key points to the existing program. Supplied DXBC is matched by content, so renaming or moving a preset has no effect on reuse.
 *
 * {@link vis.ShaderCacheMaxEntries} (default <b>1024</b>, integers from 0 to 4294967295) and {@link vis.ShaderCacheMaxBytes} (default <b>16 MiB</b>, allowed 0–1 GiB) limit the cache independently. Setting either limit to zero disables caching. Lowering a limit immediately evicts least-recently-used entries as needed. The limits are process-wide and are not saved across restarts. {@link vis.ShaderCacheMaxBytes} measures approximate CPU memory retained for HLSL keys and bytecode. GPU memory is excluded.
 *
 * {@link vis.ShaderCacheStats} returns a fresh {@link ShaderCacheStats} snapshot:
 *
 * ```js
 * const { Entries, Bytes, Hits, Misses, Evictions } = vis.ShaderCacheStats;
 * console.log(`Shader cache: ${Entries}/${vis.ShaderCacheMaxEntries} entries, ` +
 *     `${Bytes}/${vis.ShaderCacheMaxBytes} bytes; ${Hits} hits, ` +
 *     `${Misses} misses, ${Evictions} evictions`);
 * ```
 * Each stage lookup counts once. Concurrent requests for the same HLSL share one compilation, but each request that arrives before the result is ready counts as a miss. {@link d2d.Compile} and {@link d2d.CompileAsync} always compile explicitly. Their output participates in the cache when passed to {@link vis.CreateAsync CreateAsync}.
 *
 * Eviction removes the program and all its keys from the cache. Running visualizations keep their programs until released. The cache is discarded when foobar2000 exits.
 *
 * <h4>Explicit compilation and DXBC reuse</h4>
 * Use {@link d2d.CompileAsync d2d.CompileAsync} when you want to compile HLSL explicitly and keep the resulting DXBC for reuse. It returns the same {@link D2DCompileInfo} result as synchronous {@link d2d.Compile d2d.Compile}, but runs without blocking the calling JavaScript thread. Both methods default to entry point <b>main</b> and profile <b>ps_4_0</b>, and take their own profile and flags arguments.
 *
 * ```js
 * async function createCompiledMeter(hlsl) {
 *     const compiled = await d2d.CompileAsync(hlsl);
 *     if (compiled.Error) throw new Error(compiled.Error);
 *
 *     return vis.CreateAsync(VisSourceType.PeakMeter, null, {
 *         shader: compiled.Code
 *     });
 * }
 * ```
 * {@link vis.CreateAsync CreateAsync} accepts precompiled DXBC as a nonempty Uint8Array or <b>ArrayBuffer</b> with attached, non-shared storage anywhere an HLSL shader stage is accepted, so HLSL and DXBC stages can be mixed in the same pipeline. Supported profiles are ps_4_0, ps_4_1, ps_5_0, their matching vertex profiles and cs_5_0 with reflection data. The selected profile must be supported by the GPU and the shader must follow the same source or image-pass input contract as HLSL.
 *
 * An HLSL compiler error from {@link d2d.CompileAsync d2d.CompileAsync} is returned in {@link D2DCompileInfo#Error D2DCompileInfo.Error}. Other setup or task failures can reject the Promise. Synchronous {@link d2d.Compile d2d.Compile} is also available, but a large compilation can block the UI. Compatible DXBC produced by an external HLSL compiler can be used in the same way.
 * <h3 id="performance-considerations">Performance considerations</h3>
 * At 60 FPS you have about 16.7 ms between frames. At 120 FPS you have 8.3 ms. That time also has to cover the rest of the panel and the player. Two renderers can both reach the target while one leaves much more GPU time free. Start by asking how often each calculation runs.
 *
 * <h4 id="hlsl-work">Choose where to do the work</h4>
 * At 1920 × 1080 a full-rectangle shader covers 2,073,600 pixels. Testing 400 shapes at every pixel would take more than 829 million shape tests per draw. Most of those tests fail if each shape covers only a small area.
 * <table class="vis-settings"><colgroup><col style="width:29%"><col style="width:36%"><col style="width:35%"></colgroup><thead><tr><th>Repeated work</th><th>First change to try</th><th>What to check</th></tr></thead><tbody>
 * <tr><td>The same filter runs on audio samples at every pixel.</td><td>Prepare one value per sample in <a href="#compute-pass">compute</a>. Share the buffer with the drawing stages.</td><td>A dispatch and a buffer clear cost time. Leave a single cheap read or multiplication in the pixel shader.</td></tr>
 * <tr><td>A thin line or a small shape covers little of the screen.</td><td>Draw a strip or repeated instances with <a href="#geometry-passes">geometry</a>. Include the soft edges in the shape bounds.</td><td>Many overlapping shapes can still shade the same pixel repeatedly. Check joins, clipping and draw order.</td></tr>
 * <tr><td>Every pixel searches a long list of shapes.</td><td>Divide the image into rectangular <b>tiles</b>. In the shader, build a list or bit mask of shapes that might touch each tile.</td><td>Compare with all shapes enabled. Allow for stroke width and soft edges. Small lists may cost less to scan directly.</td></tr>
 * <tr><td>A wide blur is evaluated at several nearby positions.</td><td>Store a filtered texture in <a href="#offscreen-passes">passes</a>. If the filter separates into two directions, run one horizontal and one vertical pass.</td><td>Extra texture reads and writes cost time. Compare with the inline filter at the actual output size.</td></tr>
 * <tr><td>The script creates a renderer on every repaint.</td><td>Create it once. Keep the instance, change animation through time and audio, and stop the repaint timer when hidden.</td><td>The <a href="#automatic-compilation-and-shader-cache">shader cache</a> reuses bytecode. Recreating the renderer still loses its history.</td></tr>
 * </tbody></table>
 * <b>Example.</b> In <a href="source-samples-vis-MilkDrop-0140.js.html">0140.js</a>, compute projects 410 translucent polygons once per pose. The vertex shader combines row and column masks for a grid of 64 × 64 tiles. Each tile checks only possible contributors, in the original blending order. This is a technique implemented by the preset. There is no tile setting to enable in JSplitter.
 *
 * <h4 id="hlsl-resolution">Reduce the expensive part first</h4>
 * A scale of 0.5 halves both dimensions, leaving one quarter of the pixels. At 1/3 the pass processes about one ninth. A full-size pass after it can combine the smaller result with sharp lines and text. It cannot recover fine details that were never sampled.
 *
 * <div class="doc-note"><b>Try it in <a href="source-samples-vis-HLSL-11-Glow.js.html">11-Glow.js</a>.</b> At 1920 × 1080, change the blur pass from {@link VisualizationOffscreenPass.scale scale}: <b>0.25</b> to {@link VisualizationOffscreenPass.scale scale}: <b>0.5</b>. The blur grows from 480 × 270 to 960 × 540, four times as many output pixels. The sharp line stays at full size. Why does the glow get narrower? The shader uses <b>1.0 / viewportSize</b> as the sampling offset. One pixel of the smaller image spans four screen pixels at quarter scale and two at half scale. At half scale try <b>2.0 / viewportSize</b> to restore the original sampling distance. The two images can still differ because the sampling grids have changed.</div>
 *
 * In <a href="source-samples-vis-MilkDrop-0380.js.html">0380.js</a>, follow <b>field</b> and <b>resolve</b> in the passes array. The fractal runs at one third of each dimension. The next pass returns to full size. Subsequent passes make progressively smaller blurred images. The post shader can read both the full-size result and a soft version.
 * <table class="vis-settings"><thead><tr><th>Fractal scale per axis</th><th>Pixels in the fractal pass</th><th>Observed foobar2000 GPU usage at 60 FPS</th></tr></thead><tbody>
 * <tr><td>100%</td><td>100%</td><td>25.1%</td></tr>
 * <tr><td>87.5%</td><td>76.6%</td><td>19.9%</td></tr>
 * <tr><td>75%</td><td>56.3%</td><td>15.1%</td></tr>
 * <tr><td>2/3</td><td>44.4%</td><td>12.4%</td></tr>
 * <tr><td>1/2</td><td>25%</td><td>7.8%</td></tr>
 * <tr><td>1/3</td><td>11.1%</td><td>4.7%</td></tr>
 * </tbody></table>
 * These are individual Task Manager readings from a development experiment on one system. The middle column shows the approximate share of full-resolution pixels. The last column includes the rest of the player. Scenes varied between captures. Use the trend to choose scales to try on your own hardware.
 *
 * <b>Judge the result in motion.</b> Look for shimmering edges, lost texture and changes in perceived speed. The smaller field worked well in 0380. In the tunnel in <a href="source-samples-vis-MilkDrop-0011.js.html">0011.js</a>, even the first reduction changed the look. That preset keeps all 50 marching steps and seven octaves at full resolution and prepares its shared mesh in compute.
 *
 * <h4 id="hlsl-filter-cost">Budget each extra texture</h4>
 * Choose the capture point before optimizing the filter. Blurring <b>warp</b> leaves new marks out of the blur until a later step. Blurring <b>frame</b> includes them immediately. To test the difference, start with empty history and draw one bright mark. Display only the blur. A warp blur should still be dark on that first draw.
 *
 * In <a href="source-samples-vis-MilkDrop-0267.js.html">0267.js</a> only the filtered green channel is needed. The horizontal pass writes that value into a single-channel <b>r32f</b> texture. The vertical pass reads it through the red component (<b>.r</b>). At 1920 × 1080 the two outputs take (960 × 540 + 480 × 270) × 4 = 2,592,000 bytes before allocation overhead. Only post requests the result, so neither output needs a second retained copy.
 *
 * In <a href="source-samples-vis-MilkDrop-0204.js.html">0204.js</a> the same idea feeds two consumers. Post reads the current results 1 and 3. Feedback reads the previous result 1. Only result 1 counts twice toward the <a href="#offscreen-storage">offscreen budget</a>. List only the results each consumer actually uses.
 *
 * In an early 0267 comparison at 1920 × 1080 and 60 Hz, the mean time per draw fell from 1.032 ms with inline filtering to 0.420 ms with two passes. This measured the two complete variants over 48 pairs, including a synchronous one-pixel readback. It illustrates when an extra pass can pay for itself. It does not predict the cost of a particular filter.
 *
 * <h4 id="hlsl-history-cost">Keep history stable while speeding up previews</h4>
 * At 120 draws per second with 30 history updates, previews can account for 90 draws. For example, saving 0.2 ms on each preview saves 18 ms of work per second. The same saving on full steps alone gives 6 ms per second. Saving less often only saves substantial work if the intermediate draws are cheap. First try previews off. If the motion looks stepped, enable them and identify what can move without introducing a fresh trace.
 *
 * In <a href="source-samples-vis-MilkDrop-0131.js.html">0131.js</a> a full step deposits the dot cloud. Intermediate draws animate the background and the final image. In <a href="source-samples-vis-MilkDrop-0119.js.html">0119.js</a> the wave follows live audio between saves while zoom stays fixed for that interval. Pick the behavior that suits the effect. A moving background can look smooth even while an unrelated new waveform flashes over it.
 *
 * <b>Check for accumulated error.</b> A small rounding or sampling difference in feedback can return on every step. A change confined to post cannot alter the saved frame. In a development test of preset 0141, we replaced manual interpolation with hardware filtering in one stage at a time. We counted pixels where any RGB channel differed from the all-manual version by more than 2 on a 0–255 scale.
 * <table class="vis-settings"><thead><tr><th>Change at 512 × 256</th><th>First displayed frame</th><th>Tenth displayed frame</th></tr></thead><tbody>
 * <tr><td>Hardware filtering in feedback only</td><td>0.00%</td><td>12.45%</td></tr>
 * <tr><td>Hardware filtering in post only</td><td>0.82%</td><td>0.34%</td></tr>
 * </tbody></table>
 * The first frame alone would have favored the change to feedback. Always inspect a sequence. If a faster approximation is acceptable only between saves, keep the original calculation on full steps. Check for a visible jump when the next full step arrives.
 *
 * <h4 id="hlsl-measure">Compare two versions fairly</h4>
 * <b>1. Fix the inputs.</b> Use the same output rectangle, audio, starting image, time and random seed for both versions. Warm up each renderer before timing. To compare pictures, restart both from the same state. Change one thing at a time.
 *
 * <b>2. Check the stages separately.</b> Compare the frame with post disabled, then apply each post to the same input. For a feedback test, run a second copy with previews disabled. With identical audio and time at every full step, inserting previews should leave saved frames unchanged. Compare previews at the same fraction of a step. Try silence, a strong beat, a resize and an injected image.
 *
 * <b>3. Measure a sequence.</b> Alternate which version goes first. Try equal blocks in the order A, B, B, A and then B, A, A, B. Record the median (p50) for a typical draw and the 95th percentile (p95) for slower draws. Keep full steps and previews separate, then time each version running alone. Record the output size and count draws per second. Check <b>feedbackMissedTicks</b> in {@link Visualization#DebugInfo Visualization.DebugInfo} for missed history updates.
 *
 * <b>4. State what the timer includes.</b> A timer around a drawing call can stop while the GPU is still working. Reading one pixel back from the finished target forces a wait and adds its own cost. Use the same method for both versions. Keep readbacks out of normal painting. Process GPU usage, elapsed time including a wait and GPU execution time answer different questions.
 *
 * <b>5. Watch the result.</b> Check 30, 60 and 120 FPS, then try 75 or 144 FPS to expose assumptions about the number of previews. Look at both still details and motion. A faster version that flashes on every save needs another pass through the <a href="#step-units">timing rules</a>.
 * <h3 id="hlsl-troubleshooting">Troubleshooting a draw</h3>
 * Handle a rejected creation Promise and errors from {@link Visualization#Draw Visualization.Draw} separately. Some GPU resources are created on the first draw or recreated at a new size. Log {@link Visualization#DebugInfo Visualization.DebugInfo} after a draw to inspect the configuration and feedback counters.
 * <table class="vis-settings"><colgroup><col style="width:29%"><col style="width:71%"></colgroup><thead><tr><th>Symptom</th><th>What to check</th></tr></thead><tbody>
 * <tr><td>Blank output</td><td>Check Direct2D, playback and the paint rectangle. Try the constant color from step 1. Check the source count and texture slots before restoring the rest of the pipeline.</td></tr>
 * <tr><td>Trails vanish</td><td>Return transparent black outside the source shape. Check the feedback shader separately and confirm <b>feedbackUpdates</b> increases.</td></tr>
 * <tr><td>Motion jumps between saves</td><td>Compare <b>feedbackMode</b>, <b>feedbackIntervalMs</b>, <b>feedbackUpdates</b>, <b>feedbackPreviews</b> and <b>feedbackMissedTicks</b>. Scale preview motion from the last save.</td></tr>
 * <tr><td>Queued bitmap has no effect</td><td>Inspect <b>injectionPending</b>. The bitmap waits for a full step. An opaque source can cover it again on a later step.</td></tr>
 * <tr><td>Wrong auxiliary image</td><td>Compare <b>imagePasses</b> and <b>postPasses</b> with the configuration. Check the order of inputs, the capture point and whether the consumer reads saved or current results.</td></tr>
 * <tr><td>Unexpected compute values</td><td>Check <b>computeCount</b>, <b>computeGroups</b> and <b>computeHistory</b>. Verify u0, thread bounds and the meaning of t3 in each stage.</td></tr>
 * <tr><td>Failure only at large sizes</td><td>Check both history dimensions, the total pixel count and the offscreen budget including retained copies. Device limits still apply.</td></tr>
 * </tbody></table>
 * <h3>Complete MilkDrop example and preset browser</h3>
 * <a href="source-samples-vis-Shader---MilkDrop-0101.js.html">Shader - MilkDrop 0101.js</a> is a panel script. It includes <b>MilkDrop/0101.js</b> from the adjacent folder. Keep both files together in that layout. The factory in the numbered file builds a Vectorscope renderer with compute, instanced geometry, direct feedback at 30 Hz, fractional previews and a final post. The panel requests 60 FPS and manages visibility separately.
 * <h4 id="hlsl-trace-0101">Trace the spiral in 0101.js</h4>
 * Open <a href="source-samples-vis-MilkDrop-0101.js.html">0101.js</a> beside the <a href="#shader-pipeline">pipeline diagram</a>. Begin at the return statement at the bottom. The <b>renderer</b> object names each stage. Follow those names up to their HLSL strings. The order of declarations in the file does not determine execution order.
 * <table class="vis-settings"><colgroup><col style="width:26%"><col style="width:74%"></colgroup><thead><tr><th>Find in the code</th><th>Follow the data</th></tr></thead><tbody>
 * <tr><td>source</td><td>Vectorscope requests a 40 ms window of stereo samples and relative band levels. The panel sets the analysis interval to 17 ms. The 40 ms window tells you how much audio one analysis covers.</td></tr>
 * <tr><td>compute</td><td>One group of 256 threads shares 2,055 output entries. The program prepares sampling coordinates for a 48 × 36 grid of cells. The grid has 49 × 37 vertices. On full steps it also prepares the spiral from the audio.</td></tr>
 * <tr><td>feedback</td><td>On subsequent draws, the shader reads the saved image at t0 and the computed grid at t3. It interpolates the coordinates within each triangle, samples the old picture and fades it.</td></tr>
 * <tr><td>vertex0 and pixel0</td><td>Each of 478 instances connects two adjacent points of the 479-point spiral. Four vertices form a narrow strip over the transformed background. No full-rectangle source shader is needed.</td></tr>
 * <tr><td>post</td><td>The display combines the frame with a displaced copy whose red and blue channels are swapped. Only the unmodified frame continues into the next feedback step.</td></tr>
 * </tbody></table>
 * <b>Check your understanding.</b> On a steady 60 FPS display, which part of the spiral moves between two 30 Hz saves? Look for <b>if(frameStep&lt;2.0)return;</b> in compute. The preview prepares the grid, then returns before adding a fresh audio trace. The old trail still moves. The threshold of 2 follows from this preset’s 30 Hz interval. Recalculate it if you change the interval.
 * <h4 id="hlsl-preset-browser">Run a collection of presets</h4>
 * <a href="source-samples-vis-Shader---MilkDrop-ALL.js.html">Shader - MilkDrop ALL.js</a> discovers four-digit JavaScript files under <b>samples/vis/MilkDrop</b>. Add only trusted files and reload the panel. A factory returns the audio settings and renderer for the selected FPS. The browser offers 30, 60 and 120 FPS and accepts integer targets from 30 to 1000. It can change {@link Visualization#FeedbackIntervalMs Visualization.FeedbackIntervalMs} without resetting the effect.
 *
 * For a transition the browser can capture the outgoing picture and inject it into the incoming feedback visualization. Presets that store private controls in history can opt out with <b>seedFeedback: false</b> on the factory result. This is a browser convention outside the renderer object.
 * The runnable visualization samples are in component/samples/vis and are available through the <b>vis</b> sample category in the panel configurator. The links in this article open their corresponding source files in the generated API documentation.
 * @sourceFile ../../component/samples/vis/MilkDrop/0011.js
 * @sourceFile ../../component/samples/vis/MilkDrop/0101.js
 * @sourceFile ../../component/samples/vis/MilkDrop/0119.js
 * @sourceFile ../../component/samples/vis/MilkDrop/0131.js
 * @sourceFile ../../component/samples/vis/MilkDrop/0140.js
 * @sourceFile ../../component/samples/vis/MilkDrop/0204.js
 * @sourceFile ../../component/samples/vis/MilkDrop/0267.js
 * @sourceFile ../../component/samples/vis/MilkDrop/0380.js
 * @sourceFile ../../component/samples/vis/HLSL/01-Fill.js
 * @sourceFile ../../component/samples/vis/HLSL/02-Gradient.js
 * @sourceFile ../../component/samples/vis/HLSL/03-Circle.js
 * @sourceFile ../../component/samples/vis/HLSL/04-Meter.js
 * @sourceFile ../../component/samples/vis/HLSL/05-Waveform.js
 * @sourceFile ../../component/samples/vis/HLSL/06-Color.js
 * @sourceFile ../../component/samples/vis/HLSL/07-Trail.js
 * @sourceFile ../../component/samples/vis/HLSL/08-Motion.js
 * @sourceFile ../../component/samples/vis/HLSL/09-Timing.js
 * @sourceFile ../../component/samples/vis/HLSL/10a-Geometry.js
 * @sourceFile ../../component/samples/vis/HLSL/10b-Compute.js
 * @sourceFile ../../component/samples/vis/HLSL/11-Glow.js
 * @module Visualizations
 */
