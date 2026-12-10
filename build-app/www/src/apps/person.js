/** Character profile page: bio, relationship, preferences, recent moments. */
import { h, icon, avatar, sheet, toast } from '../render.js';
import { getData, getFeed, findPerson, ensureThread } from '../store.js';
import { userName, currentCharacter } from '../st.js';
import { artFor } from '../art.js';
import { changeAvatar } from '../avatars.js';

export function openPersonProfile(name, { onChat } = {}) {
    const screen = document.querySelector('.mp-screen');
    if (!screen || !name) return;
    const person = findPerson(name);
    if (!person) { toast('Person not found'); return; }
    const chip = screen.querySelector('.mp-backchip');
    if (chip) chip.style.display = 'none';
    const data = getData();
    const heart = (getFeed('heart')?.items || []).find(item => item.name === name);
    const moments = (data.moments || []).filter(item => item.author === name).slice(0, 3);
    const page = h('div', { class: 'mp-person' });

    const close = () => {
        page.classList.add('is-closing');
        setTimeout(() => { page.remove(); if (chip) chip.style.display = ''; }, 220);
    };

    function render() {
        page.innerHTML = '';
        page.append(
            h('div', { class: 'mp-person__cover', style: { backgroundImage: artFor(name + 'profile', 'dusk') } },
                h('div', { class: 'mp-person__bar' },
                    h('button', { type: 'button', class: 'mp-nav__btn', 'aria-label': 'Back', onclick: close }, icon('back')),
                    h('div', { class: 'mp-person__title', text: 'Profile' }),
                    h('button', { type: 'button', class: 'mp-nav__btn', 'aria-label': 'Change Avatar', onclick: () => pickAvatar() }, icon('camera')),
                ),
            ),
            h('div', { class: 'mp-person__body' },
                h('div', { class: 'mp-person__head' },
                    h('div', { class: 'mp-person__avatar' }, avatar({ name, size: 78, link: false })),
                    h('div', { class: 'mp-person__id' },
                        h('div', { class: 'mp-person__name', text: person.name }),
                        h('div', { class: 'mp-person__role', text: [person.role, person.relation].filter(Boolean).join(' · ') || 'Someone in this world' }),
                    ),
                ),
                h('div', { class: 'mp-person__bio', text: person.desc || 'No bio written for this person yet.' }),
                person.style ? h('div', { class: 'mp-person__style', text: 'Speaking style: ' + person.style }) : null,
                heart ? h('div', { class: 'mp-person__section' },
                    h('div', { class: 'mp-person__label', text: 'Relationship' }),
                    h('div', { class: 'mp-person__chips' },
                        h('span', { class: 'mp-person__chip', text: (heart.stage || 'Acquainted') + (heart.affection ? ' · ' + heart.affection + '%' : '') }),
                    ),
                ) : null,
                heart?.likes?.length ? h('div', { class: 'mp-person__section' },
                    h('div', { class: 'mp-person__label', text: 'Likes & Approach' }),
                    h('div', { class: 'mp-person__chips' }, ...heart.likes.map(item => h('span', { class: 'mp-person__chip', text: item }))),
                ) : null,
                heart?.sensitive?.length ? h('div', { class: 'mp-person__section' },
                    h('div', { class: 'mp-person__label', text: 'Sensitive Spots' }),
                    h('div', { class: 'mp-person__chips' }, ...heart.sensitive.map(item => h('span', { class: 'mp-person__chip', text: item }))),
                ) : null,
                heart?.custom?.length ? h('div', { class: 'mp-person__section' },
                    h('div', { class: 'mp-person__label', text: 'Custom' }),
                    h('div', { class: 'mp-person__chips' }, ...heart.custom.map(item => h('span', { class: 'mp-person__chip', text: item }))),
                ) : null,
                moments.length ? h('div', { class: 'mp-person__section' },
                    h('div', { class: 'mp-person__label', text: 'Recent Moments' }),
                    ...moments.map(moment => h('div', { class: 'mp-person__moment', text: String(moment.text || '').slice(0, 160) })),
                ) : null,
                h('div', { class: 'mp-person__world', text: 'In "' + (currentCharacter()?.name || 'This World') + '"' }),
            ),
            h('div', { class: 'mp-person__actions' },
                h('button', { type: 'button', class: 'mp-btn primary small', text: 'Message', onclick: () => {
                    close();
                    if (onChat) onChat();
                    else {
                        const thread = ensureThread([name], { note: person.relation || '' });
                        if (thread) globalThis.MiragePhone?.openThread?.(thread.id);
                    }
                } }),
            ),
        );
    }

    function pickAvatar() {
        const file = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
        file.addEventListener('change', async () => {
            const picked = file.files?.[0];
            file.remove();
            if (!picked) return;
            try { await changeAvatar(name, picked); toast('Avatar updated'); render(); }
            catch (error) { toast(String(error?.message || 'Failed to update avatar'), 3000); }
        });
        document.body.appendChild(file);
        file.click();
    }

    render();
    screen.appendChild(page);
    return { close };
}

