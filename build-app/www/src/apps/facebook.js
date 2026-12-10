/** Facebook: news feed, post detail page, and AI comments. */
import { h, icon, avatar, sheet, toast } from '../render.js';
import { getCast, getFeed, setFeed, getData, saveNow } from '../store.js';
import { userName, storyContext } from '../st.js';
import { artFor } from '../art.js';
import { openPostPage } from './postpage.js';
import { openSearchSheet } from './search-sheet.js';
import { generateFacebook } from '../storyseed.js';

const SEED = [
    ['The rain stopped late tonight—streetlights reflecting off every puddle.', 'Just now'],
    ['Anyone know what time the watch shop closes? The light is still on.', '12m ago'],
    ['Found last year\'s photos. Turns out it was snowing that day too.', '1h ago'],
    ['Tried the new tea—first steep was a little bitter, second was just right.', '3h ago'],
    ['Night shift done. Only street sweepers out now.', 'Yesterday'],
];

export function mountFacebook(host, { nav }) {
    const body = h('div', { class: 'mp-fb__body' });
    const el = h('div', { class: 'mp-fb' },
        h('div', { class: 'mp-fb__bar' },
            h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'Back', onclick: () => nav.home() }, icon('back')),
            h('div', { class: 'mp-fb__logo', text: 'facebook' }),
            h('button', { class: 'mp-fb__topbtn', type: 'button', 'aria-label': 'Search', onclick: () => openFbSearch() }, icon('search')),
            h('button', { class: 'mp-fb__topbtn', type: 'button', 'aria-label': 'Messages', onclick: () => openMessenger() }, icon('message')),
        ),
        body,
    );
    host.appendChild(el);
    const hadCache = !!getFeed('facebook')?.items;
    if (!hadCache) {
        generateFacebook().then(posts => {
            if (posts.length) { setFeed('facebook', posts); render(); }
        }).catch(() => {});
    }

    function load() {
        const cached = getFeed('facebook')?.items;
        if (cached?.length) return { posts: cached };
        const cast = getCast();
        const names = cast.map(p => p.name);
        const story = storyContext(2, 220).map(s => s.text).join(' ');
        const posts = SEED.map((item, index) => ({
            id: 'fb-' + index,
            author: index === 0 ? (userName() || 'Me') : (names[index % Math.max(1, names.length)] || 'Local'),
            text: item[0],
            time: item[1],
            likes: 12 + ((index * 37) % 180),
            comments: 2 + ((index * 7) % 18),
            image: index % 3 === 1 ? artFor('fb-' + index + story.slice(0, 30), 'night') : '',
        }));
        setFeed('facebook', posts);
        return { posts };
    }

    function addStory() {
        const input = h('textarea', { class: 'mp-input', rows: '3', placeholder: 'Share what\'s on your mind…' });
        const s = sheet({
            title: 'Create Story',
            content: h('div', { class: 'mp-field-list' }, input),
            actions: h('button', {
                class: 'mp-btn primary small', type: 'button', text: 'Post',
                onclick: () => {
                    const text = input.value.trim();
                    if (!text) { toast('Write something first'); return; }
                    const data = getData();
                    data.fbStory = { text: text.slice(0, 300), ts: Date.now() };
                    saveNow('data');
                    s.close();
                    render();
                    toast('Story posted');
                },
            }),
        });
    }

    function viewStory(person) {
        const data = getData();
        const mine = person?.name === (userName() || 'Me');
        const text = mine ? data.fbStory?.text : getCast().find(p => p.name === person?.name)?.desc;
        sheet({
            title: (person?.name || 'Me') + '\'s Story',
            content: h('div', { class: 'mp-fb__storyview' },
                avatar({ name: person?.name || userName() || 'Me', size: 54 }),
                h('div', { class: 'mp-fb__storytext', text: text || 'Walked through Old Town for a while as the streetlamps came on one by one.' }),
                h('div', { class: 'mp-st-hint', text: 'Disappears in 24 hours' }),
            ),
        });
    }

    function openMessenger() {
        const cast = getCast();
        const rows = cast.slice(0, 8).map(person => h('div', { class: 'mp-fb__msgrow' },
            avatar({ name: person.name, size: 36 }),
            h('div', {}, h('b', { text: person.name }), h('div', { class: 'mp-fb__msgsub', text: 'Message on Messenger' })),
        ));
        sheet({
            title: 'Messenger',
            content: h('div', { class: 'mp-fb__msgs' }, rows.length ? rows : h('div', { class: 'mp-st-hint', text: 'No contacts yet.' })),
        });
    }

    function openFbSearch() {
        const data = load();
        openSearchSheet({
            title: 'Search Facebook',
            placeholder: 'Search posts, authors',
            items: data.posts || [],
            textOf: post => [post.author, post.text].join(' '),
            onPick: post => openPostPage({ item: post, app: 'Facebook', title: post.author, body: post.text, meta: post.time + ' · ' + post.likes + ' likes' }),
        });
    }

    function render() {
        const data = load();
        body.innerHTML = '';

        // 故事栏
        const cast = getCast();
        const stories = h('div', { class: 'mp-fb__stories' });
        stories.appendChild(h('button', { type: 'button', class: 'mp-fb__story', onclick: () => addStory() },
            h('span', { class: 'mp-fb__storyplus' }, icon('plus')), h('span', { text: 'Create Story' })));
        for (const person of cast.slice(0, 6)) {
            stories.appendChild(h('button', { type: 'button', class: 'mp-fb__story', onclick: () => viewStory(person) },
                h('span', { class: 'mp-fb__storyring' }, avatar({ name: person.name, size: 46 })), h('span', { text: person.name })));
        }
        body.appendChild(stories);

        // 发一条
        body.appendChild(h('div', { class: 'mp-fb__composer' },
            avatar({ name: userName() || 'Me', size: 36 }),
            h('button', { type: 'button', class: 'mp-fb__whats', text: 'What\'s on your mind?…', onclick: () => compose() }),
            h('button', { type: 'button', class: 'mp-fb__photobtn', 'aria-label': 'Photo', onclick: () => toast('Photo upload coming soon') }, icon('image')),
        ));

        // 在线的人
        if (cast.length) {
            const online = h('div', { class: 'mp-fb__online' });
            online.appendChild(h('span', { class: 'mp-fb__onlinelabel', text: 'Online' }));
            for (const person of cast.slice(0, 8)) {
                online.appendChild(h('span', { class: 'mp-fb__dot', title: person.name }, avatar({ name: person.name, size: 28 })));
            }
            body.appendChild(online);
        }

        for (const post of data.posts) {
            const like = h('button', { type: 'button', class: 'mp-fb__act' + (post.liked ? ' on' : '') }, icon('heart'), h('span', { text: String(post.likes + (post.liked ? 1 : 0)) }));
            like.addEventListener('click', event => {
                event.stopPropagation();
                post.liked = !post.liked;
                like.classList.toggle('on', post.liked);
                like.lastChild.textContent = String(post.likes + (post.liked ? 1 : 0));
            });
            body.appendChild(h('article', {
                class: 'mp-fb__post',
                onclick: () => openPostPage({ item: post, app: 'Facebook', title: post.author, body: post.text, meta: post.time + ' · ' + post.likes + ' likes', image: post.image }),
            },
                h('div', { class: 'mp-fb__head' }, avatar({ name: post.author, size: 38 }),
                    h('div', {}, h('div', { class: 'mp-fb__name', text: post.author }), h('div', { class: 'mp-fb__time', text: post.time }))),
                h('div', { class: 'mp-fb__text', text: post.text }),
                post.image ? h('div', { class: 'mp-fb__img', style: { backgroundImage: post.image } }) : null,
                h('div', { class: 'mp-fb__acts' }, like,
                    h('button', { type: 'button', class: 'mp-fb__act', onclick: event => { event.stopPropagation(); openPostPage({ item: post, app: 'Facebook', title: post.author, body: post.text, meta: post.time, image: post.image }); } }, icon('comment'), h('span', { text: String(post.comments) })),
                    h('button', { type: 'button', class: 'mp-fb__act', onclick: event => { event.stopPropagation(); toast('Shared'); } }, icon('share')),
                ),
            ));
        }
    }

    function compose() {
        const input = h('textarea', { class: 'mp-input', rows: '4', placeholder: 'Write something…' });
        const dialog = sheet({
            title: 'Create Post',
            content: h('div', { class: 'mp-field-list' }, input),
            actions: h('button', {
                class: 'mp-btn primary small', type: 'button', text: 'Post',
                onclick: () => {
                    const text = input.value.trim();
                    if (!text) return;
                    const data = load();
                    const post = { id: 'fb-' + Date.now(), author: userName() || 'Me', text, time: 'Just now', likes: 0, comments: 0, image: '' };
                    data.posts.unshift(post);
                    setFeed('facebook', data.posts);
                    dialog.close();
                    render();
                    toast('Posted');
                },
            }),
        });
    }

    function refresh() {
        toast('Refreshing Facebook…');
        const data = load();
        const posts = data.posts.map(post => ({ ...post, likes: post.likes + Math.floor(Math.random() * 9) - 4 }));
        setFeed('facebook', posts);
        render();
    }

    render();
    return { refresh: render };
}