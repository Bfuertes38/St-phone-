/**
 * Bilibili: two-column video feed.
 */
import { h, icon, avatar, toast } from '../render.js';
import { openVideo } from './video.js';
import { loadFeed, bindAutoMore, refreshFeed, moodOf } from './feed-common.js';
import { openSearchSheet } from './search-sheet.js';

export function mountBili(host, { nav }) {
    nav.setChrome?.('light');
    let items = [];
    let loading = false;
    let tab = 'For You';

    const el = h('div', { class: 'mp-bl' });
    const body = h('div', { class: 'mp-bl__body' });
    const head = h('div', { class: 'mp-bl__head' },
        h('div', { class: 'mp-bl__brand', text: 'Bilibili' }),
        h('button', { type: 'button', class: 'mp-bl__search', onclick: () => openSearch() }, icon('search'), h('span', { text: 'Search' })),
        h('button', { type: 'button', class: 'mp-bl__refresh', 'aria-label': 'Refresh', onclick: () => refresh() }, icon('refresh')),
    );
    const tabs = h('div', { class: 'mp-bl__tabs' });
    for (const name of ['For You', 'Trending', 'Film & TV', 'Knowledge']) {
        tabs.appendChild(h('button', {
            type: 'button', class: 'mp-bl__tab' + (tab === name ? ' on' : ''), text: name,
            onclick: () => { tab = name; [...tabs.children].forEach(b => b.classList.toggle('on', b.textContent === tab)); render(items); },
        }));
    }
    el.append(head, tabs, body);
    host.appendChild(el);

    function visibleItems() {
        if (tab === 'Trending') return [...items].sort((a, b) => (parseInt(String(b.views).replace(/\D/g, ''), 10) || 0) - (parseInt(String(a.views).replace(/\D/g, ''), 10) || 0));
        if (tab === 'Film & TV') return items.filter(item => /film|movie|show|trailer|anime|drama|电影|剧|预告|动画|番|片/i.test([item.title, item.desc, ...(item.tags || [])].join(' ')));
        if (tab === 'Knowledge') return items.filter(item => /knowledge|tutorial|guide|history|science|course|lecture|知识|教|讲|历史|科学|科普|课/i.test([item.title, item.desc, ...(item.tags || [])].join(' ')));
        return items;
    }

    function render(list) {
        items = Array.isArray(list) ? list : [];
        body.innerHTML = '';
        const grid = h('div', { class: 'mp-bl__grid' });
        visibleItems().forEach(item => grid.appendChild(card(item)));
        body.appendChild(grid);
        if (!visibleItems().length) body.appendChild(h('div', { class: 'mp-bl__empty', text: tab === 'For You' ? 'No videos yet. Tap refresh above.' : 'No videos in this category yet.' }));
    }

    function card(item) {
        return h('div', { class: 'mp-bl__card', onclick: () => openVideo(item, { app: 'Bilibili' }) },
            h('div', { class: 'mp-bl__cover', 'data-mood': moodOf(item) },
                h('span', { class: 'mp-bl__glow' }),
                h('span', { class: 'mp-bl__dur', text: item.duration }),
                h('span', { class: 'mp-bl__dm', text: 'Comments ' + item.danmaku }),
                h('span', { class: 'mp-bl__play' }, icon('play', '', 26)),
            ),
            h('div', { class: 'mp-bl__title', text: item.title }),
            h('div', { class: 'mp-bl__meta' },
                avatar({ name: item.author, size: 16 }),
                h('span', { class: 'mp-bl__up', text: item.author }),
                h('span', { class: 'mp-bl__views', text: item.views + ' views' }),
            ),
        );
    }

    function openSearch() {
        openSearchSheet({
            title: 'Search Videos',
            placeholder: 'Search title, creator',
            items,
            textOf: item => [item.title, item.author, item.desc].join(' '),
            onPick: item => openVideo(item, { app: 'Bilibili' }),
        });
    }

    function refresh() {
        if (loading) return;
        loading = true;
        toast('Refreshing videos…');
        // 刷新按钮：整页重新生成
    refreshFeed('bili', render, value => { loading = value; }, { replace: true });
    }

    loadFeed('bili', render, value => { loading = value; });
    // 下滑到底：追加，不覆盖
    bindAutoMore(body, () => {
        if (loading) return;
        loading = true;
        refreshFeed('bili', render, value => { loading = value; });
    });
    return { refresh: () => render(items) };
}