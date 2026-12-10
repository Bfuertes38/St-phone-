/** World: setting, scale, rules, factions, and places (editable). */
import { h, icon, sheet, toast } from '../render.js';
import { getData, saveNow } from '../store.js';
import { currentCharacter, worldBookEntries, generateText } from '../st.js';
import { extractJson } from '../prompts.js';
import { friendlyError } from '../ai.js';

const EMPTY = {
    name: '', type: '', scale: '', era: '', rules: '', factions: [], places: [], notes: '',
};

export function mountWorld(host, { nav }) {
    const body = h('div', { class: 'mp-worldapp__body' });
    const el = h('div', { class: 'mp-worldapp' },
        h('div', { class: 'mp-nav' },
            h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'Back', onclick: () => nav.home() }, icon('back')),
            h('div', { class: 'mp-nav__title' }, 'World', h('small', { text: 'WORLD' })),
            h('button', { class: 'mp-nav__btn accent', type: 'button', 'aria-label': 'Edit World', onclick: () => edit() }, icon('edit')),
        ),
        body,
    );
    host.appendChild(el);

    function info() {
        const data = getData();
        if (!data.worldInfo || typeof data.worldInfo !== 'object') {
            data.worldInfo = { ...EMPTY, name: data.meta?.city || '', type: '', scale: '', era: '', rules: '', factions: [], places: [], notes: '' };
        }
        return data.worldInfo;
    }

    function render() {
        const world = info();
        body.innerHTML = '';
        body.appendChild(h('div', { class: 'mp-worldapp__hero' },
            h('span', { class: 'mp-worldapp__globe' }, icon('globe')),
            h('div', { class: 'mp-worldapp__id' },
                h('div', { class: 'mp-worldapp__name', text: world.name || 'Unnamed World' }),
                h('div', { class: 'mp-worldapp__sub', text: [world.type, world.scale, world.era].filter(Boolean).join(' · ') || 'Tap edit above to describe this world' }),
            ),
        ));
        const rows = [
            ['Genre', world.type],
            ['Scale', world.scale],
            ['Era', world.era],
            ['Rules', world.rules],
            ['Notes', world.notes],
        ].filter(([, value]) => value);
        for (const [label, value] of rows) {
            body.appendChild(h('div', { class: 'mp-worldapp__row' }, h('span', { text: label }), h('div', { text: value })));
        }
        if (world.factions?.length) body.appendChild(section('Major Factions', world.factions));
        if (world.places?.length) body.appendChild(section('Key Places', world.places));
        if (!rows.length && !world.factions?.length && !world.places?.length) {
            body.appendChild(h('div', { class: 'mp-st-hint', text: 'Describe the scale, era, and rules so the AI stays consistent.' }));
        }
        body.appendChild(h('div', { class: 'mp-heart__note', text: 'Used for AI reference only; not written into the story.' }));
    }

    function section(title, list) {
        return h('div', { class: 'mp-worldapp__section' },
            h('div', { class: 'mp-heart__label', text: title }),
            h('div', { class: 'mp-heart__chips' }, ...list.map(item => h('span', { class: 'mp-worldapp__chip', text: item }))),
        );
    }

    function edit() {
        const world = info();
        const name = h('input', { class: 'mp-input', type: 'text', value: world.name || '', placeholder: 'World name' });
        const type = h('input', { class: 'mp-input', type: 'text', value: world.type || '', placeholder: 'Modern urban / Fantasy / Post-apocalyptic / Campus…' });
        const scale = h('input', { class: 'mp-input', type: 'text', value: world.scale || '', placeholder: 'A city / A nation / A continent / Multiple worlds' });
        const era = h('input', { class: 'mp-input', type: 'text', value: world.era || '', placeholder: 'Era & tech level' });
        const rules = h('textarea', { class: 'mp-input', rows: '3', placeholder: 'World rules, magic/supernatural elements, taboos' });
        rules.value = world.rules || '';
        const factions = h('input', { class: 'mp-input', type: 'text', value: (world.factions || []).join('、'), placeholder: 'Separate with commas' });
        const places = h('input', { class: 'mp-input', type: 'text', value: (world.places || []).join('、'), placeholder: 'Separate with commas' });
        const notes = h('textarea', { class: 'mp-input', rows: '3', placeholder: 'Additional worldbuilding notes' });
        notes.value = world.notes || '';
        const split = value => String(value || '').split(/[、,，\s]+/).map(item => item.trim()).filter(Boolean).slice(0, 20);
        const readBtn = h('button', { type: 'button', class: 'mp-btn ghost small', text: 'AI Read Lorebook' });
        readBtn.addEventListener('click', () => aiFill({ name, type, scale, era, rules, factions, places, notes }, readBtn));
        const dialog = sheet({
            title: 'Edit World',
            content: h('div', { class: 'mp-field-list' },
                h('div', { class: 'mp-worldapp__aifill' },
                    readBtn,
                    h('span', { class: 'mp-st-hint', text: 'Reads the character card and linked lorebook without inventing facts.' })),
                h('div', {}, h('label', { text: 'Name' }), name),
                h('div', {}, h('label', { text: 'Genre' }), type),
                h('div', {}, h('label', { text: 'Scale' }), scale),
                h('div', {}, h('label', { text: 'Era' }), era),
                h('div', {}, h('label', { text: 'Rules' }), rules),
                h('div', {}, h('label', { text: 'Factions' }), factions),
                h('div', {}, h('label', { text: 'Places' }), places),
                h('div', {}, h('label', { text: 'Notes' }), notes),
            ),
            actions: h('button', {
                class: 'mp-btn primary small', type: 'button', text: 'Save',
                onclick: () => {
                    const data = getData();
                    data.worldInfo = {
                        name: name.value.trim().slice(0, 40),
                        type: type.value.trim().slice(0, 60),
                        scale: scale.value.trim().slice(0, 60),
                        era: era.value.trim().slice(0, 60),
                        rules: rules.value.trim().slice(0, 400),
                        factions: split(factions.value),
                        places: split(places.value),
                        notes: notes.value.trim().slice(0, 400),
                    };
                    saveNow('data');
                    if (data.worldInfo.name) data.meta.city = data.meta.city || data.worldInfo.name;
                    dialog.close();
                    render();
                    toast('World updated');
                },
            }),
        });
    }

    /** 让模型读世界书，把空着的字段自动填上（只填资料里有的）。 */
    async function aiFill(fields, button) {
        if (button.dataset.busy === '1') return;
        button.dataset.busy = '1';
        const label = button.textContent;
        button.textContent = 'Reading…';
        try {
            const book = await worldBookEntries(50);
            const card = currentCharacter();
            const parts = [];
            if (card) {
                parts.push('Character Card "' + card.name + '"\n' + String(card.description || '').slice(0, 1500)
                    + (card.scenario ? '\nScenario: ' + String(card.scenario).slice(0, 600) : ''));
            }
            if (book.length) parts.push('Lorebook Entries:\n' + book.map(entry => '[' + entry.title + '] ' + entry.content).join('\n'));
            if (!parts.length) { toast('No lorebook or character card found'); return; }
            const raw = await generateText({
                system: 'Extract worldbuilding details strictly from the provided text without inventing facts; leave missing fields empty. Output English JSON only.',
                prompt: [
                    parts.join('\n\n'),
                    'Format as JSON:\n',
                    '{"name":"World name","type":"Genre e.g. Modern/Fantasy/Sci-fi","scale":"Scale","era":"Era & tech level","rules":"Explicit rules in 2-3 sentences","factions":["Faction"],"places":["Place"],"notes":"Notes"}',
                ].join('\n'),
                length: 800,
                json: true,
            });
            const json = extractJson(raw) || {};
            const setValue = (input, value) => {
                const text = Array.isArray(value) ? value.join('、') : String(value || '');
                if (text.trim()) input.value = text.slice(0, 400);
            };
            setValue(fields.name, json.name);
            setValue(fields.type, json.type);
            setValue(fields.scale, json.scale);
            setValue(fields.era, json.era);
            setValue(fields.rules, json.rules);
            setValue(fields.factions, json.factions);
            setValue(fields.places, json.places);
            setValue(fields.notes, json.notes);
            toast('Read ' + book.length + ' lorebook entries; review and save');
        } catch (error) {
            toast(friendlyError(error), 3200);
        } finally {
            button.dataset.busy = '';
            button.textContent = label;
        }
    }

    if (!currentCharacter()) toast('Open a character card first to set a default world name');
    render();
    return { refresh: render };
}
