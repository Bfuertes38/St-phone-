/** Tieba: forum list + threads with full-page details and comments. */
import { h, icon, avatar, toast } from '../render.js';
import { getCast, getFeed, setFeed, getData, saveNow } from '../store.js';
import { storyContext } from '../st.js';
import { artFor } from '../art.js';
import { openPostPage } from './postpage.js';
import { openGroupCreate, generateMore } from '../groupgen.js';

const FORUMS = ['Old Town', 'Night Shift', 'Watch Shop', 'Snowy Days', '24h Store'];

const SEED = [
    ['Snow came early to Old Town this year', 'The porch light stayed on all night again—anyone know when the watch shop closes?', 42, 18],
    ['Anyone still awake at 2 AM?', 'Just got off the night shift. Only street sweepers outside—anyone up to chat?', 128, 36],
    ['Looking for a quiet late-night spot', 'Need power outlets, decent tea, and somewhere quiet to sit all night.', 23, 9],
    ['Anyone find a black umbrella?', 'Dropped it under the clock tower yesterday—it has a small notch on the handle.', 17, 6],
    ['Old photos of Old Town', 'Found a street shot from ten years ago when the clock tower was still under repair.', 64, 22],
    ['Where to go after the snow stops', 'Don\'t feel like going home, and don\'t want to be alone.', 88, 41],
];

