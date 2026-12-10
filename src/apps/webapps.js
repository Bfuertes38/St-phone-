/** Google / Yandex / Wikipedia / Z-Library: story-synced search & library. */
import { h, icon, avatar, sheet, toast } from '../render.js';
import { getData, saveNow, getCast } from '../store.js';
import { openPostPage } from './postpage.js';
import { generateSearchResults, generateWikiArticle, generateBooks, generateBookExcerpt } from '../storyseed.js';

const CONFIG = {
    google: { name: 'Google', sub: 'SEARCH', cls: 'is-google', placeholder: 'Search anything in this world' },
    yandex: { name: 'Yandex', sub: 'ПОИСК', cls: 'is-yandex', placeholder: 'Искать в этом мире' },
    wiki: { name: 'Wikipedia', sub: 'ENCYCLOPEDIA', cls: 'is-wiki', placeholder: 'Search articles' },
    zlib: { name: 'Z-Library', sub: 'E-BOOKS', cls: 'is-zlib', placeholder: 'Search title, author, genre' },
};

export function mountWebApp(kind) {
    return (host, { nav }) => mount(host, nav, kind);
}

function fallbackResults(query) {
    return [
        { title: query + ' · Old Town Wiki', url: 'oldcity.wiki/' + encodeURIComponent(query), snippet: 'Article on "' + query + '", covering its history in Old Town, related people, and recent rumors.' },
        { title: 'Anyone know about ' + query + '?', url: 'bbs.oldcity/thread/2041', snippet: 'A forum thread with a few replies—one mentions spotting it on a snowy night.' },
        { title: query + ' — Local News', url: 'news.oldcity/' + encodeURIComponent(query), snippet: 'Local press coverage matching the timeline of recent story events.' },
        { title: 'Old photo of ' + query, url: 'archive.oldcity/photo', snippet: 'A faded photograph showing the clock tower and the old street.' },
    ];
}

