/** Shared full-page post detail view: title, body, and comments. */
import { h, icon, toast } from '../render.js';
import { createComments } from './comments.js';
import { generateImage, imageConfig } from '../imagegen.js';
import { favoriteButton } from '../favorites.js';

export function openPostPage({ item, app = 'Post', title = '', body = '', meta = '', image = '' }) {
    const screen = document.querySelector('.mp-screen');
    if (!screen) return;
    const chip = screen.querySelector('.mp-backchip');
    if (chip) chip.style.display = 'none';
    const comments = createComments(item, app);
    const input = h('input', { class: 'mp-cm__input', type: 'text', placeholder: 'Write a comment…' });
    comments.setQuoter?.(quote => { input.value = quote; input.focus?.(); });
    const close = () => {
        page.classList.add('is-closing');
        setTimeout(() => { page.remove(); if (chip) chip.style.display = ''; }, 220);
    };
    let coverEl = image ? h('div', { class: 'mp-soc-page__cover', style: { backgroundImage: image } }) : null;
    async function genImage() {
        if (!imageConfig().enabled) { toast('Enable AI Image Gen and set an endpoint in Settings first'); return; }
        toast('Generating image…');
        try {
            const url = await generateImage((title || '') + '. ' + String(body || '').slice(0, 300) + ', cinematic photo');
            item.image = url;
            if (coverEl) coverEl.style.backgroundImage = 'url("' + url + '")';
            else {
                coverEl = h('div', { class: 'mp-soc-page__cover', style: { backgroundImage: 'url("' + url + '")' } });
                page.querySelector('.mp-soc-page__body')?.prepend(coverEl);
            }
            toast('Image generated');
        } catch (error) {
            toast(String(error?.message || 'Generation failed'), 3200);
        }
    }
    const page = h('div', { class: 'mp-soc-page' },
        h('div', { class: 'mp-soc-page__bar' },
            h('button', { type: 'button', class: 'mp-soc-page__back', onclick: close }, icon('back')),
            h('div', { class: 'mp-soc-page__title', text: title || 'Details' }),
            favoriteButton({ app, item, extra: { title, body, meta, image }, cls: 'mp-soc-page__act' }),
            h('button', { type: 'button', class: 'mp-soc-page__act', 'aria-label': 'AI Image Gen', onclick: () => genImage() }, icon('sparkle')),
            h('button', { type: 'button', class: 'mp-soc-page__act', onclick: () => comments.refresh() }, icon('refresh')),
        ),
        h('div', { class: 'mp-soc-page__scroll' },
            h('div', { class: 'mp-soc-page__body' },
                coverEl,
                meta ? h('div', { class: 'mp-soc-page__author', text: meta }) : null,
                h('div', { class: 'mp-soc-page__text', text: body }),
            ),
            comments.el,
        ),
        h('div', { class: 'mp-soc-page__composer' }, input, h('button', {
            type: 'button', class: 'mp-cm__send',
            onclick: () => { const text = input.value.trim(); if (!text) return; comments.add(text); input.value = ''; toast('Commented'); },
        }, 'Send')),
    );
    screen.appendChild(page);
    return { close };
}