/**
 * Contacts: people in this world.
 * Phone chats are with characters from the card, not the card itself.
 */
import { h, icon, avatar, sheet, confirmSheet, toast } from '../render.js';
import { getData, getCast, upsertPerson, removePerson, ensureThread } from '../store.js';
import { characterAvatar, userName, personaDescription, currentCharacter } from '../st.js';
import { extractCast } from '../ai.js';
import { changeAvatar, changeAvatarUrl, removeAvatar, avatarUrl } from '../avatars.js';

export function mountContacts(host, { nav }) {
    const body = h('div', { class: 'mp-body' });
    const el = h('div', { class: 'mp-conv' },
        h('div', { class: 'mp-nav' },
            h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'Back', onclick: () => nav.home() }, icon('back')),
            h('div', { class: 'mp-nav__title' }, 'Contacts', h('small', { text: 'CONTACTS' })),
            h('div', { class: 'mp-nav__spacer' }),
            h('button', { class: 'mp-nav__btn accent', type: 'button', 'aria-label': 'Add Contact', onclick: () => editPerson(null) }, icon('plus')),
        ),
        body,
    );
    host.appendChild(el);

    let keyword = '';
    let busy = false;

    function render() {
        const data = getData();
        const cast = getCast();
        const card = currentCharacter();
        body.innerHTML = '';

        // Current world
        body.appendChild(worldCard(card, cast.length));

        body.appendChild(h('div', { class: 'mp-search' }, icon('search'),
            h('input', {
                type: 'text', placeholder: 'Search name', value: keyword,
                oninput: event => { keyword = event.target.value.trim(); render(); },
            }),
        ));

        if (!cast.length && !keyword) {
            body.appendChild(h('div', { class: 'mp-cast-empty' },
                h('div', { class: 'mp-empty__icon' }, icon('contacts')),
                h('div', { class: 'mp-empty__title', text: card ? 'Find people from this card first' : 'No character card open' }),
                h('div', { class: 'mp-empty__text', text: card
                    ? 'The phone will find people you know from "' + card.name + '", so you chat with people rather than the card itself.'
                    : 'Select a character card in SillyTavern first; the phone will switch worlds with it.' }),
                card ? h('button', {
                    class: 'mp-btn primary', type: 'button', text: busy ? 'Searching…' : 'Find People from Card',
                    onclick: () => extract(card),
                }) : null,
                h('button', { class: 'mp-btn ghost small', type: 'button', text: 'Add Someone Manually', onclick: () => editPerson(null) }),
            ));
        }

        const shown = cast.filter(person => !keyword
            || person.name.includes(keyword)
            || person.role.includes(keyword)
            || person.relation.includes(keyword));

        if (shown.length) {
            body.appendChild(h('div', { class: 'mp-letter', text: 'People in This World · ' + cast.length }));
            const list = h('div', { class: 'mp-contacts' });
            for (const person of shown) list.appendChild(personRow(person, nav, render));
            body.appendChild(list);
        } else if (cast.length && keyword) {
            body.appendChild(h('div', { class: 'mp-empty', style: { padding: '24px 10px', minHeight: '120px' } },
                h('div', { class: 'mp-empty__text', text: 'No matching name found' })));
        }

        const recent = data.threads
            .filter(thread => thread.msgs.length)
            .sort((a, b) => (b.updated || 0) - (a.updated || 0))
            .slice(0, 4);
        if (recent.length && !keyword) {
            body.appendChild(h('div', { class: 'mp-letter', text: 'Recent' }));
            const wrap = h('div', { class: 'mp-contacts' });
            for (const thread of recent) {
                wrap.appendChild(h('div', {
                    class: 'mp-contact',
                    onclick: () => nav.go('chat', { threadId: thread.id }),
                },
                    thread.kind === 'group'
                        ? h('span', { class: 'mp-avatar mp-group-avatar' }, icon('group'))
                        : avatar({ name: thread.members[0], src: '', size: 40 }),
                    h('div', { style: { flex: '1 1 auto', minWidth: '0' } },
                        h('div', { class: 'mp-contact__name', text: thread.name || thread.members.join('、') }),
                        h('div', { class: 'mp-contact__sub', text: thread.kind === 'group' ? thread.members.length + ' members' : 'Recently chatted' }),
                    ),
                    h('span', { class: 'mp-contact__go' }, icon('chevron')),
                ));
            }
            body.appendChild(wrap);
        }

        // My card
        body.appendChild(h('div', { class: 'mp-me-card', onclick: () => avatarMenu(userName(), render) },
            avatar({ name: userName(), src: '', size: 44, link: false }),
            h('div', { class: 'mp-me-card__body' },
                h('div', { class: 'mp-me-card__name', text: userName() }),
                h('div', { class: 'mp-me-card__sig', text: 'Tap to change your avatar' }),
            ),
            h('span', { class: 'mp-me-card__edit' }, icon('camera')),
        ));
        if (!cast.length && keyword) body.appendChild(h('div', { class: 'mp-st-hint', text: 'Person not found.' }));
    }

    function worldCard(card, castCount) {
        const wrap = h('div', { class: 'mp-world' });
        if (!card) {
            wrap.appendChild(h('div', { class: 'mp-world__name', text: 'No character card open' }));
            wrap.appendChild(h('div', { class: 'mp-world__sub', text: 'Select a card in SillyTavern to switch worlds here' }));
            return wrap;
        }
        wrap.append(
            avatar({ name: card.group ? card.name : (card.name || ''), src: card.group ? '' : characterAvatar(card.name), size: 44 }),
            h('div', { class: 'mp-world__body' },
                h('div', { class: 'mp-world__kicker', text: 'Current World' }),
                h('div', { class: 'mp-world__name', text: card.group ? 'Group · ' + card.name : card.name }),
                h('div', { class: 'mp-world__sub', text: castCount ? castCount + (castCount === 1 ? ' person in contacts' : ' people in contacts') : 'No contacts yet' }),
            ),
            h('button', {
                class: 'mp-world__action', type: 'button',
                text: busy ? 'Searching…' : (castCount ? 'Re-scan' : 'Find People'),
                disabled: busy,
                onclick: () => extract(card),
            }),
        );
        return wrap;
    }

    function personRow(person, navApi, refresh) {
        const row = h('div', {
            class: 'mp-contact',
            onclick: () => {
                const thread = ensureThread([person.name], { note: person.relation || '' });
                if (thread) navApi.go('chat', { threadId: thread.id });
            },
        },
            avatar({ name: person.name, src: '', size: 40 }),
            h('div', { style: { flex: '1 1 auto', minWidth: '0' } },
                h('div', { class: 'mp-contact__name' }, person.name,
                    person.role ? h('span', { class: 'mp-contact__role', text: person.role }) : null),
                h('div', { class: 'mp-contact__sub', text: person.relation || person.desc || 'Someone in this world' }),
            ),
            h('span', { class: 'mp-contact__go' }, icon('chevron')),
        );
        let pressTimer = 0;
        row.addEventListener('contextmenu', event => { event.preventDefault(); personMenu(person, refresh); });
        row.addEventListener('pointerdown', () => { pressTimer = setTimeout(() => personMenu(person, refresh), 600); });
        row.addEventListener('pointerup', () => clearTimeout(pressTimer));
        row.addEventListener('pointerleave', () => clearTimeout(pressTimer));
        return row;
    }

    function pickAvatar(name, done) {
        const file = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
        file.addEventListener('change', async () => {
            const picked = file.files?.[0];
            file.remove();
            if (!picked) return;
            try {
                await changeAvatar(name, picked);
                toast('Avatar updated');
                done?.();
            } catch (error) {
                toast(String(error?.message || 'Failed to update avatar'), 3000);
            }
        });
        document.body.appendChild(file);
        file.click();
    }

    function avatarUrlSheet(name, done) {
        const input = h('input', { class: 'mp-input', type: 'text', placeholder: 'https://… direct image URL' });
        const s = sheet({
            title: 'Use Image URL as Avatar',
            content: h('div', { class: 'mp-field-list' },
                input,
                h('div', { class: 'mp-st-hint', text: 'Supports Catbox, Picsum, or any direct image URL; stored locally only.' }),
            ),
            actions: h('button', { class: 'mp-btn primary small', type: 'button', text: 'Save', onclick: () => {
                try {
                    changeAvatarUrl(name, input.value);
                    s.close();
                    toast('Avatar updated');
                    done?.();
                } catch (error) { toast(String(error?.message || 'Invalid URL'), 3000); }
            } }),
        });
    }

    function avatarMenu(name, done) {
        const s = sheet({
            title: 'Avatar',
            content: h('div', { class: 'mp-field-list' },
                h('button', { class: 'mp-chip', type: 'button', onclick: () => { s.close(); pickAvatar(name, done); } }, icon('camera'), 'Upload Image'),
                h('button', { class: 'mp-chip', type: 'button', onclick: () => { s.close(); avatarUrlSheet(name, done); } }, icon('link'), 'Paste URL'),
                h('button', { class: 'mp-chip', type: 'button', onclick: () => { removeAvatar(name); s.close(); done?.(); } }, icon('trash'), 'Reset Default'),
            ),
        });
    }

    function personMenu(person, refresh) {
        const hasAvatar = !!avatarUrl(person.name);
        const s = sheet({ title: person.name, content: h('div', { class: 'mp-field-list' },
            h('div', { class: 'mp-avatar-edit' },
                avatar({ name: person.name, size: 64, link: false }),
                h('div', { class: 'mp-avatar-edit__btns' },
                    h('button', { class: 'mp-chip', type: 'button', onclick: () => pickAvatar(person.name, () => { s.close(); refresh(); }) }, icon('camera'), 'Change Avatar'),
                    h('button', { class: 'mp-chip', type: 'button', onclick: () => { s.close(); avatarUrlSheet(person.name, refresh); } }, icon('link'), 'URL'),
                    hasAvatar ? h('button', { class: 'mp-chip', type: 'button', onclick: () => { removeAvatar(person.name); s.close(); refresh(); } }, icon('trash'), 'Reset Default') : null,
                ),
            ),
            h('div', { class: 'mp-chips' },
                h('button', { class: 'mp-chip', type: 'button', onclick: () => { s.close(); editPerson(person); } }, icon('edit'), 'Edit'),
                h('button', {
                    class: 'mp-chip', type: 'button',
                    onclick: async () => {
                        s.close();
                        if (await confirmSheet('Remove "' + person.name + '" from contacts? Chat history will be kept.', { ok: 'Remove', danger: true })) {
                            removePerson(person.name);
                            refresh();
                        }
                    },
                }, icon('trash'), 'Remove'),
            ),
        ) });
    }

    async function extract(card) {
        if (busy) return;
        busy = true;
        render();
        try {
            const cast = await extractCast();
            toast('Found ' + cast.length + ' people from "' + (card?.name || 'Character Card') + '"');
            nav.refreshAll?.();
        } catch (error) {
            toast(error?.message || 'Could not find anyone', 3200);
        } finally {
            busy = false;
            render();
        }
    }

    function editPerson(person) {
        const name = h('input', { class: 'mp-input', type: 'text', value: person?.name || '', placeholder: 'Name' });
        const role = h('input', { class: 'mp-input', type: 'text', value: person?.role || '', placeholder: 'Role, e.g., Watchmaker' });
        const relation = h('input', { class: 'mp-input', type: 'text', value: person?.relation || '', placeholder: 'Relationship to you' });
        const desc = h('textarea', { class: 'mp-input', rows: '3', placeholder: 'A short bio or personality note' });
        desc.value = person?.desc || '';
        const style = h('input', { class: 'mp-input', type: 'text', value: person?.style || '', placeholder: 'Speaking style' });
        const s = sheet({
            title: person ? 'Edit Contact' : 'Add Contact',
            content: h('div', { class: 'mp-field-list' },
                h('div', {}, h('label', { text: 'Name' }), name),
                h('div', {}, h('label', { text: 'Role' }), role),
                h('div', {}, h('label', { text: 'Relation' }), relation),
                h('div', {}, h('label', { text: 'Bio' }), desc),
                h('div', {}, h('label', { text: 'Style' }), style),
            ),
            actions: h('button', {
                class: 'mp-btn primary small', type: 'button', text: 'Save',
                onclick: () => {
                    const value = name.value.trim();
                    if (!value) { toast('Please enter a name first'); return; }
                    upsertPerson({
                        name: value,
                        role: role.value.trim(),
                        relation: relation.value.trim(),
                        desc: desc.value.trim(),
                        style: style.value.trim(),
                    });
                    s.close();
                    render();
                },
            }),
        });
        setTimeout(() => name.focus(), 200);
    }

    render();
    return { refresh: render };
}