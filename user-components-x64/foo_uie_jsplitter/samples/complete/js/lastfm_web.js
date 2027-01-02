'use strict';

// Public artist pages used by Last.fm Bio and Thumbs. No API key required.
const lastfmWeb = {
	headers: {
		'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36',
		'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
		'Accept-Language': 'en-US,en;q=0.9',
		'Cache-Control': 'no-cache',
		'If-Modified-Since': 'Sat, 1 Jan 2000 00:00:00 GMT',
		'Referer': 'https://www.last.fm/'
	},

	async page(artist, section, lang = 'en') {
		const prefix = lang === 'en' ? '' : lang + '/';
		const url = 'https://www.last.fm/' + prefix + 'music/' + encodeURIComponent(artist) + '/+' + section;
		const response = await http.RequestAsync(url, {Headers: this.headers}).Result;
		if (response.Status !== 200) throw new Error('Last.fm HTTP ' + response.Status);
		const page = utils.ParseHtml(response.Body);
		if (!page) throw new Error('Could not parse Last.fm page.');
		return page;
	}
};
