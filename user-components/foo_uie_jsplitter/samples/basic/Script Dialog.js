// JSplitter sample: Script Dialog
// Open a native settings window, apply changes without closing it,
// and return the final settings when OK is pressed.
"use strict";

window.DefinePanel("Script Dialog");
window.DrawMode = 0; // GDI

const scale = window.DPI / 96;
const px = n => Math.round(n * scale);
const center = (1 << 28) | (1 << 24);
const settingsButton = { x: 12, y: 116, w: 100, h: 32 };
const defaults = { size: 22, accent: 0, showDetails: true };
const accents = [0xffca9133, 0xff4385cf, 0xff329b78, 0xffaf68b8];
const palette = window.IsDark
    ? { bg: 0xff181b20, surface: 0xff242930, text: 0xfff1f3f5, muted: 0xffb0b7c0 }
    : { bg: 0xffeff1f4, surface: 0xffffffff, text: 0xff252930, muted: 0xff535d68 };
const font = gdi.Font("Segoe UI", px(13), 0);
let settings = { ...defaults };
let previewFont = gdi.Font("Segoe UI", px(settings.size), 1);
let active = null;
let status = "Open Settings to edit the preview.";
let hover = false;

function applySettings(value) {
    settings = { ...value };
    previewFont = gdi.Font("Segoe UI", px(settings.size), 1);
    window.Repaint();
}

function openSettings() {
    if (active) return;
    try {
        const dialog = utils.ShowScriptDialog(
            { file: "script_dialog/Settings.js" },
            "Preview settings", px(400), px(290),
            { settings, defaults }
        );
        active = dialog;
        status = "Settings open. Apply updates this panel immediately.";
        dialog.onmessage = event => {
            const message = event.data;
            if (message.type === "apply") {
                applySettings(message.settings);
                status = "Preview updated while the dialog is open.";
                // The window may have closed after sending Apply. The change
                // is still applied; a closing endpoint cannot receive an acknowledgment.
                try { dialog.postMessage({ type: "applied" }); } catch (e) { /* Child is closing. */ }
            }
        };
        dialog.closed.then(result => {
            active = null;
            if (result !== undefined) {
                applySettings(result);
                status = "OK: final settings accepted.";
            } else {
                // Cancel discards unsubmitted edits, not previous Apply operations.
                status = "Closed. Previously applied settings remain in effect.";
            }
            window.Repaint();
        }, error => {
            active = null;
            status = String(error);
            window.Repaint();
        });
    } catch (error) {
        status = String(error);
    }
    window.Repaint();
}

function on_paint(gr) {
    const w = window.Width, h = window.Height;
    if (w <= 0 || h <= 0) return;
    gr.FillSolidRect(0, 0, w, h, palette.bg);
    const margin = px(12), contentW = Math.max(1, w - margin * 2);
    gr.FillSolidRect(margin, margin, contentW, px(92), palette.surface);
    gr.FillSolidRect(margin, margin, px(4), px(92), accents[settings.accent]);
    gr.DrawString("Preview", previewFont, palette.text, px(24), px(21), Math.max(1, w - px(48)), px(40));
    if (settings.showDetails)
        gr.DrawString("Size: " + settings.size + "   |   Accent " + (settings.accent + 1), font,
            palette.muted, px(24), px(65), Math.max(1, w - px(48)), px(24));
    const b = settingsButton;
    gr.FillSolidRect(px(b.x), px(b.y), px(b.w), px(b.h), hover && !active ? accents[settings.accent] : palette.surface);
    gr.DrawString("Settings...", font, palette.text, px(b.x), px(b.y), px(b.w), px(b.h), center);
    gr.DrawString(status, font, palette.muted, margin, px(158), contentW, Math.max(1, h - px(158)));
}

function overButton(x, y) {
    const b = settingsButton;
    return x >= px(b.x) && x < px(b.x + b.w) && y >= px(b.y) && y < px(b.y + b.h);
}

function on_mouse_move(x, y) {
    const next = overButton(x, y);
    if (next !== hover) { hover = next; window.Repaint(); }
}
function on_mouse_leave() { hover = false; window.Repaint(); }
function on_mouse_lbtn_up(x, y) { if (overButton(x, y)) openSettings(); }
function on_size() { window.Repaint(); }
