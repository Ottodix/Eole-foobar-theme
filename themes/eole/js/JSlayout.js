/* Geometry from Eole's Panel Stack Splitter scripts. Coordinates are panel-local. */
var EoleLayout = {
    controlsHeight: function (s) {
        return s.layout_state === 0 ? !s.mini_controlbar ? 72 : s.showtrackinfo_big ? 54 : 47 : s.showtrackinfo_small ? 51 : 43;
    },
    calculate: function (kind, w, h, s, playlistHeaderHeight, titleBarHeight, controlsHeight) {
        var panels = {};
        function place(name, visible, x, y, width, height) {
            panels[name] = { visible: !!visible, rect: [x, y, Math.max(0, width), Math.max(0, height)] };
        }
        var full = s.layout_state === 0;
        var view = s.main_panel_state;
        var side = [s.nowplayinglib_state, s.nowplayingplaylist_state, s.nowplayingbio_state, s.nowplayingvisu_state, s.nowplayinglyrics_state];
        var infos = [s.trackinfoslib_state, s.trackinfosplaylist_state, s.trackinfosbio_state, s.trackinfosvisu_state, s.trackinfoslyrics_state];
        if (kind === 'root') {
            var top = !s.compacttitlebar || !full ? 64 : s.compacttitlebar === 1 ? 36 : 50;
            if (typeof titleBarHeight === 'number') top = titleBarHeight;
            var controls = typeof controlsHeight === 'number' ? controlsHeight : EoleLayout.controlsHeight(s);
            var width = full ? Math.min(s.rightplaylist_width, w) : w;
            var infoHeight = infos[view] === 0 ? 0 : Math.min(Math.floor((h-top-controls) / 2), s.trackinfostext_state ? width + 41 : width);
            var body = h - top - controls;
            place('top_bar', true, 0, 0, w, top);
            place('controls', true, 0, h - controls, w, controls);
            ['library', 'playlists', 'artist_info', 'visualization', 'lyrics'].forEach(function (name, i) {
                place(name, full && view === i, 0, top, side[i] ? w - width : w, body);
            });
            if (full && infos[view] > 0 && s.trackinfostext_state && s.sidebar_cover_metrics) {
                var metrics = s.sidebar_cover_metrics;
                var coverSize = Math.floor(width * 0.825);
                var reserve = Math.min(playlistHeaderHeight * 2,Math.floor(Math.max(0,body) * 0.25));
                infoHeight = Math.max(0,Math.min(Math.ceil(coverSize * metrics[2]) + metrics[1] + metrics[0],body - reserve));
            }
            place('now_playing', !full || side[view], full ? w - width : 0,
                full && infos[view] === 1 ? top + infoHeight : top, width, full ? body - infoHeight : body);
            place('track_infos', full && side[view] && infos[view] > 0, w - width,
                infos[view] === 1 ? top : h - controls - infoHeight, width, Math.min(infoHeight, body));
        } else if (kind === 'controls') {
            var cover = full ? s.coverpanel_state_big : s.coverpanel_state_mini;
            place('WSHcoverpanel', cover, 0, 0, h, h);
            place('WSHcontrols', true, cover ? h : 0, 0, cover ? w - h : w, h);
        } else if (kind === 'library') {
            var filter = s.libraryfilter_state;
            var left = filter ? Math.min(s.libraryfilter_width, Math.max(0, w - 1)) : 0;
            place('WSHfilter', filter && !s.librarytree, 0, 0, left, h);
            place('WSHlibrary_tree', filter && s.librarytree, 0, 0, left, h);
            place('graphic_browser', true, left, 0, w - left, h);
        } else if (kind === 'playlists') {
            var manager = Math.min(s.playlistpanel_width, Math.max(0, w - 1));
            place('playlist_manager', true, 0, 0, manager, h);
            place('playlist_panel', true, manager, 0, w - manager, h);
        } else if (kind === 'playlist_panel') {
            var state = s.filters_panel_state;
            var heights = [0, Math.floor(h / 10) * 2, Math.floor(h / 10) * 3, Math.floor(h / 5) * 2, Math.floor(h / 5) * 3, h];
            var headerHeight = typeof playlistHeaderHeight === 'number' ? playlistHeaderHeight : 40;
            var resizable = state > 0 && state < 5 && full && view === 1;
            var available = h;
            var filtersHeight = heights[state];
            if (resizable) {
                var minimum = Math.min(headerHeight * 2, Math.floor(available * 0.4));
                var maximum = available - Math.min(headerHeight * 3, Math.ceil(available * 0.6));
                if (typeof s.filters_panel_ratio === 'number' && isFinite(s.filters_panel_ratio) && s.filters_panel_ratio >= 0 && s.filters_panel_ratio <= 1)
                    filtersHeight = Math.round(available * s.filters_panel_ratio);
                filtersHeight = Math.max(minimum, Math.min(maximum, filtersHeight));
            }
            place('filters', state > 0, 0, 0, w, filtersHeight);
            place('playlist', state < 5, 0, filtersHeight, w, h - filtersHeight);
        } else if (kind === 'filters') {
            var active = [s.filter1_state, s.filter2_state, s.filter3_state];
            // The original script always keeps filter 3 when filters 1 and 2 are off.
            if (!active[0] && !active[1]) active[2] = 1;
            var count = active.filter(Boolean).length, unit = Math.floor(w / count), x = 0, remaining = count;
            active.forEach(function (visible, i) {
                var width = visible ? --remaining === 0 ? w - x : unit : 0;
                place('filter' + (i + 1), visible, x, 0, width, h);
                x += width;
            });
        } else if (kind === 'playlist') {
            var header = typeof playlistHeaderHeight === 'number' ? playlistHeaderHeight : 40;
            place('playlist_header', true, 0, 0, w, Math.min(header, h));
            place('ELPlaylist', true, 0, header, w, h - header);
        } else if (kind === 'artist_info') {
            place('bio', true, 0, 0, w, h);
        } else if (kind === 'lyrics') {
            // The header stays hidden: its script only passes the theme colours to ESLyric.
            place('lyrics_header', false, 0, 0, w, 0);
            place('ESLyric', true, 0, 0, w, h);
        } else throw new Error('Unknown Eole container: ' + kind);
        return panels;
    }
};

