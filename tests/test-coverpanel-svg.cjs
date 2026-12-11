const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'themes/eole/js/WSHcoverpanel.js'), 'utf8');
const state = fs.readFileSync(path.join(root, 'themes/eole/js/JSstate.js'), 'utf8');
const sizes = { pause_img: 32, mini_pause_img: 32, mini_mini_pause_img: 25, random_img: 48, random_img_mini: 48 };
function method(text, name) {
    const match = text.match(new RegExp('^function ' + name + '\\([^]*?^\\}', 'm'));
    assert.ok(match, 'Missing production method: ' + name);
    return match[0];
}
function run(text, dark, initialMode) {
    let loads = 0, pauses = 0, randoms = 0, paints = 0;
    const draws = [], loaded = [];
    const host = vm.createContext({
        images: {}, buttons: {},
        ww: 300, wh: 180, global_vertical_fix: 0, Pause_width: 34,
        border_top: 1, border_right: 1, border_bottom: 0,
        animationTimer: false, cur_btn: null, g_down: false, g_dble_click: false,
        Randomsetfocus: false, ButtonStates: { normal: 0, hover: 1, down: 2, hide: 3 },
        properties: { showVisualization: 0, random_function: 'default', maindarklayout: dark,
            minidarklayout: dark, library_dark_theme: dark, minimode_dark_theme: dark, forcedarklayout: false },
        interface_scaling_mode: { value: initialMode, getValue() { return this.value; } },
        layout_state: { value: 0, isEqual(n) { return this.value === n; } },
        main_panel_state: { value: 0 }, mini_controlbar: { value: false, isActive() { return this.value; } },
        globalProperties: { colorsMainPanel: 0 }, colors: {},
        window: { DPI: 192, Repaint() {}, NotifyOthers() {} },
        fb: { IsPlaying: true, IsPaused: true, Pause() { pauses++; }, GetNowPlaying() { return {}; } },
        theme_img_path: path.join(root, 'themes/eole/img'),
        gdi: {
            Image(filename) {
                const data = fs.readFileSync(filename.replace(/\\/g, path.sep)); loads++;
                return { Width: data.readUInt32BE(16), Height: data.readUInt32BE(20), filename };
            },
            LoadSVG(filename, size) {
                assert.match(fs.readFileSync(filename.replace(/\\/g, path.sep), 'utf8'), /<svg\b/);
                assert.ok(Number.isInteger(size) && size > 0);
                const image = { Width: size, Height: size, filename, id: ++loads,
                    Resize(Width, Height) { return { Width, Height, filename }; } };
                loaded.push(image); return image;
            }
        },
        oImageCache: function () {}, oGenreCache: function () {}, oCursor: function () {},
        oTooltip: function () { this.Deactivate = () => {}; },
        oCover: function () { Object.assign(this, { draw() {}, isSetArtwork: () => true, getArtwork() {}, reset() {} }); },
        get_colors() {}, setTooltipDoubleClicText() {}, play_random(value) { assert.equal(value, 'default'); randoms++; }
    });
    const scaling = state.match(/^var EoleScaling = \{[^]*?^\};/m);
    assert.ok(scaling); vm.runInContext(scaling[0], host);
    const start = text.indexOf('function coverPx('), end = text.indexOf('var current_played_track', start);
    assert.ok(start >= 0 && end > start); vm.runInContext(text.slice(start, end), host);
    const methods = ['get_images', 'setButtons', 'adaptButtons',
        'positionButtons', 'resetAnimation', 'calculate_visu_margin_left', 'SimpleButton', 'drawAllButtons',
        'chooseButton', 'on_paint', 'on_mouse_lbtn_down', 'on_mouse_lbtn_up', 'on_layout_change', 'on_notify_data', 'on_init'];
    for (const name of methods) {
        vm.runInContext(method(text, name), host);
    }
    host.on_init();
    const handlers = Object.fromEntries(Object.entries(host.buttons).map(([name, b]) => [name, [b.fonClick, b.fonDbleClick]]));
    function checkButtons() {
        const mini = host.layout_state.value === 1;
        const pauseKey = mini ? 'mini_mini_pause_img' : host.mini_controlbar.value ? 'mini_pause_img' : 'pause_img';
        for (const [name, key] of [['Pause', pauseKey], ['Random', mini ? 'random_img_mini' : 'random_img']]) {
            const button = host.buttons[name], image = host.images[key];
            assert.ok(image, key + ': missing active SVG');
            assert.equal(image.Width, host.EoleScaling.scale(sizes[key]), key + ': stale/double-scaled raster');
            assert.equal(button.N_img, image, name + ': Normal image not refreshed');
            assert.equal(button.H_img, image, name + ': Hover image not refreshed');
            assert.equal(button.D_img, image, name + ': Down image not refreshed');
            assert.deepEqual([button.w, button.h, button.x, button.y],
                [image.Width, image.Height, Math.round((300 - image.Width) / 2), Math.round((180 - image.Height) / 2)],
                name + ': geometry not refreshed');
            assert.deepEqual([button.fonClick, button.fonDbleClick], handlers[name], name + ': handlers changed');
        }
    }
    function check() {
        for (const [key, logical] of Object.entries(sizes)) {
            assert.ok(host.images[key], key + ': missing active SVG');
            assert.equal(host.images[key].Width, host.EoleScaling.scale(logical), key + ': stale/double-scaled raster');
            assert.equal(host.images[key].Height, host.images[key].Width);
            assert.ok(loaded.includes(host.images[key]));
        }
        for (const [layout, compact, pauseKey, randomKey] of [[0, false, 'pause_img', 'random_img'],
            [0, true, 'mini_pause_img', 'random_img'], [1, false, 'mini_mini_pause_img', 'random_img_mini']]) {
            host.layout_state.value = layout; host.mini_controlbar.value = compact;
            host.adaptButtons(); host.positionButtons();
            checkButtons();
            const beforePaint = loads;
            for (const [name, key] of [['Pause', pauseKey], ['Random', randomKey]]) {
                const button = host.buttons[name], image = host.images[key];
                host.Randomsetfocus = name === 'Random'; host.fb.IsPaused = name === 'Pause';
                assert.equal(host.chooseButton(button.x, button.y), button);
                assert.equal(button.containXY(button.x + button.w, button.y), false);
                for (const buttonState of [0, 1, 2]) {
                    button.state = buttonState; draws.length = 0;
                    host.on_paint({ FillGradRect() {}, FillSolidRect() {}, DrawImage(...args) { draws.push(args); } });
                    assert.equal(draws.length, 1, 'Current paint must draw one visible button');
                    assert.equal(draws[0][0], image); assert.deepEqual(draws[0].slice(1, 5), [button.x, button.y, button.w, button.h]);
                    paints++;
                }
                const oldPauses = pauses, oldRandoms = randoms;
                host.on_mouse_lbtn_down(button.x, button.y); host.on_mouse_lbtn_up(button.x, button.y);
                assert.equal(pauses - oldPauses, name === 'Pause' ? 1 : 0, 'Pause click: expected new event');
                assert.equal(randoms - oldRandoms, name === 'Random' ? 1 : 0, 'Random click: expected new event');
            }
            assert.equal(loads, beforePaint, 'Paint and button events must not load resources');
        }
    }
    checkButtons(); check();
    for (const mode of [0, 1, 3, 5, 0, 1, 1, 5, 3, 1, 0]) {
        const previousFactor = host.EoleScaling.getFactor(), previousLoads = loads;
        const previousImages = Object.values(sizes).map((_, i) => host.images[Object.keys(sizes)[i]]);
        host.on_notify_data('interface_scaling_mode', mode);
        const changed = previousFactor !== host.EoleScaling.getFactor();
        // Inspect the handler result before check() arranges other layout scenarios.
        checkButtons();
        assert.equal(loads - previousLoads, changed ? 9 : 0, 'One existing resource rebuild per factor change');
        for (let i = 0; i < previousImages.length; i++) {
            assert.equal(host.images[Object.keys(sizes)[i]] === previousImages[i], !changed);
            if (changed) assert.ok(!Object.values(host.buttons).some(b => [b.N_img, b.H_img, b.D_img].includes(previousImages[i])));
        }
        check();
    }
    const themeLoads = loads, themeImages = { ...host.images };
    const themeGeometry = Object.values(host.buttons).map(b => [b.x, b.y, b.w, b.h]);
    host.properties.maindarklayout = host.properties.library_dark_theme = !dark;
    host.properties.minidarklayout = host.properties.minimode_dark_theme = !dark;
    host.on_layout_change();
    assert.equal(loads - themeLoads, 9, 'Theme change must load new resources');
    assert.equal(host.properties.darklayout, !dark, 'Incorrect Light/Dark selection');
    for (const [key, image] of Object.entries(themeImages)) assert.notEqual(host.images[key], image, key + ': theme object not replaced');
    for (const key of ['nothing_played', 'nothing_played_mini', 'nothing_played_compact', 'nothing_played_supercompact']) {
        const filename = host.images[key].filename.replace(/\\/g, path.sep);
        assert.equal(path.basename(path.dirname(filename)), !dark ? 'controls_Dark' : 'controls_Light');
    }
    assert.deepEqual(Object.values(host.buttons).map(b => [b.x, b.y, b.w, b.h]), themeGeometry);
    checkButtons(); check();
    return paints;
}
let paints = 0;
for (const dark of [false, true]) for (const mode of [0, 1, 3, 5]) paints += run(source, dark, mode);
// Reintroduce the original cache-before-load bug in memory; no historical Git SHA dependency.
const old = source.replace('var coverButtonFactor = null;', `var coverButtonSources = {};
var coverButtonFactor = null;
function scaleCoverButton(image) {
    if (!image || EoleScaling.getFactor() === 1) return image;
    var w = coverPx(image.Width), h = coverPx(image.Height);
    return isFinite(w) && isFinite(h) && w > 0 && h > 0 ? image.Resize(Math.round(w), Math.round(h), 2) : image;
}`)
    .replace('        get_images();',
        '        Object.keys(coverButtonSources).forEach(function(key) { images[key] = scaleCoverButton(coverButtonSources[key]); });\n        coverButtonFactor = EoleScaling.getFactor();')
    .replace(/(\s*images.pause_img = gdi.LoadSVG)/, '\n    Object.keys(' + JSON.stringify(sizes) + ').forEach(function(key) { coverButtonSources[key] = images[key]; images[key] = scaleCoverButton(images[key]); });\n$1');
