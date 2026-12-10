/** Patreon: support creators and unlock member-only posts. */
import { h, icon, avatar, sheet, toast } from '../render.js';
import { getCast, getData, saveNow } from '../store.js';

const TIERS = [
    { price: 5, name: 'Supporter' },
    { price: 15, name: 'Member' },
    { price: 45, name: 'Patron' },
];

function creators() {
    const cast = getCast();
    const list = cast.slice(0, 8).map((person, index) => ({
        name: person.name,
        role: person.role || person.relation || 'Creator',
        tier: index % TIERS.length,
        post: (person.desc || 'Sharing daily updates, behind-the-scenes notes, and member exclusives.').slice(0, 120),
    }));
    if (list.length) return list;
    return [{ name: 'Old Town Radio', role: 'Indie Podcast', tier: 1, post: 'Still editing this week\'s episode—members get early access to the full cut.' }];
}

export function mountPatreon(host, { nav }) {
    const body = h('div', { class: 'mp-webapp__body' });
    const el = h('div', { class: 'mp-webapp' },
        h('div', { class: 'mp-nav' },
            h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'Back', onclick: () => nav.home() }, icon('back')),
            h('div', { class: 'mp-nav__title' }, 'Patreon', h('small', { text: 'CREATORS' })),
            h('div', { class: 'mp-nav__spacer' }),
        ),
        body,
    );
    host.appendChild(el);

    const data = getData();
    data.patreon = data.patreon && typeof data.patreon === 'object' ? data.patreon : { subs: {} };
    if (!data.patreon.subs || typeof data.patreon.subs !== 'object') data.patreon.subs = {};

    function render() {
        body.innerHTML = '';
        body.appendChild(h('div', { class: 'mp-webapp__hero' },
            h('div', { class: 'mp-webapp__logo' }, icon('heart')),
            h('div', { class: 'mp-webapp__title', text: 'Creators in This World' }),
            h('div', { class: 'mp-webapp__sub', text: 'Subscribe to unlock member-only posts.' }),
        ));
        for (const person of creators()) {
            const sub = data.patreon.subs[person.name];
            body.appendChild(h('button', {
                type: 'button', class: 'mp-webapp__result', onclick: () => open(person),
                style: { display: 'flex', alignItems: 'center', gap: '10px', textAlign: 'left', width: '100%' },
            },
                avatar({ name: person.name, size: 42, link: false }),
                h('div', { style: { flex: '1 1 auto', minWidth: '0' } },
                    h('div', { class: 'mp-webapp__result-title', text: person.name + (sub ? ' · Subscribed' : '') }),
                    h('div', { class: 'mp-webapp__result-snippet', text: person.role + ' · From $' + TIERS[person.tier].price + ' / mo' }),
                ),
                icon('chevron'),
            ));
        }
    }

    /** 这个人的帖子：一条公开、两条会员限定。 */
    function postsOf(person) {
        const seedText = String(person.post || '').trim() || 'Sharing daily updates and behind-the-scenes notes.';
        const saved = data.patreon.posts?.[person.name];
        if (Array.isArray(saved) && saved.length) return saved;
        const list = [
            { id: 'free-1', title: 'Public Update', text: seedText, locked: false, likes: 12 + (person.name.length * 3), at: 'Yesterday' },
            { id: 'paid-1', title: 'Member Exclusive: Unreleased Draft', text: seedText.slice(0, 60) + '... Kept the rest of this draft here for members only.', locked: true, likes: 36, at: '3d ago' },
            { id: 'paid-2', title: 'Member Exclusive: Late-Night Notes', text: 'Woke up at 3 a.m. and jotted down a few lines. Sharing the rough draft here first.', locked: true, likes: 21, at: 'Last week' },
        ];
        data.patreon.posts = data.patreon.posts || {};
        data.patreon.posts[person.name] = list;
        return list;
    }

    /** 点开一条帖子：全文 + 点赞 + 评论。 */
    function openPost(person, post, locked, tier, refresh) {
        const fullText = String(post.text || '');
        const comments = Array.isArray(post.comments) ? post.comments : [];
        const rows = comments.length
            ? comments.map(item => h('div', { class: 'mp-pt__comment' },
                avatar({ name: item.by || 'Reader', size: 26, link: false }),
                h('div', {},
                    h('div', { class: 'mp-pt__comment-head', text: (item.by || 'Reader') + ' · ' + (item.at || 'Just now') }),
                    h('div', { class: 'mp-pt__comment-text', text: item.text }))))
            : [h('div', { class: 'mp-st-hint', text: 'No comments yet.' })];
        const likeLine = h('button', {
            type: 'button', class: 'mp-btn ghost small', text: '♥ ' + (post.likes || 0),
            onclick: event => {
                post.likes = Number(post.likes || 0) + 1;
                saveNow('data');
                event.currentTarget.textContent = '♥ ' + post.likes;
                refresh?.();
            },
        });
        sheet({
            title: post.title || 'Post',
            content: h('div', { class: 'mp-field-list' },
                h('div', { class: 'mp-pt__post-top' },
                    h('span', { class: 'mp-pt__post-tag', text: locked ? '🔒 Members Only' : 'Public' }),
                    h('span', { class: 'mp-pt__post-time', text: post.at || '' })),
                h('div', { class: 'mp-pt__detail', text: locked ? 'Join ' + tier.name + ' ($' + tier.price + ' / mo) to read the full post.' : fullText }),
                locked
                    ? h('button', {
                        class: 'mp-btn primary small', type: 'button', text: 'Subscribe $' + tier.price + ' / mo',
                        onclick: () => {
                            data.patreon.subs[person.name] = { tier: tier.name, price: tier.price, ts: Date.now() };
                            saveNow('data');
                            toast('Subscribed!');
                            refresh?.();
                        },
                    })
                    : null,
                h('div', { class: 'mp-group__label', text: 'Comments (' + comments.length + ')' }),
                ...rows),
            actions: likeLine,
        });
    }

    /** 打开某个创作者的主页：能看到他发过什么，订阅后才解锁会员帖。 */
    function open(person) {
        const tier = TIERS[person.tier];
        const sub = data.patreon.subs[person.name];
        const list = postsOf(person);
        const page = h('div', { class: 'mp-soc-page' });
        const close = () => page.remove();
        const body = h('div', { class: 'mp-soc-page__scroll' });
        const draw = () => {
            body.innerHTML = '';
            body.appendChild(h('div', { class: 'mp-pt__hero' },
                avatar({ name: person.name, size: 56, link: false }),
                h('div', {},
                    h('div', { class: 'mp-pt__name', text: person.name }),
                    h('div', { class: 'mp-pt__meta', text: person.role + ' · From $' + tier.price + ' / mo · ' + (17 + person.name.length) + ' patrons' })),
            ));
            for (const post of list) {
                const locked = post.locked && !sub;
                body.appendChild(h('div', {
                    class: 'mp-pt__post' + (locked ? ' is-locked' : ''),
                    onclick: () => openPost(person, post, locked, tier, () => { draw(); render(); }),
                },
                    h('div', { class: 'mp-pt__post-top' },
                        h('span', { class: 'mp-pt__post-tag', text: locked ? '🔒 Members Only' : 'Public' }),
                        h('span', { class: 'mp-pt__post-time', text: post.at })),
                    h('div', { class: 'mp-pt__post-title', text: post.title }),
                    h('div', { class: 'mp-pt__post-text', text: locked ? 'Join ' + tier.name + ' ($' + tier.price + ' / mo) to unlock' : post.text }),
                    h('div', { class: 'mp-pt__post-act', text: '♥ ' + post.likes }),
                ));
            }
            body.appendChild(h('button', {
                type: 'button', class: 'mp-btn primary small',
                style: { margin: '14px 14px 24px' },
                text: sub ? 'Subscribed · ' + sub.tier : 'Subscribe $' + tier.price + ' / mo',
                onclick: () => {
                    if (sub) { toast('Already subscribed'); return; }
                    data.patreon.subs[person.name] = { tier: tier.name, price: tier.price, ts: Date.now() };
                    saveNow('data');
                    toast('Subscribed! Member posts unlocked');
                    draw();
                    render();
                },
            }));
        };
        draw();
        page.append(
            h('div', { class: 'mp-soc-page__bar' },
                h('button', { type: 'button', class: 'mp-soc-page__back', onclick: close }, icon('back')),
                h('div', { class: 'mp-soc-page__title', text: person.name })),
            body,
        );
        const screen = document.querySelector('.mp-screen') || host;
        screen.appendChild(page);
        return page;
    }

    render();
    return { refresh: render };
}
