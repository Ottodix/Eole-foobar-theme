// Child script for the Script Dialog sample.
// It is instantiated by ShowScriptDialog, not loaded as a standalone panel.
"use strict";

window.DefinePanel("Preview settings");
window.DrawMode = 0; // GDI

const dialog = window.Dialog;
if (!dialog) throw new Error("Open this script using the Script Dialog sample.");

const scale = window.DPI / 96;
const px = n => Math.round(n * scale);
const middle = 1 << 24;
const center = (1 << 28) | middle;
const defaults = dialog.data.defaults;
let draft = { ...dialog.data.settings };
const accents = [0xffca9133, 0xff4385cf, 0xff329b78, 0xffaf68b8];
const p = window.IsDark
    ? { bg: 0xff181b20, surface: 0xff292e35, text: 0xfff1f3f5, muted: 0xffb0b7c0, edge: 0xff565e69, hover: 0xff3d4651 }
    : { bg: 0xffeff1f4, surface: 0xffffffff, text: 0xff252930, muted: 0xff535d68, edge: 0xffb2bac5, hover: 0xffdce4ed };
const font = gdi.Font("Segoe UI", px(13), 0);
const titleFont = gdi.Font("Segoe UI", px(16), 1);
let status = "Edit the settings, then press Apply or OK.";
let hovered = "";
let awaitingApply = false;

function change() {
    status = "Unapplied changes.";
    window.Repaint();
}

function apply() {
    if (awaitingApply) return;
    try {
        awaitingApply = true;
        dialog.postMessage({ type: "apply", settings: draft });
        status = "Applying...";
    } catch (error) {
        awaitingApply = false;
        status = String(error);
    }
    window.Repaint();
}

function reset() { draft = { ...defaults }; change(); }
function toggleDetails() { draft.showDetails = !draft.showDetails; change(); }
function accept() { dialog.close(draft); }
function cancel() { dialog.close(); }

dialog.onmessage = event => {
    if (event.data.type === "applied") {
        awaitingApply = false;
        status = "Applied to the calling panel.";
        window.Repaint();
    }
};

const controls = [
    { id: "minus", label: "-", x: 218, y: 52, w: 34, h: 30, action: () => { draft.size = Math.max(12, draft.size - 2); change(); } },
    { id: "plus", label: "+", x: 350, y: 52, w: 34, h: 30, action: () => { draft.size = Math.min(32, draft.size + 2); change(); } },
    ...accents.map((colour, index) => ({ id: "accent" + index, colour, index, x: 218 + index * 43, y: 96, w: 37, h: 30,
        action: () => { draft.accent = index; change(); } })),
    { id: "details", x: 16, y: 144, w: 368, h: 30, action: toggleDetails },
    { id: "reset", label: "Reset", x: 16, y: 238, w: 78, h: 34, action: reset },
    { id: "apply", label: "Apply", x: 142, y: 238, w: 78, h: 34, action: apply },
    { id: "ok", label: "OK", x: 224, y: 238, w: 78, h: 34, action: accept },
    { id: "cancel", label: "Cancel", x: 306, y: 238, w: 78, h: 34, action: cancel }
];

function hit(x, y) {
    return controls.find(c => x >= px(c.x) && x < px(c.x + c.w) && y >= px(c.y) && y < px(c.y + c.h));
}

function fill(gr, x, y, w, h, colour) {
    gr.FillSolidRect(px(x), px(y), px(w), px(h), colour);
}

function text(gr, value, x, y, w, h, colour = p.text, f = font, flags = middle) {
    gr.DrawString(value, f, colour, px(x), px(y), px(w), px(h), flags);
}

function on_paint(gr) {
    if (window.Width <= 0 || window.Height <= 0) return;
    gr.FillSolidRect(0, 0, window.Width, window.Height, p.bg);
    text(gr, "Preview appearance", 16, 14, 220, 30, p.text, titleFont);
    text(gr, "Right-click for menu", 238, 14, 146, 30, p.muted, font, (2 << 28) | middle);
    text(gr, "Text size", 16, 52, 180, 30);
    text(gr, String(draft.size), 252, 52, 98, 30, p.text, font, center);
    text(gr, "Accent colour", 16, 96, 180, 30);
    fill(gr, 16, 190, 368, 1, p.edge);
    text(gr, status, 16, 200, 368, 32, p.muted);
    for (const c of controls) {
        if (c.id === "details") {
            fill(gr, 16, 150, 18, 18, p.edge);
            fill(gr, 17, 151, 16, 16, draft.showDetails ? accents[draft.accent] : p.surface);
            if (draft.showDetails) {
                // A single antialiased polygon keeps the check mark clean at any DPI.
                gr.SetSmoothingMode(4); // AntiAlias
                gr.FillPolygon(0xffffffff, 0, [
                    18.5, 158.5, 20, 157, 23, 160,
                    28.5, 154.5, 30, 156, 23, 163
                ].map(coordinate => coordinate * scale));
                gr.SetSmoothingMode(0); // Default
            }
            text(gr, "Show details", 42, 144, 320, 30);
            continue;
        }
        const selected = c.colour !== undefined && c.index === draft.accent;
        fill(gr, c.x, c.y, c.w, c.h, selected ? p.text : p.edge);
        fill(gr, c.x + 1, c.y + 1, c.w - 2, c.h - 2, c.colour !== undefined ? c.colour : hovered === c.id ? p.hover : p.surface);
        if (c.label) text(gr, c.label, c.x, c.y, c.w, c.h,
            awaitingApply && c.id === "apply" ? p.muted : p.text, font, center);
    }
}

function on_mouse_move(x, y) {
    const c = hit(x, y), next = c ? c.id : "";
    if (hovered !== next) { hovered = next; window.Repaint(); }
}
function on_mouse_leave() { hovered = ""; window.Repaint(); }
function on_mouse_lbtn_up(x, y) {
    const c = hit(x, y);
    if (c && (!awaitingApply || c.id === "cancel" || c.id === "ok")) c.action();
}
// Script-owned native context menu; independent of the panel configuration menu.
function on_mouse_rbtn_up(x, y) {
    const menu = window.CreatePopupMenu();
    const flags = awaitingApply ? 1 : 0; // MF_GRAYED / MF_STRING
    menu.AppendMenuItem(flags, 1, "Show details");
    menu.CheckMenuItem(1, draft.showDetails);
    menu.AppendMenuItem(flags, 2, "Reset to defaults");
    menu.AppendMenuSeparator();
    menu.AppendMenuItem(flags, 3, "Apply");
    const id = menu.TrackPopupMenu(x, y);
    console.log("Script Dialog: TrackPopupMenu returned " + id);
    if (!awaitingApply) {
        switch (id) {
            case 1: toggleDetails(); break;
            case 2: reset(); break;
            case 3: apply(); break;
        }
    }
    return true; // Suppress the standard panel menu.
}

function on_key_down(vkey) {
    if (vkey === 0x1b) cancel();  // Escape: decided by the script.
    if (vkey === 0x0d) accept();  // Enter: decided by the script.
}
function on_size() { window.Repaint(); }
