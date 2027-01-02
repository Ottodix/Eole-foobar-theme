// The search index loads with defer. A query can already be present on
// slow connections when the index becomes available.
document.addEventListener('DOMContentLoaded', () => {
    const input = document.getElementById('doc-search');
    const results = document.getElementById('search-results');
    const data = Array.isArray(window.__DOC_SEARCH__) ? window.__DOC_SEARCH__ : [];
    if (!input || !results) return;

    document.addEventListener('keydown', e => {
        if (e.key !== '/' || e.ctrlKey || e.altKey || e.metaKey || e.isComposing ||
            !(e.target instanceof Element) || e.target.isContentEditable || e.target.closest('input, textarea, select')) return;
        e.preventDefault();
        input.focus();
        input.select();
    });

    function hide() {
        results.hidden = true;
        results.innerHTML = '';
    }

    function render(query) {
        const q = query.trim().toLowerCase();
        if (!q) {
            hide();
            return;
        }

        const matches = data
            .map(item => {
                const name = item.name.toLowerCase();
                const canonical = item.canonical.toLowerCase();
                let score = 9;

                if (name === q) score = 0;
                else if (canonical === q) score = 1;
                else if (name.startsWith(q)) score = 2;
                else if (canonical.startsWith(q)) score = 3;
                else if (name.includes(q)) score = 4;
                else if (canonical.includes(q)) score = 5;

                return { item, score };
            })
            .filter(entry => entry.score < 9)
            .sort((a, b) =>
                a.score - b.score ||
                a.item.name.localeCompare(b.item.name) ||
                a.item.canonical.localeCompare(b.item.canonical)
            )
            .slice(0, 24);

        if (!matches.length) {
            results.innerHTML = '<div class="search-result search-empty">No matches</div>';
            results.hidden = false;
            return;
        }

        results.innerHTML = matches.map(({ item }) =>
            `<a class="search-result" href="${escapeHtml(item.href)}"><b>${escapeHtml(item.canonical)}</b><small>${escapeHtml(item.kind)}</small></a>`
        ).join('');
        results.scrollTop = 0;
        results.hidden = false;
    }

    function escapeHtml(value) {
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    input.addEventListener('input', () => render(input.value));
    input.addEventListener('focus', () => {
        if (input.value.trim()) render(input.value);
    });
    input.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
            input.value = '';
            hide();
            input.blur();
        }
        else if (e.key === 'Enter' && !e.isComposing) {
            const match = results.querySelector('a.selected') || results.querySelector('a');
            if (match) { match.click(); input.blur(); }
        }
        else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            const links = Array.from(results.querySelectorAll('a'));
            if (!links.length) return;
            e.preventDefault();
            const active = results.querySelector('a.selected');
            const step = e.key === 'ArrowDown' ? 1 : -1;
            const index = active ? links.indexOf(active) : (step === 1 ? -1 : 0);
            if (active) active.classList.remove('selected');
            const link = links[(index + step + links.length) % links.length];
            link.classList.add('selected');
            link.scrollIntoView({ block: 'nearest' });
        }
    });
    document.addEventListener('click', e => {
        if (results.contains(e.target)) {
            if (e.target.closest('a.search-result') && e.button === 0 &&
                !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                // Let the clicked anchor finish its default navigation first.
                requestAnimationFrame(hide);
            }
        }
        else if (e.target !== input) hide();
    });
    if (document.activeElement === input && input.value.trim()) render(input.value);
}, { once: true });

