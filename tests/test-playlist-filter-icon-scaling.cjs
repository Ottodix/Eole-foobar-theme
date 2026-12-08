const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { inflateSync } = require('node:zlib');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, 'themes/eole/js', name), 'utf8');
function section(source, start, end) {
    const first = source.indexOf(start), last = source.indexOf(end, first);
    assert.ok(first >= 0 && last > first, start);
    return source.slice(first, last);
}
const header = read('WSHplaylistheader.js'), filter = read('WSHfilter.js');
const scaling = read('JSstate.js').match(/^var EoleScaling = \{[\s\S]*?^\};/m)[0];
const search = section(filter, 'oFilterBox = function()', 'oTagSwitcherBar = function()');
const searchImages = section(search, 'this.getImages = function()', '//this.getImages();')
    .replace('this.getImages =', 'searchImages =');
const searchDraw = section(search, 'this.draw = function(', 'this.on_mouse =')
    .replace('this.draw =', 'searchDraw =');
const noop = () => {};
const loads = [], draws = [], searchDraws = [];
const graphics = { SetSmoothingMode: noop, DrawLine: noop };
function bitmap(width, height, filename) {
    return { Width: width, Height: height, filename,
        GetGraphics: () => graphics, ReleaseGraphics: noop,
        Resize: (w, h) => bitmap(w, h, filename) };
}
// Decode the bundled 8-bit RGBA PNGs so transparent metadata cannot fake Hover.
function inkBounds(bytes, white) {
    const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
    assert.equal(bytes[24], 8);
    assert.equal(bytes[25], 6);
    assert.equal(bytes[28], 0);
    const chunks = [];
    for (let offset = 8; offset < bytes.length;) {
        const length = bytes.readUInt32BE(offset);
        if (bytes.toString('ascii', offset + 4, offset + 8) === 'IDAT')
            chunks.push(bytes.subarray(offset + 8, offset + 8 + length));
        offset += length + 12;
    }
    const raw = inflateSync(Buffer.concat(chunks)), stride = width * 4;
    let previous = Buffer.alloc(stride), offset = 0;
    const points = [];
    for (let y = 0; y < height; y++) {
        const filter = raw[offset++], row = Buffer.alloc(stride);
        assert.ok(filter >= 0 && filter <= 4);
        for (let x = 0; x < stride; x++) {
            const left = x >= 4 ? row[x - 4] : 0;
            const up = previous[x], corner = x >= 4 ? previous[x - 4] : 0;
            let predictor = 0;
            if (filter === 1) predictor = left;
            if (filter === 2) predictor = up;
            if (filter === 3) predictor = Math.floor((left + up) / 2);
            if (filter === 4) {
                const p = left + up - corner;
                const a = Math.abs(p - left), b = Math.abs(p - up), c = Math.abs(p - corner);
                predictor = a <= b && a <= c ? left : b <= c ? up : corner;
            }
            row[x] = (raw[offset++] + predictor) & 255;
        }
        for (let x = 0; x < width; x++) {
            const rgba = row.subarray(x * 4, x * 4 + 4);
            const ink = white ? rgba[0] > 200 && rgba[1] > 200 && rgba[2] > 200
                : rgba[0] < 80 && rgba[1] < 80 && rgba[2] < 80;
            if (rgba[3] > 100 && ink) points.push([x, y]);
        }
        previous = row;
    }
    assert.ok(points.length);
    return { points, top: Math.min(...points.map(p => p[1])),
        bottom: Math.max(...points.map(p => p[1])) };
}

let mode = 0;
let playlistCount = 0;
const host = vm.createContext({
    properties: { darklayout: false, displayToggleBtns: true, headerBarPaddingTop: 0 },
    window: { DPI: 192, Repaint: noop }, interface_scaling_mode: { getValue: () => mode },
    theme_img_path: path.join(root, 'themes/eole/img'),
    gdi: {
        Image(filename) {
            loads.push(filename);
            const file = filename.replaceAll('\\', '/');
            if (!fs.existsSync(file)) return null;
            const bytes = fs.readFileSync(file);
            return bitmap(bytes.readUInt32BE(16), bytes.readUInt32BE(20), filename);
        },
        LoadSVG(filename, size) {
            loads.push(filename);
            assert.ok(fs.existsSync(filename.replaceAll('\\', '/')));
            return bitmap(size, size, filename);
        },
        CreateImage: (w, h) => bitmap(w, h)
    },
    ButtonStates: { normal: 0, hover: 1, down: 2, hide: 3 },
    g_cursor: { x: -10, y: -10, setCursor: noop,
        onMouse(event, x, y) { this.x = x; this.y = y; } },
    plman: { ActivePlaylist: 0, PlaylistItemCount: () => playlistCount },
    cur_btn: null, cur_btn_down: null, g_down: false, showTitleTooltip: false,
    globalProperties: { tooltip_button_delay: 0 },
    g_tooltip: { Deactivate: noop, ActivateDelay: noop }, IDC_HAND: 1, IDC_ARROW: 0,
    settings_off: bitmap(23, 23), settings_hover: bitmap(23, 23),
    ww: 600, wh: 60, g_zoom_percent: 100, colors: {},
    filters_panel_state: {
        value: 2, max_value: 3,
        isMaximumValue() { return this.value === this.max_value; },
        increment() { this.value++; }, decrement() { this.value--; }
    },
    button: function(normal, hover, down) {
        Object.assign(this, { normal, hover, down });
        this.draw = (gr, x, y) => searchDraws.push({ image: normal, x, y });
    }
});
vm.runInContext(scaling + '\n' +
    section(header, 'var black_images =', 'function setSettingsBtn()') +
    section(header, 'function SimpleButton(', 'function draw_settings_menu(') +
    section(header, 'buttons = {', 'var TF = {') +
    section(header, 'function chooseButton(', 'function saveFilterState(') +
    section(header, 'function on_mouse_move(', 'function on_mouse_mbtn_down('), host);
