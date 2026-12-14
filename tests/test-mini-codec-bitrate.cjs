const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const file = 'themes/eole/js/WSHsmoothplaylist_trackinfos.js';
const source = fs.readFileSync(path.join(root, file), 'utf8');
const state = fs.readFileSync(path.join(root, 'themes/eole/js/JSstate.js'), 'utf8');
const scaling = state.match(/^var EoleScaling = \{[\s\S]*?^\};/m)[0];
function section(text, start, end) {
    const a = text.indexOf(start, text.indexOf('oBrowser = function'));
    const b = text.indexOf(end, a);
    assert.ok(a >= 0 && b > a, start);
    return text.slice(a, b);
}
const flags = { DT_LEFT: 0, DT_RIGHT: 2, DT_CENTER: 1, DT_VCENTER: 4,
    DT_BOTTOM: 8, DT_CALCRECT: 16, DT_END_ELLIPSIS: 32, DT_NOPREFIX: 64 };
const noop = () => {};
function fixture(text, mode, mini, double, dark, playing, width, artwork = false) {
    const factor = mode === 0 ? 2 : [0, 1, 1.25, 1.33, 1.5, 1.66, 1.75, 2][mode];
    const fonts = Object.fromEntries(['normal', 'italicmin1', 'lightmin1', 'min1', 'light'].map(name => [name, { name, Size: 12 * factor }]));
    const calls = [], cache = new Map();
    const properties = { doubleRowText: double, doubleRowShowCover: false, showGroupHeaders: false,
        rowHeight: 48 * factor, headerBarHeight: 0, showHeaderBar: false, showArtistAlways: true,
        showCodec: true, showBitrate: true, showPlaycount: true, showRating: false,
        drawProgressBar: playing, AlbumArtProgressbar: artwork, darklayout: dark,
        track_gradient_margin: 0, track_gradient_size: 10, circleMode: false };
    const image = { Width: 800, Height: 800 };
    const panel = { x: 0, y: 0, w: width * factor, h: 200 * factor, marginLR: 0, paddingLeft: 0,
        paddingRight: 0, groupHeaderRowHeight: 2,
        rows: [{ type: 0, albumId: 0, albumTrackId: 0, playlistTrackId_original: 0,
            infos: ['1', '3:33', '0', '', '1', '320', 'mp3'], groupkeysplit: ['Album', 'Artist'], rating: 0 }],
        groups: [{ count: 1, tracktype: 0, tracks: [['Artist', 'Title']], g_wallpaperImg: image }] };
    const colors = { normal_txt: dark ? 1 : 2, fadedsmall_txt: 3, faded_txt: 4, albumartprogressbar_txt: 5 };
    const gr = { GdiDrawText(...args) { assert.ok(args[1], 'Valid font'); calls.push(args); }, CalcTextWidth: (s, f) => String(s).length * f.Size / 2,
        SetTextRenderingHint: noop, FillSolidRect: noop, FillGradRect: noop, DrawRect: noop,
        DrawImage: noop, DrawString: noop };
    const host = vm.createContext({ ...flags, console, panel, properties, smoothFonts: fonts, colors,
        layout_state: { isEqual: n => n === (mini ? 1 : 0) },
        main_panel_state: { isEqual: n => n === 1 }, interface_scaling_mode: { getValue: () => mode },
        window: { DPI: 192, Name: 'BottomPlaylist', Height: panel.h },
        globalProperties: { TextRendering: 5 }, cover: { max_w: 40 * factor, trackMargin: 2 * factor },
        g_var_cache: { isdefined: k => cache.has(k), set: (k, v) => cache.set(k, v), get: k => cache.get(k) },
        cColumns: {}, isDefined: x => x !== undefined, fb: { IsPlaying: playing },
        plman: { PlayingPlaylist: 0, GetPlayingItemLocation: () => ({ PlaylistItemIndex: 0 }) },
        g_active_playlist: 0, g_start_: 0, g_end_: 0, scroll_: 0, repaint_main: true, repaintforced: false,
        cNowPlaying: { flashEnable: false, flashescounter: 0 }, cList: { search_string: '' },
        images: { now_playing_0: image, now_playing_1: image, now_playing_black: image },
        g_dragndrop_rowId: -1, g_dragndrop_bottom: false, g_resizing: { showResizeBorder: () => false },
        cScrollBar: { enabled: false }, pman: { state: 0 }, getTrackInfosState: () => 2,
        g_time_remaining: '3:33', g_elapsed_seconds: 100, g_total_seconds: 213, recalculate_time: false,
        g_radio_title: 'Radio title', g_radio_artist: 'Radio artist', ww: panel.w, wh: panel.h,
        gdi: { CreateImage(w, h) { assert.ok(w > 0 && h > 0); return { ...image, GetGraphics: () => gr, ReleaseGraphics: noop }; } }
    });
    vm.runInContext(scaling + '\nfunction smoothPx(n) { return EoleScaling.scale(n); }\n' +
        '(function() {' + section(text, 'this.getAdditionalFields =', 'this.draw = (gr)') +
        section(text, 'this.draw = (gr)', 'this.selectGroupTracks = function') + '}).call(panel);', host);
    function draw(fields = panel.rows[0].infos) {
        panel.rows[0].infos = fields;
        delete panel.rows[0].artist_part_w;
        delete panel.rows[0].title_part_w;
        calls.length = 0; host.repaint_main = true; panel.draw(gr);
        return calls.map(c => [...c]);
    }
    return { draw, panel, host, properties, fonts, colors };
}
let cases = 0;
for (const mode of [0, 1, 2, 3, 4, 5, 6, 7]) for (const dark of [false, true]) {
    for (const mini of [false, true]) for (const double of [false, true]) {
        for (const playing of [false, true]) {
            const f = fixture(source, mode, mini, double, dark, playing, 400);
            for (const [codec, bitrate, count, expected] of [
                ['mp3', '320', '1', 'MP3 \u2022 320k'], ['flac', '1042', '0', 'FLAC \u2022 1042k'],
                ['AAC', '256.5', '3', 'AAC \u2022 256.5k'], ['?', '128', '?', '128k'],
                ['opus', '?', null, 'OPUS'], ['', '', '', ''], [null, undefined, '?', ''],
                ['   ', '0', '(1)', ''], ['flac', '-1', '1', 'FLAC'], ['aac', 'bad', '', 'AAC']
            ]) {
                const fields = ['1', '3:33', '0', '', count, bitrate, codec];
                const draws = f.draw(fields);
                if (!mini || !double) {
                    let extras = String(count);
                    extras += (extras !== '' ? ' - ' : '') + codec;
                    extras += (extras !== '' ? ' - ' : '') + bitrate + 'k';
                    const artist = (double ? '' : ' - ') + 'Artist  (' + extras + ')';
                    assert.ok(draws.some(c => c[0] === artist), 'Legacy artist/metadata format retained');
                    assert.ok(!draws.some(c => c[1].name === 'min1' && c[2] === f.colors.faded_txt), 'No extra column outside two-row Mini');
                } else {
                    const technical = draws.filter(c => c[1].name === 'min1' && c[2] === f.colors.faded_txt);
                    assert.equal(technical.length, expected ? 1 : 0, 'One technical draw for the current track');
                    const artist = draws.find(c => c[1].name === 'italicmin1' && c[2] === f.colors.fadedsmall_txt);
                    const suffix = /^\d+$/.test(String(count ?? '')) ? ' (' + count + ')' : '';
                    assert.equal(artist[0], 'Artist' + suffix);
                    assert.ok(artist[7] & flags.DT_END_ELLIPSIS);
                    if (expected) {
                        const call = technical[0];
                        assert.equal(call[0], expected); assert.ok(call[7] & flags.DT_RIGHT);
                        assert.equal(call[4], artist[4]); assert.ok(call[5] > 0);
                        assert.ok(artist[3] + artist[5] <= call[3]);
                        assert.ok(call[3] >= 0 && call[3] + call[5] <= f.panel.w);
                    }
                }
                const duration = draws.find(c => c[0] === '3:33' && c[1].name === 'normal');
                assert.equal(duration && duration[7] & flags.DT_RIGHT, 0);
                assert.equal(duration[3] + 2 * f.fonts.normal.Size, f.panel.w - 8);
                cases++;
            }
            if (mini && double) {
                for (const key of ['showCodec', 'showBitrate', 'showPlaycount']) {
                    f.properties[key] = false;
                    const fields = ['1', '3:33', '0', '', '1', '320', 'mp3'];
                    const draws = f.draw(fields);
                    const expected = key === 'showCodec' ? '320k' : key === 'showBitrate' ? 'MP3' : 'MP3 \u2022 320k';
                    assert.ok(draws.some(c => c[0] === expected));
                    if (key === 'showPlaycount') assert.ok(draws.some(c => c[0] === 'Artist'));
                    f.properties[key] = true;
                }
                f.properties.showCodec = f.properties.showBitrate = false;
                assert.ok(!f.draw().some(c => c[1].name === 'min1' && c[2] === f.colors.faded_txt));
            }
        }
    }
}
// Exercise the real artwork progress path and long artist text at a narrow width.
for (const playing of [false, true]) {
    const f = fixture(source, 0, true, true, true, playing, 180, playing);
    f.panel.rows[0].selected = true;
    f.properties.doubleRowShowCover = true;
    Object.assign(f.panel.groups[0], { cover_type: 1, cover_img: null });
    f.panel.groups[0].tracks[0][0] = 'Long artist '.repeat(30);
    const calls = f.draw();
    const technical = calls.find(c => c[0] === 'MP3 \u2022 320k');
    assert.ok(technical && technical[3] >= 0 && technical[3] + technical[5] <= f.panel.w);
    const artistText = f.panel.groups[0].tracks[0][0] + ' (1)';
    const artistCalls = calls.filter(c => c[0] === artistText);
    assert.equal(artistCalls.filter(c => c[2] === f.colors.fadedsmall_txt).length, 1, 'Long artist is drawn normally');
    assert.equal(artistCalls.filter(c => c[2] === f.colors.albumartprogressbar_txt).length, playing ? 1 : 0, 'Playing long artist has progress overlay text');
    assert.equal(artistCalls.length, playing ? 2 : 1, 'Only current-scenario artist draws');
    for (const call of artistCalls) {
        assert.equal(call[1], f.fonts.italicmin1);
        assert.ok(call.slice(3, 7).every(Number.isFinite));
        assert.ok(call[3] >= 0 && call[5] > 0 && call[3] + call[5] <= technical[3]);
        assert.equal(call[4], technical[4]);
        assert.equal(call[6], technical[6]);
    }
}
console.log('PASS: ' + cases + ' real track-row draws; modes/themes/scales, dynamic metadata, settings, progress and legacy rendering');