assert.notEqual(old, source);
const refresh = method(source, 'refreshCoverScale'), theme = method(source, 'on_layout_change');
const paint = method(source, 'on_paint'), buttons = method(source, 'setButtons');
const mutations = [
    ['scale adaptButtons', source.replace(refresh, refresh.replace('    adaptButtons();', '')), /Normal image not refreshed/],
    ['scale positionButtons', source.replace(refresh, refresh.replace('    positionButtons();', '')), /geometry not refreshed/],
    ['theme get_images', source.replace(theme, theme.replace('\tget_images();', '')), /Theme change must load new resources/],
    ['old PNG cache', old, /missing active SVG|stale\/double-scaled raster/],
    ['paint resource load', source.replace(paint, paint.replace('function on_paint(gr) {',
        'function on_paint(gr) {\n gdi.LoadSVG(theme_img_path + "\\\\controls_Dark\\\\pause_btn.svg", EoleScaling.scale(32));')), /Paint and button events must not load resources/],
    ['Pause click', source.replace(buttons, buttons.replace('if(fb.IsPaused) fb.Pause();', 'if(fb.IsPaused) {}')), /Pause click: expected new event/]
];
for (const [name, mutated, reason] of mutations) {
    assert.notEqual(mutated, source, name + ': mutation not applied');
    for (const dark of [false, true]) assert.throws(() => run(mutated, dark, 0), reason, name + ': regression missed');
    console.log('PASS: independent mutation rejected in Light/Dark: ' + name);
}
console.log(`PASS: 8 initial theme/scale cases, ${paints} actual Coverpanel paints, direct scale/theme checks, geometry/clicks and six independent mutations`);