/**
 * Character attributes card shown when tapping an avatar.
 * Includes a "View Profile" button for the full page.
 */
export function openPersonCard(name, { onChat, onPage } = {}) {
    const key = String(name || '').trim();
    if (!key) return null;
    const person = findPerson(key);
    const data = getData();
    const hearts = getFeed('heart')?.items;
    const heart = (Array.isArray(hearts) ? hearts : []).find(item => item?.name === key);
    const moments = (Array.isArray(data.moments) ? data.moments : []).filter(item => item?.author === key).slice(0, 3);
    const chipRow = list => h('div', { class: 'mp-person__chips' },
        ...list.filter(Boolean).map(text => h('span', { class: 'mp-person__chip', text: String(text) })));
    const section = (label, node) => h('div', { class: 'mp-person__section' },
        h('div', { class: 'mp-person__label', text: label }), node);
    const openChat = () => {
        if (onChat) { onChat(); return; }
        const thread = ensureThread([key], { note: person?.relation || '' });
        if (thread) globalThis.MiragePhone?.openThread?.(thread.id);
    };

    const content = h('div', { class: 'mp-person-card' },
        h('div', { class: 'mp-me__top' },
            avatar({ name: key, size: 56, link: false }),
            h('div', {},
                h('div', { class: 'mp-me__name', text: person?.name || key }),
                h('div', { class: 'mp-me__phone', text: [person?.role, person?.relation].filter(Boolean).join(' · ') || 'Someone in this world' }),
            ),
        ),
        h('div', { class: 'mp-me__bio', text: person?.desc || 'No bio written for this person yet.' }),
        person?.style ? section('Speaking Style', chipRow([person.style])) : null,
        heart ? section('Relationship', chipRow([(heart.stage || 'Acquainted') + (heart.affection ? ' · ' + heart.affection + '%' : '')])) : null,
        heart?.likes?.length ? section('Likes & Approach', chipRow(heart.likes)) : null,
        heart?.sensitive?.length ? section('Sensitive Spots', chipRow(heart.sensitive)) : null,
        heart?.custom?.length ? section('Custom', chipRow(heart.custom)) : null,
        moments.length ? section('Recent Moments', h('div', {},
            ...moments.map(moment => h('div', { class: 'mp-person__moment', text: String(moment.text || '').slice(0, 160) })))) : null,
        h('div', { class: 'mp-person-card__actions' },
            h('button', { type: 'button', class: 'mp-btn primary small', text: 'Message', onclick: () => { dialog.close(); openChat(); } }),
            h('button', {
                type: 'button', class: 'mp-btn ghost small',
                text: (getData().follows || {})[key] ? 'Following' : 'Follow',
                onclick: event => {
                    const data = getData();
                    data.follows = data.follows && typeof data.follows === 'object' ? data.follows : {};
                    if (data.follows[key]) delete data.follows[key];
                    else data.follows[key] = Date.now();
                    saveNow('data');
                    event.currentTarget.textContent = data.follows[key] ? 'Following' : 'Follow';
                    toast(data.follows[key] ? 'Following ' + key : 'Unfollowed');
                },
            }),
            h('button', { type: 'button', class: 'mp-btn ghost small', text: 'View Profile', onclick: () => { dialog.close(); if (onPage) onPage(); else openPersonProfile(key, { onChat }); } }),
        ),
    );
    const dialog = sheet({ title: 'Attributes', content });
    return dialog;
}
