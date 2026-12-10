/**
 * Moments: characters post updates from the story, and you can post too for likes & comments.
 */
import { h, icon, avatar, relativeText, sheet, toast } from '../render.js';
import { getData, getSettings, addMoment, saveNow } from '../store.js';
import { characterAvatar, personaAvatarUrl, userName } from '../st.js';
import { generateMoments, commentOnMoment, friendlyError } from '../ai.js';

export function mountMoments(host, { nav }) {
    const list = h('div', { class: 'mp-body' });
    const head = h('div', { class: 'mp-nav' },
        h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'Back', onclick: () => nav.home() }, icon('back')),
        h('div', { class: 'mp-nav__title' }, 'Moments', h('small', { text: 'MOMENTS' })),
        h('div', { class: 'mp-nav__spacer' }),
        h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'Refresh', onclick: () => refreshFeed() }, icon('sparkle')),
        h('button', { class: 'mp-nav__btn accent', type: 'button', 'aria-label': 'New Post', onclick: () => compose() }, icon('plus')),
    );
    const el = h('div', { class: 'mp-moments' }, head, list);
    host.appendChild(el);

    let busy = false;

    function markSeen() {
        const data = getData();
        data.meta.momentsSeen = Date.now();
        saveNow('data');
    }

    function render() {
        const data = getData();
        const keep = list.scrollTop;
        list.innerHTML = '';

        // Cover
        const cover = h('div', { class: 'mp-moments__cover' });
        list.appendChild(cover);

        const me = h('div', { class: 'mp-user-card' },
            avatar({ name: userName(), src: personaAvatarUrl(), size: 62, cls: 'mp-user-card__avatar' }),
            h('div', {},
                h('div', { class: 'mp-user-card__name', text: userName() }),
                h('div', { class: 'mp-user-card__sig', text: getSettings().signature || 'Your Moments feed' }),
            ),
        );
        list.appendChild(me);

        const feed = h('div', { class: 'mp-feed' });
        if (!data.moments.length) {
            feed.appendChild(h('div', { class: 'mp-empty', style: { padding: '34px 20px' } },
                h('div', { class: 'mp-empty__icon' }, icon('moments')),
                h('div', { class: 'mp-empty__title', text: 'Moments is quiet' }),
                h('div', { class: 'mp-empty__text', text: 'Have characters post updates based on recent story events, or share something first.' }),
                h('button', { class: 'mp-btn primary', type: 'button', text: busy ? 'Generating…' : 'Generate Moments', onclick: () => refreshFeed() }),
            ));
        }
        for (const moment of data.moments) feed.appendChild(postEl(moment));
        list.appendChild(feed);
        list.scrollTop = keep;
        markSeen();
    }

    function postEl(moment) {
        const liked = moment.likes.includes(userName());
        const act = h('div', { class: 'mp-post__actions' });
        act.append(
            h('button', {
                class: 'mp-post__act' + (liked ? ' liked' : ''), type: 'button',
                onclick: () => toggleLike(moment),
            }, icon('heart'), liked ? 'Liked' : 'Like'),
            h('button', { class: 'mp-post__act', type: 'button', onclick: () => commentSheet(moment) }, icon('comment'), 'Comment'),
        );

        const body = h('div', { class: 'mp-post' },
            h('div', { class: 'mp-post__head' },
                avatar({ name: moment.author, src: moment.mine ? personaAvatarUrl() : characterAvatar(moment.author), size: 38 }),
                h('div', { class: 'mp-post__who' },
                    h('div', { class: 'mp-post__name', text: moment.author }),
                    h('div', { class: 'mp-post__time', text: relativeText(moment.ts) }),
                ),
                moment.mine ? h('span', { class: 'mp-pill', text: 'Me' }) : null,
            ),
            h('div', { class: 'mp-post__text', text: moment.text }),
        );
        if (moment.likes.length) {
            body.appendChild(h('div', { class: 'mp-post__likes' }, icon('heart'),
                h('span', { text: moment.likes.join('、') })));
        }
        if (moment.comments.length) {
            const box = h('div', { class: 'mp-post__comments' });
            for (const comment of moment.comments) {
                box.appendChild(h('div', { class: 'mp-comment' },
                    h('b', { text: comment.by + '：' }),
                    h('span', { text: comment.text }),
                ));
            }
            body.appendChild(box);
        }
        body.appendChild(act);
        return body;
    }

    function toggleLike(moment) {
        const name = userName();
        const index = moment.likes.indexOf(name);
        if (index >= 0) moment.likes.splice(index, 1);
        else moment.likes.push(name);
        saveNow('data');
        render();
    }

    function commentSheet(moment) {
        const input = h('input', { class: 'mp-input', type: 'text', placeholder: 'Say something…' });
        const s = sheet({
            title: 'Comment', content: h('div', { class: 'mp-field-list' }, input),
            actions: h('button', {
                class: 'mp-btn primary small', type: 'button', text: 'Send',
                onclick: () => {
                    const text = input.value.trim();
                    if (!text) return;
                    moment.comments.push({ id: Math.random().toString(36).slice(2, 10), by: userName(), text, ts: Date.now() });
                    saveNow('data');
                    s.close();
                    render();
                    charCommentBack(moment, text);
                },
            }),
        });
        setTimeout(() => input.focus(), 200);
    }

    async function charCommentBack(moment, myComment) {
        try {
            const data = getData();
            const author = moment.author;
            const raw = await commentOnMoment(moment.id);
            if (raw.comments.length) {
                toast(author + ' replied to you');
                render();
            }
        } catch { /* Ignore comment error */ }
    }

    function compose() {
        const area = h('textarea', { class: 'mp-input', rows: '4', placeholder: 'What\'s on your mind…' });
        const s = sheet({
            title: 'New Moment',
            content: h('div', { class: 'mp-field-list' }, area, h('div', { class: 'mp-st-hint', text: 'Friends will like and comment after you post.' })),
            actions: h('button', {
                class: 'mp-btn primary small', type: 'button', text: 'Post',
                onclick: () => {
                    const text = area.value.trim();
                    if (!text) return;
                    s.close();
                    const moment = addMoment({ author: userName(), text, mine: true });
                    render();
                    if (moment) charCommentBack(moment, text);
                },
            }),
        });
        setTimeout(() => area.focus(), 200);
    }

    async function refreshFeed() {
        if (busy) return;
        busy = true;
        toast('Generating new Moments…');
        try {
            await generateMoments(3);
            toast('Moments updated');
        } catch (error) {
            toast(friendlyError(error), 3400);
        } finally {
            busy = false;
            render();
        }
    }

    render();
    return { refresh: render };
}