/**
 * Browser: address bar, quick links, search results, and generated web pages.
 */
import { h, icon, toast } from '../render.js';
import { getData, saveNow } from '../store.js';
import { browse, searchWeb } from '../ai.js';
import { setOneShot } from '../st.js';

const SHORTCUTS = [
    { name: 'Search', icon: 'search', query: 'recent city news' },
    { name: 'Wiki', icon: 'book', query: 'Old Town encyclopedia' },
    { name: 'Weather', icon: 'weather', query: 'today weather' },
    { name: 'Forum', icon: 'hash', query: 'local forum threads' },
];

export function mountBrowser(host, { nav }) {
    let page = getData().browser?.last || null;
    let loading = false;
    let address = page?.url || '';
    let stack = [];   // 后退栈

    const el = h('div', { class: 'mp-br' });
    const body = h('div', { class: 'mp-br__body' });
    const bar = h('div', { class: 'mp-br__bar' });
    el.append(bar, body);
    host.appendChild(el);

    function bookmarks() {
        const data = getData();
        data.browser = data.browser || { last: null, history: [] };
        if (!Array.isArray(data.browser.bookmarks)) data.browser.bookmarks = [];
        return data.browser.bookmarks;
    }

    function isBookmarked(url) {
        return !!url && bookmarks().some(item => item.url === url);
    }

    function toggleBookmark() {
        if (!address) { toast('Open a page first'); return; }
        const data = getData();
        data.browser = data.browser || { last: null, history: [] };
        const list = bookmarks();
        const index = list.findIndex(item => item.url === address);
        if (index >= 0) {
            list.splice(index, 1);
            toast('Bookmark removed');
        } else {
            list.unshift({ url: address, title: page?.title || address, ts: Date.now() });
            toast('Bookmarked on Browser home');
        }
        saveNow('data');
    }

    function renderBar() {
        bar.innerHTML = '';
        const home = h('button', {
            type: 'button', class: 'mp-br__icon', 'aria-label': 'Back',
            onclick: () => {
                if (stack.length) {
                    const prev = stack.pop();
                    page = prev || null;
                    address = prev?.url || '';
                    render();
                    return;
                }
                if (page) { page = null; address = ''; render(); }
                else nav.back();
            },
        }, icon('back'));
        const star = h('button', {
            type: 'button', class: 'mp-br__icon mp-br__star' + (isBookmarked(address) ? ' is-on' : ''), 'aria-label': 'Bookmark',
            onclick: () => { toggleBookmark(); renderBar(); },
        }, icon('star'));
        const input = h('input', {
            type: 'text', value: address, placeholder: 'Enter URL or search',
            oninput: event => { address = event.target.value; },
            onkeydown: event => { if (event.key === 'Enter') go(address); },
        });
        const refresh = h('button', { type: 'button', class: 'mp-br__icon', 'aria-label': 'Refresh', onclick: () => { if (address) go(address); } }, icon('refresh'));
        const submitAddr = h('button', {
            type: 'button', class: 'mp-br__icon', 'aria-label': 'Go',
            onclick: () => { const value = address.trim(); if (value) go(value); },
        }, icon('chevron'));
        bar.append(home, h('div', { class: 'mp-br__addr' }, h('span', { class: 'mp-br__lock' }, icon('lock')), input), submitAddr, star, refresh);
    }

    function render() {
        renderBar();
        body.innerHTML = '';
        if (!page) renderHome();
        else if (page.type === 'results') renderResults(page);
        else renderPage(page);
    }

    /** 搜索结果页：一排排条目，点一条再生成正文。 */
    function renderResults(item) {
        const wrap = h('div', { class: 'mp-br__results' });
        wrap.appendChild(h('div', { class: 'mp-br__results-meta', text: 'About ' + (item.results?.length || 0) + ' results' }));
        for (const result of item.results || []) {
            wrap.appendChild(h('button', {
                type: 'button', class: 'mp-br__result',
                onclick: () => openResult(result),
            },
                h('div', { class: 'mp-br__result-top' },
                    h('span', { class: 'mp-br__result-site', text: result.site }),
                    h('span', { class: 'mp-br__result-url', text: result.url || result.site })),
                h('div', { class: 'mp-br__result-title', text: result.title }),
                h('div', { class: 'mp-br__result-snippet', text: result.snippet }),
            ));
        }
        if (item.related?.length) {
            const related = h('div', { class: 'mp-br__related' });
            for (const word of item.related) {
                related.appendChild(h('button', { type: 'button', class: 'mp-br__chip', text: word, onclick: () => go(word) }));
            }
            wrap.appendChild(h('div', { class: 'mp-br__related-label', text: 'Related Searches' }));
            wrap.appendChild(related);
        }
        body.appendChild(wrap);
    }

    /** 点开一条搜索结果：生成那一页的正文。 */
    async function openResult(result) {
        if (loading) return;
        loading = true;
        if (page) stack = [...stack.slice(-9), page];
        address = result.url || result.title;
        renderBar();
        body.innerHTML = '';
        body.appendChild(h('div', { class: 'mp-br__loading' }, icon('refresh'), h('span', { text: 'Opening ' + (result.title || '') })));
        try {
            const item = await browse(result.title + (result.site ? ' ' + result.site : ''));
            page = { ...item, site: result.site, url: result.url || item.url };
            const data = getData();
            data.browser = data.browser || { last: null, history: [] };
            data.browser.last = page;
            data.browser.history = [...new Set([...(data.browser.history || []), address])].slice(-10);
            saveNow('data');
        } catch {
            toast('Could not load this page', 3000);
        } finally {
            loading = false;
            render();
        }
    }

    function renderHome() {
        const home = h('div', { class: 'mp-br__home' });
        home.appendChild(h('div', { class: 'mp-br__logo', text: 'Mirage' }));
        home.appendChild(h('div', { class: 'mp-br__logo-sub', text: 'Webpages of this world' }));

        const run = value => {
            const text = String(value || '').trim();
            if (!text) { toast('Enter something first'); return; }
            go(text);
        };
        const input = h('input', {
            type: 'text', placeholder: 'Search anything…',
            onkeydown: event => { if (event.key === 'Enter') run(event.target.value); },
        });
        const goBtn = h('button', {
            type: 'button', class: 'mp-br__go', 'aria-label': 'Search',
            onclick: () => run(input.value),
        }, icon('chevron'));
        home.appendChild(h('div', { class: 'mp-br__search' }, icon('search'), input, goBtn));

        const shortcuts = h('div', { class: 'mp-br__shortcuts' });
        for (const item of SHORTCUTS) {
            shortcuts.appendChild(h('button', {
                type: 'button', class: 'mp-br__shortcut',
                onclick: () => go(item.query),
            }, icon(item.icon), h('span', { text: item.name })));
        }
        home.appendChild(shortcuts);

        const saved = bookmarks();
        if (saved.length) {
            home.appendChild(h('div', { class: 'mp-br__recent-head' },
                h('div', { class: 'mp-br__recent-label', text: 'Bookmarks' })));
            const favWrap = h('div', { class: 'mp-br__favs' });
            for (const item of saved.slice(0, 6)) {
                favWrap.appendChild(h('button', {
                    type: 'button', class: 'mp-br__fav',
                    onclick: () => go(item.url),
                }, icon('star'), h('span', { text: item.title || item.url })));
            }
            home.appendChild(favWrap);
        }
        body.appendChild(home);

        const history = getData().browser?.history || [];
        if (!history.length) return;
        const recent = h('div', { class: 'mp-br__recent' },
            h('div', { class: 'mp-br__recent-head' },
                h('div', { class: 'mp-br__recent-label', text: 'Recent' }),
                h('button', {
                    type: 'button', class: 'mp-br__clear', text: 'Clear',
                    onclick: () => {
                        const data = getData();
                        data.browser = data.browser || { last: null, history: [] };
                        data.browser.history = [];
                        saveNow('data');
                        render();
                    },
                }),
            ),
        );
        for (const url of history.slice().reverse().slice(0, 5)) {
            recent.appendChild(h('div', { class: 'mp-br__recent-item' },
                h('button', { type: 'button', class: 'mp-br__recent-row', text: url, onclick: () => go(url) }),
                h('button', {
                    type: 'button', class: 'mp-br__del', 'aria-label': 'Delete history',
                    onclick: event => {
                        event.stopPropagation();
                        const data = getData();
                        data.browser = data.browser || { last: null, history: [] };
                        data.browser.history = (data.browser.history || []).filter(item => item !== url);
                        saveNow('data');
                        render();
                    },
                }, icon('close')),
            ));
        }
        body.appendChild(recent);
    }

    function renderPage(item) {
        const article = h('article', { class: 'mp-br__article' });
        article.appendChild(h('div', { class: 'mp-br__site', text: (item.url || '').split('/')[0] + ' · Mirage Web' }));
        article.appendChild(h('h1', { class: 'mp-br__title', text: item.title }));
        if (item.summary) article.appendChild(h('p', { class: 'mp-br__summary', text: item.summary }));
        for (const section of item.sections || []) {
            if (section.h) article.appendChild(h('h2', { class: 'mp-br__h2', text: section.h }));
            article.appendChild(h('p', { class: 'mp-br__p', text: section.p }));
        }
        if (item.links?.length) {
            const links = h('div', { class: 'mp-br__links' }, h('div', { class: 'mp-br__links-label', text: 'Related Links' }));
            for (const link of item.links) {
                links.appendChild(h('button', { type: 'button', class: 'mp-br__link', text: link.title, onclick: () => go(link.url || link.title) }));
            }
            article.appendChild(links);
        }
        body.appendChild(article);

        const bring = h('button', { type: 'button', class: 'mp-btn small', onclick: () => {
            setOneShot('[Browser Page]\n' + item.title + '\n' + (item.summary || '') + '\n' + (item.sections || []).map(section => section.p).join('\n'));
            toast('Queued for next story prompt');
        } }, 'Use in Story');
        const again = h('button', { type: 'button', class: 'mp-btn small', onclick: () => go(item.title) }, 'Refresh');
        body.appendChild(h('div', { class: 'mp-br__actions' }, bring, again));
    }

    async function go(query) {
        const value = String(query || '').trim();
        if (!value || loading) return;
        loading = true;
        if (page) stack = [...stack.slice(-9), page];
        address = value;
        renderBar();
        body.innerHTML = '';
        body.appendChild(h('div', { class: 'mp-br__loading' }, icon('refresh'), h('span', { text: 'Opening ' + value })));
        try {
            const item = await searchWeb(value);
            page = item;
            const data = getData();
            data.browser = data.browser || { last: null, history: [] };
            data.browser.last = item;
            data.browser.history = [...new Set([...(data.browser.history || []), value])].slice(-10);
            saveNow('data');
        } catch (error) {
            toast('Could not load this page', 3000);
        } finally {
            loading = false;
            render();
        }
    }

    render();
    return { refresh: () => render() };
}