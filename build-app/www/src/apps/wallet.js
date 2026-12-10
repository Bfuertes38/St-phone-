/**
 * Wallet: red packet & transfer history; balance reflects chat transactions.
 */
import { h, icon, avatar } from '../render.js';
import { getData } from '../store.js';
import { characterAvatar } from '../st.js';

export function mountWallet(host, { nav }) {
    const body = h('div', { class: 'mp-body' });
    const el = h('div', { class: 'mp-conv' },
        h('div', { class: 'mp-nav' },
            h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'Back', onclick: () => nav.home() }, icon('back')),
            h('div', { class: 'mp-nav__title' }, 'Wallet', h('small', { text: 'WALLET' })),
            h('div', { class: 'mp-nav__spacer' }),
        ),
        body,
    );
    host.appendChild(el);

    function collect() {
        const data = getData();
        const rows = [];
        for (const thread of data.threads) {
            for (const msg of thread.msgs) {
                if (msg.type !== 'redpacket' && msg.type !== 'transfer') continue;
                const amount = Number(msg.meta?.amount || 0);
                if (!amount) continue;
                const incoming = msg.from === 'them';
                if (msg.type === 'redpacket' && incoming && !msg.meta?.opened) continue;
                rows.push({
                    id: msg.id,
                    dir: incoming ? 'in' : 'out',
                    type: msg.type,
                    amount,
                    title: (incoming ? (msg.sender || thread.members[0]) : 'You') + (msg.type === 'redpacket' ? (incoming ? ' sent a red packet' : ' sent a red packet') : (incoming ? ' transferred to you' : ' transferred')),
                    note: msg.text || '',
                    ts: msg.ts,
                    thread,
                });
            }
        }
        rows.sort((a, b) => b.ts - a.ts);
        const income = rows.filter(r => r.dir === 'in').reduce((sum, r) => sum + r.amount, 0);
        const expense = rows.filter(r => r.dir === 'out').reduce((sum, r) => sum + r.amount, 0);
        return { rows, balance: income - expense, income, expense };
    }

    let filter = 'all';

    function render() {
        const { rows, balance, income, expense } = collect();
        body.innerHTML = '';
        body.appendChild(h('div', { class: 'mp-wallet-card' },
            h('div', { class: 'mp-wallet-card__label', text: 'Balance (Fictional)' }),
            h('div', { class: 'mp-wallet-card__amount', text: '¥ ' + balance.toFixed(2) }),
            h('div', { class: 'mp-wallet-card__row' },
                h('span', { text: 'In $' + income.toFixed(2) }),
                h('span', { text: 'Out $' + expense.toFixed(2) }),
            ),
        ));

        if (!rows.length) {
            body.appendChild(h('div', { class: 'mp-empty', style: { paddingTop: '26px' } },
                h('div', { class: 'mp-empty__icon' }, icon('wallet')),
                h('div', { class: 'mp-empty__title', text: 'No transactions yet' }),
                h('div', { class: 'mp-empty__text', text: 'Send or receive a red packet or transfer in Chat to see it recorded here.' }),
                h('button', { class: 'mp-btn primary', type: 'button', text: 'Go to Chat', onclick: () => nav.go('chat') }),
            ));
            return;
        }

        const chips = h('div', { class: 'mp-chips mp-wallet-filter' });
        for (const [id, label] of [['all', 'All'], ['in', 'Received'], ['out', 'Sent']]) {
            chips.appendChild(h('button', {
                class: 'mp-chip' + (filter === id ? ' on' : ''), type: 'button', text: label,
                onclick: () => { filter = id; render(); },
            }));
        }
        body.appendChild(chips);

        body.appendChild(h('div', { class: 'mp-letter', text: 'Transactions' }));
        const list = h('div', { class: 'mp-bills' });
        for (const row of rows.filter(item => filter === 'all' || item.dir === filter)) {
            list.appendChild(h('div', {
                class: 'mp-bill',
                onclick: () => openBill(row),
            },
                avatar({ name: row.thread.members[0], src: characterAvatar(row.thread.members[0]), size: 36 }),
                h('div', { class: 'mp-bill__main' },
                    h('div', { class: 'mp-bill__title', text: row.title }),
                    h('div', { class: 'mp-bill__sub', text: (row.type === 'redpacket' ? 'Red Packet' : 'Transfer') + (row.note ? ' · ' + row.note : '') }),
                ),
                h('div', { class: 'mp-bill__amount ' + row.dir, text: (row.dir === 'in' ? '+' : '-') + ' ¥' + row.amount.toFixed(2) }),
            ));
        }
        body.appendChild(list);
    }

    function openBill(row) {
        sheet({
            title: row.dir === 'in' ? 'Received' : 'Sent',
            content: h('div', { class: 'mp-wallet-detail' },
                h('div', { class: 'mp-wallet-detail__amount', text: (row.dir === 'in' ? '+' : '-') + ' ¥' + row.amount.toFixed(2) }),
                h('div', { class: 'mp-wallet-detail__line', text: 'Party: ' + (row.thread.members[0] || '') }),
                h('div', { class: 'mp-wallet-detail__line', text: 'Type: ' + (row.type === 'redpacket' ? 'Red Packet' : 'Transfer') }),
                row.note ? h('div', { class: 'mp-wallet-detail__line', text: 'Note: ' + row.note }) : null,
            ),
            actions: h('button', { class: 'mp-btn primary small', type: 'button', text: 'Go to Chat', onclick: () => { s.close(); nav.openThread(row.thread.id); } }),
        });
    }

    render();
    return { refresh: render };
}