// JSplitter sample: Network
// Inspect HTTP response headers, download a file and cancel an active operation.
// No requests are made until a button is clicked. To test cancellation, choose
// a URL for a sufficiently large file or a slow server. No local server is needed.
"use strict";

window.DefinePanel("Network");
window.DrawMode = 0; // GDI

const px = n => Math.round(n * window.DPI / 96);
const font = gdi.Font("Segoe UI", px(13), 0);
const titleFont = gdi.Font("Segoe UI", px(17), 1);
const textFlags = 0x0004 | 0x0020 | 0x8000; // VCenter | SingleLine | EndEllipsis
const buttonFlags = textFlags | 0x0001; // Center

let url = "https://www.rfc-editor.org/rfc/rfc9110.txt";
let task = null;
let progress = null;
let speed = null;
let status = "Inspect the URL or download a file.";
let detail = "Choose a larger file to try cancellation.";
let saved = false;

function formatBytes(bytes) {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
    if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
    return `${bytes} B`;
}

function editUrl() {
    try {
        const value = utils.InputBox(0, "Enter an HTTP or HTTPS URL:", "Network", url, true).trim();
        if (!value) return;
        url = value;
        progress = null;
        speed = null;
        saved = false;
        status = "Ready";
        detail = "Inspect the URL or download a file.";
        window.Repaint();
    } catch (e) {
        // The input dialog was cancelled.
    }
}

async function start(download) {
    if (task) return;

    try {
        const path = download ? utils.FilePicker("Save download", fb.ProfilePath + "network-download.bin",
            "All files (*.*)|*.*", 1) : "";
        if (download && !path) return;

        progress = null;
        speed = null;
        saved = false;
        status = download ? "Downloading..." : "Requesting headers...";
        detail = "";
        const started = performance.now();
        let sampledAt = started, sampledBytes = 0;
        const options = {
            OnProgress: p => {
                progress = p;
                if (download) {
                    const now = performance.now();
                    const elapsed = now - sampledAt;
                    if (p.Downloaded < sampledBytes) {
                        // The transfer counters may reset after a redirect.
                        sampledAt = now;
                        sampledBytes = p.Downloaded;
                        speed = null;
                    } else if (elapsed >= 500) {
                        speed = (p.Downloaded - sampledBytes) * 1000 / elapsed;
                        sampledAt = now;
                        sampledBytes = p.Downloaded;
                    }
                }
                window.Repaint();
            }
        };
        task = download ? http.DownloadAsync(url, path, options)
                        : http.RequestAsync(url, { ...options, Method: "HEAD" });
        window.Repaint();

        // Each operation has its own Promise: no global callback or task ID.
        const response = await task.Result;
        console.log(`[Network] HTTP ${response.Status} ${response.Url}`);
        if (download) {
            saved = true;
            const elapsed = performance.now() - started;
            speed = progress && elapsed > 0 ? progress.Downloaded * 1000 / elapsed : null;
            status = `Saved (HTTP ${response.Status})`;
            detail = response.Path;
        } else {
            status = `HTTP ${response.Status}`;
            const type = response.Headers["content-type"]?.join(", ") || "Unknown type";
            const length = response.Headers["content-length"]?.[0];
            detail = `${type} | ${length === undefined ? "Unknown size" : length + " bytes"}`;
            console.log(JSON.stringify(response.Headers, null, 2));
        }
    } catch (e) {
        speed = null;
        status = e.name === "AbortError" ? "Cancelled" : `${e.name}: ${e.message}`;
        detail = e.name === "AbortError" ? "The previous destination file, if any, is unchanged." : "";
        console.log(`[Network] ${e.name}: ${e.message}`);
    } finally {
        task = null;
        window.Repaint();
    }
}

function abort() {
    // Abort() requests cancellation; Result is still the completion notification.
    if (task.Abort()) status = "Cancelling...";
    else if (task.State !== "aborting") status = "Finishing...";
    window.Repaint();
}

function buttons() {
    const margin = px(12), gap = px(6);
    const width = Math.floor((window.Width - 2 * margin - 2 * gap) / 3);
    if (width <= 0) return [];
    return ["URL...", "Inspect (HEAD)", task ? "Abort" : "Download..."].map((label, i) => ({
        label, x: margin + i * (width + gap), y: px(64), w: width, h: px(30),
        enabled: !task || i === 2
    }));
}

function on_paint(gr) {
    const w = window.Width, h = window.Height;
    if (w <= 0 || h <= 0) return;
    const colors = window.IsDark
        ? { bg: 0xff181b20, surface: 0xff303640, text: 0xfff1f3f5, muted: 0xffa0a8b2, accent: 0xff4385cf }
        : { bg: 0xffeff1f4, surface: 0xffdce1e7, text: 0xff252930, muted: 0xff626c78, accent: 0xff3276bd };
    gr.FillSolidRect(0, 0, w, h, colors.bg);
    const x = px(12), contentW = w - x * 2;
    if (contentW <= 0) return;
    gr.GdiDrawText("Network", titleFont, colors.text, x, px(8), contentW, px(26), textFlags);
    gr.GdiDrawText(url, font, colors.muted, x, px(36), contentW, px(22), textFlags);

    for (const b of buttons()) {
        gr.FillSolidRect(b.x, b.y, b.w, b.h, colors.surface);
        gr.GdiDrawText(b.label, font, b.enabled ? colors.text : colors.muted,
            b.x, b.y, b.w, b.h, buttonFlags);
    }

    const known = progress && progress.DownloadTotal > 0;
    const fraction = saved ? 1 : known ? Math.min(1, progress.Downloaded / progress.DownloadTotal) : 0;
    gr.FillSolidRect(x, px(108), contentW, px(6), colors.surface);
    if (fraction > 0) gr.FillSolidRect(x, px(108), Math.round(contentW * fraction), px(6), colors.accent);
    let transfer = progress ? formatBytes(progress.Downloaded) + (known
        ? ` / ${formatBytes(progress.DownloadTotal)} (${Math.floor(fraction * 100)}%)`
        : " received (total unknown)") : "";
    if (speed !== null) transfer += ` | ${formatBytes(Math.round(speed))}/s${saved ? " avg" : ""}`;
    gr.GdiDrawText(transfer, font, colors.muted, x, px(118), contentW, px(22), textFlags);
    gr.GdiDrawText(status, font, colors.text, x, px(143), contentW, px(24), textFlags);
    gr.GdiDrawText(detail, font, colors.muted, x, px(169), contentW, px(22), textFlags);
}

function on_mouse_lbtn_up(x, y) {
    const index = buttons().findIndex(b => b.enabled && x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
    if (index === 0) editUrl();
    else if (index === 1) start(false);
    else if (index === 2) {
        if (task) abort();
        else start(true);
    }
}

function on_size() { window.Repaint(); }
function on_colours_changed() { window.Repaint(); }
