/** Signal: end-to-end encrypted chat list and full-page conversations. */
import { h, icon, avatar } from '../render.js';
import { getCast, getFeed, setFeed } from '../store.js';
import { characterAvatar } from '../st.js';
import { openGroupCreate, generateMore } from '../groupgen.js';
import { groupSheet } from './group-sheet.js';
import { generateSignal } from '../storyseed.js';
import { replyInChat } from '../ai.js';

export function mountSignal(host, { nav }) {
    const body = h('div', { class: 'mp-sg__body' });
    const el = h('div', { class: 'mp-sg' },
        h('div', { class: 'mp-nav' },
            h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'Back', onclick: () => nav.home() }, icon('back')),
            h('div', { class: 'mp-nav__title' }, 'Signal', h('small', { text: 'END-TO-END ENCRYPTED' })),
            h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'New Group', onclick: () => createGroup() }, icon('plus')),
            h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'Refresh', onclick: () => render() }, icon('refresh')),
        ),
        body,
    );
    host.appendChild(el);
    const hadCache = !!getFeed('signal')?.items;
    if (!hadCache) {
        generateSignal().then(chats => {
            if (chats.length) { setFeed('signal', chats); render(); }
        }).catch(() => {});
    }

    function load() {
        const cached = getFeed('signal')?.items;
        if (cached?.length) return { chats: cached };
        const cast = getCast();
        const chats = cast.slice(0, 8).map((person, index) => ({
            id: 'sg-' + index,
            name: person.name,
            group: false,
            unread: index < 2 ? 1 + index : 0,
            preview: index === 0 ? 'Home yet?' : 'This message never leaves this phone.',
            time: index === 0 ? 'Just now' : index + 'h ago',
            messages: [],
        }));
        chats.unshift({ id: 'sg-note', name: 'Note to Self', group: false, unread: 0, preview: 'Private notes just for you', time: 'Yesterday', messages: [] });
        if (!chats.some(chat => chat.id !== 'sg-note')) {
            chats.push({ id: 'sg-0', name: 'Old Town Contact', group: false, unread: 1, preview: 'You there?', time: 'Just now', messages: [] });
        }
        setFeed('signal', chats);
        return { chats };
    }

    function createGroup() {
        openGroupCreate({
            title: 'New Group', kind: 'signal',
            onCreate: ({ name, style, data: generated }) => {
                const data = load();
                const messages = (generated.messages || []).slice(0, 10).map(message => ({
                    name: String(message.author || message.name || 'Member').slice(0, 24),
                    text: String(message.text || '').slice(0, 240),
                    mine: false,
                }));
                data.chats.unshift({
                    id: 'sg-' + Date.now().toString(36), name, style, group: true,
                    members: getCast().length + 1, unread: 0,
                    preview: messages[messages.length - 1]?.text || 'Group created',
                    time: 'Just now', messages,
                });
                setFeed('signal', data.chats);
                render();
            },
        });
    }

    function render() {
        const data = load();
        body.innerHTML = '';
        body.appendChild(h('div', { class: 'mp-sg__hint' }, icon('lock'), 'Messages are stored locally only and never leave this device'));
        for (const chat of data.chats) {
            body.appendChild(h('button', {
                type: 'button', class: 'mp-sg__row',
                onclick: () => openChat(chat),
            },
                avatar({ name: chat.name, src: characterAvatar(chat.name), size: 46 }),
                h('div', { class: 'mp-sg__main' },
                    h('div', { class: 'mp-sg__top' }, h('b', { text: chat.name }), h('span', { text: chat.time })),
                    h('div', { class: 'mp-sg__preview', text: chat.preview }),
                ),
                chat.unread ? h('span', { class: 'mp-sg__badge', text: String(chat.unread) }) : null,
            ));
        }
        if (!data.chats.length) body.appendChild(h('div', { class: 'mp-empty__text', text: 'No conversations yet. Find people in Contacts first.' }));
    }

    function openChat(chat) {
        const screen = document.querySelector('.mp-screen');
        if (!screen) return;
        const chip = document.querySelector('.mp-backchip');
        if (chip) chip.style.display = 'none';
        const close = () => {
            page.classList.add('is-closing');
            setTimeout(() => { page.remove(); if (chip) chip.style.display = ''; }, 220);
        };
        const messages = chat.messages?.length ? chat.messages : [
            { mine: false, text: chat.preview || 'You there?' },
            { mine: true, text: 'Yeah.' },
            { mine: false, text: 'Good to hear.' },
        ];
        const list = h('div', { class: 'mp-sg__msgs' });
        const draw = () => {
            list.innerHTML = '';
            for (const line of messages) list.appendChild(h('div', {
                class: 'mp-sg__bubble' + (line.mine ? ' mine' : ''),
                onclick: () => {
                    if (line.mine) return;
                    input.value = '> ' + (chat.name || 'Them') + ': ' + String(line.text || '').slice(0, 60) + '\n';
                    input.focus?.();
                },
            },
                line.name && !line.mine ? h('span', { class: 'mp-sg__bname', text: line.name }) : null,
                line.text,
            ));
            list.scrollTop = list.scrollHeight;
        };
        draw();
        const input = h('input', { class: 'mp-cm__input', type: 'text', placeholder: 'Encrypted message…' });
        const saveChat = () => {
            const stored = getFeed('signal')?.items;
            if (stored) setFeed('signal', stored.map(item => item.id === chat.id ? chat : item));
        };
        const send = async raw => {
            const text = String(raw ?? input.value).trim();
            if (!text) return;
            messages.push({ mine: true, text });
            chat.messages = messages;
            chat.preview = text;
            chat.time = 'Just now';
            chat.unread = 0;
            input.value = '';
            draw();
            saveChat();
            // 对方回一句（以前发完永远没人理）
            try {
                const reply = await replyInChat({ app: 'Signal', chat, messages });
                if (reply) {
                    messages.push({ mine: false, name: chat.name, text: reply });
                    chat.messages = messages;
                    chat.preview = reply;
                    draw();
                    saveChat();
                }
            } catch { /* ignore */ }
        };
        const more = async mode => {
            if (!chat.group) return;
            toast(mode === 'replace' ? 'Regenerating…' : 'Appending…');
            try {
                const result = await generateMore({ kind: 'signal', name: chat.name, style: chat.style || '', count: 5 });
                const list = (result.messages || []).map(message => ({
                    name: String(message.author || message.name || 'Member').slice(0, 24),
                    text: String(message.text || '').slice(0, 240),
                    mine: false,
                }));
                if (!list.length) { toast('Nothing generated this time'); return; }
                if (mode === 'replace') messages.length = 0;
                messages.push(...list);
                chat.messages = messages;
                chat.preview = messages[messages.length - 1]?.text || chat.preview;
                chat.time = 'Just now';
                const stored = getFeed('signal')?.items;
                if (stored) setFeed('signal', stored.map(item => item.id === chat.id ? chat : item));
                draw();
                toast(mode === 'replace' ? 'Regenerated' : 'Appended');
            } catch (error) {
                toast(String(error?.message || 'Generation failed'), 3000);
            }
        };
        /** Signal 群设置：群名 / 公告 / 成员。 */
        function openSgGroup() {
            const cast = getCast().map(person => person.name).filter(Boolean);
            if (!Array.isArray(chat.memberList) || !chat.memberList.length) {
                chat.memberList = cast.slice(0, 6);
                if (!chat.memberList.length) chat.memberList = [chat.name];
            }
            groupSheet({
                title: 'Group Settings · ' + chat.name,
                name: chat.name,
                notice: chat.notice || '',
                members: chat.memberList,
                onSave: saved => {
                    chat.name = saved.name || chat.name;
                    chat.notice = saved.notice;
                    chat.memberList = saved.members;
                    const stored = getFeed('signal')?.items;
                    if (stored) setFeed('signal', stored.map(item => item.id === chat.id ? chat : item));
                    page.remove();
                    setTimeout(() => openChat(chat), 60);
                },
            });
        }

        const page = h('div', { class: 'mp-sg-page' },
            h('div', { class: 'mp-sg-page__bar' },
                h('button', { type: 'button', class: 'mp-sg-page__back', onclick: close }, icon('back')),
                h('div', {
                    onclick: () => { if (chat.group) openSgGroup(); },
                }, h('div', { class: 'mp-sg-page__title', text: chat.name }), h('div', { class: 'mp-sg-page__sub', text: chat.group ? 'End-to-end encrypted · ' + (chat.style || 'Group') : 'End-to-end encrypted' })),
                chat.group ? h('div', { class: 'mp-sg-page__actions' },
                    h('button', { type: 'button', class: 'mp-sg-page__more', text: 'Regenerate', onclick: () => more('replace') }),
                    h('button', { type: 'button', class: 'mp-sg-page__more', text: 'Append', onclick: () => more('append') }),
                ) : null,
            ),
            chat.notice ? h('div', { class: 'mp-conv__notice', onclick: () => openSgGroup() },
                h('span', { class: 'mp-conv__notice-text', text: chat.notice })) : null,
            h('div', { class: 'mp-sg-page__scroll' }, list),
            h('div', { class: 'mp-tg__media' },
                h('button', { type: 'button', class: 'mp-chip', text: 'Emoji', onclick: () => {
                    input.value += ['🙂', '😂', '😭', '🥺', '👀', '👍'][Math.floor(Math.random() * 6)];
                    input.focus?.();
                } }),
                h('button', { type: 'button', class: 'mp-chip', text: 'Image', onclick: () => send('📷 [Image] A quick snapshot') }),
                h('button', { type: 'button', class: 'mp-chip', text: 'Video', onclick: () => send('📹 [Video] 15s clip') }),
            ),
            h('div', { class: 'mp-cm__composer' }, input, h('button', { type: 'button', class: 'mp-cm__send', onclick: () => send() }, 'Send')),
        );
        screen.appendChild(page);
        setTimeout(() => input.focus?.(), 200);
    }

    render();
    return { refresh: render };
}