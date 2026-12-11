'use strict';

class DldLastfmBio {
	constructor(state_callback) {
		this.artist;
		this.con = '';
		this.counts = ['', ''];
		this.fo_bio;
		this.func = null;
		this.itemDate = '';
		this.itemValue = ['', '', ''];
		this.pop = '';
		this.pth_bio;
		this.ready_callback = state_callback;
		this.retry = false;
		this.scrobbles = ['', ''];
		this.searchBio = 0;
		this.simArtists = [];
		this.tags = [];
		this.timer = null;
		this.topAlbums = [];
		this.topTracks = [];
		this.xmlhttp = null;
	}

	onStateChange() {
		if (this.xmlhttp != null && this.func != null)
			if (this.xmlhttp.readyState == 4) {
				clearTimeout(this.timer);
				this.timer = null;
				if (this.xmlhttp.status == 200) this.func();
				else {
					if (this.searchBio < 2 || this.searchBio == 2 && this.itemValue[0]) {
						this.searchBio++;
						this.search(this.artist, this.fo_bio, this.pth_bio);
					}
					if (this.searchBio == 3) this.func(true);
				}
			}
	}

	search(p_artist, p_fo_bio, p_pth_bio, force) {
		this.artist = p_artist;
		this.fo_bio = p_fo_bio;
		this.pth_bio = p_pth_bio;
		this.func = null;
		this.xmlhttp = new ActiveXObject('Microsoft.XMLHTTP');
		const URL = this.searchBio == 3 ? 'https://' + server.lfm.server + '/music/' + encodeURIComponent(this.artist) + '/' + encodeURIComponent(this.itemValue[0]) : this.searchBio == 2 ? 'https://www.last.fm/music/' + encodeURIComponent(this.artist) + '/+albums' : 'https://' + (!this.retry ? server.lfm.server : 'www.last.fm') + '/music/' + encodeURIComponent(this.artist) + (this.searchBio ? '/+wiki' : '');
		this.func = this.analyse;
		if (ppt.multiServer && !force && server.urlDone(md5.hashStr(this.artist + this.pth_bio + URL))) return;
		this.xmlhttp.open('GET', URL);
		this.xmlhttp.onreadystatechange = this.ready_callback;
		if (force) this.xmlhttp.setRequestHeader('If-Modified-Since', 'Thu, 01 Jan 1970 00:00:00 GMT');
		if (!this.timer) {
			const a = this.xmlhttp;
			this.timer = setTimeout(() => {
				a.abort();
				this.timer = null;
			}, 30000);
		}
		this.xmlhttp.send();
	}

