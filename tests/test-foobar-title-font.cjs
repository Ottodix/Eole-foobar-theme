const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const read = name => readFileSync(join(__dirname, '..', 'themes', 'eole', 'js', name), 'utf8');
function matchSource(source, pattern) {
    const match = source.match(pattern);
    assert.ok(match, 'Expected production code: ' + pattern);
    return match;
}

const titleBar = read('WSHtitle_bar.js');
// Run the production font adapter and Settings constructor without starting the panel.
const settings = matchSource(titleBar, /^\s*Settings: (new JSButton\([\s\S]*?^\s*\},[^\r\n]*\)),\r?$/m)[1];
const noop = () => {};
const normal = { Name: 'Test CUI', Size: 24, Style: 0 };
let mode;
const host = vm.createContext({
    window: { DPI: 192, GetFontCUI: () => normal },
    g_instancetype: 0,
    FontTypeCUI: { items: 0 },
    g_font: { normal, plus1: { ...normal, Size: 25 }, min1: { ...normal, Size: 23 } },
    get_font: noop,
    gdi: { Font: (Name, Size, Style) => ({ Name, Size, Style }) },
    interface_scaling_mode: { getValue: () => mode },
    titlePx: value => host.EoleScaling.scale(value),
    Settings_width: 102,
    btn: { height: 33 },
    images: { global_settings_img: { Width: 25, Height: 16 } },
    layout_state: { isEqual: value => value === 0 },
    compact_titlebar: { isEqual: () => false, isActive: () => false },
    main_panel_state: { isEqual: () => false },
    ButtonStates: { normal: 0, active: 1, hover: 2, down: 3 },
    colors: {},
    DT_LEFT: 0, DT_VCENTER: 0, DT_CALCRECT: 0, DT_NOPREFIX: 0
});
vm.runInContext(matchSource(read('JSstate.js'), /^var EoleScaling = \{[\s\S]*?^\};/m)[0], host);
vm.runInContext(matchSource(titleBar, /^var titleFonts = \{\};\r?\nfunction updateTitleFonts\(\) \{[\s\S]*?^\}/m)[0], host);
vm.runInContext(read('JSbutton.js'), host);

for (const [name, scaleMode, expectedSize] of [
    ['Auto', 0, 24], ['100%', 1, 12], ['133%', 3, 12 * 1.33], ['150%', 4, 18], ['166%', 5, 12 * 1.66], ['200%', 7, 24]
]) {
    mode = scaleMode;
    host.updateTitleFonts();
    const button = vm.runInContext(settings, host);
    const measured = [], drawn = [];
    button.draw({
        CalcTextWidth(text, font) {
            measured.push({ text, font });
            return text.length * font.Size;
        },
        GdiDrawText(text, font) { drawn.push({ text, font }); },
        DrawImage: noop, FillSolidRect: noop, SetSmoothingMode: noop
    });

    assert.equal(button.font.Size, expectedSize, name + ' font size');
    assert.equal(button.font, host.titleFonts.normal, name + ' uses the TitleBar font');
    assert.deepEqual(measured.map(call => call.text), ['Foobar']);
    assert.deepEqual(drawn.map(call => call.text), ['Foobar']);
    assert.equal(measured[0].font, button.font, name + ' measurement uses the button font');
    assert.equal(drawn[0].font, button.font, name + ' drawing uses the button font');
}
console.log('PASS: Foobar font measurement and drawing at DPI 192 (Auto, 100%, 133%, 150%, 166%, 200%)');
