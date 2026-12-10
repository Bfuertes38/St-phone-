/**
 * TikTok: full-screen vertical short video feed.
 */
import { h, icon, avatar, sheet, toast } from '../render.js';
import { artFor } from '../art.js';
import { cachedImage, warmImages } from '../imagegen.js';
import { getFeed, setFeed, saveNow } from '../store.js';
import { userName } from '../st.js';
import { openVideo } from './video.js';

import { loadFeed, bindAutoMore, refreshFeed, num, moodOf } from './feed-common.js';

export function mountTikTok(host, { nav }) {
    nav.setChrome?.('dark');
    let items = [];
    let loading = false;
    let tab = 'For You';
    let query = '';
    const liked = new Set();
    const following = new Set();

    const el = h('div', { class: 'mp-tt' });
    const feed = h('div', { class: 'mp-tt__feed' });
    const tabs = h('div', { class: 'mp-tt__tabs' });
    const followTab = h('button', { type: 'button', class: 'mp-tt__tab', text: 'Following', onclick: () => setTab('Following') });
    const recTab = h('button', { type: 'button', class: 'mp-tt__tab on', text: 'For You', onclick: () => setTab('For You') });
    tabs.append(followTab, recTab);

    const head = h('div', { class: 'mp-tt__head' },
        h('button', { type: 'button', class: 'mp-tt__icon', 'aria-label': 'Refresh', onclick: () => refresh() }, icon('sparkle')),
        tabs,
        h('button', { type: 'button', class: 'mp-tt__icon', 'aria-label': 'Search', onclick: () => openSearch() }, icon('search')),
    );

    const navBar = h('div', { class: 'mp-tt__nav' },
        navItem('home', 'Home', () => setTab('For You')),
        navItem('contacts', 'Friends', () => setTab('Following')),
        h('button', { type: 'button', class: 'mp-tt__plus', 'aria-label': 'Post', onclick: () => publish() }, icon('plus')),
        navItem('message', 'Inbox', () => notifications()),
        navItem('user', 'Profile', () => mePage()),
    );

    el.append(feed, head, navBar);
    host.appendChild(el);
    window.addEventListener('mp-image', applyImages);

    function navItem(iconName, label, onClick) {
        return h('button', { type: 'button', class: 'mp-tt__navitem', onclick: onClick },
            icon(iconName),
            h('span', { text: label }),
        );
    }

    function setTab(next) {
        tab = next;
        followTab.classList.toggle('on', tab === 'Following');
        recTab.classList.toggle('on', tab === 'For You');
        if (tab === 'Following' && !following.size) toast('Not following anyone yet—tap + on a video to follow');
        paint();
        feed.scrollTop = 0;
    }

    function visibleItems() {
        let list = items;
        if (tab === 'Following') list = list.filter(item => following.has(item.author));
        if (query) {
            const key = query.toLowerCase();
            list = list.filter(item => [item.author, item.title, item.desc, ...(item.tags || [])].join(' ').toLowerCase().includes(key));
        }
        return list;
    }

    function paint() {
        const list = visibleItems();
        feed.innerHTML = '';
        for (const item of list) feed.appendChild(card(item));
        if (!list.length) {
            const text = tab === 'Following' ? 'No new videos from people you follow.' : query ? 'No videos found for "' + query + '".' : 'No videos yet. Tap refresh above.';
            feed.appendChild(h('div', { class: 'mp-tt__empty', text }));
        }
    }

    function render(list) {
        items = Array.isArray(list) ? list : [];
        paint();
        loading = false;
        warmImages(items, item => [item.title, item.desc, (item.tags || []).join(' ')].filter(Boolean).join('，'), 2);
    }

    function imgKey(item) { return String(item.id || item.title || item.author || '').slice(0, 80); }

    function imageFor(item) {
        return cachedImage(imgKey(item)) || artFor(item.id + item.title + item.author, moodOf(item));
    }

    function applyImages() {
        feed.querySelectorAll('[data-imgkey]').forEach(node => {
            const url = cachedImage(node.dataset.imgkey);
            if (url) node.style.backgroundImage = url;
        });
    }

    function card(item) {
        const isLiked = liked.has(item.id);
        const heart = h('button', {
            type: 'button', class: 'mp-tt__act' + (isLiked ? ' liked' : ''),
            onclick: () => {
                if (liked.has(item.id)) liked.delete(item.id);
                else liked.add(item.id);
                heart.classList.toggle('liked');
                count.textContent = num(item.likes + (liked.has(item.id) ? 1 : 0));
            },
        }, icon('heart'), h('span', { class: 'mp-tt__count', text: num(item.likes) }));
        const count = heart.querySelector('.mp-tt__count');

        const openPage = event => {
            if (event?.target?.closest?.('button')) return;
            openVideo(item, { app: 'TikTok' });
        };
        return h('div', { class: 'mp-tt__card', 'data-mood': moodOf(item), onclick: openPage },
            h('div', { class: 'mp-tt__art', 'data-imgkey': imgKey(item), style: { backgroundImage: imageFor(item) } },
                h('span', { class: 'mp-tt__blob a' }),
                h('span', { class: 'mp-tt__blob b' }),
                h('span', { class: 'mp-tt__grain' }),
            ),
            h('div', { class: 'mp-tt__rail' },
                h('div', { class: 'mp-tt__avatar' }, avatar({ name: item.author, size: 46 })),
                h('button', {
                    type: 'button', class: 'mp-tt__follow' + (following.has(item.author) ? ' on' : ''),
                    text: following.has(item.author) ? '✓' : '+',
                    onclick: event => {
                        event.stopPropagation();
                        if (following.has(item.author)) following.delete(item.author);
                        else following.add(item.author);
                        event.currentTarget.classList.toggle('on');
                        event.currentTarget.textContent = following.has(item.author) ? '✓' : '+';
                    },
                }),
                heart,
                h('button', { type: 'button', class: 'mp-tt__act', onclick: () => openVideo(item, { app: 'TikTok' }) }, icon('comment'), h('span', { class: 'mp-tt__count', text: num(item.comments) })),
                h('button', { type: 'button', class: 'mp-tt__act', onclick: () => share(item) }, icon('share'), h('span', { class: 'mp-tt__count', text: num(item.shares) })),
                h('span', { class: 'mp-tt__disc' }, icon('music')),
            ),
            h('div', { class: 'mp-tt__meta' },
                h('div', { class: 'mp-tt__author', text: '@' + item.author }),
                item.title ? h('div', { class: 'mp-tt__title', text: item.title }) : null,
                h('div', { class: 'mp-tt__desc', text: item.desc }),
                h('div', { class: 'mp-tt__tags' }, ...(item.tags || []).map(tag => h('span', { text: '#' + tag }))),
                h('div', { class: 'mp-tt__music' }, icon('music'), h('span', { text: 'Original Sound · ' + item.music })),
            ),
        );
    }

    function share(item) {
        const text = [item.title, item.desc, (item.tags || []).map(tag => '#' + tag).join(' ')].filter(Boolean).join('\n');
        sheet({
            title: 'Share Video',
            content: h('div', { class: 'mp-field-list' },
                h('div', { class: 'mp-tt__notice', text: '「' + (item.title || item.desc) + '」' }),
                h('div', { class: 'mp-st-hint', text: text }),
            ),
            actions: h('div', { class: 'mp-st-row' },
                h('button', {
                    class: 'mp-btn primary small', type: 'button', text: 'Copy Caption',
                    onclick: async () => {
                        try { await navigator.clipboard?.writeText(text); toast('Copied'); }
                        catch { toast('Copy failed—long-press text to copy'); }
                    },
                }),
            ),
        });
    }

    function openSearch() {
        const input = h('input', { class: 'mp-input', type: 'text', placeholder: 'Search videos, creators, tags', value: query });
        const s = sheet({
            title: 'Search',
            content: h('div', { class: 'mp-field-list' }, input),
            actions: h('button', {
                class: 'mp-btn primary small', type: 'button', text: 'Search',
                onclick: () => {
                    query = input.value.trim();
                    s.close();
                    // 视频流还没生成（或者一条都没匹配上）时，给一条本地结果，别让搜索看起来没反应
                    if (query && !items.some(item => [item.title, item.desc, item.author, ...(item.tags || [])].join(' ').includes(query))) {
                        items = [{ id: 'search-' + query, title: query, desc: 'A street-view clip about "' + query + '" in this world.', author: 'Passerby', tags: [query], likes: 24, comments: 6, video: true }, ...items];
                    }
                    paint();
                    feed.scrollTop = 0;
                    if (query) toast('Search: ' + query);
                },
            }),
        });
    }

    function publish() {
        const title = h('input', { class: 'mp-input', type: 'text', placeholder: 'Title, e.g. After the Snow' });
        const desc = h('textarea', { class: 'mp-input', rows: '3', placeholder: 'Say something about this moment…' });
        const tags = h('input', { class: 'mp-input', type: 'text', placeholder: 'Tags, separated by spaces or commas' });
        const s = sheet({
            title: 'Post Video',
            content: h('div', { class: 'mp-field-list' },
                h('div', {}, h('label', { text: 'Title' }), title),
                h('div', {}, h('label', { text: 'Caption' }), desc),
                h('div', {}, h('label', { text: 'Tags' }), tags),
            ),
            actions: h('button', {
                class: 'mp-btn primary small', type: 'button', text: 'Post',
                onclick: () => {
                    const text = desc.value.trim() || title.value.trim();
                    if (!text) { toast('Write something first'); return; }
                    const item = {
                        id: 'tt-' + Date.now().toString(36),
                        author: userName() || 'Me',
                        title: title.value.trim().slice(0, 80),
                        desc: text.slice(0, 400),
                        tags: tags.value.split(/[\s,，、]+/).map(x => x.replace(/^#/, '').trim()).filter(Boolean).slice(0, 5),
                        music: 'Original Sound',
                        likes: 0,
                        comments: 0,
                        shares: 0,
                    };
                    items.unshift(item);
                    setFeed('tiktok', items);
                    saveNow('data');
                    s.close();
                    query = '';
                    setTab('For You');
                    feed.scrollTop = 0;
                    toast('Posted');
                },
            }),
        });
    }

    function notifications() {
        const rows = [];
        for (const item of items.slice(0, 8)) {
            if (liked.has(item.id)) rows.push(h('div', { class: 'mp-tt__notice' }, h('b', { text: item.author }), ' liked your video'));
        }
        if (following.size) rows.push(h('div', { class: 'mp-tt__notice', text: 'Following ' + [...following].join(', ') }));
        sheet({
            title: 'Inbox',
            content: h('div', { class: 'mp-field-list' }, rows.length ? rows : h('div', { class: 'mp-st-hint', text: 'No notifications yet. Likes and follows will appear here.' })),
        });
    }

    function mePage() {
        const mine = items.filter(item => item.author === (userName() || 'Me'));
        sheet({
            title: 'Profile',
            content: h('div', { class: 'mp-me' },
                h('div', { class: 'mp-me__top' }, avatar({ name: userName() || 'Me', size: 54 }), h('div', {}, h('div', { class: 'mp-me__name', text: userName() || 'Me' }), h('div', { class: 'mp-me__phone', text: '@' + (userName() || 'Me') }))),
                h('div', { class: 'mp-me__stats' },
                    h('div', { class: 'mp-me__stat' }, h('span', { class: 'mp-me__stat-value', text: String(mine.length) }), h('span', { class: 'mp-me__stat-label', text: 'Videos' })),
                    h('div', { class: 'mp-me__stat' }, h('span', { class: 'mp-me__stat-value', text: String(liked.size) }), h('span', { class: 'mp-me__stat-label', text: 'Likes' })),
                    h('div', { class: 'mp-me__stat' }, h('span', { class: 'mp-me__stat-value', text: String(following.size) }), h('span', { class: 'mp-me__stat-label', text: 'Following' })),
                ),
                mine.length ? h('div', { class: 'mp-field-list' }, ...mine.slice(0, 5).map(item => h('div', { class: 'mp-tt__notice', text: item.title || item.desc }))) : h('div', { class: 'mp-st-hint', text: 'No videos posted yet. Tap + below to post one.' }),
            ),
        });
    }

    function refresh() {
        if (loading) return;
        loading = true;
        toast('Refreshing videos…');
        // 刷新按钮：整页重新生成
    refreshFeed('tiktok', render, value => { loading = value; }, { replace: true });
    }

    loadFeed('tiktok', render, value => { loading = value; });
    // 下滑到底：追加，不覆盖
    bindAutoMore(feed, () => {
        if (loading) return;
        loading = true;
        refreshFeed('tiktok', render, value => { loading = value; });
    });
    return { refresh: () => render(items), destroy: () => window.removeEventListener('mp-image', applyImages) };
}