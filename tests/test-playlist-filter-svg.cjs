const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, 'themes/eole/js', name), 'utf8');
const source = read('WSHfilter.js');
const scaling = read('JSstate.js').match(/^var EoleScaling = \{[\s\S]*?^\};/m)[0];
function section(start, end) {
    const first = source.indexOf(start), last = source.indexOf(end, first);
    assert.ok(first >= 0 && last > first, 'Find production section ' + start);
    return source.slice(first, last);
}
const production = section('function get_images() {', 'function get_colors() {') +
    section('function SimpleButton(', 'function toggleWallpaper(');
const darkNormal = fs.readFileSync(path.join(root, 'themes/eole/img/icons/white/filter_decrease.svg'), 'utf8');
const darkHover = fs.readFileSync(path.join(root, 'themes/eole/img/icons/white/filter_decrease_hover.svg'), 'utf8');
for (const svg of [darkNormal, darkHover]) {
    assert.match(svg, /width="32px" height="32px" viewBox="-4 -4 32 32"/);
    assert.doesNotMatch(svg, /<(?:radialGradient|ellipse|filter|rect)\b/);
    assert.equal((svg.match(/fill="none" stroke="#fff"/g) || []).length, 3);
}
const bracket = svg => svg.match(/<polyline[^>]+>/)[0];
assert.equal(bracket(darkNormal), bracket(darkHover));
const arrowLine = svg => svg.match(/<line\s[^>]+>/)[0];
for (const attribute of ["y1", "y2"]) {
    const value = svg => Number(arrowLine(svg).match(new RegExp(attribute + '="([^"]+)"'))[1]);
    assert.ok(Math.abs(value(darkHover) - value(darkNormal) - 2) < 1e-9);
}
const noop = () => {};
let cases = 0;

for (const [mode, pixels] of [[0, 68], [1, 34], [3, 51], [5, 68]]) {
    const loads = [], draws = [], changes = [];
    const states = { normal: 0, hover: 1, down: 2, hide: 3 };
    const filters = {
        value: 3, max_value: 3,
        isActive() { return this.value > 0; },
        isMaximumValue() { return this.value === this.max_value; },
        setValue(value) { this.value = value; changes.push(value); }
    };
    const host = vm.createContext({
        properties: { showHeaderBar: false, showTagSwitcherBar: false,
            displayToggleBtns: false, savedFilterState: 0 },
        images: { path: '' }, colors: { normal_txt: 0 }, filters_panel_state: filters,
        interface_scaling_mode: { getValue: () => mode },
        window: { DPI: 192, Repaint: noop },
        theme_img_path: path.join(root, 'themes/eole/img'),
        gdi: {
            Image: () => null,
            LoadSVG(filename, size) {
                const exists = fs.existsSync(filename.replaceAll('\\', '/'));
                loads.push({ filename, size, exists });
                return exists ? { Width: size, Height: size, filename } : null;
            },
            CreateImage: () => ({
                GetGraphics: () => ({ FillSolidRect: noop }), ReleaseGraphics: noop
            })
        },
        ButtonStates: states, g_cursor: { setCursor: noop },
        IDC_HAND: 1, IDC_ARROW: 0, ww: 600, wh: 400, PanelToggleButtons_height: 40
    });
    vm.runInContext(scaling + '\nfunction filterPx(n) { return EoleScaling.scale(n); }\n' +
        production, host);

    for (const dark of [false, true]) {
        host.properties.darklayout = dark;
        host.get_images();
        host.setButtons();
        filters.value = 3;
        host.positionButtons();
        const button = host.buttons.filtersToggle;
        assert.ok(button.N_img && button.H_img, 'Reduce Filters images must load');
        const expected = ['filter_decrease.svg', 'filter_decrease_hover.svg'];
        const loaded = loads.slice(-2);
        assert.deepEqual(loaded.map(load => path.basename(load.filename.replaceAll('\\', '/'))), expected);
        assert.ok(loaded.every(load => load.exists && load.size === pixels));
        assert.ok(loaded.every(load =>
            load.filename.replaceAll('\\', '/').includes('/white/') === dark));
        assert.equal(button.N_img.Width, pixels);
        assert.equal(button.H_img.Height, pixels);
        assert.equal(button.x, 600 - host.filterPx(42));
        assert.equal(button.y, 440 - host.filterPx(34));
        assert.equal(button.w, host.filterPx(35));
        assert.equal(button.h, host.filterPx(40));

        const loadCount = loads.length;
        for (const state of [states.normal, states.hover, states.down]) {
            button.state = state;
            const before = draws.length;
            host.drawAllButtons({ DrawImage: (...args) => draws.push(args) });
            assert.equal(draws.length, before + 1);
            const image = state === states.hover ? button.H_img : button.N_img;
            assert.equal(draws.at(-1)[0], image);
            assert.equal(draws.at(-1)[3], pixels);
            assert.equal(draws.at(-1)[4], pixels);
            cases++;
        }
        const beforeClick = changes.length;
        button.onClick();
        assert.deepEqual(changes.slice(beforeClick), [2], 'Existing click reduces filter state');
        assert.equal(button.state, states.hide);
        const beforeHidden = draws.length;
        host.drawAllButtons({ DrawImage: (...args) => draws.push(args) });
        assert.equal(draws.length, beforeHidden);
        filters.setValue(3);
        host.positionButtons();
        assert.equal(button.state, states.normal);
        host.drawAllButtons({ DrawImage: (...args) => draws.push(args) });
        assert.equal(draws.length, beforeHidden + 1);
        assert.equal(loads.length, loadCount, 'Paint and visibility changes reuse SVGs');
    }
}
console.log('PASS: ' + cases + ' Light/Dark, scale and N/H/D cases; real loaders/button/visibility, no paint reload');