// Keep ordinary fragment navigation and modified clicks intact. Clipboard access
// is optional; the link still works in a local/offline copy of the documentation.
(() => {
    function legacyCopy(value) {
        const field = document.createElement('textarea');
        const previous = document.activeElement;
        field.value = value;
        field.setAttribute('readonly', '');
        field.style.cssText = 'position:fixed;left:-9999px;top:0;';
        document.body.appendChild(field);
        field.select();
        let copied = false;
        try { copied = document.execCommand('copy'); }
        catch { /* Native link navigation remains available. */ }
        field.remove();
        if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
        return copied;
    }

    const labels = { js: 'JavaScript', cpp: 'C++', hlsl: 'HLSL', json: 'JSON', text: 'Text' };
    for (const pre of document.querySelectorAll('pre.example, pre.source-code, pre.description-code')) {
        const lang = pre.dataset.language || (pre.className.match(/language-([\w-]+)/) || [])[1] || 'js';
        const tools = document.createElement('div');
        tools.className = 'code-tools';
        tools.textContent = labels[lang] || lang.toUpperCase();
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'copy-code';
        button.setAttribute('aria-live', 'polite');
        button.innerHTML = '<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="7" y="7" width="10" height="11" rx="2"/><path d="M4 13H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v1"/></svg><span>Copy</span>';
        button.addEventListener('click', async () => {
            const text = pre.textContent;
            let ok = false;
            try {
                await navigator.clipboard.writeText(text);
                ok = true;
            } catch { ok = legacyCopy(text); }
            if (!ok) {
                const range = document.createRange();
                range.selectNodeContents(pre);
                const selection = window.getSelection();
                selection.removeAllRanges();
                selection.addRange(range);
            }
            button.toggleAttribute('data-copied', ok);
            const status = button.querySelector('span');
            status.textContent = ok ? 'Copied' : 'Selected';
            clearTimeout(button.resetLabel);
            button.resetLabel = setTimeout(() => {
                button.removeAttribute('data-copied');
                status.textContent = 'Copy';
            }, 1600);
        });
        tools.appendChild(button);
        pre.before(tools);
    }

    function showCopied(link) {
        link.setAttribute('data-copied', '');
        link.title = 'Link copied';
        clearTimeout(link.copyFeedbackTimer);
        link.copyFeedbackTimer = setTimeout(() => {
            link.removeAttribute('data-copied');
            link.title = 'Copy section link';
        }, 1400);
    }

    document.addEventListener('click', event => {
        const link = event.target.closest('.section-permalink');
        if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        const url = link.href;
        if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(url).then(() => showCopied(link), () => {
                if (legacyCopy(url)) showCopied(link);
            });
        }
        else if (legacyCopy(url)) showCopied(link);
    });
})();

// On wide article pages, reuse the static links instead of making a second tree.
(() => {
    const main = document.querySelector('main');
    const contents = main.querySelector('.api-item:first-of-type > .description > .article-contents');
    if (!contents) return;
    const details = contents.querySelector('details');
    const list = details.querySelector('ul');
    const items = Array.from(list.querySelectorAll('a'), link => ({
        link, heading: document.getElementById(decodeURIComponent(link.hash.slice(1)))
    })).filter(item => item.heading);
    if (!items.length) return;

    const article = contents.parentElement;
    const minimumWidth = 244;
    const gap = 32;
    let docked = false;
    const title = document.createElement('div');
    title.className = 'outline-title';
    title.textContent = 'On this page';
    let current, pending = 0;
    function track() {
        pending = 0;
        let lo = 0, hi = items.length;
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (items[mid].heading.getBoundingClientRect().top <= 68) lo = mid + 1;
            else hi = mid;
        }
        const link = lo ? items[lo - 1].link : null;
        if (link === current) return;
        if (current) current.removeAttribute('aria-current');
        current = link;
        if (!link) { list.scrollTop = 0; return; }
        link.setAttribute('aria-current', 'location');
        const box = list.getBoundingClientRect();
        const row = link.getBoundingClientRect();
        if (row.top < box.top || row.bottom > box.bottom) list.scrollTop += row.top - box.top - box.height * .3;
    }
    function schedule() {
        if (!pending) pending = requestAnimationFrame(track);
    }
    function layout() {
        // Read the same column edge on every page. The fixed outline can
        // occupy spare space, but never affects the width of that column.
        const left = Math.ceil(article.getBoundingClientRect().right) + gap;
        const room = document.documentElement.clientWidth - left - 18;
        const fits = room >= minimumWidth;
        if (fits) contents.style.left = left + 'px';
        if (fits === docked) {
            if (docked) schedule();
            return;
        }

        docked = fits;
        contents.classList.toggle('outline', docked);
        details.hidden = docked;
        if (docked) {
            contents.append(title, list);
            window.addEventListener('scroll', schedule, { passive: true });
            schedule();
        }
        else {
            window.removeEventListener('scroll', schedule);
            cancelAnimationFrame(pending);
            pending = 0;
            contents.style.removeProperty('left');
            title.remove();
            details.append(list);
            if (current) current.removeAttribute('aria-current');
            current = null;
        }
    }
    window.addEventListener('resize', layout);
    window.addEventListener('load', layout);
    layout();
})();
