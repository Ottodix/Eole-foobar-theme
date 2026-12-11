const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, 'themes/eole/js', name), 'utf8');
const scaling = read('JSstate.js').match(/^var EoleScaling = \{[\s\S]*?^\};/m)[0];
function section(source, start, end, offset = 0) {
    const first = source.indexOf(start, offset), last = source.indexOf(end, first);
    assert.ok(first >= 0 && last > first, start);
    return source.slice(first, last);
}
const flags = { DT_CENTER: 1, DT_TOP: 0, DT_BOTTOM: 8, DT_CALCRECT: 16,
    DT_END_ELLIPSIS: 32, DT_NOPREFIX: 64 };
const noop = () => {};
const metrics = (text, font) => font.Size * 1.3 + (/[\u4e00-\u9fa5]/.test(text) ? 4 : 0) + 0.25;
const scenarios = [
    { panel: 'browser', name: 'Library Selection', expected: 'Nothing to show.' },
    { panel: 'browser', name: 'Default Playlist', expected: 'This playlist is empty.' },
    { panel: 'smooth', name: 'Default Playlist', main: 1, expected: 'This playlist is empty.' },
    { panel: 'smooth', name: 'Default Playlist', locked: true, expected: 'Nothing played' },
    { panel: 'smooth', name: 'Default Playlist', main: 1, locked: true, expected: 'Nothing played' },
    { panel: 'smooth', name: 'Library Selection', expected: 'No music found.' },
    { panel: 'smooth', name: 'Default Playlist', search: true, expected: 'in the current playlist' },
    { panel: 'smooth', name: 'Default Playlist', locked: true, search: true, expected: 'in the played tracks' },
    { panel: 'browser', name: 'Default Playlist', loading: true, expected: 'Library browser' },
    { panel: 'smooth', name: 'Default Playlist', loading: true, expected: 'Playlist viewer' },
    { panel: 'browser', name: 'Default Playlist', noLibrary: true, expected: 'Click here to configure the Media Library.' }
];
let cases = 0;
for (const mode of [0, 1, 3, 5]) for (const mini of [false, true]) {
    for (const dark of [false, true]) for (const scenario of scenarios) {
        const isBrowser = scenario.panel === 'browser';
        const source = read(isBrowser ? 'WSHgraphicbrowser_trackinfos.js' : 'WSHsmoothplaylist_trackinfos.js');
        const updateName = isBrowser ? 'updateBrowserFonts' : 'updateSmoothFonts';
        const update = section(source, 'function ' + updateName + '()', isBrowser
            ? 'function invalidateBrowserText()' : 'function updateSmoothSearchFont(');
        const draw = section(source, isBrowser ? 'this.draw = function(gr) {' : 'this.draw = (gr) => {',
            isBrowser ? 'this.stopResizing = function' : 'this.selectGroupTracks = function',
            source.indexOf('oBrowser = function'));
        let playlistName = scenario.name, measures = 0, resources = 0;
        const calls = [], lines = [];
        const originalFonts = {};
        for (const [key, size] of [['normal', 24], ['plus10', 34], ['italicplus2', 26],
            ['plus5', 29], ['italicplus1', 25]]) originalFonts[key] = { Name: 'Segoe UI', Size: size, Style: key.includes('italic') ? 2 : 0 };
        const panel = {
            x: 0, y: 40, w: mini ? 400 : 800, h: mini ? 300 : 600,
            rows: [], groups_draw: [], groups: [], totalRowsVis: 10, totalColumns: 2,
            get_metrics_called: true, firstInitialisation: !!scenario.loading,
            SourcePlaylistIdx: 0, coverRealWith: 0, coverHalfWidth: 0, thumbnailWidth: 0,
            marginLR: 0, marginTop: 0
        };
        const host = vm.createContext({
            ...flags, console,
            browserEmptyText: {}, smoothEmptyText: {}, browserFonts: {}, smoothFonts: {},
            g_font: originalFonts, g_font_light: originalFonts.normal,
            g_font_lightmin1: originalFonts.normal, g_fsize: 24, get_font: noop,
            g_instancetype: 0, FontTypeCUI: { items: 0 },
            window: { DPI: 192, GetFontCUI: () => originalFonts.normal, Name: mini ? 'MiniPlaylist' : 'NowPlayingPlaylist' },
            interface_scaling_mode: { getValue: () => mode },
            gdi: { Font(Name, Size, Style) { resources++; return { Name, Size, Style }; } },
            properties: { lockOnNowPlaying: !!scenario.locked, darklayout: dark },
            globalProperties: { selection_playlist: 'Library Selection', playing_playlist: 'Playing Playlist' },
            plman: { GetPlaylistName: () => playlistName }, g_active_playlist: 0,
            LibraryItems_counter: scenario.noLibrary ? 0 : 1,
            g_first_populate_done: !scenario.loading,
            g_filterbox: { inputbox: { text: scenario.search ? 'query' : '' } },
            layout_state: { isEqual: n => n === (mini ? 1 : 0) },
            main_panel_state: { isEqual: n => n === (scenario.main || 0) },
            colors: { normal_txt: dark ? 1 : 2, faded_txt: dark ? 3 : 4, border: 5 },
            g_showlist: { idx: -1, delta_: 0, draw: noop },
            g_resizing: { isResizing: () => false, showResizeBorder: () => false },
            scroll_: 0, wh: panel.h + 40, ww: panel.w, repaint_main: true,
            repaint_f: false, repaintforced: false, cScrollBar: { enabled: false },
            pman: { state: 0 }, brw: panel, panel
        });
        vm.runInContext(scaling + '\n' + update, host);
        host[updateName]();
        vm.runInContext('(function() {' + draw + '}).call(panel);', host);
        const gr = {
            SetTextRenderingHint: noop,
            CalcTextHeight(text, font) { measures++; return metrics(text, font); },
            GdiDrawText(...args) { calls.push(args); },
            FillSolidRect(...args) { lines.push(args); }
        };
        function render(expected = scenario.expected) {
            calls.length = lines.length = 0;
            host.repaint_main = true;
            panel.draw(gr);
            assert.equal(calls.length, 2);
            const [title, subtitle] = calls;
            assert.equal(subtitle[0], expected);
            for (const call of calls) {
                assert.ok(call[6] >= metrics(call[0], call[1]), 'Text rectangle contains measured glyph height');
                assert.equal(call[3], 0);
                assert.equal(call[5], panel.w);
                assert.equal(call[7], flags.DT_CENTER | flags.DT_CALCRECT |
                    flags.DT_END_ELLIPSIS | flags.DT_NOPREFIX | (call === title && !isBrowser ? flags.DT_BOTTOM : 0));
            }
            const py = isBrowser ? panel.y + Math.floor(panel.h / 2)
                : panel.y + Math.round(panel.h / 2) - 1 - (scenario.loading ? 0 : host.wh * 0.05);
            const divider = lines.find(line => line[3] === 1 && line[4] === host.colors.border);
            assert.ok(divider);
            assert.equal(divider[1], isBrowser ? py - 46 : py);
            const lineWidth = isBrowser ? (!scenario.loading && !scenario.noLibrary &&
                (playlistName === 'Library Selection' || playlistName === 'Playing Playlist') ? 300 : 250) : 150;
            assert.equal(divider[2], lineWidth);
            assert.equal(divider[0], Math.round(panel.w / 2) - lineWidth / 2);
            assert.equal(subtitle[4], isBrowser ? py - 38 : py + 6);
            const titleInkBottom = title[7] & flags.DT_BOTTOM
                ? title[4] + title[6] : title[4] + metrics(title[0], title[1]);
            assert.ok(titleInkBottom <= divider[1], 'Title stays above divider');
            assert.ok(subtitle[4] >= divider[1] + 1);
            assert.ok(titleInkBottom <= subtitle[4]);
            if (isBrowser) assert.equal(title[4], Math.min(py - 80, py - 46 - Math.ceil(metrics(title[0], title[1]))));
            else assert.equal(title[4] + title[6], py - (scenario.loading ? 5 : 4));
        }
        render();
        const count = measures, created = resources;
        render();
        assert.equal(measures, count, 'Ordinary repaint reuses text metrics');
        assert.equal(resources, created, 'Painting creates no font/image resources');
        host[updateName]();
        render();
        assert.equal(measures, count + 2, 'Font refresh invalidates both cached metrics');
        if (!scenario.loading && !scenario.locked && !scenario.search && !scenario.noLibrary) {
            playlistName = '\u9577\u3044\u540d\u524d';
            const before = measures;
            render('This playlist is empty.');
            assert.equal(measures, before + (scenario.expected === 'This playlist is empty.' ? 1 : 2),
                'Remeasure only the changed strings');
        }
        cases++;
    }
}
console.log('PASS: ' + cases + ' complete draw cases, empty/loading/search states, Full/Mini, themes/scales, geometry and metric invalidation');