export function mountTieba(host, { nav }) {
    const body = h('div', { class: 'mp-tb__body' });
    const forumsEl = h('div', { class: 'mp-tb__forums' });
    const actionsEl = h('div', { class: 'mp-tb__actions' });
    let selected = '';
    const el = h('div', { class: 'mp-tb' },
        h('div', { class: 'mp-tb__bar' },
            h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'Back', onclick: () => nav.home() }, icon('back')),
            h('div', { class: 'mp-tb__logo', text: 'Tieba' }),
            h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'New Forum', onclick: () => createForum() }, icon('plus')),
            h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'Refresh', onclick: () => refresh() }, icon('refresh')),
        ),
        forumsEl,
        actionsEl,
        body,
    );
    host.appendChild(el);

    function forums() {
        const data = getData();
        const custom = Array.isArray(data.tiebaForums) ? data.tiebaForums.map(item => item.name).filter(Boolean) : [];
        return [...new Set([...FORUMS, ...custom])];
    }

    function paintForums() {
        forumsEl.innerHTML = '';
        const list = [''].concat(forums());
        for (const name of list) {
            forumsEl.appendChild(h('button', {
                type: 'button', class: 'mp-tb__forum' + ((selected || '') === name ? ' on' : ''),
                text: name || 'All',
                onclick: () => { selected = name; paintForums(); render(); },
            }));
        }
    }

    function forumStyle(name) {
        return (getData().tiebaForums || []).find(item => item.name === name)?.style || '';
    }

    async function moreForum(mode) {
        if (!selected) return;
        toast(mode === 'replace' ? 'Regenerating…' : 'Appending…');
        try {
            const result = await generateMore({ kind: 'tieba', name: selected, style: forumStyle(selected), count: mode === 'replace' ? 4 : 3 });
            const cast = getCast();
            const posts = (result.posts || []).map((post, index) => ({
                id: 'tb-' + Date.now().toString(36) + index,
                title: String(post.title || 'Untitled').slice(0, 60),
                text: String(post.text || '').slice(0, 400),
                author: String(post.author || cast[index % Math.max(1, cast.length)]?.name || 'Local').slice(0, 24),
                replies: Math.max(0, Number(post.replies) || 0),
                likes: Math.max(0, Number(post.likes) || 0),
                forum: selected,
                image: '',
            }));
            if (!posts.length) { toast('Nothing generated this time'); return; }
            const cached = getFeed('tieba')?.items || [];
            setFeed('tieba', mode === 'replace' ? [...posts, ...cached.filter(post => post.forum !== selected)] : [...posts, ...cached]);
            render();
            toast(mode === 'replace' ? 'Regenerated' : 'Added ' + posts.length + ' posts');
        } catch (error) {
            toast(String(error?.message || 'Generation failed'), 3000);
        }
    }

    function createForum() {
        openGroupCreate({
            title: 'New Forum', kind: 'tieba',
            onCreate: ({ name, style, data: generated }) => {
                const data = getData();
                data.tiebaForums = Array.isArray(data.tiebaForums) ? data.tiebaForums : [];
                if (!data.tiebaForums.some(item => item.name === name)) data.tiebaForums.push({ name, style });
                const cast = getCast();
                const posts = (generated.posts || []).slice(0, 6).map((post, index) => ({
                    id: 'tb-' + Date.now().toString(36) + index,
                    title: String(post.title || 'Untitled').slice(0, 60),
                    text: String(post.text || '').slice(0, 400),
                    author: String(post.author || cast[index % Math.max(1, cast.length)]?.name || 'Local').slice(0, 24),
                    replies: Math.max(0, Number(post.replies) || 0),
                    likes: Math.max(0, Number(post.likes) || 0),
                    forum: name,
                    image: '',
                }));
                if (posts.length) {
                    const cached = getFeed('tieba')?.items || [];
                    setFeed('tieba', [...posts, ...cached]);
                }
                saveNow('data');
                selected = name;
                paintForums();
                render();
            },
        });
    }

    function load() {
        const cached = getFeed('tieba')?.items;
        if (cached?.length) return cached;
        const cast = getCast();
        const story = storyContext(2, 200).map(s => s.text).join(' ');
        const posts = SEED.map((item, index) => ({
            id: 'tb-' + index,
            title: item[0],
            text: item[1],
            author: cast[index % Math.max(1, cast.length)]?.name || 'Local',
            replies: item[2],
            likes: item[3],
            forum: FORUMS[index % FORUMS.length],
            image: index % 3 === 0 ? artFor('tb-' + index + story.slice(0, 30), 'snow') : '',
        }));
        setFeed('tieba', posts);
        return posts;
    }

    function render() {
        const posts = load().filter(post => !selected || post.forum === selected);
        actionsEl.innerHTML = '';
        if (selected) {
            actionsEl.append(
                h('button', { type: 'button', text: 'Regenerate', onclick: () => moreForum('replace') }),
                h('button', { type: 'button', text: 'Append', onclick: () => moreForum('append') }),
            );
        }
        body.innerHTML = '';
        for (const post of posts) {
            body.appendChild(h('article', {
                class: 'mp-tb__post',
                onclick: () => openPostPage({
                    item: post, app: 'Tieba', title: post.title,
                    body: post.text + '\n\n— ' + post.author + ' in ' + post.forum,
                    meta: post.forum + ' · ' + post.replies + ' replies · ' + post.likes + ' likes',
                    image: post.image,
                }),
            },
                h('div', { class: 'mp-tb__forumtag', text: post.forum }),
                h('div', { class: 'mp-tb__title', text: post.title }),
                h('div', { class: 'mp-tb__excerpt', text: post.text }),
                post.image ? h('div', { class: 'mp-tb__img', style: { backgroundImage: post.image } }) : null,
                h('div', { class: 'mp-tb__meta' },
                    avatar({ name: post.author, size: 20 }),
                    h('span', { text: post.author }),
                    h('span', { class: 'mp-tb__dot', text: '·' }),
                    h('span', { text: post.replies + ' replies' }),
                ),
            ));
        }
    }

    /** mode='replace' 是刷新按钮（整页重新生成）；默认 'append' 是下滑加载。 */
    async function refresh(mode = 'append') {
        const replace = mode === 'replace';
        const target = selected || forums()[0] || 'Old Town';
        toast(replace ? 'Regenerating ' + target + '…' : 'Loading more…');
        try {
            const result = await generateMore({ kind: 'tieba', name: target, style: forumStyle(target), count: 4 });
            const cast = getCast();
            const posts = (result.posts || []).map((post, index) => ({
                id: 'tb-' + Date.now().toString(36) + index,
                title: String(post.title || 'Untitled').slice(0, 60),
                text: String(post.text || '').slice(0, 400),
                author: String(post.author || cast[index % Math.max(1, cast.length)]?.name || 'Local').slice(0, 24),
                replies: Math.max(0, Number(post.replies) || 0),
                likes: Math.max(0, Number(post.likes) || 0),
                forum: target,
                image: '',
            }));
            const cached = getFeed('tieba')?.items || [];
            if (replace) {
                setFeed('tieba', posts);
            } else if (posts.length) {
                setFeed('tieba', [...posts, ...cached]);
            } else {
                setFeed('tieba', cached.map(post => ({ ...post, replies: post.replies + Math.floor(Math.random() * 5) })));
            }
            render();
            toast(replace ? 'Regenerated' : 'Loaded ' + posts.length + ' more posts');
        } catch (error) {
            const cached = getFeed('tieba')?.items || [];
            setFeed('tieba', cached.map(post => ({ ...post, replies: post.replies + Math.floor(Math.random() * 9), likes: post.likes + Math.floor(Math.random() * 5) })));
            render();
            toast('AI unavailable, updated with local posts', 2600);
        }
    }

    const hadCache = !!getFeed('tieba')?.items;
    paintForums();
    render();
    if (!hadCache) {
        generateMore({ kind: 'tieba', name: FORUMS[0], style: '', count: 4 }).then(result => {
            const cast = getCast();
            const posts = (result.posts || []).map((post, index) => ({
                id: 'tb-seed-' + Date.now().toString(36) + index,
                title: String(post.title || 'Untitled').slice(0, 60),
                text: String(post.text || '').slice(0, 400),
                author: String(post.author || cast[index % Math.max(1, cast.length)]?.name || 'Local').slice(0, 24),
                replies: Math.max(0, Number(post.replies) || 0),
                likes: Math.max(0, Number(post.likes) || 0),
                forum: FORUMS[0],
                image: '',
            }));
            if (posts.length) {
                setFeed('tieba', [...posts, ...(getFeed('tieba')?.items || [])]);
                render();
            }
        }).catch(() => {});
    }
    bindAutoMore(body, () => { if (typeof refresh === 'function') refresh('append'); });
    return { refresh: render };
}