include('docs/Flags.js');
// MilkDrop 0101 uses the same preset factory as the collection browser.
const TARGET_FPS = 60;
window.DrawMode = 1;

const scriptPath = window.ScriptInfo && window.ScriptInfo.Path;
const scriptDir = scriptPath
    ? scriptPath.replace(/[^\\/]+$/, '')
    : fb.ComponentPath.replace(/[\\/]+$/, '') + '\\samples\\vis\\';
const presetDir = scriptDir + 'MilkDrop\\';
var MilkDropPresets = Object.create(null);
include(presetDir + '0101.js');

const preset = MilkDropPresets['0101'](TARGET_FPS);
vis.UpdateIntervalMs = preset.updateIntervalMs;
let visual = null;
let timer = null;
let disposed = false;

function on_visibility_changed() {
    if (timer !== null) clearInterval(timer);
    timer = null;
    if (!visual) return;
    visual.Active = window.IsVisible;
    if (window.IsVisible) {
        timer = setInterval(() => window.Repaint(), 1000 / TARGET_FPS);
        window.Repaint();
    }
}

function on_script_unload() {
    disposed = true;
    if (timer !== null) clearInterval(timer);
    if (visual) visual.Active = false;
}

function on_paint(gr) {
    const w = window.Width, h = window.Height;
    if (w < 1 || h < 1) return;
    gr.FillSolidRect(0, 0, w, h, 0xff000000);
    if (visual) visual.Draw(gr, 0, 0, w, h);
}

vis.CreateAsync(preset.sourceId, {...preset.source, active: false}, preset.renderer)
    .then(value => {
        if (disposed) return;
        visual = value;
        on_visibility_changed();
    })
    .catch(error => console.log('MilkDrop 0101 ' + error));
