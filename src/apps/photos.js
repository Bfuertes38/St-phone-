/**
 * Photos: saved images + scenes scanned from the story.
 */
import { h, icon, sheet, toast } from '../render.js';
import { getData, addPhoto, removePhoto } from '../store.js';
import { ctx } from '../st.js';
import { generateImage, imageConfig } from '../imagegen.js';

export function mountPhotos(host, { nav }) {
    const body = h('div', { class: 'mp-body' });
    const el = h('div', { class: 'mp-conv' },
        h('div', { class: 'mp-nav' },
            h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'Back', onclick: () => nav.home() }, icon('back')),
            h('div', { class: 'mp-nav__title' }, 'Photos', h('small', { text: 'PHOTOS' })),
            h('button', {
                class: 'mp-nav__btn', type: 'button', 'aria-label': 'AI Image Gen',
                onclick: () => generatePhoto(),
            }, icon('sparkle')),
            h('button', {
                class: 'mp-nav__btn', type: 'button', 'aria-label': 'Select',
                onclick: () => { selecting = !selecting; selected.clear(); render(); },
            }, icon(selecting ? 'close' : 'check')),
        ),
        body,
    );
    host.appendChild(el);
    let tab = getData().photos.length && !scanChatImages().length ? 'saved' : 'story';
    let selecting = false;
    const selected = new Set();

    function groupByDate(list) {
        const groups = new Map();
        for (const item of list) {
            const date = new Date(item.ts || Date.now());
            const key = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(item);
        }
        return groups;
    }

    function renderGrid(list, savedMode) {
        const wrap = h('div', { class: 'mp-photos' });
        for (const [label, items] of groupByDate(list)) {
            wrap.appendChild(h('div', { class: 'mp-photo-date', text: label }));
            const grid = h('div', { class: 'mp-photo-grid' });
            for (const item of items) grid.appendChild(tile(item.url, item.cap, () => {
                if (selecting) {
                    if (selected.has(item.url)) selected.delete(item.url);
                    else selected.add(item.url);
                    render();
                    return;
                }
                openLightbox(item.url, item.cap, savedMode ? item : null);
            }, item.url));
            wrap.appendChild(grid);
        }
        return wrap;
    }

    function selectionBar() {
        if (!selecting) return null;
        return h('div', { class: 'mp-photo-selectbar' },
            h('span', { text: selected.size + ' selected' }),
            h('button', { type: 'button', class: 'mp-photo-selectbar__cancel', text: 'Cancel', onclick: () => { selecting = false; selected.clear(); render(); } }),
            h('button', {
                type: 'button', class: 'mp-photo-selectbar__del', text: 'Delete',
                onclick: () => {
                    const data = getData();
                    for (const photo of [...data.photos]) if (selected.has(photo.url)) removePhoto(photo.id);
                    selected.clear();
                    selecting = false;
                    toast('Deleted');
                    render();
                },
            }),
        );
    }

    function generatePhoto() {
        if (!imageConfig().enabled) { toast('Enable AI Image Gen and configure an endpoint in Settings first'); return; }
        const prompt = h('textarea', { class: 'mp-input', rows: '3', placeholder: 'Describe the photo to generate, e.g., snowy old town street at night' });
        const style = h('input', { class: 'mp-input', type: 'text', value: 'cinematic photo, realistic lighting, no text', placeholder: 'Style' });
        const button = h('button', { class: 'mp-btn primary small', type: 'button', text: 'Generate' });
        const s = sheet({
            title: 'AI Image Gen',
            content: h('div', { class: 'mp-field-list' },
                h('div', {}, h('label', { text: 'Scene' }), prompt),
                h('div', {}, h('label', { text: 'Style' }), style),
                h('div', { class: 'mp-st-hint', text: 'Will be saved to Photos.' }),
            ),
            actions: button,
        });
        button.addEventListener('click', async () => {
            const text = prompt.value.trim();
            if (!text || button.disabled) return;
            button.disabled = true;
            button.textContent = 'Generating…';
            try {
                const url = await generateImage(text + ', ' + (style.value.trim() || 'cinematic photo'));
                addPhoto(url, text);
                s.close();
                tab = 'saved';
                render();
                toast('Generated and saved to Photos');
            } catch (error) {
                toast(String(error?.message || 'Generation failed'), 3200);
            } finally {
                button.disabled = false;
                button.textContent = 'Generate';
            }
        });
    }

    function render() {
        const data = getData();
        body.innerHTML = '';
        body.appendChild(h('div', { class: 'mp-seg' },
            h('button', { class: tab === 'story' ? 'on' : '', type: 'button', text: 'Story Scenes', onclick: () => { tab = 'story'; render(); } }),
            h('button', { class: tab === 'saved' ? 'on' : '', type: 'button', text: 'Saved ' + (data.photos.length || ''), onclick: () => { tab = 'saved'; render(); } }),
        ));

        if (tab === 'saved') {
            if (!data.photos.length) { body.appendChild(empty('No saved photos yet', 'Open any image in Story Scenes and tap Save to keep it here.')); return; }
            body.appendChild(renderGrid(data.photos, true));
            body.appendChild(selectionBar());
            return;
        }

        const found = scanChatImages();
        if (!found.length) {
            body.appendChild(empty('No story scenes yet', 'Images appearing in the story or posts are collected here automatically.'));
            return;
        }
        body.appendChild(h('div', { class: 'mp-photo-note', text: 'Recent ' + found.length + ' · from story and feed images' }));
        body.appendChild(renderGrid(found, false));
        body.appendChild(selectionBar());
    }

    function tile(url, cap, onClick, key) {
        const el = h('div', { class: 'mp-photo-tile' + (selecting && selected.has(key) ? ' is-selected' : ''), onclick: onClick },
            h('img', { src: url, alt: cap || '', loading: 'lazy' }),
            cap ? h('div', { class: 'mp-photo-tile__cap', text: cap }) : null,
            selecting ? h('span', { class: 'mp-photo-tile__check' + (selected.has(key) ? ' on' : '') }, icon('check')) : null,
        );
        el.addEventListener('error', () => {}, true);
        return el;
    }

    function empty(title, text) {
        return h('div', { class: 'mp-empty' },
            h('div', { class: 'mp-empty__icon' }, icon('photos')),
            h('div', { class: 'mp-empty__title', text: title }),
            h('div', { class: 'mp-empty__text', text }),
        );
    }

    function openLightbox(url, cap, saved) {
        const box = h('div', { class: 'mp-lightbox' });
        const bar = h('div', { class: 'mp-lightbox__bar' },
            h('span', { text: cap || '' }),
            h('div', { style: { display: 'flex', gap: '8px' } },
                h('button', {
                    type: 'button', 'aria-label': 'Save',
                    onclick: () => { addPhoto(url, cap); toast('Saved to Photos'); render(); },
                }, icon(saved ? 'check' : 'star')),
                h('button', { type: 'button', 'aria-label': 'Close', onclick: () => box.remove() }, icon('close')),
            ),
        );
        box.append(bar, h('img', { src: url, alt: '' }));
        if (saved) {
            box.appendChild(h('div', { style: { padding: '0 16px 18px' } },
                h('button', {
                    class: 'mp-btn block ghost', type: 'button', text: 'Unsave',
                    onclick: () => { removePhoto(saved.id); box.remove(); render(); },
                }),
            ));
        }
        el.appendChild(box);
    }

    render();
    return { refresh: render };
}

function scanChatImages() {
    const c = ctx();
    const chat = Array.isArray(c?.chat) ? c.chat : [];
    const out = [];
    const seen = new Set();
    for (const msg of chat.slice(-160)) {
        const text = String(msg?.mes || '');
        if (!text.includes('<img') && !text.includes('![')) continue;
        const urls = [];
        for (const match of text.matchAll(/<img[^>]*?src=["']([^"']+)["']/gi)) urls.push(match[1]);
        for (const match of text.matchAll(/!\[[^\]]*\]\(([^)\s]+)[^)]*\)/g)) urls.push(match[1]);
        for (const url of urls) {
            if (!url || url.startsWith('data:') || url.startsWith('blob:') || seen.has(url)) continue;
            seen.add(url);
            const cap = text.replace(/<[^>]+>/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
            out.push({ url, cap, ts: msg.ts || Date.now() });
        }
    }
    return out.reverse();
}