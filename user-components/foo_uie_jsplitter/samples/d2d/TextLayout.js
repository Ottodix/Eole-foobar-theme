"use strict";

// TextLayout demo: one native layout, live formatting and hit-test geometry.
// The blue selection is NOT editable text: it visualizes HitTestTextRange().
window.DrawMode = 1;

const BG = 0xFF171B24;
const TEXT = 0xFFF0F2F6;
const MUTED = 0xFFADB9CA;
const ACCENT = 0xFF8BC4FF;
const BUTTON = 0xFF252E3D;
const BUTTON_BORDER = 0xFF485970;
const SELECTED = 0x994F85D4;
const CARET = 0xFFFFC86A;
const MARGIN = 20;
const FOOTER_HEIGHT = 70;

const font = d2d.Font("Segoe UI", 16, 0);
const titleFont = d2d.Font("Segoe UI", 17, 1);
const uiFont = d2d.Font("Segoe UI", 12, 0);

const text =
    "Drag over these words: the blue rectangles come from HitTestTextRange(). " +
    "Click once to see a caret position from HitTestTextPosition(). " +
    "Nothing here is editable.\n\n" +
    "This text uses one reusable DirectWrite layout. Resize the panel: " +
    "its MaxWidth changes without creating a new object.\n\n" +
    "Switch wrapping, alignment and line spacing with the controls above " +
    "(or the W, A and L keys). Their current values stay visible on the buttons.";

// Create once. Keep the native layout alive across on_paint calls.
const layout = d2d.TextLayout(text, font, 400, 4096);
const alignments = [
    { value: 0, label: "Left" },
    { value: 2, label: "Center" },
    { value: 1, label: "Right" }
];

let ww = 400;
let wh = 320;
let anchor = 0;
let caret = 0;
let dragging = false;
let selectionRects = [];
let caretMetrics = null;
let textMetrics = null;
let alignmentIndex = 0;
let looseSpacing = false;

function controls() {
    const inner = Math.max(0, ww - 2 * MARGIN);
    const gap = 8;
    const narrow = ww < 440;
    if (narrow) {
        const half = Math.max(0, (inner - gap) / 2);
        return [
            { id: "wrap", x: MARGIN, y: 66, w: half, h: 30 },
            { id: "align", x: MARGIN + half + gap, y: 66, w: half, h: 30 },
            { id: "spacing", x: MARGIN, y: 102, w: inner, h: 30 }
        ];
    }
    const width = Math.max(0, (inner - 2 * gap) / 3);
    return ["wrap", "align", "spacing"].map((id, i) => ({
        id, x: MARGIN + i * (width + gap), y: 66, w: width, h: 32
    }));
}

function bodyTop() {
    return ww < 440 ? 176 : 141;
}

function bodyBottom() {
    return Math.max(bodyTop(), wh - FOOTER_HEIGHT);
}

function controlLabel(id) {
    switch (id) {
        case "wrap": return `Wrap: ${layout.WordWrapping === 0 ? "ON" : "OFF"}  [W]`;
        case "align": return `Align: ${alignments[alignmentIndex].label}  [A]`;
        default: return `Spacing: ${looseSpacing ? "Loose" : "Default"}  [L]`;
    }
}

function refreshGeometry() {
    const start = Math.min(anchor, caret);
    const length = Math.abs(anchor - caret);
    selectionRects = length ? layout.HitTestTextRange(start, length) : [];
    caretMetrics = layout.HitTestTextPosition(caret, false);
    textMetrics = layout.GetMetrics();
}

function on_size(width, height) {
    ww = width;
    wh = height;
    layout.MaxWidth = Math.max(1, width - 2 * MARGIN);
    refreshGeometry();
}

function hitPosition(x, y) {
    const hit = layout.HitTestPoint(x - MARGIN, y - bodyTop());
    return Math.max(0, Math.min(layout.Length, hit.TextPosition + (hit.IsTrailingHit ? hit.Length : 0)));
}

