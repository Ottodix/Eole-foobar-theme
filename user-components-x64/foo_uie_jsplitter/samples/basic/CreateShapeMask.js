// JSplitter — CreateShapeMask
// Standalone visual sample. Run in either GDI or Direct2D drawing mode.
// Switch the drawing backend or click a colour swatch or the opacity bar.
'use strict';

const SIZE = 192;
const colours = [0xFF087FCE, 0xFFEF6458, 0xFF24A27B, 0xFF8455CC];
let colourIndex = 0;
let opacity = 128;
const theme = {
    bg: 0xFFF0F3F7, card: 0xFFFFFFFF, text: 0xFF182333,
    muted: 0xFF546477, border: 0xFFD5DDE7, checkerA: 0xFFE7ECF2,
    checkerB: 0xFFCBD5E1, shadowBG: 0xFFFAFBFD
};
let titleFont, labelFont, smallFont;
const left = 0x01301000; // vertically centred, no wrap, ellipsis character
const centre = 0x11301000;

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const coverage = distance => clamp(0.5 - distance, 0, 1);
const capsule = (x, y, cx, halfHeight, radius) =>
    Math.hypot(x - cx, y - clamp(y, -halfHeight, halfHeight)) - radius;

// Generate a colourful icon with holes, antialiased edges and semi-transparent bars.
// This setup code is only for the sample. CreateShapeMask itself is fully native.
function createSource() {
    const data = new Uint8Array(SIZE * SIZE * 4);
    for (let y = 0; y < SIZE; ++y) {
        for (let x = 0; x < SIZE; ++x) {
            const px = x + 0.5 - SIZE / 2;
            const py = y + 0.5 - SIZE / 2;
            const ring = coverage(Math.abs(Math.hypot(px, py) - 60) - 8);
            const bar1 = coverage(capsule(px, py, -25, 14, 7));
            const bar2 = coverage(capsule(px, py, 0, 31, 7)) * 0.62;
            const bar3 = coverage(capsule(px, py, 25, 20, 7)) * 0.34;
            const alpha = Math.max(ring, bar1, bar2, bar3);
            const t = clamp((px + py + 100) / 200, 0, 1);
            const i = (y * SIZE + x) * 4;
            // BGRA, straight alpha. The image factory handles backend conversion.
            data[i] = Math.round(215 + 13 * t);
            data[i + 1] = Math.round(170 - 102 * t);
            data[i + 2] = Math.round(21 + 150 * t);
            data[i + 3] = Math.round(255 * alpha);
        }
    }
    return gdi.CreateImageFromPixelData(data, SIZE, SIZE, 'bgra32');
}

let drawMode = window.DrawMode === 1 ? 1 : 0;
let switchingBackend = false;
let backendNotice = '';
let source, black, white, shadow, tint, faded;
let supported = false;

function releaseDrawingResources() {
    titleFont = labelFont = smallFont = null;
    source = black = white = shadow = tint = faded = null;
    supported = false;
}

function createDrawingResources() {
    // Both the fonts and bitmaps must belong to the active backend.
    titleFont = gdi.Font('Segoe UI', 22, 1);
    labelFont = gdi.Font('Segoe UI', 14, 1);
    smallFont = gdi.Font('Segoe UI', 12);
    source = createSource();
    supported = !!source && typeof source.CreateShapeMask === 'function';
    if (!supported) return;
    black = source.CreateShapeMask();
    white = source.CreateShapeMask(0xFFFFFFFF);
    shadow = source.CreateShapeMask(0xA0000000);
    shadow.StackBlur(14);
    updateMasks(true);
}

function setDrawMode(mode) {
    if (switchingBackend || mode === drawMode) return;
    // DrawMode can synchronously invoke on_paint. Never draw old resources
    // with a new graphics context, or draw before replacements are ready.
    switchingBackend = true;
    try {
        releaseDrawingResources();
        window.DrawMode = mode;
        drawMode = window.DrawMode === 1 ? 1 : 0;
        backendNotice = drawMode !== mode ? 'Direct2D unavailable; using GDI+' : '';
        createDrawingResources();
    } finally {
        switchingBackend = false;
    }
    window.Repaint();
}

