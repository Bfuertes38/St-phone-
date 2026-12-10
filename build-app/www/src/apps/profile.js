/** Social app profile pages: unified entry point, per-app layout. */
import { h, icon, avatar, sheet, toast } from '../render.js';
import { getData, getCast } from '../store.js';
import { userName, personaAvatarUrl, currentCharacter } from '../st.js';
import { artFor } from '../art.js';
import { moodOf } from './feed-common.js';

const APP = {
    x: { name: 'X', handle: 'x', color: '#536471' },
    instagram: { name: 'Instagram', handle: 'ins', color: '#c13584' },
    reddit: { name: 'Reddit', handle: 'r', color: '#ff4500' },
    zhihu: { name: 'Zhihu', handle: 'zhihu', color: '#0066ff' },
    quora: { name: 'Quora', handle: 'quora', color: '#b92b27' },
    youtube: { name: 'YouTube', handle: 'yt', color: '#ff0000' },
};

export function openProfile(appId, items = []) {
    const app = APP[appId] || { name: 'App', handle: 'app', color: '#555' };
    const name = userName() || 'Me';
    const world = currentCharacter()?.name || getData().meta?.city || 'Old Town';
    const cast = getCast();
    const seed = name.split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
    const posts = (Array.isArray(items) ? items : []).slice(0, 6);

    const stats = {
        x: [['Following', 30 + seed % 80], ['Followers', 120 + seed % 900]],
        instagram: [['Posts', 12 + seed % 40], ['Followers', 240 + seed % 800], ['Following', 80 + seed % 120]],
        reddit: [['karma', 300 + seed % 4000], ['Communities', 4 + seed % 12]],
        zhihu: [['Answers', 8 + seed % 30], ['Upvotes', 200 + seed % 1500], ['Followers', 90 + seed % 400]],
        quora: [['Answers', 6 + seed % 24], ['Upvotes', 120 + seed % 900]],
        youtube: [['Subscribers', 500 + seed % 4000], ['Videos', 10 + seed % 30]],
    }[appId] || [['Posts', 12], ['Followers', 120]];

    const statEl = h('div', { class: 'mp-pf__stats' }, stats.map(([label, value]) => h('div', { class: 'mp-pf__stat' }, h('b', { text: String(value) }), h('span', { text: label }))));

    const content = h('div', { class: 'mp-pf mp-pf--' + appId },
        h('div', { class: 'mp-pf__cover', style: { background: 'linear-gradient(135deg, ' + app.color + '66, rgba(255,255,255,.06))' } }),
        h('div', { class: 'mp-pf__head' },
            avatar({ name, size: 66, src: personaAvatarUrl(), cls: 'mp-pf__avatar' }),
            h('div', { class: 'mp-pf__id' },
                h('div', { class: 'mp-pf__name', text: name }),
                h('div', { class: 'mp-pf__handle', text: '@' + name.toLowerCase().replace(/\s+/g, '') + '_' + app.handle }),
            ),
        ),
        h('div', { class: 'mp-pf__bio', text: 'Living in ' + world + '. ' + (cast.length ? 'Knows ' + cast.length + ' people. ' : '') + 'Browsing on ' + app.name + '.' }),
        statEl,
    );

    if (appId === 'instagram') {
        content.appendChild(h('div', { class: 'mp-pf__tabs' }, h('span', { class: 'on', text: 'Posts' }), h('span', { text: 'Reels' }), h('span', { text: 'Tagged' })));
        const grid = h('div', { class: 'mp-pf__grid' });
        for (const item of posts) {
            grid.appendChild(h('div', { class: 'mp-pf__gridcell', style: { backgroundImage: artFor(item.id + item.author + item.text, moodOf(item)) } }));
        }
        content.appendChild(grid);
    } else if (appId === 'youtube') {
        const grid = h('div', { class: 'mp-pf__videos' });
        for (const item of posts) {
            grid.appendChild(h('div', { class: 'mp-pf__video' },
                h('div', { class: 'mp-pf__vcover', style: { backgroundImage: artFor(item.id + item.title, moodOf(item)) } }, h('span', { class: 'mp-pf__vplay' }, icon('play', '', 16))),
                h('div', { class: 'mp-pf__vtitle', text: item.title || item.text }),
            ));
        }
        content.appendChild(grid);
    } else if (appId === 'reddit') {
        content.appendChild(h('div', { class: 'mp-pf__subs' }, h('span', { text: 'r/OldTown' }), h('span', { text: 'r/NightShift' }), h('span', { text: 'r/Ask' })));
        for (const item of posts) {
            content.appendChild(h('div', { class: 'mp-pf__item' },
                h('span', { class: 'mp-pf__votes', text: '▲ ' + (item.votes || 0) }),
                h('div', {}, h('div', { class: 'mp-pf__post-title', text: item.title || item.text }), h('div', { class: 'mp-pf__post-meta', text: item.sub || 'r/all' })),
            ));
        }
    } else if (appId === 'zhihu' || appId === 'quora') {
        for (const item of posts) {
            content.appendChild(h('div', { class: 'mp-pf__item' },
                h('div', {},
                    h('div', { class: 'mp-pf__post-title', text: item.title || item.text }),
                    h('div', { class: 'mp-pf__post-meta', text: (item.answers || 0) + ' answers · ' + (item.votes || 0) + ' upvotes' }),
                ),
            ));
        }
    } else {
        content.appendChild(h('div', { class: 'mp-pf__tabs' }, h('span', { class: 'on', text: 'Posts' }), h('span', { text: 'Replies' }), h('span', { text: 'Likes' })));
        for (const item of posts) {
            content.appendChild(h('div', { class: 'mp-pf__post' },
                h('div', { class: 'mp-pf__post-text', text: item.text || item.title || '' }),
                h('div', { class: 'mp-pf__post-meta', text: app.name + ' · ' + (item.time || 'Recent') }),
            ));
        }
    }

    content.appendChild(h('button', { type: 'button', class: 'mp-pf__edit', onclick: () => toast('Change your name and avatar in Settings') }, icon('settings'), 'Edit Profile'));
    sheet({ title: app.name + ' · Profile', content });
}