function applyControl(id) {
    if (id === "wrap") {
        layout.WordWrapping = layout.WordWrapping === 0 ? 1 : 0;
    } else if (id === "align") {
        alignmentIndex = (alignmentIndex + 1) % alignments.length;
        layout.TextAlignment = alignments[alignmentIndex].value;
    } else if (id === "spacing") {
        looseSpacing = !looseSpacing;
        layout.SetLineSpacing(looseSpacing ? 1 : 0, looseSpacing ? 30 : 0, looseSpacing ? 22 : 0);
    } else {
        return;
    }
    refreshGeometry();
    window.Repaint();
}

function on_mouse_lbtn_down(x, y) {
    for (const button of controls()) {
        if (x >= button.x && x < button.x + button.w &&
            y >= button.y && y < button.y + button.h) {
            applyControl(button.id);
            return;
        }
    }
    if (x < MARGIN || x >= ww - MARGIN || y < bodyTop() || y >= bodyBottom()) return;
    anchor = caret = hitPosition(x, y);
    dragging = true;
    refreshGeometry();
    window.Repaint();
}

function on_mouse_move(x, y) {
    if (!dragging) return;
    const next = hitPosition(x, y);
    if (caret === next) return;
    caret = next;
    refreshGeometry();
    window.Repaint();
}

function on_mouse_lbtn_up() {
    dragging = false;
    window.Repaint();
}

function on_key_down(vkey) {
    if (vkey === 0x57) applyControl("wrap");       // W
    else if (vkey === 0x41) applyControl("align"); // A
    else if (vkey === 0x4C) applyControl("spacing"); // L
}

function drawControl(gr, button) {
    gr.FillSolidRect(button.x, button.y, button.w, button.h, BUTTON);
    gr.DrawRect(button.x, button.y, button.w, button.h, 1, BUTTON_BORDER);
    gr.DrawText(controlLabel(button.id), uiFont, TEXT,
        button.x + 7, button.y + 5, Math.max(0, button.w - 14), button.h - 8, 0);
}

function on_paint(gr) {
    gr.FillSolidRect(0, 0, ww, wh, BG);
    gr.DrawText("D2DTextLayout", titleFont, TEXT, MARGIN, 10, ww - 2 * MARGIN, 26, 0);
    gr.DrawText("One layout reused across paints; resize to reflow", uiFont, MUTED,
        MARGIN, 38, ww - 2 * MARGIN, 22, 0);

    for (const button of controls()) drawControl(gr, button);
    gr.DrawText("Click text: caret  |  Drag text: range rectangles (not editing)", uiFont, MUTED,
        MARGIN, bodyTop() - 30, ww - 2 * MARGIN, 24, 0);

    gr.PushClip(MARGIN, bodyTop(), Math.max(0, ww - 2 * MARGIN),
        Math.max(0, bodyBottom() - bodyTop()));
    for (const rect of selectionRects) {
        gr.FillSolidRect(MARGIN + rect.Left, bodyTop() + rect.Top,
            rect.Width, rect.Height, SELECTED);
    }
    gr.DrawTextLayout(layout, MARGIN, bodyTop(), TEXT);
    if (!dragging && anchor === caret && caretMetrics) {
        gr.DrawLine(MARGIN + caretMetrics.X, bodyTop() + caretMetrics.Y,
            MARGIN + caretMetrics.X, bodyTop() + caretMetrics.Y + caretMetrics.Height,
            1, CARET);
    }
    gr.PopClip();

    const statusY = Math.max(bodyTop(), wh - FOOTER_HEIGHT + 7);
    const length = Math.abs(anchor - caret);
    const status = length
        ? `Selected: ${length} UTF-16 units  |  ${selectionRects.length} range rectangles`
        : `Caret: offset ${caret}  |  click or drag in the paragraph`;
    gr.DrawText(status, uiFont, ACCENT, MARGIN, statusY,
        ww - 2 * MARGIN, 24, 0);
    if (textMetrics) {
        gr.DrawText(`Layout: ${textMetrics.LineCount} lines  |  ${Math.round(textMetrics.Height)} DIP high`,
            uiFont, MUTED, MARGIN, statusY + 25, ww - 2 * MARGIN, 22, 0);
    }
}

refreshGeometry();