function withAlpha(colour, a) {
    return ((a << 24) | (colour & 0xFFFFFF)) >>> 0;
}
function updateMasks(updateTint) {
    const colour = colours[colourIndex];
    if (updateTint) tint = source.CreateShapeMask(colour);
    faded = source.CreateShapeMask(withAlpha(colour, opacity));
}
createDrawingResources();

function rect(gr, x, y, w, h, colour) {
    if (w > 0 && h > 0) gr.FillSolidRect(x, y, w, h, colour);
}
function text(gr, value, font, colour, x, y, w, h, flags = left) {
    if (w > 0 && h > 0) gr.DrawString(value, font, colour, x, y, w, h, flags);
}
function checker(gr, x, y, w, h) {
    const step = 12;
    rect(gr, x, y, w, h, theme.checkerA);
    for (let row = 0; row * step < h; ++row) {
        for (let col = (row + 1) % 2; col * step < w; col += 2) {
            rect(gr, x + col * step, y + row * step,
                Math.min(step, w - col * step), Math.min(step, h - row * step), theme.checkerB);
        }
    }
}
function image(gr, bitmap, x, y, size) {
    gr.DrawImage(bitmap, x, y, size, size, 0, 0, bitmap.Width, bitmap.Height);
}
function hex(colour) {
    return '0x' + colour.toString(16).toUpperCase().padStart(8, '0');
}
function layout() {
    const w = window.Width, h = window.Height;
    const pad = 14, gap = 10;
    const cols = w >= 600 ? 3 : 2;
    const rows = 6 / cols;
    const top = 138, bottom = 26;
    const cw = Math.floor((w - 2 * pad - (cols - 1) * gap) / cols);
    const ch = Math.floor((h - top - bottom - (rows - 1) * gap) / rows);
    const swatches = colours.map((_, i) => ({x: pad + i * 31, y: 104, w: 25, h: 25}));
    const slider = {x: pad + 144, y: 109, w: w - 2 * pad - 144, h: 14};
    const backends = [
        {mode: 0, label: 'GDI+', x: pad + 71, y: 42, w: 62, h: 25},
        {mode: 1, label: 'Direct2D', x: pad + 139, y: 42, w: 83, h: 25}
    ];
    return {w, h, pad, gap, cols, top, cw, ch, swatches, slider, backends,
        valid: w >= 330 && ch >= 84};
}
function drawCard(gr, x, y, w, h, heading, description, bitmap, showShadow = false) {
    rect(gr, x, y, w, h, theme.border);
    rect(gr, x + 1, y + 1, w - 2, h - 2, theme.card);
    text(gr, heading, labelFont, theme.text, x + 9, y + 4, w - 18, 22);
    text(gr, description, smallFont, theme.muted, x + 9, y + 25, w - 18, 16);
    const ax = x + 7, ay = y + 44, aw = w - 14, ah = h - 51;
    if (showShadow) rect(gr, ax, ay, aw, ah, theme.shadowBG);
    else checker(gr, ax, ay, aw, ah);
    const size = Math.min(aw, ah, SIZE);
    const ix = ax + Math.floor((aw - size) / 2);
    const iy = ay + Math.floor((ah - size) / 2);
    if (showShadow) image(gr, shadow, ix + Math.round(size * 0.035), iy + Math.round(size * 0.05), size);
    image(gr, bitmap, ix, iy, size);
}