vm.runInContext(filter.match(/^function filterImage\(image\) \{[\s\S]*?^\}/m)[0] +
    '\nfunction filterPx(n) { return EoleScaling.scale(n); }\n' +
    'function filterZoom(n) { return filterPx(Math.round(n * g_zoom_percent / 100)); }\n' +
    searchImages + searchDraw, host);
const input = { images: {}, inputbox: { text: '', w: 100, draw: noop } };
let cases = 0;
for (const [scaleMode, searchPixels] of [[0, 48], [1, 24], [3, 36], [5, 48], [1, 24]]) {
    mode = scaleMode;
    for (const dark of [false, true]) {
        host.properties.darklayout = dark;
        host.positionButtons();
        const button = host.buttons.filtersToggle;
        assert.ok(button.N_img && button.H_img);
        assert.equal(button.N_img.Width, 27, 'Original asset remains unscaled');
        assert.equal(button.N_img.Height, 25);
        const normalFile = fs.readFileSync(button.N_img.filename.replaceAll('\\', '/'));
        const hoverFile = fs.readFileSync(button.H_img.filename.replaceAll('\\', '/'));
        const normalInk = inkBounds(normalFile, dark), hoverInk = inkBounds(hoverFile, dark);
        assert.equal(normalInk.top - hoverInk.top, 2, 'Visible arrow moves up by two source pixels');
        assert.equal(normalInk.bottom, hoverInk.bottom, 'Bracket remains fixed');
        assert.deepEqual(normalInk.points.filter(p => p[1] >= 15),
            hoverInk.points.filter(p => p[1] >= 15), 'Bracket pixels are identical');
        assert.equal(button.x, 600 - host.EoleScaling.scale(38));
        assert.equal(button.y, host.EoleScaling.scale(8));
        assert.equal(button.w, host.EoleScaling.scale(50));
        assert.equal(button.h, host.EoleScaling.scale(21));
        const count = loads.length;
        for (const state of [0, 1, 2]) {
            button.state = state;
            button.draw({ DrawImage: (...args) => draws.push(args) });
            const call = draws.at(-1);
            assert.equal(call[0], state === 1 ? button.H_img : button.N_img);
            assert.deepEqual(call.slice(1, 5), [button.x, button.y,
                host.EoleScaling.scale(27), host.EoleScaling.scale(25)]);
            assert.deepEqual(call.slice(5, 9), [0, 0, 27, 25]);
            cases++;
        }
        host.on_mouse_leave();
        playlistCount = 0;
        host.on_mouse_move(button.x + 1, button.y + 1);
        assert.equal(button.state, 1, 'Empty playlist still allows filter Hover');
        button.draw({ DrawImage: (...args) => draws.push(args) });
        assert.equal(draws.at(-1)[0], button.H_img);
        host.positionButtons();
        assert.equal(button.state, 0);
        host.on_mouse_move(button.x + 2, button.y + 1);
        assert.equal(button.state, 1, 'Hover recovers after positioning with the same button');
        playlistCount = 3;
        host.on_mouse_lbtn_down(button.x + 2, button.y + 1);
        assert.equal(button.state, 2);
        host.on_mouse_lbtn_up(button.x + 2, button.y + 1);
        assert.equal(button.state, 1);
        host.on_mouse_leave();
        assert.equal(button.state, 0);
        const beforeClick = host.filters_panel_state.value;
        button.onClick();
        assert.equal(host.filters_panel_state.value, beforeClick === 3 ? 2 : beforeClick + 1);
        host.properties.displayToggleBtns = false;
        host.positionButtons();
        const beforeHidden = draws.length;
        button.draw({ DrawImage: (...args) => draws.push(args) });
        assert.equal(draws.length, beforeHidden);
        host.properties.displayToggleBtns = true;
        host.positionButtons();
        assert.equal(button.state, 0);
        assert.equal(loads.length, count, 'Resize/theme/paint reuses original assets');

        host.searchImages.call(input);
        assert.equal(input.images.search_icon.Width, searchPixels);
        assert.equal(input.images.search_icon.Height, searchPixels);
        assert.equal(input.search_bt.normal, input.search_bt.hover);
        const searchLoadCount = loads.length;
        host.searchDraw.call(input, {}, 10, 20);
        host.searchDraw.call(input, {}, 10, 20);
        assert.equal(searchDraws.at(-1).image.Width, searchPixels);
        assert.equal(searchDraws.at(-1).x, 9);
        assert.equal(searchDraws.at(-1).y, 18);
        assert.equal(loads.length, searchLoadCount, 'Search draw does not reload SVG');
    }
}
console.log('PASS: ' + cases + ' lower-button states and 10 search/theme/scale cases, live scale cycles, real images and callbacks');
