/** 根据正文剧情新建群组 / 吧 / 频道，并生成第一批内容。 */
import { h, sheet, toast } from './render.js';
import { generateText, importantStoryContext, memoryContext, userName } from './st.js';
import { getCast } from './store.js';
import { extractJson } from './prompts.js';

function storyText() {
    const memory = memoryContext(12).map(item => String(item.text || '').slice(0, 600)).filter(Boolean).join('\n');
    const story = importantStoryContext(80, 340).map(line => (line.isUser ? userName() : line.name) + '：' + line.text).join('\n');
    return [memory ? 'Memory / Summary:\n' + memory : '', story ? 'Recent story:\n' + story : ''].filter(Boolean).join('\n\n');
}

export function groupFallback(kind, name, style) {
    const cast = getCast().map(person => person.name);
    const people = cast.length ? cast : ['Local', 'Passerby', 'NightOwl'];
    const tone = style || 'casual chat';
    if (kind === 'tieba') {
        return {
            posts: [
                { title: 'Anyone around in ' + name + '?', text: 'Just got here, curious what everyone is up to.', author: people[0], replies: 18, likes: 7 },
                { title: name + ' rules', text: 'Newcomers read first: keep the vibe ' + tone + '.', author: people[1 % people.length], replies: 9, likes: 4 },
                { title: 'What happened today', text: 'Something feels off on the street—anyone know what\'s up?', author: people[2 % people.length], replies: 26, likes: 11 },
            ],
        };
    }
    const messages = [
        { author: people[0], text: 'Group is up—checking in.', time: 'Just now' },
        { author: people[1 % people.length], text: 'Here. Everything going okay today?', time: 'Just now' },
        { author: people[2 % people.length], text: 'Just saw this, will catch up later.', time: 'Just now' },
        { author: people[0], text: 'Keep it ' + tone + ' here, make yourselves at home.', time: 'Just now' },
    ];
    if (kind === 'discord') {
        return { channels: [{ name: 'general', messages }] };
    }
    return { messages };
}

export async function generateGroup({ kind = 'telegram', name, style = '', note = '' } = {}) {
    const cast = getCast().map(person => person.name);
    const story = storyText();
    const system = 'Generate community content for a story world. Characters, places, and relationships must match the story, in English. Output ONLY JSON.';
    const shape = kind === 'tieba'
        ? '{"posts":[{"title":"Post title","text":"Post body","author":"Author","replies":18,"likes":7}]}'
        : kind === 'discord'
            ? '{"channels":[{"name":"channel-name","messages":[{"author":"Name","text":"Message","time":"21:02"}]}]}'
            : '{"messages":[{"author":"Name","text":"Message","time":"21:02"}]}';
    const prompt = [
        story ? 'Recent story:\n' + story : '',
        cast.length ? 'Characters: ' + cast.join(', ') : '',
        'New group/board: ' + name,
        'Speech style: ' + (style || 'natural, realistic'),
        note ? 'Notes: ' + note : '',
        kind === 'tieba' ? 'Generate 4 forum posts fitting this board.' : 'Generate 6 group chat messages like a newly created chat.',
        'Output ONLY: ' + shape,
    ].filter(Boolean).join('\n');
    try {
        const raw = await generateText({ system, prompt, length: 1000, json: true });
        const json = extractJson(raw) || {};
        if (kind === 'tieba' && Array.isArray(json.posts) && json.posts.length) return json;
        if (kind === 'discord' && Array.isArray(json.channels) && json.channels.length) return json;
        if (Array.isArray(json.messages) && json.messages.length) return json;
    } catch { /* 用兜底 */ }
    return groupFallback(kind, name, style);
}

export async function generateMore({ kind = 'telegram', name, style = '', count = 4, note = '' } = {}) {
    const cast = getCast().map(person => person.name);
    const story = storyText();
    const system = 'Continue generating community content for a story world. Stay consistent with the story, in English. Output ONLY JSON.';
    const shape = kind === 'tieba'
        ? '{"posts":[{"title":"Post title","text":"Post body","author":"Author","replies":18,"likes":7}]}'
        : '{"messages":[{"author":"Name","text":"Message","time":"21:02"}]}';
    const prompt = [
        story ? 'Recent story:\n' + story : '',
        cast.length ? 'Characters: ' + cast.join(', ') : '',
        (kind === 'tieba' ? 'Board: ' : 'Group: ') + name,
        'Speech style: ' + (style || 'natural, realistic'),
        note ? 'Notes: ' + note : '',
        'Generate ' + count + ' new items without repeating existing ones.',
        'Output ONLY: ' + shape,
    ].filter(Boolean).join('\n');
    try {
        const raw = await generateText({ system, prompt, length: 900, json: true });
        const json = extractJson(raw) || {};
        if (kind === 'tieba' && Array.isArray(json.posts) && json.posts.length) return { posts: json.posts.slice(0, count) };
        if (Array.isArray(json.messages) && json.messages.length) return { messages: json.messages.slice(0, count) };
    } catch { /* 用兜底 */ }
    const base = groupFallback(kind, name, style);
    if (kind === 'tieba') return { posts: (base.posts || []).slice(0, count) };
    const messages = base.messages || base.channels?.[0]?.messages || [];
    return { messages: messages.slice(0, count) };
}

export function openGroupCreate({ title = 'New Group', kind = 'telegram', onCreate } = {}) {
    const name = h('input', { class: 'mp-input', type: 'text', placeholder: 'Group / Board / Server name' });
    const style = h('input', { class: 'mp-input', type: 'text', placeholder: 'Style, e.g. students, coworkers, night shift' });
    const note = h('textarea', { class: 'mp-input', rows: '3', placeholder: 'Story context, e.g. classmates from the same school' });
    const button = h('button', { class: 'mp-btn primary small', type: 'button', text: 'Create' });
    const dialog = sheet({
        title,
        content: h('div', { class: 'mp-field-list' },
            h('div', {}, h('label', { text: 'Name' }), name),
            h('div', {}, h('label', { text: 'Speech Style' }), style),
            h('div', {}, h('label', { text: 'Story Context' }), note),
            h('div', { class: 'mp-st-hint', text: 'Initial content will be generated from recent story context.' }),
        ),
        actions: button,
    });
    const submit = async () => {
        const value = name.value.trim();
        if (!value || button.dataset.busy === '1') return;
        button.dataset.busy = '1';
        button.disabled = true;
        button.textContent = 'Generating…';
        try {
            const styleValue = style.value.trim();
            let data = null;
            try {
                data = await Promise.race([
                    generateGroup({ kind, name: value, style: styleValue, note: note.value.trim() }),
                    new Promise(resolve => setTimeout(() => resolve(null), 8000)),
                ]);
            } catch { /* 用本地内容 */ }
            if (!data) data = groupFallback(kind, value, styleValue);
            await onCreate?.({ name: value, style: styleValue, data });
            dialog.close();
            toast('Created');
        } catch (error) {
            const message = String(error?.message || 'Creation failed');
            console.warn('[Mirage Phone] Failed to create group', error);
            toast(message, 3000);
        } finally {
            button.dataset.busy = '';
            button.disabled = false;
            button.textContent = 'Create';
        }
    };
    button.addEventListener('click', submit);
    button.onclick = submit;
    return dialog;
}