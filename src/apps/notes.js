/**
 * Notes: write manual notes or let AI turn recent story events into a diary entry.
 */
import { h, icon, relativeText, sheet, confirmSheet, toast } from '../render.js';
import { getData, addNote, removeNote, saveNow } from '../store.js';
import { writeDiary, friendlyError } from '../ai.js';

export function mountNotes(host, { nav }) {
    const body = h('div', { class: 'mp-body' });
    const el = h('div', { class: 'mp-conv' },
        h('div', { class: 'mp-nav' },
            h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'Back', onclick: () => nav.home() }, icon('back')),
            h('div', { class: 'mp-nav__title' }, 'Notes', h('small', { text: 'NOTES' })),
            h('div', { class: 'mp-nav__spacer' }),
            h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'Write Today\'s Diary', onclick: () => diary() }, icon('sparkle')),
            h('button', { class: 'mp-nav__btn accent', type: 'button', 'aria-label': 'New Note', onclick: () => edit(null) }, icon('plus')),
        ),
        body,
    );
    host.appendChild(el);
    let busy = false;
    let keyword = '';

    function render() {
        const data = getData();
        const keep = body.scrollTop;
        body.innerHTML = '';
        if (!data.notes.length) {
            body.appendChild(h('div', { class: 'mp-empty' },
                h('div', { class: 'mp-empty__icon' }, icon('notes')),
                h('div', { class: 'mp-empty__title', text: 'Nothing written yet' }),
                h('div', { class: 'mp-empty__text', text: 'Write a quick note, or let them turn today\'s events into a diary entry.' }),
                h('button', { class: 'mp-btn primary', type: 'button', text: busy ? 'Writing…' : 'Write Today\'s Diary', onclick: () => diary() }),
            ));
            return;
        }
        const search = h('div', { class: 'mp-note-search' }, icon('search'),
            h('input', {
                type: 'text', placeholder: 'Search notes, press Enter', value: keyword,
                onkeydown: event => {
                    if (event.key !== 'Enter') return;
                    keyword = event.target.value.trim();
                    render();
                },
            }),
            keyword ? h('button', { type: 'button', class: 'mp-note-search__clear', text: 'Clear', onclick: () => { keyword = ''; render(); } }) : null,
        );
        body.appendChild(search);

        const notes = [...data.notes]
            .filter(note => !keyword || note.text.includes(keyword))
            .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.ts - a.ts));
        if (!notes.length && keyword) {
            body.appendChild(h('div', { class: 'mp-empty', style: { paddingTop: '20px' } },
                h('div', { class: 'mp-empty__text', text: 'No notes found matching "' + keyword + '".' })));
            return;
        }
        const grid = h('div', { class: 'mp-notes' });
        for (const note of notes) grid.appendChild(noteCard(note));
        body.appendChild(grid);
        body.scrollTop = keep;
    }

    function noteCard(note) {
        return h('div', { class: 'mp-note' + (note.pinned ? ' is-pinned' : ''), onclick: () => edit(note) },
            h('div', { class: 'mp-note__text', text: note.text }),
            h('div', { class: 'mp-note__time' },
                h('span', { text: relativeText(note.ts) }),
                h('span', { style: { display: 'flex', gap: '6px', alignItems: 'center' } },
                    note.pinned ? h('span', { class: 'mp-note__pin' }, icon('pin')) : null,
                    h('span', {
                        class: 'mp-note__del',
                        onclick: async event => {
                            event.stopPropagation();
                            if (await confirmSheet('Delete this note?', { ok: 'Delete', danger: true })) { removeNote(note.id); render(); }
                        },
                    }, icon('trash')),
                ),
            ),
        );
    }

    function edit(note) {
        const area = h('textarea', { class: 'mp-input', rows: '6', placeholder: 'Write something…', text: note?.text || '' });
        const pin = h('button', {
            class: 'mp-chip', type: 'button',
            onclick: () => { const on = pin.classList.toggle('on'); pin.dataset.on = on ? '1' : ''; },
        }, icon('pin'), 'Pin');
        if (note?.pinned) { pin.classList.add('on'); pin.dataset.on = '1'; }
        const s = sheet({
            title: note ? 'Edit Note' : 'New Note',
            content: h('div', { class: 'mp-field-list' }, area, h('div', { class: 'mp-chips' }, pin)),
            actions: h('button', {
                class: 'mp-btn primary small', type: 'button', text: 'Save',
                onclick: () => {
                    const text = area.value.trim();
                    if (!text) { s.close(); return; }
                    if (note) { note.text = text; note.pinned = pin.dataset.on === '1'; note.ts = Date.now(); saveNow('data'); }
                    else addNote(text, { pinned: pin.dataset.on === '1' });
                    s.close();
                    render();
                },
            }),
        });
        setTimeout(() => area.focus(), 200);
    }

    async function diary() {
        if (busy) return;
        busy = true;
        toast('Writing today\'s diary…');
        try {
            const note = await writeDiary();
            if (note) toast('Diary entry saved to Notes');
            render();
        } catch (error) {
            toast(friendlyError(error), 3400);
        } finally {
            busy = false;
        }
    }

    render();
    return { refresh: render };
}