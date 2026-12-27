"use strict";

// Load in a separate panel. The two moving strips share one paint callback.
// The stripes between them should stay fixed. Click to switch D2D / GDI.
// Ctrl+click toggles the update region. Shift+click toggles background clearing.
window.UseUpdateRegion = true;
const useD2D = window.GetProperty("Paint test: Direct2D", true);
window.DrawMode = useD2D ? 1 : 0;
if (window.DrawMode !== (useD2D ? 1 : 0)) throw new Error("Requested graphics mode unavailable.");
window.EraseOnRepaint = true;
// Check reset and round trips in both draw modes. Grow either side to see the fill.
if (window.ResizeBackgroundColor !== null) throw new Error("Expected a fresh resize color.");
for (const color of [0, 0xffffffff, null, 0xff101825]) {
    window.ResizeBackgroundColor = color;
    if (window.ResizeBackgroundColor !== color) throw new Error("Unexpected resize color.");
}
const font = useD2D ? d2d.Font("Segoe UI", 15, 1) : gdi.Font("Segoe UI", 15, 1);
const colors = [0xff165466, 0xff218989, 0xffe6bd73, 0xffd76d58, 0xff603d62];
let w = 0, h = 0, strip = 0;
let pairs = 0, full = 0, frame = 0;

function on_size(width, height) {
    w = width;
    h = height;
    strip = Math.min(48, Math.floor(h / 3));
}

const timer = setInterval(() => {
    if (!window.IsVisible || !w || strip < 4) return;
    // Leave both requests asynchronous so Windows can combine them.
    window.RepaintRect(0, 0, w, strip);
    window.RepaintRect(0, h - strip, w, strip);
}, 33);

function drawStrip(gr, y, pos, label) {
    gr.FillSolidRect(0, y, w, strip, 0xff101825);
    const barWidth = Math.max(1, Math.floor(w / 8));
    gr.FillSolidRect(Math.round((w - barWidth) * pos), y + strip - 3, barWidth, 3, 0xff59dfcc);
    if (strip < 24) return;
    if (useD2D) gr.DrawText(label, font, 0xffffffff, 0, y, w, strip - 3, 0x25);
    else gr.GdiDrawText(label, font, 0xffffffff, 0, y, w, strip - 3, 0x25);
}

function on_paint(gr, x, y, width, height, rects) {
    if (!w || !h || !width || !height) return;
    const enabled = window.UseUpdateRegion;
    if (arguments.length !== (enabled ? 6 : 5) || enabled !== Array.isArray(rects))
        throw new Error("Unexpected on_paint arguments for window.UseUpdateRegion.");
    if (!enabled) rects = [{x, y, width, height}];
    if (!rects.length) return;
    const touches = (start, end) => rects.some(r => r.y < end && r.y + r.height > start);
    const pair = rects.length === 2 && rects.every(r =>
        r.x === 0 && r.width === w && r.height === strip) &&
        rects[0].y === 0 && rects[1].y === h - strip;
    if (pair) ++pairs;
    if (rects.length === 1 && x === 0 && y === 0 && width === w && height === h) ++full;

    // Restrict each draw to the content it owns. Never fill across the gap
    // on frames that only update the two strips.
    if (touches(strip, h - strip)) {
        for (let i = 0; i < 10; ++i) {
            const left = Math.floor(w * i / 10);
            const span = Math.floor(w * (i + 1) / 10) - left;
            if (span) gr.FillSolidRect(left, strip, span, h - 2 * strip, colors[i % colors.length]);
        }
    }
    if (strip < 4) return;
    const pos = (1 - Math.cos(++frame * 0.08)) / 2;
    if (touches(0, strip))
        drawStrip(gr, 0, pos, (useD2D ? "D2D" : "GDI") + (enabled ? "    Rects " + rects.length : "    Bounds") + "    Pairs " + pairs + "    Full " + full);
    if (touches(h - strip, h))
        drawStrip(gr, h - strip, 1 - pos, "Erase " + (window.EraseOnRepaint ? "on" : "off") +
            "    Click: D2D/GDI    Ctrl+click: region    Shift+click: erase");
}

function on_mouse_lbtn_down(x, y, mask) {
    if (mask & 8) {
        window.UseUpdateRegion = !window.UseUpdateRegion;
        window.Repaint();
    } else if (mask & 4) {
        window.EraseOnRepaint = !window.EraseOnRepaint;
        window.Repaint();
    } else {
        window.SetProperty("Paint test: Direct2D", !useD2D);
        window.Reload();
    }
}

function on_script_unload() {
    clearInterval(timer);
}
