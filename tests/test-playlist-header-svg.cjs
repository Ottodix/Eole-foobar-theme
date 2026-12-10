const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname, '..'), read = name => fs.readFileSync(path.join(root, 'themes/eole/js', name), 'utf8');
const source = read('WSHplaylistheader.js').replace(/\r\n/g, '\n');
const scaling = read('JSstate.js').match(/^var EoleScaling = \{[^]*?^\};/m)[0];
function section(text, first, last) {
    const start = text.indexOf(first), end = text.indexOf(last, start);
    assert.ok(start >= 0 && end > start, first); return text.slice(start, end);
}
function method(text, name) {
    const match = text.match(new RegExp('^function ' + name + '\\([^]*?^\\}', 'm'));
    assert.ok(match, name); return match[0];
}
let paintings = 0;
function run(text, dark, initialMode) {
    let itemCount = 0, loads = 0;
    const draws = [], noop = () => {}, bitmap = (Width, Height, filename) => ({ Width, Height, filename,
        GetGraphics: () => ({ SetSmoothingMode: noop, FillSolidRect: noop, FillEllipse: noop }), ReleaseGraphics: noop });
    const host = vm.createContext({
        interface_scaling_mode: { value: initialMode, getValue() { return this.value; } },
        properties: { darklayout: dark, displayToggleBtns: true },
        window: { DPI: 192, Width: 600, Height: 60, Repaint: noop, SetProperty: noop },
        theme_img_path: path.join(root, 'themes/eole/img'), colors: {}, globalProperties: {},
        gdi: { CreateImage: bitmap, LoadSVG(filename, size) {
            assert.match(fs.readFileSync(filename.replace(/\\/g, path.sep), 'utf8'), /<svg\b/);
            assert.ok(Number.isInteger(size) && size > 0); loads++; return bitmap(size, size, filename);
        } },
        ButtonStates: { normal: 0, hover: 1, down: 2, hide: 3 }, IDC_HAND: 1, IDC_ARROW: 0,
        g_cursor: { x: -1, y: -1, onMouse(event, x, y) { this.x = x; this.y = y; }, setCursor: noop },
        g_tooltip: { Deactivate: noop, ActivateDelay: noop },
        plman: { ActivePlaylist: 0, PlaylistItemCount: () => itemCount },
        filters_panel_state: { value: 2, max_value: 3, isMaximumValue() { return this.value === this.max_value; },
            isActive() { return this.value > 0; }, increment() { this.value++; }, decrement() { this.value--; }, setValue(n) { this.value = n; } },
        on_font_changed: noop, get_colors_global: noop, GetGrey: noop,
        cur_btn: null, cur_btn_down: null, g_down: false, showTitleTooltip: false, ww: 600, wh: 60,
        g_pinfo: { refresh_needed: 0, items_width: 60, main_txt_width: 30, main_txt: 'Playlist', time_txt: '', items_txt: '0 tracks' },
        playlistHeaderFonts: {}, DT_VCENTER: 0, DT_END_ELLIPSIS: 0, DT_CALCRECT: 0, DT_NOPREFIX: 0, DT_RIGHT: 0
    });
    vm.runInContext(scaling + '\n' + section(text, 'var black_images', 'function setSettingsBtn()') +
        section(text, 'function setSettingsBtn()', 'buttons = {') +
        section(text, 'function SimpleButton(', 'function draw_settings_menu(') +
        section(text, 'buttons = {', 'var TF = {'), host);
    for (const name of ['chooseButton', 'drawAllButtons', 'on_size', 'on_paint', 'on_mouse_move', 'on_mouse_leave',
        'on_mouse_lbtn_down', 'on_mouse_lbtn_up', 'on_notify_data', 'playlistHeaderTextBounds']) vm.runInContext(method(text, name), host);
    host.on_size(600, 60);
    const button = host.buttons.filtersToggle, click = button.fonClick, doubleClick = button.fonDbleClick;
    const geometry = () => [600 - host.EoleScaling.scale(38), host.EoleScaling.scale(8), host.EoleScaling.scale(50), host.EoleScaling.scale(21)];
    const graphics = { FillSolidRect: noop, GdiDrawText: noop, CalcTextWidth: () => 30, DrawImage(...args) { draws.push(args); } };
    function checkResources() {
        for (const [table, white] of [[host.black_images, false], [host.white_images, true]]) {
            for (const [key, hover] of [['playlist_decrease_icon', false], ['playlist_decrease_hover_icon', true]]) {
                const image = table[key], expected = host.EoleScaling.scale(24);
                assert.ok(image); assert.equal(image.Width, expected, 'SVG width is stale'); assert.equal(image.Height, expected);
                assert.equal(image.filename, path.join(root, 'themes/eole/img') + '\\icons\\' + (white ? 'white\\' : '') + 'filter_increase' + (hover ? '_hover' : '') + '.svg');
            }
        }
        const table = host.properties.darklayout ? host.white_images : host.black_images;
        assert.equal(button.N_img, table.playlist_decrease_icon, 'Normal image binding stale');
        assert.equal(button.H_img, table.playlist_decrease_hover_icon, 'Hover image binding stale');
        assert.deepEqual([button.x, button.y, button.w, button.h], geometry(), 'Button geometry stale');
        assert.equal(button.fonClick, click); assert.equal(button.fonDbleClick, doubleClick);
        assert.equal(host.chooseButton(button.x + 1, button.y + 1), button);
    }
    function paint(expectedState) {
        const before = loads; draws.length = 0; assert.equal(button.state, expectedState, 'Wrong mouse state');
        host.on_paint(graphics); assert.equal(draws.length, 1, 'Current paint missing button');
        const image = expectedState === 1 ? button.H_img : button.N_img;
        assert.equal(draws[0][0], image); assert.deepEqual(draws[0].slice(1, 5), [button.x, button.y, image.Width, image.Height]);
        assert.equal(loads, before, 'Paint reloaded SVG'); paintings++;
    }
    checkResources(); assert.equal(loads, 4, 'Initial SVG loading');
    for (const mode of [initialMode, 0, 1, 3, 5, 0, 1, 1]) {
        const oldFactor = host.EoleScaling.getFactor(), before = loads;
        const oldImages = [host.black_images.playlist_decrease_icon, host.white_images.playlist_decrease_icon];
        host.on_notify_data('interface_scaling_mode', mode);
        // Inspect the actual event result; do not repair images or geometry in the fixture.
        checkResources();
        const changed = oldFactor !== host.EoleScaling.getFactor();
        assert.equal(loads - before, changed ? 4 : 0, 'SVG refresh load count');
        assert.equal(host.black_images.playlist_decrease_icon === oldImages[0], !changed);
        assert.equal(host.white_images.playlist_decrease_icon === oldImages[1], !changed);
        for (const count of [0, 3]) {
            itemCount = count; host.on_mouse_leave(); paint(0);
            const x = button.x + 1, y = button.y + 1;
            host.on_mouse_move(x, y); assert.equal(button.state, 1, 'Empty/nonempty playlist Hover missing'); paint(1);
            host.positionButtons(); host.on_mouse_move(x, y);
            assert.equal(button.state, 1, 'Same-pointer Hover lost after positionButtons'); paint(1);
            host.on_mouse_lbtn_down(x, y); assert.equal(button.state, 2, 'Extend Down missing'); paint(2);
            host.positionButtons(); host.on_mouse_move(x, y); paint(2);
            const previous = host.filters_panel_state.value;
            host.on_mouse_lbtn_up(x, y);
            assert.equal(host.filters_panel_state.value, previous === 3 ? 2 : previous + 1, 'Current click did not toggle filters');
            paint(1); checkResources();
            host.on_mouse_move(0, 0); paint(0);
        }
    }
    const beforeTheme = loads;
    host.on_notify_data('playlists_dark_theme', !dark);
    assert.equal(host.properties.darklayout, !dark); checkResources();
    assert.equal(loads, beforeTheme, 'Already loaded theme SVG should be reused');
    host.on_mouse_leave(); paint(0);
    const beforeDouble = host.filters_panel_state.value;
    button.onDbleClick(); assert.equal(host.filters_panel_state.value, 3);
    assert.ok(beforeDouble >= 0); checkResources();
}
for (const dark of [false, true]) for (const mode of [0, 1, 3, 5]) run(source, dark, mode);
const positivePaints = paintings;
const refresh = '        if (black_images.playlist_decrease_icon.Width !== EoleScaling.scale(24)) get_images();\n';
const move = method(source, 'on_mouse_move');
const mutants = [
    ['stale SVG refresh', source.replace(refresh, ''), /SVG width is stale/],
    ['empty playlist Hover', source.replace(move, move.replace('    } else {\n\t\tvar repaint', '    } else if(plman.PlaylistItemCount(plman.ActivePlaylist)>0) {\n\t\tvar repaint')), /playlist Hover missing/],
    ['same-pointer early return', source.replace(move, move.replace(/if\(g_cursor\.x==x[^\n]*return;/, 'if(g_cursor.x==x && g_cursor.y==y) return;')), /Same-pointer Hover lost/],
    ['same-button state restore', source.replace(move, move.replace('        if (cur_btn && cur_btn.state != state) { cur_btn.changeState(state); window.Repaint(); }\n', '')), /Same-pointer Hover lost/]
];
for (const [name, mutated, reason] of mutants) {
    assert.notEqual(mutated, source, name + ': mutation not applied');
    for (const dark of [false, true]) assert.throws(() => run(mutated, dark, 0), reason, name + ': defect missed');
    console.log('PASS: original defect rejected in Light/Dark: ' + name);
}
console.log(`PASS: 8 initial theme/scale cases, ${positivePaints} real Header paints, live scale/theme events, empty/nonempty N/H/Down and mouse/click geometry`);
