const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, 'themes/eole/js', name), 'utf8');
const scaling = read('JSstate.js').match(/^var EoleScaling = \{[\s\S]*?^\};/m)[0];
const noop = () => {};
let scenarios = 0;

for (const file of ['WSHfilter.js', 'WSHlibrary_tree.js']) {
    const source = read(file);
    const start = source.indexOf('oTagSwitcherBar = function() {');
    const end = source.indexOf('\n};', start);
    assert.ok(start >= 0 && end > start, 'Find the active constructor');
    const constructor = source.slice(start, end + 3);
    const isFilter = file === 'WSHfilter.js';
    const imageHelper = source.match(/^function (?:filterImage|treeImage)\(image\) \{[\s\S]*?^\}/m)[0];

    for (const [mode, pixels] of [[0, 48], [1, 24], [3, 32], [4, 36], [5, 40], [7, 48]]) {
        const loads = [], notifications = [], draws = [];
        let menuCount = 0, populateCount = 0, treeToggleCount = 0;
        let menuArguments;
        const properties = {
            tagMode: 0, showLibraryTreeSwitch: true, showFiltersTogglerBtn: true,
            album_customGroup_label: '', artist_customGroup_label: '',
            genre_customGroup_label: '', TagSwitcherBarHeight: 30
        };
        const graphics = {
            FillSolidRect: noop, FillPolygon: noop, DrawImage: noop, GdiDrawText: noop,
            CalcTextWidth: text => text.length * 6
        };
        function Button(normal, hover, down) {
            Object.assign(this, { normal, hover, down, state: 0, x: 0,
                w: normal.Width, h: normal.Height });
            this.draw = (gr, x, y) => {
                this.x = x;
                draws.push({ x, y, width: this.w, height: this.h });
            };
            this.changeState = state => { this.state = state; };
            this.checkstate = event => {
                if (event === 'move') this.state = 1;
                return false;
            };
        }
        const host = vm.createContext({
            properties, p: { showFiltersTogglerBtn: true, s_txt: '' },
            window: {
                DPI: 192, SetProperty: noop,
                NotifyOthers: (...args) => notifications.push(args),
                CreatePopupMenu() {
                    menuCount++;
                    return { AppendMenuItem: noop, AppendMenuSeparator: noop,
                        TrackPopupMenu: (...args) => { menuArguments = args; return 2; } };
                }
            },
            interface_scaling_mode: { getValue: () => mode },
            theme_img_path: path.join(root, 'themes/eole/img'),
            gdi: {
                Image(filename) { assert.fail('Unexpected raster load: ' + filename); },
                LoadSVG(filename, size) {
                    assert.ok(fs.existsSync(filename.replaceAll('\\', '/')), filename);
                    loads.push({ filename, size });
                    return { Width: size, Height: size };
                },
                CreateImage(width, height) {
                    assert.ok(width > 0 && height > 0);
                    return { Width: width, Height: height,
                        GetGraphics: () => graphics, ReleaseGraphics: noop };
                }
            },
            button: Button, colors: {}, filterFonts: {}, treeFonts: {},
            brw: { x: 10, marginSide: 2, marginLR: 3, marginCover: 4,
                populate: () => populateCount++ },
            librarytree: { toggleValue: () => treeToggleCount++, setValue: noop },
            g_filterbox: { inputbox: { text: '' } },
            g_tooltip: { Deactivate: noop }, ButtonStates: { normal: 0, hover: 1 },
            MF_GRAYED: 1, MF_STRING: 0,
            DT_LEFT: 0, DT_VCENTER: 0, DT_CALCRECT: 0,
            DT_NOPREFIX: 0, DT_END_ELLIPSIS: 0,
            get_metrics: noop, ww: 300
        });
        vm.runInContext(scaling + '\n' + imageHelper + '\n' +
            'function filterPx(n) { return EoleScaling.scale(n); }\n' +
            'function treePx(n) { return EoleScaling.scale(n); }\n' + constructor, host);
        const bar = vm.runInContext('new oTagSwitcherBar()', host);
        host.g_tagswitcherbar = bar;
        bar.setSize(300, 60, 12);

        for (const dark of [false, true, false]) {
            properties.darklayout = dark;
            bar.getImages();
            const [normal, hover] = loads.slice(-2);
            const folder = dark ? 'icons/white/' : 'icons/';
            assert.ok(normal.filename.replaceAll('\\', '/').endsWith(folder + 'search_history.svg'));
            assert.ok(hover.filename.replaceAll('\\', '/').endsWith(folder + 'search_history_hover.svg'));
            assert.equal(normal.size, pixels);
            assert.equal(hover.size, pixels);
            assert.equal(bar.search_history_bt.normal, bar.images.search_history_icon);
            assert.equal(bar.search_history_bt.hover, bar.images.search_history_hover_icon);
            assert.equal(bar.search_history_bt.down, bar.images.search_history_hover_icon);

            const loadCount = loads.length;
            bar.draw(graphics, 0, 7);
            bar.draw(graphics, 0, 7);
            assert.equal(loads.length, loadCount, 'Drawing reuses loaded SVGs');
            const expectedX = (isFilter ? 28 : 16) +
                bar.items_txt[isFilter ? bar.activeItem : 0].length * 6;
            assert.deepEqual(draws.at(-2), {
                x: expectedX, y: 7 + Math.round(30 - pixels / 2),
                width: pixels, height: pixels
            });
            bar.on_mouse('move', expectedX + 1, 30);
            assert.equal(bar.search_history_bt.state, 1);
            // Select Albums from a different current group on every theme iteration.
            bar.activeItem = 0;
            const menusBefore = menuCount;
            const notificationsBefore = notifications.length;
            bar.on_mouse('lbtn_down', expectedX + 1, 30);
            assert.equal(menuCount, menusBefore + 1, 'Mouse opens a new grouping menu');
            assert.deepEqual(menuArguments, [bar.x + bar.w, bar.h + bar.y - 1, 0x0008]);
            const expectedNotifications = isFilter
                ? [['left_filter_state', 'album']]
                : [['libraryFilter_tagMode', 1], ['left_filter_state', 'album']];
            assert.deepEqual(notifications.slice(notificationsBefore), expectedNotifications);
            bar.on_mouse('leave', 0, 0);
            assert.equal(bar.search_history_bt.state, 0);
            scenarios++;
        }
        if (isFilter) {
            const togglesBefore = treeToggleCount;
            const notificationsBefore = notifications.length;
            bar.items_functions[0]();
            assert.equal(treeToggleCount, togglesBefore + 1, 'Library Tree toggle preserved');
            assert.deepEqual(notifications.slice(notificationsBefore), [['left_filter_state', 'library_tree']]);
            assert.ok(populateCount > 0);
        }
    }
}
console.log('PASS: ' + scenarios + ' active switcher/theme/scale cases, SVG states, geometry, mouse/menu and paint reuse');
