// Typography is opt-in for this panel; common fonts and tooltip remain untouched.
var browserEmptyText = {};
var browserFonts = {}, browserFontSize = 12, browserDateFont = null;
function updateBrowserFonts() {
    get_font();
    var dpi = Number(window.DPI), ratio = 1, source = null;
    if (g_instancetype === 0 && isFinite(dpi) && dpi > 0) {
        try { source = window.GetFontCUI(FontTypeCUI.items); } catch (e) {}
        if (source && isFinite(source.Size) && source.Size > 0) ratio = EoleScaling.getFactor() / (dpi / 96);
    }
    Object.keys(g_font).forEach(function(key) {
        var font = g_font[key];
        if (font && typeof font.Size === 'number') browserFonts[key] = ratio === 1 ? font : gdi.Font(font.Name, Math.max(1, font.Size * ratio), font.Style);
    });
    browserFontSize = Math.max(1, g_fsize * ratio);
    browserDateFont = gdi.Font('Segoe UI', browserFontSize, 2);
    browserEmptyText = {};
}
function invalidateBrowserText() {
    brw.get_metrics_called = false;
    brw.max_duration_length = 0;
    brw.fontDate = browserDateFont;
    brw.groups.forEach(function(group) { delete group.firstRowLength; delete group.secondRowLength; });
    g_headerbar.RightTextLength = g_headerbar.mainTxtLength = -1;
    g_showlist.genreTextLength = g_showlist.timeTextLength = 0;
    delete g_showlist.firstRowLength; delete g_showlist.secondRowLength;
    g_showlist.rows_.forEach(function(row) {
        ['title_length','artist_length','playcount_length','secondLine_length','rating_length','tracknumber_w'].forEach(function(key) { row[key] = 0; });
    });
    g_showlist.onFontChanged();
    g_filterbox.onFontChanged();
}
// Panel-local logical geometry; fonts and mouse coordinates are already physical.
function browserImage(image) { return EoleScaling.getFactor() === 1 ? image : image.Resize(Math.max(1, EoleScaling.scale(image.Width)), Math.max(1, EoleScaling.scale(image.Height)), 2); }
var browserScrollBase = Object.assign({}, cScrollBar);
var browserScroll = Object.assign({}, cScrollBar);
function browserGrid(width, logicalCover, logicalMargin, dense, fontSize) {
    var w = Math.max(1, width), size = Math.max(1, EoleScaling.scale(logicalCover));
    var columns, margin, cell, row;
    if (dense) {
        columns = Math.max(1, Math.ceil(w / size));
        size = Math.max(1, size - Math.round((columns * size - w) / columns));
        margin = 0; cell = row = size;
    } else {
        margin = Math.min(EoleScaling.scale(logicalMargin), Math.max(0, Math.floor((w - 1) / 2)));
        size = Math.min(size, Math.max(1, w - 2 * margin));
        columns = Math.max(1, Math.floor((w - 2 * margin) / size));
        while (columns > 1 && w - columns * size < margin * (columns + 1)) columns--;
        margin = Math.round((w - size * columns) / (columns + 1));
        cell = size + margin; margin = Math.round(margin / 2);
        row = fontSize * 2 + size + EoleScaling.scale(30);
    }
    return {coverRealWith:size,totalColumns:columns,marginLR:margin,thumbnailWidth:cell,rowHeight:row};
}
function refreshBrowserScale() {
    updateBrowserFonts();
    invalidateBrowserText();
    var anchor = scroll_ / Math.max(1, brw.rowHeight) * brw.totalColumns;
    var expandedIdx = g_showlist.idx, columnsOffset = g_showlist.columnsOffset;
    brw.on_init(); brw.showheaderbar();
    g_headerbar.setButtons();
    g_filterbox.getImages();
    brw.refresh_thumbnails(); brw.refresh_shadows();
    first_on_size = true;
    on_size(window.Width, window.Height);
    if (expandedIdx > -1 && g_showlist.idx === expandedIdx)
        g_showlist.setColumnsOffset(Math.max(0, Math.min(columnsOffset, g_showlist.totalCols - g_showlist.totalColsVis)));
    scroll = scroll_ = g_scrollbar.check_scroll(anchor / Math.max(1, brw.totalColumns) * brw.rowHeight);
    g_scrollbar.setCursor(brw.totalRowsVis * brw.rowHeight, brw.rowHeight * brw.rowsCount, scroll);
    window.Repaint();
}
var found=false;
var doubleClick=false;
var now_playing_img1 = gdi.LoadSVG(theme_img_path + "\\icons\\playing_track_1.svg",EoleScaling.scale(24));
var now_playing_img0 = gdi.LoadSVG(theme_img_path + "\\icons\\playing_track_0.svg",EoleScaling.scale(24));
var now_playing_progress1 = gdi.LoadSVG(theme_img_path + "\\icons\\white\\playing_track_1.svg",EoleScaling.scale(24));
var now_playing_progress0 = gdi.LoadSVG(theme_img_path + "\\icons\\white\\playing_track_0.svg",EoleScaling.scale(24));
var FocusOnNowPlaying=false;
var Update_Required_function="";
var randomStartTime = 0;

// Album-art list tint: keep the cover's overall light/dark mood, but choose a usable color instead of blindly trusting its largest cluster.
function coverTintHsl(r, g, b) {
	var max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255;
	var l = (max + min) / 2, d = max - min, h = 0, sat = 0;
	if(d > 0) {
		sat = d / (1 - Math.abs(2 * l - 1));
		if(max === r / 255) h = ((g - b) / 255 / d % 6 + 6) % 6;
		else if(max === g / 255) h = (b - r) / 255 / d + 2;
		else h = (r - g) / 255 / d + 4;
		h /= 6;
	}
	return {h:h, s:sat, l:l};
}
function readCoverTintPalette(image, maxColors) {
	var list = [];
	if(typeof image.GetColourSchemeJSONV2 === "function") {
		try { list = JSON.parse(image.GetColourSchemeJSONV2(maxColors)) || []; } catch(e) { list = []; }
	}
	if(!list.length && typeof image.GetColourSchemeJSON === "function") {
		try { list = JSON.parse(image.GetColourSchemeJSON(maxColors)) || []; } catch(e) { list = []; }
	}
	if(!list.length) {
		try { list = (image.GetColourScheme(maxColors) || []).map(function(col) { return {col:col, freq:1}; }); } catch(e) { list = []; }
	}
	var palette = [];
	for(var i = 0; i < list.length; i++) {
		var entry = list[i], col = typeof entry === "number" ? entry : entry && entry.col;
		if(typeof col !== "number") continue;
		var r = getRed(col), g = getGreen(col), b = getBlue(col), hsl = coverTintHsl(r, g, b);
		var freq = entry && typeof entry === "object" ? Number(entry.freq) : NaN;
		if(!(freq > 0)) freq = 1;
		var brightness = Math.sqrt(0.299 * r * r + 0.587 * g * g + 0.114 * b * b) / 255;
		var high = Math.max(r, g, b), low = Math.min(r, g, b);
		// Perceptual chroma (OKLab/OKLCH): stable for dark colors, unlike HSL saturation.
		var lin = [r / 255, g / 255, b / 255];
		for(var c = 0; c < 3; c++) lin[c] = lin[c] <= 0.04045 ? lin[c] / 12.92 : Math.pow((lin[c] + 0.055) / 1.055, 2.4);
		var okL = Math.cbrt(0.4122214708 * lin[0] + 0.5363325363 * lin[1] + 0.0514459929 * lin[2]), okM = Math.cbrt(0.2119034982 * lin[0] + 0.6806995451 * lin[1] + 0.1073969566 * lin[2]), okS = Math.cbrt(0.0883024619 * lin[0] + 0.2817188376 * lin[1] + 0.6299787005 * lin[2]);
		var okA = 1.9779984951 * okL - 2.428592205 * okM + 0.4505937099 * okS, okB = 0.0259040371 * okL + 0.7827717662 * okM - 0.808675766 * okS;
		palette.push({r:r, g:g, b:b, h:hsl.h, s:hsl.s, l:hsl.l, purity:high > 0 ? (high - low) / high : 0, brightness:brightness, range:high - low, chroma:Math.sqrt(okA * okA + okB * okB), okHue:(Math.atan2(okB, okA) * 180 / Math.PI + 360) % 360, okLightness:0.2104542553 * okL + 0.793617785 * okM - 0.0040720468 * okS, okA:okA, okB:okB, freq:freq});
	}
	return palette;
}
function coverTintLuma(color) {
	var c = [getRed(color) / 255, getGreen(color) / 255, getBlue(color) / 255];
	for(var i = 0; i < 3; i++) c[i] = c[i] <= 0.04045 ? c[i] / 12.92 : Math.pow((c[i] + 0.055) / 1.055, 2.4);
	return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function coverTintFromOkLab(L, a, b, clampOut) {
	var l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3), m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3), s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
	var lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
	if(!clampOut && (Math.min(lin[0], lin[1], lin[2]) < 0 || Math.max(lin[0], lin[1], lin[2]) > 1)) return null;
	return lin.map(function(v) { v = Math.max(0, Math.min(1, v)); return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); });
}
function coverTintHslResult(h, s, l) { return {h:h, s:s, l:l, lightBg:coverTintLuma(HSL2RGB(h, s, l, "RGB")) > 0.20}; }
function coverTintResult(rgb) {
	var hsl = coverTintHsl(rgb[0], rgb[1], rgb[2]), back = HSL2RGB(hsl.h * 100, hsl.s * 100, hsl.l * 100, "RGB");
	return {h:hsl.h * 100, s:hsl.s * 100, l:hsl.l * 100, lightBg:coverTintLuma(back) > 0.20};
}
function coverTintNeutralMix(palette, total, light) {
	// One neutral-substrate model for both ends: neutral area forms the actual base colour; the strongest small chromatic contributor is the dye. Dark substrates accept a little more dye so it stays visible on near-black; light substrates accept less so the result stays near-white. Mixing happens in OKLab, so a black base becomes a very dark tint and a white base becomes a pale tint with the same rule.
	var baseW = 0, baseL = 0, baseA = 0, baseB = 0, accent = null, accentScore = 0;
	for(var i = 0; i < palette.length; i++) {
		var p = palette[i], w = p.freq / total, neutral = light ? p.okLightness >= 0.82 && p.chroma <= 0.06 : p.brightness < 0.08 && p.chroma < 0.02;
		if(neutral) { baseW += w; baseL += w * p.okLightness; baseA += w * p.okA; baseB += w * p.okB; }
		if(w >= 0.01 && p.chroma >= 0.03 && w * p.chroma > accentScore) { accentScore = w * p.chroma; accent = p; }
	}
	if(!(baseW > 0) || !accent) return null;
	var baseMeanL = baseL / baseW, baseMeanA = baseA / baseW, baseMeanB = baseB / baseW;
	// Same mixture on both ends. On a light base, chroma-proportional dye is enough. On a dark base the dye amount is raised to reach a very dark perceptual lightness, retaining only 17% of its chroma. Substrate lightness blends the two continuously.
	var dyeGain = 0.90 + 0.03 * (1 - baseMeanL), alpha = Math.min(0.16, accent.chroma * dyeGain);
	var lightL = (1 - alpha) * baseMeanL + alpha * accent.okLightness, lightA = (1 - alpha) * baseMeanA + alpha * accent.okA, lightB = (1 - alpha) * baseMeanB + alpha * accent.okB;
	var targetDarkL = 0.120 + 0.072 * accent.okLightness, darkWeight = Math.max(0, Math.min(0.8, (targetDarkL - baseMeanL) / Math.max(0.001, accent.okLightness - baseMeanL)));
	var darkL = (1 - darkWeight) * baseMeanL + darkWeight * accent.okLightness, darkA = (1 - darkWeight) * baseMeanA + darkWeight * accent.okA, darkB = (1 - darkWeight) * baseMeanB + darkWeight * accent.okB;
	var darkChroma = Math.sqrt(darkA * darkA + darkB * darkB), targetDarkC = accent.chroma * 0.24; if(darkChroma > 0) { darkA *= targetDarkC / darkChroma; darkB *= targetDarkC / darkChroma; }
	var darkInfluence = Math.max(0, Math.min(1, (0.55 - baseMeanL) / 0.40));
	var mixL = lightL + (darkL - lightL) * darkInfluence, mixA = lightA + (darkA - lightA) * darkInfluence, mixB = lightB + (darkB - lightB) * darkInfluence;
	var mixed = coverTintFromOkLab(mixL, mixA, mixB, true);
	if(mixed && darkInfluence > 0) for(var mc = 0; mc < 3; mc++) mixed[mc] = mixed[mc] >= 252 ? 255 : Math.round(mixed[mc] / 4) * 4;
	return mixed ? coverTintResult(mixed) : null;
}
function chooseCoverTint(image) {
	var palette = readCoverTintPalette(image, 8), total = 0, tone = 0, best = null, strong = [], bestScore = 0;
	for(var i = 0; i < palette.length; i++) { total += palette[i].freq; tone += palette[i].freq * palette[i].brightness; }
	if(!palette.length || !(total > 0)) return null;
	tone /= total;
	// 1. Gather chromatic evidence once in OKLCH: area, total chroma mass, and circular hue coherence.
	var ev = [], chromaMass = 0, hueX = 0, hueY = 0;
	for(var i = 0; i < palette.length; i++) { var p = palette[i], w = p.freq / total; if(w < 0.01 || p.chroma < 0.03) continue; ev.push(p); chromaMass += w * p.chroma; var hr = p.okHue * Math.PI / 180; hueX += w * p.chroma * Math.cos(hr); hueY += w * p.chroma * Math.sin(hr); }
	var meanHue = Math.atan2(hueY, hueX) * 180 / Math.PI; if(meanHue < 0) meanHue += 360;
	var coherent = chromaMass > 0 && Math.sqrt(hueX * hueX + hueY * hueY) / chromaMass >= 0.707;
	for(var i = 0; i < ev.length && coherent; i++) { var dh = Math.abs(ev[i].okHue - meanHue); if(dh > 180) dh = 360 - dh; if(dh > 45) coherent = false; }
	// Neutral-accent mix: a dominant black/neutral field keeps its actual dark base and takes only a restrained amount of the strongest small accent as dye.
	var darkNeutralMass = 0; for(var dn = 0; dn < palette.length; dn++) if(palette[dn].brightness < 0.08 && palette[dn].chroma < 0.02) darkNeutralMass += palette[dn].freq / total;
	if(darkNeutralMass >= 0.80) { var darkMix = coverTintNeutralMix(palette, total, false); if(darkMix) return darkMix; }
	var blackAnchor = palette[0].chroma < 0.01 && palette[0].brightness < 0.05 && palette[0].freq / total >= 0.25;
	function evidenceColor() { var r = 0, g = 0, b = 0; for(var n = 0; n < ev.length; n++) { r += ev[n].r * ev[n].freq; g += ev[n].g * ev[n].freq; b += ev[n].b * ev[n].freq; } var sum = 0; for(var n = 0; n < ev.length; n++) sum += ev[n].freq; return coverTintHsl(r / sum, g / sum, b / sum); }
	function deepResult(hue, sat) { return coverTintHslResult(hue * 100, sat, 24); }
	// 2. Very dark coherent colors keep their hue in the common deep band. More chroma mass means the whole palette is colorful enough to retain a richer tint.
	if(coherent && (tone <= 0.22 || (tone <= 0.30 && blackAnchor && chromaMass >= 0.02))) return deepResult(evidenceColor().h, Math.min(67, 38 + Math.max(0, chromaMass - 0.062) * 3150));
	// A nearly black cover with several incompatible bright accent hues: the black is a stage, not a tint. Among sufficiently chromatic accents, coverage decides first (purity only breaks ties); brightness must not let a smaller highlight outweigh a larger vivid color area. Then apply the deep saturated-highlight treatment.
	if(!coherent && tone <= 0.22 && blackAnchor && palette[0].freq / total >= 0.40) {
		var emblem = null;
		for(var e = 0; e < palette.length; e++) { var ep = palette[e]; if(ep.freq / total < 0.02 || ep.chroma < 0.03 || ep.purity < 0.45) continue; if(!emblem || ep.freq > emblem.freq || (ep.freq === emblem.freq && ep.purity > emblem.purity)) emblem = ep; }
		if(emblem) {
			var colourTotal = 0;
			for(var e = 0; e < palette.length; e++) if(palette[e].chroma >= 0.03 && palette[e].freq / total >= 0.01) colourTotal += palette[e].freq;
			// Many tiny competing accents are a multicolour logo/sprinkle, not a dominant tint. If the leading accent is less than 35% of all chromatic area, keep the neutral black depth instead of arbitrarily electing it.
			if(emblem.freq / colourTotal < 0.35) { var darkBack = HSL2RGB(palette[0].h * 100, palette[0].s * 100 * 0.40, palette[0].l * 100, "RGB"); return {h:palette[0].h * 100, s:palette[0].s * 100 * 0.40, l:palette[0].l * 100, lightBg:coverTintLuma(darkBack) > 0.20}; }
			// Tone-map the selected accent in OKLCH, preserving its perceptual hue without any named-hue rules. A black-heavy cover gets a darker, gamut-safe, less vivid target; larger black coverage pulls target lightness down continuously.
			var blackShare = palette[0].freq / total, targetL = 0.46 - 0.04 * blackShare, targetC = emblem.chroma * 0.70, targetH = emblem.okHue, mappedRGB = null;
			while(targetC >= 0.02) { mappedRGB = coverTintFromOkLab(targetL, targetC * Math.cos(targetH * Math.PI / 180), targetC * Math.sin(targetH * Math.PI / 180), false); if(mappedRGB) break; targetC -= 0.001; }
			if(mappedRGB) return coverTintResult(mappedRGB);
		}
	}
	var familyMembers = [], familyFreq = 0, largestChromatic = 0;
	for(var g = 0; g < palette.length; g++) {
		var gm = palette[g], gmMutedDominant = gm === palette[0] && gm.brightness >= 0.08 && gm.range >= 8;
		if(gm.freq / total < 0.02 || gm.s < 0.10 || (gm.range < 18 && !gmMutedDominant)) continue;
		familyMembers.push(gm); familyFreq += gm.freq;
		if(gm.freq / total > largestChromatic) largestChromatic = gm.freq / total;
	}
	if(tone >= 0.25 && tone < 0.5 && familyFreq / total >= 0.50) {
		// Perceptual continuity: order by OKLab lightness and measure the actual OKLab distance between neighbours. A gradual colour ramp has no large local gap; the old hue/saturation span windows are no longer needed.
		var track = familyMembers.slice().sort(function(a, b) { return a.okLightness - b.okLightness; }), maxStep = 0;
		for(var g = 1; g < track.length; g++) { var dl = track[g].okLightness - track[g-1].okLightness, da = track[g].okA - track[g-1].okA, db = track[g].okB - track[g-1].okB, step = Math.sqrt(dl*dl + da*da + db*db); if(step > maxStep) maxStep = step; }
		if(maxStep <= 0.18) {
		var fr = 0, fg = 0, fb = 0;
			for(var g = 0; g < familyMembers.length; g++) { fr += familyMembers[g].r * familyMembers[g].freq; fg += familyMembers[g].g * familyMembers[g].freq; fb += familyMembers[g].b * familyMembers[g].freq; }
			fr /= familyFreq; fg /= familyFreq; fb /= familyFreq;
			var consensusHsl = coverTintHsl(fr, fg, fb), consensusHigh = Math.max(fr, fg, fb), consensusLow = Math.min(fr, fg, fb);
			var familyConsensus = {h:consensusHsl.h, s:consensusHsl.s, l:consensusHsl.l, purity:consensusHigh > 0 ? (consensusHigh - consensusLow) / consensusHigh : 0, brightness:Math.sqrt(0.299 * fr * fr + 0.587 * fg * fg + 0.114 * fb * fb) / 255, range:consensusHigh - consensusLow, chroma:consensusHsl.s, freq:familyFreq, isFamily:true};
		}
	}
	if(typeof familyConsensus !== 'undefined') palette.push(familyConsensus);
	for(var j = 0; j < palette.length; j++) {
		var p = palette[j];
		if(p.freq / total < 0.02 || p.s < 0.10 || p.range < 18 || p.chroma < 0.03) continue;
		var score = Math.pow(p.freq / total, 0.75) * (0.35 + 0.65 * p.purity);
		if(p.isFamily) score *= Math.max(0.05, 1 - Math.max(0, largestChromatic - 0.30) * 4);
		if(tone < 0.5 && p.brightness < 0.32 && (p !== palette[0] || (p.brightness >= 0.10 && p.purity >= 0.50) || (tone >= 0.30 && p.brightness < 0.10))) score *= Math.max(0.15, p.brightness / 0.32);
		if(tone >= 0.5 && p.brightness < 0.55 && p.purity < 0.55) score *= Math.max(0.2, p.brightness / 0.55);
		if(score > bestScore) { bestScore = score; best = p; }
		if(!p.isFamily && p.purity >= 0.45 && p.brightness >= 0.24 && p.freq / total >= 0.04) strong.push(p);
	}
	// Comparable, vivid clusters in clearly different hue families leave no single dominant color; keep the largest neutral instead.
	var families = [];
	for(var m = 0; m < strong.length; m++) {
		var member = strong[m], fam = {area:member.freq / total, weight:member.freq, r:member.r * member.freq, g:member.g * member.freq, b:member.b * member.freq, shade:0};
		for(var d = 0; d < palette.length; d++) {
			var shade = palette[d], shadeGap = Math.abs(shade.h - member.h) * 360;
			if(shade !== member && shade.brightness < member.brightness && shade.purity >= 0.45 && shade.s >= 0.10 && (shade.range >= 18 || (shade === palette[0] && shade.brightness >= 0.08 && shade.range >= 8)) && Math.abs(shade.s - member.s) <= 0.12 && Math.min(shadeGap, 360 - shadeGap) <= 30 && !(shade.purity >= 0.45 && shade.brightness >= 0.24 && shade.freq / total >= 0.04)) { fam.area += shade.freq / total; fam.weight += shade.freq; fam.r += shade.r * shade.freq; fam.g += shade.g * shade.freq; fam.b += shade.b * shade.freq; fam.shade += shade.freq; }
		}
		fam.rgb = {r:fam.r / fam.weight, g:fam.g / fam.weight, b:fam.b / fam.weight}; families.push(fam);
	}
	var competing = false;
	for(var m = 0; m < strong.length; m++) for(var n = m + 1; n < strong.length; n++) { var hueGap = Math.abs(strong[m].h - strong[n].h) * 360; if(Math.min(families[m].area, families[n].area) / Math.max(families[m].area, families[n].area) >= 0.5 && Math.min(hueGap, 360 - hueGap) >= 90) competing = true; }
	// One palette summary supplies neutral share, chroma strength, purity ceiling and mean OKLab colour.
	var neutralShare = 0, chromaticMass = 0, chromaticWeight = 0, maxPurity = 0, meanA = 0, meanB = 0;
	for(var q = 0; q < palette.length; q++) { var qp = palette[q], qshare = qp.freq / total; if(qp.chroma < 0.03) neutralShare = Math.max(neutralShare, qshare); else { chromaticMass += qshare * qp.chroma; chromaticWeight += qshare; } maxPurity = Math.max(maxPurity, qp.purity); meanA += qp.okA * qshare; meanB += qp.okB * qshare; }
	var accentChromaMean = chromaticWeight > 0 ? chromaticMass / chromaticWeight : 0;
	var meanChroma = Math.sqrt(meanA * meanA + meanB * meanB);
	// A whole palette of moderate/low-chroma earth or pastel tones has no vivid leader worth amplifying: mix it as a muted tonal composite.
	var mutedTonal = tone >= 0.25 && tone < 0.5 && maxPurity < 0.70 && meanChroma >= 0.03 && meanChroma < 0.065;
	var neutralBackdrop = mutedTonal || (tone < 0.5 && palette[0].chroma < 0.03 && (chromaticMass < 0.008 || (accentChromaMean < 0.07 && chromaticMass < 0.012)));
	// A weak, chromatically incoherent accent should not elect one of its pieces or collapse to charcoal. Mix the whole muted palette by area in OKLab so the result is the cover's perceptual neutral composite.
	if(neutralBackdrop) {
		var mixL = 0, mixA = 0, mixB = 0;
		for(var x = 0; x < palette.length; x++) { var mx = palette[x], mw = mx.freq / total; mixL += mx.okLightness * mw; mixA += mx.okA * mw; mixB += mx.okB * mw; }
		if(Math.sqrt(mixA * mixA + mixB * mixB) >= 0.005) { var mixedRGB = coverTintFromOkLab(mixL, mixA, mixB, true); if(mixedRGB) return coverTintResult(mixedRGB); }
	}
	// In a truly multicoloured dark cover, a neutral shadow is only background, not a result colour. If clear chromatic clusters cover at least a quarter of the cover, preserve their combined hue in a deep muted rose/plum-like range instead of letting the darkest neutral veto the colour.
	if(competing && neutralShare >= 0.25 && palette[0].brightness < 0.20) {
		var colourArea = 0, colourR = 0, colourG = 0, colourB = 0;
		for(var z = 0; z < palette.length; z++) { var zp = palette[z]; if(zp.chroma >= 0.03 && zp.freq / total >= 0.02) { colourArea += zp.freq / total; colourR += zp.r * zp.freq; colourG += zp.g * zp.freq; colourB += zp.b * zp.freq; } }
		if(colourArea >= 0.25) {
			var chromaticBase = coverTintHsl(colourR / (colourArea * total), colourG / (colourArea * total), colourB / (colourArea * total));
			return coverTintHslResult(chromaticBase.h * 100, 32, 28);
		}
	}
	if(!best || neutralBackdrop || (competing && neutralShare >= 0.25)) {
			var dominant = null;
		for(var k = 0; k < palette.length; k++) if(palette[k].chroma < 0.03 && (!dominant || palette[k].freq > dominant.freq)) dominant = palette[k];
		if(!dominant) dominant = palette[0];
		var neutralH = dominant.h * 100, neutralS = dominant.s * 100, neutralL = dominant.l * 100;
		if(neutralL < 65) neutralS *= 0.40;
		return coverTintHslResult(neutralH, neutralS, neutralL);
	}
	var blended = null;
	for(var f = 0; f < strong.length; f++) if(best === strong[f] && families[f].shade >= strong[f].freq && best.brightness < 0.40) blended = families[f].rgb;
	var outH = best.h * 100, outS = best.s * 100, outL = best.l * 100;
	if(blended) { var blendedHsl = coverTintHsl(blended.r, blended.g, blended.b); outH = blendedHsl.h * 100; outS = blendedHsl.s * 100; outL = blendedHsl.l * 100; }
	// The same neutral-substrate mixture handles a pale environment: enough genuinely near-white, low-chroma area selects the light neutral base. Dark-neutral environments were handled by the same helper above.
	var lightMass = 0;
	for(var lm = 0; lm < palette.length; lm++) if(palette[lm].okLightness >= 0.82 && palette[lm].chroma <= 0.06) lightMass += palette[lm].freq / total;
	if(lightMass >= 0.20) { var lightMix = coverTintNeutralMix(palette, total, true); if(lightMix) return lightMix; }
	var bright = tone >= 0.5, share = best.freq / total;
	// Natural tone by default: keep the selected colour's own lightness and hue, cap only excess chroma, and deepen dark-cover selections with the common ceiling. Deep saturated colours need no separate vivid class.
	var h = outH, s = Math.min(75, outS), l = bright ? outL : Math.min(outL, 20 + tone * 36);
	// A deep saturated accent on an otherwise bright cover keeps its depth too; mid-light muted fields stay natural.
	if(bright && s > 50 && best.brightness < 0.53) l = Math.min(l, 20 + tone * 36);
	return coverTintHslResult(h, s, l);}

var g_showlist = null;

var g_genre_cache = null;
var g_seconds = 0;
// Fractional playback clock for progress bars only; g_seconds remains the whole-second callback value for countdown text/icons.
var g_progress_seconds = 0;
var g_progress_timer = false;
var g_progress_interval_ms = 33;
var g_progress_pause_stable_ticks = 0;
function stopGraphicBrowserProgressTimer() {
    if(g_progress_timer) { clearInterval(g_progress_timer); g_progress_timer = false; }
}
function startGraphicBrowserProgressTimer() {
    stopGraphicBrowserProgressTimer();
    g_progress_pause_stable_ticks = 0;
    if(globalProperties.smoothProgress === true && (fb.IsPlaying || fb.IsPaused)) g_progress_timer = setInterval(function() {
        if(syncGraphicBrowserProgressClock()) repaintGraphicBrowserPlayingRow();
    }, g_progress_interval_ms);
}
function applySmoothProgressSetting(enabled) {
    globalProperties.smoothProgress = enabled === true;
    stopGraphicBrowserProgressTimer();
    if(globalProperties.smoothProgress) {
        var playback_time = fb.PlaybackTime;
        if(isFinite(playback_time) && playback_time >= 0) g_progress_seconds = playback_time;
        startGraphicBrowserProgressTimer();
    } else {
        g_progress_seconds = null;
    }
    if(brw) brw.repaint(); else window.Repaint();
}
function syncGraphicBrowserProgressClock() {
    if(globalProperties.smoothProgress !== true || (!fb.IsPlaying && !fb.IsPaused)) return false;
    var playback_time = fb.PlaybackTime;
    if(!isFinite(playback_time) || playback_time < 0) return false;
    if(g_progress_seconds === playback_time) {
        if(fb.IsPaused && ++g_progress_pause_stable_ticks >= 3) stopGraphicBrowserProgressTimer();
        return false;
    }
    g_progress_pause_stable_ticks = 0;
    g_progress_seconds = playback_time;
    return true;
}
function repaintGraphicBrowserPlayingRow() {
    if(!window.IsVisible || !g_showlist || !(g_showlist.idx > -1) || !(g_showlist.playing_row_w > 0)) return;
    if(g_showlist.y > 0 - g_showlist.h && g_showlist.y < wh && g_showlist.playing_row_y > 0) {
        brw.RepaintRect(g_showlist.playing_row_x, g_showlist.playing_row_y, g_showlist.playing_row_w+4, g_showlist.playing_row_h+4);
    }
}

var g_avoid_on_playlists_changed = false;
var g_avoid_on_playlist_switch = false;
var g_avoid_on_mouse_leave=false;
var g_avoid_history = false;
var g_avoid_on_items_added=false;
var g_avoid_on_items_removed=false;
var g_avoid_settings_button = false;
var g_rating_updated = false;
var g_avoid_on_metadb_changed = false;
var repaintforced = false;
var isScrolling = false;
var update_size = true;
var first_on_size = true;
var brw_populate_callID = 0;
var brw_populate_force_sorting = false;
var brw_populate_keep_showlist = false;
var ww = 0, wh = 0;
var drag_x = 0, drag_y = 0;
var g_dragndrop_x, g_dragndrop_y = 0;
var g_ishover = false;
var brw = null;
var g_scrollbar = null;
var repaint_main = true,repaint_main1 = true,repaint_main2 = true;
var scroll_ = 0, scroll = 0;
var g_end = 0;
var g_last = 0;
var rowSelection = null;
var g_dragA = false, g_dragR = false, g_dragC = false;
var g_dragA_idx = -1;
// playlist panel variables
var g_drag_timer = false;
var g_dragup_timer = false;
var g_dragup_flash = false;
var g_dragup_flashescounter = 0;
var g_flash_idx = -1;
var gTime_covers = null;
var g_image_cache = false;

// wallpaper infos
var g_wallpaperImg = null;
var update_wallpaper = false;
var update_headerbar = false;
var g_hiddenLoadTimer = false;
var LibraryItems_counter = 0;
var WshShell = new ActiveXObject("WScript.Shell")
var paint_scrollbar = true;
var get_albums_timer = [];
var populate_covers_timer = [];
var playing_track_playcount = 0;

var g_plmanager;

var covers_loading_progress = 101;
var prev_covers_loading_progress = 101;
var gradient_w = 30;
var gradient_m = 14;
var track_gradient_size = 13;
var x_previous_lbtn_up=0;
var y_previous_lbtn_up=0;
var already_saved=false;
var g_lbtn_click=false;

//=================================================// Properties
var properties = {
	panelName: 'WSHgraphicbrowser',
    thumbnailWidthMin: window.GetProperty("COVER Width Minimal", 40),
    thumbnailWidth: window.GetProperty("COVER Width", 100),
	showCoverResizer: window.GetProperty("_DISPLAY: Cover resizer", true),
	showGridModeButton: window.GetProperty("_DISPLAY: grid mode button", true),
	showCoverShadow: window.GetProperty("COVER show shadow", false),
    default_CoverShadowOpacity: window.GetProperty("COVER Shadow Opacity", 0),
    showdateOverCover: window.GetProperty("COVER Show Date over album art", false),
    extractYearFromDate: window.GetProperty("COVER extract year from date", false),
    showDiscNbOverCover: window.GetProperty("COVER Show Disc number over album art", false),
    showInLibrary_RightPlaylistOn: window.GetProperty("MAINPANEL adapt now playing to left menu righ playlist on", true),
    showInLibrary_RightPlaylistOff: window.GetProperty("MAINPANEL adapt now playing to left menu righ playlist off", true),
    leftFilterState: window.GetProperty("MAINPANEL Left filter state", "genre"),
	circleMode: window.GetProperty("COVER Circle artwork", false),
	CoverGridNoText : window.GetProperty("COVER no padding, no texts", false),
	centerText: window.GetProperty("COVER Center text", true),
	animateShowNowPlaying: window.GetProperty("COVER animate on show now playing", false),
    DragToPlaylist: window.GetProperty("MAINPANEL Enable dragging to a playlist", true),
    showscrollbar: window.GetProperty("MAINPANEL Scrollbar - Visible", true),
    showheaderbar: window.GetProperty("MAINPANEL Show Header Bar", true),
    showFilterBox_filter_active: window.GetProperty("MAINPANEL Show filter box (filter active)", false),
    showFilterBox_filter_inactive: window.GetProperty("MAINPANEL Show filter box (filter inactive)", false),
    filterBox_filter_tracks: window.GetProperty("MAINPANEL filter tracks", false),
    followNowPlaying: window.GetProperty("TRACKLIST Always Follow Now Playing", true),
	right_panel_follow_cursor: window.GetProperty("_MAINPANEL: right_panel_follow_cursor", true),
    expandInPlace: window.GetProperty("TRACKLIST Expand in place", true),
    expandOnHover: window.GetProperty("TRACKLIST Expand on hover", true),
    showListColored: window.GetProperty("TRACKLIST Color according to albumart", true),
    showListColoredOneColor: window.GetProperty("TRACKLIST Color according to albumart (main color)", true),
    showListColoredBlurred: window.GetProperty("TRACKLIST Color according to albumart (blurred)", false),
    showListColoredMixedColor: window.GetProperty("TRACKLIST Color according to albumart (mix of both)", false),
    drawProgressBar: window.GetProperty("TRACKLIST Draw a progress bar under song title", true),
    AlbumArtProgressbar: window.GetProperty("TRACKLIST Blurred album art progress bar", false),
    showPlaycount: window.GetProperty("TRACKLIST Show playcount", true),
    showBitrate: window.GetProperty("TRACKLIST Show bitrate", false),
    showCodec: window.GetProperty("TRACKLIST Show codec", false),
    showArtistName: window.GetProperty("TRACKLIST Show artist name", false),
    showRating: window.GetProperty("TRACKLIST Show rating in Track Row", false),
    showRatingSelected: window.GetProperty("TRACKLIST Show rating in Selected Track Row", false),
    showRatingRated: window.GetProperty("TRACKLIST Show rating in Rated Track Row", false),
    show2lines: window.GetProperty("TRACKLIST Show track details on 2 rows", false),	
    show2linesCustomTag: window.GetProperty("TRACKLIST track details on 2 rows - custom tag", ""),
	showlistShowCover: window.GetProperty("TRACKLIST Show cover", true),
    SortBy: window.GetProperty("MAINPANEL Sort albums by", "standard"),
    SortDescending: window.GetProperty("MAINPANEL sort descending", false),
    SingleMultiDisc: window.GetProperty("_SYSTEM: Display one thumbnail for multi discs", false),
    TFgrouping: window.GetProperty("MAINPANEL Library Group TitleFormat", ""),
    TFgrouping_default_filterbox: "%album artist% ^^ %album%$ifgreater(%totaldiscs%,1,[' - Disc '%discnumber%],) ^^ %genre% ^^ %date% ^^ %title%",
    TFgrouping_default: "%album artist% ^^ %album%$ifgreater(%totaldiscs%,1,[' - Disc '%discnumber%],)",
    TFgrouping_singlemultidisc_filterbox: "%album artist% ^^ %album% ^^ %genre% ^^ %date% ^^ %title%",
    TFgrouping_singlemultidisc: "%album artist% ^^ %album%",
    TFgrouping_populate: "%album artist% ^^ %album%",
    TFsorting: "",
    TFsorting_default: window.GetProperty("MAINPANEL Library Default Sort TitleFormat", ""),
    TFtitle: "%artist% ^^ [%discnumber%.] ^^ %tracknumber% ^^ %title% ^^ $if2(" + (globalProperties.use_ratings_file_tags ? "$meta(rating)" : "%rating%") + ",0) ^^ $if(%length%,%length_seconds%,'ON AIR')",
    TFbitrate: "$if2(%bitrate% kbit,'')",
    TFcodec: "$if2(%codec%,'')",
    TFplaycount: "$if2(%play_counter%,$if2(" + tf_play_count + ",0)) plays",
    TFshowlist: "%album artist% ^^ %album% ^^ $ifgreater(%totaldiscs%,1,[' - Disc '%discnumber%],) ^^ %date% ^^ %genre%",
	TFshowlistReduced: "[%discnumber%]",
    TFgroupinfos: "%genre% ^^ %date% ^^ %discnumber%",
    TFgroupinfoscustom: "%album artist% ^^ %album% ^^ %genre% ^^ %date% ^^ %discnumber%",
    smooth_scroll_value: window.GetProperty("MAINPANEL Smooth Scroll value (0 to disable)", 0.5),
    smooth_expand_value: window.GetProperty("TRACKLIST Smooth Expand value (0 to disable)", 0.3),
	smooth_expand_default_value:0.3,
    globalFontAdjustement: window.GetProperty("GLOBAL Font Adjustement", 0),
	panelFontAdjustement: -1,
    enableDiskCache: window.GetProperty("COVER Disk Cache", true),
	deleteSpecificImageCache : window.GetProperty("COVER cachekey of covers to delete on next startup", ""),
	darklayout: window.GetProperty("_DISPLAY: Dark layout", false),
	showwallpaper: window.GetProperty("_DISPLAY: Show Wallpaper", false),
    wallpaperblurred: window.GetProperty("_DISPLAY: Wallpaper Blurred", true),
	displayToggleBtns: window.GetProperty("_DISPLAY: Toggle buttons", true),
    wallpaperblurvalue: window.GetProperty("_DISPLAY: Wallpaper Blur Value", 1.05),
    wallpapermode: 0,
    wallpaperdisplay: window.GetProperty("_DISPLAY: Wallpaper 0=Filling 1=Adjust 2=Stretch", 0),
	show_covers_progress: window.GetProperty("COVER Show loading progress", true),
	showToolTip: window.GetProperty("MAINPANEL Show tooltips", true),
    lockOnPlaylistNamed: window.GetProperty("MAINPANEL lock on specific playlist name", ""),
    lockOnFullLibrary: window.GetProperty("MAINPANEL Always display full library", false),
    followActivePlaylist: window.GetProperty("MAINPANEL Follow active playlist", true),
	enableAutoSwitchPlaylistMode: window.GetProperty("MAINPANEL Automatically change displayed playlist", false),
	showTotalTime: window.GetProperty("_DISPLAY: Total time", true),
	fullPlaylistHistory:false,
	marginLR: window.GetProperty("COVER Side margin min", 12),
	showlistWidthMax:1300,
	CoverHoverExtendRect:2,
	showlistRowWidthMin:100,
	showlistRowWidthMax:800,
	showlistMaxColumns: 0,
	showlistScrollbar: window.GetProperty("TRACKLIST horizontal scrollbar", true),
	showlistOneColumn: window.GetProperty("TRACKLIST one column", false),
	showlistheightMin:107,
	showlistheightMinCover:147,
	showlistheightMinCoverGrid:107,
	showlistCoverMaxSize:300,
	showlistCoverMinSize:132,
	showlistCoverMargin:28,
	load_image_from_cache_direct:true,
	veryTighCoverActiveZone: window.GetProperty("COVER Small active zone", false),
	groupCustomFirstRow: window.GetProperty("MAINPANEL Library Custom Group First Row", false),
	groupCustomFirstRowTF: window.GetProperty("MAINPANEL Library Custom Group First Row TitleFormat", ""),
	groupCustomSecondRow: window.GetProperty("MAINPANEL Library Custom Group Second Row", false),
	groupCustomSecondRowTF: window.GetProperty("MAINPANEL Library Custom Group Second Row TitleFormat", ""),
	//disableGroupHeader: window.GetProperty("MAINPANEL Library Group Header Disable", false),
}
properties.show2linesCustomTag_tf = fb.TitleFormat(properties.show2linesCustomTag);
properties.smooth_scroll_value = properties.smooth_scroll_value < 0 ? 0 : properties.smooth_scroll_value > 0.9 ? 0.9 : properties.smooth_scroll_value;
properties.smooth_expand_value = properties.smooth_expand_value < 0 ? 0 : properties.smooth_expand_value > 0.9 ? 0.9 : properties.smooth_expand_value;

function setShowInLibrary(){
	if(getRightPlaylistState()) properties.showInLibrary = properties.showInLibrary_RightPlaylistOn;
	else properties.showInLibrary = properties.showInLibrary_RightPlaylistOff;
}
setShowInLibrary();

if(libraryfilter_state.isActive()){
	properties.showFilterBox = properties.showFilterBox_filter_active;
} else {
	properties.showFilterBox = properties.showFilterBox_filter_inactive;
}
var TF = {
	grouping: fb.TitleFormat(properties.TFgrouping),
	grouping_default_filterbox: fb.TitleFormat(properties.TFgrouping_default_filterbox),
	grouping_default : fb.TitleFormat(properties.TFgrouping_default),
	grouping_singlemultidisc_filterbox : fb.TitleFormat(properties.TFgrouping_singlemultidisc_filterbox),
	grouping_singlemultidisc : fb.TitleFormat(properties.TFgrouping_singlemultidisc),
	grouping_populate : fb.TitleFormat(properties.TFgrouping_populate),
	groupinfos: fb.TitleFormat(properties.TFgroupinfos+" ^^ "+globalProperties.crc),
	groupinfoscustom: fb.TitleFormat(properties.TFgroupinfoscustom+" ^^ "+globalProperties.crc),
	albumartist: fb.TitleFormat("%album artist%"),
	album: fb.TitleFormat("%album%"),
	genre: fb.TitleFormat("%genre%"),
	date: fb.TitleFormat("%date%"),
	play_count: fb.TitleFormat(tf_play_count),
	title: fb.TitleFormat(properties.TFtitle),
	titleC: fb.TitleFormat(properties.TFtitle+' ^^ '+properties.TFcodec),
	titleB: fb.TitleFormat(properties.TFtitle+' ^^ '+properties.TFbitrate),
	titleP: fb.TitleFormat(properties.TFtitle+' ^^ '+properties.TFplaycount),
	titleCB: fb.TitleFormat(properties.TFtitle+' ^^ '+properties.TFcodec+' - '+properties.TFbitrate),
	titlePC: fb.TitleFormat(properties.TFtitle+' ^^ '+properties.TFplaycount+' - '+properties.TFcodec),
	titlePB: fb.TitleFormat(properties.TFtitle+' ^^ '+properties.TFplaycount+' - '+properties.TFbitrate),
	titlePCB: fb.TitleFormat(properties.TFtitle+' ^^ '+properties.TFplaycount+' - '+properties.TFcodec+' - '+properties.TFbitrate),
	showlist: fb.TitleFormat(properties.TFshowlistReduced),
	showlistReduced: fb.TitleFormat(properties.TFshowlistReduced),
	playback_time_seconds: fb.TitleFormat("%playback_time_seconds%"),
	meta_changed: fb.TitleFormat("$if2(%album artist%,'Unknown artist(s)') ^^ $if2(%album%,'Single(s)')")
}

cFilterBox = {
    x: 50,
    y: 0,
    w: 340,
    h: 40,
	paddingInboxCursor: 7
};
timers = {
    coverLoad: false,
    coverDone: false,
    saveCover: false,
	delayForDoubleClick: false,
	showItem: false,
	updateHeaderText: false,
	CreateFolder: false,
	seekTrack: false,
	returnGenre: false,
	gScrollPlaylist: false,
	avoidCallbacks: false,
	firstPopulate: false,
	afterDoubleClick: false,
	showToolTip: false,
	ratingUpdate: false,
	generic: false,
	avoidShowNowPlaying : false,
};
cNowPlaying = {
    flashEnable: false,
    flashescounter: 0,
    flash: false,
    flashCover: false,
	flashescountermax:40
}
if(globalProperties.deleteDiskCache) {
	delete_full_cache();
}
if(properties.deleteSpecificImageCache!="") {
	crc_array = properties.deleteSpecificImageCache.split("|");
	for(var i = 0; i < crc_array.length; i++) {
		delete_file_cache(null, -1, crc_array[i],true);
	}
	properties.deleteSpecificImageCache = "";
	window.SetProperty("COVER cachekey of covers to delete on next startup", "");
}

var play_img = gdi.CreateImage(41, 41);
gb = play_img.GetGraphics();
	var xpos = 15;
	var ypos = 11;
	gb.FillSolidRect(xpos,ypos+0.5,1,15,GetGrey(255));
	gb.SetSmoothingMode(2);
	gb.FillSolidRect(xpos,ypos,1,16,GetGrey(255));
	gb.FillPolygon(GetGrey(255), 0, Array(xpos, ypos, 14+xpos, 8+ypos, xpos, 16+ypos));
	gb.SetSmoothingMode(0);
play_img.ReleaseGraphics(gb);
var cover = {
    margin: 0,
    max_w: 0,
    type: 0,
    image_cache_max_width: 350,
    load_img: gdi.LoadSVG(theme_img_path + "\\icons\\loading.svg",EoleScaling.scale(24)),
    extend_img: gdi.LoadSVG(theme_img_path + "\\icons\\showlist_on.svg",EoleScaling.scale(24)),
    retract_img: gdi.LoadSVG(theme_img_path + "\\icons\\showlist_off.svg",EoleScaling.scale(24)),
	btn_play: play_img,	
	marginBottom:30,
    masks: window.GetProperty("COVER album art masks (for disk cache)","*front*.*;*cover*.*;*folder*.*;*.*"),
};
var cover_path = new RegExp("(artwork)|(cover)|(scan)|(image)");
var cover_img = cover.masks.split(";");
var avoidShowNowPlaying = false;
// ---------------------------------------------------------------------- // Objects
var g_filterbox = null;

oPlaylistHistory = function() {
	this.history = Array();
	this.trace = function() {
		for(i = 1; i < this.history.length; i++) {
			console.log('history '+i+':'+plman.getPlaylistName(this.history[i]));
		}
	}
	this.saveCurrent = function() {
		if(g_avoid_history){
			g_avoid_history = false;
			return;
		}
		if(properties.fullPlaylistHistory){
			if(!(plman.getPlaylistName(this.history[this.history.length-1]) == globalProperties.playing_playlist && plman.getPlaylistName(brw.SourcePlaylistIdx)==globalProperties.playing_playlist)){
				this.history.push(brw.SourcePlaylistIdx);
			}
		} else if(this.history[this.history.length-1] != brw.SourcePlaylistIdx){
			this.history.push(brw.SourcePlaylistIdx);
		}
	}
	this.getLastElem = function(){
		this.history.pop();
		return this.history[this.history.length-1];
	}
	this.restoreLastElem = function(){
		g_avoid_history = true;
		var previous_playlist = this.getLastElem();
		if (previous_playlist !== undefined){
			if(properties.fullPlaylistHistory) {
				if(previous_playlist == brw.SourcePlaylistIdx && brw.SourcePlaylistIdx!=plman.PlayingPlaylist){
					fb.RunMainMenuCommand('Edit/Undo');
				} else plman.ActivePlaylist = previous_playlist;
			} else plman.ActivePlaylist = previous_playlist;
		} else {
			var whole_library_index = brw.getWholeLibraryPlaylist();
			plman.ActivePlaylist = whole_library_index;
		}
		g_avoid_settings_button = true;
		if(window.IsVisible && !timers.generic){
			timers.generic = setTimeout(function(){
				g_avoid_settings_button = false;
				clearTimeout(timers.generic);
				timers.generic=false;
			}, 200);
		}
	}
	this.fullLibrary = function(){
		var whole_library_index = brw.getWholeLibraryPlaylist();
		g_avoid_on_playlist_switch = false;
		plman.ActivePlaylist = whole_library_index;
		g_avoid_settings_button = true;
		if(window.IsVisible && !timers.generic){
			timers.generic = setTimeout(function(){
				g_avoid_settings_button = false;
				clearTimeout(timers.generic);
				timers.generic=false;
			}, 200);
		}
		if(!brw.followActivePlaylist) brw.populate(45,false,false,whole_library_index);
	}
	this.reset = function() {
		this.history = Array();
	}
}

oFilterBox = function() {
	// inputbox variables
	this.w = 0;
	this.h = 0;
	this.paddingLeft = 30;
	this.paddingTop = 2;
	this.paddingBottom = 2;
	this.isActive = false;
	this.filtered_tracks_count = 0;
	this.filtered_tracks_time = 0;
	
	this.images = {
		search_icon: null,
        resetIcon_off: null,
        resetIcon_ov: null
	}

	this.getImages = () => {
		let gb;
		let w = 18;

		icon_theme_subfolder = properties.darklayout ? "\\white" : "";

		size = EoleScaling.scale(24); 
		this.images.search_icon = gdi.LoadSVG(theme_img_path + "\\icons"+icon_theme_subfolder+"\\search_icon.svg",size);		
		this.search_bt = new button(this.images.search_icon, this.images.search_icon, this.images.search_icon,"search_bt", "Filter groups"+(properties.filterBox_filter_tracks?" & tracks":''));

		this.images.resetIcon_off = gdi.CreateImage(w, w);
		gb = this.images.resetIcon_off.GetGraphics();
		gb.SetSmoothingMode(2);
		gb.DrawLine(5, 5, w-5, w-5, 1.0, colors.normal_txt);
		gb.DrawLine(5, w-5, w-5, 5, 1.0, colors.normal_txt);
		gb.SetSmoothingMode(0);
		this.images.resetIcon_off.ReleaseGraphics(gb);
        this.images.resetIcon_off = browserImage(this.images.resetIcon_off);

		this.images.resetIcon_ov = gdi.CreateImage(w, w);
		gb = this.images.resetIcon_ov.GetGraphics();
		gb.SetSmoothingMode(2);
		gb.DrawLine(4, 4, w-4, w-4, 1.0, colors.normal_txt);
		gb.DrawLine(4, w-4, w-4, 4, 1.0, colors.normal_txt);
		gb.SetSmoothingMode(0);
		this.images.resetIcon_ov.ReleaseGraphics(gb);
        this.images.resetIcon_ov = browserImage(this.images.resetIcon_ov);

		this.images.resetIcon_dn = gdi.CreateImage(w, w);
		gb = this.images.resetIcon_dn.GetGraphics();
		gb.SetSmoothingMode(2);
		gb.DrawLine(4, 4, w-4, w-4, 1.0, colors.reseticon_down);
		gb.DrawLine(4, w-4, w-4, 4, 1.0, colors.reseticon_down);
		gb.SetSmoothingMode(0);
		this.images.resetIcon_dn.ReleaseGraphics(gb);
        this.images.resetIcon_dn = browserImage(this.images.resetIcon_dn);

		if(typeof(this.reset_bt) == "undefined") {
			this.reset_bt = new button(this.images.resetIcon_off, this.images.resetIcon_ov, this.images.resetIcon_dn,"reset_bt", "Reset filter");
		} else {
			this.reset_bt.img[0] = this.images.resetIcon_off;
			this.reset_bt.img[1] = this.images.resetIcon_ov;
			this.reset_bt.img[2] = this.images.resetIcon_dn;
            this.reset_bt.update(this.images.resetIcon_off, this.images.resetIcon_ov, this.images.resetIcon_dn);
		}
	};

	this.on_init = () => {
		var old_x = 0;
		if(typeof this.inbutbox != 'undefined') var old_x = this.inputbox.x;
		var old_y = 0;
		if(typeof this.inbutbox != 'undefined') var old_y = this.inputbox.y;
		this.inputbox = new oInputbox(cFilterBox.w, cFilterBox.h, "", "Filter groups below ...", colors.normal_txt, 0, 0, colors.selected_bg, g_sendResponse, "brw", undefined, "browserFonts.italicplus2");
		g_headerbar.RightTextLength = -1;
				this.inputbox.autovalidation = true;
		this.inputbox.visible = true;
		this.getImages();
		this.inputbox.x = old_x;
		this.inputbox.y = old_y;
	};

	this.on_init();

	this.onFontChanged = () => {
		this.inputbox.font_search = browserFonts.italicplus2;
        this.inputbox.font_empty = browserFonts.italicplus2;
        this.inputbox.CalcText();
        this.inputbox.Cx = this.inputbox.GetCx(this.inputbox.Cpos);
	};

	this.draw = (gr, x , y) => {
		this.x = x;
		this.y = y;

		this.btn_left_margin = (brw.playlistName !== globalProperties.whole_library && !libraryfilter_state.isActive())
			? 0
			: -7;

		this.inputbox.text.length > 0
			? this.reset_bt.draw(gr, this.x+2+this.btn_left_margin, this.y+this.paddingTop+Math.round((this.inputbox.h-this.reset_bt.h)/2), 255)
			: this.search_bt.draw(gr, this.x+this.btn_left_margin, this.y+this.paddingTop+Math.round((this.inputbox.h-this.search_bt.h)/2), 255);

		this.inputbox.draw(gr, this.x+this.paddingLeft+this.btn_left_margin, this.y+this.paddingTop, 0, 0);
	};

	this.clearInputbox = () => {
		if(this.inputbox.text.length > 0) {
			this.inputbox.text = "";
			this.inputbox.offset = 0;
			g_sendResponse();
			this.isActive = false;
		}
		this.inputbox.check("down", -1, -1);
	};

	this.setSize = (w, h, font_size) => {
		this.paddingLeft = EoleScaling.scale(30); this.paddingTop = EoleScaling.scale(2); this.paddingBottom = EoleScaling.scale(2);
        this.w = Math.max(1,w);
		this.h = h;
		this.inputbox.paddingVertical = cFilterBox.paddingInboxCursor;
		this.inputbox.setSize(Math.max(1,w-this.paddingLeft), Math.max(1,h-this.paddingTop-this.paddingBottom), font_size);
	};

	this.on_mouse = (event, x, y, delta) => {
		switch(event) {
			case "lbtn_down":
				var force_activate = (x>this.x && x<this.x+this.w && y>this.y && y<this.y+this.h);
				this.inputbox.check("down", x, y, force_activate);
				if(this.inputbox.text.length > 0) this.reset_bt.checkstate("down", x, y);
				else this.search_bt.checkstate("down", x, y);
				break;
			case "lbtn_up":
				(this.reset_bt.checkstate("up", x, y) === ButtonStates.hover && this.inputbox.text.length > 0) && this.clearInputbox();
				this.search_bt.checkstate("up", x, y);
				this.inputbox.check("up", x, y);
				break;
			case "lbtn_dblclk":
				this.inputbox.check("dblclk", x, y);
				break;
			case "rbtn_down":
				this.inputbox.check("right", x, y);
				break;
			case "move":
				this.inputbox.check("move", x, y);
				this.inputbox.text.length > 0
					? this.reset_bt.checkstate("move", x, y)
					: this.search_bt.checkstate("move", x, y);
				break;
		}
	};

	this.on_key = (event, vkey) => {
		event === 'down' && this.inputbox.on_key_down(vkey);
	};

	this.on_char = (code) => {
		this.inputbox.on_char(code);
		this.isActive = (g_filterbox.inputbox.text.length > 0);
	};

	this.on_focus = (is_focused) => {
		this.inputbox.on_focus(is_focused);
	};

	this.search = (string) => {
		str = process_string(string);
		brw.groups_draw.splice(0, brw.groups_draw.length);
		this.filtered_tracks_count = 0;
		this.filtered_tracks_time = 0;
		for(var i in brw.groups){
			if(properties.filterBox_filter_tracks) {
				brw.groups[i].filtered_tr.splice(0, brw.groups[i].filtered_tr.length);
				group_match = false;
			}
			for(var j in brw.groups[i].tr){
				if(match(brw.groups[i].tr[j], str) || string.length == 0){
					if(properties.filterBox_filter_tracks) {
						this.filtered_tracks_count++;
						this.filtered_tracks_time+=brw.groups[i].pl[j].Length;
						brw.groups[i].filtered_tr.push(j);
						if(!group_match) {
							brw.groups_draw.push(i);
							group_match = true;
						}
					} else {
						this.filtered_tracks_count+=brw.groups[i].pl.Count;
						this.filtered_tracks_time+=brw.groups[i].length;							
						brw.groups_draw.push(i);
						break;
					}
				}
			}
		}
		scroll && (scroll_ = brw.rowHeight*2);
		scroll = 0;
		g_headerbar.setDisplayedInfo();
		brw.rowsCount = Math.ceil(brw.groups_draw.length / brw.totalColumns);
		g_scrollbar.setCursor(brw.totalRowsVis*brw.rowHeight, brw.rowHeight*brw.rowsCount + g_showlist.h, scroll_);
		brw.repaint();
	};
}

function g_sendResponse() {
    g_hiddenLoadTimer && clearTimeout(g_hiddenLoadTimer);
    g_hiddenLoadTimer = false;

	if(g_filterbox.inputbox.text.length == 0) {
        filter_text = "";
    } else {
	    filter_text = g_filterbox.inputbox.text;
    }
	g_showlist.close();
    g_filterbox.search(filter_text);
}

function oTimers() {
    var timer_arr = ["populate"];
    for (var i = 0; i < timer_arr.length; i++) this[timer_arr[i]] = false;
    this.reset = function(timer, n) {
        if (timer) clearTimeout(timer);
        this[timer_arr[n]] = false;
    }
    this.brw_populate = function(callID, force_sorting,keep_showlist) {
		brw_populate_callID = callID;
		brw_populate_force_sorting = force_sorting;
		brw_populate_keep_showlist = keep_showlist;
        this.reset(this.populate, 0);
        this.populate = setTimeout(function() {
            brw.populate(brw_populate_callID, brw_populate_force_sorting, brw_populate_keep_showlist);
			brw_populate_callID = '';
            timer.reset(timer.populate, 6);
        }, 500);
    }
}

oPlaylistManager = function (parentObjName) {
    this.parentObjName = parentObjName;
    this.isOpened = false;
    this.delta = 0;
    this.x = 0;
    this.y = 5;
    this.h = wh;
    this.w = 250;
    this.headerHeight = 50;
    this.side = "right";
    this.scrollStep = 50;
    this.playlists = Array();
    this.scrollOffset = 0;
    this.totalPlaylistsVis = 0;
    this.rowHeight = browserFontSize*3;
	this.refresh_required = false;
    this.setPlaylistList = function() {
        this.totalPlaylists = plman.PlaylistCount;
        this.playlists.splice(0, this.playlists.length);
        this.totalPlaylistsVis = 0;
        for(var i = 0; i < this.totalPlaylists; i++) {
			this.playlists.push(new oPlaylistItem(i, plman.GetPlaylistName(i), "g_plmanager"));
            this.playlists[i].setSize(this.x, 0, this.w, browserFontSize*3);
        }
        this.totalVisibleRows = Math.floor((wh - this.headerHeight) / this.rowHeight);
    }
    this.close = function(){
		this.isOpened = false;
	}
    this.draw = function(gr) {

		if(this.refresh_required) this.setPlaylistList();

        if(this.side=="right") {
            this.x = ww - this.delta;
        } else {
            this.x = 0 - this.w + this.delta;
        }
        this.h = wh

		gr.FillSolidRect(brw.x, 0, brw.w, wh, colors.pm_overlay);
        gr.FillSolidRect(this.x, 0, this.w, this.h, colors.pm_bg);

        if(this.side=="right") {
            gr.DrawLine(this.x, 0, this.x-0, this.y + this.h, 1.0, colors.pm_border);
        } else {
            gr.DrawLine(this.x+this.w, 0, this.x+0+this.w, this.y + this.h, 1.0, colors.pm_border);
        }
		//gr.FillGradRect(this.x, 0, this.w, colors.fading_bottom_height-30, 90,colors.pm_bgtopstart,  colors.pm_bgtopend,1);

        gr.DrawLine(this.x+20, this.y + this.headerHeight-6, this.x+this.w-25, this.y+this.headerHeight-6, 1.0, colors.pm_item_separator_line);

		if(this.ishoverHeader)
			gr.GdiDrawText("Create New Playlist", browserFonts.normal, colors.normal_txt, this.x+20, this.y+17, this.w-20, this.headerHeight, DT_VCENTER | DT_NOPREFIX);
		else
			gr.GdiDrawText("Send to ...", browserFonts.italicplus1, colors.normal_txt, this.x+20, this.y+17, this.w-20, this.headerHeight, DT_VCENTER | DT_NOPREFIX);

        // if drag over playlist header => add items to a new playlist
         if((g_dragA || g_dragR) && this.ishoverHeader) {
			gr.FillSolidRect(this.x+1, this.y+6, this.w-2, browserFontSize*3, colors.pm_hover_row_bg);
        } else if(g_dragup_flash && g_flash_idx == -99) {
           gr.FillSolidRect(this.x+1, this.y, this.w-2, browserFontSize*3, colors.pm_hover_row_bg);
        }
        // draw playlists items (rows)
        var count = 0;
        for(var i = 0; i < this.totalPlaylists; i++) {
            if(this.playlists[i].type==2) {
                this.playlists[i].draw(gr, count);
                count++;
            }
        }
    }

    this.checkstate = function(event, x, y, delta) {

        this.ishover = (x > this.x && x < this.x + this.w && y >= this.y && y < this.y + this.h);
        this.ishoverHeader = (x > this.x && x < this.x + this.w && y >= this.y && y < this.y + this.headerHeight);

        switch (event) {
        case "up":
            if(this.ishoverHeader) {
                if(g_dragA) {
                    g_drag_timer = false;
                    g_dragup_flashescounter = 0;
                    g_dragup_timer = true;
                    g_flash_idx = -99;
                    // add dragged tracks to the target playlist
                    var new_pl_idx = plman.PlaylistCount;
                    plman.CreatePlaylist(new_pl_idx, "");
                    plman.InsertPlaylistItems(new_pl_idx, 0, brw.groups[g_dragA_idx].pl, false);
                    g_dragA = false;
                    g_dragA_idx = -1;
					this.setPlaylistList();
                }
                if(g_dragR) {
                    g_drag_timer = false;
                    g_dragup_flashescounter = 0;
                    g_dragup_timer = true;
                    g_flash_idx = -99;
                    // add dragged tracks to the target playlist
                    var new_pl_idx = plman.PlaylistCount;
                    plman.CreatePlaylist(new_pl_idx, "");
                    plman.InsertPlaylistItems(new_pl_idx, 0, plman.GetPlaylistSelectedItems(brw.getSourcePlaylist()), false);
                    g_dragR = false;
                    g_dragR_metadb = null;
					this.setPlaylistList();
                }
            }
			return this.ishoverHeader;
            break;
		case "wheel":
			var scroll_prev = this.scrollOffset;;
			this.scrollOffset -= delta;
			if(this.scrollOffset > this.totalPlaylistsVis - this.totalVisibleRows) this.scrollOffset = this.totalPlaylistsVis - this.totalVisibleRows;
			if(this.scrollOffset < 0) this.scrollOffset = 0;
			if(this.scrollOffset != scroll_prev) {
				this.checkstate("move", g_cursor.x, g_cursor.y);
				brw.repaint();
			};
			break;
        case "move":
            if(this.ishover) {
                var area_h = this.h - this.headerHeight;
                if(y > (this.y + this.headerHeight + area_h - this.rowHeight) && (this.totalPlaylistsVis - this.scrollOffset) * this.rowHeight > area_h) {
                    if(!timers.gScrollPlaylist) {
                        timers.gScrollPlaylist = setTimeout(function(){
                            if(properties.DragToPlaylist) g_plmanager.scrollOffset++;
                            clearTimeout(timers.gScrollPlaylist);
                            timers.gScrollPlaylist = false;
							brw.repaint();
                            if(properties.DragToPlaylist) g_plmanager.checkstate("move", g_cursor.x, g_cursor.y);
                        },50);
                    }
                } else if(y < this.y + this.headerHeight + 10 && this.scrollOffset > 0) {
                    if(!timers.gScrollPlaylist) {
                        timers.gScrollPlaylist = setTimeout(function(){
                            if(properties.DragToPlaylist) g_plmanager.scrollOffset--;
                            clearTimeout(timers.gScrollPlaylist);
                            timers.gScrollPlaylist = false;
							brw.repaint();
                            if(properties.DragToPlaylist) g_plmanager.checkstate("move", g_cursor.x, g_cursor.y);
                        },50);
                    }
                } else {
                    clearTimeout(timers.gScrollPlaylist);
                    timers.gScrollPlaylist = false;
                }
            }
            break;

        case "leave":

            break;
        };
    };
}

oPlaylistItem = function (id, name, parentObjName) {
    this.parentObjName = parentObjName;
    this.id = id;
    this.name = name;
    this.x = 0;
    this.y = 0;
    this.w = 260;
    this.h = browserFontSize*3;
    this.flash = false;
    // type (start at 0 : library, work, normal, autoplaylist)
    switch(name) {
        case globalProperties.selection_playlist:
            this.type = 0;
            break;
        case "Album Library Selection":
            this.type = 1;
            break;
        case "Queue Content":
            this.type = 4;
            break;
        default:
            if(plman.IsAutoPlaylist(id)) {
                this.type = 3;
            } else {
                this.type = 2;
                g_plmanager.totalPlaylistsVis++;
            }
            break;
    }
    this.setSize = function(x, y, w, h){
		this.x = x;
		this.y = y;
		this.w = w;
		this.h = h;
	}
    this.draw = function(gr, drawIdx) {
        this.x = g_plmanager.x;
        this.y = g_plmanager.y + g_plmanager.headerHeight + (drawIdx*this.h) - (g_plmanager.scrollOffset*this.h);
        this.ishover = (g_cursor.x > this.x && g_cursor.x < this.x + this.w && g_cursor.y >= this.y && g_cursor.y < this.y + this.h);

        if(this.y >= g_plmanager.y + g_plmanager.headerHeight && this.y < wh) {
            if((g_dragA || g_dragR) && this.ishover) {
                gr.FillSolidRect(this.x+1, this.y, this.w-2, this.h-1, colors.pm_hover_row_bg);
            } else {
                if(g_dragup_timer && this.id==g_flash_idx) {
                    if(g_dragup_flash) {
                        gr.FillSolidRect(this.x+1, this.y, this.w-2, this.h-1, colors.pm_hover_row_bg);
                    }
                }
            }

			if(fb.IsPlaying && plman.PlayingPlaylist==this.id) {
				gr.DrawImage(image_playing_playlist, this.x+13, this.y+Math.round((this.h -image_playing_playlist.Height)/2)-1, image_playing_playlist.Width, image_playing_playlist.Height, 0, 0, image_playing_playlist.Width, image_playing_playlist.Height,0,255);
				gr.GdiDrawText(this.name, browserFonts.normal, colors.normal_txt, this.x+41, this.y, this.w-88, this.h, DT_VCENTER | DT_CALCRECT | DT_NOPREFIX | DT_END_ELLIPSIS);
			} else gr.GdiDrawText(this.name, browserFonts.normal, colors.normal_txt, this.x+20, this.y, this.w-70, this.h, DT_VCENTER | DT_CALCRECT | DT_NOPREFIX | DT_END_ELLIPSIS);

			gr.GdiDrawText(plman.PlaylistItemCount(this.id), browserFonts.min2, colors.faded_txt, this.x+20, this.y, this.w-45, this.h, DT_RIGHT| DT_VCENTER | DT_CALCRECT | DT_NOPREFIX | DT_END_ELLIPSIS);
        }
    }

    this.checkstate = function(event, x, y, id) {

        this.ishover = (x > this.x && x < this.x + this.w && y >= this.y && y < this.y + this.h);

        switch (event) {

        case "up":
            if(this.ishover) {
				
                if(g_dragA) {
                    g_drag_timer = false;
                    g_flash_idx = this.id;
                    g_dragup_flashescounter = 0;
                    g_dragup_timer = true;
                    // add dragged tracks to the target playlist
                    plman.InsertPlaylistItems(this.id, plman.PlaylistItemCount(this.id),brw.groups[g_dragA_idx].pl, false);
                    g_dragA = false;
                    g_dragA_idx = -1;
                }
                if(g_dragR) {
                    g_drag_timer = false;
                    g_flash_idx = this.id;
                    g_dragup_flashescounter = 0;
                    g_dragup_timer = true;
                    // add dragged tracks to the target playlist
                    plman.InsertPlaylistItems(this.id, plman.PlaylistItemCount(this.id),plman.GetPlaylistSelectedItems(brw.getSourcePlaylist()), false);
                    g_dragR = false;
                    g_dragR_metadb = null;
                }
            }
            break;

        };
        return this.ishover;
    };

}

oRow = function(metadb,itemIndex) {
	this.metadb = metadb;
	this.itemIndex = itemIndex;
	this.showToolTip = false;
	this.h = g_showlist.textHeight;
	this.g_wallpaperImg = null;
	this.isSelected = false;
	this.select_on_mouse_up = false;
	this.hover_rating = -1;
	this.tracknumber_w = 0;
	this.title_length = 0;
	this.artist_length = 0;
	this.playcount_length = 0;
	this.secondLine_length = 0;
	this.cursorHand = false;
	this.isFirstRow = false;
	this.getTags = function() {
		this.secondLine = "";
		if(properties.show2linesCustomTag!=""){
			var TagsString = TF.title.EvalWithMetadb(metadb);
			this.secondLine = properties.show2linesCustomTag_tf.EvalWithMetadb(metadb);
		} else if(properties.showPlaycount) {
			if(properties.showCodec) {
				if(properties.showBitrate)
					var TagsString = TF.titlePCB.EvalWithMetadb(metadb);
				else
					var TagsString = TF.titlePC.EvalWithMetadb(metadb);
			} else if(properties.showBitrate)
				var TagsString = TF.titlePB.EvalWithMetadb(metadb);
			else
				var TagsString = TF.titleP.EvalWithMetadb(metadb);
		} else if(properties.showCodec) {
			if(properties.showBitrate)
				var TagsString = TF.titleCB.EvalWithMetadb(metadb);
			else
				var TagsString = TF.titleC.EvalWithMetadb(metadb);
		} else if(properties.showBitrate){
			var TagsString = TF.titleB.EvalWithMetadb(metadb);
		} else
			var TagsString = TF.title.EvalWithMetadb(metadb);
		Tags = TagsString.replace(/\r?\n/gm, ' ').split(" ^^ ");
		
		this.artist = Tags[0];
		if(this.artist=="?") this.artist="Unknown artist";
		this.discnumber = Tags[1];
		this.tracknumber = Tags[2];
		this.tracknumber = parseInt(this.tracknumber, 10);
		if(isNaN(this.tracknumber)) this.tracknumber="?";
		this.title = Tags[3];
		this.rating = Tags[4];
		if(this.rating < 0 || this.rating > 5) {
			this.rating = 0;
		};
		this.length_seconds = Tags[5];
		this.length = Tags[5].toHHMMSS();

		if(Tags[6]) this.playcount = Tags[6];
		else this.playcount = ""
		if(!properties.show2lines && properties.showPlaycount) this.playcount = this.playcount.replace(" plays","");
	}
	this.getTags();
	this.repaint = () => {
		window.RepaintRect(this.x, this.y, this.w, this.h);
	};
	this.refresh = () => {
		this.getTags();
	};
  this.draw = (gr, x, y, w) => {
		this.x = x;
		this.y = y-3;
		this.w = w;

		var select_start = this.tracknumber > 9 ? 4: 0;
		var text_height = properties.show2lines ? Math.ceil(this.h/2) : this.h;
		var text_y = properties.show2lines ? this.y+3 : this.y;
			
		if((properties.showArtistName || (properties.TFgrouping!="" && properties.TFgrouping.indexOf("artist%")==-1) || (this.artist!=brw.groups[g_showlist.idx].artist && this.artist!="Unknown artist"))) this.artist_text = this.artist;
		else this.artist_text = "";

		var duration = this.length;
		var isPlaying = false;

		if(fb.IsPlaying && fb.GetNowPlaying()!=null && this.metadb.Compare(fb.GetNowPlaying())) {
			isPlaying = true;

			TimeElapsed = g_seconds.toHHMMSS();
			TimeRemaining = this.length_seconds - g_seconds;
			TimeRemaining = "-"+TimeRemaining.toHHMMSS();
			duration = TimeRemaining;

			g_showlist.playing_row_x = this.x;
			g_showlist.playing_row_y = this.y-3;
			g_showlist.playing_row_w = this.w+10;
			g_showlist.playing_row_h = this.h;

			var total_size=this.w-3+select_start-track_gradient_size;
			var elapsed_seconds = g_seconds;
			var progress_elapsed = (globalProperties.smoothProgress === true && g_progress_seconds !== null && isFinite(g_progress_seconds)) ? g_progress_seconds : elapsed_seconds;
			var ratio = Math.min(1, Math.max(0, progress_elapsed/this.length_seconds));
			if(this.length=="ON AIR") {
				var current_size = track_gradient_size+total_size;
				duration = 'ON AIR';
			} else var current_size = track_gradient_size+Math.round(total_size*ratio);
			if(isNaN(current_size) || current_size<0) current_size = track_gradient_size+total_size;
		}
		if(typeof brw.max_duration_length == 'undefined' || brw.max_duration_length==0) brw.max_duration_length = gr.CalcTextWidth("00:00:00", browserFonts.normal);
		
		var length_w = duration.length*brw.max_duration_length/8+30;
		
		if(!g_showlist.light_bg){
			image0 = now_playing_progress0;
			image1 = now_playing_progress1;
		} else {
			image0 = now_playing_img0;
			image1 = now_playing_img1;
		}

		if(isPlaying && !(properties.AlbumArtProgressbar) && properties.drawProgressBar) var color_selected = g_showlist.showlist_selected_grad2_play;
		else var color_selected = g_showlist.showlist_selected_grad2;
			if(this.isSelected) {
			if(!(g_showlist.rows_[this.itemIndex-1] && g_showlist.rows_[this.itemIndex-1].isSelected) || this.isFirstRow) {
				//top
				gr.FillGradRect(this.x+20-track_gradient_size, this.y, track_gradient_size, 1, 0, g_showlist.showlist_selected_grad1,  color_selected, 1.0);
				gr.FillGradRect(this.x+20+this.w+5-(track_gradient_size*2), this.y, track_gradient_size, 1, 0, color_selected, g_showlist.showlist_selected_grad1, 1.0);
				gr.FillSolidRect(this.x+20, this.y, this.w+5-(track_gradient_size*2), 1, color_selected);
			}
			//bottom
			gr.FillGradRect(this.x+20-track_gradient_size, this.y+this.h-1, track_gradient_size, 1, 0, g_showlist.showlist_selected_grad1, color_selected, 1.0);
			gr.FillGradRect(this.x+20+this.w+5-(track_gradient_size*2), this.y+this.h-1, track_gradient_size, 1, 0, color_selected, g_showlist.showlist_selected_grad1, 1.0);
			gr.FillSolidRect(this.x+20, this.y+this.h-1, this.w+5-(track_gradient_size*2), 1, color_selected);

			}
		if(isPlaying && cNowPlaying.flashEnable && cNowPlaying.flash) {
			gr.FillSolidRect(this.x+10, y-2, this.w, this.h-2, g_showlist.g_color_flash_bg);
			gr.DrawRect(this.x+9, y-3, this.w+1, this.h-1, 1.0, g_showlist.g_color_flash_rectline);
		}
		if (isPlaying && properties.drawProgressBar && !(properties.AlbumArtProgressbar) && (cNowPlaying.flashescounter<5 || !cNowPlaying.flashEnable)) {
			gr.FillGradRect(this.x+20-track_gradient_size, y-3, (track_gradient_size>current_size+6)?current_size+6:track_gradient_size, this.h, 0, g_showlist.progressbar_color_bg_off, g_showlist.progressbar_color_bg_on, 1.0); //grad bg
			gr.FillSolidRect(this.x+20, y-3, current_size-7, this.h, g_showlist.progressbar_color_bg_on); //solid bg

			gr.FillGradRect(this.x+20-track_gradient_size, y-3, (track_gradient_size>current_size+6)?current_size+6:track_gradient_size, 1, 0, g_showlist.progressbar_linecolor2, g_showlist.progressbar_linecolor1, 1.0); //grad top
			gr.FillSolidRect(this.x+20, y-3, current_size-7, 1, g_showlist.progressbar_linecolor1); //line top
			if(!g_showlist.light_bg) gr.FillSolidRect(this.x+20-track_gradient_size, y-4, current_size-5+track_gradient_size, 1, g_showlist.progressbar_color_shadow); //horizontal top shadow

			gr.FillGradRect(this.x+20-track_gradient_size, y-4+this.h, (track_gradient_size>current_size+6)?current_size+6:track_gradient_size, 1, 0, g_showlist.progressbar_linecolor2, g_showlist.progressbar_linecolor1, 1.0); //grad bottom
			gr.FillSolidRect(this.x+20, y-4+this.h, current_size-7, 1, g_showlist.progressbar_linecolor1); //line bottom
			gr.FillSolidRect(this.x+current_size+12, y-2, 1, this.h-2, g_showlist.progressbar_linecolor1);	//vertical line
			gr.FillSolidRect(this.x+current_size+13, y-4, 2, this.h+1, g_showlist.progressbar_color_shadow);	//vertical shadow
			gr.FillSolidRect(this.x+20-track_gradient_size, y-3+this.h, current_size-5+track_gradient_size, 2, g_showlist.progressbar_color_shadow);	//horizontal bottom shadow
		}

		if (properties.showRating && ((properties.showRatingSelected && this.isSelected) || (properties.showRatingRated && this.rating>0) || (!properties.showRatingSelected && !properties.showRatingRated))) {
			rating_vpadding = 4;
			(typeof this.rating_length === 'undefined' || this.rating_length === 0) && (this.rating_length = gr.CalcTextWidth("HHHHH", browserFonts.plus6));
			!g_showlist.ratingImages && g_showlist.SetRatingImages(this.rating_length, text_height-rating_vpadding*(properties.show2lines?1:2), g_showlist.rating_icon_on, g_showlist.rating_icon_off, g_showlist.rating_icon_border, typeof(this.light_bg!=='undefined'));
			this.rating_x = this.x + this.w - length_w - this.rating_length + 15;
		} else {
			this.rating_length = 0;
			this.rating_x = 0;
		};

		this.tracknumber === "NaN" && (this.tracknumber = "?");
		this.tracknumber_w === 0 && (this.tracknumber_w = gr.CalcTextWidth(this.discnumber + this.tracknumber, browserFonts.normal) + 22);

		if (isPlaying) {
			elapsed_seconds % 2 === 0
				? gr.DrawImage(image0, this.x+12,  text_y+Math.ceil((text_height-image0.Height)/2), image0.Width, image0.Height, 0, 0, image0.Width, image0.Height,0,255)
				: gr.DrawImage(image1, this.x+12,  text_y+Math.ceil((text_height-image1.Height)/2), image1.Width, image1.Height, 0, 0, image1.Width, image1.Height,0,255);
		} else {
			gr.GdiDrawText(this.discnumber + (this.tracknumber !== "?" ? this.tracknumber : "-"), browserFonts.normal, g_showlist.colorSchemeTextFaded, this.x - 2, text_y, this.tracknumber_w, text_height, DT_RIGHT | DT_VCENTER | DT_CALCRECT | DT_END_ELLIPSIS | DT_NOPREFIX);
		}

		var tx = this.x + this.tracknumber_w + 10;
		var tw = this.w - this.tracknumber_w - length_w - (this.rating_length==0?0:this.rating_length+10)
		var tw2 = this.w - this.tracknumber_w - length_w;
        gr.GdiDrawText(this.title, browserFonts.normal, g_showlist.colorSchemeText, tx, text_y, tw, text_height, DT_LEFT | DT_VCENTER | DT_CALCRECT | DT_END_ELLIPSIS | DT_NOPREFIX);

		this.title_length === 0 && (this.title_length = gr.CalcTextWidth(this.title, browserFonts.normal));

		if (this.artist_text !== "" && !properties.show2lines) {
			gr.GdiDrawText(` - ${this.artist_text}`, browserFonts.italic, g_showlist.colorSchemeTextFaded, tx + this.title_length, text_y, tw - this.title_length, text_height, DT_LEFT | DT_VCENTER | DT_CALCRECT | DT_END_ELLIPSIS | DT_NOPREFIX);
			this.artist_length === 0 && (this.artist_length = gr.CalcTextWidth(` - ${this.artist_text}`, browserFonts.italic));
		}
		if((properties.showPlaycount || properties.showCodec || properties.showBitrate) && !properties.show2lines){
			this.playcount_text = "  ("+this.playcount+")";
			if(this.playcount_length==0) this.playcount_length = gr.CalcTextWidth(this.playcount_text, browserFonts.min2);
			gr.GdiDrawText(this.playcount_text, browserFonts.min2, g_showlist.colorSchemeTextFaded, tx + this.title_length + this.artist_length, text_y, tw - this.title_length - this.artist_length, text_height, DT_LEFT | DT_VCENTER | DT_CALCRECT | DT_END_ELLIPSIS | DT_NOPREFIX);
		} else {
			this.playcount_length = 0;
			this.playcount_text = '';
		}
		if(properties.show2lines) {
			if(this.secondLine=="") this.secondLine = this.artist_text+(this.artist_text!=""?" - ":"")+this.playcount;
			if(this.secondLine_length==0) this.secondLine_length = gr.CalcTextWidth(this.secondLine, browserFonts.normal);
			gr.GdiDrawText(this.secondLine, browserFonts.normal, g_showlist.colorSchemeTextFaded, tx, text_y+text_height-6, tw2, text_height, DT_LEFT | DT_VCENTER | DT_CALCRECT | DT_END_ELLIPSIS | DT_NOPREFIX);
		}
		if(properties.showToolTip && ((this.title_length + this.artist_length + this.playcount_length) > tw || this.secondLine_length>tw2)) {
			this.showToolTip = true;
			this.ToolTipText = this.title;
			if(this.secondLine_length==0){
				if(this.artist_text!="") this.ToolTipText += " - "+this.artist_text;
				this.ToolTipText += this.playcount_text;
			} else {
				this.ToolTipText += "\n"+this.secondLine;
			}
			
		} else this.showToolTip = false;

        gr.GdiDrawText(duration, browserFonts.normal, g_showlist.colorSchemeText, this.x + this.w - length_w, text_y, length_w, text_height, DT_RIGHT | DT_VCENTER | DT_CALCRECT | DT_END_ELLIPSIS | DT_NOPREFIX);

        if(isPlaying && properties.AlbumArtProgressbar && properties.drawProgressBar && (cNowPlaying.flashescounter<5 || !cNowPlaying.flashEnable)) {
				var playingText = gdi.CreateImage(this.w+10, this.h);
				pt = playingText.GetGraphics();
					pt.SetTextRenderingHint(5);
					if(typeof(g_showlist.g_wallpaperImg) == "undefined" || !g_showlist.g_wallpaperImg) {
						g_showlist.g_wallpaperImg = setWallpaperImgV2(g_showlist.showlist_img, g_showlist.pl[0], true, this.w, this.h*16,properties.wallpaperblurvalue,false);
						//g_showlist.g_wallpaperImg = setWallpaperImg(globalProperties.default_wallpaper, g_showlist.pl[0], true, this.w, this.h*16,properties.wallpaperblurvalue,false);
					};
					pt.DrawImage(g_showlist.g_wallpaperImg, 10, 0, this.w,  this.h, 0, 0, g_showlist.g_wallpaperImg.Width, this.h);
					if(!g_showlist.light_bg) pt.FillSolidRect (10, 0, this.w, this.h, dark.albumartprogressbar_overlay);  //solid bg
					else pt.FillSolidRect (10, 0, this.w, this.h, colors.albumartprogressbar_overlay);  //solid bg
					if(elapsed_seconds%2==0)
						pt.DrawImage(now_playing_progress0, 12, text_y-this.y+Math.round(text_height/2-now_playing_progress0.Height/2), now_playing_progress0.Width, now_playing_progress0.Height, 0, 0, now_playing_progress0.Width, now_playing_progress0.Height,0,255);
					else
						pt.DrawImage(now_playing_progress1, 12, text_y-this.y+Math.round(text_height/2-now_playing_progress0.Height/2), now_playing_progress1.Width, now_playing_progress1.Height, 0, 0, now_playing_progress1.Width, now_playing_progress1.Height,0,255);
					pt.DrawString(duration, browserFonts.normal, colors.albumartprogressbar_txt, 0 + this.w - length_w, text_y-this.y+1, length_w, text_height-g_showlist.textBot, 554696704);
				playingText.ReleaseGraphics(pt);
				gr.DrawImage(playingText, this.x, this.y, current_size+12, this.h, 0, 0, current_size+12, this.h, 0, 255);
				gr.DrawRect(this.x+10, this.y, Math.min(current_size+1,this.w), this.h-1,1,g_showlist.albumartprogressbar_color_rectline);

				if(this.rating_x>0) var title_w = Math.min(current_size-this.tracknumber_w+2,(this.rating_x - this.x - this.tracknumber_w - 20));
				else var title_w = Math.min(current_size-this.tracknumber_w+2,this.w-this.tracknumber_w+12-length_w);
				gr.GdiDrawText(this.title, browserFonts.normal, colors.albumartprogressbar_txt, tx, text_y, title_w, text_height, DT_LEFT | DT_VCENTER | DT_CALCRECT | DT_NOPREFIX);
				if(this.artist_text!="" && !properties.show2lines){
					gr.GdiDrawText(" - "+this.artist_text, browserFonts.italic, colors.albumartprogressbar_txt, tx + this.title_length, text_y, title_w - this.title_length, text_height, DT_LEFT | DT_VCENTER | DT_CALCRECT | DT_NOPREFIX);
				}
				if(properties.show2lines) {
					gr.GdiDrawText(this.artist_text+(this.artist_text!=""?" - ":"")+this.playcount, browserFonts.normal, colors.albumartprogressbar_txt, tx, text_y+text_height-6, title_w, text_height, DT_LEFT | DT_VCENTER | DT_CALCRECT | DT_NOPREFIX);
				}				
				if((properties.showPlaycount || properties.showCodec || properties.showBitrate) && ((tx + this.title_length+ this.artist_length+this.playcount_length+5)<this.rating_x) || (this.rating_x<=0 && (this.tracknumber_w -12 + this.title_length+ this.artist_length+this.playcount_length<this.w - length_w))){
					gr.GdiDrawText(this.playcount_text, browserFonts.min2, colors.albumartprogressbar_txt, tx + this.title_length + this.artist_length, text_y, current_size-this.tracknumber_w+2 - this.title_length- this.artist_length, text_height, DT_LEFT | DT_VCENTER | DT_CALCRECT | DT_NOPREFIX);
				}
        }
		// rating Stars
		if(properties.showRating && g_showlist.ratingImages && ((properties.showRatingSelected && this.isSelected) || (properties.showRatingRated && this.rating>0) || (!properties.showRatingSelected && !properties.showRatingRated))) {
			if(this.ishover_rating && this.hover_rating>-1) {
				var rating = this.hover_rating;
			} else
				var rating = this.rating;
			gr.DrawImage(g_showlist.ratingImages[rating], this.rating_x, this.y+rating_vpadding, g_showlist.ratingImages[rating].Width, g_showlist.ratingImages[rating].Height, 0, 0, g_showlist.ratingImages[rating].Width, g_showlist.ratingImages[rating].Height, 0, 255);
		};
    }
    this.check = function(event, x, y) {
        this.ishover = (x > this.x+10 && x < this.x + 10 + this.w - 5 && y >= this.y && y < this.y + this.h);

        this.ishover_rating = properties.showRating && this.ishover && (x > this.rating_x-this.rating_length/5 && x < this.rating_x + this.rating_length) && (!properties.showRatingSelected || this.isSelected || (properties.showRatingRated && this.rating>0));

        switch(event) {
            case "down":
                if(this.ishover && y > brw.y) {
					this.metadblist_selection = plman.GetPlaylistSelectedItems(brw.getSourcePlaylist());
                    this.sourceX = x;
                    this.sourceY = y;
                    this.clicked = true;
					brw.dragEnable = true;

					plman.SetPlaylistFocusItemByHandle(brw.getSourcePlaylist(),this.metadb);
					playlistTrackId = plman.GetPlaylistFocusItemIndex(brw.getSourcePlaylist());
					var focusTrackIndex = g_showlist.last_click_row_index;
					if(utils.IsKeyPressed(VK_SHIFT) && focusTrackIndex>-1) {
						var affectedItems = Array();
						if(focusTrackIndex < this.itemIndex) {
							var deb = focusTrackIndex;
							var fin = this.itemIndex;
						} else {
							var deb = this.itemIndex;
							var fin = focusTrackIndex;
						};
						for(var i = deb; i <= fin ;i++) {
							plman.SetPlaylistFocusItemByHandle(brw.getSourcePlaylist(),g_showlist.rows_[i].metadb);
							plman.SetPlaylistSelectionSingle(brw.getSourcePlaylist(), plman.GetPlaylistFocusItemIndex(brw.getSourcePlaylist()), true);
							g_showlist.rows_[i].isSelected = true;
						};
						//plman.SetPlaylistFocusItem(brw.getSourcePlaylist(), playlistTrackId);
					} else if(utils.IsKeyPressed(VK_CONTROL)) {
						if(plman.IsPlaylistItemSelected(brw.getSourcePlaylist(), playlistTrackId)) {
							plman.SetPlaylistSelectionSingle(brw.getSourcePlaylist(), playlistTrackId, false);
							this.isSelected = false;
						} else {
							plman.SetPlaylistSelectionSingle(brw.getSourcePlaylist(), playlistTrackId, true);
							this.isSelected = true;
						};
					} else {
						if(plman.IsPlaylistItemSelected(brw.getSourcePlaylist(), playlistTrackId)) {
							this.select_on_mouse_up = true;
						} else {
							g_showlist.clearSelection();
							plman.SetPlaylistSelectionSingle(brw.getSourcePlaylist(), playlistTrackId, true);
							plman.SetPlaylistFocusItem(brw.getSourcePlaylist(), playlistTrackId);
							this.isSelected = true;
						};
						// check if rating to update ?
						if(!g_dragR && this.ishover_rating) {
							// calc new rating
							var l_rating = Math.ceil((x - this.rating_x) / (this.rating_length / 5) + 0.1);
							if(l_rating > 5) l_rating = 5;
							else if(l_rating < 0) l_rating = 0;
							// update if new rating <> current track rating
							g_rating_updated = true;
							brw.dragEnable = false;
							g_rating_rowId = this.itemIndex;
							if(l_rating!=this.rating) this.rating = rateSong(l_rating,this.rating, this.metadb);
							g_showlist.track_rated = true;
						};
						if(trackinfoslib_state.isActive() && nowplayinglib_state.isActive() && properties.right_panel_follow_cursor)
							window.NotifyOthers("trigger_on_focus_change",Array(brw.getSourcePlaylist(),playlistTrackId,this.metadb));
					}
					brw.repaint();

					g_showlist.last_click_row_index = this.itemIndex;
                    g_showlist.selected_row = this.metadb;
					//if(brw.followActivePlaylist) plman.SetPlaylistFocusItemByHandle(plman.ActivePlaylist,this.metadb);
                    rowSelection = this;
                } else {
                    this.clicked = false;
                }
				return this.ishover;
                break;
            case "up":
                this.clicked = false;
				brw.dragEnable = false;

                if(!g_dragR && this.select_on_mouse_up) {
					plman.SetPlaylistFocusItemByHandle(brw.getSourcePlaylist(),this.metadb);
					playlistTrackId = plman.GetPlaylistFocusItemIndex(brw.getSourcePlaylist());
					if(!utils.IsKeyPressed(VK_SHIFT) && !utils.IsKeyPressed(VK_CONTROL) && !g_showlist.track_rated) {
						if(plman.IsPlaylistItemSelected(brw.getSourcePlaylist(), playlistTrackId)) {
							g_showlist.clearSelection();
							plman.SetPlaylistSelectionSingle(brw.getSourcePlaylist(), playlistTrackId, true);
							plman.SetPlaylistFocusItem(brw.getSourcePlaylist(), playlistTrackId);
							this.isSelected = true;
						};
					};
				}
				this.select_on_mouse_up = false;
				return this.ishover;
                break;
            case "dblclk":
                if(this.ishover) {
					if(!getRightPlaylistState() || brw.SourcePlaylistIdx==plman.PlayingPlaylist){
						if(!brw.followActivePlaylist){
							plman.ActivePlaylist = brw.SourcePlaylistIdx;
							plman.PlayingPlaylist = brw.SourcePlaylistIdx;
						}
						var a = g_showlist.idx;
						plman.SetPlaylistFocusItemByHandle(plman.ActivePlaylist, this.metadb);
						if(fb.IsPaused) fb.Stop();
						plman.FlushPlaybackQueue();
						fb.RunContextCommandWithMetadb("Add to playback queue", this.metadb);
						fb.Play();
					} else {
						var PlaybackPlaylist = brw.getPlaybackPlaylist();
						plman.ClearPlaylist(PlaybackPlaylist);
						plman.InsertPlaylistItems(PlaybackPlaylist, 0, brw.GetFilteredTracks(g_showlist.idx));// brw.groups[g_showlist.idx].pl);
						plman.PlayingPlaylist = PlaybackPlaylist;//plman.ActivePlaylist = PlaybackPlaylist;
						plman.SetPlaylistFocusItemByHandle(PlaybackPlaylist, this.metadb);
						if(fb.IsPaused) fb.Stop();
						plman.FlushPlaybackQueue();
						plman.AddPlaylistItemToPlaybackQueue(PlaybackPlaylist, this.itemIndex)
						fb.Play();
						//fb.RunContextCommandWithMetadb("Add to playback queue", this.metadb);
						//fb.Play();
					}
                }
                break;
            case "right":
                if(this.ishover) {
					plman.SetPlaylistFocusItemByHandle(brw.getSourcePlaylist(),this.metadb);
					var playlistTrackId = plman.GetPlaylistFocusItemIndex(brw.getSourcePlaylist());
					if(!plman.IsPlaylistItemSelected(brw.getSourcePlaylist(), playlistTrackId)) {
						g_showlist.clearSelection();
						plman.SetPlaylistSelectionSingle(brw.getSourcePlaylist(), playlistTrackId, true);
						this.isSelected = true;
					}
                    return true;
                }
                break;
            case "move":
                if(this.ishover_rating && !g_dragR) {
                    if(!this.cursorHand) {
						g_cursor.setCursor(IDC_HAND,"rating");
						this.cursorHand = true;
					}
					if(brw.TooltipRow==this.itemIndex) {
						brw.TooltipRow = -1;
						g_tooltip.Deactivate();
					}
					this.hover_rating_old = this.hover_rating;
					this.hover_rating = Math.ceil((x - this.rating_x) / (this.rating_length / 5) + 0.1);
					if(this.hover_rating > 5) this.hover_rating = 5;
					else if(this.hover_rating < 0) this.hover_rating = 0;
					if(this.hover_rating_old != this.hover_rating) this.repaint();
                } else if(!g_dragR){
                    if(this.cursorHand) {
						g_cursor.setCursor(IDC_ARROW,22);
						this.cursorHand = false;
						this.hover_rating = -1;
						this.repaint();
					}
					if(properties.showToolTip && this.showToolTip && !(g_dragA || g_dragR || g_scrollbar.cursorDrag)){
						if(this.ishover && brw.TooltipRow!=this.itemIndex && !this.ishover_rating) {
							brw.TooltipRow=this.itemIndex;
							new_tooltip_text=this.ToolTipText;//+"\n"+this.artist;
							g_tooltip.ActivateDelay(new_tooltip_text, x+10, y+20, globalProperties.tooltip_delay, 1200);
						}
						if(brw.TooltipRow==this.itemIndex && !this.ishover) {
							brw.TooltipRow = -1;
							g_tooltip.Deactivate();
						}
					}
                };
				if(properties.DragToPlaylist) {
					if(!g_dragR && this.clicked && brw.dragEnable && (Math.abs(x - this.sourceX) > 10 || Math.abs(y - this.sourceY) > 10)) {
						g_dragR = true;
						g_tooltip.Deactivate();
						g_dragR_metadb = g_showlist.selected_row;
						g_plmanager.isOpened = true;
						// rebuild playlists list
						g_plmanager.setPlaylistList();
						if(this.sourceX > this.x + Math.round(this.w/2)) {
							g_plmanager.side = "right";
						} else {
							g_plmanager.side = "right";
						}
						g_drag_timer = true;

						brw.repaint();
					}
				}
                break;
        }
		return this.ishover;
    }

}

oColumn = function() {
   this.rows = [];
}

oShowList = function(parentPanelName) {
    this.parentPanelName = parentPanelName;
    this.y = 0;
    this.h = 0;
    this.heightMin = properties.showlistheightMin;
    this.heightMax = window.Height-brw.rowHeight*2;
	if(this.heightMin>this.heightMax) this.heightMax=this.heightMin;
    this.totalHeight = 0;
    this.idx = -1;
    this.rowIdx = -1;
    this.nbRows = 0;
    this.delta = 0;
    this.delta_ = 0;
    this.marginTop = 20;
    this.marginBot = 15;
    this.coverMarginTop = 35;
	this.click_down_scrollbar = false;
    this.paddingTop = browserFontSize*6+30;
	this.paddingBot = 0;
	this.isPlaying = false;
    this.MarginLeft = 8;
    this.MarginRightStandard = 42;
    this.MarginRightFromCover = 10;
    this.CoverSize = EoleScaling.scale(properties.showlistCoverMaxSize);
	this.coverRealSize = this.CoverSize;
	this.marginCover = EoleScaling.scale(properties.showlistCoverMargin);
	this.cover_shadow = null;
    this.columns = [];
    this.rows_ = [];
    this.textBot = 4;
    this.columnWidthMin = 230;
    this.columnWidth = 0;
    this.columnsOffset = 0;
    this.avoid_sending_album_infos = false;
    this.playing_row_x = 0;
    this.playing_row_y = 0;
    this.playing_row_w = 0;
    this.playing_row_h = 0;
	
    this.playing_row_x = 0;
    this.playing_row_y = 0;
    this.playing_row_w = 0;
    this.playing_row_h = 0;
	this.isHoverLink = false;
	this.hscr_height = 20;
	this.hscr_btn_w = 30;
	this.hscr_btn_h = this.hscr_height+2;
	this.drag_showlist_hscrollbar = false;
	this.drag_start_x = 0;
	this.drag_old_x = 0;
	this.drag_x = 0;
	this.last_click_row_index = -1;
	this.getColorSchemeFromImageDone = false;
	this.ratingImgsLight = false;
	this.ratingImgsDark = false;
	this.tooltipActivated = false;
	this.selected_row = false;
	this.track_rated = false;
	this.genre = '';
	this.cursor = IDC_ARROW;
	this.odd_tracks_count = false;
	this.album_info_sent = true;
	this.isHoverCover = false;
	this.cover_x = -1;
	this.cover_y = -1;
	this.links = {
		album : new SimpleButton(0, 0, 0, 0, "albumLink", "Show this album", function () {
			scroll = scroll_ = 0;
			quickSearch(g_showlist.pl[0],"album");
		},false,false,false,ButtonStates.normal,255),
		artist : new SimpleButton(0, 0, 0, 0, "artistLink", "Show all of this artist", function () {
			scroll = scroll_ = 0;
			quickSearch(g_showlist.pl[0],"artist");
		},false,false,false,ButtonStates.normal,255),
		genre : new SimpleButton(0, 0, 0, 0, "genreLink", "Show all of this genre", function () {
			scroll = scroll_ = 0;
			quickSearch(g_showlist.pl[0],"genre");
		},false,false,false,ButtonStates.normal,255),
	}
	this.on_init = function(){
		if(properties.CoverGridNoText){
			this.marginTop = -1;
			this.marginBot = 0;
			this.coverMarginTop = 0;
			this.paddingTop = browserFontSize*5;
			this.paddingBot = 35;
		} else {
			this.marginTop = 20;
			this.marginBot = 15;
			this.coverMarginTop = 35;
			this.paddingTop = browserFontSize*5+22;
			this.paddingBot = 12;
		}
		this.margins_plus_paddings = this.paddingTop + this.paddingBot + (this.marginTop+this.marginBot);
	}
	this.onFontChanged = function(){
		this.ratingImages = false;
		this.ratingImgsLight = false;
		this.ratingImgsDark = false;		
		this.textHeight = Math.ceil(browserFontSize * 1.8)*(properties.show2lines?2:1)+this.textBot;
		this.on_init();
	}
	this.onFontChanged();
	this.setCover = function(){
		if(!isImage(brw.groups[this.idx].cover_img)) {
			brw.GetAlbumCover(this.idx);
		}
		this.showlist_img = brw.groups[this.idx].cover_img;

		this.setShowListArrow();
		this.setColumnsButtons(false);
		this.setCloseButton(false);
		this.setPlayButton();
	}
	this.getColorSchemeFromImage = function() {
        if(!isImage(this.showlist_img)) this.setCover();
		if(!isImage(this.showlist_img)) return;

		var tint = chooseCoverTint(this.showlist_img);
		this.getColorSchemeFromImageDone = true;
		if(!tint) {
			this.light_bg = !properties.darklayout;
			// showlist_bg can be a translucent wallpaper overlay in the album-art themes; cover-colored rows still need an opaque background.
			this.colorSchemeBack = setAlpha(colors.showlist_bg, 255);
			this.setColors();
			return;
		}
		this.light_bg = tint.lightBg;
		var new_H = tint.h, new_S = tint.s, new_L = tint.l;
		this.colorSchemeBack = HSL2RGB(new_H, new_S, new_L, "RGB");
		this.setColors();
		if(properties.AlbumArtProgressbar && this.light_bg){
			this.progressbar_color_bg_on = setAlpha(HSL2RGB(new_H, Math.min(new_S*0.45,100), Math.min(40,new_L*0.75), "RGB"),200);
		} else if(properties.AlbumArtProgressbar){
			this.progressbar_color_bg_on = setAlpha(HSL2RGB(new_H, Math.min(new_S*0.75,100), Math.min(50,Math.max(35,new_L*1.6)), "RGB"),200);
		} else if(new_L<10 && (properties.showListColoredOneColor || properties.showListColoredMixedColor) && properties.showListColored) {
			this.progressbar_color_bg_on = HSL2RGB(new_H, Math.min(new_S*0.35,100), new_L+13, "RGB");
		}
		if(this.light_bg) {
			if(new_L < 60) this.colorSchemeTextFaded = GetGrey(20);
			else this.colorSchemeTextFaded = HSL2RGB(new_H, Math.min(new_S*0.55,50), Math.min(30,new_L), "RGB");
		} else {
			if(new_L <= 45 && new_S > 50) this.colorSchemeTextFaded = GetGrey(210);
			else this.colorSchemeTextFaded = HSL2RGB(new_H, (new_L<10?Math.min(new_S*new_L/100,30):Math.min(new_S*0.65,15)), Math.max(70,new_L), "RGB");
			//Math.min(new_S*new_L/100,30)
		}
		this.getColorSchemeFromImageDone = true;
    }
	this.setImages = function () {
		this.setShowListArrow();
		this.setCloseButton(false);
		this.setPlayButton();
		this.setColumnsButtons(false);
		this.cover_shadow = null;
		this.reset();
	}
    this.setShowListArrow = function () {
        var gb;
        this.showListArrow = gdi.CreateImage(27, 17);
        gb = this.showListArrow.GetGraphics();
        gb.SetSmoothingMode(1);
        var pts1 = Array(2,12, 13,1, 24,12);
        gb.FillPolygon(this.color_showlist_arrow, 0, pts1);
        gb.DrawLine(2,12, 12,2, 1.0, this.border_color);
        gb.DrawLine(13,2, 23,12, 1.0, this.border_color);
        this.showListArrow.ReleaseGraphics(gb);
    }
	this.SetRatingImages = function(width, height, on_color, off_color, border_color,save_imgs){
		if(typeof(on_color) == "undefined" || typeof(off_color) == "undefined"|| typeof(border_color) == "undefined") return false;
		if(typeof(save_imgs) == "undefined") var save_imgs = true;

		if(this.light_bg) this.ratingImages = this.ratingImgsLight;
		else this.ratingImages = this.ratingImgsDark;

		if(!this.ratingImages) {
			var star_padding =-1;
			var star_indent = 2;
			var star_size = height;
			var star_height = height;
			while(star_padding<0) {
				star_size = star_height;
				star_padding = Math.round((width-5*star_size)/4);
				star_height--;
			}
			if(star_height < height) var star_vpadding = Math.floor((height - star_height)/2);

			this.ratingImages = Array();
			
			for (var rating = 0; rating <= 5; rating++) {
				var img = gdi.CreateImage(width, height);
				var gb = img.GetGraphics();
				for (var i = 0; i < 5; i++) {
					DrawPolyStar(gb, i*(star_size+star_padding), star_vpadding, star_size, star_indent, 10, 0, colors.border, ((i<rating) ? on_color : off_color));
				}
				img.ReleaseGraphics(gb);
			
				this.ratingImages[rating] = img;
			}
			if(this.light_bg && save_imgs) this.ratingImgsLight = this.ratingImages;
			else if(save_imgs) this.ratingImgsDark = this.ratingImages;
		}
	}
    this.setPlayButton = function () {
		if(!this.play_bt) {
			this.play_img = gdi.CreateImage(70, 70);
			gb = this.play_img.GetGraphics();
				var xpos = 26;
				var ypos = 23;
				var width = 20;
				var height = 23;
				gb.SetSmoothingMode(2);
				gb.FillPolygon(colors.play_bt, 0, Array(xpos, ypos, xpos+width, ypos+height/2, xpos, ypos+height));
				gb.SetSmoothingMode(0);
			this.play_img.ReleaseGraphics(gb);
			if(typeof(this.play_bt) == "undefined") {
				this.play_bt = new button(this.play_img, this.play_img, this.play_img,"showlist_play","Play album");
			} else {
				this.play_bt.img[0] = this.closeTracklist_off;
				this.play_bt.img[1] = this.closeTracklist_ov;
				this.play_bt.img[2] = this.closeTracklist_ov;
			}		
		}
	}
    this.setCloseButton = function (save_btns) {
		if(typeof(save_btns) == "undefined") var save_btns = true;

		if(this.light_bg) this.close_bt = this.close_btLight;
		else this.close_bt = this.close_btDark;

		if(!this.close_bt) {
			var gb;
			// *** Close button ***
			this.big_CloseButton = false;
			this.closeTracklist_off = gdi.CreateImage(EoleScaling.scale(19), EoleScaling.scale(18));
			gb = this.closeTracklist_off.GetGraphics();
				gb.SetSmoothingMode(2);
				if(this.big_CloseButton){
					gb.DrawLine(4,4, EoleScaling.scale(12), EoleScaling.scale(12), 1.0, this.showlist_close_icon);
					gb.DrawLine(4,EoleScaling.scale(12), EoleScaling.scale(12), 4, 1.0, this.showlist_close_icon);
				} else {
					gb.DrawLine(5,6, EoleScaling.scale(11), EoleScaling.scale(12), 1.0,  this.showlist_close_icon);
					gb.DrawLine(5,EoleScaling.scale(12), EoleScaling.scale(11), 6, 1.0,  this.showlist_close_icon);
				}
			this.closeTracklist_off.ReleaseGraphics(gb);

			this.closeTracklist_ov = gdi.CreateImage(EoleScaling.scale(19), EoleScaling.scale(18));
			gb = this.closeTracklist_ov.GetGraphics();
				if(this.big_CloseButton) gb.FillSolidRect(0, 0, EoleScaling.scale(16), EoleScaling.scale(16), this.showlist_close_bg);
				else gb.FillSolidRect(1, 2, EoleScaling.scale(14), EoleScaling.scale(14), this.showlist_close_bg);
				gb.SetSmoothingMode(2);
				if(this.big_CloseButton){
					gb.DrawLine(4,4, EoleScaling.scale(12), EoleScaling.scale(12), 1.0, this.showlist_close_iconhv);
					gb.DrawLine(4,EoleScaling.scale(12), EoleScaling.scale(12), 4, 1.0, this.showlist_close_iconhv);
				} else {
					gb.DrawLine(5,6, EoleScaling.scale(11), EoleScaling.scale(12), 1.0,  this.showlist_close_iconhv);
					gb.DrawLine(5,EoleScaling.scale(12), EoleScaling.scale(11), 6, 1.0,  this.showlist_close_iconhv);
				}
			this.closeTracklist_ov.ReleaseGraphics(gb);

			if(typeof(this.close_bt) == "undefined") {
				this.close_bt = new button(this.closeTracklist_off, this.closeTracklist_ov, this.closeTracklist_ov,"showlist_close","Close tracklist");
			} else {
				this.close_bt.img[0] = this.closeTracklist_off;
				this.close_bt.img[1] = this.closeTracklist_ov;
				this.close_bt.img[2] = this.closeTracklist_ov;
			}

			if(this.light_bg && save_btns) this.close_btLight = this.close_bt;
			else if(save_btns) this.close_btDark = this.close_bt;
		}
    }

    this.setColumnsButtons = function (save_btns) {
		if(typeof(save_btns) == "undefined") var save_btns = true;

		if(this.light_bg) {
			this.prev_bt = this.prev_btLight;
			this.next_bt = this.next_btLight;
		} else {
			this.prev_bt = this.prev_btDark;
			this.next_bt = this.next_btDark;
		}
		if(!this.next_bt || !this.prev_bt) {
			var gb;
			var xpts_mtop = Math.ceil((this.hscr_btn_h-9)/2);
			var xpts_mright_prev = Math.floor((this.hscr_btn_w-5)/2);
			var xpts_mright_next = Math.ceil((this.hscr_btn_w-5)/2)+1;
			this.nextColumn_off = gdi.CreateImage(this.hscr_btn_w, this.hscr_btn_h);
			gb = this.nextColumn_off.GetGraphics();
				var xpts1 = Array(1+xpts_mright_next,xpts_mtop, 5+xpts_mright_next,4+xpts_mtop, 1+xpts_mright_next,8+xpts_mtop, xpts_mright_next,7+xpts_mtop, 3+xpts_mright_next,4+xpts_mtop, xpts_mright_next,1+xpts_mtop);
				var xpts2 = Array(1+xpts_mright_next,1+xpts_mtop, 4+xpts_mright_next,4+xpts_mtop, 1+xpts_mright_next,7+xpts_mtop, 4+xpts_mright_next,4+xpts_mtop);
				gb.FillPolygon(this.colorSchemeText, 0, xpts1);
				gb.FillPolygon(this.colorSchemeText, 0, xpts2);
			this.nextColumn_off.ReleaseGraphics(gb);

			this.nextColumn_ov = gdi.CreateImage(this.hscr_btn_w, this.hscr_btn_h);
			gb = this.nextColumn_ov.GetGraphics();
				gb.FillSolidRect(0, 0, 1, 25,  this.showlist_scroll_btns_line);
				gb.FillSolidRect(1, 0, 39, 1,  this.showlist_scroll_btns_line);
				gb.FillSolidRect(1, 1, 39, 24,  this.showlist_scroll_btns_bg);
				var xpts1 = Array(1+xpts_mright_next,xpts_mtop, 5+xpts_mright_next,4+xpts_mtop, 1+xpts_mright_next,8+xpts_mtop, xpts_mright_next,7+xpts_mtop, 3+xpts_mright_next,4+xpts_mtop, xpts_mright_next,1+xpts_mtop);
				var xpts2 = Array(1+xpts_mright_next,1+xpts_mtop, 4+xpts_mright_next,4+xpts_mtop, 1+xpts_mright_next,7+xpts_mtop, 4+xpts_mright_next,4+xpts_mtop);
				gb.FillPolygon(this.colorSchemeText, 0, xpts1);
				gb.FillPolygon(this.colorSchemeText, 0, xpts2);
			this.nextColumn_ov.ReleaseGraphics(gb);

			this.prevColumn_off = gdi.CreateImage(this.hscr_btn_w, this.hscr_btn_h);
			gb = this.prevColumn_off.GetGraphics();
				var xpts3 = Array(4+xpts_mright_prev,xpts_mtop, xpts_mright_prev,4+xpts_mtop, 4+xpts_mright_prev,8+xpts_mtop, 5+xpts_mright_prev,7+xpts_mtop, 2+xpts_mright_prev,4+xpts_mtop, 5+xpts_mright_prev,1+xpts_mtop);
				var xpts4 = Array(4+xpts_mright_prev,1+xpts_mtop, 1+xpts_mright_prev,4+xpts_mtop, 4+xpts_mright_prev,7+xpts_mtop, 1+xpts_mright_prev,4+xpts_mtop);
				gb.FillPolygon(this.colorSchemeText, 0, xpts3);
				gb.FillPolygon(this.colorSchemeText, 0, xpts4);
			this.prevColumn_off.ReleaseGraphics(gb);

			this.prevColumn_ov = gdi.CreateImage(this.hscr_btn_w, this.hscr_btn_h);
			gb = this.prevColumn_ov.GetGraphics();
				gb.FillSolidRect(39, 1, 1, 25,  this.showlist_scroll_btns_line);
				gb.FillSolidRect(0, 0, 40, 1,  this.showlist_scroll_btns_line);
				gb.FillSolidRect(0, 1, 39, 24,  this.showlist_scroll_btns_bg);

				var xpts3 = Array(4+xpts_mright_prev,xpts_mtop, xpts_mright_prev,4+xpts_mtop, 4+xpts_mright_prev,8+xpts_mtop, 5+xpts_mright_prev,7+xpts_mtop, 2+xpts_mright_prev,4+xpts_mtop, 5+xpts_mright_prev,1+xpts_mtop);
				var xpts4 = Array(4+xpts_mright_prev,1+xpts_mtop, 1+xpts_mright_prev,4+xpts_mtop, 4+xpts_mright_prev,7+xpts_mtop, 1+xpts_mright_prev,4+xpts_mtop);
				gb.FillPolygon(this.colorSchemeText, 0, xpts3);
				gb.FillPolygon(this.colorSchemeText, 0, xpts4);
			this.prevColumn_ov.ReleaseGraphics(gb);

			if(typeof(this.prev_bt) == "undefined") {
				this.prev_bt = new button(this.prevColumn_off, this.prevColumn_ov, this.prevColumn_ov,"showlist_prev","Show previous tracks");
			} else {
				this.prev_bt.img[0] = this.prevColumn_off;
				this.prev_bt.img[1] = this.prevColumn_ov;
				this.prev_bt.img[2] = this.prevColumn_ov;
			}

			if(typeof(this.next_bt) == "undefined") {
				this.next_bt = new button(this.nextColumn_off, this.nextColumn_ov, this.nextColumn_ov,"showlist_next","Show next tracks");
			} else {
				this.next_bt.img[0] = this.nextColumn_off;
				this.next_bt.img[1] = this.nextColumn_ov;
				this.next_bt.img[2] = this.nextColumn_ov;
			}
			if(this.light_bg && save_btns) {
				this.prev_btLight = this.prev_bt;
				this.next_btLight = this.next_bt;
			} else if(save_btns) {
				this.prev_btDark = this.prev_bt;
				this.next_btDark = this.next_bt;
			}
		}
    }

    this.check = function(event, x, y) {
        this.ishover = (x > this.x && x < this.x + this.w && y >= this.y + 20 && y < this.y - 13 + this.h);
		this.ishoverTextTop = (x > this.x + this.MarginLeft && x < this.x + this.MarginLeft + this.text_w) && (y >= this.TopInfoY && y < this.TopInfoY + this.TopInfoHeight);
		var isHoverBtn = false
        switch(event) {
            case "right":
                if(this.ishover) {
                    return true;
                }
                break;
            case "down":
				if(this.ishover || brw.activeIndex < 0) changed = this.clearSelection();
				for (var i in this.links) {
					if (this.links[i].state == ButtonStates.hover) {
						this.links[i].onClick(); return;
					}
				}
				if(this.isHoverCover) brw.playGroup(this.idx);
                break;
            case "up":
				if(this.cursor!=IDC_ARROW && !this.scrollbar_cursor_hover) {
					this.cursor = IDC_ARROW;
					g_cursor.setCursor(IDC_ARROW,23);
				}
                break;
            case "leave":
				for (var i in this.links) {
					this.links[i].changeState(ButtonStates.normal);
				}
				this.isHoverCover = false;
				this.close_bt.checkstate("leave", 0, 0);
				if(this.totalCols > this.totalColsVis) {
					(this.columnsOffset > 0) && this.prev_bt.checkstate("leave", 0, 0);
					(this.columnsOffset < this.totalCols - this.totalColsVis) && this.next_bt.checkstate("leave", 0, 0);
				}				
                break;
            case "move":
				var hoverLink_save = this.isHoverLink;
				var hoverCover_save = this.isHoverCover;
				this.close_bt.checkstate("move", x, y);
			
				this.isHoverLink = -1;
				this.isHoverCover = (this.cover_x>=0 && x>this.cover_x && x<this.cover_x+this.coverRealSize && y>this.cover_y && y<this.cover_y+this.coverRealSize);
				if(this.isHoverCover) this.play_bt.changeState(ButtonStates.hover);
				else if(this.play_bt.state == ButtonStates.hover) this.play_bt.changeState(ButtonStates.normal);
				
				for (var i in this.links) {
					if (this.links[i].containXY(x, y) && this.links[i].state != ButtonStates.hide && !this.links[i].hide) {
						this.links[i].changeState(ButtonStates.hover);
						this.links[i].onMouse('move',x,y);
						this.isHoverLink = i;
					} else {
						this.links[i].changeState(ButtonStates.normal);
						this.links[i].onMouse('leave',-1,-1);
					}
				}
				if(hoverLink_save!=this.isHoverLink || hoverCover_save!=this.isHoverCover) brw.repaint();
				if(properties.showToolTip && !(g_dragA || g_dragR)){
					if(!this.ishoverTextTop && this.tooltipActivated) {
						g_tooltip.Deactivate();
						this.tooltipActivated = false;
					}
					if(this.ishoverTextTop && this.showToolTip && !g_scrollbar.cursorDrag){
						this.tooltipActivated = true;
						new_tooltip_text=this.firstRow+'\n'+this.secondRow;
						g_tooltip.ActivateDelay(new_tooltip_text, x+10, y+20, globalProperties.tooltip_delay,1200);
					}
				}
				if(this.totalCols > this.totalColsVis) {
					(this.columnsOffset > 0) && this.prev_bt.checkstate("move", x, y);
					(this.columnsOffset < this.totalCols - this.totalColsVis) && this.next_bt.checkstate("move", x, y);
				}
				for(var c = this.columnsOffset; c < this.columnsOffset + this.totalColsVis; c++) {
					if(this.columns[c]) {
						for(var r = 0; r < this.columns[c].rows.length; r++) {
							this.columns[c].rows[r].check("move", x, y);
						}
					}
				}
				// Enable showlist drag scrollbar
				if(this.hscr_visible){
					var scrollbar_cursor_hover_old = this.scrollbar_cursor_hover;
					this.isHover_hscrollbar(x , y);
					if(scrollbar_cursor_hover_old!=this.scrollbar_cursor_hover) brw.repaint();
					if(!this.drag_showlist_hscrollbar && this.click_down_scrollbar && this.scrollbar_hover){
						this.drag_showlist_hscrollbar = true;
						this.click_down_scrollbar = false;
					}
					if(g_showlist.drag_showlist_hscrollbar){
						this.drag_x = x;
						if(this.cursor!=IDC_HAND){
							g_cursor.setCursor(IDC_HAND,"showlist_scrollbar");
							this.cursor = IDC_HAND;
						}
					} else if(this.scrollbar_cursor_hover && this.cursor!=IDC_HAND) {
						if(this.cursor!=IDC_HAND){
							g_cursor.setCursor(IDC_HAND,"showlist_scrollbar");
							this.cursor = IDC_HAND;
						}
					} else if(!this.scrollbar_cursor_hover && this.cursor!=IDC_ARROW) {
						this.cursor = IDC_ARROW;
						g_cursor.setCursor(IDC_ARROW,24);
					}
				}
                break;
        }
    }
    this.getHeaderInfos = function(EvalWithMetadb) {
		EvalWithMetadb = typeof EvalWithMetadb !== 'undefined' ? EvalWithMetadb : false;
        // TF
		var pl_count = this.pl.Count;
		if(EvalWithMetadb){
			TagsString = TF.showlist.EvalWithMetadb(this.pl[0]);
			Tags = TagsString.split(" ^^ ");
			this.artist = Tags[0];
			this.album = Tags[1];
			this.discnumber = Tags[2];
			this.date = Tags[3];
			this.genre = Tags[4];
			this.total_tracks = pl_count+(pl_count>1?" tracks":" track");
		} else {
			//TagsString = TF.showlistReduced.EvalWithMetadb(this.pl[0]);
			//Tags = TagsString.split(" ^^ ");
			this.artist = brw.groups[this.idx].artist;
			this.album = brw.groups[this.idx].album;
			//this.discnumber = (Tags[0]=='')?'':' - Disc '+Tags[0];
			this.discnumber = '';
			if(brw.groups[this.idx].date!="?" && !brw.custom_groupby) this.date = ' ('+brw.groups[this.idx].date+')';
			else this.date = '';
			this.genre = brw.groups[this.idx].genre;
			this.total_tracks = pl_count+(pl_count>1?" tracks":" track");
		}

		this.firstRow = this.album+this.discnumber+this.date;
		this.secondRow = this.artist;

		if(properties.TFgrouping!="" || properties.groupCustomFirstRow == true || properties.groupCustomSecondRow == true){
			var groupinfos_rows = TF.grouping.EvalWithMetadb(this.pl[0]).split(" ^^ ");
			this.firstRow = ((properties.groupCustomFirstRow == true) ? fb.TitleFormat(properties.groupCustomFirstRowTF).EvalWithMetadb(this.pl[0]) : brw.groups[this.idx].secondRow+this.date);
			this.secondRow = ((properties.groupCustomSecondRow == true) ? fb.TitleFormat(properties.groupCustomSecondRowTF).EvalWithMetadb(this.pl[0]) : brw.groups[this.idx].firstRow);
		}
		if(!this.album_info_sent && !this.avoid_sending_album_infos && trackinfoslib_state.isActive() && nowplayinglib_state.isActive() && properties.right_panel_follow_cursor && !avoidShowNowPlaying) {
			window.NotifyOthers("trigger_on_focus_change_album",{
				playlist:brw.getSourcePlaylist(),
				trackIndex:0,
				cover_img:brw.groups[this.idx].cover_img,
				cachekey:brw.groups[this.idx].cachekey,
				metadb:this.pl[0],
				tracklist:this.pl,
				totalTracks:this.total_tracks,
				genre:this.genre,
				length:this.length,
				firstRow: this.firstRow,
				secondRow: this.secondRow});
			this.album_info_sent = true;
		} else this.avoid_sending_album_infos = false;
	}
	this.setColors = function(){
		this.color_showlist_arrow = this.colorSchemeBack;
		if(this.light_bg) {

			this.colorSchemeText = light.normal_txt;
			this.colorSchemeTextFaded = light.faded_txt;
			this.rating_icon_on = light.rating_icon_on;
			this.rating_icon_off = light.rating_icon_off;
			this.rating_icon_border = light.rating_icon_border;

			if((properties.showListColoredOneColor || properties.showListColoredMixedColor) && properties.showListColored){
				if(properties.darklayout) this.border_color = light.border_color_colored_darklayout;
				else this.border_color = light.border_color_colored;
			} else
				this.border_color = colors.showlist_border_color;

			this.scrollbar_cursor_color = this.colorSchemeText;
			this.showlist_scroll_btns_bg = GetGrey(0,30); //this.colorSchemeText;
			this.showlist_scroll_btns_line = GetGrey(0,20);
			this.showlist_scroll_btns_icon = GetGrey(255);
			this.scrollbar_border_color = colors.border_dark;

			this.progressbar_linecolor1 = light.progressbar_linecolor1;
			this.progressbar_linecolor2 = light.progressbar_linecolor2;
			this.progressbar_color_bg_off = light.progressbar_color_bg_off;
			this.progressbar_color_bg_on = light.progressbar_color_bg_on;
			this.progressbar_color_shadow = light.progressbar_color_shadow;
			this.albumartprogressbar_color_rectline = light.albumartprogressbar_color_rectline;
			this.albumartprogressbar_color_overlay = light.albumartprogressbar_color_overlay;
			this.showlist_selected_grad1 = light.showlist_selected_grad1;
			this.showlist_selected_grad2 = light.showlist_selected_grad2;
			this.g_color_flash_bg = light.g_color_flash_bg;
			this.g_color_flash_rectline = light.g_color_flash_rectline;
			this.showlist_close_bg = light.showlist_close_bg;
			this.showlist_close_icon = light.showlist_close_icon;
			this.showlist_close_iconhv = light.showlist_close_iconhv;
			this.showlist_selected_grad2_play = light.showlist_selected_grad2_play;
		} else {
			this.colorSchemeText = dark.normal_txt;
			this.colorSchemeTextFaded = dark.faded_txt;
			this.rating_icon_on = dark.rating_icon_on;
			this.rating_icon_off = dark.rating_icon_off;
			this.rating_icon_border = dark.rating_icon_border;

			this.border_color = dark.border_color;

			this.scrollbar_cursor_color = this.colorSchemeText;
			this.showlist_scroll_btns_bg = GetGrey(255,80); //this.colorSchemeText;
			this.showlist_scroll_btns_line = GetGrey(255,50);
			this.showlist_scroll_btns_icon = GetGrey(0);
			this.scrollbar_border_color = colors.border_light;

			this.progressbar_linecolor1 = dark.progressbar_linecolor1;
			this.progressbar_linecolor2 = dark.progressbar_linecolor2;
			this.progressbar_color_bg_off = dark.progressbar_color_bg_off;
			this.progressbar_color_bg_on = dark.progressbar_color_bg_on;
			this.progressbar_color_shadow = dark.progressbar_color_shadow;
			this.albumartprogressbar_color_rectline = dark.albumartprogressbar_color_rectline;
			this.albumartprogressbar_color_overlay = dark.albumartprogressbar_color_overlay;
			this.showlist_selected_grad1 = dark.showlist_selected_grad1;
			this.showlist_selected_grad2 = dark.showlist_selected_grad2;
			this.g_color_flash_bg = dark.g_color_flash_bg;
			this.g_color_flash_rectline = dark.g_color_flash_rectline;
			this.showlist_close_bg = dark.showlist_close_bg;
			this.showlist_close_icon = dark.showlist_close_icon;
			this.showlist_close_iconhv = dark.showlist_close_iconhv;
			this.showlist_selected_grad2_play = dark.showlist_selected_grad2_play;
		}
		if(properties.showListColoredMixedColor) {
			this.colorSchemeOverlay = setAlpha(this.colorSchemeBack,180);
			this.colorSchemeBgScrollbar = setAlpha(this.colorSchemeBack,50);
		} else {
			this.colorSchemeBgScrollbar = this.colorSchemeBack;
		}
		if(!((properties.showListColoredOneColor || properties.showListColoredMixedColor || properties.showListColoredBlurred) && properties.showListColored)){
			this.colorSchemeBack = colors.showlist_bg;
			this.color_showlist_arrow = colors.showlist_bg;
		}
        this.setShowListArrow();
        this.setColumnsButtons();
        this.setCloseButton();
		this.setPlayButton();
	}
	this.setSize = function(){
		if(this.idx > -1) {
				this.rowIdx = Math.floor(this.idx / brw.totalColumns);
				// set size of new showList of the selected album
				var playlist = brw.groups[this.idx].pl;
				this.calcHeight(playlist, this.idx, 0, false);
				this.reset(this.idx, this.rowIdx, false);
				//brw.repaint();
		}
	}
    this.close = function() {
		this.drawn_idx = -1;
		this.idx = -1;
		this.h = 0;
		this.rowIdx = -1;
		this.delta = 0;
		this.delta_ = 0;
	}
    this.reset = function(idx, rowIdx, update_static_infos) {
	    idx = typeof idx !== 'undefined' ? idx : -1;
	    rowIdx = typeof rowIdx !== 'undefined' ? rowIdx : -1;
	    update_static_infos = typeof update_static_infos !== 'undefined' ? update_static_infos : true;

		nbRows = Math.round(this.h / brw.rowHeight * 100) / 100;
		height = Math.round(nbRows * brw.rowHeight);

		delete this.firstRowLength;
		delete this.secondRowLength;
		delete this.showlist_img;
		for (var i in this.links) {
			this.links[i].positioned = false;
			this.links[i].changeState(ButtonStates.normal);
		}
		if(this.idx<0 && idx<0) return;

		if(idx!=-1) this.idx = idx;
		if(rowIdx!=-1) this.rowIdx = rowIdx;
		if(nbRows!=-1) this.nbRows = nbRows;
		if(nbRows!=-1) this.delta = nbRows;
		this.hscr_visible = false;

		//this.clearSelection();
		this.w = brw.w;
		this.x = brw.x;
		this.y = Math.round(brw.y + ((this.rowIdx + 1) * brw.rowHeight) + brw.marginTop - scroll_)

		this.genreTextLength = 0;
		this.timeTextLength = 0;

		this.playing_row_x = 0;
		this.playing_row_y = 0;
		this.playing_row_w = 0;
		this.playing_row_h = 0;
		this.selected_row = false;
		this.last_click_row_index = -1;

		if(update_static_infos){
			this.getColorSchemeFromImageDone = false;
			if(!isImage(this.showlist_img)){
				this.setCover();
			}
			if(properties.showListColoredOneColor && properties.showListColored) {
				this.getColorSchemeFromImage();
			} else if(properties.showListColoredMixedColor && properties.showListColored) {
				this.getColorSchemeFromImage();
				if(typeof(this.g_wallpaperImg) == "undefined" || !this.g_wallpaperImg) {
					this.g_wallpaperImg = setWallpaperImg(globalProperties.default_wallpaper, this.pl[0], true, this.w + g_scrollbar.w, this.h+100, 0.8, false, 2);
				}
			} else if(properties.showListColoredBlurred && properties.showListColored) {
				this.light_bg = false;
				if(typeof(this.g_wallpaperImg) == "undefined" || !this.g_wallpaperImg) {
					this.g_wallpaperImg = setWallpaperImg(globalProperties.default_wallpaper, this.pl[0], true, this.w + g_scrollbar.w, this.h+100, 0.8, false, 2);
					try{
						g_wallpaperImg_main_color = this.g_wallpaperImg.GetColourScheme(1);
						var tmp_HSL_colour = RGB2HSL(g_wallpaperImg_main_color[0]);
						if(tmp_HSL_colour.L>80) { this.colorSchemeAlbumArtProgressbar = blendColors(g_wallpaperImg_main_color[0],RGB(0,0,0),0.3);}
						else this.colorSchemeAlbumArtProgressbar = blendColors(g_wallpaperImg_main_color[0],RGB(0,0,0),0.4);
						this.colorSchemeBack = blendColors(g_wallpaperImg_main_color[0],RGB(0,0,0),0.4);
						this.colorSchemeOverlay = setAlpha(blendColors(this.colorSchemeBack,RGB(0,0,0),0.4),150);
					} catch(e){
						this.colorSchemeBack = GetGrey(0);
					}
				}
				this.setColors();
			} else {
				if(properties.darklayout) this.light_bg = false;
				else this.light_bg = true;
				this.colorSchemeBack = colors.showlist_bg;
				this.setColors();
			}

			if(this.light_bg) this.ratingImages = this.ratingImgsLight;
			else this.ratingImages = this.ratingImgsDark;

			time = brw.groups[this.idx].length;

			if(time>0) this.length = brw.FormatTime(time);
			else this.length = 'ON AIR';

			this.getHeaderInfos(false);
		}
		this.hscr_width = this.w - 65 - (this.hscr_btn_w*2);
		this.hscr_step_width = this.hscr_width / this.totalCols;
		this.hscr_cursor_width = this.hscr_step_width * this.totalColsVis + 41;
		this.hscr_cursor_pos = this.columnsOffset * this.hscr_step_width;
    }
	this.CheckIfPlaying = function() {
		if(this.idx<0) this.isPlaying = false;

		else {
			for(var i = 0; i < this.totaltracks; i++) {
				if(fb.IsPlaying && fb.GetNowPlaying()!=null && this.pl[i].Compare(fb.GetNowPlaying())) {
					this.isPlaying = true;
					brw.groups[this.idx].isPlaying = true;
				}
			}
		}
	}
	this.haveSelectedRows = function() {
		for(var i = 0; i < this.rows_.length; i++) {
			if(this.rows_[i].isSelected){
				return true
			}
		}
		return false;
	}
	this.getFirstSelectedRow = function() {
		for(var i = 0; i < this.rows_.length; i++) {
			if(this.rows_[i].isSelected){
				return this.rows_[i];
			}
		}
		return this.rows_[0];
	}
	this.selectAll = function() {
		var listIndex = [];
		var IndexStart=brw.groups[this.idx].trackIndex;
		var IndexEnd=IndexStart+brw.groups[this.idx].pl.Count-1;
		for (var i = IndexStart; i <= IndexEnd; i++) {
			listIndex.push(i);
		}
		for(var i = 0; i < this.rows_.length; i++) {
			this.rows_[i].isSelected = true;
		}
		plman.SetPlaylistSelection(brw.getSourcePlaylist(), listIndex, true);
	}
	this.clearSelection = function() {
		plman.ClearPlaylistSelection(brw.getSourcePlaylist());
		changed = false;
		for(var i = 0; i < this.rows_.length; i++) {
			if(this.rows_[i].isSelected){
				this.rows_[i].isSelected = false;
				changed = true;
			}
		}
		return changed;
	}
	this.resetSelection = function() {
		for(var i = 0; i < this.rows_.length; i++) {
			this.rows_[i].isSelected = false;
		}
	}
	this.removeSelectedItems = function() {
		for(var i = this.rows_.length; i--;) {
			if(this.rows_[i].isSelected){
				this.rows_.splice(i, 1);
			}
		}
	}
	this.getCoverGeometry = function(){
		// Physical pixels: fit artwork inside the expanded list, without scaling again.
		var size = Math.max(0, Math.floor(Math.min(this.CoverSize - 2*this.marginCover,
			brw.w - 2*this.marginCover, this.h - this.marginTop - this.marginBot - 2*this.marginCover)));
		return {x:this.x + brw.w - this.marginCover - size, y:this.y + this.marginTop + this.marginCover, size:size};
	}
	this.setMarginRight = function(){
		if(properties.showlistShowCover>0 && !(properties.showlistShowCover==1 && properties.right_panel_follow_cursor && trackinfoslib_state.isActive() && nowplayinglib_state.isActive())){
			this.MarginRight = this.MarginRightFromCover + this.CoverSize;
		} else {
			this.MarginRight = this.MarginRightStandard;
		}
		if((brw.w - this.MarginLeft - this.MarginRight)>properties.showlistWidthMax){
			this.MarginRight -= properties.showlistWidthMax - (brw.w - this.MarginLeft - this.MarginRight)
		}
	}
	this.saveCurrent = function(){
		this.saved_idx = this.idx;
		this.saved_columnsOffset = this.columnsOffset;
		this.saved_rowIdx = this.rowIdx;
	}
	this.restore = function(){
		this.idx = this.saved_idx;
		this.columnsOffset = this.saved_columnsOffset;
		this.rowIdx = this.saved_rowIdx;
		this.refresh();
	}
	this.refresh = function(){
		this.on_init();
		if(this.idx>=0){
			playlist = brw.groups[this.idx].pl;
			this.calcHeight(playlist, this.idx,this.columnsOffset);
			this.reset(this.idx, this.rowIdx);
		}
	}
	this.refreshRows = function(){
		for(var i = this.rows_.length; i--;) {
			this.rows_[i].refresh();
		}
	}
	this.setFilteredPlaylist = function(){
		var playlist = new FbMetadbHandleList();
		for(var i = 0; i < brw.groups[brw.groups_draw[this.drawn_idx]].filtered_tr.length; i++) {
			playlist.Add(this.pl[brw.groups[brw.groups_draw[this.drawn_idx]].filtered_tr[i]]);
		}
		this.pl = playlist;
	}
    this.calcHeight = function(playlist, drawn_idx, columnsOffset, update_tracks, send_albums_info) {
		columnsOffset = typeof columnsOffset !== 'undefined' ? columnsOffset : 0;
		update_tracks = typeof update_tracks !== 'undefined' ? update_tracks : true;
		send_albums_info = typeof send_albums_info !== 'undefined' ? send_albums_info : true;

		if(update_tracks){
			var playlist = brw.groups[brw.groups_draw[drawn_idx]].pl;
			this.drawn_idx = drawn_idx;

			try{
				if(this.pl[0].RawPath!=playlist[0].RawPath) this.g_wallpaperImg = null;
			}catch(e){this.g_wallpaperImg = null}

			this.pl = playlist;
			if(properties.filterBox_filter_tracks && g_filterbox.isActive) this.setFilteredPlaylist();

			this.album_info_sent = !send_albums_info;
		}

		if(properties.showlistShowCover>0 && properties.CoverGridNoText && !(properties.showlistShowCover==1 && properties.right_panel_follow_cursor && trackinfoslib_state.isActive() && nowplayinglib_state.isActive())){
			this.heightMin = properties.showlistheightMinCoverGrid;
		} else if(properties.showlistShowCover>0 && !(properties.showlistShowCover==1 && properties.right_panel_follow_cursor && trackinfoslib_state.isActive() && nowplayinglib_state.isActive())){
			this.heightMin = properties.showlistheightMinCover;
		} else {
			this.heightMin = properties.showlistheightMin;
		}

		this.marginCover = EoleScaling.scale(properties.showlistCoverMargin);
		this.CoverSize = EoleScaling.scale(properties.showlistCoverMaxSize);
		this.totalColsVisMax=1;
		var decrement_count = 1;
		while(this.CoverSize > properties.showlistCoverMinSize && this.totalColsVisMax==1){
			this.setMarginRight();
			// how many columns visibles?
			this.totalColsVisMax = Math.floor((brw.w - this.MarginLeft - this.MarginRight) / this.columnWidthMin);
			if(this.totalColsVisMax > 2) this.totalColsVisMax = 2;
			else if(this.totalColsVisMax < 1) this.totalColsVisMax = 1;
			this.CoverSize -= decrement_count;
			decrement_count++;
		}
		if(properties.showlistScrollbar)
			this.heightMax = window.Height-brw.rowHeight-100;
		else
			this.heightMax = 100000;

		if(this.heightMin>this.heightMax) this.heightMax=this.heightMin;
		if(this.totalColsVisMax > properties.showlistMaxColumns && properties.showlistMaxColumns>0) this.totalColsVisMax = properties.showlistMaxColumns;
		
		if(properties.showlistOneColumn)	
			this.totalColsVisMax = 1;
		
		if(update_tracks){
			this.isPlaying = false;
			this.totaltracks = this.pl.Count;
			this.odd_tracks_count = this.totaltracks%2==1;
			this.rows_.splice(0, this.rows_.length);
			this.totalHeight = 0;
			var playing_track = fb.GetNowPlaying();
			for(var i = 0; i < this.totaltracks; i++) {
				this.rows_.push(new oRow(this.pl[i],i));
				this.totalHeight += this.textHeight;
				if(!this.isPlaying && playing_track!=null && this.pl[i].Compare(playing_track)) {
					this.isPlaying = true;
					brw.groups[brw.groups_draw[drawn_idx]].isPlaying = true;
					brw.isPlayingIdx = brw.groups_draw[drawn_idx];
				}
			}
			if(this.odd_tracks_count && this.totalColsVisMax>1)
				this.totalHeight += this.textHeight;
		} else {
			// Reuse rows and selection, but rebuild physical metrics after a font/scale change.
			this.totalHeight = this.rows_.length * this.textHeight;
			this.rows_.forEach(function(row) { row.h = this.textHeight; }, this);
			if(this.odd_tracks_count && this.totalColsVisMax>1) this.totalHeight += this.textHeight;
		}

        var a = Math.ceil(this.totalHeight / this.totalColsVisMax);
		if(this.odd_tracks_count) {a+=this.textHeight;}
        switch(true) {
        case (this.totalHeight < this.heightMin - this.margins_plus_paddings):
            this.h = this.heightMin;
            this.totalColsVis = 1;
            this.totalCols = 1;
            break;
        case (a <= this.heightMin - this.margins_plus_paddings):
            this.h = this.heightMin;
            this.totalColsVis = this.totalColsVisMax;
            this.totalCols = this.totalColsVisMax;
            break;
        default:
			var heightMax = this.heightMax - this.margins_plus_paddings
            if(a > heightMax)
				while(a>heightMax) a-=this.textHeight;
            this.h = a + this.margins_plus_paddings - (this.odd_tracks_count?this.textHeight:0);
            this.totalColsVis = this.totalColsVisMax;
            this.totalCols = Math.ceil(this.totalHeight / a);
        }

		if(this.CoverSize>this.h-this.marginCover-10) this.CoverSize=this.h-(properties.CoverGridNoText?0:this.marginCover)-10;
		this.setMarginRight();

        // calc columnWidth to use for drawing
		if(this.totalColsVis==0) this.totalColsVis=1;
		if(properties.showlistMaxColumns<this.totalColsVis && properties.showlistMaxColumns>0) this.totalColsVis=properties.showlistMaxColumns;
        this.columnWidth = Math.floor(brw.w - this.MarginLeft - this.MarginRight) / this.totalColsVis;

		this.setColumns(columnsOffset);
		var coverSize = this.getCoverGeometry().size;
		if(this.coverRealSize !== coverSize) this.cover_shadow = null;
		this.coverRealSize = coverSize;
		this.cover_x = -1;
		this.isHoverCover = false;
    }

    this.setColumns = function(columnsOffset) {
        this.columnsOffset = columnsOffset;
        this.columns.splice(0, this.columns.length);
        this.totaltracks = this.rows_.length;

		var h_max = this.h - this.margins_plus_paddings;

        if(this.totalHeight > h_max) {
            var a = Math.ceil((this.totalHeight + 23) / this.totalColsVisMax) + 8;
        } else {
            var a = h_max;
        }

        var colHeight = 0;
        var k = 0;

        // check rows height to get # of colums
        for(var i = 0; i < this.totaltracks; i++) {
            if(i == 0) this.columns.push(new oColumn());
            colHeight += this.textHeight;
            if(colHeight <= h_max && colHeight <= a && Math.ceil(this.totaltracks/this.totalColsVis)>this.columns[k].rows.length) {
                this.columns[k].rows.push((this.rows_[i]));
            } else {
                this.columns.push(new oColumn());
                k++;
                this.columns[k].rows.push((this.rows_[i]));
				this.columns[k].rows[this.columns[k].rows.length-1].isFirstRow = true;
                colHeight = this.textHeight;
            }
        }
        this.totalCols = this.columns.length;
		if(this.totalCols>this.totalColsVis) {
			this.h += this.hscr_height;
		}
    }
	this.isHover_hscrollbar = function(x,y){
		if(!this.hscr_visible) {
			this.scrollbar_hover = false;
			this.scrollbar_cursor_hover = false;
			return false;
		}
		this.scrollbar_hover = (y > this.hscr_y && y < this.hscr_y + this.hscr_height && x > this.x+this.prev_bt.w && x < this.x+this.w-this.next_bt.w);
		this.scrollbar_cursor_hover = (this.scrollbar_hover && x > this.hscr_x && x < this.hscr_x+this.hscr_cursor_width);
		return this.scrollbar_hover;
	}
	this.setColumnsOffset = function(offset_value){
		this.columnsOffset = offset_value;
		this.hscr_cursor_pos = this.columnsOffset * this.hscr_step_width;
	}
    this.draw = function(gr) {

		if(this.idx < 0) return;
		if(!isImage(this.showlist_img)){
			this.setCover();
		}
		if((properties.showListColoredMixedColor || properties.showListColoredOneColor)  && properties.showListColored && !this.getColorSchemeFromImageDone){
			this.getColorSchemeFromImage();
		}
        if(this.delta > 0) {
            this.y = Math.round(eval(this.parentPanelName+".y") + ((this.rowIdx + 1) * eval(this.parentPanelName+".rowHeight")) + eval(this.parentPanelName+".marginTop") - scroll_);
            if(this.y > 0 - (eval(this.parentPanelName+".h") + this.h) && this.y < eval(this.parentPanelName+".y") + eval(this.parentPanelName+".h")) {
				
				var slh = Math.floor(this.delta_ < (this.marginTop+this.marginBot) ? 0 : this.delta_ - (this.marginTop+this.marginBot));
			
				if(properties.showListColoredBlurred) {
					try {
						gr.DrawImage(this.g_wallpaperImg, this.x, this.y + this.marginTop, this.w + g_scrollbar.w, slh+1, 0, 0, this.g_wallpaperImg.Width, this.g_wallpaperImg.Height);
						gr.FillSolidRect(this.x, this.y + this.marginTop, this.w + g_scrollbar.w, slh+1, this.colorSchemeOverlay);
					} catch(e) {
						gr.FillSolidRect(this.x, this.y + this.marginTop, this.w + g_scrollbar.w, slh+1, this.colorSchemeBack);
					}
				}
				else if(properties.showListColoredMixedColor && properties.showListColored) {
					try {
						if((this.h-this.delta_)<40) {
							gr.DrawImage(this.g_wallpaperImg, this.x, this.y + this.marginTop, this.w + g_scrollbar.w, slh+1, 0, 0, this.g_wallpaperImg.Width, this.g_wallpaperImg.Height);
							gr.FillSolidRect(this.x, this.y + this.marginTop, this.w + g_scrollbar.w, slh+1, this.colorSchemeOverlay);
						} else gr.FillSolidRect(this.x, this.y + this.marginTop, this.w + g_scrollbar.w, slh+1, this.colorSchemeBack);
					} catch(e) {
						gr.FillSolidRect(this.x, this.y + this.marginTop, this.w + g_scrollbar.w, slh+1, this.colorSchemeBack);
					}
				} else gr.FillSolidRect(this.x, this.y + this.marginTop, this.w + g_scrollbar.w, slh+1, this.color_showlist_arrow);

                if(slh > 0) {
					// draw Album Selected Arrow
                    var arrowItemIdx = (this.drawn_idx % brw.totalColumns) + 1;
                    var arrow_x = brw.marginLR + (arrowItemIdx * brw.thumbnailWidth) - Math.round((brw.thumbnailWidth) / 2) - 13;
                    var arrow_y = this.y - 4;
                    var arrow_offsetY = Math.floor((this.delta_ / (this.delta*brw.rowHeight)) * 19);
                    if(arrow_offsetY > 16) arrow_offsetY = 17;
                    gr.DrawImage(this.showListArrow, arrow_x, arrow_y + (9 - arrow_offsetY)+this.marginTop, 27, arrow_offsetY, 0, 0, 27, 17, 0, 255);
					
					//top
					gr.FillSolidRect(this.x, this.y+this.marginTop, arrow_x-this.x+2, 1, this.border_color);
					gr.FillSolidRect(this.x+arrow_x-this.x+24, this.y+this.marginTop, this.w-arrow_x-25, 1, this.border_color);

					// draw horizontal scrollbar for multi columns album
					if(slh > this.paddingBot*2 && this.totalCols > this.totalColsVis) {
						this.hscr_visible = true;

						//this.hscr_cursor_pos = this.columnsOffset * this.hscr_step_width;
						this.hscr_y = this.y + this.marginTop + slh - this.hscr_height;
						this.hscr_x = this.x+12+(this.prev_bt.w)+this.hscr_cursor_pos;

						var thumbHeight = scrollbarThumbSize(this.drag_showlist_hscrollbar || this.scrollbar_cursor_hover ? 6 : 2);
						var vpadding = Math.floor((this.hscr_height - thumbHeight) / 2);
						var cursorColor = this.scrollbar_cursor_color;
						if(this.drag_showlist_hscrollbar || (this.scrollbar_cursor_hover && this.click_down_scrollbar))
							cursorColor = this.light_bg ? GetGrey(0,180) : GetGrey(255,140);
						else if(this.scrollbar_cursor_hover)
							cursorColor = this.light_bg ? GetGrey(0,150) : GetGrey(255,100);

						if(this.drag_showlist_hscrollbar) {
							this.drag_Offset = this.drag_x - this.drag_start_x;
							if(this.hscr_x+this.drag_Offset<this.x+12+this.prev_bt.w) this.drag_Offset = this.x+12+this.prev_bt.w-this.hscr_x;
							else if(this.hscr_x+this.drag_Offset+this.hscr_cursor_width>this.x+this.hscr_width+this.prev_bt.w+52) this.drag_Offset = this.x+this.hscr_width+this.prev_bt.w+52-this.hscr_x-this.hscr_cursor_width;
						} else this.drag_Offset = 0

						//BG
						//if(!properties.showListColoredBlurred) gr.FillSolidRect(this.x, this.hscr_y-1, this.w, 24, this.colorSchemeBgScrollbar);

						//Bottom line
						gr.FillSolidRect(this.x, this.hscr_y +this.hscr_height, this.w, 1, this.border_color);

						//Cursor
						gr.FillSolidRect(this.hscr_x+this.drag_Offset, this.hscr_y+vpadding, this.hscr_cursor_width, thumbHeight, cursorColor);

						//Prev / next column buttons
						gr.FillSolidRect(this.x+this.prev_bt.w-1, this.hscr_y, 1, this.hscr_height+1, this.scrollbar_border_color);
						gr.FillSolidRect(this.x+50+(this.prev_bt.w+15) + this.hscr_width, this.hscr_y, 1, this.hscr_height+1, this.scrollbar_border_color);
						//Line above scrollbar
						gr.FillGradRect(this.x, this.hscr_y-1, this.w, 1, 0, this.scrollbar_border_color, this.scrollbar_border_color, 1.0);
						this.prev_bt.draw(gr, this.x, this.hscr_y-1, this.columnsOffset > 0 ? 255 : 55);
						this.next_bt.draw(gr, this.x+50+(this.prev_bt.w+15) + this.hscr_width, this.hscr_y-1, this.columnsOffset < this.totalCols - this.totalColsVis ? 255 : 55);
					} else {
						//bottom line
						gr.FillSolidRect(this.x, this.y+this.marginTop+slh, this.w, 1, this.border_color);
					}
                }

                // Text Info / Album opened
                var tx = this.x + 17 + this.MarginLeft;
                var ty = this.y + this.paddingTop - browserFontSize*3;
                if(ty < this.y + slh) {
                    var nb_cols_drawn = this.totalCols > this.totalColsVisMax ? this.totalColsVisMax : this.totalCols;
                    this.text_w = Math.floor(brw.w - this.MarginLeft - this.MarginRight) + 5;

					rowWidth = (this.totalColsVis == 1) ? this.columnWidth + 10 : this.columnWidth;
					rightfix = 0;
					if(this.totalCols==1){
						if(rowWidth<properties.showlistRowWidthMin) {
							rowWidth=properties.showlistRowWidthMin;
							if(rowWidth>=this.text_w) rowWidth=this.text_w+3;
						}
						if(rowWidth>properties.showlistRowWidthMax){
							rightfix = rowWidth - properties.showlistRowWidthMax;
							this.text_w = this.text_w - (rightfix)
							rowWidth=properties.showlistRowWidthMax;

						}
					}
					var item_height = 5+browserFontSize;
					var genreText = this.genre.replace(/\s+/g, " ");
					if(this.genreTextLength==0) this.genreTextLength = gr.CalcTextWidth(genreText,browserFonts.normal);
					if(this.timeTextLength==0) this.timeTextLength = gr.CalcTextWidth(this.length+',  '+this.total_tracks,browserFonts.normal);

					if (this.links.album.state == ButtonStates.hover) {
						var first_row_color = this.colorSchemeTextFaded;
						var first_row_font = browserFonts.italicplus5;
					} else {
						var first_row_color = this.colorSchemeText;
						var first_row_font = browserFonts.italicplus5;
					}

					if (this.links.artist.state == ButtonStates.hover) {
						var second_row_color = this.colorSchemeText;
						var second_row_font = browserFonts.plus2;
					} else {
						var second_row_color = this.colorSchemeTextFaded;
						var second_row_font = browserFonts.plus2;
					}

					if (this.links.genre.state == ButtonStates.hover) {
						var genre_color = this.colorSchemeText;
						var genre_font = browserFonts.normal;
					} else {
						var genre_color = this.colorSchemeTextFaded;
						var genre_font = browserFonts.normal;
					}

					//if (!properties.disableGroupHeader) {
						gr.GdiDrawText(this.firstRow, first_row_font, first_row_color, tx+4, ty, this.w - this.MarginRight - 40 - this.timeTextLength, item_height, DT_LEFT | DT_BOTTOM | DT_CALCRECT | DT_END_ELLIPSIS | DT_NOPREFIX);
						gr.GdiDrawText(this.secondRow, second_row_font, second_row_color, tx+4, ty + 8+browserFontSize, this.w - this.MarginRight - 25 - this.genreTextLength, item_height, DT_LEFT | DT_BOTTOM | DT_CALCRECT | DT_END_ELLIPSIS | DT_NOPREFIX);
						//if(!trackinfostext_state.isActive() || !(trackinfoslib_state.isActive() && nowplayinglib_state.isActive())){
							gr.GdiDrawText(this.length+',  '+this.total_tracks, browserFonts.normal, this.colorSchemeTextFaded, (brw.groups_draw.length>1) ? tx-32 : tx-13, ty-2, this.text_w, item_height, DT_RIGHT | DT_BOTTOM | DT_CALCRECT | DT_END_ELLIPSIS | DT_NOPREFIX);
							gr.GdiDrawText(genreText, genre_font, genre_color, tx-13, ty + item_height +1, this.text_w, item_height, DT_RIGHT | DT_BOTTOM | DT_CALCRECT | DT_END_ELLIPSIS | DT_NOPREFIX);
							// close button
							if(slh > this.paddingBot*2 && brw.groups_draw.length>1) {
								this.close_bt.draw(gr, this.x+this.w-this.MarginRight-5-rightfix, ty +EoleScaling.scale(16)-this.close_bt.img[0].Height, 255);
							}						
						//}
						if(typeof this.firstRowLength == 'undefined') this.firstRowLength = gr.CalcTextWidth(this.firstRow,browserFonts.italicplus5);
						if(typeof this.secondRowLength == 'undefined') this.secondRowLength = gr.CalcTextWidth(this.secondRow,browserFonts.plus2);

						if(properties.TFgrouping==""){
							this.links.album.setPosition( tx+4, ty,this.firstRowLength,item_height);
							this.links.artist.setPosition( tx+4, ty + 8+browserFontSize,this.secondRowLength,item_height);
							this.links.genre.setPosition( tx-13+this.text_w-this.genreTextLength, ty + item_height,this.genreTextLength,item_height);
						} else {
							this.links.album.changeState(ButtonStates.hide);
							this.links.artist.changeState(ButtonStates.hide);
							this.links.genre.setPosition( tx-13+this.text_w-this.genreTextLength, ty + item_height,this.genreTextLength,item_height);
						}

						this.TopInfoY = ty;
						this.TopInfoHeight = 18+browserFontSize*3;
	
						this.showToolTip = (this.firstRowLength > (this.w - this.MarginRight - 40 - this.timeTextLength) || this.secondRowLength > (this.w - this.MarginRight - 40 - this.timeTextLength))
					//}
				}

				//draw album cover
				var coverGeometry = this.getCoverGeometry();
				if(coverGeometry.size > 0 && properties.showlistShowCover>0 && !(properties.showlistShowCover==1 && properties.right_panel_follow_cursor && trackinfoslib_state.isActive() && nowplayinglib_state.isActive()) && this.idx > -1 && isImage(this.showlist_img) && (this.h-this.delta_)<40){
					this.coverRealSize = coverGeometry.size;
					this.cover_x = coverGeometry.x;
					this.cover_y = coverGeometry.y;
					if(properties.showCoverShadow && properties.CoverShadowOpacity>0) {
						if(!this.cover_shadow || this.cover_shadow==null) this.cover_shadow = createCoverShadowStack(this.coverRealSize, this.coverRealSize, colors.cover_shadow,10);
						gr.DrawImage(this.cover_shadow, this.cover_x-8, this.cover_y-8, this.coverRealSize+20, this.coverRealSize+20, 0, 0, this.cover_shadow.Width, this.cover_shadow.Height);
					}
					gr.DrawImage(this.showlist_img, this.cover_x, this.cover_y, this.coverRealSize, this.coverRealSize, 0, 0, this.showlist_img.Width, this.showlist_img.Height);
					if(this.isHoverCover){
						gr.FillSolidRect(this.cover_x, this.cover_y, this.coverRealSize, this.coverRealSize, colors.overlay_on_hover);
						this.play_bt.draw(gr, this.cover_x+ Math.round(this.coverRealSize/2)-35, this.cover_y+ Math.round(this.coverRealSize/2)-35, 255);
					}
				} else {
					this.cover_x = -1;
					this.isHoverCover = false;
				}

                // draw columns & tracks
                if(this.idx > -1) {
                    var k = 0;
                    var cx = 0, cy = this.y + this.paddingTop + 11+5;

                    for(var c = this.columnsOffset; c < this.columnsOffset + this.totalColsVis; c++) {
                        if(this.columns[c]) {
                            cx = this.MarginLeft + (k*this.columnWidth) + (k*10);
                            for(var r = 0; r < this.columns[c].rows.length; r++) {
                                if(cy < this.y + slh) {
                                    this.columns[c].rows[r].draw(gr, Math.floor(cx), cy, rowWidth);
                                }
                                cy += this.columns[c].rows[r].h;
                            }
                            k++;
                            cy = this.y + this.paddingTop + 11+5;
                        }
                    }
                }
            }
        } else {
            this.y = -1;
        }
    }
}


oHeaderBar = function(name) {
	this.mainTxt="";
	this.timeTxt="";
	this.itemsTxt="";
	this.rightpadding = EoleScaling.scale(140);
	this.MarginLeft = EoleScaling.scale(23);
	this.MarginRight = EoleScaling.scale(28);
	this.padding_top = EoleScaling.scale(9);
	this.btn_left_margin = EoleScaling.scale(25);
	this.white_space = EoleScaling.scale(4);
	this.RightTextLength = 0;
	this.mainTxtLength = 0;
	this.mainTxtX = 0;
	this.mainTxtSpace = 0;
	this.showToolTip = false;
	this.h = 0;
	this.tooltipActivated = false;
	this.setSize = function(x, y, w, h) {
		this.MarginLeft = EoleScaling.scale(23); this.MarginRight = EoleScaling.scale(28); this.padding_top = EoleScaling.scale(9); this.white_space = EoleScaling.scale(4);
        if (this.SettingsButton) this.SettingsButton.y = this.padding_top - 1;
		this.x=x;
		this.y=y;
		this.w = ww;
		this.h = Math.max(1, EoleScaling.scale(40) - 1);
		this.setHideButton();
	}
    this.setHideButton = function () {
		this.hscr_btn_w = EoleScaling.scale(18)
		var xpts_mtop = Math.ceil((this.h-EoleScaling.scale(9))/2);
		var xpts_mright_next = Math.ceil((this.hscr_btn_w-EoleScaling.scale(5))/2);
		this.h = Math.max(1,this.h);
		var icon_theme_subfolder = properties.darklayout ? "\\white" : "";
		this.hide_bt_off = gdi.CreateImage(this.hscr_btn_w, this.h);
		gb = this.hide_bt_off.GetGraphics();
			gb.FillSolidRect(this.hscr_btn_w-1, 0, 1, this.h, colors.sidesline);
			var arrow = gdi.LoadSVG(theme_img_path + "\\icons"+icon_theme_subfolder+"\\arrow_right.svg",EoleScaling.scale(8));
			gb.DrawImage(arrow, Math.round(this.hscr_btn_w/2-arrow.Width/2), Math.round(this.h/2-arrow.Height/2), arrow.Width, arrow.Height, 0, 0, arrow.Width, arrow.Height);
		this.hide_bt_off.ReleaseGraphics(gb);
		this.hide_bt_ov = gdi.CreateImage(this.hscr_btn_w, this.h);
		gb = this.hide_bt_ov.GetGraphics();
			gb.FillSolidRect(this.hscr_btn_w-1, 0, 1, this.h, colors.sidesline);
			var arrow = gdi.LoadSVG(theme_img_path + "\\icons"+icon_theme_subfolder+"\\arrow_right.svg",EoleScaling.scale(11));
			gb.DrawImage(arrow, Math.round(this.hscr_btn_w/2-arrow.Width/2), Math.round(this.h/2-arrow.Height/2), arrow.Width, arrow.Height, 0, 0, arrow.Width, arrow.Height);
		this.hide_bt_ov.ReleaseGraphics(gb);
		

		if(typeof(this.hide_filters_bt) == "undefined") {
			this.hide_filters_bt = new button(this.hide_bt_off, this.hide_bt_ov, this.hide_bt_ov,"hide_filters", "Show left menu");
		} else {
			this.hide_filters_bt.update(this.hide_bt_off, this.hide_bt_ov, this.hide_bt_ov);
		}
	}
    this.setButtons = function () {
		var gb;
		var displayModeImageSize = EoleScaling.scale(23);
		var displayModeSquareSize = EoleScaling.scale(10);
		var displayModeCircleSize = EoleScaling.scale(11);
		var displayModeGridCellSize = EoleScaling.scale(3);
		var displayModeGridStep = EoleScaling.scale(7);
		var displayModeSquareOffset = Math.round((displayModeImageSize - displayModeSquareSize) / 2);
		var displayModeCircleOffset = Math.round((displayModeImageSize - displayModeCircleSize) / 2);
		var displayModeGridOffset = Math.round((displayModeImageSize - displayModeGridStep - displayModeGridCellSize) / 2);
		

		
		this.full_library_off = gdi.CreateImage(EoleScaling.scale(23), EoleScaling.scale(23));
		gb = this.full_library_off.GetGraphics();
			gb.SetSmoothingMode(2);
			gb.DrawLine(7, 12, 12, 8, 1.0, colors.normal_txt);
			gb.DrawLine(7, 12, 12, 16, 1.0, colors.normal_txt);
			gb.SetSmoothingMode(0);
			gb.FillSolidRect(7,12,10,1,colors.normal_txt);
		this.full_library_off.ReleaseGraphics(gb);

		this.full_library_hover = gdi.CreateImage(EoleScaling.scale(23), EoleScaling.scale(23));
		gb = this.full_library_hover.GetGraphics();
			gb.SetSmoothingMode(2);
			gb.FillEllipse(0,0,EoleScaling.scale(23), EoleScaling.scale(23),colors.headerbar_settings_bghv);
			gb.SetSmoothingMode(0);
			gb.DrawLine(7, 12, 12, 8, 1.0, colors.normal_txt);
			gb.DrawLine(7, 12, 12, 16, 1.0, colors.normal_txt);
			gb.FillSolidRect(7,12,10,1,colors.normal_txt);
		this.full_library_hover.ReleaseGraphics(gb);
		
		icon_theme_subfolder = properties.darklayout ? "\\white" : "";
		size = EoleScaling.scale(24); 
		this.full_library_off = gdi.LoadSVG(theme_img_path + "\\icons"+icon_theme_subfolder+"\\full_library.svg",size);			
		this.full_library_hover = gdi.LoadSVG(theme_img_path + "\\icons"+icon_theme_subfolder+"\\full_library_hover.svg",size);	
		
		if(typeof(this.FullLibraryButton) == "undefined") {
			this.FullLibraryButton = new button(this.full_library_off, this.full_library_hover, this.full_library_off,"fulllibrary","Show whole library");
		} else {
			this.FullLibraryButton.img[0] = this.full_library_off;
			this.FullLibraryButton.img[1] = this.full_library_hover;
			this.FullLibraryButton.img[2] = this.full_library_off;
		}

		this.grid_mode_off = gdi.CreateImage(EoleScaling.scale(23), EoleScaling.scale(23));
		gb = this.grid_mode_off.GetGraphics();
			gb.SetSmoothingMode(0);
			var rect_x = displayModeSquareOffset;
			var rect_y = displayModeSquareOffset;
			gb.DrawRect(rect_x, rect_y, EoleScaling.scale(10), EoleScaling.scale(10), 1.0, colors.faded_txt);
		this.grid_mode_off.ReleaseGraphics(gb);
        this.grid_mode_off = this.grid_mode_off;

		this.grid_mode_off_hover = gdi.CreateImage(EoleScaling.scale(23), EoleScaling.scale(23));
		gb = this.grid_mode_off_hover.GetGraphics();
			gb.SetSmoothingMode(2);
			gb.FillEllipse(0,0,EoleScaling.scale(23), EoleScaling.scale(23),colors.headerbar_settings_bghv);
			gb.SetSmoothingMode(0);
			var rect_x = displayModeSquareOffset;
			var rect_y = displayModeSquareOffset;
			gb.DrawRect(rect_x, rect_y, EoleScaling.scale(10), EoleScaling.scale(10), 1.0, colors.normal_txt);
		this.grid_mode_off_hover.ReleaseGraphics(gb);
        this.grid_mode_off_hover = this.grid_mode_off_hover;

		this.grid_mode_off_circle = gdi.CreateImage(EoleScaling.scale(23), EoleScaling.scale(23));
		gb = this.grid_mode_off_circle.GetGraphics();
			gb.SetSmoothingMode(2);
			gb.DrawEllipse(displayModeCircleOffset,displayModeCircleOffset,displayModeCircleSize,displayModeCircleSize,1.0, colors.faded_txt);
		this.grid_mode_off_circle.ReleaseGraphics(gb);
        this.grid_mode_off_circle = this.grid_mode_off_circle;

		this.grid_mode_off_circle_hover = gdi.CreateImage(EoleScaling.scale(23), EoleScaling.scale(23));
		gb = this.grid_mode_off_circle_hover.GetGraphics();
			gb.SetSmoothingMode(2);
			gb.FillEllipse(0,0,EoleScaling.scale(23), EoleScaling.scale(23),colors.headerbar_settings_bghv);
			gb.DrawEllipse(displayModeCircleOffset,displayModeCircleOffset,displayModeCircleSize,displayModeCircleSize,1.0, colors.normal_txt);
		this.grid_mode_off_circle_hover.ReleaseGraphics(gb);
        this.grid_mode_off_circle_hover = this.grid_mode_off_circle_hover;

		this.grid_mode_on = gdi.CreateImage(EoleScaling.scale(23), EoleScaling.scale(23));
		gb = this.grid_mode_on.GetGraphics();
			gb.SetSmoothingMode(0);
			var rect_x = displayModeGridOffset;
			var rect_y = displayModeGridOffset;
			gb.DrawRect(rect_x, rect_y, EoleScaling.scale(3), EoleScaling.scale(3), 1.0, colors.faded_txt);
			gb.DrawRect(rect_x, rect_y+displayModeGridStep, EoleScaling.scale(3), EoleScaling.scale(3), 1.0, colors.faded_txt);
			gb.DrawRect(rect_x+displayModeGridStep, rect_y, EoleScaling.scale(3), EoleScaling.scale(3), 1.0, colors.faded_txt);
			gb.DrawRect(rect_x+displayModeGridStep, rect_y+displayModeGridStep, EoleScaling.scale(3), EoleScaling.scale(3), 1.0, colors.faded_txt);
		this.grid_mode_on.ReleaseGraphics(gb);
        this.grid_mode_on = this.grid_mode_on;

		this.grid_mode_on_hover = gdi.CreateImage(EoleScaling.scale(23), EoleScaling.scale(23));
		gb = this.grid_mode_on_hover.GetGraphics();
			gb.SetSmoothingMode(2);
			gb.FillEllipse(0,0,EoleScaling.scale(23), EoleScaling.scale(23),colors.headerbar_settings_bghv);
			gb.SetSmoothingMode(0);
			var rect_x = displayModeGridOffset;
			var rect_y = displayModeGridOffset;
			gb.DrawRect(rect_x, rect_y, EoleScaling.scale(3), EoleScaling.scale(3), 1.0, colors.normal_txt);
			gb.DrawRect(rect_x, rect_y+displayModeGridStep, EoleScaling.scale(3), EoleScaling.scale(3), 1.0, colors.normal_txt);
			gb.DrawRect(rect_x+displayModeGridStep, rect_y, EoleScaling.scale(3), EoleScaling.scale(3), 1.0, colors.normal_txt);
			gb.DrawRect(rect_x+displayModeGridStep, rect_y+displayModeGridStep, EoleScaling.scale(3), EoleScaling.scale(3), 1.0, colors.normal_txt);
		this.grid_mode_on_hover.ReleaseGraphics(gb);
        this.grid_mode_on_hover = this.grid_mode_on_hover;

		if(typeof(this.GridModeButton) == "undefined") {
			if(properties.CoverGridNoText)
				this.GridModeButton = new button(this.grid_mode_on, this.grid_mode_on_hover, this.grid_mode_on,"gridmode","Display mode");
			else if(properties.circleMode)
				this.GridModeButton = new button(this.grid_mode_off_circle, this.grid_mode_off_circle_hover, this.grid_mode_off_circle,"gridmode","Display mode");
			else
				this.GridModeButton = new button(this.grid_mode_off, this.grid_mode_off_hover, this.grid_mode_off,"gridmode","Display mode");
		} else {
			if(properties.CoverGridNoText){
				this.GridModeButton.img[0] = this.grid_mode_on;
				this.GridModeButton.img[1] = this.grid_mode_on_hover;
				this.GridModeButton.img[2] = this.grid_mode_on;
			} else if(!properties.circleMode){
				this.GridModeButton.img[0] = this.grid_mode_off;
				this.GridModeButton.img[1] = this.grid_mode_off_hover;
				this.GridModeButton.img[2] = this.grid_mode_off;
			} else {
				this.GridModeButton.img[0] = this.grid_mode_off_circle;
				this.GridModeButton.img[1] = this.grid_mode_off_circle_hover;
				this.GridModeButton.img[2] = this.grid_mode_off_circle;
			}
		}

		this.settings_off = gdi.CreateImage(EoleScaling.scale(23), EoleScaling.scale(23));
		gb = this.settings_off.GetGraphics();
			gb.SetSmoothingMode(0);
			gb.FillSolidRect(EoleScaling.scale(11),EoleScaling.scale(6),2,2,colors.faded_txt);
			gb.FillSolidRect(EoleScaling.scale(11),EoleScaling.scale(11),2,2,colors.faded_txt);
			gb.FillSolidRect(EoleScaling.scale(11),EoleScaling.scale(16),2,2,colors.faded_txt);
		this.settings_off.ReleaseGraphics(gb);
        this.settings_off = this.settings_off;

		this.settings_hover = gdi.CreateImage(EoleScaling.scale(23), EoleScaling.scale(23));
		gb = this.settings_hover.GetGraphics();
			gb.SetSmoothingMode(2);
			gb.FillEllipse(0,0,EoleScaling.scale(23), EoleScaling.scale(23),colors.headerbar_settings_bghv);
			gb.SetSmoothingMode(0);
			gb.FillSolidRect(EoleScaling.scale(11),EoleScaling.scale(6),2,2,colors.normal_txt);
			gb.FillSolidRect(EoleScaling.scale(11),EoleScaling.scale(11),2,2,colors.normal_txt);
			gb.FillSolidRect(EoleScaling.scale(11),EoleScaling.scale(16),2,2,colors.normal_txt);
		this.settings_hover.ReleaseGraphics(gb);
        this.settings_hover = this.settings_hover;

		if(typeof(this.SettingsButton) == "undefined") {
			this.SettingsButton = new button(this.settings_off, this.settings_hover, this.settings_off,"settings_bt","Settings...");
		} else {
			this.SettingsButton.img[0] = this.settings_off;
			this.SettingsButton.img[1] = this.settings_hover;
			this.SettingsButton.img[2] = this.settings_off;
		}

		[this.FullLibraryButton, this.GridModeButton, this.SettingsButton].forEach(function(bt) { bt.update(bt.img[0], bt.img[1], bt.img[2]); });
        this.SettingsButton.y = this.padding_top-1;
    }
	this.setButtons();
    this.onColorsChanged = function () {
		this.setButtons();
		this.setHideButton();
	}
    this.draw = function(gr) {
		gr.FillSolidRect(0, 0, ww, this.h,colors.headerbar_bg);

		//bottom line
		gr.FillSolidRect(0, this.h, ww, 1,colors.sidesline);

		if(brw.playlistName != globalProperties.whole_library && !libraryfilter_state.isActive()) {
			this.FullLibraryButton.hide = false;
			if(properties.displayToggleBtns){
				this.hide_filters_bt.hide = false;
				this.hide_filters_bt.draw(gr, this.x, this.y, 255);
				this.btn_left_margin = EoleScaling.scale(30);
				this.FullLibraryButton.draw(gr,this.MarginLeft+EoleScaling.scale(4),this.padding_top-2,255);
			}
			else {
				this.btn_left_margin = EoleScaling.scale(24);
				this.FullLibraryButton.draw(gr,this.MarginLeft-3,this.padding_top-2,255);
			}
		} else if(!libraryfilter_state.isActive()) {
			if(properties.displayToggleBtns){
				this.hide_filters_bt.hide = false;
				this.hide_filters_bt.draw(gr, this.x, this.y, 255);
				this.btn_left_margin = EoleScaling.scale(10);
			} else this.btn_left_margin = EoleScaling.scale(4);
		} else {
			this.FullLibraryButton.hide = true;
			this.hide_filters_bt.hide = true;
			this.btn_left_margin = EoleScaling.scale(4);
		}

		this.rightpadding=EoleScaling.scale(105);

		this.SettingsButton.x = ww-EoleScaling.scale(47);
		this.SettingsButton.draw(gr,this.SettingsButton.x,this.SettingsButton.y,255);

		if(properties.showGridModeButton){
			this.GridModeButton.draw(gr,this.SettingsButton.x-this.SettingsButton.w-EoleScaling.scale(16),this.SettingsButton.y-1,255);
			var gridmode_width = this.SettingsButton.w+EoleScaling.scale(15);
		} else var gridmode_width = 0;

		if(properties.showCoverResizer) {
			brw.drawResizeButton(gr,ww-this.rightpadding-5-this.MarginRight-gridmode_width,Math.round((this.h-brw.resize_bt.img[0].Height)/2));
			this.resize_bt_w = brw.resize_bt.w+EoleScaling.scale(34);
		} else this.resize_bt_w = 0;

		this.mainTxtX = this.MarginLeft+this.btn_left_margin;

		if(this.RightTextLength<0) {
			this.RightTextLength = gr.CalcTextWidth(this.itemsTxt+this.timeTxt,browserFonts.italicmin2);
			if(brw.showFilterBox) g_filterbox.setSize(ww-this.resize_bt_w-this.rightpadding-this.RightTextLength-this.MarginRight-this.mainTxtX+EoleScaling.scale(20), cFilterBox.h, browserFontSize+2);
		}

		if(!brw.showFilterBox) {
			this.mainTxtX = this.MarginLeft+this.btn_left_margin;
			this.mainTxtSpace = ww-this.resize_bt_w-this.rightpadding-this.RightTextLength-this.MarginRight-this.mainTxtX;
			if(this.mainTxtLength<0){
				this.mainTxtLength = gr.CalcTextWidth(this.mainTxt,browserFonts.italicplus2);
			}
			this.showToolTip = (this.mainTxtLength > this.mainTxtSpace);
			gr.GdiDrawText(this.mainTxt, browserFonts.italicplus2, colors.normal_txt, this.mainTxtX, 1, this.mainTxtSpace, this.h-2, DT_VCENTER | DT_END_ELLIPSIS | DT_CALCRECT | DT_NOPREFIX);
		}
		if(covers_loading_progress<101 && properties.show_covers_progress)
			gr.GdiDrawText("Cover loading progress: "+covers_loading_progress+"%", browserFonts.italicmin1, colors.faded_txt, this.mainTxtX, 0, ww+EoleScaling.scale(60)-this.resize_bt_w-this.rightpadding-this.MarginRight-this.mainTxtX-gridmode_width, this.h, DT_VCENTER | DT_RIGHT | DT_CALCRECT | DT_NOPREFIX | DT_END_ELLIPSIS);
		else
			gr.GdiDrawText(this.timeTxt+this.itemsTxt, browserFonts.italicmin1, colors.faded_txt, this.mainTxtX, 0, ww+EoleScaling.scale(60)-this.resize_bt_w-this.rightpadding-this.MarginRight-this.mainTxtX-gridmode_width, this.h, DT_VCENTER | DT_RIGHT | DT_END_ELLIPSIS | DT_CALCRECT | DT_NOPREFIX);
	}
	this.isHover_Settings = function(x,y){
		if(x>this.MarginLeft-7 && x<this.MarginLeft+23 && y>this.padding_top && y<this.padding_top+23) return true;
		return false;
	}
	this.setDisplayedInfo = function() {
		this.timeTxt="";
		var time_total = 0;
		if(brw.finishLoading) {
			if(brw.playlistItemCount) {
				if(g_filterbox.isActive) {
					this.itemsTxt=((properties.showTotalTime)?',  ':'')+g_filterbox.filtered_tracks_count+' track'+((g_filterbox.filtered_tracks_count>1)?"s":"")+',  '+brw.groups_draw.length+' group'+((brw.groups_draw.length>1)?"s":"");
					time_total = g_filterbox.filtered_tracks_time;
				} else {
					this.itemsTxt=((properties.showTotalTime)?',  ':'')+brw.playlistItemCount+' track'+((brw.playlistItemCount>1)?"s":"")+',  '+brw.groups_draw.length+' group'+((brw.groups_draw.length>1)?"s":"");
					time_total = brw.totalTime;
				}
				
				if(!properties.showTotalTime) this.timeTxt = '';
				else if(brw.totalTime>0) this.timeTxt = brw.FormatTime(time_total);
				else this.timeTxt = 'ON AIR';					

				// Main Text, Left justified
				if(brw.playlistName==globalProperties.whole_library){
					this.mainTxt=globalProperties.whole_library;
				} else if(brw.playlistName!=globalProperties.selection_playlist && brw.playlistName!=globalProperties.playing_playlist){
					this.mainTxt='Playlist : '+brw.playlistName;
				} else if(brw.albumName!="" && brw.albumName!="?") {
					if(brw.date!="" && brw.date!="?") var albumName = brw.albumName + ' (' + brw.date + ')';
					else var albumName = brw.albumName
					if(brw.artistName!="") this.mainTxt = albumName+' - '+brw.artistName;
					else this.mainTxt = albumName;
				} else if(brw.artistName!="" && brw.artistName!="?") {
					this.mainTxt=brw.artistName;
				} else if(brw.genreName!="" && brw.artistName!="?") {
					this.mainTxt=brw.genreName;
				} else if(brw.playlistName==globalProperties.selection_playlist || brw.playlistName==globalProperties.playing_playlist){
					if(brw.date!="" && brw.date!="?") {
						this.mainTxt='Date : '+brw.date;
					} else this.mainTxt='Mixed selection';
				}
				else {
					this.mainTxt='Playlist : '+brw.playlistName;
				}
			} else if(brw.playlistName==globalProperties.selection_playlist || brw.playlistName==globalProperties.playing_playlist) {
				this.mainTxt=''+brw.playlistName;
				this.itemsTxt='Empty selection';
			} else {
				this.mainTxt='Playlist : '+brw.playlistName;
				this.itemsTxt='Empty Playlist';
			}
			if(brw.SourcePlaylistIdx==plman.PlayingPlaylist) this.mainTxt+= ' (playing)';
		} else {
				this.mainTxt='Loading ...';
				this.itemsTxt='';
		}
		g_filterbox.inputbox.empty_text = ''+this.mainTxt+'';
		this.RightTextLength = -1;
		this.mainTxtLength = -1;
		update_headerbar = false;
	}
    this.on_mouse = function(event, x, y) {
        this.ishover = (x >= this.x && x <= this.x + this.w && y >= this.y && y <= this.y + this.h);
        this.ishoverMainText = this.ishover && (x >= this.mainTxtX && x <= this.mainTxtX+this.mainTxtSpace);
        switch(event) {
            case "lbtn_up":
				if((!this.SettingsButton.hide) && this.SettingsButton.state == ButtonStates.hover) {
					if(!g_avoid_settings_button){
						this.SettingsButton.state = ButtonStates.normal;
						window.RepaintRect(this.x,this.y,this.w,this.h);
						this.draw_header_menu(this.SettingsButton.x+30, this.SettingsButton.y+25,true);
					}
				}
				if(!this.FullLibraryButton.hide && this.FullLibraryButton.state == ButtonStates.hover) {
					window.RepaintRect(this.x,this.y,this.w,this.h);
					//g_history.restoreLastElem();
					g_history.fullLibrary();
					window.NotifyOthers("history_previous",true);
				}
				if(properties.showGridModeButton && this.GridModeButton.state == ButtonStates.hover) {
					brw.switch_display_mode();
				}
				if(!this.hide_filters_bt.hide && this.hide_filters_bt.checkstate("hover", x, y)){
					this.hide_filters_bt.checkstate("up", -1, -1);
					this.hide_filters_bt.checkstate("leave", -1, -1);
					libraryfilter_state.toggleValue();
					g_resizing.resizing_left = libraryfilter_state.isActive();
				}
                break;
            case "lbtn_dblclk":
				if((brw.playlistName != globalProperties.whole_library && !libraryfilter_state.isActive())  && this.FullLibraryButton.state == ButtonStates.hover) {
					//g_avoid_on_playlist_switch = true;
					g_history.fullLibrary();
					g_history.reset();
					//brw.populate(33)
					window.NotifyOthers("history_previous",true);
				}
                break;
            case "move":
				if(typeof(this.SettingsButton) !== "undefined") this.SettingsButton.checkstate("move", x, y);
				if(typeof(this.FullLibraryButton) !== "undefined" && !this.FullLibraryButton.hide) this.FullLibraryButton.checkstate("move", x, y);
				if(typeof(this.GridModeButton) !== "undefined" && properties.showGridModeButton) this.GridModeButton.checkstate("move", x, y);
				if(typeof(this.hide_filters_bt) !== "undefined" && !this.hide_filters_bt.hide) this.hide_filters_bt.checkstate("move", x, y);
				if(properties.showToolTip && this.showToolTip && this.ishoverMainText && !(g_dragA || g_dragR || g_scrollbar.cursorDrag)){
					new_tooltip_text=this.mainTxt;
					g_tooltip.ActivateDelay(new_tooltip_text, x+10, y+20, globalProperties.tooltip_delay);
					this.tooltipActivated = true;
				} else if(this.tooltipActivated) {
					g_tooltip.Deactivate();
					this.tooltipActivated = false;
				}
                break;
            case "rbtn_up":
				this.draw_header_menu(x, y,false);
                break;
            case "leave":
				if(typeof(this.SettingsButton) !== "undefined") this.SettingsButton.checkstate("move", x, y);
				if(typeof(this.FullLibraryButton) !== "undefined" && !this.FullLibraryButton.hide) this.FullLibraryButton.checkstate("move", x, y);
				if(typeof(this.GridModeButton) !== "undefined" && properties.showGridModeButton) this.GridModeButton.checkstate("move", x, y);
				if(typeof(this.hide_filters_bt) !== "undefined" && !this.hide_filters_bt.hide) this.hide_filters_bt.checkstate("move", x, y);
                break;
        }
    }
	this.append_sort_menu = function(basemenu,actions){
	//	if(!plman.IsAutoPlaylist(plman.ActivePlaylist)){
			var SortMenu = window.CreatePopupMenu(); //Custom Entries
			SortMenu.AppendTo(basemenu, MF_STRING, "Sort By");

			SortMenu.AppendMenuItem(MF_STRING, 2999, "Don't sort (Playing order)");
			SortMenu.AppendMenuSeparator();
			SortMenu.AppendMenuItem(MF_STRING, 3000, "Artist / Album / Tracknumber");
			SortMenu.AppendMenuItem(MF_STRING, 3001, "Title");
			SortMenu.AppendMenuItem(MF_STRING, 3002, "Tracknumber");
			SortMenu.AppendMenuItem(MF_STRING, 3003, "Date");
			SortMenu.AppendMenuItem(MF_STRING, 3004, "Date added to library (Newest first)");
			SortMenu.AppendMenuItem(MF_STRING, 3005, "Track rating");			
			SortMenu.AppendMenuItem(MF_STRING, 3006, "Custom titleformat...");

			checked_item=0;
			switch (true) {
				case (brw.currentSorting.indexOf(sort_by_album_artist) > -1):
					checked_item=3000
					break;
				case (brw.currentSorting.indexOf(sort_by_title) > -1):
					checked_item=3001
					break;
				case (brw.currentSorting.indexOf(sort_by_tracknumber) > -1):
					checked_item=3002
					break;
				case (brw.currentSorting.indexOf(sort_by_date) > -1):
					checked_item=3003
					break;
				case (brw.currentSorting.indexOf(sort_by_date_added) > -1):
					checked_item=3004
					break;
				case (brw.currentSorting.indexOf(sort_by_rating) > -1):
					checked_item=3005
					break;					
				case (brw.currentSorting=="" || !brw.currently_sorted):
					checked_item=2999
					break;
				default:
					checked_item=3006
					break;
			}
			SortMenu.CheckMenuRadioItem(2999, 3006, checked_item);
			SortMenu.AppendMenuSeparator();

			SortMenu.AppendMenuItem(MF_STRING, 3007, "Randomize");
			SortMenu.AppendMenuSeparator();
			SortMenu.AppendMenuItem(MF_STRING, 3008, "Reverse sort order");
			SortMenu.CheckMenuItem(3008, properties.SortDescending);
			SortMenu.AppendMenuSeparator();
			SortMenu.AppendMenuItem(MF_STRING, 3009, "Set current sorting as default");
			SortMenu.CheckMenuItem(3009, (brw.currentSorting==properties.TFsorting_default));

			actions[2999] = function(){
				properties.TFsorting = "";
				window.SetProperty("MAINPANEL Library Sort TitleFormat", properties.TFsorting);
				g_showlist.close();
				brw.populate(4,true);
			}
			actions[3000] = function(){
				properties.TFsorting = sort_by_album_artist+"#1";
				window.SetProperty("MAINPANEL Library Sort TitleFormat", properties.TFsorting);
				g_showlist.close();
				brw.populate(5,true);
			}
			actions[3001] = function(){
				properties.TFsorting = sort_by_title+"#1";
				window.SetProperty("MAINPANEL Library Sort TitleFormat", properties.TFsorting);
				g_showlist.close();
				brw.populate(6,true);
			}
			actions[3002] = function(){
				properties.TFsorting = sort_by_tracknumber+"#1";
				window.SetProperty("MAINPANEL Library Sort TitleFormat", properties.TFsorting);
				g_showlist.close();
				brw.populate(7,true);
			}
			actions[3003] = function(){
				properties.TFsorting = sort_by_date+"#1";
				window.SetProperty("MAINPANEL Library Sort TitleFormat", properties.TFsorting);
				g_showlist.close();
				brw.populate(8,true);
			}
			actions[3004] = function(){
				properties.TFsorting = sort_by_date_added+"#1";
				window.SetProperty("MAINPANEL Library Sort TitleFormat", properties.TFsorting);
				g_showlist.close();
				brw.populate(9,true);
			}
			actions[3005] = function(){
				properties.TFsorting = sort_by_rating+"#1";
				window.SetProperty("MAINPANEL Library Sort TitleFormat", properties.TFsorting);
				g_showlist.close();
				brw.populate(9,true);
			}			
			actions[3006] = function(){
				try {
					new_TFsorting = utils.InputBox(window.ID, "Enter a title formatting script.\nYou can use the full foobar2000 title formatting syntax here.\n\nSee http://tinyurl.com/lwhay6f\nfor informations about foobar title formatting.", "Custom Sort Order", brw.currentSorting, true);
					if (!(new_TFsorting == "" || typeof new_TFsorting == 'undefined')) {
						properties.TFsorting = new_TFsorting;
						window.SetProperty("MAINPANEL Library Sort TitleFormat", properties.TFsorting);
						g_showlist.close();
						brw.populate(5,true);
					}
				} catch(e) {
				}
			}
			actions[3007] = function(){
				brw.dont_sort_on_next_populate = true;
				plman.SortByFormat(brw.SourcePlaylistIdx,"");
				g_showlist.close();
				brw.populate("randomize",true);
			}
			actions[3008] = function(){
                properties.SortDescending = !properties.SortDescending;
                window.SetProperty("MAINPANEL sort descending", properties.SortDescending);
				g_showlist.close();
				brw.populate(11,true);
			}
			actions[3009] = function(){
				if(properties.TFsorting_default != properties.TFsorting){
					properties.TFsorting_default = properties.TFsorting;
					window.SetProperty("MAINPANEL Library Default Sort TitleFormat", properties.TFsorting_default);
				} else {
					properties.TFsorting_default = "";
					window.SetProperty("MAINPANEL Default library Sort TitleFormat", "");
				}
			}
		//}
	}
	this.append_group_menu = function(basemenu,actions){
		var GroupMenu = window.CreatePopupMenu(); //Custom Entries
		GroupMenu.AppendTo(basemenu, MF_STRING, "Group By");

		GroupMenu.AppendMenuItem(MF_STRING, 4000, "Default (Album, artist)");
		GroupMenu.AppendMenuItem(MF_STRING, 4001, "Custom titleformat...");
		GroupMenu.AppendMenuSeparator();
		GroupMenu.AppendMenuItem(MF_STRING, 4002, "Combine all tracks of a multi-disc album");
		GroupMenu.CheckMenuItem(4002, properties.SingleMultiDisc);
		checked_item=0;
		switch (true) {
			case (properties.TFgrouping.length == 0):
				checked_item=4000
				break;
			default:
				checked_item=4001
				break;

		}
		GroupMenu.CheckMenuRadioItem(4000, 4001, checked_item);

		actions[4000] = function(){
			properties.TFgrouping = ""
			TF.grouping = fb.TitleFormat("");
			window.SetProperty("MAINPANEL Library Group TitleFormat", properties.TFgrouping);
			g_showlist.close();
			brw.populate(5,false);
		}
		actions[4001] = function(){
			try {
				var currrent_grouping_splitted = brw.current_grouping.split(" ^^ ");
				customGraphicBrowserGrouping("Custom Grouping"
									,"<div class='titleBig'>Custom Grouping</div><div class='separator'></div><br/>Enter a title formatting script for each line of text labelling a group. Note that it won't sort the tracks, it will group two consecutive tracks when their 2 lines defined there are equal.\nYou can use the full foobar2000 title formatting syntax here.<br/><a href=\"http://tinyurl.com/lwhay6f\" target=\"_blank\">Click here</a> for informations about foobar title formatting. (http://tinyurl.com/lwhay6f)<br/>"
									,''
									,'First line of a group (default is %album artist%):##Second line (default is %album%, leave it empty to show the tracks count):'
									,currrent_grouping_splitted[0]+'##'+currrent_grouping_splitted[1]);
			} catch(e) {
			}
		}
		actions[4002] = function(){
			properties.SingleMultiDisc = !properties.SingleMultiDisc;
			window.SetProperty("_SYSTEM: Display one thumbnail for multi discs", properties.SingleMultiDisc);
			g_showlist.close();
			brw.populate("MultiDisc",false);
		}
	}
	this.append_properties_menu = function(basemenu,actions){
		basemenu.AppendMenuSeparator();
		if(fb.IsPlaying) basemenu.AppendMenuItem(MF_STRING, 802, "Show now playing");
		basemenu.AppendMenuItem(MF_STRING, 803, "Play all");
		//basemenu.AppendMenuSeparator();
				
		//basemenu.AppendMenuItem(MF_STRING, 801, "Tracks properties");		
		actions[801] = function(){
			fb.RunContextCommandWithMetadb("Properties", plman.GetPlaylistItems(brw.getSourcePlaylist()), 0);
		}
		actions[802] = function(){
			brw.focus_on_nowplaying(fb.GetNowPlaying());
		}
		actions[803] = function(){
			apply_playlist(plman.GetPlaylistItems(brw.SourcePlaylistIdx),true,false,false);
		}
	}
	this.draw_header_menu = function(x,y,right_align){
		var basemenu = window.CreatePopupMenu();
		var actions = Array();

		if (typeof x == "undefined") x=this.MarginLeft-7;
		if (typeof y == "undefined") y=this.padding_top+28;

		basemenu.AppendMenuItem(MF_STRING, 1, "Settings...");
		basemenu.AppendMenuSeparator();

		this.append_sort_menu(basemenu, actions);
		this.append_group_menu(basemenu, actions);
		this.append_properties_menu(basemenu, actions);

		var menu_settings = window.CreatePopupMenu();

		if(utils.IsKeyPressed(VK_SHIFT)) {
			basemenu.AppendMenuSeparator();
			basemenu.AppendMenuItem(MF_STRING, 3100, "Properties ");
			basemenu.AppendMenuItem(MF_STRING, 3101, "Configure...");
			basemenu.AppendMenuSeparator();
			basemenu.AppendMenuItem(MF_STRING, 3102, "Reload");
		}

		idx = 0;
		if(right_align)
			idx = basemenu.TrackPopupMenu(x, y, 0x0008);
		else
			idx = basemenu.TrackPopupMenu(x, y);

		if(properties.SortDescending) sort_order=-1
		else sort_order=1

		switch (true) {
            case (idx == 1):
                draw_settings_menu(x,y,right_align,false);
                break;
            case (idx == 5):
                window.Reload();
                break;
            case (idx == 6):
                window.ShowConfigure();
                break;
            case (idx == 7):
                window.ShowProperties();
                break;
            case (idx == 8):
                scroll = scroll_ = 0;
                brw.populate(19);
                break;
			case (idx >= 1000 && idx < 2001):
				SetGenre(idx-1000,plman.GetPlaylistItems(plman.ActivePlaylist));
				break;
			case (idx == 3100):
				window.ShowProperties();
				break;
			case (idx == 3101):
				window.ShowConfigure();
				break;
			case (idx == 3102):
				window.Reload();
				break;
		}
		if(actions[idx]) actions[idx]();

		basemenu = undefined;
		menu_settings = undefined;
		if (typeof SortMenu != "undefined") SortMenu = undefined;
		if (typeof GroupMenu != "undefined") GroupMenu = undefined;
	}
}
function draw_settings_menu(x,y,right_align,sort_group){
	var _menu = window.CreatePopupMenu();
	var _menu2 = window.CreatePopupMenu();
	var _menu2A = window.CreatePopupMenu();
	var _menuGroupDisplay = window.CreatePopupMenu();
	var _menuCoverShadow = window.CreatePopupMenu();
	var _menuFilters = window.CreatePopupMenu();
	var _menuTracklist = window.CreatePopupMenu();
	var _menuCover = window.CreatePopupMenu();	
	var _menuProgressBar = window.CreatePopupMenu();
	var _menuBackground = window.CreatePopupMenu();
	var _menuRating = window.CreatePopupMenu();
	var _menuHeaderBar = window.CreatePopupMenu();
	var _menuGroupHeader = window.CreatePopupMenu();
	var _menuGroupRow1 = window.CreatePopupMenu();
	var _menuGroupRow2 = window.CreatePopupMenu();
	var _additionalInfos = window.CreatePopupMenu();
	var _dateMenu = window.CreatePopupMenu();
	var _filterMenu = window.CreatePopupMenu();
	var _NowPlaying = window.CreatePopupMenu();
	var actions = Array();

	if(sort_group){
		g_headerbar.append_sort_menu(_menu, actions);
		g_headerbar.append_group_menu(_menu, actions);
		_menu.AppendMenuSeparator();
	}
	_menu.AppendMenuItem(MF_STRING, 10, "Follow now playing (right playlist hidden)");
	_menu.CheckMenuItem(10, properties.followNowPlaying);
	_menu.AppendMenuItem(MF_STRING, 31, "Show tooltips");
	_menu.CheckMenuItem(31, properties.showToolTip);

	_NowPlaying.AppendMenuItem(MF_GRAYED, 0, "Right playlist visible:");
	_NowPlaying.AppendMenuSeparator();
	_NowPlaying.AppendMenuItem(MF_STRING, 51, "Show in library");
	_NowPlaying.AppendMenuItem(MF_STRING, 52, "Show in playing playlist");
	_NowPlaying.CheckMenuRadioItem(51, 52, (properties.showInLibrary_RightPlaylistOn) ? 51 : 52);
	_NowPlaying.AppendMenuSeparator();
	_NowPlaying.AppendMenuItem(MF_GRAYED, 0, "Right playlist hidden:");
	_NowPlaying.AppendMenuSeparator();
	_NowPlaying.AppendMenuItem(MF_STRING, 53, "Show in library");
	_NowPlaying.AppendMenuItem(MF_STRING, 54, "Show in playing playlist");
	_NowPlaying.CheckMenuRadioItem(53, 54, (properties.showInLibrary_RightPlaylistOff) ? 53 : 54);
	_NowPlaying.AppendTo(_menu,MF_STRING, '"Show now playing" behavior');

	_menu.AppendMenuSeparator();
	_menuHeaderBar.AppendMenuItem(MF_STRING, 27, "Show");
	_menuHeaderBar.CheckMenuItem(27, properties.showheaderbar);
	_menuHeaderBar.AppendMenuSeparator();

	_filterMenu.AppendMenuItem((!properties.showheaderbar)?MF_DISABLED:MF_STRING, 30, "Show")
	_filterMenu.CheckMenuItem(30, properties.showFilterBox);
	_filterMenu.AppendMenuItem(MF_STRING, 50, "Filter also the tracks (slow down a little bit the search)");
	_filterMenu.CheckMenuItem(50, properties.filterBox_filter_tracks);
	_filterMenu.AppendTo(_menuHeaderBar,MF_STRING, "Filter field");

	_menuHeaderBar.AppendMenuItem((!properties.showheaderbar)?MF_DISABLED:MF_STRING, 41, "Show total time");
	_menuHeaderBar.CheckMenuItem(41, properties.showTotalTime);
	_menuHeaderBar.AppendMenuItem((!properties.showheaderbar)?MF_DISABLED:MF_STRING, 42, "Show cover resizer");
	_menuHeaderBar.CheckMenuItem(42, properties.showCoverResizer);
	_menuHeaderBar.AppendMenuItem((!properties.showheaderbar)?MF_DISABLED:MF_STRING, 55, "Show display mode button");
	_menuHeaderBar.CheckMenuItem(55, properties.showGridModeButton);
	_menuHeaderBar.AppendTo(_menu,MF_STRING, "Header bar");

	_menuFilters.AppendMenuItem(MF_STRING, 40, (!libraryfilter_state.isActive())?"Show":"Hide");
	_menuFilters.AppendMenuItem(MF_STRING, 39, "Show toggle button");
	_menuFilters.CheckMenuItem(39, properties.displayToggleBtns);
	_menuFilters.AppendTo(_menu,MF_STRING, "Left menu");

	_menuGroupDisplay.AppendMenuItem(MF_STRING, 100, "Square Artwork");
	_menuGroupDisplay.AppendMenuItem(MF_STRING, 101, "Circle Artwork");
	_menuGroupDisplay.AppendMenuItem(MF_STRING, 102, "Grid mode, no padding, no labels");
	_menuGroupDisplay.CheckMenuRadioItem(100, 102, (properties.CoverGridNoText) ? 102 : (properties.circleMode) ? 101 : 100);
	_menuGroupDisplay.AppendMenuSeparator();

	_dateMenu.AppendMenuItem(MF_STRING, 25, "Show");
	_dateMenu.CheckMenuItem(25, properties.showdateOverCover);
	_dateMenu.AppendMenuItem(MF_STRING, 49, "Try to extract and display only the year");
	_dateMenu.CheckMenuItem(49, properties.extractYearFromDate);
	_dateMenu.AppendTo(_menuGroupDisplay,MF_STRING, "Date over album art");

	_menuGroupDisplay.AppendMenuItem(MF_STRING, 26, "Show disc number over album art");
	_menuGroupDisplay.CheckMenuItem(26, properties.showDiscNbOverCover);
	_menuGroupDisplay.AppendMenuItem(MF_STRING, 46, "Animate while showing now playing");
	_menuGroupDisplay.CheckMenuItem(46, properties.animateShowNowPlaying);
	_menuGroupDisplay.AppendMenuSeparator();

	_menuGroupDisplay.AppendMenuItem((properties.CoverGridNoText | properties.circleMode)?MF_GRAYED:MF_STRING, 38, "Center text");
	_menuGroupDisplay.CheckMenuItem(38, properties.centerText);
	_menuCoverShadow.AppendMenuItem(MF_STRING, 47, "Show a shadow under artwork");
	_menuCoverShadow.CheckMenuItem(47, properties.showCoverShadow);
	_menuCoverShadow.AppendMenuItem(MF_STRING, 48, "Set shadow opacity (current:"+properties.default_CoverShadowOpacity+")");
	_menuCoverShadow.AppendTo(_menuGroupDisplay,MF_STRING, "Covers shadow");

	_menuGroupDisplay.AppendTo(_menu,MF_STRING, "Covers grid");

	_menuTracklist.AppendMenuItem(MF_STRING, 11, "Activate tracklist");
	_menuTracklist.CheckMenuItem(11, properties.expandInPlace);
	/*_menuTracklist.AppendMenuItem(MF_STRING, 45, "Expand on hover cover");
	_menuTracklist.CheckMenuItem(45, properties.expandOnHover);	*/
	_menuTracklist.AppendMenuItem(MF_STRING, 13, "Animate opening");
	_menuTracklist.CheckMenuItem(13, properties.smooth_expand_value>0);
	_menuTracklist.AppendMenuItem(MF_STRING, 14, "Display only one column");
	_menuTracklist.CheckMenuItem(14, properties.showlistOneColumn);
	_menuTracklist.AppendMenuItem(MF_STRING, 15, "Horizontal scrollbar");
	_menuTracklist.CheckMenuItem(15, properties.showlistScrollbar);
	_menuTracklist.AppendMenuSeparator();
	
	_menuCover.AppendMenuItem(MF_STRING, 80, "Always");
	_menuCover.CheckMenuItem(80, properties.showlistShowCover==2);
	_menuCover.AppendMenuItem(MF_STRING, 81, "When right sidebar doesn't already display it");
	_menuCover.CheckMenuItem(81, properties.showlistShowCover==1);
	_menuCover.AppendMenuItem(MF_STRING, 82, "Never");
	_menuCover.CheckMenuItem(82, properties.showlistShowCover==0);	
	_menuCover.AppendTo(_menuTracklist,MF_STRING, "Show the cover on the right");
	
	_menuTracklist.AppendMenuSeparator();

	var custom_tag = properties.show2linesCustomTag!="";
	_additionalInfos.AppendMenuItem(MF_STRING, 60, "Show infos on 2 rows");
	_additionalInfos.CheckMenuItem(60, properties.show2lines);		
	_additionalInfos.AppendMenuItem(MF_STRING, 61, "Customize 2nd row...");
	_additionalInfos.CheckMenuItem(61, custom_tag);	
	if(properties.show2linesCustomTag!="")
	_additionalInfos.AppendMenuItem(MF_STRING, 62, "Reset");
	_additionalInfos.AppendMenuSeparator();
	_additionalInfos.AppendMenuItem(custom_tag?MF_GRAYED:MF_STRING, 28, "Show artist name for each track");
	_additionalInfos.CheckMenuItem(28, properties.showArtistName);
	_additionalInfos.AppendMenuItem(custom_tag?MF_GRAYED:MF_STRING, 56, "Show play count");
	_additionalInfos.CheckMenuItem(56, properties.showPlaycount);
	_additionalInfos.AppendMenuItem(custom_tag?MF_GRAYED:MF_STRING, 44, "Show codec");
	_additionalInfos.CheckMenuItem(44, properties.showCodec);
	_additionalInfos.AppendMenuItem(custom_tag?MF_GRAYED:MF_STRING, 43, "Show bitrate");
	_additionalInfos.CheckMenuItem(43, properties.showBitrate);
	_additionalInfos.AppendMenuSeparator();
	_additionalInfos.AppendMenuItem(MF_GRAYED, 0, "Displayed in this order:");
	_additionalInfos.AppendMenuItem(MF_GRAYED, 0, "[Artist name] ([Playcount] - [Codec] - [Bitrate])");


	_additionalInfos.AppendTo(_menuTracklist,MF_STRING, "Track details");
	
	_menuTracklist.AppendMenuSeparator();

	_menuGroupRow1.AppendMenuItem(MF_STRING, 300, "Default");
	_menuGroupRow1.AppendMenuItem(MF_STRING, 301, "Custom title format...");
	_menuGroupRow1.CheckMenuItem(300, !properties.groupCustomFirstRow);
	_menuGroupRow1.CheckMenuItem(301, properties.groupCustomFirstRow);

	_menuGroupRow2.AppendMenuItem(MF_STRING, 310, "Default");
	_menuGroupRow2.AppendMenuItem(MF_STRING, 311, "Custom title format...");
	_menuGroupRow2.CheckMenuItem(310, !properties.groupCustomSecondRow);
	_menuGroupRow2.CheckMenuItem(311, properties.groupCustomSecondRow);

	_menuGroupRow1.AppendTo(_menuGroupHeader,MF_STRING, "First Row");
	_menuGroupRow2.AppendTo(_menuGroupHeader,MF_STRING, "Second Row");
	//_menuGroupHeader.AppendMenuSeparator();
	//_menuGroupHeader.AppendMenuItem(MF_STRING, 302, "Disable Header");
	//_menuGroupHeader.CheckMenuItem(302, properties.disableGroupHeader);
	_menuGroupHeader.AppendTo(_menuTracklist,MF_STRING, "Header");

	_menuTracklist.AppendMenuSeparator();

	_menuProgressBar.AppendMenuItem(MF_STRING, 21, "No progress bar");
	_menuProgressBar.AppendMenuItem(MF_STRING, 24, "White Progress bar");
	_menuProgressBar.AppendMenuItem(MF_STRING, 23, "Progress bar according to the album art");
	_menuProgressBar.CheckMenuRadioItem(21, 24, (!properties.drawProgressBar) ? 21 : (properties.AlbumArtProgressbar) ? 23 : 24);
	_menuProgressBar.AppendTo(_menuTracklist,MF_STRING, "Progress bar");

	_menuTracklist.AppendMenuSeparator();

	_menuRating.AppendMenuItem(MF_STRING, 32, "Show rating for each track");
	_menuRating.AppendMenuItem(MF_STRING, 33, "Show rating for selected tracks");
	_menuRating.AppendMenuItem(MF_STRING, 36, "Show rating for rated tracks");
	_menuRating.AppendMenuItem(MF_STRING, 34, "Show rating for selected and rated tracks");
	_menuRating.AppendMenuItem(MF_STRING, 35, "Don't show rating");
	_menuRating.CheckMenuRadioItem(32, 36, (properties.showRating && !properties.showRatingSelected && !properties.showRatingRated) ? 32 : (properties.showRating && properties.showRatingSelected && !properties.showRatingRated) ? 33 : (properties.showRating && properties.showRatingSelected && properties.showRatingRated) ? 34 : (properties.showRating && properties.showRatingRated) ? 36 : 35);
	_menuRating.AppendTo(_menuTracklist,MF_STRING, "Rating");

	_menuTracklist.AppendMenuSeparator();

	_menuBackground.AppendMenuItem(MF_STRING, 16, "Background according to album art (main color)");
	_menuBackground.AppendMenuItem(MF_STRING, 17, "Background according to album art (blurred)");
	_menuBackground.AppendMenuItem(MF_STRING, 18, "Background according to album art (mix of both)");
	_menuBackground.AppendMenuItem(MF_STRING, 19, "Transparent background");
	_menuBackground.CheckMenuRadioItem(16, 19, (properties.showListColoredOneColor) ? 16 : (properties.showListColoredBlurred) ? 17 :  (properties.showListColoredMixedColor) ? 18 : 19);
	_menuBackground.AppendTo(_menuTracklist,MF_STRING, "Background");

	_menuTracklist.AppendTo(_menu,MF_STRING, "Tracklist");

	_menu2.AppendMenuItem(MF_STRING, 200, "Enable");
	_menu2.CheckMenuItem(200, properties.showwallpaper);
	_menu2.AppendMenuItem(MF_STRING, 220, "Blur");
	_menu2.CheckMenuItem(220, properties.wallpaperblurred);

	_menu2A.AppendMenuItem(MF_STRING, 221, "Filling");
	_menu2A.CheckMenuItem(221, properties.wallpaperdisplay==0);
	_menu2A.AppendMenuItem(MF_STRING, 222, "Adjust");
	_menu2A.CheckMenuItem(222, properties.wallpaperdisplay==1);
	_menu2A.AppendMenuItem(MF_STRING, 223, "Stretch");
	_menu2A.CheckMenuItem(223, properties.wallpaperdisplay==2);
	_menu2A.AppendTo(_menu2,MF_STRING, "Wallpaper size");

	_menu2.AppendTo(_menu,MF_STRING, "Background Wallpaper");

	_menu.AppendMenuSeparator();
	_menu.AppendMenuItem(MF_STRING, 9, "Refresh images cache");

	idx = 0;
	if(right_align)
		idx = _menu.TrackPopupMenu(x, y, 0x0008);
	else
		idx = _menu.TrackPopupMenu(x, y);

	switch (true) {
		case (idx == 5):
			window.Reload();
			break;
		case (idx == 6):
			window.ShowConfigure();
			break;
		case (idx == 7):
			window.ShowProperties();
			break;
		case (idx == 8):
			scroll = scroll_ = 0;
			brw.populate(28);
			break;
		case (idx == 9):
			delete_full_cache();
			break;
		case (idx == 10):
			properties.followNowPlaying = !properties.followNowPlaying;
			window.SetProperty("TRACKLIST Always Follow Now Playing", properties.followNowPlaying);
			break;
		case (idx == 11):
			properties.expandInPlace = !properties.expandInPlace;
			window.SetProperty("TRACKLIST Expand in place", properties.expandInPlace);
			if(!properties.expandInPlace){
				g_showlist.close();
			}
			brw.repaint();
			break;
		case (idx == 45):
			properties.expandOnHover = !properties.expandOnHover;
			window.SetProperty("TRACKLIST expand on hover", properties.expandOnHover);
			if(!properties.expandOnHover){
				g_showlist.close();
			}
			brw.repaint();
			break;
		case (idx == 46):
			properties.animateShowNowPlaying = !properties.animateShowNowPlaying;
			window.SetProperty("COVER animate on show now playing", properties.animateShowNowPlaying);
			break;
		case (idx == 12):
			enableCoversAtStartupGlobally();
			break;
		case (idx == 13):
			properties.smooth_expand_value = properties.smooth_expand_value > 0 ? 0 : properties.smooth_expand_default_value;
			window.SetProperty("TRACKLIST Smooth Expand value (0 to disable)", properties.smooth_expand_value);
			break;
		case (idx == 14):	
			properties.showlistOneColumn = !properties.showlistOneColumn;
			window.SetProperty("TRACKLIST one column", properties.showlistOneColumn);
			g_showlist.refresh();
			brw.repaint();			
			break;
		case (idx == 15):
			properties.showlistScrollbar = !properties.showlistScrollbar;
			window.SetProperty("TRACKLIST horizontal scrollbar", properties.showlistScrollbar);			
			g_showlist.refresh();
			brw.repaint();
			break;
		case (idx == 16):
			properties.showListColoredBlurred = false;
			properties.showListColoredOneColor = true;
			properties.showListColoredMixedColor = false;
			get_colors();
			window.SetProperty("TRACKLIST Color according to albumart (main color)", properties.showListColoredOneColor);
			window.SetProperty("TRACKLIST Color according to albumart (blurred)", properties.showListColoredBlurred);
			window.SetProperty("TRACKLIST Color according to albumart (mix of both)", properties.showListColoredMixedColor);
			g_showlist.reset();
			brw.repaint();
			break;
		case (idx == 17):
			properties.showListColoredBlurred = true;
			properties.showListColoredOneColor = false;
			properties.showListColoredMixedColor = false;
			get_colors();
			window.SetProperty("TRACKLIST Color according to albumart (main color)", properties.showListColoredOneColor);
			window.SetProperty("TRACKLIST Color according to albumart (blurred)", properties.showListColoredBlurred);
			window.SetProperty("TRACKLIST Color according to albumart (mix of both)", properties.showListColoredMixedColor);
			g_showlist.g_wallpaperImg = null;
			g_showlist.reset();
			brw.repaint();
			break;
		case (idx == 18):
			properties.showListColoredBlurred = false;
			properties.showListColoredOneColor = false;
			properties.showListColoredMixedColor = true;
			get_colors();
			window.SetProperty("TRACKLIST Color according to albumart (main color)", properties.showListColoredOneColor);
			window.SetProperty("TRACKLIST Color according to albumart (blurred)", properties.showListColoredBlurred);
			window.SetProperty("TRACKLIST Color according to albumart (mix of both)", properties.showListColoredMixedColor);
			g_showlist.g_wallpaperImg = null;
			g_showlist.reset();
			brw.repaint();
			break;
		case (idx == 19):
			properties.showListColoredBlurred = false;
			properties.showListColoredOneColor = false;
			properties.showListColoredMixedColor = false;
			get_colors();
			window.SetProperty("TRACKLIST Color according to albumart (main color)", properties.showListColoredOneColor);
			window.SetProperty("TRACKLIST Color according to albumart (blurred)", properties.showListColoredBlurred);
			window.SetProperty("TRACKLIST Color according to albumart (mix of both)", properties.showListColoredMixedColor);
			g_showlist.reset();
			brw.repaint();
			break;
		case (idx == 80):
			properties.showlistShowCover = 2;
			window.SetProperty("TRACKLIST Show cover", properties.showlistShowCover);
			g_showlist.refresh();
			brw.refresh_thumbnails();
			brw.repaint();
			break;
		case (idx == 81):
			properties.showlistShowCover = 1;
			window.SetProperty("TRACKLIST Show cover", properties.showlistShowCover);
			g_showlist.refresh();
			brw.refresh_thumbnails();
			brw.repaint();
			break;
		case (idx == 82):
			properties.showlistShowCover = 0;
			window.SetProperty("TRACKLIST Show cover", properties.showlistShowCover);
			g_showlist.refresh();
			brw.refresh_thumbnails();
			brw.repaint();
			break;			
		case (idx == 26):
			properties.showDiscNbOverCover = !properties.showDiscNbOverCover;
			window.SetProperty("COVER Show Disc number over album art", properties.showDiscNbOverCover);
			brw.refresh_thumbnails();
			brw.refreshDates();
			brw.repaint();
			break;
		case (idx == 27):
			properties.showheaderbar = !properties.showheaderbar;
			window.SetProperty("MAINPANEL Show Header Bar", properties.showheaderbar);
			brw.showheaderbar();
			on_size(window.Width, window.Height);
			break;
		case (idx == 30):
			properties.showFilterBox = !properties.showFilterBox;
			if(libraryfilter_state.isActive()){
				window.SetProperty("MAINPANEL Show filter box (filter active)", properties.showFilterBox);
				properties.showFilterBox_filter_active = properties.showFilterBox;
			} else {
				window.SetProperty("MAINPANEL Show filter box (filter inactive)", properties.showFilterBox);
				properties.showFilterBox_filter_inactive = properties.showFilterBox;
			}
			window.SetProperty("MAINPANEL Show filter box", properties.showFilterBox);
			brw.showFilterBox = properties.showFilterBox;
			g_headerbar.RightTextLength = -1;
			g_filterbox.on_init();
			brw.repaint();
			break;
		case (idx == 50):
			properties.filterBox_filter_tracks = !properties.filterBox_filter_tracks;
			window.SetProperty("MAINPANEL filter tracks", properties.filterBox_filter_tracks);
			g_filterbox.getImages();
			break;
		case (idx == 51):
			properties.showInLibrary_RightPlaylistOn = true;
			window.SetProperty("MAINPANEL adapt now playing to left menu righ playlist on", properties.showInLibrary_RightPlaylistOn);
			window.NotifyOthers("showInLibrary_RightPlaylistOn", properties.showInLibrary_RightPlaylistOn);
			setShowInLibrary();
			break;
		case (idx == 52):
			properties.showInLibrary_RightPlaylistOn = false;
			window.SetProperty("MAINPANEL adapt now playing to left menu righ playlist on", properties.showInLibrary_RightPlaylistOn);
			window.NotifyOthers("showInLibrary_RightPlaylistOn", properties.showInLibrary_RightPlaylistOn);
			setShowInLibrary();
			break;
		case (idx == 53):
			properties.showInLibrary_RightPlaylistOff = true;
			window.SetProperty("MAINPANEL adapt now playing to left menu righ playlist off", properties.showInLibrary_RightPlaylistOff);
			window.NotifyOthers("showInLibrary_RightPlaylistOff", properties.showInLibrary_RightPlaylistOff);
			setShowInLibrary();
			break;
		case (idx == 54):
			properties.showInLibrary_RightPlaylistOff = false;
			window.SetProperty("MAINPANEL adapt now playing to left menu righ playlist off", properties.showInLibrary_RightPlaylistOff);
			window.NotifyOthers("showInLibrary_RightPlaylistOff", properties.showInLibrary_RightPlaylistOff);
			setShowInLibrary();
			break;
		case (idx == 55):
			properties.showGridModeButton = !properties.showGridModeButton;
			window.SetProperty("_DISPLAY: grid mode button", properties.showGridModeButton);
			brw.repaint();
			break;
		case (idx == 21):
			properties.drawProgressBar = false;
			window.SetProperty("TRACKLIST Draw a progress bar under song title", properties.drawProgressBar);
			brw.repaint();
			break;
		case (idx == 23):
			properties.AlbumArtProgressbar = true;
			properties.drawProgressBar = true;
			window.SetProperty("TRACKLIST Draw a progress bar under song title", properties.drawProgressBar);
			window.SetProperty("TRACKLIST Blurred album art progress bar", properties.AlbumArtProgressbar);
			get_colors();
			g_showlist.backgroungImg = null;
			g_showlist.reset();
			brw.repaint();
			break;
		case (idx == 24):
			properties.AlbumArtProgressbar = false;
			properties.drawProgressBar = true;
			window.SetProperty("TRACKLIST Draw a progress bar under song title", properties.drawProgressBar);
			window.SetProperty("TRACKLIST Blurred album art progress bar", properties.AlbumArtProgressbar);
			get_colors();
			g_showlist.backgroungImg = null;
			g_showlist.reset();
			brw.repaint();
			break;
		case (idx == 25):
			properties.showdateOverCover = !properties.showdateOverCover;
			window.SetProperty("COVER Show Date over album art", properties.showdateOverCover);
			brw.refresh_thumbnails();
			brw.refreshDates();
			brw.repaint();
			break;
		case (idx == 28):
			properties.showArtistName = !properties.showArtistName;
			window.SetProperty("TRACKLIST Show artist name", properties.showArtistName);
			g_showlist.refresh();
			brw.repaint();
			break;
		case (idx == 56):
			properties.showPlaycount = !properties.showPlaycount;
			window.SetProperty("TRACKLIST Show playcount", properties.showPlaycount);
			g_showlist.refresh();
			brw.repaint();
			break;
		case (idx == 44):
			properties.showCodec = !properties.showCodec;
			window.SetProperty("TRACKLIST Show codec", properties.showCodec);
			g_showlist.refresh();
			brw.repaint();
			break;
		case (idx == 43):
			properties.showBitrate = !properties.showBitrate;
			window.SetProperty("TRACKLIST Show bitrate", properties.showBitrate);
			g_showlist.refresh();
			brw.repaint();
			break;
		case (idx == 60):
			properties.show2lines = !properties.show2lines;
			window.SetProperty("TRACKLIST Show track details on 2 rows", properties.show2lines);
			g_showlist.onFontChanged();
			g_showlist.refresh();
			brw.repaint();
			break;		
		case (idx == 61):
			customTracklistDetails("Customize 2nd line"
								,"<div class='titleBig'>Customize 2nd line</div><div class='separator'></div><br/>Enter a title formatting script.\nYou can use the full foobar2000 title formatting syntax here.<br/><a href=\"http://tinyurl.com/lwhay6f\" target=\"_blank\">Click here</a> for informations about foobar title formatting.<br/>"
								,'Default is %artist% - %play_count% - %codec% - %bitrate%.'
								,'2nd line title formatting script:'
								,properties.show2linesCustomTag);
			properties.show2linesCustomTag_tf = fb.TitleFormat(properties.show2linesCustomTag);
			g_showlist.refresh();
			brw.repaint();
			break;		
		case (idx == 62):
			properties.show2linesCustomTag = "";
			window.SetProperty("TRACKLIST track details on 2 rows - custom tag", properties.show2linesCustomTag);
			properties.show2linesCustomTag_tf = fb.TitleFormat(properties.show2linesCustomTag);
			g_showlist.refresh();
			brw.repaint();
			break;				
		case (idx == 31):
			properties.showToolTip = !properties.showToolTip;
			window.SetProperty("MAINPANEL Show tooltips", properties.showToolTip);
			brw.repaint();
			break;
		case (idx == 32):
			properties.showRating = true;
			properties.showRatingSelected = false;
			properties.showRatingRated = false;
			window.SetProperty("TRACKLIST Show rating in Track Row", properties.showRating);
			window.SetProperty("TRACKLIST Show rating in Selected Track Row", properties.showRatingSelected);
			window.SetProperty("TRACKLIST Show rating in Rated Track Row", properties.showRatingRated);
			g_showlist.refresh();
			brw.repaint();
			break;
		case (idx == 33):
			properties.showRating = true;
			properties.showRatingSelected = true;
			properties.showRatingRated = false;
			window.SetProperty("TRACKLIST Show rating in Track Row", properties.showRating);
			window.SetProperty("TRACKLIST Show rating in Selected Track Row", properties.showRatingSelected);
			window.SetProperty("TRACKLIST Show rating in Rated Track Row", properties.showRatingRated);
			g_showlist.refresh();
			brw.repaint();
			break;
		case (idx == 34):
			properties.showRating = true;
			properties.showRatingSelected = true;
			properties.showRatingRated = true;
			window.SetProperty("TRACKLIST Show rating in Track Row", properties.showRating);
			window.SetProperty("TRACKLIST Show rating in Selected Track Row", properties.showRatingSelected);
			window.SetProperty("TRACKLIST Show rating in Rated Track Row", properties.showRatingRated);
			g_showlist.refresh();
			brw.repaint();
			break;
		case (idx == 35):
			properties.showRating = false;
			properties.showRatingSelected = false;
			properties.showRatingRated = false;
			window.SetProperty("TRACKLIST Show rating in Track Row", properties.showRating);
			window.SetProperty("TRACKLIST Show rating in Selected Track Row", properties.showRatingSelected);
			window.SetProperty("TRACKLIST Show rating in Rated Track Row", properties.showRatingRated);
			g_showlist.refresh();
			brw.repaint();
			break;
		case (idx == 36):
			properties.showRating = true;
			properties.showRatingSelected = false;
			properties.showRatingRated = true;
			window.SetProperty("TRACKLIST Show rating in Track Row", properties.showRating);
			window.SetProperty("TRACKLIST Show rating in Selected Track Row", properties.showRatingSelected);
			window.SetProperty("TRACKLIST Show rating in Rated Track Row", properties.showRatingRated);
			g_showlist.refresh();
			brw.repaint();
			break;
		case (idx == 38):
			properties.centerText = !properties.centerText;
			window.SetProperty("COVER Center text", properties.centerText);
			brw.repaint();
			break;
		case (idx == 39):
			properties.displayToggleBtns = !properties.displayToggleBtns;
			window.SetProperty("_DISPLAY: Toggle buttons", properties.displayToggleBtns);
			window.NotifyOthers("showFiltersTogglerBtn",properties.displayToggleBtns);
			brw.repaint();
			break;
		case (idx == 40):
			toggleLibraryFilterState();
			break;
		case (idx == 41):
			properties.showTotalTime = !properties.showTotalTime;
			window.SetProperty("_DISPLAY: Total time", properties.showTotalTime);
			g_headerbar.setDisplayedInfo();
			brw.repaint();
			break;
		case (idx == 42):
			properties.showCoverResizer = !properties.showCoverResizer;
			window.SetProperty("_DISPLAY: Cover resizer", properties.showCoverResizer);
			g_headerbar.setDisplayedInfo();
			brw.repaint();
			break;
		case (idx == 47):
			properties.showCoverShadow = !properties.showCoverShadow;
			window.SetProperty("COVER show shadow", properties.showCoverShadow);
			brw.refresh_shadows();
			brw.refresh_thumbnails();			
			brw.repaint();
			break;
		case (idx == 48):
			try {
				new_value = utils.InputBox(window.ID, "Enter the desired opacity, between 0 (full transparency) to 255 (full opacity).", "Covers shadow opacity", properties.default_CoverShadowOpacity, true);
				if (!(new_value == "" || typeof new_value == 'undefined')) {
					properties.default_CoverShadowOpacity = Math.min(255,Math.max(0,Number(new_value)));
					window.SetProperty("COVER Shadow Opacity", properties.default_CoverShadowOpacity);
					get_colors();
					brw.refresh_shadows();
					brw.refresh_thumbnails();
					brw.repaint();
				}
			} catch(e) {
			}
			break;
		case (idx == 49):
			properties.extractYearFromDate = !properties.extractYearFromDate;
			window.SetProperty("COVER extract year from date", properties.extractYearFromDate);
			brw.refresh_thumbnails();
			brw.refreshDates();
			brw.repaint();
			break;
		case (idx == 100):
			brw.toggle_grid_mode(false,false);
			brw.repaint();
			break;
		case (idx == 101):
			brw.toggle_grid_mode(true,false);
			brw.repaint();
			break;
		case (idx == 102):
			brw.toggle_grid_mode(false,true);
			brw.repaint();
			break;
		case (idx == 200):
			toggleWallpaper();
			break;
		case (idx == 220):
			properties.wallpaperblurred = !properties.wallpaperblurred;
			on_colours_changed();
			window.SetProperty("_DISPLAY: Wallpaper Blurred", properties.wallpaperblurred);
			g_wallpaperImg = setWallpaperImg(globalProperties.default_wallpaper, fb.GetNowPlaying());
			brw.repaint();
			break;
		case (idx == 221):
			properties.wallpaperdisplay = 0;
			window.SetProperty("_DISPLAY: Wallpaper 0=Filling 1=Adjust 2=Stretch", properties.wallpaperdisplay);
			g_wallpaperImg = setWallpaperImg(globalProperties.default_wallpaper, fb.GetNowPlaying());
			brw.repaint();
			break;
		case (idx == 222):
			properties.wallpaperdisplay = 1;
			window.SetProperty("_DISPLAY: Wallpaper 0=Filling 1=Adjust 2=Stretch", properties.wallpaperdisplay);
			g_wallpaperImg = setWallpaperImg(globalProperties.default_wallpaper, fb.GetNowPlaying());
			brw.repaint();
			break;
		case (idx == 223):
			properties.wallpaperdisplay = 2;
			window.SetProperty("_DISPLAY: Wallpaper 0=Filling 1=Adjust 2=Stretch", properties.wallpaperdisplay);
			g_wallpaperImg = setWallpaperImg(globalProperties.default_wallpaper, fb.GetNowPlaying());
			brw.repaint();
			break;
		case (idx == 300):
			properties.groupCustomFirstRow = false;
			window.SetProperty("MAINPANEL Library Custom Group First Row", properties.groupCustomFirstRow);
			brw.repaint();
			g_showlist.refresh();
			break;
		case (idx == 301):
			try {
				new_TFsorting = utils.InputBox(window.ID, "Enter a title formatting script.\nYou can use the full foobar2000 title formatting syntax here.\n\nSee http://tinyurl.com/lwhay6f\nfor informations about foobar title formatting.\n\nLeave blank to reset to default.", "Custom Sort Order", properties.groupCustomFirstRowTF, true);
				if (!(new_TFsorting == "" || typeof new_TFsorting == 'undefined')) {
					properties.groupCustomFirstRowTF = new_TFsorting;
					properties.groupCustomFirstRow = true;
					window.SetProperty("MAINPANEL Library Custom Group First Row", properties.groupCustomFirstRow);
					window.SetProperty("MAINPANEL Library Custom Group First Row TitleFormat", properties.groupCustomFirstRowTF);
				}
				brw.repaint();
				g_showlist.refresh();
			}
			catch(e) {}
			break;
		case (idx == 310):
			properties.groupCustomSecondRow = false;
			window.SetProperty("MAINPANEL Library Custom Group Second Row", properties.groupCustomSecondRow);
			brw.repaint();
			g_showlist.refresh();
			break;
		case (idx == 311):
			try {
				new_TFsorting = utils.InputBox(window.ID, "Enter a title formatting script.\nYou can use the full foobar2000 title formatting syntax here.\n\nSee http://tinyurl.com/lwhay6f\nfor informations about foobar title formatting.\n\nLeave blank to reset to default.", "Custom Sort Order", properties.groupCustomSecondRowTF, true);
				if (!(new_TFsorting == "" || typeof new_TFsorting == 'undefined')) {
					properties.groupCustomSecondRowTF = new_TFsorting;
					properties.groupCustomSecondRow = true;
					window.SetProperty("MAINPANEL Library Custom Group Second Row", true),
					window.SetProperty("MAINPANEL Library Custom Group Second Row TitleFormat", properties.groupCustomSecondRowTF);
				} else {
					properties.groupCustomSecondRow = false;
					window.SetProperty("MAINPANEL Library Custom Group Second Row", properties.groupCustomSecondRow);
				}
				brw.repaint();
				g_showlist.refresh();
			}
			catch(e) {}
			break;
		//case (idx == 302):
		//	properties.disableGroupHeader = !properties.disableGroupHeader;
		//	window.SetProperty("MAINPANEL Library Group Header Disable", properties.disableGroupHeader);
		//	//brw.repaint();
		//	g_showlist.refresh();
		//	break;
		case (idx == 328):
			properties.enableAutoSwitchPlaylistMode = !properties.enableAutoSwitchPlaylistMode;
			window.SetProperty("MAINPANEL Automatically change displayed playlist", properties.enableAutoSwitchPlaylistMode);
			brw.populate(15);
			break;
		case (idx == 329):
			properties.lockOnPlaylistNamed="";
			properties.lockOnFullLibrary=false;
			properties.followActivePlaylist=true;
			window.SetProperty("MAINPANEL Follow active playlist", properties.followActivePlaylist);
			window.SetProperty("MAINPANEL Always display full library", properties.lockOnFullLibrary);
			window.SetProperty("MAINPANEL lock on specific playlist name", properties.lockOnPlaylistNamed);
			brw.populate(16);
			break;
		case (idx == 330):
			properties.lockOnPlaylistNamed="";
			properties.lockOnFullLibrary=true;
			properties.followActivePlaylist=false;
			window.SetProperty("MAINPANEL Follow active playlist", properties.followActivePlaylist);
			window.SetProperty("MAINPANEL Always display full library", properties.lockOnFullLibrary);
			window.SetProperty("MAINPANEL lock on specific playlist name", properties.lockOnPlaylistNamed);
			brw.populate(17);
			break;
		case (idx > 331 && idx < 2999):
			properties.lockOnPlaylistNamed=plman.GetPlaylistName(idx-331);
			properties.lockOnFullLibrary=false;
			properties.followActivePlaylist=false;
			window.SetProperty("MAINPANEL Follow active playlist", properties.followActivePlaylist);
			window.SetProperty("MAINPANEL Always display full library", properties.lockOnFullLibrary);
			window.SetProperty("MAINPANEL lock on specific playlist name", properties.lockOnPlaylistNamed);
			brw.populate(25);
			break;
	}
	if(actions[idx]) actions[idx]();

	_menu = undefined;
	_menu2 = undefined;
	_menu2A = undefined;
	//_menuDisplayedPlaylist = undefined;
	_menuTracklist = undefined;
	_menuCover = undefined;	
	_menuProgressBar = undefined;
	_menuRating = undefined;
	_menuHeaderBar = undefined;
	_menuBackground = undefined;
	_additionalInfos = undefined;
}

oScrollbar = function(parentObjectName) {
    this.parentObjName = parentObjectName;
	this.isVisible=false;
	this.cursorHeight=0;
    this.buttons = Array(null, null, null);
    this.draw = function(gr, x, y) {
        // draw background and buttons up & down

        // draw up & down buttons
		//this.buttons[browserScroll.ButtonType.up].draw(gr, this.x, this.y, 255);
		//this.buttons[browserScroll.ButtonType.down].draw(gr, this.x, this.y + this.h - this.w, 255);

        // draw cursor
        this.buttons[browserScroll.ButtonType.cursor].draw(gr, this.x, this.cursorPos, 255);
    }
    this.get_h_tot = function() {
        if (!brw.rowsCount) return 0;
        var lastBottom = brw.rowsCount * brw.rowHeight;
        if (!properties.CoverGridNoText) {
            var captionBottom = (brw.rowsCount - 1) * brw.rowHeight + brw.marginTop + brw.CoverMarginTop + brw.coverRealWith + 6 + (brw.firstRowHeight || 0) + 2 + (brw.secondRowHeight || 0);
            lastBottom = Math.max(lastBottom, captionBottom);
        }
        return lastBottom + (g_showlist.idx > -1 ? g_showlist.h : 0);
    }
    this.get_h_vis = function() {
        // The bottom gradient covers the end of the list, including its captions.
        return Math.max(0, window.Height - brw.y - colors.fading_bottom_height);
    }
	this.check_scroll = function(scroll_to_check){
		h_vis = this.get_h_vis();
		h_tot = this.get_h_tot();

		if(scroll_to_check!=0 && scroll_to_check > h_tot - h_vis) {
			scroll_to_check = h_tot - h_vis;
		}
		if(scroll_to_check < 0) scroll_to_check =  0;
		return scroll_to_check;
	}
	this.setCursor = function(h_vis, h_tot, offset) {
		if(!ww || !wh || wh < 100 || !isFinite(this.area_h) || this.area_h <= 0) {
            this.isVisible = false;
			return true;
		}

		h_vis = this.get_h_vis();
		h_tot = this.get_h_tot();

		if((h_tot > h_vis) && this.w > 2) {
			this.isVisible=true;
			this.cursorWidth = this.w;
			this.cursorWidthNormal = this.wnormal;
			// calc cursor height
			prevCursorHeight = this.cursorHeight
			this.cursorHeight = Math.round((h_vis / h_tot) * this.area_h);
			this.cursorHeight = Math.max(1, Math.min(this.area_h, Math.max(this.cursorHeight, browserScroll.minHeight)));
			// cursor pos
			var ratio = offset / (h_tot - h_vis);
			this.cursorPos = this.area_y + Math.round((this.area_h - this.cursorHeight) * ratio);
			if (typeof this.buttons[0] === 'undefined' || this.buttons[0] == null || prevCursorHeight!=this.cursorHeight || this.cursorImage_normal.Width !== Math.ceil(this.cursorWidth) || this.imageWidthNormal !== this.cursorWidthNormal) {
				this.setCursorButton();
			}
		} else if(brw.finishLoading) {
			this.isVisible=false;
			scroll = 0;
		}
	}
	this.cursor_total_height = function() {
		try{
			if(g_showlist.idx>-1){
				if((window.Height-brw.headerBarHeight)%brw.rowHeight+g_showlist.h<colors.fading_bottom_height*0.66) {
					return g_showlist.h + (brw.headerBarHeight)-(brw.headerBarHeight)%brw.rowHeight - g_showlist.h%brw.rowHeight + brw.rowHeight;
				} else {
					return g_showlist.h + (brw.headerBarHeight)-(brw.headerBarHeight)%brw.rowHeight
				}
				/*if(((brw.y + brw.marginTop +g_showlist.h)%brw.rowHeight)<colors.fading_bottom_height*0.66) {
					return g_showlist.h + brw.rowHeight - g_showlist.h%brw.rowHeight+(brw.headerBarHeight)-(brw.headerBarHeight)%brw.rowHeight;
				} else {
					return g_showlist.h - g_showlist.h%brw.rowHeight+(brw.headerBarHeight)-(brw.headerBarHeight)%brw.rowHeight;
				}*/
			} else {
				if((window.Height-brw.headerBarHeight)%brw.rowHeight<colors.fading_bottom_height*0.66){
					return (brw.headerBarHeight)-(brw.headerBarHeight)%brw.rowHeight+brw.rowHeight;
				} else {
					return (brw.headerBarHeight)-(brw.headerBarHeight)%brw.rowHeight;
				}
			}
		} catch (e){}
	}

    this.setCursorButton = function() {
        // No cursor geometry exists until setCursor has found scrollable content.
        if (!this.isVisible) return;
        if (!isFinite(this.cursorWidth) || !isFinite(this.cursorHeight) || this.cursorWidth <= 0 || this.cursorHeight <= 0) return;
        // Raster bounds cover fractional geometry without changing drawing or hit-test.
        var imageWidth = Math.ceil(this.cursorWidth), imageHeight = Math.ceil(this.cursorHeight + 2);
        this.imageWidthNormal = this.cursorWidthNormal;
        var normalWidth = scrollbarThumbSize(cScrollBar.normalWidth), activeWidth = scrollbarThumbSize(cScrollBar.hoverWidth);
        function cursorImage(width, height, xpos, ypos, color_main, color_outline) {
            var image = gdi.CreateImage(imageWidth, imageHeight);
            var gb = image.GetGraphics();
			gb.FillSolidRect(xpos-1, ypos-1, width+2, height+2, color_outline);
            gb.FillSolidRect(xpos, ypos, width, height, color_main);
            image.ReleaseGraphics(gb);
            return image;
        }
        this.cursorImage_normal = cursorImage.call(this, normalWidth, this.cursorHeight - browserScroll.marginTop - browserScroll.marginBottom+1, Math.max(0, this.cursorWidth - 2 * normalWidth), browserScroll.marginTop, colors.scrollbar_normal_cursor,colors.scrollbar_cursor_outline);
        this.cursorImage_hover = cursorImage.call(this, activeWidth, this.cursorHeight, Math.max(0, this.cursorWidth - activeWidth), 1, colors.scrollbar_hover_cursor,colors.scrollbar_cursor_outline);
        this.cursorImage_down = cursorImage.call(this, activeWidth, this.cursorHeight, Math.max(0, this.cursorWidth - activeWidth), 1, colors.scrollbar_down_cursor,colors.scrollbar_cursor_outline);

        // create/refresh cursor Button in buttons array
        this.buttons[browserScroll.ButtonType.cursor] = new button(this.cursorImage_normal, this.cursorImage_hover, this.cursorImage_down,"scrollbarcursor");
    }

    this.setButtons = function() {
        // normal scroll_up Image
        this.upImage_normal = gdi.CreateImage(this.w, this.w);
        var gb = this.upImage_normal.GetGraphics();
        // Draw Themed Scrollbar (lg/col)
		gb.SetSmoothingMode(2);
		var mid_x = Math.round(this.w / 2);
		gb.DrawLine(mid_x - 5, 10, mid_x - 1, 05, 2.0, colors.scrollbar_normal_cursor);
		gb.DrawLine(mid_x - 1, 06, mid_x + 2, 10, 2.0, colors.scrollbar_normal_cursor);

        this.upImage_normal.ReleaseGraphics(gb);

        // hover scroll_up Image
        this.upImage_hover = gdi.CreateImage(this.w, this.w);
        gb = this.upImage_hover.GetGraphics();
        // Draw Themed Scrollbar (lg/col)
		gb.SetSmoothingMode(2);
		var mid_x = Math.round(this.w / 2);
		gb.DrawLine(mid_x - 5, 10, mid_x - 1, 05, 2.0, colors.scrollbar_normal_cursor);
		gb.DrawLine(mid_x - 1, 06, mid_x + 2, 10, 2.0, colors.scrollbar_normal_cursor);

        this.upImage_hover.ReleaseGraphics(gb);

        // down scroll_up Image
        this.upImage_down = gdi.CreateImage(this.w, this.w);
        gb = this.upImage_down.GetGraphics();
        // Draw Themed Scrollbar (lg/col)
		gb.SetSmoothingMode(2);
		var mid_x = Math.round(this.w / 2);
		gb.DrawLine(mid_x - 5, 10, mid_x - 1, 05, 2.0, colors.scrollbar_normal_cursor);
		gb.DrawLine(mid_x - 1, 06, mid_x + 2, 10, 2.0, colors.scrollbar_normal_cursor);

        this.upImage_down.ReleaseGraphics(gb);

        // normal scroll_down Image
        this.downImage_normal = gdi.CreateImage(this.w, this.w);
        gb = this.downImage_normal.GetGraphics();
        // Draw Themed Scrollbar (lg/col)
		gb.SetSmoothingMode(2);
		var mid_x = Math.round(this.w / 2);
		gb.DrawLine(mid_x - 5, this.w - 11, mid_x - 1, this.w - 06, 2.0, colors.scrollbar_normal_cursor);
		gb.DrawLine(mid_x - 1, this.w - 07, mid_x + 2, this.w - 11, 2.0, colors.scrollbar_normal_cursor);

        this.downImage_normal.ReleaseGraphics(gb);

        // hover scroll_down Image
        this.downImage_hover = gdi.CreateImage(this.w, this.w);
        gb = this.downImage_hover.GetGraphics();
        // Draw Themed Scrollbar (lg/col)
		gb.SetSmoothingMode(2);
		var mid_x = Math.round(this.w / 2);
		gb.DrawLine(mid_x - 5, this.w - 11, mid_x - 1, this.w - 06, 2.0, colors.scrollbar_normal_cursor);
		gb.DrawLine(mid_x - 1, this.w - 07, mid_x + 2, this.w - 11, 2.0, colors.scrollbar_normal_cursor);

        this.downImage_hover.ReleaseGraphics(gb);

        // down scroll_down Image
        this.downImage_down = gdi.CreateImage(this.w, this.w);
        gb = this.downImage_down.GetGraphics();
        // Draw Themed Scrollbar (lg/col)
		gb.SetSmoothingMode(2);
		var mid_x = Math.round(this.w / 2);
		gb.DrawLine(mid_x - 5, this.w - 11, mid_x - 1, this.w - 06, 2.0, colors.scrollbar_normal_cursor);
		gb.DrawLine(mid_x - 1, this.w - 07, mid_x + 2, this.w - 11, 2.0, colors.scrollbar_normal_cursor);

        this.downImage_down.ReleaseGraphics(gb);

        for(i = 1; i < this.buttons.length; i++) {
            switch(i) {
            case browserScroll.ButtonType.cursor:
                this.buttons[browserScroll.ButtonType.cursor] = new button(this.cursorImage_normal, this.cursorImage_hover, this.cursorImage_down,"scrollbarcursor");
                break;
            case browserScroll.ButtonType.up:
                this.buttons[browserScroll.ButtonType.up] = new button(this.upImage_normal, this.upImage_hover, this.upImage_down,"scrollbarup");
                break;
            case browserScroll.ButtonType.down:
                this.buttons[browserScroll.ButtonType.down] = new button(this.downImage_normal, this.downImage_hover, this.downImage_down,"scrollbardown");
                break;
            };
        };
    };

    this.setSize = function(x, y, whover, h, wnormal) {
		this.x = x;
		this.y = y + (brw.headerBarHeight-(properties.CoverGridNoText?0:g_headerbar.white_space));
		this.w = browserScroll.activeWidth;
		this.wnormal = wnormal;
		this.h = h - (brw.headerBarHeight-(properties.CoverGridNoText?0:g_headerbar.white_space));
		// scrollbar area for the cursor (<=> scrollbar height minus up & down buttons height)
		this.area_y = this.y;
		this.area_h = this.h;
        this.setButtons();
    }

	this.setOffsetFromCursorPos = function() {
        // calc ratio of the scroll cursor to calc the equivalent item for the full playlist (with gh)
        var ratio = (this.cursorPos - this.area_y) / (this.area_h - this.cursorHeight);
        // calc idx of the item (of the full playlist with gh) to display at top of the panel list (visible)
        var newOffset = Math.round(((brw.rowsCount +  Math.round(g_showlist.delta)) - brw.totalRowsVis) * ratio);
        return newOffset;
    }

    this.cursorCheck = function(event, x, y) {

        this.ishover = (x >= this.x && x <= this.x + this.w && y >= this.cursorPos && y <= (this.cursorPos + this.cursorHeight));

		if(!this.buttons[0]) return;

        switch(event) {
        case "down":
			this.buttons[0].checkstate(event, x, y);
            if(this.ishover) {
                this.cursorClickX = x;
                this.cursorClickY = y;
                this.cursorDrag = true;
                this.cursorDragDelta = y - this.cursorPos;
				this.cursorPrevY = y;
            }
            break;
        case "up":
			this.buttons[0].checkstate(event, x, y);
            if(this.cursorDrag) {
				/*if(((scroll+g_showlist.h)%brw.rowHeight)/brw.rowHeight<0.5)
					scroll = scroll - scroll%brw.rowHeight;
				else scroll = scroll + (brw.rowHeight-scroll%brw.rowHeight);*/

				if (scroll >= this.check_scroll(Infinity)) {
                    scroll = this.check_scroll(Infinity);
                } else if(g_showlist.y<0 && g_showlist.idx>-1) {
					if(((scroll-g_showlist.h)%brw.rowHeight)/brw.rowHeight<0.5)
						scroll = scroll - (scroll-g_showlist.h)%brw.rowHeight;
					else
						scroll = scroll + (brw.rowHeight-(scroll-g_showlist.h)%brw.rowHeight);
				}
				else  {
					if((scroll%brw.rowHeight)/brw.rowHeight<0.5)
						scroll = scroll - scroll%brw.rowHeight;
					else scroll = scroll + (brw.rowHeight-scroll%brw.rowHeight);
				}
				this.repaint();
            }
            this.cursorClickX = 0;
            this.cursorClickY = 0;
			this.cursorPrevY = 0;
			this.cursorDragDelta = 0;
            this.cursorDrag = false;
            break;
        case "move":

			this.buttons[0].checkstate(event, x, y);

            if(this.cursorDrag) {
				scroll += (y - this.cursorPrevY)*((brw.rowsCount/brw.totalRowsVis<1)?1:brw.rowsCount/brw.totalRowsVis);
				scroll = g_scrollbar.check_scroll(scroll);
				this.setCursor(brw.totalRowsVis*brw.rowHeight, brw.rowHeight*brw.rowsCount, scroll_);
				this.cursorPrevY = y
            }
            break;
		case "leave":
			this.buttons[0].checkstate(event, x, y);
			break;
		default:
			//
        }
    }

	this.check = function(event, x, y) {
		this.hover = (x >= this.x && x <= this.x + this.w && y > this.area_y && y < this.area_y + this.area_h);

		// check cursor
		this.cursorCheck(event, x, y);

		// check other buttons
		var totalButtonToCheck = 1;
		for(var i = 1; i < totalButtonToCheck; i++) {
			switch(event) {
				case "dblclk":
					switch(i) {
						case 1: // up button
							if(this.buttons[i].checkstate(event, x, y) == ButtonStates.hover) {
								brw.buttonclicked = true;
								this.buttons[i].checkstate("down", x, y);
                                on_mouse_wheel(1);
							}
							break;
						case 2: // down button
							if(this.buttons[i].checkstate(event, x, y) == ButtonStates.hover) {
								brw.buttonclicked = true;
								this.buttons[i].checkstate("down", x, y);
                                on_mouse_wheel(-1);
							}
							break;
					}
					break;
				case "down":
					switch(i) {
						case 1: // up button
							if(this.buttons[i].checkstate(event, x, y) == ButtonStates.down) {
								brw.buttonclicked = true;
                                on_mouse_wheel(1);

							}
							break;
						case 2: // down button
							if(this.buttons[i].checkstate(event, x, y) == ButtonStates.down) {
								brw.buttonclicked = true;
                                on_mouse_wheel(-1);

							}
							break;
					}
					break;
				case "up":
					this.buttons[i].checkstate(event, x, y);
					break;
				default:
					this.buttons[i].checkstate(event, x, y);
			}
		}
	}

    this.repaint = function() {
		eval(this.parentObjName+".repaint()");
    }
}

oBrowser = function(name) {
    this.name = name;
    this.groups = [];
	this.groups_draw = [];
	this.activeRow=0;
	this.activeIndexSaved = -1;
	this.headerbar_hover = false;
	this.activeTextIndex = -1;
	this.album_Rclicked_index = -1;
    this.rows = [];
    this.rowHeight = 0;
    this.thumbnailWidth = properties.thumbnailWidth;
    this.scroll = 0;
    this.scroll_ = 0;
    this.scrollTimer = false;
    var collect_counter = 0;
	this.TooltipRow = -1;
	this.TooltipAlbum = -1;
    this.resize_drag = false;
	this.forceActivePlaylist = false;
    this.resize_click = false;
    this.resize_sourceX = 0;
    this.resize_sourceY = 0;
	this.finishLoading = false;
	this.firstInitialisation = true;
	this.currently_sorted=false;
	this.dragEnable=false;
	this.gTime = fb.CreateProfiler();
	this.SourcePlaylistIdx = 0;
	this.dontFlashNowPlaying = true;
	this.dont_sort_on_next_populate = false;
	this.click_down = false;
	this.custom_groupby = false;
	this.force_sorted = false;
	this.currentSorting = "";
	this.get_metrics_called = false;
	this.searched_track = null;
	this.found_albumIdx = -1
	this.previousPlaylistIdx = -1;
	this.found_searched_track = false;
	this.setSizeFirstCall = false;
    this.cover_img_mask = null;
	this.coverMask = false;
	this.dateCircleBG = false;
	this.drawRightLine = false;
	this.external_dragging = false;
	this.cover_shadow = null;
	this.cover_shadow_hover = null;
	this.isPlayingIdx = -1;
	this.dontRetractOnMouseUp = false;
	this.avoidDlbePlay = false;
	this.searched_track_rawpath = "";
	this.repaint_rect = false;
	if(properties.showheaderbar)
		this.headerBarHeight = EoleScaling.scale(properties.CoverGridNoText?40:43);
	else
		this.headerBarHeight = EoleScaling.scale(properties.CoverGridNoText?0:4);

   timers.firstPopulate = setTimeout(function(){
		if(!brw.finishLoading && brw.firstInitialisation) eval(name+".populate(13)");
        clearTimeout(timers.firstPopulate);
        timers.firstPopulate = false;
    }, 10);
    this.repaint = function() {
        repaint_main1 = repaint_main2;
    }
    this.RepaintRect = function(x,y,w,h) {
		if(this.repaint_rect) {
			this.repaint();
			this.repaint_rect = false;
			return;
		}
		this.repaint_x = x;
		this.repaint_y = y;
		this.repaint_w = w;
		this.repaint_h = h;
		this.repaint_rect = true;
    }
	this.FormatTime = function(time) {
		time_txt = "";
		if (time > 0) {
			totalS = Math.round(time);

			totalS -= (totalW = Math.floor(totalS / 604800)) * 604800;
			totalS -= (totalD = Math.floor(totalS / 86400)) * 86400;
			totalS -= (totalH = Math.floor(totalS / 3600)) * 3600;
			totalS -= (totalM = Math.floor(totalS / 60)) * 60;

			txt_week = (totalW > 0) ? `${totalW} week${totalW > 1 ? 's' : ''} ` : '';
			txt_day = (totalD > 0) ? `${totalD} day${totalD > 1 ? 's' : ''} ` : '';
			txt_hour = (totalH > 0) ? `${totalH} h ` : '';
            txt_mins = (totalM > 0) ? `${totalM} min ` : '';

			time_txt = `${txt_week}${txt_day}${txt_hour}${txt_mins}${totalS} s`;
		}
		return time_txt;
	}
	this.showheaderbar = function(){
		if(properties.showheaderbar)
			this.headerBarHeight = EoleScaling.scale(properties.CoverGridNoText?40:43);
		else
			this.headerBarHeight = EoleScaling.scale(properties.CoverGridNoText?0:4);
		if(properties.showheaderbar){
			g_headerbar.setDisplayedInfo();
			g_headerbar.setSize(0,0,this.w,this.headerBarHeight);
		}
	}
	this.toggle_grid_mode = function(circleMode, gridMode) {
		circleMode = typeof circleMode !== 'undefined' ? circleMode : null;
		gridMode = typeof gridMode !== 'undefined' ? gridMode : null;

		if(circleMode!==null){
			properties.circleMode = circleMode;
			window.SetProperty("COVER Circle artwork", properties.circleMode);
		}

		if(gridMode!==null){
			properties.CoverGridNoText = gridMode;
			window.SetProperty("COVER no padding, no texts", properties.CoverGridNoText);
			this.on_init();
			this.showheaderbar();

			g_showlist.refresh();
		}

		this.refresh_shadows();
		this.refresh_thumbnails();
		this.refreshDates();
		g_headerbar.setButtons();

		on_size(window.Width, window.Height);
	}

	this.switch_display_mode = function() {
		if(!properties.CoverGridNoText && !properties.circleMode){
			this.toggle_grid_mode(true,null);
		} else if(properties.circleMode){
			this.toggle_grid_mode(false,true);
		} else if(properties.CoverGridNoText){
			this.toggle_grid_mode(null,false);
		}
	}
	this.on_font_changed = function(refreshDates) {
		this.fontDate = browserDateFont;
		if(refreshDates) {
			this.refresh_thumbnails();
			this.refreshDates();
		}
		this.max_duration_length = 0;
	}
	this.on_font_changed();
	this.on_init = function(){
		if(properties.CoverGridNoText){
			// set margins betweens album stamps
			this.marginTop = 0;
			this.marginBot = 0;
			this.CoverMarginTop = 0;
		} else {
			// set margins betweens album stamps
			this.marginTop = 0;
			this.marginBot = 2;
			this.CoverMarginTop = EoleScaling.scale(15);
		}
	}
	this.on_init();
    this.setSize = function(x, y, w, h) {
        this.x = x;
        this.y = y;
        this.w = w;
        this.h = h;

        // Collapse Album List even if open
        //g_showlist.close();

		this.setSizeFirstCall = true;

        // Adjust Column
        var geometry = browserGrid(this.w, properties.thumbnailWidth, properties.marginLR, properties.CoverGridNoText, browserFontSize);
        Object.keys(geometry).forEach(function(key) { this[key] = geometry[key]; }, this);

		this.coverHalfWidth = Math.round(this.coverRealWith / 2);

		if(properties.showheaderbar) {
			g_headerbar.setSize(0,0,this.w,this.headerBarHeight);
			if(this.showFilterBox) g_filterbox.setSize(ww-g_headerbar.resize_bt_w-g_headerbar.rightpadding-g_headerbar.RightTextLength-g_headerbar.MarginRight-g_headerbar.mainTxtX +20, cFilterBox.h, browserFontSize+2);
		}

        this.totalRows = Math.ceil(this.h / this.rowHeight);
        this.totalRowsVis = Math.floor(this.h / this.rowHeight);
        // count total of rows for the whole library
        this.rowsCount = Math.ceil(this.groups_draw.length / this.totalColumns);

        repaint_main1 = repaint_main2;

        if(properties.expandInPlace) {
			g_showlist.setSize();
        }
    }
   this.get_metrics = function(gr){
		this.get_metrics_called = true;
		this.firstRowHeight = gr.CalcTextHeight("Wcgregor", browserFonts.plus2);
		this.secondRowHeight = gr.CalcTextHeight("Wcgregor", browserFonts.italic);
		this.setResizeButton(EoleScaling.scale(65),EoleScaling.scale(14));
	}

    this.get_albums = function(start, str_comp){
        if(start == null){
            for(var t = 0; t < get_albums_timer.length; t++) clearTimeout(get_albums_timer[t]);
            get_albums_timer = [];
            if(timers.firstPopulate) {
                clearTimeout(timers.firstPopulate);
                timers.firstPopulate = false;
            }
            if(this.list==undefined) return;
            scroll = 0;
            start = 0;
            this.found_searched_track = false;
            this.groups.splice(0, this.groups.length);
            this.groups_draw.splice(0, this.groups_draw.length);
            str_comp = "123456789123456789";
			this.totalTime = 0;
			this.finishLoading = false;
			this.found_albumIdx = -1;
			this.isPlayingIdx = -1;
			if(this.showFilterBox) g_filterbox.clearInputbox();
			this.custom_groupby = (properties.TFgrouping!="");
			this.get_metrics_called	= false;
			this.totalTracks = this.list.Count;
			this.ellipse_size = 0;
			//gTime_covers = fb.CreateProfiler();
			//gTime_covers.Reset();
			//console.log("get albums started time:"+gTime_covers.Time);
        }

        var i = this.groups.length, k = start, temp = "", string_compare = str_comp;
		var currentCallIndex = 0;
        this.gTime.Reset();
        var trackinfos = "", arr = [], group = "";
		var trackinfosTF = properties.TFgrouping.length > 0 ? fb.TitleFormat('%TITLE%') : null;
		
		if(this.list==undefined) return;
        while(k < this.totalTracks){
            var item = this.list[k];
            if(properties.TFgrouping.length > 0) {
                group_string = TF.grouping.EvalWithMetadb(item);
				trackinfos = trackinfosTF.EvalWithMetadb(item);
				this.current_grouping = properties.TFgrouping;
            } else {
				if(this.showFilterBox){
					if(properties.SingleMultiDisc) {
						trackinfos = TF.grouping_singlemultidisc_filterbox.EvalWithMetadb(item);
						this.current_grouping = properties.TFgrouping_singlemultidisc;
					} else {
						trackinfos = TF.grouping_default_filterbox.EvalWithMetadb(item);
						this.current_grouping = properties.TFgrouping_default;
					}
					arr = trackinfos.replace(/\r?\n/gm, ' ').split(" ^^ ");
					group_string = arr[0]+arr[1];
				} else {
					if(properties.SingleMultiDisc) {
						trackinfos = TF.grouping_singlemultidisc.EvalWithMetadb(item);
						this.current_grouping = properties.TFgrouping_singlemultidisc;
					} else {
						trackinfos = TF.grouping_default.EvalWithMetadb(item);
						this.current_grouping = properties.TFgrouping_default;
					}
					group_string = trackinfos;
				}
            }

            temp = group_string;

            if(string_compare != temp){
                string_compare = temp;

				if(i>0) {
					if(this.custom_groupby) {
						var groupinfos_rows = TF.grouping.EvalWithMetadb(this.groups[i-1].pl[0]).replace(/\r?\n/gm, ' ').split(" ^^ ");
						this.groups[i-1].firstRow = groupinfos_rows[0];
						this.groups[i-1].secondRow = (groupinfos_rows[1]!="")?groupinfos_rows[1]:this.groups[i-1].pl.Count+(this.groups[i-1].pl.Count>1?" tracks":" track");
					} else {
						this.groups[i-1].firstRow = this.groups[i-1].artist
						this.groups[i-1].secondRow = this.groups[i-1].album;
					}
					this.totalTime += this.groups[i-1].length;
				}

                this.groups[i] = {};
				this.groups_draw.push(i);
                this.groups[i].trackIndex = k;
				this.groups[i].tracktype = TrackType(item);

				if(properties.TFgrouping.length > 0) {
					groupinfoscustom = TF.groupinfoscustom.EvalWithMetadb(item);
					groupinfoscustom = groupinfoscustom.replace(/\r?\n/gm, ' ').split(" ^^ ");
					this.groups[i].artist = groupinfoscustom[0];
					this.groups[i].album = groupinfoscustom[1];
					this.groups[i].genre = groupinfoscustom[2];
					this.groups[i].date = groupinfoscustom[3];
					this.groups[i].discnb = groupinfoscustom[4];
					this.groups[i].cachekey = process_cachekey(item);
				} else {
					if(!this.showFilterBox) arr = trackinfos.replace(/\r?\n/gm, ' ').split(" ^^ ");
					groupinfos = TF.groupinfos.EvalWithMetadb(item);
					groupinfos = groupinfos.replace(/\r?\n/gm, ' ').split(" ^^ ");
					this.groups[i].artist = arr[0];
					this.groups[i].album = arr[1];
					this.groups[i].genre = groupinfos[0];
					this.groups[i].date = groupinfos[1];
					this.groups[i].discnb = groupinfos[2];
					this.groups[i].cachekey = process_cachekey(item,'',groupinfos[3]);
				}
				
				if(this.groups[i].album=="?") this.groups[i].album="Single(s)";
				if(this.groups[i].artist=="?") this.groups[i].artist="Unknown artist(s)";
				if(this.groups[i].genre=="?") this.groups[i].genre="";

				if(properties.extractYearFromDate && properties.showdateOverCover) this.groups[i].year = this.groups[i].date.extract_year();

                this.groups[i].pl = new FbMetadbHandleList();
                this.groups[i].pl.Add(item);
                this.groups[i].tr = [];
				this.groups[i].filtered_tr = [];
                this.groups[i].tr.push(trackinfos);
                this.groups[i].length = item.Length;

                this.groups[i].metadb = item;
                this.groups[i].tid = -1;
				this.groups[i].mask_applied=false;
                this.groups[i].idx = i;

				if(k==0){
					this.albumName = this.groups[i].album;
					this.artistName = this.groups[i].artist;
					this.genreName = this.groups[i].genre;
					this.date = this.groups[i].date;
				} else {
					if(this.albumName!= "" && this.albumName.toUpperCase()!=this.groups[i].album.toUpperCase()) this.albumName="";
					if(this.artistName!= "" && this.artistName.toUpperCase()!=this.groups[i].artist.toUpperCase()) this.artistName="";
					if(this.genreName!= "" && this.genreName.toUpperCase()!=this.groups[i].genre.toUpperCase()) this.genreName="";
					if(this.date!= "" && this.date.toUpperCase()!=this.groups[i].date.toUpperCase()) this.date="";
				}
				this.groups[i].save_requested=false;
				this.groups[i].load_requested=0;
                i++;
            } else {
                this.groups[i-1].pl.Add(item);
                this.groups[i-1].length += item.Length;
                this.groups[i-1].tr.push(trackinfos);
            }
			if((this.searched_track!=null || this.searched_track_rawpath!="") && !this.found_searched_track)  {
				if(this.searched_track_rawpath!="" && this.searched_track_rawpath==item.RawPath) {
					this.found_searched_track = true;
					this.searched_track = item;
				} else if(this.searched_track!=null) this.found_searched_track = item.Compare(this.searched_track);
				if(this.found_searched_track) {
					this.found_albumIdx=this.groups_draw.length-1;
				}
			}
            k++;currentCallIndex++;
			//Set a timer to avoid freezing on really big libraries
            if(currentCallIndex > 500 && this.gTime.Time > 150){
				var nextComp = string_compare;
				var nextIdx = k;
				var timerId = setTimeout(function(){
					clearTimeout(timerId);
					var pos = get_albums_timer.indexOf(timerId);
					if(pos !== -1) get_albums_timer.splice(pos, 1);
					brw.get_albums(nextIdx, nextComp);
				}, 30);
				get_albums_timer.push(timerId);
                return;
            }
        }

		if(k==this.totalTracks) {
			//last group headers
			if(this.groups.length>0){

				if(this.custom_groupby) {
					var groupinfos_rows = TF.grouping.EvalWithMetadb(this.groups[i-1].pl[0]).split(" ^^ ");
					this.groups[this.groups.length-1].firstRow = groupinfos_rows[0];
					this.groups[this.groups.length-1].secondRow = (groupinfos_rows[1]!="")?groupinfos_rows[1]:this.groups[this.groups.length-1].pl.Count+(this.groups[this.groups.length-1].pl.Count>1?" tracks":" track");
				} else {
					this.groups[this.groups.length-1].firstRow = this.groups[this.groups.length-1].artist
					this.groups[this.groups.length-1].secondRow = this.groups[this.groups.length-1].album;
				}

				this.totalTime += this.groups[this.groups.length-1].length;
				if(this.searched_track!=null && this.found_albumIdx>-1) {
					this.seek_track(this.searched_track, this.found_albumIdx);
					this.found_albumIdx=-1;
				} else if(!this.found_searched_track){
					scroll = scroll_ = 0;
				}
			}

			this.finishLoading = true;
			this.get_metrics_called	= false;
			this.firstInitialisation=false;
			if(properties.showheaderbar) g_headerbar.setDisplayedInfo();
			this.list = undefined;
			//console.log("get albums finished time:"+gTime_covers.Time);
		}
        this.rowsCount = Math.ceil(this.groups.length / this.totalColumns);
        g_scrollbar.setCursor(brw.totalRowsVis*brw.rowHeight, brw.rowHeight*brw.rowsCount, scroll);
        repaint_main1 = repaint_main2;
		this.dontFlashNowPlaying=false;
		this.searched_track=null;
		this.searched_track_rawpath = "";
    }
	this.refreshDates = function() {
		for(var i = 0;i < this.groups.length;i++){
			delete this.groups[i].dateWidth;
			delete this.groups[i].dateHeight;
			delete this.dateCircleBG;
			if(properties.extractYearFromDate) this.groups[i].year = this.groups[i].date.extract_year();
		}
	}
	this.getPlaybackPlaylist = function() {
		g_avoid_on_playlists_changed = true;
		var isPlaybackPlaylistFound = false;
		var total = plman.PlaylistCount;
		for (var i = 0; i < total; i++) {
			if(plman.GetPlaylistName(i) == globalProperties.playing_playlist) {
				var PlaybackPlaylistIndex = i;
				isPlaybackPlaylistFound = true;
				break;
			}
		}
		if(!isPlaybackPlaylistFound) {
			plman.CreatePlaylist(total, globalProperties.playing_playlist);
			// Move it to the top
			plman.MovePlaylist(total, 0);
			PlaybackPlaylistIndex = 0;
		}
		g_avoid_on_playlists_changed = false;
		return PlaybackPlaylistIndex;
	}
	this.getSelectionPlaylist = function() {
		g_avoid_on_playlists_changed = true;
		var isSelectionPlaylistFound = false;
		var total = plman.PlaylistCount;
		for (var i = 0; i < total; i++) {
			if(plman.GetPlaylistName(i) == globalProperties.selection_playlist) {
				var SelectionPlaylistIndex = i;
				isSelectionPlaylistFound = true;
				break;
			}
		}
		if(!isSelectionPlaylistFound) {
			plman.CreatePlaylist(total, globalProperties.selection_playlist);
			// Move it to the top
			plman.MovePlaylist(total, 0);
			SelectionPlaylistIndex = 0;
		}
		g_avoid_on_playlists_changed = false;
		return SelectionPlaylistIndex;
	}
	this.getWholeLibraryPlaylist = function() {
		g_avoid_on_playlists_changed = true;
		var isWholeLibraryPlaylistFound = false;
		var total = plman.PlaylistCount;
		for (var i = 0; i < total; i++) {
			if(plman.GetPlaylistName(i) == globalProperties.whole_library) {
				var WholeLibraryPlaylistIndex = i;
				isWholeLibraryPlaylistFound = true;
				break;
			}
		}
		if(!isWholeLibraryPlaylistFound) {
			plman.CreateAutoPlaylist(total, globalProperties.whole_library, "ALL ", "%artist% | %album% | $if(%album%,%date%,'9999') | %tracknumber% | %title%", 1);
			plman.MovePlaylist(total, 0);
			WholeLibraryPlaylistIndex = 0;
		}
		g_avoid_on_playlists_changed = false;
		return WholeLibraryPlaylistIndex;
	}
	this.setSourcePlaylist = function() {
		this.SourcePlaylistIdx = this.calculateSourcePlaylist();
	}
	this.calculateSourcePlaylist = function() {
		var new_SourcePlaylistIdx = -1;
		var old_g_avoid_on_playlists_changed = g_avoid_on_playlists_changed;
		g_avoid_on_playlists_changed = true;

		if((!properties.showInLibrary && !getRightPlaylistState()) || this.followActivePlaylist_temp){
			new_SourcePlaylistIdx = plman.ActivePlaylist;
			this.followActivePlaylist = (properties.followNowPlaying && !getRightPlaylistState());
			this.followActivePlaylist_temp = false;
		} else if(properties.showInLibrary && !libraryfilter_state.isActive()){
			var active_playlist_name = plman.GetPlaylistName(plman.ActivePlaylist);
			if(active_playlist_name==globalProperties.whole_library) {
				new_SourcePlaylistIdx = plman.ActivePlaylist;
				this.followActivePlaylist = true;
			} else if(active_playlist_name==globalProperties.playing_playlist) {
				new_SourcePlaylistIdx = this.getWholeLibraryPlaylist();
				this.followActivePlaylist = true;
			} else if(window.IsVisible){
				new_SourcePlaylistIdx = this.getSelectionPlaylist();
				this.followActivePlaylist = false;
			} else {
				new_SourcePlaylistIdx = this.getWholeLibraryPlaylist();
				this.followActivePlaylist = true;
			}
		} else if(properties.showInLibrary && libraryfilter_state.isActive()){
			new_SourcePlaylistIdx = this.getSelectionPlaylist();
			this.followActivePlaylist = false;
		}
		if (new_SourcePlaylistIdx<0 && properties.followActivePlaylist){
			this.followActivePlaylist = true;
		} else if(new_SourcePlaylistIdx<0 && properties.lockOnFullLibrary) {
			new_SourcePlaylistIdx = this.getWholeLibraryPlaylist();
			this.followActivePlaylist = false;
		} else if(new_SourcePlaylistIdx<0){
			new_SourcePlaylistIdx = plman.ActivePlaylist;
		}
		g_avoid_on_playlists_changed = old_g_avoid_on_playlists_changed;

		return new_SourcePlaylistIdx;
	}
	this.calculateSourcePlaylist_old = function() {
		var sourcePlaylistFound = false;
		g_avoid_on_playlists_changed = true;

		this.SourcePlaylistIdx = plman.ActivePlaylist;
		this.followActivePlaylist = true;

		g_avoid_on_playlists_changed = false;
		return this.SourcePlaylistIdx;
	}
	this.getSourcePlaylist = function() {
		return this.SourcePlaylistIdx;
	}
    this.populate = function(call_id, force_sorting, keep_showlist, playlistIdx) {
		force_sorting = typeof force_sorting !== 'undefined' ? force_sorting : false;
		keep_showlist = typeof keep_showlist !== 'undefined' ? keep_showlist : false;
		playlistIdx = typeof playlistIdx !== 'undefined' ? playlistIdx : -1;
		this.force_sorted = force_sorting;
		this.currentSorting = "";
		this.currently_sorted=false;
		this.activeIndexFirstClick=-1;
		this.activeTextIndex=-1;
		this.activeIndex=-1;
		this.dontRetractOnMouseUp=false;

		if(!globalProperties.loaded_covers2memory) g_image_cache.resetAll();

        if(playlistIdx<0) {
			this.SourcePlaylistIdx = this.calculateSourcePlaylist();
		} else {
			this.SourcePlaylistIdx = playlistIdx;
			this.followActivePlaylist = true;
		}
		if(keep_showlist && g_showlist.rows_.length>0 && g_showlist.idx>-1 && !FocusOnNowPlaying){
			var first_selected_row = g_showlist.getFirstSelectedRow();
			this.searched_track = first_selected_row.metadb;
		} else if((this.SourcePlaylistIdx==plman.PlayingPlaylist || FocusOnNowPlaying) && !this.searched_track){
			this.searched_track = fb.GetNowPlaying();
		}
		g_showlist.close();

		g_history.saveCurrent();

        this.list = plman.GetPlaylistItems(this.SourcePlaylistIdx);
		this.playlistName = plman.GetPlaylistName(this.SourcePlaylistIdx);
		this.playlistItemCount = this.list.Count;
		this.showFilterBox = properties.showFilterBox;
        // sort if custom sorting is present in window properties
		if((force_sorting || properties.TFsorting_default.length > 0) && !this.dont_sort_on_next_populate)
			 this.sortAccordingToProperties(force_sorting);
		console.log("--> populate GraphicBrowser sorted:"+this.currently_sorted+" call_id:"+call_id)
        this.get_albums();
		this.dont_sort_on_next_populate = false;
		this.previousPlaylistIdx = this.SourcePlaylistIdx;
		FocusOnNowPlaying = false;
    }
	this.sortAccordingToProperties = function(force_sorting) {
		if((properties.TFsorting!=properties.TFsorting_default && force_sorting) || properties.TFsorting_default==""){
			sort_order = properties.TFsorting.split("#");
			this.currentSorting = properties.TFsorting;
		} else {
			sort_order = properties.TFsorting_default.split("#");
			this.currentSorting = properties.TFsorting_default;
		}
		try{
			if(sort_order[1] != parseInt(sort_order[1], 10)) sort_order[1]=1;
		} catch (e){sort_order[1]=1}
		if(properties.SortDescending) sort_order[1]=sort_order[1]*-1
		try{
			this.list.OrderByFormat(fb.TitleFormat(sort_order[0]),sort_order[1]);
			this.currently_sorted=true;
		} catch(e) {this.currently_sorted=false;}
	}
    this.refresh_thumbnails = function () {
		this.coverMask = false;
		this.dateCircleBG = false;
		for(var i = 0;i < this.groups.length;i++){
			this.groups[i].cover_img_thumb=null;
			this.groups[i].mask_applied=false;
			this.groups[i].tid=-1;
			this.groups[i].thumb_created = false;
		}
	}
    this.refresh_shadows = function () {
		g_showlist.cover_shadow = null;
		this.cover_shadow = null;
		this.cover_shadow_hover = null;
	}
    this.refresh_one_image = function (albumIndex) {
		this.groups[albumIndex].cover_img=null;
		if(g_showlist.idx == albumIndex) g_showlist.showlist_img=null;
		this.groups[albumIndex].mask_applied=false;
		this.groups[albumIndex].thumb_created = false;
		this.groups[albumIndex].cover_img_thumb=null;
		this.groups[albumIndex].tid=-1;
		this.groups[albumIndex].load_requested = 0;
		g_image_cache.reset(this.groups[albumIndex].cachekey);
	}
    this.refresh_all_images = function () {
		this.coverMask = false;
		this.dateCircleBG = false;
		for(var i = 0;i < this.groups.length;i++){
			this.groups[i].cover_img=null;
			g_showlist.showlist_img=null;
			this.groups[i].thumb_created = false;
			this.groups[i].cover_img_thumb=null;
			this.groups[i].mask_applied=false;
			this.groups[i].tid=-1;
			this.groups[i].load_requested = 0;
		}
		brw.repaint();
	}
	this.freeMemory = function () {
		this.refresh_all_images();
	}
    this.GetAllFilteredTracks = function () {
		if(properties.filterBox_filter_tracks && g_filterbox.isActive){
			var playlist = new FbMetadbHandleList();
			for(var idx = 0;idx < this.groups.length;idx++){		
				for(var i = 0; i < brw.groups[idx].filtered_tr.length; i++) {
					playlist.Add(brw.groups[idx].pl[brw.groups[idx].filtered_tr[i]]);
				}
			}
			return playlist;
		}
		else return plman.GetPlaylistItems(brw.getSourcePlaylist());
	}	
	this.GetFilteredTracks = function(idx){
		if(properties.filterBox_filter_tracks && g_filterbox.isActive){
			var playlist = new FbMetadbHandleList();		
			for(var i = 0; i < brw.groups[idx].filtered_tr.length; i++) {
				playlist.Add(brw.groups[idx].pl[brw.groups[idx].filtered_tr[i]]);
			}
			return playlist;
		}
		else return brw.groups[idx].pl;
	}
	this.GetAlbumCover = function(idx){
		var img_thumb = null;
		var img_full = null;

		if (isImage(this.groups[idx].cover_img)) {
			img_thumb = FormatCover(this.groups[idx].cover_img, this.coverRealWith+(properties.CoverGridNoText?2:0), this.coverRealWith+(properties.CoverGridNoText?2:0), false, "GetAlbumCover1");
		} else {
			img_full = g_image_cache.hit(this.groups[idx].metadb, idx, false, this.groups[idx].cachekey, false);
			if (isImage(img_full)) {
				this.groups[idx].cover_img = img_full;
				img_thumb = FormatCover(this.groups[idx].cover_img, this.coverRealWith+(properties.CoverGridNoText?2:0), this.coverRealWith+(properties.CoverGridNoText?2:0), false, "GetAlbumCover2");
			}
		}
		this.groups[idx].cover_img_thumb = img_thumb;
	}
	this.SetAlbumCoverColorScheme = function(idx){
		if (isImage(this.groups[idx].cover_img_thumb)) {
			main_color = this.groups[idx].cover_img_thumb.GetColourScheme(1);

			var tmp_HSL_colour = RGB2HSL(main_color[0]);
			if(tmp_HSL_colour.L>30){
				var new_H = tmp_HSL_colour.H;
				var new_S = Math.min(85,tmp_HSL_colour.S);
				var new_L = Math.max(70,tmp_HSL_colour.L+(100-tmp_HSL_colour.L)/3);
				this.groups[idx].CoverMainColor = HSL2RGB(new_H, new_S, 40, "RGB");
			} else {
				this.groups[idx].CoverMainColor = main_color[0];
			}
		} else {
			this.groups[idx].CoverMainColor = colors.cover_hoverOverlay;
		}
	}
    this.DefineDateCircleBG = function(size,index){
		if(properties.showdateOverCover || properties.showDiscNbOverCover){
			var dateCircleBG = gdi.CreateImage(size, size);
			dg = dateCircleBG.GetGraphics();
			dg.SetSmoothingMode(2);
			dg.FillEllipse(-Math.round(size/3), -size+1+this.groups[index].dateHeight, Math.round(size*5/3), size, colors.cover_date_bg);
			dateCircleBG.ReleaseGraphics(dg);
			dateCircleBG.ApplyMask(this.coverMask);
			this.dateCircleBG = dateCircleBG;
		}
	}
    this.DefineCircleMask = function(size){
		var Mimg = gdi.CreateImage(size, size);
		gb = Mimg.GetGraphics();
		gb.FillSolidRect(0, 0, size, size, GetGrey(255));
		gb.SetSmoothingMode(2);
		gb.FillEllipse(1, 1, size-2, size-2, GetGrey(0));
		Mimg.ReleaseGraphics(gb);
		this.coverMask = Mimg;
	}
	this.FormatThumb = function(idx){
		//cover x = ax, y = coverTop
		if(this.groups[idx].thumb_created) return;
		var cover =  this.groups[idx].cover_img_thumb;
		if(!this.groups[idx].mask_applied && (properties.circleMode && !properties.CoverGridNoText)){
			if(!this.coverMask) this.DefineCircleMask(this.coverRealWith);
			width = cover.Width;
			height = cover.Height;
			coverMask = this.coverMask.Resize(width, height, 7);
			cover.ApplyMask(coverMask);
			this.groups[idx].mask_applied = true;
		}								
		var Thumb = gdi.CreateImage(this.coverRealWith+28, this.coverRealWith+28);
		gb = Thumb.GetGraphics();
			if(properties.showCoverShadow && properties.CoverShadowOpacity>0) {
				if(!this.cover_shadow || this.cover_shadow==null) this.cover_shadow = createCoverShadowStack(this.coverRealWith, this.coverRealWith, colors.cover_shadow,10, (properties.circleMode && !properties.CoverGridNoText));		
				gb.DrawImage(this.cover_shadow, 0, 0, this.coverRealWith+20, this.coverRealWith+20, 0, 0, this.cover_shadow.Width, this.cover_shadow.Height);
			}
			if(properties.CoverGridNoText)
				gb.DrawImage(cover, 8, 8, this.coverRealWith, this.coverRealWith, 1, 1, cover.Width-2, cover.Height-2);			
			else {
				gb.DrawImage(cover, 8, 8, this.coverRealWith, this.coverRealWith, 0, 0, cover.Width, cover.Height);	
				if(!properties.circleMode)
					gb.DrawRect(8, 8, this.coverRealWith-1, this.coverRealWith-1, 1.0, colors.cover_rectline);
				else
					gb.DrawEllipse(9, 9, this.coverRealWith-2, this.coverRealWith-2, 1.0, colors.cover_rectline);		
			}	


			//date drawing black
			var overlayTxt = "";
			if(properties.showDiscNbOverCover && this.groups[idx].discnb!="?") {
				if(this.groups[idx].discnb!="?") overlayTxt = this.groups[idx].discnb;
			}
			if(properties.showdateOverCover && this.groups[idx].date!="?") {
				if(properties.extractYearFromDate) overlayTxt += ((overlayTxt!="")?" - ":"")+this.groups[idx].year;
				else overlayTxt += ((overlayTxt!="")?" - ":"")+this.groups[idx].date;
			}
			if(overlayTxt!=""){
				try{
					if(typeof this.groups[idx].dateWidth == 'undefined') {
						var string_size = gb.MeasureString(overlayTxt, this.fontDate,8, 8,this.coverRealWith, this.coverRealWith);
						this.groups[idx].dateWidth=string_size.Width+8;
						this.groups[idx].dateHeight=string_size.Height+2;
						if(this.groups[idx].dateWidth>this.coverRealWith) this.groups[idx].dateWidth=this.coverRealWith;
					}
				} catch(e){}
				if(properties.circleMode && !properties.CoverGridNoText) {
					if(!this.dateCircleBG) this.DefineDateCircleBG(this.coverRealWith,idx); 
					gb.DrawImage(this.dateCircleBG,8,8, this.dateCircleBG.Width, this.dateCircleBG.Height, 0, 0, this.dateCircleBG.Width, this.dateCircleBG.Height);
					gb.SetTextRenderingHint(5);
					gb.DrawString(overlayTxt,  this.fontDate,  colors.cover_date_txt, 12+Math.round((this.coverRealWith-this.groups[idx].dateWidth)/2), 10, this.coverRealWith, this.groups[idx].dateHeight,  0x00004000)
				}
				else {
					gb.FillSolidRect(8, 8, this.groups[idx].dateWidth, this.groups[idx].dateHeight, colors.cover_date_bg);
					gb.SetTextRenderingHint(5);
					gb.DrawString(overlayTxt, this.fontDate, colors.cover_date_txt, 12, 9, this.groups[idx].dateWidth, this.groups[idx].dateHeight, 0x00004000);
				}
			}							
		Thumb.ReleaseGraphics(gb);
		this.groups[idx].cover_img_thumb = Thumb;
		this.groups[idx].thumb_created = true;
		
	}
    this.draw = function(gr) {
		//gTime_draw = fb.CreateProfiler();
		//gTime_draw.Reset();	
        if(repaint_main || repaint_f || !repaintforced){
            repaint_main = false;
            repaint_f = false;
            repaintforced = false;
            gr.SetTextRenderingHint(globalProperties.TextRendering);

            var rowPosition = 0;
            var ax, ay, by, rowStart, row, coverTop;
            var aw = this.coverRealWith;
			var awhalf = this.coverHalfWidth;
            var firstalbum_x = this.x + this.marginLR + Math.floor((this.thumbnailWidth-this.coverRealWith)/2);
            var firstalbum_y = Math.floor(this.y + this.marginTop - scroll_);

			//Force showlist if there is only one group
			if(this.groups_draw.length==1 && g_showlist.idx<0 && properties.expandInPlace) {
				g_showlist.calcHeight(this.groups[this.groups_draw[0]].pl, 0, 0, true, false);
				g_showlist.reset(this.groups_draw[0], 0);
			}
            if(this.groups_draw.length <= this.totalRowsVis*this.totalColumns) {
                var start_ = 0;
                var end_ = this.groups_draw.length;
            } else {
				if(g_showlist.idx>-1 && scroll_ > g_showlist.y+g_showlist.h){
					var start_ = Math.round((scroll_ - g_showlist.h)/this.rowHeight - 0.6) * this.totalColumns;
				} else {
					var start_ = Math.round(scroll_/this.rowHeight - 0.6) * this.totalColumns;
				}
                var end_ = Math.round((scroll_ + wh)/this.rowHeight) * this.totalColumns;
				//if(!properties.showheaderbar)
					end_ = end_ + this.totalColumns;
                if(this.groups_draw.length < end_) end_ = this.groups_draw.length;
				if(start_ < 0) start_ = 0;
            }

            // stamps
            if(g_showlist.idx > -1) { // expand showList
                g_showlist.delta = g_showlist.nbRows;
                rowStart = Math.floor(start_/this.totalColumns);
                if(rowStart > g_showlist.rowIdx + 1) start_ -= this.totalColumns*Math.floor(g_showlist.delta);
                if(start_ < 0) start_ = 0;
                g_showlist.delta_ = Math.ceil((g_showlist.delta_ < g_showlist.delta*this.rowHeight) ? g_showlist.delta_ + (g_showlist.delta*this.rowHeight - g_showlist.delta_) * (1-properties.smooth_expand_value) : g_showlist.delta*this.rowHeight);

            } else { // collapse showList
                g_showlist.delta_ = Math.ceil((g_showlist.delta_ > 5) ? g_showlist.delta_ - (g_showlist.delta_ * (1-properties.smooth_expand_value)) : 0);
                if(g_showlist.delta_ == 0) {
                    g_showlist.delta = 0;
                    g_showlist.rowIdx = -1;
                }
            }
			if(!this.get_metrics_called)
				this.get_metrics(gr);

            g_end = end_;

			//Show now playing animation
			if(properties.animateShowNowPlaying && cNowPlaying.flashEnable && this.isPlayingIdx>-1) {
				if(this.ellipse_size==0){
					this.ellipse_size = this.coverRealWith;
				} else this.ellipse_size+=4*(cNowPlaying.flashCover?-1:1);
				var row = Math.floor(this.isPlayingIdx/this.totalColumns);
				var column = ((this.isPlayingIdx % this.totalColumns)) * this.thumbnailWidth;

				ax = firstalbum_x + column;
				ay = firstalbum_y + (row * this.rowHeight);
				coverTop = ay + this.CoverMarginTop;

				gr.FillEllipse(ax+1-Math.round((this.ellipse_size-this.coverRealWith)/2), coverTop+1-Math.round((this.ellipse_size-this.coverRealWith)/2), this.ellipse_size-2, this.ellipse_size-2, colors.nowplaying_animation_circle);
				//else gr.FillSolidRect(ax+1-(this.ellipse_size-this.coverRealWith)/2, coverTop+1-(this.ellipse_size-this.coverRealWith)/2, this.ellipse_size-2, this.ellipse_size-2, colors.nowplaying_animation_circle);
			}

            for(var i = start_;i < end_;i++){
				row = Math.floor(i/this.totalColumns);
				loop_id = this.groups_draw[i];
				ax = firstalbum_x + (rowPosition * this.thumbnailWidth);
				ay = firstalbum_y + (row * this.rowHeight);

				if(g_showlist.delta_ > 0) {
					if(row > g_showlist.rowIdx) {
						ay = ay + g_showlist.delta_;
					}
				}

                // get cover
				if(this.groups[loop_id].cover_img_thumb==null) {
					this.GetAlbumCover(loop_id);
				}
				
				if(ay >= (0 - this.rowHeight) && ay < this.y + this.h) {
					// Calcs
					coverTop = ay + this.CoverMarginTop;
					this.groups[loop_id].x = ax;
					this.groups[loop_id].y = coverTop;
					// cover
					if(this.groups[loop_id].cover_img_thumb!=null && typeof this.groups[loop_id].cover_img_thumb != "string") {
						
						this.FormatThumb(loop_id); 
						gr.DrawImage(this.groups[loop_id].cover_img_thumb, ax-8, coverTop-8, this.coverRealWith+28, this.coverRealWith+28, 0, 0,this.groups[loop_id].cover_img_thumb.Width, this.groups[loop_id].cover_img_thumb.Height);
						if(properties.CoverGridNoText){
							this.groups[loop_id].text_y = coverTop;
							this.groups[loop_id].showToolTip = true;
						}

						if((!properties.expandInPlace || this.groups_draw.length==1) && ((i == this.activeIndex && this.activeRow>-1) || i==this.album_Rclicked_index)) {
							if(!(properties.circleMode && !properties.CoverGridNoText)){
								gr.FillGradRect(ax, coverTop, this.coverRealWith, this.coverRealWith, 91, colors.covergrad_hoverOverlay, GetGrey(0,0), 0);
								gr.DrawImage(cover.btn_play, ax + awhalf-20, coverTop+awhalf-20, 41, 41, 0, 0, 41, 41);
							} else {
								gr.SetSmoothingMode(2);
								gr.FillEllipse(ax, coverTop, this.coverRealWith, this.coverRealWith, colors.cover_ellipse_hover);
								gr.SetSmoothingMode(0);
								gr.DrawImage(cover.btn_play, ax + awhalf-20, coverTop+awhalf-20, 41, 41, 0, 0, 41, 41);
							}
							if((i == this.activeIndex && this.activeRow>-1) && !(g_cursor.getActiveZone()=="cover"+i)){
								g_cursor.setCursor(IDC_HAND,"cover"+i);
							}
						}
						else if(((i == this.activeIndex && this.activeRow>-1) || i==this.album_Rclicked_index)) {
							if(!(g_cursor.getActiveZone()=="cover"+i)){
								g_cursor.setCursor(IDC_HAND,"cover"+i);
							}
							if(!(properties.circleMode && !properties.CoverGridNoText)){
								gr.FillGradRect(ax, coverTop, this.coverRealWith, this.coverRealWith, 91, colors.covergrad_hoverOverlay, GetGrey(0,0), 0);
								//gr.FillGradRect(ax, coverTop, this.coverRealWith, this.coverRealWith, 91, GetGrey(0,0), this.groups[loop_id].CoverMainColor, 1);
							} else {
								gr.SetSmoothingMode(2);
								gr.FillEllipse(ax, coverTop, this.coverRealWith-1, this.coverRealWith-1, colors.cover_hoverOverlay);
								//gr.FillEllipse(ax, coverTop, this.coverRealWith, this.coverRealWith, setAlpha(this.groups[loop_id].CoverMainColor,150));
								gr.SetSmoothingMode(0);
							}

							if(i == g_showlist.idx)
								gr.DrawImage(cover.retract_img, Math.round(ax + awhalf-cover.extend_img.Width/2), Math.round(coverTop+awhalf-cover.extend_img.Height/2), cover.extend_img.Width, cover.extend_img.Height, 0, 0, cover.extend_img.Width, cover.extend_img.Height);
							else
								gr.DrawImage(cover.extend_img, Math.round(ax + awhalf-cover.extend_img.Width/2), Math.round(coverTop+awhalf-cover.extend_img.Height/2), cover.extend_img.Width, cover.extend_img.Height, 0, 0, cover.extend_img.Width, cover.extend_img.Height);
						} else if(this.activeIndex<0 && g_cursor.getActiveZone()=="cover"+i) {
							g_cursor.setCursor(IDC_ARROW,25);
						}

					} else if (this.groups[loop_id].cover_img_thumb=="no_cover") {
						gr.DrawImage(globalProperties.nocover_img, ax, coverTop, this.coverRealWith, this.coverRealWith, 0, 0, globalProperties.nocover_img.Width, globalProperties.nocover_img.Height);
						if(!(properties.circleMode && !properties.CoverGridNoText))
							gr.DrawRect(ax, coverTop, this.coverRealWith-1, this.coverRealWith-1, 1.0, colors.cover_nocover_rectline);
						else
							gr.DrawEllipse(ax+1, coverTop+1, this.coverRealWith-2, this.coverRealWith-2, 1.0, colors.cover_nocover_rectline);
					} else {
						if(!(properties.circleMode && !properties.CoverGridNoText))
							gr.DrawRect(ax, coverTop, this.coverRealWith-1, this.coverRealWith-1, 1.0, colors.cover_nocover_rectline);
						else
							gr.DrawEllipse(ax+1, coverTop+1, this.coverRealWith-2, this.coverRealWith-2, 1.0, colors.cover_nocover_rectline);
					}

					// text
					if(!properties.CoverGridNoText){
						try {
							this.groups[loop_id].text_y = coverTop + this.coverRealWith + 6;
							var space_between_lines = 2;
							this.groups[loop_id].showToolTip = ( (this.groups[loop_id].firstRowLength > this.coverRealWith) || (this.groups[loop_id].secondRowLength > this.coverRealWith) )

							if(this.groups[loop_id].text_y+this.firstRowHeight<g_headerbar.h || this.groups[loop_id].text_y>g_headerbar.h)
								gr.GdiDrawText(this.groups[loop_id].firstRow, browserFonts.plus2, colors.normal_txt, ax, this.groups[loop_id].text_y, this.coverRealWith, 50+browserFontSize, ((properties.centerText | properties.circleMode)?DT_CENTER:DT_LEFT) | DT_TOP | DT_END_ELLIPSIS | DT_NOPREFIX);

							if(this.groups[loop_id].text_y + this.firstRowHeight + space_between_lines + this.secondRowHeight<g_headerbar.h || this.groups[loop_id].text_y>g_headerbar.h)
								gr.GdiDrawText(this.groups[loop_id].secondRow, browserFonts.italic, colors.faded_txt, ax, this.groups[loop_id].text_y + this.firstRowHeight + space_between_lines, this.coverRealWith, 50+browserFontSize, ((properties.centerText | properties.circleMode)?DT_CENTER:DT_LEFT) | DT_TOP | DT_END_ELLIPSIS | DT_NOPREFIX);

							if(typeof this.groups[loop_id].firstRowLength == 'undefined') this.groups[loop_id].firstRowLength = gr.CalcTextWidth(this.groups[loop_id].firstRow,browserFonts.plus2);
							if(typeof this.groups[loop_id].secondRowLength == 'undefined') this.groups[loop_id].secondRowLength = gr.CalcTextWidth(this.groups[loop_id].secondRow,browserFonts.normal);
						} catch(e) {}
					}
				}
				if(rowPosition == this.totalColumns - 1) {
					rowPosition = 0;
				} else {
					rowPosition++;
				}

            }

            // draw tracks of expanded album
            g_showlist.draw(gr);

            // draw header
			if(properties.showheaderbar) {
				g_headerbar.draw(gr);
				// inputBox
				if(this.showFilterBox && g_filterbox.inputbox.visible) {
					g_filterbox.draw(gr, g_headerbar.mainTxtX,cFilterBox.y);
				}
			}

            // panel playlist
            if(properties.DragToPlaylist) {
                if(g_plmanager.isOpened) g_plmanager.draw(gr);
            }

            if(this.groups_draw.length == 0) { // library empty
                var px = 0;
                var py = this.y + Math.floor(this.h / 2);
                var lineWidth = 250;
                if(this.firstInitialisation) {
                    var text1 = "Loading...";
                    var text2 = "Library browser";
                } else {
                    var playlistname = plman.GetPlaylistName(this.SourcePlaylistIdx);
                    if(LibraryItems_counter < 1) {
                        var text1 = "No music found.";
                        var text2 = "Click here to configure the Media Library.";
                    } else {
                        var text1 = playlistname + " :";
                        if(playlistname == globalProperties.selection_playlist || playlistname == globalProperties.playing_playlist) {
                            lineWidth = 300;
                            var text2 = "Nothing to show.";
                        } else {
                            var text2 = "This playlist is empty.";
                        }
                    }
                }
                if(browserEmptyText.title !== text1) {
                    browserEmptyText.title = text1;
                    browserEmptyText.titleHeight = Math.max(1, Math.ceil(gr.CalcTextHeight(text1, browserFonts.plus10)));
                }
                if(browserEmptyText.subtitle !== text2) {
                    browserEmptyText.subtitle = text2;
                    browserEmptyText.subtitleHeight = Math.max(1, Math.ceil(gr.CalcTextHeight(text2, browserFonts.italicplus2)));
                }
                var titleY = Math.min(py - 80, py - 46 - browserEmptyText.titleHeight);
                gr.GdiDrawText(text1, browserFonts.plus10, colors.normal_txt, px, titleY, this.w, Math.max(35, browserEmptyText.titleHeight), DT_CENTER | DT_TOP | DT_CALCRECT | DT_END_ELLIPSIS | DT_NOPREFIX);
                gr.FillSolidRect(Math.round(this.w / 2) - lineWidth / 2, py - 46, lineWidth, 1, colors.border);
                gr.GdiDrawText(text2, browserFonts.italicplus2, colors.faded_txt, px, py - 38, this.w, Math.max(20, browserEmptyText.subtitleHeight), DT_CENTER | DT_TOP | DT_CALCRECT | DT_END_ELLIPSIS | DT_NOPREFIX);
            }

        }
		//console.log("draw albums finished time:"+gTime_draw.Time);		
    }
	this.stopResizing = function() {
		if(this.resize_click || this.resize_drag) {
			this.resize_click = false;
			this.resize_drag = false;
			this.resize_bt.checkstate("up", g_cursor.x, g_cursor.y);
			this.resize_bt.repaint();
		}
	}
	this.stopDragging = function(x,y) {
		if(g_dragA) {
			g_dragA_idx = -1;
			g_dragA = false;
			g_drag_timer = true;
			//if(g_plmanager.isOpened) g_plmanager.close();
		}
		if(g_dragR) {
			g_dragR = false;
			g_drag_timer = true;
			rowSelection = null;
			//if(g_plmanager.isOpened) g_plmanager.close();
		}
		if(this.resize_click || this.resize_drag) {
			this.resize_click = false;
			this.resize_drag = false;
			this.resize_bt.checkstate("up", g_cursor.x, g_cursor.y);
			this.resize_bt.repaint();
		}
		this.dragEnable=false;
		g_dragC = false;
		this.setActiveRow(x,y);
	}
	this.playGroup = function(group_id){
		
		if(group_id > -1 && !this.avoidDlbePlay){
			plman.FlushPlaybackQueue();
			var PlaybackPlaylist = this.getPlaybackPlaylist();
			if(!getRightPlaylistState() || this.SourcePlaylistIdx==plman.PlayingPlaylist){
				if(!this.followActivePlaylist){
					plman.ActivePlaylist = this.SourcePlaylistIdx;
				}
				plman.ActivePlaylist = this.SourcePlaylistIdx;
				plman.PlayingPlaylist = this.SourcePlaylistIdx;
				plman.SetPlaylistFocusItemByHandle(plman.ActivePlaylist, this.groups[this.groups_draw[group_id]].pl[0]);
				if(fb.IsPaused) fb.Stop();
				plman.FlushPlaybackQueue();
				fb.RunContextCommandWithMetadb("Add to playback queue", this.groups[this.groups_draw[group_id]].pl[0]);
				fb.Play();
			} else {
				plman.ClearPlaylist(PlaybackPlaylist);
				plman.InsertPlaylistItems(PlaybackPlaylist, 0, this.GetFilteredTracks(group_id));
				plman.PlayingPlaylist = PlaybackPlaylist;
				plman.ExecutePlaylistDefaultAction(PlaybackPlaylist,0);
				fb.Stop();fb.Play();
			}
			this.avoidDlbePlay = true;
			timers.showItem = setTimeout(function(brw){
				brw.avoidDlbePlay = false;
				clearTimeout(timers.showItem);
				timers.showItem=false;
			}, 300, this);
		}		
	}
    this.on_mouse = function(event, x, y) {
        this.ishover = (x >= this.x && x <= this.x + this.w && y >= this.y && y <= this.y + this.h);

        switch(event) {
            case "lbtn_down":
                this.album_Rclicked_index = -1;
                if(this.resize_bt.checkstate("hover", x, y)) {
                    this.resize_click = true;
                    this.resize_sourceX = x;
                    this.resize_sourceY = y;
					this.resize_bt.checkstate("down", g_cursor.x, g_cursor.y);
					this.moveResizeBtn(x,y);
                    this.repaint();
                    return;
                } else {
                    this.resize_click = false;
                }

                if(this.ishover && this.rowsCount == 0 && LibraryItems_counter==0) {
                    fb.RunMainMenuCommand("Library/Configure");
                } else {
					this.sourceX = x;
					this.sourceY = y;
					this.dragEnable = true;
                    if(this.ishover && this.activeIndex > -1 && Math.abs(scroll - scroll_) < 2) {
                        this.clicked = true;
                        this.clicked_id = this.activeIndex;
                    } else {
                        this.clicked = false;
                        this.clicked_id = -1;
                    }
                }
                break;
            case "lbtn_up":
                if(this.resize_click || this.resize_drag) {
					this.resize_bt.checkstate("up", g_cursor.x, g_cursor.y);
                    this.resize_click = false;
                    this.resize_drag = false;
                    this.resize_bt.repaint();
                }
                g_dragC = false;

                this.clicked = false;
                if((g_dragA || g_dragR) && properties.DragToPlaylist) {
                    len = g_plmanager.playlists.length;
                    for(var i = 0; i < len ; i++) {
                        if(g_plmanager.playlists[i].type==2) {
                            g_plmanager.playlists[i].checkstate("up", x, y, i);
                        }
                    }
					g_plmanager.checkstate("up", x, y);
					if(g_dragA || g_dragR) this.stopDragging(x, y);
                    this.repaint();
                }
				else if(this.activeIndexFirstClick > -1 && (!properties.expandInPlace || this.groups_draw.length==1) && !this.avoidDlbePlay){
					this.dontRetractOnMouseUp = true;
					this.on_mouse("lbtn_dblclk", x, y);
					this.avoidDlbePlay = true;
				}
                break;
            case "lbtn_dblclk":
                this.playGroup(this.activeIndexFirstClick);
                break;
            case "mbtn_down":
                if(this.activeIndex > -1){
					fb.RunContextCommandWithMetadb("Properties",this.groups[this.groups_draw[this.activeIndex]].pl);
                }
                break;
            case "move":
				this.setActiveRow(x,y);
                this.resize_bt.checkstate("move", x, y);
                this.album_Rclicked_index = -1;
                if(this.resize_click) {
                    this.resize_drag = true;
                    g_dragC = true;
					this.moveResizeBtn(x,y);
                    return;
                }
				if(properties.showToolTip && !(g_dragA || g_dragR || g_scrollbar.cursorDrag)){
					if((this.TooltipAlbum!=this.activeIndex || (this.activeIndex>-1 && this.groups[this.groups_draw[this.activeIndex]].text_y > y)) && this.TooltipAlbum > -1) {
						this.TooltipAlbum = -1;
						g_tooltip.Deactivate();
					}
					if(this.activeTextIndex>-1 && this.TooltipAlbum!=this.activeTextIndex && this.groups[this.groups_draw[this.activeTextIndex]].showToolTip && this.groups[this.groups_draw[this.activeTextIndex]].text_y < y){
							this.TooltipAlbum=this.activeTextIndex;
							new_tooltip_text=this.groups[this.groups_draw[this.activeTextIndex]].firstRow+'\n'+this.groups[this.groups_draw[this.activeTextIndex]].secondRow;
							g_tooltip.ActivateDelay(new_tooltip_text, x+10, y+20, globalProperties.tooltip_delay,1000);
					} else if(properties.CoverGridNoText && this.activeIndex>-1 && this.TooltipAlbum!=this.activeIndex && this.groups[this.groups_draw[this.activeIndex]].showToolTip && this.groups[this.groups_draw[this.activeIndex]].text_y < y){
							this.TooltipAlbum=this.activeIndex;
							new_tooltip_text=this.groups[this.groups_draw[this.activeIndex]].firstRow+'\n'+this.groups[this.groups_draw[this.activeIndex]].secondRow;
							g_tooltip.ActivateDelay(new_tooltip_text, x+10, y+20, globalProperties.tooltip_delay,1000);
					}
				}
                if(properties.DragToPlaylist && !g_dragA && this.clicked && brw.dragEnable && (Math.abs(x - this.sourceX) > 10 || Math.abs(y - this.sourceY) > 10) && this.finishLoading) {
                    g_dragA = true;
					g_tooltip.Deactivate();
                    g_dragA_idx = this.clicked_id;
                    g_plmanager.isOpened = true;
                    g_plmanager.setPlaylistList();
                    if(this.sourceX > this.x + Math.round(this.w/2)) {
                        g_plmanager.side = "right";
                    } else {
                        g_plmanager.side = "right";
                    }
                    g_drag_timer = true;

                    len = g_plmanager.playlists.length;
                    for(var i = 0; i < len ; i++) {
                        if(g_plmanager.playlists[i].type==2) {
                            g_plmanager.playlists[i].checkstate("move", x, y, i);
                        }
                    }
                    this.repaint();
                }
				if(properties.showheaderbar && ((y>0 && y<this.headerBarHeight) || g_headerbar.tooltipActivated)) {
					g_headerbar.on_mouse("move", x, y);
					this.headerbar_hover = true;
				} else if(this.headerbar_hover){
					g_headerbar.on_mouse("leave", x, y);
					this.headerbar_hover = false;
				}
                break;
            case "leave":
                this.activeIndex = -1;
				this.activeTextIndex = -1;
				this.activeRow = -1;
				this.repaint();
				if(properties.showToolTip) {
					brw.TooltipRow = -1;
					brw.TooltipAlbum = -1;
					g_tooltip.Deactivate();
				}
				g_headerbar.on_mouse("leave", x, y);
                break;
        }
    }
    this.setActiveRow = function(x,y){
        if(!g_dragA && !g_dragR && !g_dragC) {
            var coverTop = Math.floor(this.y + this.marginTop - scroll_) + this.CoverMarginTop;
            if(g_showlist.idx > -1) {
                if(y > g_showlist.y) {
                    if(y < g_showlist.y + g_showlist.h + this.CoverMarginTop) {
                        this.activeRow = -10;
                    } else {
                        this.activeRow = Math.floor((y - coverTop - g_showlist.h) / this.rowHeight);
						if(this.activeRow*this.rowHeight + (g_showlist.h/2)-scroll_<g_showlist.y) {
							this.activeRow = -10;
						}
                    }
                } else {
                    this.activeRow = Math.floor((y - coverTop) / this.rowHeight);
                }
            } else {
                this.activeRow = Math.floor((y - coverTop) / this.rowHeight);
            }

            if(y >= this.y && y < this.y + this.h && x >= this.x && x < this.x + this.w - g_scrollbar.w && this.activeRow >= 0) {
				if(properties.veryTighCoverActiveZone){
					this.activeColumn = x < this.x + this.marginLR ? 0 : Math.floor((x - this.x - this.marginLR) / this.thumbnailWidth);
					var coverLeft = this.x + this.marginLR + Math.floor((this.thumbnailWidth - this.coverRealWith) / 2) + this.activeColumn * this.thumbnailWidth;
					if(x < coverLeft || x >= coverLeft + this.coverRealWith) {
						this.activeColumn = 0;
						this.activeIndex = -1;
						this.activeTextIndex = -1;
					} else {
						this.activeIndex = (this.activeRow * this.totalColumns) + this.activeColumn;
						this.activeIndex = this.activeColumn >= this.totalColumns || this.activeIndex > this.groups_draw.length - 1 ? -1 : this.activeIndex;
						if(y - coverTop - this.activeRow * this.rowHeight - ((y > g_showlist.y)?g_showlist.h:0) >= this.coverRealWith){
							this.activeTextIndex = this.activeIndex;
							this.activeIndex = -1;
							this.activeColumn = 0;
						}
					}
				} else {
					if(x < this.x + this.marginLR) this.activeColumn=0;
					else this.activeColumn = Math.floor((x - this.x - this.marginLR) / this.thumbnailWidth);
					this.activeIndex = (this.activeRow * this.totalColumns) + this.activeColumn;
					this.activeIndex = this.activeColumn >= this.totalColumns || this.activeIndex > this.groups_draw.length - 1 ? -1 : this.activeIndex;
					if(y - coverTop - this.activeRow * this.rowHeight - ((y > g_showlist.y)?g_showlist.h:0) >= this.coverRealWith){
						this.activeTextIndex = this.activeIndex;
					} else this.activeTextIndex = -1;
				}
            } else {
                this.activeIndex = -1;
				this.activeTextIndex = -1;
            }
        }
	}
	this.resetTimer = function(){
		if(this.g_time) {
			window.ClearInterval(this.g_time);
			this.g_time = false;
		};
	}
	this.startTimer = function(){
		this.resetTimer();
		try {
			this.timerStartTime = Date.now();
		} catch(e){}
		brw.timerCounter = 0;
		this.g_time = setInterval(function() {
			brw.timerCounter++;
			//Restart if the animation is desyncronised
			try{
				if(Math.abs(brw.timerStartTime+brw.timerCounter*globalProperties.refreshRate-Date.now())>500){
					brw.startTimer();
				}
			}catch(e){}
			brw.timerScript();
		}, globalProperties.refreshRate);
	}
    this.timerScript = function() {

		if(randomStartTime>0 && Date.now()-10000>randomStartTime){
			window.NotifyOthers("Randomsetfocus", false);
			randomStartTime=0;
		}

        if(!window.IsVisible) return;

        var repaint_1 = false,
			repaint_2 = false;
		var repaint_x = 0,
			repaint_y = 0,
			repaint_x_end = 0,
			repaint_y_end = 0;

        if(cNowPlaying.flashEnable) {
            cNowPlaying.flashescounter++;
            if(cNowPlaying.flashescounter%5 == 0 && cNowPlaying.flashescounter <= cNowPlaying.flashescountermax && cNowPlaying.flashescounter>0) {
                cNowPlaying.flash = !cNowPlaying.flash;
				if(cNowPlaying.flashescounter%(cNowPlaying.flashescountermax/4) == 0) cNowPlaying.flashCover = !cNowPlaying.flashCover;
            }
            if(cNowPlaying.flashescounter > cNowPlaying.flashescountermax) {
                this.stopFlashNowPlaying();
            }
            repaint_1 = true;
        }

        if(g_drag_timer && properties.DragToPlaylist) {
            if(g_dragA || g_dragR) {
                g_plmanager.delta += g_plmanager.scrollStep;
				if(g_plmanager.delta < Math.round(g_plmanager.w/3)){
					g_plmanager.delta = Math.round(g_plmanager.w/3)
				}
                if(g_plmanager.delta > g_plmanager.w) {
                    g_plmanager.delta = g_plmanager.w;
                    g_drag_timer = false;
                }
            } else {
                g_plmanager.delta -= g_plmanager.scrollStep;
                if(g_plmanager.delta < Math.round(g_plmanager.w/3)) {
                    g_plmanager.delta = 0;
                    g_drag_timer = false;
                    g_plmanager.isOpened = false;
                }
            }
            repaint_1 = true;
        }

        if(g_dragup_timer && properties.DragToPlaylist) {
            g_dragup_flashescounter++;
            if(g_dragup_flashescounter%5 == 0 && g_dragup_flashescounter <= 25) {
                g_dragup_flash = !g_dragup_flash;
            }
            if(g_dragup_flash && g_dragup_flashescounter > 25) {
                g_dragup_flash = false;
            }
            if(g_dragup_flashescounter > 40) {
                g_flash_idx = -1;
                g_drag_timer = true;
            }
            repaint_1 = true;
        }

		// showList Drag scrollBar
		if(g_showlist.hscr_cursor_width/2<20) var x_hover_cursor_fix = 0;
		else var x_hover_cursor_fix = 20;
		if(g_showlist.idx>-1 && g_showlist.drag_showlist_hscrollbar && g_showlist.drag_x!=g_showlist.drag_old_x && !(g_showlist.drag_x<=g_showlist.hscr_x+x_hover_cursor_fix && g_showlist.columnsOffset==0) && !(g_showlist.drag_x>g_showlist.hscr_x+g_showlist.hscr_cursor_width-x_hover_cursor_fix && g_showlist.columnsOffset == g_showlist.totalCols-g_showlist.totalColsVis)){
			g_showlist.drag_old_x = g_showlist.drag_x;
			if(g_showlist.drag_x-g_showlist.drag_start_x>Math.round((g_showlist.hscr_step_width)*2/3)){
				g_showlist.setColumnsOffset(g_showlist.columnsOffset + Math.round((g_showlist.drag_x - g_showlist.drag_start_x)/g_showlist.hscr_step_width));
				if (g_showlist.columnsOffset > g_showlist.totalCols-g_showlist.totalColsVis) g_showlist.setColumnsOffset(g_showlist.totalCols-g_showlist.totalColsVis);
				g_showlist.drag_start_x = g_showlist.drag_x
			} else if((g_showlist.drag_x-g_showlist.drag_start_x)*-1 > Math.round((g_showlist.hscr_step_width)*2/3)){
				g_showlist.setColumnsOffset(g_showlist.columnsOffset + Math.round((g_showlist.drag_x - g_showlist.drag_start_x)/g_showlist.hscr_step_width));
				if(g_showlist.columnsOffset<0) g_showlist.setColumnsOffset(0);
				g_showlist.drag_start_x = g_showlist.drag_x;
			}
			repaint_1 = true;
		}
		if((g_dragA || g_dragR) && (g_cursor.x!=drag_x || g_cursor.y!=drag_y)) {
			drag_x = g_cursor.x;
			drag_y = g_cursor.y;
			repaint_1 = true;
		}

        if(repaint_main1 == repaint_main2){
            repaint_main2 = !repaint_main1;
            repaint_1 = true;
        }

        if(Math.abs(scroll - scroll_) >= 5){
			if(brw.finishLoading) scroll = g_scrollbar.check_scroll(scroll);
			scroll_ += (scroll - scroll_) * (properties.smooth_scroll_value);
            isScrolling = true;
            repaint_1 = true;
        } else {
            if(scroll_ != scroll) {
				scroll = g_scrollbar.check_scroll(scroll);
                scroll_ = scroll; // force to scroll_ value to fixe the 5.5 stop value for expanding album action
                repaint_1 = true;
				brw.setActiveRow(g_cursor.x,g_cursor.y);
            }
            if(g_showlist.delta_ > 0 && g_showlist.delta_ < g_showlist.delta * brw.rowHeight) {
                repaint_1 = true;
            } else {
                isScrolling = false;
            }
        }

		if(brw.activeIndex != brw.activeIndexSaved) {
			try{
				repaintIndexSaved = (brw.activeIndexSaved>=0)?brw.activeIndexSaved:brw.activeIndex;
				repaintIndex = (brw.activeIndex>=0)?brw.activeIndex:brw.activeIndexSaved;

				if(repaintIndex>=0){
					active_x_saved = brw.groups[brw.groups_draw[repaintIndexSaved]].x-8;
					active_x = brw.groups[brw.groups_draw[repaintIndex]].x-8;
					if(active_x > active_x_saved) {
						repaint_x = active_x_saved;
						repaint_x_end = active_x + brw.coverRealWith;
					} else {
						repaint_x = active_x;
						repaint_x_end = active_x_saved + brw.coverRealWith;
					}
					active_y_saved = brw.groups[brw.groups_draw[repaintIndexSaved]].y-8;
					active_y = brw.groups[brw.groups_draw[repaintIndex]].y-8;
					if(active_y > active_y_saved) {
						repaint_y = active_y_saved;
						repaint_y_end = active_y + brw.coverRealWith;
					} else {
						repaint_y = active_y;
						repaint_y_end = active_y_saved + brw.coverRealWith;
					}
					brw.RepaintRect(repaint_x, repaint_y, repaint_x_end-repaint_x+20, repaint_y_end-repaint_y+20);
				} else repaint_1 = true;
			} catch(e){
				repaint_1 = true;
			}
			brw.activeIndexSaved = brw.activeIndex;
		}

		if(properties.showheaderbar && brw.finishLoading && properties.show_covers_progress && covers_loading_progress!=prev_covers_loading_progress) {
			repaint_1 = true;
			prev_covers_loading_progress = covers_loading_progress;
		}

        if(repaint_1 && brw.finishLoading){
            repaintforced = true;
            repaint_main = true;
			brw.repaint_rect = false;
            window.Repaint();
        } else if(brw.repaint_rect && brw.finishLoading){
			window.RepaintRect(brw.repaint_x, brw.repaint_y, brw.repaint_w, brw.repaint_h);
			brw.repaint_rect = false;
		}
    }

    this.setResizeButton = function (w,h) {
        var gb;
		this.thumbnailWidthMax = Math.min(((this.w - this.x - this.marginLR)/2/EoleScaling.getFactor()),globalProperties.thumbnailWidthMax);
        this.ResizeButton_off = gdi.CreateImage(w, h);
        gb = this.ResizeButton_off.GetGraphics();
			gb.FillSolidRect(0,Math.round(h/2)-1, w, 1, colors.faded_txt);
        this.ResizeButton_off.ReleaseGraphics(gb);

        this.ResizeButton_hover = gdi.CreateImage(w, h);
        gb = this.ResizeButton_hover.GetGraphics();
			gb.FillSolidRect(0,Math.round(h/2)-1, w, 1, colors.normal_txt);
        this.ResizeButton_hover.ReleaseGraphics(gb);

        if(typeof(this.resize_bt) == "undefined") {
            this.resize_bt = new button(this.ResizeButton_off, this.ResizeButton_hover, this.ResizeButton_hover,"resize_bt","Resize covers");
        } else {
            this.resize_bt.img[0] = this.ResizeButton_off;
            this.resize_bt.img[1] = this.ResizeButton_hover;
            this.resize_bt.img[2] = this.ResizeButton_hover;
        }
		this.resize_bt.w=w;
		this.resize_bt.h=h;
    }
	this.drawResizeButton = function (gr,x,y){
		 this.resize_bt.draw(gr,x,y,255);
		 resizeCursorPos=Math.round(this.resize_bt.w*(properties.thumbnailWidth-properties.thumbnailWidthMin)/(this.thumbnailWidthMax-properties.thumbnailWidthMin));
		 if(this.resize_bt.state==ButtonStates.hover || this.resize_bt.state==ButtonStates.down)
			gr.FillSolidRect(x+resizeCursorPos, y+Math.round(this.resize_bt.h/2)-6, 1, 10, colors.normal_txt);
		 else
			gr.FillSolidRect(x+resizeCursorPos, y+Math.round(this.resize_bt.h/2)-6, 1, 10, colors.faded_txt);
	}
	this.moveResizeBtn = function (x,y){
		var new_value = Math.max(x-this.resize_bt.x,0)/(this.resize_bt.w);
		this.thumbnailWidthMax = Math.min(((ww - this.x - this.marginLR)/2/EoleScaling.getFactor()),globalProperties.thumbnailWidthMax);
		properties.thumbnailWidth = Math.round((this.thumbnailWidthMax-properties.thumbnailWidthMin)*(new_value)+properties.thumbnailWidthMin);
		if(properties.thumbnailWidth>this.thumbnailWidthMax) properties.thumbnailWidth=this.thumbnailWidthMax;
		else if(properties.thumbnailWidth<properties.thumbnailWidthMin) properties.thumbnailWidth=properties.thumbnailWidthMin;
		window.SetProperty("COVER Width", properties.thumbnailWidth);
		this.refresh_thumbnails();
		this.refresh_shadows();
		this.refreshDates();
		on_size(window.Width, window.Height);
	}    
    this.setResizeButton(EoleScaling.scale(65),EoleScaling.scale(14));
	this.stopFlashNowPlaying = function (){
		cNowPlaying.flashEnable = false;
		cNowPlaying.flashescounter = 0;
		cNowPlaying.flash = false;
		this.ellipse_size = 0;
	}
	this.seek_track = function (metadb, albumIdx){
		var total_albums = this.groups_draw.length;
		var total_tracks = 0;

		if(typeof(albumIdx) == "undefined") {
			found = false;
			for(var a = 0; a < total_albums; a++) {
				total_tracks = this.groups[this.groups_draw[a]].pl.Count;
				for(var t = 0; t < total_tracks; t++) {
					found = this.groups[this.groups_draw[a]].pl[t].Compare(metadb);
					if(found) break;
				}
				if(found) break;
			}
		} else {a=albumIdx;found=true;}
		if(found) { // scroll to album and open showlist
			FocusOnNowPlaying = false;
			if(typeof this.groups[this.groups_draw[a]] !== "undefined" && this.groups[this.groups_draw[a]].pl) {
				// set size of new showList of the selected album
				var playlist = this.groups[this.groups_draw[a]].pl;
				g_showlist.calcHeight(playlist, a);
				// check in which column is the track seeked if multi columns layout
				if(g_showlist.totalCols > g_showlist.totalColsVis) {
					for(var c=0; c < g_showlist.columns.length; c++) {
						for(var r=0; r < g_showlist.columns[c].rows.length; r++) {
							found = g_showlist.columns[c].rows[r].metadb.Compare(metadb);
							if(found) break;
						}
						if(found) break;
					}
					if(found) {
						g_showlist.setColumnsOffset(c < g_showlist.totalColsVis ? 0 : c - g_showlist.totalColsVis + 1);
					}
				}

				if(g_showlist.idx < 0) {
					if(g_showlist.close_bt) g_showlist.close_bt.state = ButtonStates.normal;
					if(properties.expandInPlace) g_showlist.reset(this.groups_draw[a], Math.floor(a / this.totalColumns));
				} else if(g_showlist.idx == a){

				} else {
					g_showlist.close_bt.state = ButtonStates.normal;
					g_showlist.delta_ = 0;
					g_showlist.reset(this.groups_draw[a], Math.floor(a / this.totalColumns));
				}

				g_showlist.selected_row = metadb;
				if(this.followActivePlaylist) {
					plman.SetPlaylistFocusItemByHandle(plman.ActivePlaylist,metadb);
				}

				scroll = Math.floor(a / this.totalColumns) * this.rowHeight;
				if(scroll > scroll_ && scroll - scroll_ > wh) {
					scroll_ = scroll - (Math.ceil(wh / this.rowHeight) * this.rowHeight);
				} else if(scroll < scroll_ && scroll_ - scroll > wh) {
					scroll_ = scroll + (Math.ceil(wh / this.rowHeight) * this.rowHeight);
				}
				//scroll = g_scrollbar.check_scroll(scroll);
				g_scrollbar.setCursor(this.totalRowsVis*this.rowHeight, this.rowHeight*this.rowsCount, scroll);
			}

			this.repaint();

		}

		return found;
	}
	this.focus_on_track = function (track){
		FocusOnNowPlaying = true;
		if(!track) return;
		var isFound = this.seek_track(track);
		if(!isFound) {
			this.searched_track_rawpath = track.RawPath;
			if(!libraryfilter_state.isActive()) g_history.fullLibrary();
			else var results = quickSearch(track,properties.leftFilterState);
		} else {
			FocusOnNowPlaying = false;
		}
		if(!cNowPlaying.flashEnable && !this.dontFlashNowPlaying) {
			cNowPlaying.flashEnable = true;
			cNowPlaying.flashescounter = -2;
			cNowPlaying.flash = false;
		} else this.dontFlashNowPlaying=false;
	}
	this.focus_on_nowplaying = function (track){
		FocusOnNowPlaying = true;
		if(!track) return;
		if(this.getSourcePlaylist()!=plman.PlayingPlaylist && (this.getSourcePlaylist()!=this.getWholeLibraryPlaylist() || !properties.showInLibrary)){
			if(this.followActivePlaylist || this.followActivePlaylist_temp){
				plman.ActivePlaylist = plman.PlayingPlaylist;
				g_avoid_on_playlist_switch = true;
				this.populate(29, false, false, plman.PlayingPlaylist);
			} else {
				if(properties.showInLibrary){
					var results = quickSearch(track,properties.leftFilterState);
				}
				if(!properties.showInLibrary || !results){
					plman.ClearPlaylist(this.getSourcePlaylist());
					plman.InsertPlaylistItems(this.getSourcePlaylist(), 0, plman.GetPlaylistItems(plman.PlayingPlaylist), false);
				}
			}
		} else {
			if(!(properties.showInLibrary && ((this.getSourcePlaylist()!=this.getSelectionPlaylist() && libraryfilter_state.isActive()) || (this.getSourcePlaylist()!=this.getWholeLibraryPlaylist() && !libraryfilter_state.isActive()))))
				var isFound = this.seek_track(track);
			if(!isFound) {
				if(fb.GetNowPlaying()!=null) {
					if(plman.ActivePlaylist!=plman.PlayingPlaylist && this.followActivePlaylist){
						plman.ActivePlaylist = plman.PlayingPlaylist;
					} else {
						if(properties.showInLibrary){
							if(!libraryfilter_state.isActive()) g_history.fullLibrary();
							else var results = quickSearch(track,properties.leftFilterState);
						}
						else {
						//if(!properties.showInLibrary || !results){
							this.populate(26);
						}
					}
				} else {
					timers.showItem = setTimeout(function(){
						brw.populate(27);
						clearTimeout(timers.showItem);
						timers.showItem=false;
					}, 30);
				}
			} else {
				FocusOnNowPlaying = false;
			}
		}
		if(!cNowPlaying.flashEnable && !this.dontFlashNowPlaying) {
			cNowPlaying.flashEnable = true;
			cNowPlaying.flashescounter = -2;
			cNowPlaying.flash = false;
		} else this.dontFlashNowPlaying=false;
	}
	this.Dispose = function (){
		for(var i=0; i < this.groups.length; i++) {
			this.groups[i].pl = undefined;
		}
	}
}
// ===================================================== Filter Toggle Button =============================================
function toggleLibraryFilterState(){
	libraryfilter_state.toggleValue();
	if(libraryfilter_state.isActive()){
		properties.showFilterBox = properties.showFilterBox_filter_active;
		brw.showFilterBox = properties.showFilterBox;
	} else {
		properties.showFilterBox = properties.showFilterBox_filter_inactive;
		brw.showFilterBox = properties.showFilterBox;
	}
	g_history.reset();
	g_history.saveCurrent();
	brw.repaint();
}
function SimpleButton(x, y, w, h, text, tooltip_text, fonClick, fonDbleClick, N_img, H_img, state,opacity) {
    this.state = state ? state : ButtonStates.normal;
    this.x = x;
    this.y = y;
    this.w = w;
    this.h = h;
    this.text = text;
    this.fonClick = fonClick;
    this.fonDbleClick = fonDbleClick;
    this.N_img = N_img;
    this.H_img = H_img;
	this.opacity = opacity;
	this.cursor = IDC_ARROW;
	if (typeof opacity == "undefined") this.opacity = 255;
	else this.opacity = opacity;
	this.tooltip_activated = false;
    this.tooltip_text = tooltip_text;

	this.setPosition = function(x,y,w,h){
		this.x = x;
		this.y = y;
		this.w = w;
		this.h = h;
		this.positioned = true;
	}
    this.containXY = function (x, y) {
        return (this.x <= x) && (x <= this.x + this.w) && (this.y <= y) && (y <= this.y + this.h);
    }
    this.changeState = function (state) {
        var old_state = this.state;
        this.state = state;
		if(this.state==ButtonStates.hover && this.cursor != IDC_HAND) {
			g_cursor.setCursor(IDC_HAND,this.text);
			this.cursor = IDC_HAND;
		} else if(this.cursor != IDC_ARROW && this.state!=ButtonStates.hover && this.state!=ButtonStates.down){
			g_cursor.setCursor(IDC_ARROW,26);
			this.cursor = IDC_ARROW;
		}
        return old_state;
    }
    this.draw = function (gr) {
        if (this.state == ButtonStates.hide) return;
        b_img=this.N_img;
        switch (this.state)
        {
        case ButtonStates.normal:
            b_img=this.N_img;
            break;
        case ButtonStates.hover:
            b_img=this.H_img;
            break;
        case ButtonStates.down:
            break;

        case ButtonStates.hide:
            return;
        }
        switch (this.state)
        {
        case ButtonStates.hover:
        default:
			gr.DrawImage(b_img, this.x, this.y, b_img.Width, b_img.Height, 0, 0, b_img.Width, b_img.Height,0,this.opacity);
            break;
        }

    }

    this.onClick = function () {
        this.fonClick && this.fonClick();
    }
    this.onDbleClick = function () {
        if(this.fonDbleClick) {this.fonDbleClick && this.fonDbleClick();}
    }
    this.onMouse = function (state,x,y) {
		switch(state){
			case 'lbtn_down':
				this.fonDown && this.fonDown();
			break;
			case 'lbtn_up':
				this.fonUp && this.fonUp();
				if (this.containXY(x, y) && this.state != ButtonStates.hide && !this.hide){
					this.changeState(ButtonStates.hover);
				}
			break;
			case 'dble_click':
				if(this.fonDbleClick) {this.fonDbleClick && this.fonDbleClick();}
				else this.onMouse('lbtn_up',x,y);
			break;
			case 'leave':
				if(this.tooltip_activated){
					this.tooltip_activated = false;
					g_tooltip.Deactivate();
				}
			break;
			case 'move':
				if(this.tooltip_text!='' && g_tooltip.activeZone != this.text){
					g_tooltip.ActivateDelay(this.tooltip_text, x+10, y+20, globalProperties.tooltip_button_delay, 1200, false, this.text);
					this.tooltip_activated = true;
				} else if(this.tooltip_activated && this.state!=ButtonStates.hover && g_tooltip.activeZone == this.text){
					this.tooltip_activated = false;
					g_tooltip.Deactivate();
				}
			break;
		}
    }
}
// ===================================================== Cover Images =====================================================
function on_get_album_art_done(metadb, art_id, image, image_path) {
    var i = art_id - 5;
    g_last = i;
	if(i<0){
		cachekey = process_cachekey(metadb);
		if(image) {
			g_image_cache.addToCache(image,cachekey);
			if(image.Width>globalProperties.thumbnailWidthMax || image.Height>globalProperties.thumbnailWidthMax) {
				g_image_cache.addToCache(image,cachekey,globalProperties.thumbnailWidthMax);
			} else g_image_cache.addToCache(image,cachekey);
		} else {
			g_image_cache.addToCache(globalProperties.nocover_img,cachekey);
		}
    } else if(i < brw.groups.length && i>=0) {
        if(brw.groups[i].metadb) {
				if(image) {
					if(image.Width>globalProperties.thumbnailWidthMax || image.Height>globalProperties.thumbnailWidthMax) {
						g_image_cache.addToCache(image,brw.groups[i].cachekey,globalProperties.thumbnailWidthMax);
						//g_image_cache.cachelist[brw.groups[i].cachekey] = image.Resize(globalProperties.thumbnailWidthMax, globalProperties.thumbnailWidthMax,globalProperties.ResizeQLY);
					} else g_image_cache.addToCache(image,brw.groups[i].cachekey); // g_image_cache.cachelist[brw.groups[i].cachekey] = image;
				} else {
					if(brw.groups[i].tracktype == 3 ) {
						g_image_cache.addToCache(globalProperties.stream_img,brw.groups[i].cachekey);
					} else {
						g_image_cache.addToCache(globalProperties.nocover_img,brw.groups[i].cachekey);
					}
					brw.groups[i].save_requested = true;
				}
				// save img to cache
				if(globalProperties.enableDiskCache && !brw.groups[i].save_requested && typeof brw.groups[i].cover_img_thumb != "string" && image) {
					if(!timers.saveCover) {
						brw.groups[i].save_requested = true;
						save_image_to_cache(image, i, "undefined", brw.groups[i].metadb);
						//timers.saveCover = setTimeout(function() {
							//clearTimeout(timers.saveCover);
							timers.saveCover = false;
						//}, 5);
					};
				}
                if(i <= g_end) {
					if (!timers.coverDone) {
						timers.coverDone = true;
						timers.coverDone = setTimeout(function () {
								brw.repaint();
								clearTimeout(timers.coverDone);
								timers.coverDone = false;
						}, 100);
					}
                }
        }
    }
};

function on_load_image_done(tid, image){
	for(var k = 0; k < brw.groups.length; k++) {
		if(brw.groups[k].metadb) {
			if(brw.groups[k].tid == tid && brw.groups[k].load_requested == 1) {

				brw.groups[k].load_requested = 2;

				if(image.Width>globalProperties.thumbnailWidthMax || image.Height>globalProperties.thumbnailWidthMax) {
					g_image_cache.addToCache(image,brw.groups[k].cachekey,globalProperties.thumbnailWidthMax);
				} else g_image_cache.addToCache(image,brw.groups[k].cachekey);

				if(k <= g_end) {
					if(!timers.coverDone) {
						timers.coverDone = setTimeout(function() {
							brw.repaint();
							timers.coverDone && clearTimeout(timers.coverDone);
							timers.coverDone = false;
						}, 5);
					};
				}
				break;
			}
		}
	}
};

//var gTime_covers_all = null;
function populate_with_library_covers(start_items, str_comp_items){
	if(start_items == 0){
		covers_FullLibraryList = fb.GetLibraryItems(); start_items = 0;
		covers_FullLibraryList.OrderByFormat(fb.TitleFormat(sort_by_default), 1);
		covers_loading_progress = 0;
		gTime_covers = fb.CreateProfiler();
		//gTime_covers_all = fb.CreateProfiler();
		//inlibrary_counter = 0;
		//console.log("populate covers started time:"+gTime_covers_all.Time);
	}
	var covers_current_item = start_items;
	var string_current_item = "";
	var string_compare_items = str_comp_items;
	gTime_covers.Reset();
	var total = covers_FullLibraryList.Count;
	while(covers_current_item < total){
		string_current_item = TF.grouping_populate.EvalWithMetadb(covers_FullLibraryList[covers_current_item]);
		//inlibrary_counter += fb.IsMetadbInMediaLibrary(covers_FullLibraryList[covers_current_item])?1:0;
		string_current_item = string_current_item.toUpperCase();
		if(string_compare_items != string_current_item){
			covers_loading_progress = Math.round((covers_current_item/total)*100);
			string_compare_items = string_current_item;
			if(globalProperties.load_covers_at_startup) cachekey_album = process_cachekey(covers_FullLibraryList[covers_current_item]);
			if(globalProperties.load_artist_img_at_startup) cachekey_artist = process_cachekey(covers_FullLibraryList[covers_current_item],properties.tf_crc_artist);
			if(globalProperties.enableDiskCache) {
				if(globalProperties.load_covers_at_startup && cachekey_album!='undefined') {
					current_item_filename_album = check_cache(covers_FullLibraryList[covers_current_item], 0, cachekey_album);
					if(current_item_filename_album) {
						g_image_cache.addToCache(load_image_from_cache_direct(current_item_filename_album),cachekey_album);
					}
				}
				if(globalProperties.load_artist_img_at_startup && cachekey_artist!='undefined') {
					current_item_filename_artist = check_cache(covers_FullLibraryList[covers_current_item], 0, cachekey_artist);
					if(current_item_filename_artist) {
						g_image_cache.addToCache(load_image_from_cache_direct(current_item_filename_artist),cachekey_artist);
					}
				}
			} else {
				if(cachekey_album!='undefined') g_image_cache.hit(covers_FullLibraryList[covers_current_item], -1, true, cachekey_album, false);
			}
		}
		covers_current_item++;
		//Set a timer to avoid freezing on really big libraries
		if(covers_current_item%250 == 0 && gTime_covers.Time > 100){
			string_compare_items_timeout=string_compare_items;
			populate_covers_timer[populate_covers_timer.length] = setTimeout(function(){
				clearTimeout(populate_covers_timer[populate_covers_timer.length-1]);
				populate_with_library_covers(covers_current_item,string_compare_items_timeout);
			}, 25);
			return;
		}
	}
	if(covers_current_item==covers_FullLibraryList.Count) {
		//console.log("populate covers finish time:"+gTime_covers_all.Time+" total:"+covers_current_item+" iteminlibrary:"+inlibrary_counter);
		covers_FullLibraryList = undefined;
		ClearCoversTimers();
		gTime_covers = null;
		covers_loading_progress = 101;
		//window.NotifyOthers("cover_cache_finalized",g_image_cache.cachelist)
	}
}

function ClearCoversTimers(){
	for(var i=0; i < populate_covers_timer.length; i++) {
		window.ClearInterval(populate_covers_timer[i]);
	}
	populate_covers_timer = [];
};


function createCoverShadowStack(cover_width, cover_height, color, radius, circleMode){
	var shadow = gdi.CreateImage(cover_width, cover_height);
    var gb = shadow.GetGraphics();
	var radius = Math.floor(Math.min(cover_width/2,cover_height/2,radius));

	if(circleMode) gb.FillEllipse(radius, radius, cover_width-radius*2, cover_height-radius*2, color);
    else gb.FillSolidRect(radius, radius, cover_width-radius*2, cover_height-radius*2, color);

	shadow.ReleaseGraphics(gb);
	shadow.StackBlur(radius);
	return shadow;
};
function createCoverShadow(cover_width, cover_height, color, circleMode){
	var shadow = gdi.CreateImage(cover_width, cover_height);
    var gb = shadow.GetGraphics();
    gb.FillSolidRect(10, 10, cover_width-20, cover_height-20, color);
	shadow.ReleaseGraphics(gb);

	shadow = shadow.Resize(cover_width*1/10,cover_height*1/10,2);
	shadow = shadow.Resize(cover_width, cover_height, 2);
	return shadow;
};

// ===================================================== // Wallpaper =====================================================
function toggleWallpaper(wallpaper_state){
	wallpaper_state = typeof wallpaper_state !== 'undefined' ? wallpaper_state : !properties.showwallpaper;
	properties.showwallpaper = wallpaper_state;
	window.SetProperty("_DISPLAY: Show Wallpaper", properties.showwallpaper);
	on_colours_changed();
	if(properties.showwallpaper || properties.darklayout) {
		g_wallpaperImg = setWallpaperImg(globalProperties.default_wallpaper, fb.IsPlaying ? fb.GetNowPlaying() : null);
	}

	brw.repaint();
}
function toggleBlurWallpaper(wallpaper_blur_state){
	wallpaper_blur_state = typeof wallpaper_blur_state !== 'undefined' ? wallpaper_blur_state : !properties.wallpaperblurred;
	properties.wallpaperblurred = wallpaper_blur_state; on_colours_changed();
	window.SetProperty("_DISPLAY: Wallpaper Blurred", properties.wallpaperblurred);
	if(properties.showwallpaper) g_wallpaperImg = setWallpaperImg(globalProperties.default_wallpaper, fb.GetNowPlaying());
	brw.repaint();
}

// ============================================= JScript Callbacks ===========================================================
function on_size(w, h) {
    rememberSideResize();
    cFilterBox.h = EoleScaling.scale(40); cFilterBox.paddingInboxCursor = EoleScaling.scale(7);
    w = typeof w === "number" ? w : window.Width;
    h = typeof h === "number" ? h : window.Height;
    ["normalWidth","activeWidth","hoverWidth","downWidth","minHeight"].forEach(function(key) { browserScroll[key] = EoleScaling.scale(browserScrollBase[key]); });
    ww = Math.max(1,w);
    wh = Math.max(1,h);
	if(window.IsVisible || first_on_size){
		// set wallpaper
		if(properties.showwallpaper){
			//g_wallpaperImg = setWallpaperImg(globalProperties.default_wallpaper, fb.GetNowPlaying());
		}
		// set Size of browser
		var previousCoverWidth = brw.coverRealWith;
		var hasDerivedCover = brw.coverMask || brw.dateCircleBG || brw.cover_shadow || brw.cover_shadow_hover ||
			g_showlist.cover_shadow || brw.groups.some(function(group) { return group.cover_img_thumb != null; });
		brw.setSize(0, brw.headerBarHeight, ww, wh-brw.headerBarHeight);
		if(properties.CoverGridNoText && previousCoverWidth !== brw.coverRealWith && hasDerivedCover){
			brw.refresh_thumbnails();
			brw.refresh_shadows();
		}
		g_scrollbar.setSize(ww - browserScroll.activeWidth, brw.y-brw.headerBarHeight, browserScroll.activeWidth, wh - brw.y+brw.headerBarHeight, browserScroll.normalWidth);
		if(g_showlist.idx > -1) {
			scroll = Math.floor(g_showlist.idx / brw.totalColumns) * brw.rowHeight;
			if(scroll > scroll_ && scroll - scroll_ > wh) {
				scroll_ = scroll - (Math.ceil(wh / brw.rowHeight) * brw.rowHeight);
			} else if(scroll < scroll_ && scroll_ - scroll > wh) {
				scroll_ = scroll + (Math.ceil(wh / brw.rowHeight) * brw.rowHeight);
			}
		} else {
			scroll = g_scrollbar.check_scroll(scroll);
		}
		g_scrollbar.setCursor(brw.totalRowsVis*brw.rowHeight, brw.rowHeight*brw.rowsCount, scroll);
		update_size = false;
		first_on_size = false;
	} else {
		update_size = true;
		/*brw.setSize(0, brw.headerBarHeight, ww, wh-brw.headerBarHeight);
		g_scrollbar.setSize(ww - browserScroll.activeWidth, brw.y-brw.headerBarHeight, browserScroll.activeWidth, wh - brw.y+brw.headerBarHeight, browserScroll.normalWidth);
		g_scrollbar.setCursor(brw.totalRowsVis*brw.rowHeight, brw.rowHeight*brw.rowsCount, scroll);
		scroll = g_scrollbar.check_scroll(scroll);
		set_update_function("on_size(window.Width, window.Height)");*/
	}
}

function set_update_function(string){
	if(string=="") Update_Required_function=string;
	else if( Update_Required_function.indexOf("brw.populate(")!=-1) return;
	else Update_Required_function=string;
}

function on_paint(gr) {
	if(update_size) on_size(window.Width, window.Height);
	if(Update_Required_function!="") {
		eval(Update_Required_function);
		Update_Required_function = "";
	}
    var wallpaperNeedsResize = g_wallpaperImg && (g_wallpaperImg.Width !== ww || g_wallpaperImg.Height !== wh);
    if(properties.showwallpaper && (!g_wallpaperImg || update_wallpaper || wallpaperNeedsResize)) {
        g_wallpaperImg = setWallpaperImg(globalProperties.default_wallpaper, fb.IsPlaying ? fb.GetNowPlaying() : null);
		update_wallpaper = false;
    };
	if(update_headerbar) g_headerbar.setDisplayedInfo();
	
	gr.FillSolidRect(0, 0, ww, wh, colors.normal_bg);
	if(g_wallpaperImg && properties.showwallpaper) {
		gr.DrawImage(g_wallpaperImg, 0, 0, ww, wh, 0, 0, g_wallpaperImg.Width, g_wallpaperImg.Height);
		gr.FillSolidRect(0, 0, ww, wh, (properties.wallpaperblurred)?colors.wallpaper_overlay_blurred:colors.wallpaper_overlay);
	}

    brw && brw.draw(gr);
	var fadeHeight = Math.min(wh, colors.fading_bottom_height);
	if (ww > 0 && fadeHeight > 0) gr.FillGradRect(0, wh-fadeHeight, ww, fadeHeight, 90, colors.grad_bottom_2, colors.grad_bottom_1, 1);

	if(!properties.showheaderbar && !properties.CoverGridNoText) gr.FillSolidRect(0, 0, ww-1, brw.marginTop+brw.headerBarHeight+4,colors.no_headerbar_top);

	if(properties.DragToPlaylist){
		if(!g_plmanager.isOpened || g_plmanager.side == "left") paint_scrollbar=true;
		else paint_scrollbar=false;
	} else paint_scrollbar=true;

    if(paint_scrollbar && g_scrollbar.isVisible) {
        g_scrollbar.draw(gr);
    }
}
//=================================================// Mouse Callbacks =================================================
function on_mouse_mbtn_down(x, y, mask) {
	if(brw.activeIndex > -1) {
		brw.on_mouse("mbtn_down", x, y);
	}
}
function on_mouse_mbtn_up(x, y, mask) {
	// skip if hovering over an album in the browser
	if(brw.activeIndex > -1)
		return;

	// emulate a selection click
	on_mouse_lbtn_down(x, y);
	on_mouse_lbtn_up(x, y);

	if(g_showlist.haveSelectedRows()) {
		var metadblist_selection = plman.GetPlaylistSelectedItems(brw.getSourcePlaylist());
		// add playlist selection to queue
		let selection = metadblist_selection;
		for (let i = 0; i < selection.Count; ++i) {
			let item = selection[i];
			plman.AddItemToPlaybackQueue(item);
		}
	}
}
function on_mouse_lbtn_down(x, y, m) {
	g_lbtn_click = true;
	var isResizing = g_resizing.on_mouse("lbtn_down", x, y, m, !g_scrollbar.ishover && ((g_showlist.idx > -1 && g_showlist.prev_bt.state != ButtonStates.hover && g_showlist.next_bt.state != ButtonStates.hover) || (g_showlist.idx<=-1)));
	if(!isResizing){
		if(g_cursor.x!=x || g_cursor.y!=y) on_mouse_move(x,y);

		doubleClick=false;
		brw.click_down = true;
		brw.on_mouse("lbtn_down", x, y);
		g_showlist.click_down_scrollbar = false;

		if(!already_saved){
			x_previous_lbtn_up=x;
			y_previous_lbtn_up=y;
			brw.activeIndexFirstClick=brw.activeIndex;
			already_saved=true;
		}
		timers.afterDoubleClick = setTimeout(function() {
			already_saved=false;
			clearTimeout(timers.afterDoubleClick);
			timers.afterDoubleClick = false;
		},150);

		if(g_showlist.idx > -1) {
			if(g_showlist.close_bt.checkstate("down", x, y)){
				g_showlist.close_bt.state=ButtonStates.hide;
				g_showlist.close_bt.isdown = false;
				g_showlist.close();
				g_cursor.setCursor(IDC_ARROW,27);
				g_showlist.close_bt.cursor = IDC_ARROW;
			}
			if(g_showlist.totalCols > g_showlist.totalColsVis) {
				(g_showlist.columnsOffset > 0) && g_showlist.prev_bt.checkstate("down", x, y);
				(g_showlist.columnsOffset < g_showlist.totalCols - g_showlist.totalColsVis) && g_showlist.next_bt.checkstate("down", x, y);
			}
		}

		// check showList Tracks
		if(g_showlist.idx > -1) {
			isHover_Row = false;
			for(var c = g_showlist.columnsOffset; c < g_showlist.columnsOffset + g_showlist.totalColsVis; c++) {
				if(g_showlist.columns[c]) {
					for(var r = 0; r < g_showlist.columns[c].rows.length; r++) {
						check_isHover_Row = g_showlist.columns[c].rows[r].check("down", x, y);
						if(check_isHover_Row) isHover_Row = true;
					}
				}
			}
			//Check showList scrollbar
			if(g_showlist.hscr_visible && g_showlist.isHover_hscrollbar(x,y)) {
					g_showlist.drag_start_x = x;
					g_showlist.drag_x = x;
					g_showlist.drag_old_x = x;
					g_showlist.click_down_scrollbar = true;
			} else if(!isHover_Row) g_showlist.check("down", x, y);
		}

		// check scrollbar
		if(properties.showscrollbar && g_scrollbar && g_scrollbar.isVisible) {
			g_scrollbar.check("down", x, y);
		}

		// inputBox
		if(brw.showFilterBox && properties.showheaderbar && g_filterbox.inputbox.visible) {
			g_filterbox.on_mouse("lbtn_down", x, y);
		}
	};
}

function on_mouse_lbtn_up_delayed(x, y){
	var changed_showlist = false;
	if(!g_drag_up_action && !doubleClick) {
		// set new showlist from selected index to expand and scroll it!
		if(properties.expandInPlace && y > brw.headerBarHeight) {
			if(x < brw.x + brw.w && brw.activeIndexFirstClick > -1) {
				if(brw.clicked_id == brw.activeIndexFirstClick && (properties.expandInPlace && brw.groups_draw.length>1)) {
					changed_showlist = true;
					if(brw.activeIndexFirstClick != g_showlist.drawn_idx) {
						// set size of new showList of the selected album
						var playlist = brw.groups[brw.groups_draw[brw.activeIndexFirstClick]].pl;
						g_showlist.calcHeight(playlist, brw.activeIndex);

						// force to no scroll if only one line of items
						if(brw.groups_draw.length <= brw.totalColumns) {
							scroll = 0;
							scroll_ = 0;
						}
					}

					if(g_showlist.idx < 0) {
						if(g_showlist.close_bt) g_showlist.close_bt.state = ButtonStates.normal;
						g_showlist.reset(brw.groups_draw[brw.activeIndexFirstClick], brw.activeRow);
					} else if(g_showlist.idx == brw.groups_draw[brw.activeIndexFirstClick] && !brw.dontRetractOnMouseUp){
						g_showlist.close();
					} else if(!brw.dontRetractOnMouseUp){
						g_showlist.close_bt.state = ButtonStates.normal;
						g_showlist.delta_ = 0;
						g_showlist.reset(brw.groups_draw[brw.activeIndexFirstClick], brw.activeRow);
					}
					if(!brw.dontRetractOnMouseUp){
						if(g_showlist.y + g_showlist.h > window.Height-brw.rowHeight/2 || g_showlist.y - brw.rowHeight < 0){
							scroll = brw.activeRow*brw.rowHeight
							scroll = scroll - scroll%brw.rowHeight
						}
						scroll = g_scrollbar.check_scroll(scroll);
						g_scrollbar.setCursor(brw.totalRowsVis*brw.rowHeight, brw.rowHeight*brw.rowsCount, scroll);

						brw.repaint();
					}
				}
			}
		}
	}
	brw.dontRetractOnMouseUp = false;

	// check showList Tracks
	isHover_Row = false;
	if(g_showlist.idx > -1 && !changed_showlist) {
		for(var c = g_showlist.columnsOffset; c < g_showlist.columnsOffset + g_showlist.totalColsVis; c++) {
			if(g_showlist.columns[c]) {
				for(var r = 0; r < g_showlist.columns[c].rows.length; r++) {
					check_isHover_Row = g_showlist.columns[c].rows[r].check("up", x, y);
					if(check_isHover_Row) isHover_Row = true;
				}
			}
		}
		g_showlist.track_rated = false;
		if(!isHover_Row) g_showlist.check("up", x, y);
	}
	brw.on_mouse("lbtn_up", x, y);
	brw.stopDragging(x, y);
	// scrollbar scrolls up and down RESET
	brw.buttonclicked = false;
}

function on_mouse_lbtn_up(x, y, m) {
	if(!g_lbtn_click) return;
	g_lbtn_click = false;
	if(g_dragA || g_dragR) g_drag_up_action=true;
	else g_drag_up_action=false;

	brw.click_down = false;
	g_showlist.click_down_scrollbar = false;

	var isResizing = g_resizing.on_mouse("lbtn_up", x, y, m);
		if(!isResizing){


		if(properties.DragToPlaylist) g_plmanager.checkstate("up", x, y);

		// Delay some actions, which shouldn't be triggered if there is a double click instead of a simple click
		if(g_dragA || g_dragR){
			on_mouse_lbtn_up_delayed(x, y);
		} else {
			if(g_showlist.idx == brw.activeIndex && brw.activeIndex > -1){
				timers.delayForDoubleClick = setTimeout(function() {
					clearTimeout(timers.delayForDoubleClick);
					timers.delayForDoubleClick = false;
					on_mouse_lbtn_up_delayed(x_previous_lbtn_up, y_previous_lbtn_up);
				},150);
			} else on_mouse_lbtn_up_delayed(x, y);
		}

		// check g_showlist button to execute action
		g_showlist_click_on_next=false;
		g_showlist_click_on_prev=false;
		if(g_showlist.idx > -1 && !g_showlist.drag_showlist_hscrollbar) {
			if(g_showlist.totalCols > g_showlist.totalColsVis) {
				if((g_showlist.columnsOffset > 0) && g_showlist.prev_bt.checkstate("up", x, y) == ButtonStates.hover) {
					g_showlist_click_on_prev=true;
					g_showlist.setColumnsOffset(g_showlist.columnsOffset > 0 ? g_showlist.columnsOffset-1 : 0);
					if(g_showlist.columnsOffset == 0) {
						g_showlist.prev_bt.state = ButtonStates.normal;
						g_cursor.setCursor(IDC_ARROW,28);
						g_showlist.prev_bt.cursor = IDC_ARROW;
					}
					brw.repaint();
				}
				else if((g_showlist.columnsOffset < g_showlist.totalCols - g_showlist.totalColsVis) && g_showlist.next_bt.checkstate("up", x, y) == ButtonStates.hover) {
					g_showlist_click_on_next=true;
					g_showlist.setColumnsOffset((g_showlist.totalCols - g_showlist.columnsOffset) > g_showlist.totalColsVis ? g_showlist.columnsOffset+1 : g_showlist.columnsOffset);
					if(g_showlist.columnsOffset >= g_showlist.totalCols - g_showlist.totalColsVis) {
						g_showlist.next_bt.state = ButtonStates.normal;
						g_cursor.setCursor(IDC_ARROW,29);
						g_showlist.prev_bt.cursor = IDC_ARROW;
					}
					brw.repaint();
				}
				else if(y > g_showlist.hscr_y && y < g_showlist.hscr_y + g_showlist.hscr_height && x < g_showlist.hscr_x && !g_showlist_click_on_prev ){
					g_showlist_click_on_prev=true;
					g_showlist.setColumnsOffset(g_showlist.columnsOffset > 0 ? g_showlist.columnsOffset-1 : 0);
					if(g_showlist.columnsOffset == 0) g_showlist.prev_bt.state = ButtonStates.normal;
					brw.repaint();
				}
				else if(y > g_showlist.hscr_y && y < g_showlist.hscr_y + g_showlist.hscr_height && x > g_showlist.hscr_x + g_showlist.hscr_cursor_width && !g_showlist_click_on_next ){
					g_showlist_click_on_next=true;
					g_showlist.setColumnsOffset((g_showlist.totalCols - g_showlist.columnsOffset) > g_showlist.totalColsVis ? g_showlist.columnsOffset+1 : g_showlist.columnsOffset);
					if(g_showlist.columnsOffset >= g_showlist.totalCols - g_showlist.totalColsVis) g_showlist.next_bt.state = ButtonStates.normal;
					brw.repaint();
				}
			}
		}


		// check scrollbar scroll on click above or below the cursor
		if(g_scrollbar.hover && !g_scrollbar.cursorDrag && !g_showlist_click_on_next && !g_showlist.drag_showlist_hscrollbar) {
			var scrollstep = brw.totalRowsVis;
			if(y < g_scrollbar.cursorPos) {
				if(!brw.buttonclicked) {
					brw.buttonclicked = true;
					on_mouse_wheel(1*scrollstep);
				};
			} else {
				if(!brw.buttonclicked) {
					brw.buttonclicked = true;
					on_mouse_wheel(-1*scrollstep);
				};
			};
		};
		brw.stopResizing();
		g_showlist.drag_showlist_hscrollbar = false;
		// check scrollbar
		if(properties.showscrollbar && g_scrollbar && g_scrollbar.isVisible) {
			g_scrollbar.check("up", x, y);
		}

		if(properties.showheaderbar && y>0 && y<brw.headerBarHeight) {
			g_headerbar.on_mouse("lbtn_up", x, y);
			// inputBox
			if(brw.showFilterBox && g_filterbox.inputbox.visible) {
				g_filterbox.on_mouse("lbtn_up", x, y);
			}
		}
	};
}

function on_mouse_lbtn_dblclk(x, y, mask) {
    doubleClick=true;
    brw.on_mouse("lbtn_dblclk", x_previous_lbtn_up, y_previous_lbtn_up);

    // check showList Tracks
	if(brw.activeIndexFirstClick < 0){
		if(g_showlist.idx > -1) {
			for(var c = g_showlist.columnsOffset; c < g_showlist.columnsOffset + g_showlist.totalColsVis; c++) {
				if(g_showlist.columns[c]) {
					for(var r = 0; r < g_showlist.columns[c].rows.length; r++) {
						g_showlist.columns[c].rows[r].check("dblclk", x_previous_lbtn_up, y_previous_lbtn_up);
					}
				}
			}
		}
	}

    if(x > brw.x + brw.w) {
        // check scrollbar
        if(properties.showscrollbar && g_scrollbar && g_scrollbar.isVisible) {
            g_scrollbar.check("dblclk", x, y);
            if(g_scrollbar.hover) {
                on_mouse_lbtn_down(x, y); // ...to have a scroll response on double clicking scrollbar area above or below the cursor!
            }
        }
    }
    // inputBox
    if(brw.showFilterBox && properties.showheaderbar && g_filterbox.inputbox.visible) {
        if(g_filterbox.inputbox.hover) {
            g_filterbox.on_mouse("lbtn_dblclk", x, y);
        }
    }
	if(properties.showheaderbar && y>0 && y<brw.headerBarHeight) g_headerbar.on_mouse("lbtn_dblclk", x, y);
}

function on_mouse_rbtn_down(x, y){
	var track_clicked=false;
	var album_clicked=false;
	var track_clicked_metadb = false;
	var actions = Array();

	brw.setActiveRow(x,y);
	if(brw.activeIndex != brw.activeIndexSaved) {
		brw.activeIndexSaved = brw.activeIndex;
		brw.repaint();
	}
	g_avoid_on_mouse_leave=true;

    if(!g_dragA && !g_dragR && wh > 10) {
        var MF_SEPARATOR = 0x00000800;
        var MF_STRING = 0x00000000;
        var _menu = window.CreatePopupMenu();
        var menu_settings = window.CreatePopupMenu();
        var Context = fb.CreateContextMenuManager();
		var sendTo = window.CreatePopupMenu();
		var contextMenu = window.CreatePopupMenu();
        var idx;

        var check__ = brw.activeIndex;
        var drawSeparator = false;

		_menu.AppendMenuItem(MF_STRING, 1, "Settings...");
		_menu.AppendMenuSeparator();

        if(check__ > -1) {
			album_clicked = true;
			brw.album_Rclicked_index = check__;
			metadblist_selection = brw.groups[brw.groups_draw[check__]].pl;

			var quickSearchMenu = window.CreatePopupMenu();
			quickSearchMenu.AppendMenuItem(MF_STRING, 30,"Same artist");
			quickSearchMenu.AppendMenuItem(MF_STRING, 31,"Same album");
			quickSearchMenu.AppendMenuItem(MF_STRING, 32,"Same genre");
			quickSearchMenu.AppendMenuItem(MF_STRING, 33,"Same date");
			quickSearchMenu.AppendTo(_menu, MF_STRING, "Quick search for...");

			var genrePopupMenu = createGenrePopupMenu(brw.groups[brw.groups_draw[check__]].pl[0]);
			genrePopupMenu.AppendTo(_menu, MF_STRING, "Edit Genre");
			_menu.AppendMenuSeparator();
			_menu.AppendMenuItem(MF_STRING, 19, "Refresh this image");
			_menu.AppendMenuSeparator();

			sendTo.AppendTo(_menu, MF_STRING, "Send to...");
			sendTo.AppendMenuItem(MF_STRING, 5000, "A new playlist...");
			var pl_count = plman.PlaylistCount;
			if(pl_count > 1) {
				sendTo.AppendMenuItem(MF_SEPARATOR, 0, "");
			};
			for(var i=0; i < pl_count; i++) {
				if(i != this.playlist && !plman.IsAutoPlaylist(i)) {
					sendTo.AppendMenuItem(MF_STRING, 5001 + i, plman.GetPlaylistName(i));
				};
			};
			if(!getRightPlaylistState() && brw.currentSorting=='' && !brw.currently_sorted  && !plman.IsAutoPlaylist(brw.SourcePlaylistIdx)) {
				_menu.AppendMenuItem(MF_STRING, 16, "Delete items from playlist");
			}

            Context.InitContext(brw.groups[brw.groups_draw[check__]].pl);
            Context.BuildMenu(_menu, 100, -1);

			track_clicked_metadb = brw.groups[brw.groups_draw[check__]].pl[0];
        } else {
            // check showList Tracks
            if(g_showlist.idx > -1) {

                for(var c = g_showlist.columnsOffset; c < g_showlist.columnsOffset + g_showlist.totalColsVis; c++) {
                    if(g_showlist.columns[c]) {
                        for(var r = 0; r < g_showlist.columns[c].rows.length; r++) {
                            if(g_showlist.columns[c].rows[r].check("right", x, y)) {

								metadblist_selection = plman.GetPlaylistSelectedItems(brw.getSourcePlaylist());

								var quickSearchMenu = window.CreatePopupMenu();
								quickSearchMenu.AppendMenuItem(MF_STRING, 34,"Same title");
								quickSearchMenu.AppendMenuItem(MF_STRING, 30,"Same artist");
								quickSearchMenu.AppendMenuItem(MF_STRING, 31,"Same album");
								quickSearchMenu.AppendMenuItem(MF_STRING, 32,"Same genre");
								quickSearchMenu.AppendMenuItem(MF_STRING, 33,"Same date");
								quickSearchMenu.AppendTo(_menu, MF_STRING, "Quick search for...");

								_menu.AppendMenuSeparator();
								sendTo.AppendTo(_menu, MF_STRING, "Send to...");
								sendTo.AppendMenuItem(MF_STRING, 5000, "A new playlist...");
								var pl_count = plman.PlaylistCount;
								if(pl_count > 1) {
									sendTo.AppendMenuItem(MF_SEPARATOR, 0, "");
								};
								for(var i=0; i < pl_count; i++) {
									if(i != this.playlist && !plman.IsAutoPlaylist(i)) {
										sendTo.AppendMenuItem(MF_STRING, 5001 + i, plman.GetPlaylistName(i));
									};
								};
								if(!getRightPlaylistState() && brw.currentSorting=='' && !plman.IsAutoPlaylist(brw.SourcePlaylistIdx)) {

									if(metadblist_selection.Count>1)
										_menu.AppendMenuItem(MF_STRING, 17, "Delete items from playlist");
									else
										_menu.AppendMenuItem(MF_STRING, 17, "Delete item from playlist");
									//_menu.AppendMenuItem(MF_STRING, 18, "Delete useless tags");
								}

								track_clicked = true;
								track_clicked_metadb = g_showlist.columns[c].rows[r].metadb;
                                //Context.InitContext(g_showlist.columns[c].rows[r].metadb);
								Context.InitContext(metadblist_selection);
                                Context.BuildMenu(_menu, 100, -1);
                            }
                        }
                    }
                }
				//check showList title & empty space
				if(!track_clicked &&  g_showlist.check("right", x, y)) {
					album_clicked = true;

					sendTo.AppendTo(_menu, MF_STRING, "Send to...");
					sendTo.AppendMenuItem(MF_STRING, 5000, "A new playlist...");
					var pl_count = plman.PlaylistCount;
					if(pl_count > 1) {
						sendTo.AppendMenuItem(MF_SEPARATOR, 0, "");
					};
					for(var i=0; i < pl_count; i++) {
						if(i != this.playlist && !plman.IsAutoPlaylist(i)) {
							sendTo.AppendMenuItem(MF_STRING, 5001 + i, plman.GetPlaylistName(i));
						};
					};
					metadblist_selection = g_showlist.pl;
					Context.InitContext(g_showlist.pl);
					Context.BuildMenu(_menu, 100, -1);
				}
            }
        }
		if(!track_clicked && !album_clicked){
			g_headerbar.append_sort_menu(_menu, actions);
			g_headerbar.append_group_menu(_menu, actions);
			g_headerbar.append_properties_menu(_menu, actions);
			
			
			Context.InitContext(brw.GetAllFilteredTracks());
			Context.BuildMenu(contextMenu, 100, -1);	
			contextMenu.AppendTo(_menu, MF_STRING, "Tracks context menu");	
			
			drawSeparator = true;
		}

		if(y>0 && y<brw.headerBarHeight && properties.showheaderbar) {
			 g_headerbar.on_mouse("rbtn_up",x,y); return true;
			// inputBox
			if(brw.showFilterBox && g_filterbox.inputbox.visible) {
				g_filterbox.on_mouse("rbtn_down", x, y);
			}
		}

		if(utils.IsKeyPressed(VK_SHIFT)) {
			_menu.AppendMenuSeparator();
			_menu.AppendMenuItem(MF_STRING, 7, "Properties ");
			_menu.AppendMenuItem(MF_STRING, 6, "Configure...");
			_menu.AppendMenuSeparator();
			_menu.AppendMenuItem(MF_STRING, 5, "Reload");
		}
        idx = _menu.TrackPopupMenu(x,y);
        switch(true) {
		    case (idx == 1):
                draw_settings_menu(x,y,false,(track_clicked || album_clicked));
                break;
            case (idx == 5):
                window.Reload();
                break;
            case (idx == 6):
                window.ShowConfigure();
                break;
            case (idx == 7):
                window.ShowProperties();
                break;
            case (idx == 8):
                scroll = scroll_ = 0;
                brw.populate(14);
                //g_sendResponse();
                break;
            case (idx == 9):
				delete_full_cache();
                break;
            case (idx == 16):
				plman.ClearPlaylistSelection(plman.ActivePlaylist);
				var listIndex = [];
				var IndexStart=brw.groups[brw.groups_draw[check__]].trackIndex;
				var IndexEnd=IndexStart+brw.groups[brw.groups_draw[check__]].pl.Count-1;
				for (var i = IndexStart; i <= IndexEnd; i++) {
					listIndex.push(i);
				}
				plman.SetPlaylistSelection(plman.ActivePlaylist, listIndex, true);
				plman.RemovePlaylistSelection(plman.ActivePlaylist, false);
                break;
            case (idx == 17):
				g_showlist.removeSelectedItems();
				plman.RemovePlaylistSelection(plman.ActivePlaylist, false);
                break;
            case (idx == 18):
				delete_tags_except(g_showlist.selected_row,["album","artist","composer","date","genre","title","tracknumber"]);
                break;
            case (idx == 19):
				delete_file_cache(brw.groups[brw.groups_draw[check__]].metadb, brw.groups_draw[check__]);
				brw.refresh_one_image(check__);
				brw.refresh_thumbnails();
				window.NotifyOthers("RefreshImageCover",brw.groups[brw.groups_draw[check__]].metadb);
                break;
            case (idx == 30):
				quickSearch(track_clicked_metadb,"artist");
                break;
            case (idx == 31):
				quickSearch(track_clicked_metadb,"album");
                break;
            case (idx == 32):
				quickSearch(track_clicked_metadb,"genre");
                break;
            case (idx == 33):
				quickSearch(track_clicked_metadb,"date");
                break;
            case (idx == 34):
				quickSearch(track_clicked_metadb,"title");
                break;
			case (idx >= 1000 && idx < 2001):
				SetGenre(idx-1000, brw.groups[brw.groups_draw[check__]].pl);
				if(g_showlist.idx > -1) g_showlist.refresh();
				break;
            case (idx > 0 && idx < 800):
                Context.ExecuteByID(idx - 100);
                break;
			case (idx == 10000):
				g_genre_cache.build_from_library();
				break;
			case (idx == 5000):
				var total = plman.PlaylistCount;
				if(CreatePlaylist(total, "")){
					plman.InsertPlaylistItems(total, 0, metadblist_selection, false);
				}			
				break;
			case (idx > 5000):
				var insert_index = plman.PlaylistItemCount(idx-5001);
				plman.InsertPlaylistItems((idx-5001), insert_index, metadblist_selection, false);
				break;
        }
		if(actions[idx]) actions[idx]();
        Context = undefined;
        _menu = undefined;
		sendTo = undefined;
		contextMenu = undefined;
        return true;
    } else {
        return true;
    }
}
function on_mouse_move(x, y, m) {

    if(x == g_cursor.x && y == g_cursor.y && !g_resizing.isResizing()) return;
	g_cursor.onMouse("move", x, y, m);

	var isResizing = g_resizing.on_mouse("move", x, y, m, layout_state.isEqual(0));
	if(!isResizing){
		g_ishover = (x > 0 && x < ww && y > 0 && y < wh);
		g_ishover && brw.on_mouse("move", x, y);

		if(!g_dragA && !g_dragR && !brw.external_dragging) {
			// check showList Tracks
			if(g_showlist.idx > -1) {
				g_showlist.check("move", x, y);
			}
			// check scrollbar
			if(properties.showscrollbar && g_scrollbar && g_scrollbar.isVisible) {
				g_scrollbar.check("move", x, y);
			}
			// inputBox
			if(brw.showFilterBox && properties.showheaderbar  && g_filterbox.inputbox.visible) {
				g_filterbox.on_mouse("move", x, y);
			}
		} else {
			if(properties.DragToPlaylist) g_plmanager.checkstate("move", x, y);
		}

		if(g_dragA) {
			g_avoid_on_playlist_switch = true;
			var items = brw.groups[brw.groups_draw[brw.clicked_id]].pl;
			brw.external_dragging = true;
			var options = {
				show_text : false,
				use_album_art : false,
				use_theming : false,
				custom_image : createDragImg(brw.groups[brw.groups_draw[brw.clicked_id]].cover_img, 80, brw.groups[brw.groups_draw[brw.clicked_id]].pl.Count),
			}
			var effect = fb.DoDragDrop(window.ID, items, g_drop_effect.copy | g_drop_effect.move | g_drop_effect.link, options);
			// nothing happens here until the mouse button is released
			brw.on_mouse("lbtn_up", g_cursor.x, g_cursor.y);
			brw.external_dragging = false;
			brw.stopDragging();
			items = undefined;
		}
		if(g_dragR) {
			g_avoid_on_playlist_switch = true;
			var items = plman.GetPlaylistSelectedItems(brw.getSourcePlaylist());
			showlist_selected_count = 0;
			for(var i = 0; i < g_showlist.rows_.length; i++) {
				if(g_showlist.rows_[i].isSelected) showlist_selected_count++;
			}
			if(showlist_selected_count==items.Count) var drag_img = createDragImg(brw.groups[g_showlist.idx].cover_img, 80,items.Count);
			else drag_img = createDragText("Dragging", items.Count+" tracks", 220);
			brw.external_dragging = true;
			var options = {
				show_text : false,
				use_album_art : false,
				use_theming : false,
				custom_image : drag_img,
			}
			var effect = fb.DoDragDrop(window.ID, items, g_drop_effect.copy | g_drop_effect.move | g_drop_effect.link, options);
			// nothing happens here until the mouse button is released
			brw.on_mouse("lbtn_up", g_cursor.x, g_cursor.y);			
			brw.external_dragging = false;
			brw.stopDragging();
			items = undefined;
		}
	}
}

function on_mouse_wheel(step, stepstrait, delta){
	if(typeof(stepstrait) == "undefined" || typeof(delta) == "undefined") intern_step = step;
	else intern_step = stepstrait/delta;

	if(utils.IsKeyPressed(VK_CONTROL)) { // zoom all elements
		var zoomStep = 1;
		var previous = globalProperties.fontAdjustement;
		if(!timers.mouseWheel) {
			if(intern_step > 0) {
				globalProperties.fontAdjustement += zoomStep;
				if(globalProperties.fontAdjustement > globalProperties.fontAdjustement_max) globalProperties.fontAdjustement = globalProperties.fontAdjustement_max;
			} else {
				globalProperties.fontAdjustement -= zoomStep;
				if(globalProperties.fontAdjustement < globalProperties.fontAdjustement_min) globalProperties.fontAdjustement = globalProperties.fontAdjustement_min;
			};
			if(previous != globalProperties.fontAdjustement) {
				timers.mouseWheel = setTimeout(function() {
					on_notify_data('set_font',globalProperties.fontAdjustement);
					window.NotifyOthers('set_font',globalProperties.fontAdjustement);
					timers.mouseWheel && clearTimeout(timers.mouseWheel);
					timers.mouseWheel = false;
				}, 100);
			};
		};
	} else {
		if(utils.IsKeyPressed(VK_SHIFT) || brw.resize_bt.checkstate("hover", g_cursor.x, g_cursor.y)) {
			properties.thumbnailWidth += (intern_step)*4;
			if(properties.thumbnailWidth>brw.thumbnailWidthMax) properties.thumbnailWidth=brw.thumbnailWidthMax;
			else if(properties.thumbnailWidth<properties.thumbnailWidthMin) properties.thumbnailWidth=properties.thumbnailWidthMin;
			window.SetProperty("COVER Width", properties.thumbnailWidth);
			brw.refresh_thumbnails();
			brw.refresh_shadows();
			brw.refreshDates();
			on_size(window.Width, window.Height);
			return;
		}
		if(!g_dragA && !g_dragR) {
			if(g_showlist.idx > -1 && g_showlist.hscr_visible && (g_showlist.isHover_hscrollbar(g_cursor.x , g_cursor.y))) {
					if(intern_step<0) {
						g_showlist.setColumnsOffset((g_showlist.totalCols - g_showlist.columnsOffset) > g_showlist.totalColsVis ? g_showlist.columnsOffset+1 : g_showlist.columnsOffset);
					} else {
						g_showlist.setColumnsOffset(g_showlist.columnsOffset > 0 ? g_showlist.columnsOffset-1 : 0);
					}
					brw.repaint();
			} else {
				scroll -= (intern_step) * brw.rowHeight;
				scroll = g_scrollbar.check_scroll(scroll);
				if(g_showlist.idx>-1 && properties.showlistScrollbar){
					var g_showlist_futur_y = Math.round(brw.y + ((g_showlist.rowIdx + 1) * brw.rowHeight)  - scroll);
					if(intern_step<0) { //on descend
						if(g_showlist_futur_y < brw.rowHeight && g_showlist_futur_y > -brw.rowHeight) {
							scroll += g_showlist.h;
						}
					} else { //on remonte
						if(g_showlist_futur_y<brw.headerBarHeight+brw.rowHeight && g_showlist_futur_y > - g_showlist.h +brw.rowHeight) {
							//scroll -= g_showlist.h;
							scroll = g_showlist.rowIdx*brw.rowHeight;
						}
					}
				}
				scroll = g_scrollbar.check_scroll(scroll);
				g_scrollbar.setCursor(brw.totalRowsVis*brw.rowHeight, brw.rowHeight*brw.rowsCount, scroll);
				g_tooltip.Deactivate();
			}
		} else {
			if(properties.DragToPlaylist) g_plmanager.checkstate("wheel", g_cursor.x, g_cursor.y, intern_step);
		}
	}
}

function on_mouse_leave() {
	g_resizing.on_mouse("leave", -1, -1);
	g_cursor.onMouse("leave");
	if(brw.album_Rclicked_index>-1 && !g_avoid_on_mouse_leave) brw.album_Rclicked_index = -1;
	else g_avoid_on_mouse_leave=false;

    if(properties.showscrollbar && g_scrollbar && g_scrollbar.isVisible) {
        g_scrollbar.check("leave", 0, 0);
    }

    // buttons
    if(g_showlist.idx > -1) {
		g_showlist.check("leave", -1, -1);
    }

    brw.on_mouse("leave", 0, 0);

	g_cursor.x = 0;
    g_cursor.y = 0;

    g_ishover = false;
    brw.repaint();
}

//=================================================// Fonts & Colors

function get_colors() {
	get_colors_global();
	dark = {
		normal_txt : GetGrey(240),
		faded_txt : GetGrey(210),
		progressbar_linecolor1 : GetGrey(255,25),
		progressbar_linecolor2 : GetGrey(255,0),
		progressbar_color_bg_off : GetGrey(0,0),
		progressbar_color_bg_on : GetGrey(255,25),
		progressbar_color_shadow : GetGrey(0,6),
		albumartprogressbar_color_rectline : GetGrey(255,30),
		albumartprogressbar_color_overlay : GetGrey(255,30),
		showlist_selected_grad1 : GetGrey(255,0),
		showlist_selected_grad2 : GetGrey(255,45),
		showlist_selected_grad2_play : GetGrey(255,30),
		g_color_flash_bg : GetGrey(255,40),
		g_color_flash_rectline : GetGrey(255,71),
		showlist_close_bg : GetGrey(255),
		rating_icon_on : GetGrey(255),
		rating_icon_off : GetGrey(255,60),
		rating_icon_border : GetGrey(0,0),
		showlist_close_icon : GetGrey(255),
		showlist_close_iconhv : GetGrey(0),
		border_color : GetGrey(255,30),
		albumartprogressbar_overlay : GetGrey(255,30),
	}
	light = {
		normal_txt : GetGrey(0),
		faded_txt : GetGrey(70),
		progressbar_linecolor1 : GetGrey(0,50),
		progressbar_linecolor2 : GetGrey(255,0),
		progressbar_color_bg_off : GetGrey(255,0),
		progressbar_color_bg_on : GetGrey(255,70),
		progressbar_color_shadow : GetGrey(0,4),
		albumartprogressbar_color_rectline : GetGrey(0,40),
		albumartprogressbar_color_overlay : GetGrey(0,80),
		showlist_selected_grad1 : GetGrey(255,0),
		showlist_selected_grad2 : GetGrey(0,36),
		showlist_selected_grad2_play : GetGrey(0,26),
		g_color_flash_bg : GetGrey(0,15),
		g_color_flash_rectline : GetGrey(0,46),
		showlist_close_bg : GetGrey(0),
		rating_icon_on : GetGrey(0),
		rating_icon_off : GetGrey(0,30),
		rating_icon_border : GetGrey(0,0),
		showlist_close_icon : GetGrey(0,165),
		showlist_close_iconhv : GetGrey(255),
		border_color : GetGrey(0,60),
		border_color_colored : GetGrey(0,20),
		border_color_colored_darklayout : GetGrey(255,30),
		albumartprogressbar_overlay : GetGrey(0,80),
	}
	colors.showlist_arrow = colors.showlist_bg;
	if(properties.darklayout){
		switch (globalProperties.colorsMainPanel) {
			case 1: //Dark and Album Art
				colors.showlist_bg = GetGrey(25, 70);
				colors.showlist_arrow = GetGrey(25,255);
				colors.showlist_border_color = GetGrey(255,30);
				break;

			case 2: //Dark and Coal and Album Art
				colors.showlist_bg = GetGrey(25, 70);
				colors.showlist_border_color = GetGrey(255,50);
				break;

			default: //Pure dark (Main color for tracklist is default grey)
				colors.showlist_bg = GetGrey(25);
				colors.showlist_arrow = GetGrey(25,255);
				colors.showlist_border_color = GetGrey(255,30);
				break;
		}

		colors.flash_bg = GetGrey(255,40);
		colors.flash_rectline = GetGrey(255,71);

		image_playing_playlist = now_playing_progress1;

		colors.headerbar_settings_bghv = GetGrey(255,40);
		colors.headerbar_resize_btn = GetGrey(255,200);
		colors.headerbar_resize_btnhv = GetGrey(255);
		colors.no_headerbar_top = GetGrey(0,0);

		colors.albumartprogressbar_txt = GetGrey(255);
		colors.albumartprogressbar_overlay = GetGrey(0,80);
		colors.albumartprogressbar_rectline = GetGrey(255,40);

		colors.cover_hoverOverlay = GetGrey(0,155);
		colors.covergrad_hoverOverlay = GetGrey(0,255);
		colors.cover_rectline = GetGrey(255,20);
		colors.cover_nocover_rectline = GetGrey(255,45);
		colors.play_bt = GetGrey(255);
		
		colors.cover_ellipse_before_rectline = GetGrey(255,30);
		colors.cover_ellipse_nowplaying_rectline = GetGrey(255,30);
		colors.cover_ellipse_after_rectline = GetGrey(255,10);
		colors.cover_ellipse_notloaded_rectline = GetGrey(255,50);
		colors.cover_ellipse_nowplaying = GetGrey(0,150);
		colors.cover_ellipse_hover = GetGrey(0,220);

		colors.nowplaying_animation_circle = GetGrey(255,50);
		colors.nowplaying_animation_line = GetGrey(255,35);

		properties.CoverShadowOpacity = (255-properties.default_CoverShadowOpacity)*0.2+properties.default_CoverShadowOpacity;

		colors.cover_shadow = GetGrey(0, properties.CoverShadowOpacity);
		colors.cover_shadow_hover = GetGrey(0, (255-properties.CoverShadowOpacity)*2/3+properties.CoverShadowOpacity);
		colors.cover_shadow_bg = GetGrey(255);

		colors.cover_date_bg = GetGrey(255,185);
		colors.cover_date_txt = GetGrey(0);
		colors.cover_date_bg_fast = GetGrey(0,155);
		colors.cover_date_txt_fast = GetGrey(255,155);
		colors.dragcover_overlay = GetGrey(0,85);
		colors.dragcover_rectline = GetGrey(255,40);
		colors.dragcover_itemsbg = GetGrey(240,255);
		colors.dragcover_itemstxt = GetGrey(0);

		colors.showlist_color_overlay = GetGrey(0,80);
		colors.showlist_close_bg = GetGrey(255);
		colors.showlist_close_icon =  GetGrey(255);
		colors.showlist_close_iconhv =  GetGrey(0);
		colors.showlist_selected_grad1=GetGrey(255,0);
		colors.showlist_selected_grad2=GetGrey(255,45);
		colors.showlist_selected_grad2_play=GetGrey(255,30);
		colors.showlist_scroll_btns_bg = GetGrey(255);
		colors.showlist_scroll_btns_icon = GetGrey(0);
		colors.showlist_dragtrackbg = GetGrey(255,175);
		colors.showlist_dragitemstxt = GetGrey(0);
		
		colors.overlay_on_hover = GetGrey(0,130);
	} else {
		switch (globalProperties.colorsMainPanel) {
			case 1: //White and Album Art
				colors.showlist_bg = GetGrey(255,70);
				colors.showlist_arrow = GetGrey(255,255);
				colors.showlist_border_color = GetGrey(210);
				break;

			case 2: //White and Grey and Album Art
				colors.showlist_bg = GetGrey(0,10);
				colors.showlist_border_color = GetGrey(210);
				break;

			default: //Pure white (Main color for tracklist is default white)
				colors.showlist_bg = GetGrey(255);
				colors.showlist_arrow = GetGrey(255,255);
				colors.showlist_border_color = GetGrey(210);
				break;
		}

		colors.flash_bg = GetGrey(0,10);
		colors.flash_rectline = GetGrey(0,41);

		image_playing_playlist = now_playing_img1;

		colors.headerbar_settings_bghv = GetGrey(230);
		colors.headerbar_resize_btn = GetGrey(0,120);
		colors.headerbar_resize_btnhv = GetGrey(0);
		colors.no_headerbar_top = GetGrey(255);

		colors.albumartprogressbar_txt = GetGrey(255);
		colors.albumartprogressbar_overlay = GetGrey(0,80);
		colors.albumartprogressbar_rectline = GetGrey(0,40);

		colors.cover_hoverOverlay = GetGrey(0,155);
		colors.covergrad_hoverOverlay = GetGrey(0,255);
		colors.cover_rectline = GetGrey(0,25);
		colors.cover_nocover_rectline = GetGrey(0,35);
		colors.play_bt = GetGrey(255);
		
		colors.cover_ellipse_before_rectline = GetGrey(255,30);
		colors.cover_ellipse_nowplaying_rectline = GetGrey(255,30);
		colors.cover_ellipse_after_rectline = GetGrey(255,10);
		colors.cover_ellipse_notloaded_rectline = GetGrey(0,25);
		colors.cover_ellipse_nowplaying = GetGrey(0,150);
		colors.cover_ellipse_hover = GetGrey(0,160);

		colors.nowplaying_animation_circle = GetGrey(0,20);
		colors.nowplaying_animation_line = GetGrey(0,35);

		properties.CoverShadowOpacity = properties.default_CoverShadowOpacity;
		colors.cover_shadow = GetGrey(0, properties.CoverShadowOpacity);
		colors.cover_shadow_hover = GetGrey(0, (255-properties.CoverShadowOpacity)*0.15+properties.CoverShadowOpacity);
		colors.cover_shadow_bg = GetGrey(255);

		colors.cover_date_bg = GetGrey(0,115);
		colors.cover_date_txt = GetGrey(255);
		colors.cover_date_bg_fast = GetGrey(0,155);
		colors.cover_date_txt_fast = GetGrey(255,155);
		colors.dragcover_overlay = GetGrey(0,85);
		colors.dragcover_rectline = GetGrey(0,105);
		colors.dragcover_itemsbg = GetGrey(20);
		colors.dragcover_itemstxt = GetGrey(255);

		colors.showlist_color_overlay = GetGrey(0,80);
		colors.showlist_close_bg = GetGrey(0);
		colors.showlist_close_icon =  GetGrey(0,165);
		colors.showlist_close_iconhv =  GetGrey(255);
		colors.showlist_selected_grad1=GetGrey(255,0);
		colors.showlist_selected_grad2=GetGrey(0,36);
		colors.showlist_selected_grad2_play=GetGrey(0,26);
		colors.showlist_scroll_btns_bg = GetGrey(30);
		colors.showlist_scroll_btns_icon = GetGrey(255);
		colors.showlist_dragtrackbg = GetGrey(0,175);
		colors.showlist_dragitemstxt = GetGrey(255);
		
		colors.overlay_on_hover = GetGrey(0,130);		
	}
}

function on_font_changed() {
    updateBrowserFonts();
    invalidateBrowserText();
	brw.on_font_changed(true);
	g_showlist.onFontChanged();
	brw.get_metrics_called = false;
	g_filterbox.onFontChanged();
	on_size(window.Width, window.Height);
}

function on_colours_changed() {
    get_colors();
	brw.refresh_thumbnails();
	brw.refresh_shadows();
	brw.refreshDates();	
	g_showlist.setImages();
	g_filterbox.on_init();
	g_headerbar.onColorsChanged();
	brw.setResizeButton(EoleScaling.scale(65),EoleScaling.scale(14));
	if(g_scrollbar.isVisible) g_scrollbar.setCursorButton();
    brw.repaint();
}


function on_script_unload() {
    stopGraphicBrowserProgressTimer();
    for(var t = 0; t < get_albums_timer.length; t++) clearTimeout(get_albums_timer[t]);
    get_albums_timer = [];
    //brw.resetTimer();
}

//=================================================// Playback Callbacks =================================================
function on_playback_pause(state) {
	if(globalProperties.smoothProgress !== true) return;
	startGraphicBrowserProgressTimer();
	repaintGraphicBrowserPlayingRow();
}

function on_playback_stop(reason) {
	stopGraphicBrowserProgressTimer();
	g_seconds = 0;
	g_progress_seconds = 0;
	g_showlist.CheckIfPlaying();
	if(window.IsVisible) {
		if(g_showlist.idx > -1) {
			if(g_showlist.y > 0 - g_showlist.h && g_showlist.y < wh) {
				brw.repaint();
			}
		}
		switch(reason) {
		case 0: // user stop
		case 1: // eof (e.g. end of playlist)
			// update wallpaper
			if(properties.showwallpaper) {
				g_wallpaperImg = setWallpaperImg(globalProperties.default_wallpaper, null);
			};
			brw.repaint();
			break;
		case 2: // starting_another (only called on user action, i.e. click on next button)
			break;
		};
	}
}

function on_playback_new_track(metadb) {
	g_showlist.CheckIfPlaying();
	g_seconds = 0;
	if(globalProperties.smoothProgress === true) {
		g_progress_seconds = 0;
		startGraphicBrowserProgressTimer();
	}
	try{
		playing_track_playcount = TF.play_count.Eval();
	} catch(e){}
	if(window.IsVisible){
		if((properties.followNowPlaying && !getRightPlaylistState()) || g_showlist.isPlaying || FocusOnNowPlaying && !brw.firstInitialisation) {

			if(plman.ActivePlaylist!=plman.PlayingPlaylist && (properties.followNowPlaying && !getRightPlaylistState())) {
				plman.ActivePlaylist = plman.PlayingPlaylist;
			}

			var isFound = brw.seek_track(metadb);
			if(!isFound) {
				if((properties.followNowPlaying && !getRightPlaylistState()) || FocusOnNowPlaying && !brw.firstInitialisation){
					FocusOnNowPlaying = true;
					if(fb.GetNowPlaying()) {
						brw.populate(18);
					} else {
						timers.showItem = setTimeout(function(){
							brw.populate(19);
							clearTimeout(timers.showItem);
							timers.showItem=false;
						}, 200);
					}
				}
			}
		}
		if(properties.showwallpaper) {
			g_wallpaperImg = setWallpaperImg(globalProperties.default_wallpaper, metadb);
		}
		timers.updateHeaderText = setTimeout(function(){
			g_headerbar.setDisplayedInfo();
			brw.repaint();
			clearTimeout(timers.updateHeaderText);
			timers.updateHeaderText=false;
		}, 200);
		brw.repaint();
	} else {
		update_headerbar = true;
		update_wallpaper = true;
	}
}

function on_playback_time(time) {
	g_seconds = time;
	if(globalProperties.smoothProgress === true && !g_progress_timer && !fb.IsPaused) startGraphicBrowserProgressTimer();
	if(window.IsVisible) {
		if(g_showlist.idx > -1 && g_showlist.playing_row_w>0) {
			if(g_showlist.y > 0 - g_showlist.h && g_showlist.y < wh && g_showlist.playing_row_y>0) {
				brw.RepaintRect(g_showlist.playing_row_x, g_showlist.playing_row_y, g_showlist.playing_row_w+4, g_showlist.playing_row_h+4);
			}
		}
	}
}
function on_playback_seek(time) {
	g_seconds = time;
	if(globalProperties.smoothProgress === true) g_progress_seconds = time;
	if(window.IsVisible) {
		if(g_showlist.idx > -1 && g_showlist.playing_row_w>0) {
			if(g_showlist.y > 0 - g_showlist.h && g_showlist.y < wh) {
				brw.RepaintRect(g_showlist.playing_row_x, g_showlist.playing_row_y, g_showlist.playing_row_w+4, g_showlist.playing_row_h+4);
			}
		}
	}
}

//=================================================// Playlist Callbacks
function on_playlist_switch() {
	if(brw.followActivePlaylist){
		if(!g_avoid_on_playlist_switch) {
			if(window.IsVisible) {
				if(!g_avoid_on_playlists_changed) {
					var new_SourcePlaylistIdx = brw.calculateSourcePlaylist();
				}
				if(new_SourcePlaylistIdx!=brw.SourcePlaylistIdx){
					if(window.IsVisible) brw.populate(20);
					else set_update_function('brw.populate(20);');
					g_avoid_on_items_added=true;
					g_avoid_on_items_removed=true;
				}
				timers.avoidCallbacks && clearTimeout(timers.avoidCallbacks);
				timers.avoidCallbacks = setTimeout(function() {
					g_avoid_on_items_added=false;
					g_avoid_on_items_removed=false;
					clearTimeout(timers.avoidCallbacks);
					timers.avoidCallbacks = false;
				}, 30);
			}
		} else g_avoid_on_playlist_switch = false;
	}
}
function on_playlist_items_reordered(playlist) {
	source_playlist_idx = brw.calculateSourcePlaylist();
	if(brw.followActivePlaylist || source_playlist_idx==playlist){
		if(window.IsVisible) {
			if(playlist==brw.SourcePlaylistIdx) brw.populate(21);
			set_update_function("");
		} else set_update_function('on_playlist_items_reordered('+playlist+')');
	}
}
function on_playlists_changed() {
	new_playlist_idx = brw.calculateSourcePlaylist();
	if(new_playlist_idx!=brw.SourcePlaylistIdx && !g_avoid_on_playlists_changed) brw.populate(46);
	if(brw.followActivePlaylist){
		if(!g_avoid_on_playlists_changed){
			if(window.IsVisible) {
				if(properties.DragToPlaylist) g_plmanager.setPlaylistList();
				set_update_function("");
			} else {
				set_update_function('on_playlists_changed();');
				if(properties.DropInplaylist) g_plmanager.refresh_required = true;
			}
		}
	}
	if(!window.IsVisible) {
		if(properties.DropInplaylist) g_plmanager.refresh_required = true;
	}
}
function on_playlist_items_selection_change() {
    if(window.IsVisible) brw.repaint();
	else g_showlist.resetSelection();
};

function on_playlist_items_added(playlist) {
	source_playlist_idx = brw.calculateSourcePlaylist();
	if(brw.followActivePlaylist || source_playlist_idx==playlist){
		if(!g_avoid_on_items_added){
			g_avoid_on_items_removed=true;
			g_avoid_on_playlist_switch=true;
			//brw.calculateSourcePlaylist();
			if(playlist==source_playlist_idx && !brw.external_dragging) {
				if(!window.IsVisible) set_update_function("brw.populate(22)");
				else {
					brw.populate(22,false,true);
					set_update_function("");
				}
			}
			timers.avoidCallbacks && clearTimeout(timers.avoidCallbacks);
			timers.avoidCallbacks = setTimeout(function() {
				g_avoid_on_items_removed=false;
				g_avoid_on_playlist_switch=false;
				clearTimeout(timers.avoidCallbacks);
				timers.avoidCallbacks = false;
			}, 30);
		}
	}
}

function on_playlist_items_removed(playlist) {
	source_playlist_idx = brw.calculateSourcePlaylist();
	if(brw.followActivePlaylist || source_playlist_idx==playlist){
		if(!g_avoid_on_items_removed && !g_avoid_on_playlists_changed){
			g_avoid_on_items_added=true;
			g_avoid_on_playlist_switch=true;
			if(playlist==source_playlist_idx && !brw.external_dragging) {
				if(!window.IsVisible) set_update_function("brw.populate(23)");
				else {
					brw.populate(23,false,true);
					set_update_function("");
				}
			}
			timers.avoidCallbacks && clearTimeout(timers.avoidCallbacks);
			timers.avoidCallbacks = setTimeout(function() {
				g_avoid_on_items_added=false;
				g_avoid_on_playlist_switch=false;
				clearTimeout(timers.avoidCallbacks);
				timers.avoidCallbacks = false;
			}, 30);
		}
	}
}
function on_library_items_added() {
	if(LibraryItems_counter<1) {
		LibraryItems_counter = fb.GetLibraryItems().Count;
		brw.repaint();
	}
	if(brw_populate_callID == 'on_metadb_changed') {
		timer.reset(timer.populate, 0);
		brw_populate_callID = '';
	}
};
function on_metadb_changed(metadbs, fromhook) {
	if(window.IsVisible) {
		playing_track_new_count = parseInt(playing_track_playcount,10)+1;
		try{
			if(fb.IsPlaying && metadbs.Count==1 && metadbs[0].RawPath==fb.GetNowPlaying().RawPath && TF.play_count.Eval()==(playing_track_new_count)) {
				playing_track_playcount = playing_track_new_count;
				return;
			}
			if(metadbs.Count==1 && TrackType(metadbs[0])>=3) return;

		} catch(e){}

		if(g_rating_updated || fromhook) { // no repopulate if tag update is from rating click action in playlist
			g_rating_updated = false;
			return;
		};
		//if(brw.SourcePlaylistIdx==plman.ActivePlaylist){
			g_showlist.avoid_sending_album_infos = true;
			timer.brw_populate('on_metadb_changed',false,true);
			//brw.populate(32,false,true);
			return;
		//}
		var columnsOffset_saved = g_showlist.columnsOffset;
		// refresh meta datas of the grid
		var total = brw.groups.length;

		var item;
		var str = "";
		var arr = [];
		for(var i=0; i < total; i++) {
			item = brw.groups[i].metadb;
			str = TF.meta_changed.EvalWithMetadb(item);
			arr = str.split(" ^^ ");
			if(brw.groups[i].artist != arr[0]){
				brw.groups[i].artist = arr[0];
				refresh = true;
			}
			if(brw.groups[i].album != arr[1]){
				brw.groups[i].album = arr[1];
				refresh = true;
			}
		}
		// refresh rows of the active showList if this one is expanded
		var idx = g_showlist.idx;
		if(idx > -1) {
			var playlist = brw.groups[idx].pl;
			g_showlist.calcHeight(playlist, idx, undefined, true, false);
			g_showlist.setColumnsOffset(columnsOffset_saved);
			g_showlist.getHeaderInfos(true);
		}
		brw.repaint();
	} else {
		if(g_avoid_on_metadb_changed || fromhook) {
			g_avoid_on_metadb_changed = false;
			return;
		}
		Update_Required_function = 'brw.populate(24);';
	}
}

function on_drag_enter(action, x, y, mask) {
	action.Effect = 0;
}

function on_drag_leave() {
	g_lbtn_click = false;
	g_resizing.on_mouse("lbtn_up", 0, 0, null);
	if(properties.DragToPlaylist) {
		len = g_plmanager.playlists.length;
		for(var i = 0; i < len ; i++) {
			if(g_plmanager.playlists[i].type==2) {
				g_plmanager.playlists[i].checkstate("move", -1, -1, i);
			}
		}
		g_plmanager.checkstate("move", -1, -1);
		g_cursor.x = g_cursor.y = -1;
		brw.repaint();
	}
}

function on_drag_drop(action, x, y, mask) {
	g_lbtn_click = false;
	if(g_dragA || g_dragR) {
		g_resizing.on_mouse("lbtn_up", 0, 0, null);
	}
	action.Effect = 0;
	brw.click_down = false;
	if(properties.DragToPlaylist) g_plmanager.checkstate("up", x, y);
	brw.on_mouse("lbtn_up", x, y);
	brw.repaint();
}

function on_drag_over(action, x, y, mask) {
	if(!(g_dragA || g_dragR)) {
		action.Effect = 0;
		return;
	}
    if(x == g_cursor.x && y == g_cursor.y) return true;
	if(properties.DragToPlaylist) g_plmanager.checkstate("move", x, y);
	try{
		//action.Text = "Insert";
	} catch(e){}
    g_cursor.x = x;
    g_cursor.y = y;
}
function on_notify_data(name, info) {
    if (name === "side_panels_resized") { repaintSideResize(); return; }
    if (EoleScaling.onNotify(name, info)) { refreshBrowserScale(); return; }
    switch(name) {
		case "smoothProgressChanged":
			window.SetProperty("GLOBAL Smooth progress bars", info === true);
			applySmoothProgressSetting(info === true);
		break;
		case "setGlobalParameter":
			setGlobalParameter(info[0],info[1]);
		break;			
		case "use_lastfm_play_count":
			globalProperties.use_lastfm_play_count = info;
			window.SetProperty("GLOBAL use Last.fm play counts", globalProperties.use_lastfm_play_count);
			window.Reload();
		break;
		case "use_ratings_file_tags":
			globalProperties.use_ratings_file_tags = info;
			window.SetProperty("GLOBAL use ratings in file tags", globalProperties.use_ratings_file_tags);
			window.Reload();
		break;
		case "colors":
			if(layout_state.isEqual(0)) {
				globalProperties.colorsMainPanel = info;
				window.SetProperty("GLOBAL colorsMainPanel", globalProperties.colorsMainPanel);
				properties.showListColored = (globalProperties.colorsMainPanel!=0);
				properties.AlbumArtProgressbar = (globalProperties.colorsMainPanel!=0);
				window.SetProperty("TRACKLIST Blurred album art progress bar", properties.AlbumArtProgressbar);
				window.SetProperty("TRACKLIST Color according to albumart", properties.showListColored);
				get_colors();
				g_showlist.reset();
				brw.repaint();
			}
		break;
		case "Right_panel_follow_cursor":
			properties.right_panel_follow_cursor = info;
			window.SetProperty("_MAINPANEL: right_panel_follow_cursor", properties.right_panel_follow_cursor);
			g_showlist.refresh();
			brw.refresh_thumbnails();
			brw.repaint();
			break;
		case "MemSolicitation":
			globalProperties.mem_solicitation = info;
			window.SetProperty("GLOBAL memory solicitation", globalProperties.mem_solicitation);
			window.Reload();
		break;
		case "showFiltersTogglerBtn":
			properties.displayToggleBtns=info;
			window.SetProperty("_DISPLAY: Toggle buttons", properties.displayToggleBtns);
			brw.repaint();
		break;
		case "thumbnailWidthMax":
			globalProperties.thumbnailWidthMax = Number(info);
			window.SetProperty("GLOBAL thumbnail width max", globalProperties.thumbnailWidthMax);
		break;
		case "coverCacheWidthMax":
			globalProperties.coverCacheWidthMax = Number(info);
			window.SetProperty("GLOBAL cover cache width max", globalProperties.coverCacheWidthMax);
		break;
		case "Randomsetfocus":
			randomStartTime = Date.now();
		break;
		case "UpdatePlaylists":
			brw.setSourcePlaylist();
		break;
		case "nowPlayingTrack":
			g_avoid_on_playlist_switch = true;
		break;
		case "left_filter_state":
			properties.leftFilterState = info;
			window.SetProperty("MAINPANEL Left filter state", properties.leftFilterState);
		break;
		case "titlebar_search":
			//brw.forceActivePlaylist = true;
			//g_filterbox.inputbox.text = info;
			//g_filterbox.inputbox.on_char(0);
		break;
		case "set_font":
			globalProperties.fontAdjustement = info;
			window.SetProperty("GLOBAL Font Adjustement", globalProperties.fontAdjustement),
			on_font_changed();
			if(g_showlist.idx>=0){
				playlist = brw.groups[g_showlist.idx].pl;
				g_showlist.calcHeight(playlist, g_showlist.idx);
				g_showlist.reset(g_showlist.idx, g_showlist.rowIdx);
			}
			brw.repaint();
		break;
		case "rating_album_updated":
			g_rating_updated=true;
		break;
		case "rating_updated":
			g_rating_updated=true;
			if(properties.showRating && g_showlist.idx > -1){
				if(window.IsVisible && !timers.ratingUpdate){
					timers.ratingUpdate = setTimeout(function(){
						g_showlist.refreshRows();
						brw.repaint();
						clearTimeout(timers.ratingUpdate);
						timers.ratingUpdate=false;
					}, 300);
				} else set_update_function("g_showlist.refresh();brw.repaint();");
			}
		break;
		case "refresh_filters":
			timers.ratingUpdate = setTimeout(function(){
				g_avoid_history = true;
				clearTimeout(timers.ratingUpdate);
				timers.ratingUpdate=false;
			}, 300);
		break;
		case "reset_filters":
			g_filterbox.clearInputbox();
		break;
		case "nowplayinglib_state":
			nowplayinglib_state.value=info;
			if(nowplayinglib_state.isActive()) {
				g_resizing.resizing_right = true;
				properties.showInLibrary = properties.showInLibrary_RightPlaylistOn;
				brw.calculateSourcePlaylist();
				/*selection_idx = brw.getSelectionPlaylist();
				if(plman.ActivePlaylist!=selection_idx) {
					plman.ActivePlaylist = selection_idx;
				}
				selection_idx = brw.getSelectionPlaylist();
				brw.calculateSourcePlaylist();
				if(selection_idx != brw.SourcePlaylistIdx){
					playlist_items = plman.GetPlaylistItems(brw.SourcePlaylistIdx);
					plman.ClearPlaylist(selection_idx);
					plman.InsertPlaylistItems(selection_idx, 0, playlist_items);
					playlist_items = undefined;
				}*/
			} else {
				g_resizing.resizing_right = false;
				properties.showInLibrary = properties.showInLibrary_RightPlaylistOff;
				brw.calculateSourcePlaylist();
			}
		break;
		case "nowplayingplaylist_state":
			nowplayingplaylist_state.value=info;
		break;
		case "nowplayingbio_state":
			nowplayingbio_state.value=info;
		break;
		case "nowplayinglyrics_state":
			nowplayinglyrics_state.value=info;
		break;
		case "nowplayingvisu_state":
			nowplayingvisu_state.value=info;
		break;
		case "trackinfostext_state":
			trackinfostext_state.value=info;
			g_showlist.refresh();
		break;		
		case "trackinfoslib_state":
			trackinfoslib_state.value=info;
			if(getRightPlaylistState()) {
				//g_resizing.resizing_right = true;
				properties.showInLibrary = properties.showInLibrary_RightPlaylistOn;
				brw.calculateSourcePlaylist();
			} else {
				//g_resizing.resizing_right = false;
				properties.showInLibrary = properties.showInLibrary_RightPlaylistOff;
				brw.calculateSourcePlaylist();
			}
			g_showlist.refresh();
			brw.refresh_thumbnails();
		break;
		case "trackinfosplaylist_state":
			trackinfosplaylist_state.value=info;
		break;
		case "trackinfosbio_state":
			trackinfosbio_state.value=info;
		break;
		case "trackinfoslyrics_state":
			trackinfoslyrics_state.value=info;
		break;
		case "trackinfosvisu_state":
			trackinfosvisu_state.value=info;
		break;
		case "stopFlashNowPlaying":
			brw.stopFlashNowPlaying();
			brw.repaint();
		break;
		case "library_dark_theme":
			properties.darklayout = info;
			window.SetProperty("_DISPLAY: Dark layout", properties.darklayout);
			on_colours_changed();
			if(properties.darklayout) g_wallpaperImg = setWallpaperImg(globalProperties.default_wallpaper, fb.IsPlaying ? fb.GetNowPlaying() : null);
			brw.repaint();
		break;
		case "wallpaperVisibilityGlobal":
		case "wallpaperVisibility":
			if(window.IsVisible || name=="wallpaperVisibilityGlobal") toggleWallpaper(info);
		break;
		case "wallpaperBlurGlobal":
		case "wallpaperBlur":
			if(window.IsVisible || name=="wallpaperBlurGlobal") toggleBlurWallpaper(info);
		break;
		case "DiskCacheState":
			globalProperties.enableDiskCache = info;
			window.SetProperty("COVER Disk Cache", globalProperties.enableDiskCache);
			brw.repaint();
		break;
		case "LoadAllCoversState":
			globalProperties.load_covers_at_startup = info;
			window.SetProperty("COVER Load all at startup", globalProperties.load_covers_at_startup);
		break;
		case "LoadAllArtistImgState":
			globalProperties.load_artist_img_at_startup = info;
			window.SetProperty("ARTIST IMG Load all at startup", globalProperties.load_artist_img_at_startup);
		break;
		case "libraryfilter_state":
			libraryfilter_state.value=info;
			g_resizing.resizing_left = libraryfilter_state.isActive();
		break;
		case "RefreshImageCover":
			//if(window.IsVisible) brw.refresh_all_images();
			//else set_update_function('brw.refresh_all_images();');
			brw.refresh_all_images();
			var metadb = new FbMetadbHandleList(info);
			g_image_cache.resetMetadb(metadb[0])
		break;
		/*case "seek_nowplaying_in_current":
			brw.seek_track(info);
		break;*/
        case "FocusOnTrack":
			if(window.IsVisible && !avoidShowNowPlaying){
				avoidShowNowPlaying = true;
				brw.focus_on_track(info);
				if(timers.avoidShowNowPlaying) clearTimeout(timers.avoidShowNowPlaying);
				timers.avoidShowNowPlaying = setTimeout(function() {
					avoidShowNowPlaying = false;
					FocusOnNowPlaying = false;
					clearTimeout(timers.avoidShowNowPlaying);
					timers.avoidShowNowPlaying = false;
				}, 500);
			}
            break;
        case "FocusOnNowPlayingForce":
        case "FocusOnNowPlaying":
			if(window.IsVisible && (!getRightPlaylistState() || name=='FocusOnNowPlayingForce') && !avoidShowNowPlaying){
				brw.followActivePlaylist_temp = !properties.showInLibrary;
				avoidShowNowPlaying = true;
				if(info!=null) {
					brw.focus_on_nowplaying(info);
				} else {
					FocusOnNowPlaying = true;
					clearTimeout(timers.showItem);
					timers.showItem = setTimeout(function(){
						FocusOnNowPlaying = false;
						clearTimeout(timers.showItem);
						timers.showItem = false;
					}, 2000);
				}
				//}
				if(timers.avoidShowNowPlaying) clearTimeout(timers.avoidShowNowPlaying);
				timers.avoidShowNowPlaying = setTimeout(function() {
					avoidShowNowPlaying = false;
					FocusOnNowPlaying = false;
					clearTimeout(timers.avoidShowNowPlaying);
					timers.avoidShowNowPlaying = false;
				}, 500);
			}
            break;
        case "WSH_panels_reload":
			window.Reload();
            break;
		case "hereIsGenreList":
			applyGenreCacheFromJson(info);
			break;
		case "avoid_on_playlists_changed":
			g_avoid_on_playlists_changed=info;
			break;
		case "giveMeGenreList":
			if(!timers.returnGenre && !g_genre_cache.isEmpty()){
				timers.returnGenre=true;
				timers.returnGenre = setTimeout(function() {
					clearTimeout(timers.returnGenre);
					timers.returnGenre=false;
					window.NotifyOthers("hereIsGenreList",JSON_stringify(g_genre_cache));
				}, 150);
			}
            break;
    }
}

//=================================================// Keyboard Callbacks

function on_char(code) {
    // inputBox
    if(brw.showFilterBox && properties.showheaderbar  && g_filterbox.inputbox.visible) {
        g_filterbox.on_char(code);
    }
};

function on_key_up(vkey) {
    // inputBox
    if(brw.showFilterBox && properties.showheaderbar  && g_filterbox.inputbox.visible) {
        g_filterbox.on_key("up", vkey);

    }
};

function on_key_down(vkey) {
    var mask = GetKeyboardMask();
	var active_filterbox = false;
    // inputBox
    if(brw.showFilterBox && properties.showheaderbar  && g_filterbox.inputbox.visible) {
		active_filterbox = g_filterbox.inputbox.isActive();
        g_filterbox.on_key("down", vkey);
    }
	if (mask == KMask.none) {
		switch (vkey) {
		case VK_F2:
			break;
		case VK_F3:
			//brw.showNowPlaying();
			break;
		case VK_F5:
			brw.repaint();
			break;
		case VK_F6:
			break;
		case VK_TAB:
			break;
		case VK_BACK:
			break;
		case VK_ESCAPE:
			if(active_filterbox) g_filterbox.clearInputbox();
			else if(g_uihacks.getFullscreenState()) g_uihacks.toggleFullscreen();
			break;
		case 222:
			break;
		case VK_UP:
			on_mouse_wheel(1);
			break;
		case VK_DOWN:
			on_mouse_wheel(-1);
			break;
		case VK_PGUP:
			scroll-=brw.totalRowsVis*brw.rowHeight;
			scroll=g_scrollbar.check_scroll(scroll);
			g_scrollbar.setCursor(0, 0, scroll);
			break;
		case VK_PGDN:
			scroll+=brw.totalRowsVis*brw.rowHeight;
			scroll=g_scrollbar.check_scroll(scroll);
			g_scrollbar.setCursor(0, 0, scroll);
			break;
		case VK_RETURN:
			// play/enqueue focused item
			break;
		case VK_END:
			scroll=brw.rowHeight*brw.rowsCount + g_showlist.h;
			scroll=g_scrollbar.check_scroll(scroll);
			g_scrollbar.setCursor(0, 0, scroll);
			break;
		case VK_HOME:
			scroll=0;
			g_scrollbar.setCursor(0, 0, scroll);
			break;
		case VK_DELETE:
			if(g_showlist.haveSelectedRows()){
				var metadblist_selection = plman.GetPlaylistSelectedItems(brw.getSourcePlaylist());
				if(!plman.IsAutoPlaylist(brw.getSourcePlaylist()) && metadblist_selection.Count>0) {
					function delete_confirmation(status, confirmed) {
						if(confirmed){
							plman.RemovePlaylistSelection(brw.getSourcePlaylist(), false);
							plman.SetPlaylistSelectionSingle(brw.getSourcePlaylist(), plman.GetPlaylistFocusItemIndex(brw.getSourcePlaylist()), true);
						}
					}
					var QuestionString = 'Delete '+metadblist_selection.Count+' selected file(s) from current library selection ?';
					HtmlDialog("Please confirm", QuestionString, 'Yes', 'No', delete_confirmation);
				};
			}
			break;
		};
	} else {
		switch(mask) {
			case KMask.shift:
				switch(vkey) {
					case VK_SHIFT: // SHIFT key alone

						break;
					case VK_UP: // SHIFT + KEY UP

						break;
					case VK_DOWN: // SHIFT + KEY DOWN

						break;
				};
				break;
			case KMask.ctrl:
				if(vkey==65) { // CTRL+A
					if(g_showlist.idx>-1){
						g_showlist.selectAll();
						brw.repaint();
					}
				};
				if(vkey==66) { // CTRL+B
				};
				if(vkey==88) { // CTRL+X
				};
				if(vkey==67) { // CTRL+C

				};
				if(vkey==86) { // CTRL+V

				};
				if(vkey==70) { // CTRL+F
					fb.RunMainMenuCommand("Edit/Search");
				};
				if(vkey==73) { // CTRL+I

				};
				if(vkey==78) { // CTRL+N
					fb.RunMainMenuCommand("File/New playlist");
				};
				if(vkey==79) { // CTRL+O
					fb.RunMainMenuCommand("File/Open...");
				};
				if(vkey==80) { // CTRL+P
					fb.RunMainMenuCommand("File/Preferences");
				};
				if(vkey==83) { // CTRL+S
					fb.RunMainMenuCommand("File/Save playlist...");
				};
				if(vkey==84) { // CTRL+T
				};
				if(vkey == 48 || vkey == 96) { // CTRL+0
				};
				break;
			case KMask.alt:
				switch(vkey) {
				case 65: // ALT+A
					fb.RunMainMenuCommand("View/Always on Top");
					break;
				case VK_ALT: // ALT key alone
					break;
				};
				break;
		};
	};
};
function on_focus(is_focused) {
	if (!is_focused && g_resizing.isResizing()) g_resizing.on_mouse("lbtn_up", -1, -1);
	g_filterbox.on_focus(is_focused)
}
/*function on_item_focus_change(){
    if(fb.GetNowPlaying() && fb.GetFocusItem(true) && fb.GetFocusItem(true).RawPath==fb.GetNowPlaying().RawPath) fb.CursorFollowPlayback=1;
    else if (fb.IsPlaying) fb.CursorFollowPlayback=0;
}*/g_showlist

function on_init() {
    updateBrowserFonts();
	get_colors(); 
    brw = new oBrowser("brw");
	brw.startTimer();

	g_cursor = new oCursor();
	g_headerbar = new oHeaderBar("g_headerbar");
	g_filterbox = new oFilterBox();
	g_filterbox.inputbox.visible = true;
	g_tooltip = new oTooltip('brw');

	g_resizing = new Resizing("graphicbrowser",libraryfilter_state.isActive(),nowplayinglib_state.isActive());

	g_history = new oPlaylistHistory();

    g_showlist = new oShowList("brw");
    g_scrollbar = new oScrollbar("brw");
	brw.dontFlashNowPlaying=true;
    if(properties.DragToPlaylist) g_plmanager = new oPlaylistManager("brw");

	g_image_cache = new oImageCache();
	g_genre_cache = new oGenreCache();

	timer = new oTimers();

	LibraryItems_counter = fb.GetLibraryItems().Count;
	
	if((globalProperties.load_covers_at_startup || globalProperties.load_artist_img_at_startup) && globalProperties.enableDiskCache) {
		populate_with_library_covers(0,"123456789123456789","");
	}
    if(fb.IsPlaying) {
		g_seconds = TF.playback_time_seconds.Eval();
		if(globalProperties.smoothProgress === true) g_progress_seconds = fb.PlaybackTime;
		playing_track_playcount = TF.play_count.Eval();
	}
	startGraphicBrowserProgressTimer();

}

on_init();
