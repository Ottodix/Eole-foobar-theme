include('docs/Flags.js');

// JSplitter vis sample: Spectrum | built-in (GDI or Direct2D).
// Source: FFT frequency bands and held peaks; render options affect only the presentation.
// JSplitter vis: Spectrum — source and built-in renderer at their defaults.
//
// source controls audio analysis and signal dynamics. It produces normalized
// spectrum levels/peaks independently of how they are drawn.
// render controls only the built-in spectrum presentation.
//
// The dB magnitude scale is relative to the FFT output; it is not a calibrated
// dBFS meter.

vis.UpdateIntervalMs = 16; // Engine update interval. Default: 16 ms; allowed: unsigned integer 1..4294967295 ms.

// Default colors are resolved from the current DUI/CUI text color.
const textColor = window.InstanceType === UIInstanceType.DefaultUI ?
    window.GetColourDUI(ColourTypeDUI.text) : window.GetColourCUI(ColourTypeCUI.text);

// Match the background as well, so theme-colored content remains visible.
const backgroundColor = window.InstanceType === UIInstanceType.DefaultUI ?
    window.GetColourDUI(ColourTypeDUI.background) : window.GetColourCUI(ColourTypeCUI.background);

const spectrum = vis.Create(VisSourceType.Spectrum, {
        active: false, // Start analysis only when the panel has a visible area.
        channel: "mix", // Default: "mix"; also accepts a vis.AudioFormat channel name or unsigned PCM index.

        fftSize: 4096, // Default: 4096; allowed: power of two, 256..16384.
        fftWindow: "nuttall4b", // Default: "nuttall4b"; allowed: "nuttall4b" or "hann". FFT window function.
        fftWindowDurationMs: 0, // Default: 0; allowed: integer 0..2000 ms (0 = automatic). Shorter PCM windows are zero-padded to fftSize.
        fftRateDivisor: 1, // Default: 1; allowed: integer 1..64. FFT every N engine ticks; dynamics update every tick.
        bands: 64, // Default: 64; allowed: integer 4..4096.

        minFrequency: 40, // Default: 40 Hz; allowed: 0 < value < maxFrequency.
        maxFrequency: 23000, // Default: 23000 Hz; allowed: value > minFrequency.
        minDb: -72, // Default: -72 dB; allowed: -160 <= value < maxDb.
        maxDb: 0, // Default: 0 dB; allowed: minDb < value <= +24.
        gain: 1, // Default: 1; allowed: > 0.

        attackMs: 18, // Default: 18 ms; allowed: >= 0 ms.
        releaseMs: 120, // Default: 120 ms; allowed: >= 0 ms.
        peakHoldMs: 150, // Default: 150 ms; allowed: >= 0 ms.
        peakGravity: 3 // Default: 3; allowed: >= 0.
    }, {
        // 0 draws one bar per source band while they fit; excess right-side bands
        // are clipped. A non-zero value chooses as many visible bars as fit the current
        // Draw() width; source bands stay unchanged.
        barWidth: 0, // Default: 0; allowed: integer 0..64 px (0 = automatic).
        gap: 1, // Default: 1 px; allowed: integer 0..64 px.

        // 1..256 {to, color} zones; 'to' strictly increasing in -160..+24 dB.
        // Default is the DUI/CUI text color over the entire source dB range.
        // Three-color ranges example:
        // ranges: [
        //     { to: -18, color: 0xff4caf50 },
        //     { to: -6,  color: 0xffffeb3b },
        //     { to: 0,   color: 0xfff44336 }
        // ],
        ranges: [{ to: 0, color: textColor }], // Default: Entire dB range in UI text color; allowed: 1..256 {to, color} entries; increasing to in -160..+24; 32-bit ARGB colors.

        segmentSize: 6, // Default: 6 px; allowed: integer 0..1024 px (0 = automatic).
        segmentGap: 0, // Default: 0; allowed: integer 0..64 px.
        colorMode: "gradient", // Default: "gradient"; allowed: "gradient" or "discrete".
        showPeak: true, // Default: true; allowed: true or false. draw the source peak marker.
        peakColor: textColor, // Default: DUI/CUI text color (ARGB); allowed: ARGB uint32, 0x00000000..0xFFFFFFFF.
        peakSize: 1 // Default: 1 px; allowed: integer 1..64 px.
    });

function on_paint(gr) {
    const w = window.Width, h = window.Height;
    gr.FillSolidRect(0, 0, w, h, backgroundColor);
    if (w > 0 && h > 0) spectrum.Draw(gr, 0, 0, w, h);
}

let frameTimer = null;

function updateActivity(visible) {
    const active = visible && window.Width > 0 && window.Height > 0;
    if (spectrum.Active === active) return;
    spectrum.Active = active;
    if (active) {
        frameTimer = setInterval(() => window.Repaint(), 33);
        window.Repaint();
    } else {
        clearInterval(frameTimer);
        frameTimer = null;
    }
}

function on_visibility_changed(visible) {
    updateActivity(visible);
}

function on_size() {
    updateActivity(window.IsVisible);
}

updateActivity(window.IsVisible);