function mount(host, nav, kind) {
    const config = CONFIG[kind];
    nav.setChrome?.(kind === 'zlib' ? 'dark' : 'light');
    let busy = false;
    let query = '';
    let results = [];
    let article = null;
    let books = [];
    let tab = 'search';   // zlib：搜索 / 书库

    const body = h('div', { class: 'mp-webapp__body' });
    const input = h('input', { class: 'mp-webapp__input', type: 'search', placeholder: config.placeholder });
    const submit = h('button', { type: 'button', class: 'mp-webapp__go', 'aria-label': 'Search' }, icon('search'));
    const tabsBar = kind === 'zlib'
        ? h('div', { class: 'mp-zlib__tabs' },
            h('button', { type: 'button', class: 'mp-zlib__tab is-on', text: 'Search', onclick: () => switchTab('search') }),
            h('button', { type: 'button', class: 'mp-zlib__tab', text: 'Library', onclick: () => switchTab('books') }))
        : null;
    const el = h('div', { class: 'mp-webapp ' + config.cls },
        h('div', { class: 'mp-nav' },
            h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'Back', onclick: () => nav.home() }, icon('back')),
            h('div', { class: 'mp-nav__title' }, config.name, h('small', { text: config.sub })),
            h('div', { class: 'mp-nav__spacer' }),
        ),
        h('div', { class: 'mp-webapp__search' }, input, submit),
        tabsBar,
        body,
    );

    function switchTab(next) {
        tab = next;
        [...(tabsBar?.children || [])].forEach(button => button.classList.toggle('is-on', (button.textContent === 'Library') === (tab === 'books')));
        paint();
    }
    host.appendChild(el);

    function paint() {
        body.innerHTML = '';
        if (busy) {
            body.appendChild(h('div', { class: 'mp-webapp__state' }, h('span', { class: 'mp-webapp__dots' }, h('i'), h('i'), h('i')), 'Searching this world…'));
            return;
        }
        if (kind === 'wiki') {
            if (!article) {
                body.appendChild(h('div', { class: 'mp-webapp__hero' },
                    h('div', { class: 'mp-webapp__logo' }, icon('book')),
                    h('div', { class: 'mp-webapp__title', text: query ? 'No results for "' + query + '"' : 'Search this world' }),
                    h('div', { class: 'mp-webapp__sub', text: 'Articles are generated from recent story and memory.' }),
                ));
                return;
            }
            body.appendChild(h('article', { class: 'mp-wiki' },
                h('h1', { text: article.title }),
                h('p', { class: 'mp-wiki__summary', text: article.summary }),
                ...article.sections.map(section => h('section', {},
                    h('h2', { text: section.h }),
                    h('p', { text: section.p }),
                )),
                h('div', { class: 'mp-wiki__foot', text: 'From this world · Encyclopedia' }),
            ));
            return;
        }
        if (kind === 'zlib') {
            if (tab === 'books') { drawBooks(); return; }
            if (!books.length) {
                body.appendChild(h('div', { class: 'mp-webapp__hero' },
                    h('div', { class: 'mp-webapp__logo' }, icon('book')),
                    h('div', { class: 'mp-webapp__title', text: query ? 'No results for "' + query + '"' : 'Find a book' }),
                    h('div', { class: 'mp-webapp__sub', text: 'Books are generated from the story, memory, and character backgrounds.' }),
                ));
                const cast = getCast();
                if (!query && cast.length) {
                    body.appendChild(h('div', { class: 'mp-zlib__shelf-title', text: 'Character Shelf' }));
                    body.appendChild(h('div', { class: 'mp-zlib__shelf' },
                        ...cast.slice(0, 8).map(person => h('button', {
                            type: 'button', class: 'mp-zlib__shelf-item',
                            onclick: () => { input.value = person.name; search(); },
                        }, avatar({ name: person.name, size: 42 }), h('span', { text: person.name }))),
                    ));
                }
                return;
            }
            for (const book of books) {
                body.appendChild(h('button', { type: 'button', class: 'mp-zlib__book', onclick: () => openBook(book) },
                    h('div', { class: 'mp-zlib__cover', text: (book.title || 'B').slice(0, 1) }),
                    h('div', { class: 'mp-zlib__main' },
                        h('div', { class: 'mp-zlib__title', text: book.title }),
                        h('div', { class: 'mp-zlib__meta', text: [book.author, book.year ? String(book.year) : '', book.format].filter(Boolean).join(' · ') }),
                        book.owner ? h('div', { class: 'mp-zlib__why', text: 'For ' + book.owner }) : null,
                        h('div', { class: 'mp-zlib__desc', text: book.desc }),
                    ),
                ));
            }
            return;
        }
        if (!results.length) {
            body.appendChild(h('div', { class: 'mp-webapp__hero' },
                h('div', { class: 'mp-webapp__logo' }, icon('search')),
                h('div', { class: 'mp-webapp__title', text: query ? 'No results for "' + query + '"' : 'Search anything' }),
                h('div', { class: 'mp-webapp__sub', text: 'Results draw from recent story, memory, and phone chats.' }),
            ));
            return;
        }
        body.appendChild(h('div', { class: 'mp-webapp__count', text: results.length + ' results found' }));
        for (const result of results) {
            body.appendChild(h('button', { type: 'button', class: 'mp-webapp__result', onclick: () => openPostPage({
                item: result, app: config.name, title: result.title,
                body: result.snippet + '\n\n' + result.url,
                meta: result.url,
            }) },
                h('div', { class: 'mp-webapp__result-url', text: result.url }),
                h('div', { class: 'mp-webapp__result-title', text: result.title }),
                h('div', { class: 'mp-webapp__result-snippet', text: result.snippet }),
            ));
        }
    }

    /** 书库：这部手机里已经"下载"过的书。 */
    function drawBooks() {
        const saved = Object.values(getData().books || {}).filter(book => book && book.title);
        if (!saved.length) {
            body.appendChild(h('div', { class: 'mp-webapp__hero' },
                h('div', { class: 'mp-webapp__logo' }, icon('book')),
                h('div', { class: 'mp-webapp__title', text: 'Library is empty' }),
                h('div', { class: 'mp-webapp__sub', text: 'Download any book you find to save it here.' }),
            ));
            return;
        }
        body.appendChild(h('div', { class: 'mp-webapp__count', text: saved.length + ' books' }));
        for (const book of saved) {
            body.appendChild(h('button', { type: 'button', class: 'mp-zlib__book', onclick: () => openSavedBook(book) },
                h('div', { class: 'mp-zlib__cover', text: (book.title || 'B').slice(0, 1) }),
                h('div', { class: 'mp-zlib__main' },
                    h('div', { class: 'mp-zlib__title', text: book.title }),
                    h('div', { class: 'mp-zlib__meta', text: [book.author, book.year ? String(book.year) : '', book.format].filter(Boolean).join(' · ') }),
                    h('div', { class: 'mp-zlib__desc', text: book.desc || 'No description.' }),
                ),
            ));
        }
    }

    function openSavedBook(book) {
        const dialog = sheet({
            title: book.title,
            content: h('div', { class: 'mp-field-list' },
                h('div', { class: 'mp-zlib__detailmeta', text: [book.author, book.year ? String(book.year) : '', book.format].filter(Boolean).join(' · ') }),
                h('div', { class: 'mp-zlib__desc', text: book.desc || 'No description available.' }),
                h('div', { class: 'mp-st-hint', text: 'Saved in your phone library.' }),
            ),
            actions: h('div', { class: 'mp-reader__acts' },
                h('button', { class: 'mp-btn ghost small', type: 'button', text: 'Preview', onclick: () => { dialog.close(); openReader(book); } }),
                h('button', {
                    class: 'mp-btn ghost small', type: 'button', text: 'Remove',
                    onclick: () => {
                        const data = getData();
                        if (data.books) delete data.books[book.title];
                        saveNow('data');
                        dialog.close();
                        paint();
                        toast('Removed from library');
                    },
                })),
        });
        return dialog;
    }

    function openBook(book) {
        sheet({
            title: book.title,
            content: h('div', { class: 'mp-field-list' },
                h('div', { class: 'mp-zlib__detailmeta', text: [book.author, book.year ? String(book.year) : '', book.format].filter(Boolean).join(' · ') }),
                book.owner ? h('div', { class: 'mp-zlib__why', text: 'For ' + book.owner + (book.why ? ': ' + book.why : '') }) : null,
                h('div', { class: 'mp-zlib__desc', text: book.desc || 'No description available.' }),
                h('div', { class: 'mp-st-hint', text: 'Download to save to your phone library.' }),
            ),
            actions: h('div', { class: 'mp-reader__acts' },
                h('button', { class: 'mp-btn ghost small', type: 'button', text: 'Preview', onclick: () => { dialog.close(); openReader(book); } }),
                h('button', {
                    class: 'mp-btn primary small', type: 'button', text: 'Download',
                    onclick: () => { saveBook(book); dialog.close(); },
                })),
        });
        return dialog;
    }

    function saveBook(book) {
        const data = getData();
        data.books = data.books && typeof data.books === 'object' ? data.books : {};
        data.books[book.title] = { ...book, ts: Date.now() };
        saveNow('data');
        toast('Saved to library');
    }

    /** 阅读页：整页覆盖，正文滚动。 */
    function openReader(book) {
        const screen = document.querySelector('.mp-screen');
        if (!screen) return null;
        const chip = screen.querySelector('.mp-backchip');
        if (chip) chip.style.display = 'none';
        const close = () => {
            page.classList.add('is-closing');
            setTimeout(() => { page.remove(); if (chip) chip.style.display = ''; }, 200);
        };
        const scroll = h('div', { class: 'mp-reader__scroll' });
        const page = h('div', { class: 'mp-reader' },
            h('div', { class: 'mp-reader__bar' },
                h('button', { type: 'button', class: 'mp-reader__back', onclick: close }, icon('back')),
                h('div', { class: 'mp-reader__title', text: book.title || 'Untitled' }),
                h('button', { type: 'button', class: 'mp-reader__act', 'aria-label': 'Save to Library', onclick: () => saveBook(book) }, icon('download')),
            ),
            scroll,
        );
        screen.appendChild(page);
        scroll.appendChild(h('div', { class: 'mp-webapp__state' }, h('span', { class: 'mp-webapp__dots' }, h('i'), h('i'), h('i')), 'Opening…'));
        generateBookExcerpt(book).then(excerpt => {
            scroll.innerHTML = '';
            scroll.appendChild(h('div', { class: 'mp-reader__meta', text: [book.author, book.year ? String(book.year) : '', book.format].filter(Boolean).join(' · ') || 'Anonymous' }));
            scroll.appendChild(h('h1', { class: 'mp-reader__h1', text: book.title || 'Untitled' }));
            scroll.appendChild(h('h2', { class: 'mp-reader__h2', text: excerpt.chapter }));
            for (const para of String(excerpt.text || '').split(/\n+/)) {
                if (para.trim()) scroll.appendChild(h('p', { class: 'mp-reader__p', text: para.trim() }));
            }
            scroll.appendChild(h('div', { class: 'mp-reader__foot', text: '— End of Preview —' }));
            scroll.scrollTop = 0;
        }).catch(() => {
            scroll.innerHTML = '';
            scroll.appendChild(h('div', { class: 'mp-webapp__state', text: 'Could not open this book right now; try again later' }));
        });
        return page;
    }

    async function search() {
        const value = input.value.trim();
        if (!value || busy) return;
        query = value;
        busy = true;
        paint();
        try {
            if (kind === 'wiki') {
                article = await generateWikiArticle(value);
                if (!article) article = { title: value, summary: 'Article about "' + value + '".', sections: [{ h: 'Rumors', p: 'Locals say it is connected to recent events, though few records remain.' }] };
            } else if (kind === 'zlib') {
                books = await generateBooks(value);
                if (!books.length) books = [{ title: value + ' & Old Town', author: 'Anonymous', year: 2024, desc: 'An e-book tied to this world.', format: 'EPUB' }];
            } else {
                results = await generateSearchResults({ engine: config.name, query: value });
                if (!results.length) results = fallbackResults(value);
            }
            const data = getData();
            data.webapps = data.webapps && typeof data.webapps === 'object' ? data.webapps : {};
            data.webapps[kind] = { query: value, ts: Date.now() };
            saveNow('data');
        } catch (error) {
            toast(String(error?.message || 'Search failed'), 3000);
        } finally {
            busy = false;
            paint();
        }
    }

    submit.addEventListener('click', search);
    input.addEventListener('keydown', event => { if (event.key === 'Enter') search(); });
    paint();
    return { refresh: paint };
}