	analyse(saveOnly) {
		const noWiki = n => /wiki|vikimiz|\u0412\u0438\u043A\u0438|\u7EF4\u57FA/i.test(n);
		if (!saveOnly) {
			doc.open();
			const div = doc.createElement('div');
			div.innerHTML = this.xmlhttp.responseText;
			const r1 = ['Popular this week', 'Beliebt diese Woche', 'Popular esta semana', 'Populaire cette semaine', 'Popolare questa settimana', '\u4eca\u9031\u306e\u4eba\u6c17\u97f3\u697d', 'Popularne w tym tygodniu', 'Mais ouvida na semana', '\u041f\u043e\u043f\u0443\u043b\u044f\u0440\u043d\u043e \u043d\u0430 \u044d\u0442\u043e\u0439 \u043d\u0435\u0434\u0435\u043b\u0435', 'Popul\u00e4rt denna vecka', 'Bu hafta pop\u00fcler olanlar', '\u672c\u5468\u70ed\u95e8'];
			const r2 = ['Popular Now', 'Beliebt Jetzt', 'Popular Ahora', 'Populaire Maintenant', 'Popolare Ora', '\u4eca\u4eba\u6c17', 'Popularne Teraz', 'Popular Agora', '\u041f\u043e\u043f\u0443\u043b\u044f\u0440\u043d\u044b\u0435 \u0441\u0435\u0439\u0447\u0430\u0441', 'Popul\u00e4r Nu', '\u015eimdi Pop\u00fcler', '\u70ed\u95e8 \u73b0\u5728'];
			const topAlb = ['Top Albums: ', 'Top-Alben: ', '\u00c1lbumes M\u00e1s Escuchados: ', 'Top Albums: ', 'Album Pi\u00f9 Ascoltati: ', '\u4eba\u6c17\u30a2\u30eb\u30d0\u30e0: ', 'Najpopularniejsze Albumy: ', '\u00c1lbuns Principais: ', '\u041f\u043e\u043f\u0443\u043b\u044f\u0440\u043d\u044b\u0435 \u0430\u043b\u044c\u0431\u043e\u043c\u044b: ', 'Toppalbum: ', 'En Sevilen Alb\u00fcmler: ', '\u6700\u4f73\u4e13\u8f91: '];
			const topTracks = ['Top Tracks: ', 'Top-Titel: ', 'Temas m\u00e1s escuchados: ', 'Top titres: ', 'Brani pi\u00f9 ascoltati: ', '\u4eba\u6c17\u30c8\u30e9\u30c3\u30af: ', 'Najpopularniejsze utwory: ', 'Faixas principais: ', '\u041b\u0443\u0447\u0448\u0438\u0435 \u043a\u043e\u043c\u043f\u043e\u0437\u0438\u0446\u0438\u0438: ', 'Toppl\u00e5tar: ', 'Pop\u00fcler Par\u00e7alar: ', '\u6700\u4f73\u5355\u66f2: ']
			let i = 0;
			switch (this.searchBio) {
				case 0: {
					const h3 = div.getElementsByTagName('h3');
					const h4 = div.getElementsByTagName('h4');
					const itemName = ['', ''];
					let j = 0;
					$.htmlParse(div.getElementsByTagName('li'), 'className', 'tag', v => this.tags.push($.titlecase(v.innerText.trim()).replace(/\bAor\b/g, 'AOR').replace(/\bDj\b/g, 'DJ').replace(/\bFc\b/g, 'FC').replace(/\bIdm\b/g, 'IDM').replace(/\bNwobhm\b/g, 'NWOBHM').replace(/\bR&b\b/g, 'R&B').replace(/\bRnb\b/g, 'RnB').replace(/\bUsa\b/g, 'USA').replace(/\bUs\b/g, 'US').replace(/\bUk\b/g, 'UK')));
					$.htmlParse(h4, 'className', 'artist-header-featured-items-item-header', v => {
						itemName[j] = v.innerText.trim();
						j++;
					});
					j = 0;
					$.htmlParse(h3, 'className', 'artist-header-featured-items-item-name', v => {
						this.itemValue[j] = v.innerText.trim();
						j++;
					});
					j = 0;
					$.htmlParse(div.getElementsByTagName('p'), 'className', 'artist-header-featured-items-item-aux-text artist-header-featured-items-item-date', v => {
						this.itemDate = v.innerText.trim();
						return true;
					});
					$.htmlParse(h3, 'className', 'catalogue-overview-similar-artists-full-width-item-name', v => {
						this.simArtists.push($.titlecase(v.innerText.trim()))
					});
					$.htmlParse(h4, 'className', 'header-metadata-tnew-title', v => {
						this.scrobbles[j] = $.titlecase(v.innerText.trim());
						j++;
					});
					j = 0;
					$.htmlParse(div.getElementsByTagName('abbr'), 'className', 'intabbr js-abbreviated-counter', v => {
						this.counts[j] = $.titlecase(v.innerText.trim()) + ' \u200b| ' + v.title.trim();
						j++;
					});
					i = 0;
					$.htmlParse(div.getElementsByTagName('td'), 'className', 'chartlist-name', v => {
						this.topTracks.push($.titlecase(v.innerText.trim()));
						i++;
					});
					this.topTracks = this.topTracks.length ? topTracks[cfg.lang.ix] + this.topTracks.join('\u200b, ') : '';
					this.tags = this.tags.length ? 'Top Tags: ' + this.tags.join('\u200b, ') : '';
					if (this.itemValue[1].length) {
						r1.forEach((v, i) => itemName[1] = itemName[1].replace(RegExp(v, 'i'), r2[i]));
						this.pop = '\r\n\r\n' + itemName[1] + ': ' + this.itemValue[1];
					}
					if (this.itemValue[0].length) {
						if (!this.itemValue[1].length) {
							r1.forEach((v, i) => itemName[0] = itemName[0].replace(RegExp(v, 'i'), r2[i]));
						}
						this.pop += (this.itemValue[1].length ? '; ' : '\r\n\r\n') + $.titlecase(itemName[0]) + ': ' + this.itemValue[0];
					}
					this.simArtists = this.simArtists.length ? server.similar[cfg.lang.ix] + this.simArtists.join('\u200b, ') : '';
					doc.close();
					this.searchBio = 1;
					return this.search(this.artist, this.fo_bio, this.pth_bio);
				}
				case 1: {
					let factbox = '';
					this.con = '';
					$.htmlParse(div.getElementsByTagName('div'), 'className', 'wiki-content', v => {
						this.con = server.format(v.innerHTML);
						return true;
					});
					$.htmlParse(div.getElementsByTagName('li'), 'className', 'factbox-item', v => {
						factbox = '';
						factbox = server.format(v.innerHTML.replace(/<\/H4>/gi, ': ').replace(/\s*<\/LI>\s*/gi, ', ').replace(/\s*Show all members\u2026\s*/gi, '')).replace(/\s+/g, ' ').replace(/,$/, '');
						this.con = txt.add([factbox], this.con);
					});
					doc.close();
					if (!this.retry) {
						this.searchBio = 2;
						return this.search(this.artist, this.fo_bio, this.pth_bio);
					}
					break;
				}
				case 2: {
					const popAlbums = [];
					this.topAlbums = [];
					i = 0;
					$.htmlParse(div.getElementsByTagName('h3'), 'className', 'resource-list--release-list-item-name', v => {
						i < 4 ? popAlbums.push($.titlecase(v.innerText.trim())) : this.topAlbums.push($.titlecase(v.innerText.trim()));
						i++;
						if (i == 10) return true;
					});
					doc.close();
					if (popAlbums.length) {
						const mapAlbums = this.topAlbums.map(v => $.cut(v));
						const match = mapAlbums.includes($.cut(popAlbums[0]));
						if (this.topAlbums.length > 5 && !match) this.topAlbums.splice(5, 0, popAlbums[0]);
						else this.topAlbums = this.topAlbums.concat(popAlbums);
					}
					this.topAlbums = [...new Set(this.topAlbums)];
					this.topAlbums.length = Math.min(6, this.topAlbums.length);
					this.topAlbums = this.topAlbums.length ? topAlb[cfg.lang.ix] + this.topAlbums.join('\u200b, ') : '';
					if (this.itemValue[0]) {
						this.searchBio = 3;
						return this.search(this.artist, this.fo_bio, this.pth_bio);
					}
					break;
				}
				case 3:
					$.htmlParse(div.getElementsByTagName('dd'), 'className', 'catalogue-metadata-description', v => {
						this.itemValue[2] = v.innerText.trim().split(',')[0];
						return true
					});
					doc.close();
					if (this.itemValue[0].length) {
						const item = this.itemDate.length && this.itemValue[2].length && this.itemDate.length != this.itemValue[2].length ? ' (' + this.itemDate + ' - ' + this.itemValue[2] + ')' : this.itemValue[2].length ? ' (' + this.itemValue[2] + ')' : this.itemDate.length ? ' (' + this.itemDate + ')' : '';
						if (item) this.pop += item;
					}
					break;
			}
		}
		if ((!this.con.length || this.con.length < 45 && noWiki(this.con)) && server.langFallback && !this.retry) {
			this.retry = true;
			this.searchBio = 1;
			return this.search(this.artist, this.fo_bio, this.pth_bio);
		}
		if (this.con.length < 45 && noWiki(this.con)) this.con = '';
		this.con = txt.add([this.tags, this.topAlbums, this.topTracks], this.con);
		this.con += this.pop;
		this.con = txt.add([this.simArtists], this.con);
		if (this.scrobbles[1].length && this.counts[1].length || this.scrobbles[0].length && this.counts[0].length) this.con += ('\r\n\r\nLast.fm: ' + (this.counts[1].length ? this.scrobbles[1] + ' ' + this.counts[1] + '; ' : '') + (this.counts[0].length ? this.scrobbles[0] + ' ' + this.counts[0] : ''));
		this.con = this.con.trim();
		if (!this.con.length) {
			$.trace('last.fm biography: ' + this.artist + ': not found', true);
			return;
		}
		if (!this.fo_bio) return;
		$.buildPth(this.fo_bio);
		$.save(this.pth_bio, this.con, true);
		server.res();
		panel.getList();
		window.NotifyOthers('bio_getLookUpList', 'bio_getLookUpList');
	}
}

const MAX_ARTIST_PHOTO_BYTES = 5 * 1024 * 1024;

class DldArtImages {
	static error(stage, code) {
		try { console.log('Biography artist photos: ' + stage + (code === undefined ? '' : ' (' + code + ')')); } catch (_) {}
	}

	img_exp(p_dl_ar, imgFolder, ex) {
		const f = imgFolder + 'update.txt';
		const imgExisting = [];
		const allFiles = utils.Glob(imgFolder + '*');
		let imNo = 0;
		allFiles.forEach(v => {
			if (name.isLfmImg(fso.GetFileName(v), p_dl_ar) && utils.GetFileSize(v) > 0) {
				imNo++;
				if (cfg.photoLimit) imgExisting.push({
					p: v,
					m: $.lastModified(v)
				});
			}
		});

		if (cfg.photoLimit) imgExisting.sort((a, b) => a.m - b.m);
		const newImgNo = cfg.photoNum - imNo;
		// A legacy success marker alone is not evidence of a populated cache.
		if (newImgNo > 0) return [newImgNo, 0, allFiles, imgExisting, imNo];
		if (ex > 0 && $.file(f) && Date.now() - $.lastModified(f) <= ex) return [0, cfg.photoAutoAdd, allFiles, imgExisting, imNo];
		// No pending replacements when Auto-Add is disabled: preserve existing limit housekeeping.
		if (!cfg.photoAutoAdd && cfg.photoLimit && imgExisting.length > cfg.photoLimit) {
			for (const v of imgExisting.slice(0, imgExisting.length - cfg.photoLimit)) {
				if (!server.imgToRecycle.some(item => item.p === v.p)) server.imgToRecycle.push({a:p_dl_ar, p:v.p});
			}
			server.setImgRecycler(true);
		}
		return [cfg.photoAutoAdd ? 5 : 0, cfg.photoAutoAdd, allFiles, imgExisting, imNo];
	}

