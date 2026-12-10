/** Shared search sheet for content apps. */
import { h, sheet } from '../render.js';

export function openSearchSheet({ title = 'Search', placeholder = 'Enter keyword', items = [], textOf = () => '', onPick, initial = '' }) {
    const input = h('input', { class: 'mp-input', type: 'text', value: initial, placeholder });
    const list = h('div', { class: 'mp-search-list' });
    const empty = h('div', { class: 'mp-st-hint', text: '' });
    const paint = () => {
        const key = input.value.trim().toLowerCase();
        list.innerHTML = '';
        const matched = key ? items.filter(item => textOf(item).toLowerCase().includes(key)) : items;
        for (const item of matched.slice(0, 40)) {
            const row = h('button', { type: 'button', class: 'mp-search-row', onclick: () => { s.close(); onPick?.(item); } },
                h('b', { text: String(textOf(item)).slice(0, 60) }),
            );
            list.appendChild(row);
        }
        empty.textContent = matched.length ? '' : 'No matching results found';
    };
    const s = sheet({
        title,
        content: h('div', { class: 'mp-field-list' }, input, list, empty),
    });
    input.addEventListener('input', paint);
    paint();
    setTimeout(() => input.focus?.(), 120);
    return s;
}