if (typeof module !== 'undefined') module.exports = EoleLayout;

if (typeof window !== 'undefined' && typeof eoleContainer !== 'undefined') {
    include(fb.ProfilePath + 'themes\\eole\\js\\JSdpi_diagnostics.js');
    // Only this container owns the horizontal Filters/Playlist boundary.
    var sidebarCoverMetrics = null, firstRootPaint = eoleContainer === 'root';
    var playlistSplitter = eoleContainer === 'playlist_panel' ? {
        ratio: window.GetProperty('PLAYLIST: Filter height ratio', -1),
        preset: window.GetProperty('PLAYLIST: Filter height preset', -1),
        y: 0, size: 0, drag: null
    } : null;
    var sideSplitter = null;
    function finishSideResize() {
        if (!sideSplitter) return;
        var setting = sideSplitter.setting, value = setting.value;
        setting.value = sideSplitter.original;
        sideSplitter = null;
        setting.setValue(value, false);
    }
    function resizeSide(info) {
        if (!Array.isArray(info) || info.length !== 6) return;
        var name = info[1], setting = eoleStates.find(function (s) { return s.name === name; });
        if (!setting || !(eoleContainer === 'root' && name === 'rightplaylist_width' || eoleContainer === 'library' && name === 'libraryfilter_width' || eoleContainer === 'playlists' && name === 'playlistpanel_width')) return;
        if (info[0] === 'up' || !globalProperties.enableResizableBorders) { finishSideResize(); return; }
        var state = layoutState(), view = state.main_panel_state;
        var shown = name === 'rightplaylist_width' ? [state.nowplayinglib_state, state.nowplayingplaylist_state, state.nowplayingbio_state, state.nowplayingvisu_state, state.nowplayinglyrics_state][view] : name === 'libraryfilter_width' ? view === 0 && state.libraryfilter_state : view === 1;
        if (state.layout_state !== 0 || !shown) { finishSideResize(); return; }
        var right = name === 'rightplaylist_width';
        var visible = Math.min(setting.value, Math.max(0, window.Width - (right ? 2 : 1)));
        var boundary = right ? window.Width - visible - 1 : visible;
        var pointer = boundary + info[3] - (info[2] === 'right' ? info[4] : 0);
        if (info[0] === 'down') {
            finishSideResize();
            sideSplitter = { setting: setting, original: setting.value, offset: pointer - boundary };
        } else if (info[0] === 'move' && sideSplitter && sideSplitter.setting === setting) {
            if (!(info[5] & 1)) { finishSideResize(); return; }
            var maximum = Math.max(setting.min_value, Math.min(setting.max_value, window.Width - setting.min_value));
            var value = Math.max(Math.min(setting.min_value, maximum), Math.min(maximum, Math.round(right ? window.Width - 1 - pointer + sideSplitter.offset : pointer - sideSplitter.offset)));
            if (value === setting.value) return;
            var previous = boundary;
            setting.value = value;
            updateLayout(true);
            visible = Math.min(value, Math.max(0, window.Width - (right ? 2 : 1)));
            boundary = right ? window.Width - visible - 1 : visible;
            var repaintLeft = Math.max(0, Math.min(previous, boundary));
            var repaintWidth = Math.min(window.Width - repaintLeft, Math.abs(boundary - previous) + 1);
            if (repaintWidth > 0 && window.Height > 0) window.RepaintRect(repaintLeft, 0, repaintWidth, window.Height);
            window.NotifyOthers("side_panels_resized", null);
        }
    }
    function layoutState() {
        var s = {};
        eoleStates.forEach(function (state) { s[state.name] = state.value; });
        if (playlistSplitter && playlistSplitter.preset === s.filters_panel_state)
            s.filters_panel_ratio = playlistSplitter.ratio;
        if (sidebarCoverMetrics) s.sidebar_cover_metrics = sidebarCoverMetrics;
        return s;
    }
    function updateLayout(dragging) {
        var state = layoutState();
        var top = !state.compacttitlebar || state.layout_state !== 0 ? 64 : state.compacttitlebar === 1 ? 36 : 50;
        var plan = EoleLayout.calculate(eoleContainer, window.Width, window.Height, state, EoleScaling.scale(40), EoleScaling.scale(top), EoleScaling.scale(EoleLayout.controlsHeight(state)));
        var previousSplitY = playlistSplitter ? playlistSplitter.y : 0;
        if (playlistSplitter) {
            if (dragging && plan.filters.rect[3] === playlistSplitter.y) return;
            playlistSplitter.y = plan.filters.rect[3];
            playlistSplitter.size = state.layout_state === 0 && state.main_panel_state === 1 && state.filters_panel_state > 0 && state.filters_panel_state < 5 ? Math.min(window.Height, EoleScaling.scale(7)) : 0;
            if (!playlistSplitter.size) playlistSplitter.drag = null;
        }
        Object.keys(plan).forEach(function (name) {
            var child, p = plan[name];
            // columnsUI_eole_x64.fcl has no visualization child, only the _visualization layout does.
            try { child = window.GetPanel(name); } catch (e) { if (name !== 'visualization') throw e; return; }
            child.ShowCaption = false;
            child.Locked = true;
            if (dragging && sideSplitter && (!p.visible || eoleContainer === 'root' && (name === 'top_bar' || name === 'controls'))) return;
            child.Move(p.rect[0], p.rect[1], p.rect[2], p.rect[3]);
            child.Show(p.visible);
        });
        if (dragging && playlistSplitter) {
            var repaintTop = Math.min(previousSplitY, playlistSplitter.y);
            var repaintHeight = Math.min(window.Height - repaintTop, Math.abs(playlistSplitter.y - previousSplitY) + EoleScaling.scale(40));
            if (repaintHeight > 0 && window.Width > 0) window.RepaintRect(0, repaintTop, window.Width, repaintHeight);
            window.NotifyOthers('playlist_filters_resized', null);
        } else if (!dragging || !sideSplitter) window.Repaint();
    }
    function overPlaylistSplitter(x, y) {
        return playlistSplitter && playlistSplitter.size > 0 && x >= 0 && x < window.Width &&
            y >= playlistSplitter.y && y < playlistSplitter.y + playlistSplitter.size;
    }
    function on_mouse_lbtn_down(x, y) {
        if (overPlaylistSplitter(x, y) && globalProperties.enableResizableBorders)
            playlistSplitter.drag = { offset: y - playlistSplitter.y, moved: false };
    }
    function on_mouse_move(x, y, mask) {
        if (!playlistSplitter) return;
        if (playlistSplitter.drag) {
            if (!(mask & 1)) { on_mouse_lbtn_up(x, y); return; }
            playlistSplitter.preset = filters_panel_state.value;
            playlistSplitter.ratio = Math.max(0, Math.min(1, (y - playlistSplitter.drag.offset) / Math.max(1, window.Height)));
            var previous = playlistSplitter.y;
            updateLayout(true);
            if (playlistSplitter.y !== previous) playlistSplitter.drag.moved = true;
        }
        window.SetCursor(globalProperties.enableResizableBorders && (playlistSplitter.drag || overPlaylistSplitter(x, y)) ? IDC_SIZENS : IDC_ARROW);
    }
    function on_mouse_lbtn_up(x, y) {
        if (!playlistSplitter || !playlistSplitter.drag) return;
        var moved = playlistSplitter.drag.moved;
        playlistSplitter.drag = null;
        if (moved) {
            playlistSplitter.ratio = playlistSplitter.y / Math.max(1, window.Height);
            var presets = [0, 0.2, 0.3, 0.4, 0.6], nearest = 1;
            for (var i = 2; i < presets.length; i++)
                if (Math.abs(presets[i] - playlistSplitter.ratio) < Math.abs(presets[nearest] - playlistSplitter.ratio)) nearest = i;
            playlistSplitter.preset = nearest;
            window.SetProperty('PLAYLIST: Filter height ratio', playlistSplitter.ratio);
            window.SetProperty('PLAYLIST: Filter height preset', nearest);
            filters_panel_state.setValue(nearest, false);
        }
        window.SetCursor(globalProperties.enableResizableBorders && overPlaylistSplitter(x, y) ? IDC_SIZENS : IDC_ARROW);
    }
    function on_mouse_leave() {
        if (playlistSplitter && !playlistSplitter.drag) window.SetCursor(IDC_ARROW);
    }
    function on_focus(focused) {
        if (!focused) { on_mouse_lbtn_up(-1, -1); finishSideResize(); }
    }
    function on_size() {
        finishSideResize();
        updateLayout();
        EoleDpiDiagnostics.sized();
    }
    function on_notify_data(name, info) {
        if (name === 'side_panel_splitter') { resizeSide(info); return; }
        if (name === 'enableResizableBorders') {
            globalProperties.enableResizableBorders = info;
            window.SetProperty("GLOBAL enableResizableBorders", info);
            if (!info) finishSideResize();
            return;
        }
        if (name === 'playlist_filters_splitter') {
            if (playlistSplitter && Array.isArray(info) && info.length === 4) {
                var x = info[1], y = playlistSplitter.y + info[2];
                if (info[0] === 'down') on_mouse_lbtn_down(x, y);
                else if (info[0] === 'move') on_mouse_move(x, y, info[3]);
                else if (info[0] === 'up') on_mouse_lbtn_up(x, y);
            }
            return;
        }
        if (name === 'playlist_filters_toggle') {
            if (playlistSplitter) {
                on_mouse_lbtn_up(-1, -1);
                if (filters_panel_state.isActive() && filters_panel_state.isMaximumValue()) {
                    filters_panel_state.setValue(3, false);		
                } else if (filters_panel_state.isActive()) {
                    playlistSplitter.ratio = playlistSplitter.y / Math.max(1, window.Height);
                    playlistSplitter.preset = filters_panel_state.value;
                    window.SetProperty('PLAYLIST: Filter height ratio', playlistSplitter.ratio);
                    window.SetProperty('PLAYLIST: Filter height preset', playlistSplitter.preset);
                    filters_panel_state.setValue(0, false);
                } else {
                    var restore = playlistSplitter.preset > 0 && playlistSplitter.preset <= filters_panel_state.max_value ? playlistSplitter.preset : 1;
                    filters_panel_state.setValue(restore, false);
                }
                updateLayout();
            }
            return;
        }
        if (name === 'sidebar_cover_metrics') {
            if (eoleContainer !== 'root' || typeof info !== 'string') return;
            var metrics = info.split(":").map(Number);
            if (metrics.length !== 3 || !metrics.every(function(n) { return isFinite(n) && n >= 0; })) return;
            if (!sidebarCoverMetrics || metrics.some(function(n,i) { return n !== sidebarCoverMetrics[i]; })) {
                sidebarCoverMetrics = metrics;
                updateLayout();
            }
            return;
        }
        if (EoleScaling.onNotify(name, info)) {
            finishSideResize();
            if (eoleContainer === 'playlist' || eoleContainer === 'root' || playlistSplitter) updateLayout();
            return;
        }
        if (name === 'eole_dpi_diagnostics_request') {
            if (eoleContainer === 'root') EoleDpiDiagnostics.report('root', info);
            return;
        }
        var state = eoleStates.find(function (s) { return s.name === name; });
        if (playlistSplitter && (name === 'main_panel_state' || name === 'layout_state')) on_mouse_lbtn_up(-1, -1);
        if (state) finishSideResize();
        if (state) state.value = info;
        if (state || name === 'eole_layout_changed') updateLayout();
    }
    function on_paint(gr) {
        if (firstRootPaint) {
            firstRootPaint = false;
            if (!sidebarCoverMetrics) window.NotifyOthers("sidebar_cover_metrics_request", null);
        }
    }
    updateLayout();
    if (eoleContainer === 'root') window.NotifyOthers("sidebar_cover_metrics_request", null);
}