	run(dl_ar, force, art, p_stndBio, p_supCache) {
		if (!$.server || !ppt.panelActive || !cfg.dlArtImg || server.photoStopped) return;
		let img_folder;
		try {
			const standard = p_stndBio && !panel.isRadio(art.focus);
			img_folder = standard ? panel.cleanPth(cfg.pth.foImgArt, art.focus) : panel.cleanPth(cfg.remap.foImgArt, art.focus, 'remap', dl_ar, '', 1);
			if (p_supCache && !$.folder(img_folder)) img_folder = panel.cleanPth(cfg.sup.foImgArt, art.focus, 'remap', dl_ar, '', 1);
		} catch (e) { DldArtImages.error('cache path'); throw e; }
		const key = (dl_ar + '\n' + img_folder).toLowerCase();
		const history = server.photoHistory || (server.photoHistory = new Map());
		if (server.photoJob) {
			if (server.photoJob.key === key) return;
			server.photoJob.cancel();
		}
		const state = history.get(key) || {attempts:0, next:0};
		if (state.attempts >= 3 || Date.now() < state.next && (!force || state.attempts > 0)) return;
		try {
			if (!history.has(key) && history.size >= 64) history.delete(history.keys().next().value);
			const getNo = this.img_exp(dl_ar, img_folder, !force ? server.exp : 0);
			if (!getNo[0]) {
				state.next = $.file(img_folder + 'update.txt') ? Math.max(Date.now() + 60000, $.lastModified(img_folder + 'update.txt') + server.exp) : Date.now() + server.exp;
				history.set(key, state);
				return;
			}
			state.next = Date.now() + 60000;
			history.set(key, state);
			const lfm_art = new LfmArtImg(() => lfm_art.onStateChange());
			lfm_art.key = key; lfm_art.state = state; lfm_art.existingCount = getNo[4] || 0;
			server.photoJob = lfm_art;
			lfm_art.search(dl_ar, img_folder, getNo[0], getNo[1], getNo[2], getNo[3], force);
		} catch (_) {
			DldArtImages.error('batch start');
			if (server.photoJob) server.photoJob.finish('failed');
			else { state.attempts++; state.next = Date.now() + 300000; history.set(key, state); }
		}
	}
}

class LfmArtImg {
	constructor(state_callback) {
		this.allFiles;
		this.autoAdd;
		this.dl_ar;
		this.func = null;
		this.getNo;
		this.imgExisting;
		this.img_folder;
		this.ready_callback = state_callback;
		this.retry = false;
		this.timer = null;
		this.xmlhttp = null;
		this.done = false;
		this.temp = null;
		this.published = 0;
		this.failed = 0;
		this.targets = [];
		this.imagePhase = false;
	}

	onStateChange() {
		if (!this.current() || !this.xmlhttp) return;
		try {
			this.auditStage = 'readyState';
			if (this.xmlhttp.readyState !== 4) return;
			const request = this.xmlhttp, callback = this.func;
			this.auditStage = 'status';
			const status = Number(request.status);
			this.releaseRequest();
			this.auditStage = this.imagePhase ? 'image-http-status' : 'gallery-http-status';
			if (status !== 200) { this.requestFailed(this.auditStage, null, status); return; }
			this.auditStage = this.imagePhase ? 'save-image' : 'analyse';
			callback.call(this, request);
		} catch (e) { this.requestFailed(this.auditStage, e); }
	}

	current() { return !this.done && server.photoJob === this && !server.photoStopped && $.server && cfg.dlArtImg; }

	releaseRequest(abort) {
		clearTimeout(this.timer); this.timer = null;
		const request = this.xmlhttp;
		this.xmlhttp = null; // Invalidate callbacks before abort can re-enter JavaScript.
		if (request) {
			try { request.onreadystatechange = function() {}; } catch (_) {}
			if (abort) { try { request.abort(); } catch (_) {} }
		}
	}

	removeTemp() {
		if (this.temp) {
			try { if ($.file(this.temp)) fso.DeleteFile(this.temp); } catch (_) {}
			this.temp = null;
		}
	}

	cancel() {
		this.done = true;
		if (server.photoJob === this) server.photoJob = null;
		this.releaseRequest(true); this.removeTemp(); this.targets = [];
		this.target = this.allFiles = this.imgExisting = this.func = null;
	}

	request(url, callback, timeout, force) {
		if (!this.current()) { this.cancel(); return; }
		try {
			this.releaseRequest(true);
			this.auditStage = 'http-create';
			const request = new ActiveXObject('Microsoft.XMLHTTP');
			this.xmlhttp = request; this.func = callback;
			this.auditStage = 'http-open';
			request.open('GET', url, true);
			request.onreadystatechange = () => {
				if (this.xmlhttp !== request) return;
				if (this.current()) this.onStateChange(); else this.cancel('inactive-context');
			};
			if (force) request.setRequestHeader('If-Modified-Since', 'Thu, 01 Jan 1970 00:00:00 GMT');
			this.timer = setTimeout(() => {
				if (this.xmlhttp === request) this.requestFailed('timeout');
			}, timeout);
			this.auditStage = 'http-send';
			request.send();
		} catch (e) { this.requestFailed(this.auditStage, e); }
	}

	requestFailed(errorStage, error, status) {
		if (!this.current()) { this.cancel(); return; }
		const comCode = error && typeof error.number === 'number' && isFinite(error.number) ? error.number : null;
		DldArtImages.error(errorStage, status !== undefined ? status : comCode === null ? undefined : comCode);
		this.releaseRequest(true); this.removeTemp();
		if (this.imagePhase) { this.failed++; this.nextImage(); }
		else this.finish('failed');
	}