function on_paint(gr) {
    if (switchingBackend || !titleFont) return;
    const l = layout();
    if (!l.w || !l.h) return;
    rect(gr, 0, 0, l.w, l.h, theme.bg);
    if (!supported) {
        text(gr, 'CreateShapeMask is not available in this build.', labelFont, theme.text, 8, 8, l.w - 16, l.h - 16, centre);
        return;
    }
    if (!l.valid) {
        text(gr, 'Enlarge the panel to view the sample.', labelFont, theme.text, 8, 8, l.w - 16, l.h - 16, centre);
        return;
    }
    text(gr, 'CreateShapeMask', titleFont, theme.text, l.pad, 9, l.w - 2 * l.pad, 28);
    text(gr, 'Backend', smallFont, theme.muted, l.pad, 42, 65, 25);
    for (const button of l.backends) {
        const active = button.mode === drawMode;
        rect(gr, button.x, button.y, button.w, button.h, active ? theme.text : theme.border);
        if (!active) rect(gr, button.x + 1, button.y + 1, button.w - 2, button.h - 2, theme.card);
        text(gr, button.label, smallFont, active ? theme.card : theme.text,
            button.x, button.y, button.w, button.h, centre);
    }
    if (l.w >= 520) {
        text(gr, 'One colour, original alpha channel', smallFont, theme.muted,
            l.pad + 232, 42, l.w - 2 * l.pad - 232, 25);
    }
    text(gr, 'Mask colour', smallFont, theme.muted, l.pad, 87, 135, 16);
    for (let i = 0; i < l.swatches.length; ++i) {
        const s = l.swatches[i];
        rect(gr, s.x, s.y, s.w, s.h, i === colourIndex ? theme.text : theme.border);
        rect(gr, s.x + 3, s.y + 3, s.w - 6, s.h - 6, colours[i]);
    }
    const slider = l.slider;
    text(gr, 'Opacity: ' + Math.round(opacity * 100 / 255) + '%', smallFont, theme.muted, slider.x, 87, slider.w, 18);
    rect(gr, slider.x, slider.y, slider.w, slider.h, theme.checkerB);
    rect(gr, slider.x, slider.y, slider.w * opacity / 255, slider.h, colours[colourIndex]);
    const thumb = slider.x + (slider.w - 4) * opacity / 255;
    rect(gr, thumb, slider.y - 3, 4, slider.h + 6, theme.text);

    const cards = [
        ['Original', 'Gradient and partial alpha', source],
        ['Black mask', 'CreateShapeMask()', black],
        ['White mask', '0xFFFFFFFF', white],
        ['Colour mask', hex(colours[colourIndex]), tint],
        ['Opacity mask', hex(withAlpha(colours[colourIndex], opacity)), faded],
        ['Shaped shadow', 'Mask + StackBlur(14)', source, true]
    ];
    for (let i = 0; i < cards.length; ++i) {
        const x = l.pad + (i % l.cols) * (l.cw + l.gap);
        const y = l.top + Math.floor(i / l.cols) * (l.ch + l.gap);
        drawCard(gr, x, y, l.cw, l.ch, ...cards[i]);
    }
    text(gr, backendNotice || 'Switch backend, colour or opacity. All masks are cached.', smallFont, theme.muted,
        l.pad, l.h - 23, l.w - 2 * l.pad, 19);
}

function on_mouse_lbtn_up(x, y) {
    if (switchingBackend || !supported) return;
    const l = layout();
    if (!l.valid) return;
    for (const button of l.backends) {
        if (x >= button.x && x < button.x + button.w && y >= button.y && y < button.y + button.h) {
            setDrawMode(button.mode);
            return;
        }
    }
    for (let i = 0; i < l.swatches.length; ++i) {
        const s = l.swatches[i];
        if (x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h) {
            if (colourIndex !== i) {
                colourIndex = i;
                updateMasks(true);
                window.Repaint();
            }
            return;
        }
    }
    const s = l.slider;
    if (x >= s.x && x <= s.x + s.w && y >= s.y - 5 && y <= s.y + s.h + 5) {
        const next = Math.round(clamp((x - s.x) / s.w, 0, 1) * 255);
        if (next !== opacity) {
            opacity = next;
            updateMasks(false);
            window.Repaint();
        }
    }
}
