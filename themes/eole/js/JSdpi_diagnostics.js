/* Temporary, read-only probes. No properties, layout changes or reply messages. */
var EoleDpiDiagnostics = (function () {
    var lastSize = null, lastClick = null;
    function probe(fn) {
        try {
            var value = fn();
            return typeof value === 'undefined' ? 'unavailable' : value;
        } catch (e) { return 'unavailable: ' + String(e); }
    }
    function dimensions() { return { width: window.Width, height: window.Height }; }
    function fontInfo(font) { return { name: font.Name, size: font.Size, style: font.Style }; }
    function measure(font) {
        var bitmap = gdi.CreateImage(512, 128), gr = null;
        try {
            gr = bitmap.GetGraphics();
            return {
                width: probe(function () { return gr.CalcTextWidth('Eole HiDPI 0123456789', font); }),
                height: probe(function () { return gr.CalcTextHeight('Eole HiDPI 0123456789', font); })
            };
        } finally { if (gr) bitmap.ReleaseGraphics(gr); }
    }
    return {
        sized: function () { lastSize = probe(dimensions); },
        clicked: function (x, y) { lastClick = { x: x, y: y, area: 'TitleBar, last left-button down' }; },
        report: function (role, request) {
            // A diagnostic API failure must never break normal menu/layout handling.
            probe(function () {
                var report = {
                    request: request, role: role,
                    dpi: probe(function () { return window.DPI; }),
                    factor: probe(function () {
                        var dpi = window.DPI;
                        return typeof dpi === 'number' && dpi > 0 ? dpi / 96 : 'unavailable';
                    }),
                    lastOnSize: lastSize || 'No on_size observed; resize the player and retry',
                    currentSize: probe(dimensions),
                    click: lastClick,
                    testText: 'Eole HiDPI 0123456789',
                    scalingMode: probe(function () { return EoleScaling.getMode(); }),
                    scalingFactor: probe(function () { return EoleScaling.getFactor(); }),
                    scaled100: probe(function () { return EoleScaling.scale(100); }),
                    cuiFont: probe(function () { return fontInfo(window.GetFontCUI(FontTypeCUI.items)); }),
                    cuiText: probe(function () { return measure(window.GetFontCUI(FontTypeCUI.items)); })
                };
                if (role === 'TitleBar') {
                    report.eoleFont = probe(function () { return fontInfo(g_font.normal); });
                    report.eoleText = probe(function () { return measure(g_font.normal); });
                    report.fontAdjustment = globalProperties.fontAdjustement;
                    report.panelFontAdjustment = properties.panelFontAdjustement;
                } else {
                    report.eoleFont = 'Not applicable: layout container does not run get_font()';
                    report.topBar = probe(function () {
                        var panel = window.GetPanel('top_bar');
                        // Optional getters: do not substitute the requested Move rectangle.
                        return {
                            width: probe(function () { return panel.Width; }),
                            height: probe(function () { return panel.Height; })
                        };
                    });
                }
                console.log('[Eole DPI diagnostics] ' + JSON.stringify(report));
            });
        }
    };
}());