	imageTarget(url) {
		// Only the original URL is checked. XMLHTTP's automatic redirects are not observable here.
		const parsed = /^https:\/\/([^\s/?#@]+)\/([^\s]*)$/i.exec(url);
		if (!parsed) return null;
		if (!/^(?:lastfm\.freetls\.fastly\.net|lastfm-img\.freetls\.fastly\.net|lastfm-img2\.akamaized\.net|images\.last\.fm)(?::443)?$/i.test(parsed[1])) return null;
		const pathname = parsed[2].split(/[?#]/)[0];
		if (!/^i\/u\//i.test(pathname) || pathname.split('/').some(part => /^(?:\.|%2e)+$/i.test(part))) return null;
		let filename;
		try { filename = decodeURIComponent(pathname.substring(pathname.lastIndexOf('/') + 1)); } catch (_) { return null; }
		if (!/^[a-z0-9][a-z0-9._-]{0,199}$/i.test(filename) || filename === '..') return null;
		const id = filename.match(/^([a-f0-9]{32})(?:\.(?:jpe?g|png))?$/i);
		const key = id ? id[1].toLowerCase() : md5.hashStr(pathname);
		if (!/^[a-f0-9]{32}$/i.test(key)) return null;
		return {url:url, path:this.img_folder + $.clean(this.dl_ar) + '_' + key + '.jpg'};
	}

	nextImage() {
		if (!this.current()) { this.cancel(); return; }
		if (!this.targets.length) {
			this.finish(this.failed ? (this.published ? 'partial' : 'failed') : this.published ? 'complete' : 'checked-no-new');
			return;
		}
		this.target = this.targets.shift();
		if ($.file(this.target.path)) { this.nextImage(); return; }
		this.request(this.target.url, this.saveImage, 15000, false);
	}

	saveImage(request) {
		let stream = null, opened = false, published = false;
		try {
			this.auditStage = 'Content-Length';
			const length = String(request.getResponseHeader('Content-Length') || '').trim();
			const declaredBytes = /^\d+$/.test(length) ? Number(length) : 0;
			this.auditStage = 'image-header-validation';
			if (declaredBytes > MAX_ARTIST_PHOTO_BYTES) throw new Error('Image header too large');
			this.auditStage = 'stream-create';
			stream = new ActiveXObject('ADODB.Stream');
			this.auditStage = 'stream-open'; stream.Open(); opened = true; stream.Type = 1;
			this.auditStage = 'responseBody-write';
			stream.Write(request.responseBody);
			this.auditStage = 'stream-size';
			const bytes = Number(stream.Size);
			if (!isFinite(bytes) || bytes <= 0 || bytes > MAX_ARTIST_PHOTO_BYTES) throw new Error('Image size rejected');
			this.auditStage = 'signature-position';
			stream.Position = 0;
			this.auditStage = 'signature-dom';
			let dom = new ActiveXObject('Msxml2.DOMDocument.6.0');
			const node = dom.createElement('signature');
			node.dataType = 'bin.hex';
			this.auditStage = 'signature-read';
			node.nodeTypedValue = stream.Read(8);
			this.auditStage = 'signature-hex';
			const signature = String(node.text).toLowerCase();
			dom = null;
			if (!/^[a-f0-9]{16}$/.test(signature)) throw new Error('Binary prefix conversion failed');
			this.auditStage = 'image-signature';
			if (!signature.startsWith('ffd8ff') && signature !== '89504e470d0a1a0a') throw new Error('Image signature rejected');
			stream.Position = 0;
			this.auditStage = 'temporary-name';
			const temp = fso.BuildPath(this.img_folder, fso.GetTempName() + '.part');
			// Reserve exclusively so even SaveToFile failures can clean up only our own file.
			this.auditStage = 'temporary-reserve';
			const reservation = fso.CreateTextFile(temp, false); this.temp = temp; reservation.Close();
			this.auditStage = 'temporary-save';
			stream.SaveToFile(temp, 2); // Overwrite only the empty file reserved by this operation.
			this.auditStage = 'stream-close';
			stream.Close(); opened = false; stream = null;
			this.auditStage = 'file-size';
			if (utils.GetFileSize(temp) !== bytes) throw new Error('Saved size mismatch');
			this.auditStage = 'gdi-decode';
			let image = gdi.Image(temp);
			if (!image || !isFinite(image.Width) || !isFinite(image.Height) || image.Width <= 0 || image.Height <= 0) throw new Error('Image decode failed');
			image = null;
			this.auditStage = 'publish';
			if (!this.current() || $.file(this.target.path)) throw new Error('Publication cancelled or destination exists');
			// Same-directory rename publishes a fully checked file. MoveFile must not overwrite.
			fso.MoveFile(temp, this.target.path); this.temp = null; this.published++;
			published = true;
		} catch (_) { this.failed++; DldArtImages.error(this.auditStage); }
		finally {
			if (opened) { try { stream.Close(); } catch (_) {} }
			this.removeTemp();
		}
		if (published) {
			try { img.refreshArtistPhotos(this.dl_ar, this.img_folder); } catch (_) {}
			try { window.NotifyOthers('bio_artistPhotosPublished', [this.dl_ar, this.img_folder]); } catch (_) {}
		}
		this.nextImage();
	}

	finish(outcome) {
		if (!this.current()) { this.cancel(); return; }
		let success = outcome === 'complete' || outcome === 'checked-no-new' && this.existingCount > 0;
		try {
			if (success) {
				// Do not mark an empty cache, a partial download or a failed request as refreshed.
				this.auditStage = 'update-marker'; utils.WriteTextFile(this.img_folder + 'update.txt', '', true);
			}
			if (this.published && cfg.photoLimit) {
				this.auditStage = 'photo-limit';
				const remove = Math.min(this.imgExisting.length, Math.max(0, this.imgExisting.length + this.published - cfg.photoLimit));
				for (let i = 0; i < remove; i++) {
					if (!server.imgToRecycle.some(v => v.p === this.imgExisting[i].p)) server.imgToRecycle.push({a:$.clean(this.dl_ar), p:this.imgExisting[i].p});
				}
				if (remove) server.setImgRecycler(true);
			}
		} catch (_) { success = false; DldArtImages.error(this.auditStage); }
		const state = this.state;
		state.attempts = success ? 0 : state.attempts + 1;
		state.next = success ? Date.now() + server.exp : Date.now() + (state.attempts === 1 ? 60000 : 300000);
		state.outcome = success ? outcome : this.published ? 'partial' : 'failed';
		this.cancel();
		if (this.published) timer.decelerating();
	}

	search(p_dl_ar, p_img_folder, p_getNo, p_autoAdd, p_allFiles, p_imgExisting, force) {
		this.dl_ar = p_dl_ar;
		this.img_folder = p_img_folder;
		this.getNo = p_getNo;
		this.autoAdd = p_autoAdd;
		this.allFiles = p_allFiles;
		this.imgExisting = p_imgExisting || [];
		const URL = 'https://' + (!this.retry ? server.lfm.server : 'www.last.fm') + '/music/' + encodeURIComponent(this.dl_ar) + '/+images';
		if (!/^https:\/\/www\.last\.fm\/(?:[a-z]{2}\/)?music\//i.test(URL)) { DldArtImages.error('gallery URL'); this.finish('failed'); return; }
		if (ppt.multiServer && !force && server.urlDone(md5.hashStr(this.dl_ar + this.getNo + this.autoAdd + this.img_folder + URL + (this.state ? this.state.attempts : 0)))) { this.cancel(); return; }
		this.request(URL, this.analyse, 30000, force);
	}

	analyse(request) {
		const a = $.clean(this.dl_ar);
		this.auditStage = 'gallery-body';
		const html = request.responseText;
		if (html.length > 2 * 1024 * 1024) { DldArtImages.error('gallery size'); this.finish('failed'); return; }
		let list = null, links = [];
		this.auditStage = 'gallery-parse';
		doc.open();
		try {
			const div = doc.createElement('div');
			div.innerHTML = html;
			list = div.getElementsByTagName('img');
			$.htmlParse(list, false, false, v => {
				const attr = v.src || '';
				if (attr.includes('avatar170s/')) links.push(attr.replace('avatar170s/', ''));
			});
		} finally { doc.close(); }
		if (!list) {
			if (server.langFallback && !this.retry) {
				this.retry = true;
				return this.search(this.dl_ar, this.img_folder, this.getNo, this.autoAdd, this.allFiles, this.imgExisting);
			}
			this.finish('failed'); return;
		}
		if (!links.length) { this.finish('failed'); return; }
		this.auditStage = 'blacklist';
		const blacklist = img.blacklist(a.toLowerCase());
		links = links.filter(v => !blacklist.includes(v.substring(v.lastIndexOf('/') + 1) + '.jpg'));
		this.auditStage = 'candidate-selection';
		const seen = new Set();
		for (const link of links.slice(0, this.autoAdd ? this.getNo : cfg.photoNum)) {
			const target = this.imageTarget(link);
			if (!target) { this.failed++; continue; }
			if (blacklist.includes(target.path.slice(-36))) continue; // Query parameters are not part of an image ID.
			if (seen.has(target.path)) continue;
			seen.add(target.path);
			if (!$.file(target.path)) this.targets.push(target);
			else if (utils.GetFileSize(target.path) <= 0) this.failed++;
			if (this.targets.length >= this.getNo) break;
		}
		if (this.targets.length) {
			this.auditStage = 'cache-directory';
			$.buildPth(this.img_folder);
			if (!$.folder(this.img_folder)) { DldArtImages.error('cache directory'); this.finish('failed'); return; }
		} else if (this.failed) DldArtImages.error('no trusted gallery images');
		this.imagePhase = true;
		this.nextImage();
	}
}

class LfmAlbum {
	constructor(state_callback) {
		this.albumArtist;
		this.albm;
		this.album;
		this.fo;
		this.func = null;
		this.getStats = true;
		this.pth;
		this.ready_callback = state_callback;
		this.retry = false;
		this.rev;
		this.rev_img;
		this.stats = '';
		this.tags = [];
		this.timer = null;
		this.xmlhttp = null;
	}

	onStateChange() {
		if (this.xmlhttp != null && this.func != null)
			if (this.xmlhttp.readyState == 4) {
				clearTimeout(this.timer);
				this.timer = null;
				if (this.xmlhttp.status == 200) this.func();
				else {
					if (this.getStats && this.rev) {
						this.getStats = false;
						return this.search(this.albumArtist, this.album, this.rev, this.fo, this.pth);
					}
					$.trace('last.fm album ' + (this.rev ? 'review: ' : 'cover: ') + this.album + ' / ' + this.albumArtist + ': not found' + ' Status error: ' + this.xmlhttp.status, true);
				}
			}
	}

	search(p_alb_artist, p_album, p_rev, p_fo, p_pth, p_albm, force, p_rev_img) {
		if (!p_rev && server.coverSearch !== this) {
			if (server.coverJob) server.coverJob.cancel();
			server.coverSearch = this;
		}
		let URL = '';
		this.albumArtist = p_alb_artist;
		this.album = p_album;
		this.rev = p_rev;
		this.fo = p_fo;
		this.pth = p_pth;
		this.albm = p_albm;
		this.rev_img = p_rev_img;
		if (!this.getStats && this.rev || !this.rev) {
			URL = server.url.lfm;
			if (this.rev && !server.lfm.def_EN && !this.retry) URL += '&lang=' + cfg.language.toLowerCase();
			URL += '&method=album.getInfo&artist=' + encodeURIComponent(this.albumArtist) + '&album=' + encodeURIComponent(this.rev || this.retry ? this.album : this.albm) + '&autocorrect=' + server.auto_corr;
		} else URL = 'https://' + server.lfm.server + '/music/' + encodeURIComponent(this.albumArtist) + '/' + encodeURIComponent(this.album.replace(/\+/g, '%2B'));
		this.func = null;
		this.xmlhttp = new ActiveXObject('Microsoft.XMLHTTP');
		this.func = this.analyse;
		if (ppt.multiServer && !force && server.urlDone(md5.hashStr(this.albumArtist + this.album + this.albm + this.rev + this.rev_img + (cfg.imgRevHQ || !this.rev_img) + this.pth + URL))) return;
		this.xmlhttp.open('GET', URL);
		this.xmlhttp.onreadystatechange = this.ready_callback;
		if (!this.getStats && this.rev || !this.rev) this.xmlhttp.setRequestHeader('User-Agent', 'foobar2000_script');
		if (force) this.xmlhttp.setRequestHeader('If-Modified-Since', 'Thu, 01 Jan 1970 00:00:00 GMT');
		if (!this.timer) {
			const a = this.xmlhttp;
			this.timer = setTimeout(() => {
				a.abort();
				this.timer = null;
			}, 30000);
		}
		this.xmlhttp.send();
	}

	analyse() {
		if (!this.getStats && this.rev) {
			let wiki = $.jsonParse(this.xmlhttp.responseText, '', 'get', 'album.wiki.content');
			if (!wiki) {
				if (server.langFallback && !this.retry) {
					this.retry = true;
					return this.search(this.albumArtist, this.album, this.rev, this.fo, this.pth);
				}
				if (!this.stats.length) return $.trace('last.fm album review: ' + this.album + ' / ' + this.albumArtist + ': not found', true);
			} else {
				wiki = wiki.replace(/<[^>]+>/ig, '');
				const f = wiki.indexOf(' Read more on Last.fm');
				if (f != -1) wiki = wiki.slice(0, f);
				wiki = wiki.replace(/\n/g, '\r\n').replace(/(\r\n)(\r\n)+/g, '\r\n\r\n').trim();
			}
			wiki = wiki ? wiki + this.tags + this.stats : this.tags + this.stats;
			wiki = wiki.trim();
			if (this.fo) {
				$.buildPth(this.fo);
				$.save(this.pth, wiki, true);
				server.res();
			}
		} else if (this.rev) {
			doc.open();
			const counts = ['', '', ''];
			const div = doc.createElement('div');
			const scrobbles = ['', '', ''];
			div.innerHTML = this.xmlhttp.responseText;
			let j = 0;
			let length = '';
			let length_n = '';
			let rd = '';
			let rd_n = '';
			let tr = '';
			$.htmlParse(div.getElementsByTagName('li'), 'className', 'tag', v => this.tags.push($.titlecase(v.innerText.trim()).replace(/\bAor\b/g, 'AOR').replace(/\bDj\b/g, 'DJ').replace(/\bFc\b/g, 'FC').replace(/\bIdm\b/g, 'IDM').replace(/\bNwobhm\b/g, 'NWOBHM').replace(/\bR&b\b/g, 'R&B').replace(/\bRnb\b/g, 'RnB').replace(/\bUsa\b/g, 'USA').replace(/\bUs\b/g, 'US').replace(/\bUk\b/g, 'UK')));
			$.htmlParse(div.getElementsByTagName('dt'), 'className', 'catalogue-metadata-heading', v => {
				if (!j) length_n = v.innerText.trim();
				else rd_n = $.titlecase(v.innerText.trim());
				if (j == 1) return true;
				j++;
			});
			j = 0;
			$.htmlParse(div.getElementsByTagName('dd'), 'className', 'catalogue-metadata-description', v => {
				if (!j) {
					const trck = v.innerText.split(',');
					if (trck[0] && !/\d\d\d\d/.test(trck[0])) tr = trck[0].trim().replace(/\b1 tracks/, '1 track');
					if (trck[1]) length = trck[1].trim();
				}
				else {
					rd = v.innerText.trim();
					return true;
				}
				j++;
			});
			j = 0;
			$.htmlParse(div.getElementsByTagName('h4'), 'className', 'header-metadata-tnew-title', v => {
				scrobbles[j] = $.titlecase(v.innerText.trim());
				j++
			});
			j = 0;
			$.htmlParse(div.getElementsByTagName('abbr'), 'className', 'intabbr js-abbreviated-counter', v => {
				counts[j] = j != 2 ? $.titlecase(v.innerText.trim()) + ' \u200b| ' + v.title.trim() : $.titlecase(v.innerText.trim());
				j++
			});
			doc.close();
			if (this.tags.length) {
				this.tags = [...new Set(this.tags)];
				this.tags.length = Math.min(5, this.tags.length);
				this.tags = '\r\n\r\n' + 'Top Tags: ' + this.tags.join('\u200b, ');
			} else this.tags = '';

			if (rd_n && rd && /\d\d\d\d/.test(rd)) this.stats += ('\r\n\r\n' + rd_n + ': ' + rd + (tr ? ' | ' + tr : ''));
			if (length_n && length && /\d+:\d+/.test(length)) this.stats += ('\r\n\r\n' + length_n + ': ' + length);
			if (scrobbles[1].length && counts[1].length || scrobbles[0].length && counts[0].length) this.stats += ('\r\n\r\nLast.fm: ' + (counts[1].length ? scrobbles[1] + ' ' + counts[1] + '; ' : '') + (counts[1].length ? scrobbles[0] + ' ' + counts[0] : ''));
			if (scrobbles[2] && counts[2] && scrobbles[2] != scrobbles[0] && scrobbles[1] != scrobbles[0]) this.stats += ('\r\n\r\n' + 'Rating: ' + scrobbles[2] + ': ' + counts[2]);

			this.getStats = false;
			return this.search(this.albumArtist, this.album, this.rev, this.fo, this.pth);
		} else {
			if (server.coverSearch !== this) return;
			const data = $.jsonParse(this.xmlhttp.responseText, [], 'get', 'album.image');
			if (data.length < 5) {
				server.updateNotFound(this.albumArtist + ' - ' + (this.retry ? this.album : this.albm) + ' ' + server.auto_corr + ' ' + this.pth);
				if (!this.retry && cfg.albStrip && this.album != this.albm) {
					this.retry = true;
					return this.search(this.albumArtist, this.album, this.rev, this.fo, this.pth, this.albm);
				}
				return $.trace('last.fm album cover: ' + this.album + ' / ' + this.albumArtist + ': not found', true);
			}
			let link = data[cfg.imgRevHQ || !this.rev_img ? 4 : 3]['#text'];
			if (link && (cfg.imgRevHQ || !this.rev_img)) {
				const linkSplit = link.split('/');
				linkSplit.splice(linkSplit.length - 2, 1);
				link = linkSplit.join('/');
			}
			if (!link) {
				server.updateNotFound(this.albumArtist + ' - ' + (this.retry ? this.album : this.albm) + ' ' + server.auto_corr + ' ' + this.pth);
				if (!this.retry && cfg.albStrip && this.album != this.albm) {
					this.retry = true;
					return this.search(this.albumArtist, this.album, this.rev, this.fo, this.pth, this.albm);
				}
				return $.trace('last.fm album cover: ' + this.album + ' / ' + this.albumArtist + ': not found', true);
			}
			const target = LfmCover.target(link, this.pth);
			if (!target) return;
			if ($.file(target.path)) return;
			$.buildPth(this.fo);
			const job = new LfmCover(this, target);
			server.coverJob = job;
			job.start();
		}
	}
}

// One binary request per Biography server.
class LfmCover {
	constructor(owner, target) {
		this.owner = owner;
		this.target = target;
		this.request = null;
		this.timeout = null;
		this.temp = null;
	}

	static target(url, prefix) {
		const match = /^https:\/\/([^\s/?#@]+)\/[^\s?#]+\.(jpe?g|png)(?:\?[^\s#]*)?$/i.exec(url);
		if (!match || !/^(?:lastfm\.freetls\.fastly\.net|lastfm-img\.freetls\.fastly\.net|lastfm-img2\.akamaized\.net|images\.last\.fm)(?::443)?$/i.test(match[1])) return null;
		return {url:url, path:prefix + (match[2].toLowerCase() === 'png' ? '.png' : '.jpg')};
		}

	current() { return $.server && server.coverSearch === this.owner && server.coverJob === this; }

	cancel() {
		const request = this.request;
		this.request = null;
		clearTimeout(this.timeout); this.timeout = null;
		if (request) {
			try { request.onreadystatechange = function() {}; request.abort(); } catch (_) {}
		}
		if (this.temp) {
			try { if ($.file(this.temp)) fso.DeleteFile(this.temp); } catch (_) {}
			this.temp = null;
		}
		if (server.coverJob === this) server.coverJob = null;
	}

	start() {
		try {
			const request = new ActiveXObject('Microsoft.XMLHTTP');
			this.request = request;
			request.open('GET', this.target.url, true);
			request.onreadystatechange = () => {
				if (this.request !== request || !this.current() || request.readyState !== 4) return;
				try {
					if (request.status === 200) this.save(request);
				} catch (_) {}
				this.cancel();
			};
			this.timeout = setTimeout(() => this.cancel(), 15000);
			request.send();
		} catch (_) { this.cancel(); }
	}

	save(request) {
		let stream = null, opened = false, published = false;
		try {
			const declared = String(request.getResponseHeader('Content-Length') || '').trim();
			if (/^\d+$/.test(declared) && Number(declared) > 5 * 1024 * 1024) return;
			stream = new ActiveXObject('ADODB.Stream'); stream.Open(); opened = true; stream.Type = 1;
			stream.Write(request.responseBody);
			const bytes = Number(stream.Size);
			if (!isFinite(bytes) || bytes < 8 || bytes > 5 * 1024 * 1024) return;
			stream.Position = 0;
			const dom = new ActiveXObject('Msxml2.DOMDocument.6.0');
			const node = dom.createElement('signature'); node.dataType = 'bin.hex'; node.nodeTypedValue = stream.Read(8);
			const signature = String(node.text).toLowerCase();
			if (!/^[a-f0-9]{16}$/.test(signature) || !(signature.startsWith('ffd8ff') || signature === '89504e470d0a1a0a')) return;
			if (signature.startsWith('89504e47') !== this.target.path.endsWith('.png')) return;
			stream.Position = 0;
			const temp = fso.BuildPath(this.owner.fo, fso.GetTempName() + '.part');
			const reservation = fso.CreateTextFile(temp, false); this.temp = temp; reservation.Close();
			stream.SaveToFile(temp, 2);
			stream.Close(); opened = false; stream = null;
			if (utils.GetFileSize(temp) !== bytes) return;
			const image = gdi.Image(temp);
			if (!image || !isFinite(image.Width) || !isFinite(image.Height) || image.Width <= 0 || image.Height <= 0) return;
			if (!this.current() || $.file(this.target.path)) return;
			fso.MoveFile(temp, this.target.path); this.temp = null; published = true;
		} finally {
			if (opened) try { stream.Close(); } catch (_) {}
			if (this.temp) try { if ($.file(this.temp)) fso.DeleteFile(this.temp); this.temp = null; } catch (_) {}
		}
		if (published) timer.decelerating(true);
	}
}

class LfmTrack {
	constructor(state_callback) {
		this.album = [];
		this.artist;
		this.fo;
		this.force = false;
		this.func = null;
		this.getIDs = true;
		this.getStats = true;
		this.length = '';
		this.lfm_done = false;
		this.pth;
		this.ready_callback = state_callback;
		this.releases = '';
		this.retry = false;
		this.src = 0;
		this.stats = '';
		this.tags = [];
		this.text = {
			ids: {}
		};
		this.timer = null;
		this.track;
		this.wiki = '';
		this.xmlhttp = null;
	}

	onStateChange() {
		if (this.xmlhttp != null && this.func != null)
			if (this.xmlhttp.readyState == 4) {
				clearTimeout(this.timer);
				this.timer = null;
				if (this.xmlhttp.status == 200) this.func();
				else {
					if (this.getStats) {
						this.getStats = false;
						return this.search(this.artist, this.track, this.fo, this.pth, this.force);
					}
					if (this.lfm_done) this.revSave(this.releases || this.stats.length ? false : true);
				}
			}
	}

	search(p_artist, p_track, p_fo, p_pth, p_force) {
		let URL = '';
		this.artist = p_artist;
		this.track = p_track;
		this.fo = p_fo;
		this.pth = p_pth;
		this.force = p_force;
		if (!this.lfm_done) {
			if (!this.getStats) {
				URL = server.url.lfm;
				if (!server.lfm.def_EN && !this.retry) URL += '&lang=' + cfg.language.toLowerCase();
				URL += '&method=track.getInfo&artist=' + encodeURIComponent(this.artist) + '&track=' + encodeURIComponent(this.track) + '&autocorrect=' + server.auto_corr;
			} else {
				this.text = $.jsonParse(this.pth, false, 'file');
				if (!this.text) this.text = {
					ids: {}
				}
				URL = 'https://' + server.lfm.server + '/music/' + encodeURIComponent(this.artist) + '/_/' + encodeURIComponent(this.track);
			}
		} else {
			if (this.text[this.track] && this.text[this.track].wiki && !this.force) {
				this.wiki = this.text[this.track].wiki;
				if (this.text[this.track].s) this.src = this.text[this.track].s;
				return this.revSave();
			}
			const formatName = n => n.replace(/[\s/]/g, '-').replace(/[.,!?:;'\u2019"_\u2010+()[\]&]/g, '').replace(/\$/g, 's').replace(/-+/g, '-').toLowerCase();
			if (this.getIDs && (!this.text.ids['ids_update'] || this.text.ids['ids_update'] < Date.now() - server.exp * 3 || this.force)) URL = server.url.lfm_sf + 'songs/' + formatName(this.artist);
			else if (this.text.ids[server.tidy(this.track)]) {
				this.getIDs = false;
				URL = server.url.lfm_sf + this.text.ids[server.tidy(this.track)];
			} else return this.revSave();
		}
		this.func = null;
		this.xmlhttp = new ActiveXObject('Microsoft.XMLHTTP');
		this.func = this.analyse;
		if (ppt.multiServer && !this.force && server.urlDone(md5.hashStr(this.artist + this.track + this.pth + URL))) return;
		this.xmlhttp.open('GET', URL);
		this.xmlhttp.onreadystatechange = this.ready_callback;
		if (!this.getStats && !this.lfm_done) this.xmlhttp.setRequestHeader('User-Agent', 'foobar2000_script');
		if (this.force) this.xmlhttp.setRequestHeader('If-Modified-Since', 'Thu, 01 Jan 1970 00:00:00 GMT');
		if (!this.timer) {
			const a = this.xmlhttp;
			this.timer = setTimeout(() => {
				a.abort();
				this.timer = null;
			}, 30000);
		}
		try {
			this.xmlhttp.send();
		} catch (e) {
			this.revSave();
		}
	}

	analyse() {
		if (!this.lfm_done) {
			if (!this.getStats) {
				this.wiki = $.jsonParse(this.xmlhttp.responseText, '', 'get', 'track.wiki.content');
				if (this.wiki) {
					this.wiki = this.wiki.replace(/<[^>]+>/ig, '');
					const f = this.wiki.indexOf(' Read more on Last.fm');
					if (f != -1) this.wiki = this.wiki.slice(0, f);
					this.wiki = this.wiki.replace(/\n/g, '\r\n').replace(/(\r\n)(\r\n)+/g, '\r\n\r\n').replace(/\[edit\]\s*$/i, '').trim();
				}
				const tags = $.jsonParse(this.xmlhttp.responseText, [], 'get', 'track.toptags.tag');
				this.tags = tags.map( v => $.titlecase(v.name));
				this.tags.length = Math.min(5, this.tags.length);
				this.length = this.convertDuration($.jsonParse(this.xmlhttp.responseText, '', 'get', 'track.duration'));
				if (!this.wiki) {
					if (server.langFallback && !this.retry) {
						this.retry = true;
						return this.search(this.artist, this.track, this.fo, this.pth, this.force);
					}
					if (!this.lfm_done && (cfg.language == 'EN' || server.langFallback)) {
						this.lfm_done = true;
						return this.search(this.artist, this.track, this.fo, this.pth, this.force);
					}
					if (!this.releases && !this.stats.length) return this.revSave(true);
				} else this.src = 1;
				this.revSave();
			} else {
				doc.open();
				const counts = ['', ''];
				const div = doc.createElement('div');
				const scrobbles = ['', ''];
				div.innerHTML = this.xmlhttp.responseText;
				let from = '';
				let j = 0;
				let feat = '';
				$.htmlParse(div.getElementsByTagName('h3'), 'className', 'text-18', v => {
					if (v.parentNode && v.parentNode.className && v.parentNode.className == 'visible-xs') {
						from = v.innerText.trim();
						return true;
					}
				});
				$.htmlParse(div.getElementsByTagName('h4'), 'className', 'source-album-name', v => {
					this.album[j] = v.innerText.trim();
					if (j == 1) return true;
					j++;
				});
				if (!cfg.lang.ix && !feat) $.htmlParse(div.getElementsByTagName('p'), 'className', 'more-link-fullwidth-right', v => {
					feat = v.innerText.trim();
					if (/^\d+/.test(feat)) {
						feat = feat.replace(/\D/g, '');
					} else feat = '';
					return true;
				});
				j = 0;
				$.htmlParse(div.getElementsByTagName('h4'), 'className', 'header-metadata-tnew-title', v => {
					scrobbles[j] = $.titlecase(v.innerText.trim());
					j++
				});
				j = 0;
				$.htmlParse(div.getElementsByTagName('abbr'), 'className', 'intabbr js-abbreviated-counter', v => {
					counts[j] = $.titlecase(v.innerText.trim());
					j++
				});
				doc.close();
				if (from && this.album.length) {
					this.album = [...new Set(this.album)].join('\u200b, ');
					
					this.releases += from + '\u200b: ' + this.album;
				}
				if (feat) {
					const rel = feat != '1' ? 'releases' : 'release';
					feat = ` \u200band ${feat} other ${rel}`;
					this.releases += feat;
				}
				if (this.releases) this.releases += '.';
				if (scrobbles[1].length && counts[1].length || scrobbles[0].length && counts[0].length) this.stats += ('Last.fm: ' + (counts[1].length ? scrobbles[1] + ' ' + counts[1] + '; ' : '') + (counts[0].length ? scrobbles[0] + ' ' + counts[0] : ''));
				this.getStats = false;
				return this.search(this.artist, this.track, this.fo, this.pth, this.force);
			}
		} else {
			doc.open();
			const div = doc.createElement('div');
			div.innerHTML = this.xmlhttp.responseText;
			if (!this.getIDs) {
				let j = 0;
				div.innerHTML = this.xmlhttp.responseText;
				$.htmlParse(div.getElementsByTagName('div'), 'className', 'inner', v => {
					let tx = v.innerText;
					if (tx && tx.includes(' >>')) tx = tx.split(' >>')[0];
					if (tx) {
						if (!j) this.wiki = tx;
						else this.wiki += '\r\n\r\n' + tx;
						j++;
					}
				});
				this.wiki = this.wiki.trim();
				doc.close();
				if (!this.wiki) {
					if (!this.releases && !this.stats.length) return this.revSave(true);
				} else this.src = 2;
				this.revSave();
			} else {
				this.text.ids = {}
				$.htmlParse(div.getElementsByTagName('li'), false, false, v => {
					const a = v.getElementsByTagName('a');
					if (a.length && a[0].href && a[0].href.includes('/facts/')) this.text.ids[server.tidy(a[0].innerText)] = a[0].href.replace('about:/', '');
				});
				this.text.ids['ids_update'] = Date.now();
				doc.close();
				this.getIDs = false;
				this.search(this.artist, this.track, this.fo, this.pth, this.force);
			}
		}
	}

	convertDuration(duration) {
		duration /= 1000;
		if (!duration) return '';
		const convert = (x, sec) => {
			return x || sec ? (x < 10 && sec ? `0${x}` : sec ? `${x}` : `${x}:`) : '';
		}
		return convert(parseInt(duration / (60*60))) +
		convert(parseInt(duration / 60 % 60)) +
		convert(duration % 60, true)
	}

	revSave(ret) {
		if (this.text[this.track] && this.text[this.track].lang == cfg.language) {
			if (!this.releases) this.releases = this.text[this.track].releases;
			if (!this.wiki && !this.force) {
				this.wiki = this.text[this.track].wiki;
				if (this.wiki) this.src = this.text[this.track].s;
			}
			if (!this.stats) this.stats = this.text[this.track].stats;
		}
		this.text[this.track] = {
			length: this.length,
			releases: this.releases,
			stats: this.stats,
			tags: this.tags,
			wiki: this.wiki || '',
			s: this.src,
			lang: this.retry ? 'EN' : cfg.language,
			update: Date.now()
		};
		if (this.fo) {
			$.buildPth(this.fo);
			$.save(this.pth, JSON.stringify($.sortKeys(this.text), null, 3), true);
		}
		if (ret) return $.trace('last.fm track review: ' + $.titlecase(this.track) + ' / ' + this.artist + ': not found', true);
		server.res();
	}
}

class LfmSimilarArtists {
	constructor(state_callback, on_search_done_callback) {
		this.artist;
		this.done;
		this.fn_sim;
		this.func = null;
		this.handles;
		this.lmt;
		this.on_search_done_callback = on_search_done_callback;
		this.pth_sim;
		this.ready_callback = state_callback;
		this.retry = false;
		this.xmlhttp = null;
	}

	onStateChange() {
		if (this.xmlhttp != null && this.func != null)
			if (this.xmlhttp.readyState == 4) {
				if (this.xmlhttp.status == 200) this.func();
				else if (this.on_search_done_callback) this.on_search_done_callback(this.artist, [], this.done, this.handles);
			}
	}

	search(p_artist, p_done, p_handles, p_lmt, p_pth_sim, p_fn_sim) {
		this.artist = p_artist;
		this.done = p_done;
		this.handles = p_handles;
		this.lmt = p_lmt;
		this.pth_sim = p_pth_sim;
		this.fn_sim = p_fn_sim;
		if (this.retry) this.lmt = this.lmt == 249 ? 235 + Math.floor(Math.random() * 14) : this.lmt + 10;
		this.func = null;
		this.xmlhttp = new ActiveXObject('Microsoft.XMLHTTP');
		const URL = 'http://ws.audioscrobbler.com/2.0/?format=json' + panel.lfm + '&method=artist.getSimilar&artist=' + encodeURIComponent(this.artist) + '&limit=' + this.lmt + '&autocorrect=1';
		this.func = this.analyse;
		this.xmlhttp.open('GET', URL);
		this.xmlhttp.onreadystatechange = this.ready_callback;
		this.xmlhttp.setRequestHeader('User-Agent', 'foobar2000_script');
		if (this.retry) this.xmlhttp.setRequestHeader('If-Modified-Since', 'Thu, 01 Jan 1970 00:00:00 GMT');
		this.xmlhttp.send();
	}

	analyse() {
		const data = $.jsonParse(this.xmlhttp.responseText, [], 'get', 'similarartists.artist');
		let list = [];
		if ((data.length < this.lmt) && !this.retry) {
			this.retry = true;
			return this.search(this.artist, this.done, this.handles, this.lmt, this.pth_sim, this.fn_sim);
		}
		switch (true) {
			case this.lmt < 17:
				$.take(data, 6);
				list = data.map(v => v.name);
				if (data.length || this.retry) this.on_search_done_callback(this.artist, list, this.done, this.handles);
				break;
			case this.lmt > 99:
				if (data.length) {
					list = data.map(v => ({
						name: v.name,
						score: Math.round(v.match * 100)
					}));
					list.unshift({
						name: this.artist,
						score: 100
					});
					if (!this.pth_sim) break;
					$.buildPth(this.pth_sim);
					$.save(this.fn_sim, JSON.stringify(list), true);
					if (cfg.lfmSim) {
						panel.getList();
						window.NotifyOthers('bio_getLookUpList', 'bio_getLookUpList');
					}
				}
				break;
		}
	}
}

class LfmTopAlbums {
	constructor(state_callback, on_search_done_callback) {
		this.artist;
		this.func = null;
		this.on_search_done_callback = on_search_done_callback;
		this.ready_callback = state_callback;
		this.xmlhttp = null;
	}

	onStateChange() {
		if (this.xmlhttp != null && this.func != null)
			if (this.xmlhttp.readyState == 4) {
				if (this.xmlhttp.status == 200) this.func();
				else this.on_search_done_callback(this.artist, []);
			}
	}

	search(p_artist) {
		this.artist = p_artist;
		this.func = null;
		this.xmlhttp = new ActiveXObject('Microsoft.XMLHTTP');
		const URL = 'https://www.last.fm/music/' + encodeURIComponent(this.artist) + '/+albums';
		this.func = this.analyse;
		this.xmlhttp.open('GET', URL);
		this.xmlhttp.onreadystatechange = this.ready_callback;
		this.xmlhttp.send();
	}

	analyse() {
		doc.open();
		const div = doc.createElement('div');
		const popAlbums = [];
		let i = 0;
		let topAlbums = [];
		div.innerHTML = this.xmlhttp.responseText;
		$.htmlParse(div.getElementsByTagName('h3'), 'className', 'resource-list--release-list-item-name', v => {
			i < 4 ? popAlbums.push($.titlecase(v.innerText.trim())) : topAlbums.push($.titlecase(v.innerText.trim()));
			i++;
			if (i == 10) return true;
		});
		doc.close();
		if (popAlbums.length) {
			const mapAlbums = topAlbums.map(v => $.cut(v));
			const match = mapAlbums.includes($.cut(popAlbums[0]));
			if (topAlbums.length > 5 && !match) topAlbums.splice(5, 0, popAlbums[0]);
			else topAlbums = topAlbums.concat(popAlbums);
		}
		topAlbums = [...new Set(topAlbums)];
		topAlbums.length = Math.min(6, topAlbums.length);
		this.on_search_done_callback(this.artist, topAlbums);
	}
}

class DldLastfmGenresWhitelist {
	constructor(state_callback) {
		this.func = null;
		this.ready_callback = state_callback;
		this.timer = null;
		this.xmlhttp = null;
	}

	onStateChange() {
		if (this.xmlhttp != null && this.func != null)
			if (this.xmlhttp.readyState == 4) {
				clearTimeout(this.timer);
				this.timer = null;
				if (this.xmlhttp.status == 200) this.func();
				else $.trace('unable to update last.fm genres whitelist' + ' Status error: ' + this.xmlhttp.status, true);
			}
	}

	search() {
		this.func = null;
		this.xmlhttp = new ActiveXObject('Microsoft.XMLHTTP');
		const URL = 'https://musicbrainz.org/genres';
		this.func = this.analyse;
		this.xmlhttp.open('GET', URL);
		this.xmlhttp.onreadystatechange = this.ready_callback;
		if (!this.timer) {
			const a = this.xmlhttp;
			this.timer = setTimeout(() => {
				a.abort();
				this.timer = null;
			}, 30000);
		}
		this.xmlhttp.send();
	}

	analyse() {
		doc.open();
		const div = doc.createElement('div');
		div.innerHTML = this.xmlhttp.responseText;
		const a = div.getElementsByTagName('a');
		let genres = [];
		for (let i = 0; i < a.length; i++) {
			if (a[i].href.includes('/genre/')) {
				genres.push(a[i].innerText.trim());
			}
		}

		if (genres.length > 860) {
			const pth = `${cfg.storageFolder}lastfm_genre_whitelist.json`;
			const existingGenres = $.jsonParse(pth, [], 'file');
			if (genres.length > existingGenres.length) {
				$.buildPth(pth);
				$.save(pth, JSON.stringify(genres), true);
			}
		}
	}
}
