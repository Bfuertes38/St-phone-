/**
 * Plot: story progression.
 * Pick a tone and roll a next beat ready to continue the story.
 */
import { h, icon, sheet, toast } from '../render.js';
import { getData, saveNow } from '../store.js';
import { advancePlot } from '../ai.js';
import { TONES, toneOf, plotFallback } from '../plot.js';
import { currentCharacter, storyContext, setOneShot, sendAsUserAndGenerate, subscribe } from '../st.js';
import { uid } from '../state.js';

export function mountPlot(host, { nav }) {
    let tone = 'intense';
    let busy = false;
    let inputEl = null;
    let result = getData().plot?.history?.[0] || null;

    const el = h('div', { class: 'mp-plot' });
    const body = h('div', { class: 'mp-plot__body' });
    const head = h('div', { class: 'mp-plot__head' },
        h('div', { class: 'mp-plot__title', text: 'Plot' }),
        h('div', { class: 'mp-plot__sub', text: 'Roll a beat whenever you need inspiration for what happens next.' }),
        h('button', { class: 'mp-plot__history', type: 'button', 'aria-label': 'History', onclick: () => openHistory() }, icon('clock')),
    );
    el.append(head, body);
    host.appendChild(el);

    function sendToStory(text, toneId) {
        const own = String(text || '').trim();
        if (!own) { toast('Write how you want the plot to move first'); return; }
        const t = toneOf(toneId || tone);
        setOneShot('[Scene Tone] ' + t.name + ': ' + t.hint + '\nWrite in this direction without changing your normal output format.');
        let off = null;
        try { off = subscribe('GENERATION_ENDED', () => { setOneShot(''); off?.(); }); } catch { /* ignore */ }
        nav.close?.();
        const ok = sendAsUserAndGenerate(own);
        toast(ok ? 'Sent to SillyTavern, generating…' : 'Could not send to SillyTavern chat', 3200);
    }

    function render() {
        const data = getData();
        const keep = body.scrollTop;
        body.innerHTML = '';

        // 基调
        const grid = h('div', { class: 'mp-plot__tones' });
        for (const item of TONES) {
            grid.appendChild(h('button', {
                type: 'button',
                class: 'mp-plot__tone' + (tone === item.id ? ' on' : ''),
                style: { '--tone': item.color },
                onclick: () => { tone = item.id; render(); },
            },
                h('span', { class: 'mp-plot__tone-icon' }, icon(item.icon)),
                h('span', { class: 'mp-plot__tone-name', text: item.name }),
                h('span', { class: 'mp-plot__tone-desc', text: item.desc }),
            ));
        }
        body.appendChild(grid);

        // 摇
        body.appendChild(h('button', {
            class: 'mp-plot__draw', type: 'button', disabled: busy,
            onclick: () => draw(),
        }, icon(busy ? 'refresh' : 'dice'), h('span', { text: busy ? 'Rolling…' : 'Roll Next Beat' })));

        const input = h('textarea', {
            class: 'mp-input mp-plot__input', rows: '3',
            placeholder: 'Want to steer the story yourself? Write a prompt and send it to SillyTavern.',
        });
        inputEl = input;
        body.appendChild(h('div', { class: 'mp-plot__sendbox' },
            input,
            h('div', { class: 'mp-plot__sendrow' },
                h('span', { class: 'mp-plot__sendhint', text: 'Sent as your action to SillyTavern for AI continuation' }),
                h('button', {
                    type: 'button', class: 'mp-plot__send',
                    onclick: () => sendToStory(input.value, tone),
                }, icon('send'), 'Send to Story'),
            ),
        ));

        // 结果
        if (result) body.appendChild(resultCard(result));

        // 最近
        const history = data.plot?.history || [];
        if (history.length > 1) {
            body.appendChild(h('div', { class: 'mp-plot__section', text: 'Recent Beats' }));
            const list = h('div', { class: 'mp-plot__recent' });
            for (const item of history.slice(1, 6)) {
                const t = toneOf(item.tone);
                list.appendChild(h('button', {
                    type: 'button', class: 'mp-plot__recent-row',
                    onclick: () => { result = item; render(); body.scrollTo({ top: 0, behavior: 'smooth' }); },
                },
                    h('span', { class: 'mp-plot__dot', style: { background: t.color } }),
                    h('span', { class: 'mp-plot__recent-title', text: item.title || 'Story Beat' }),
                    h('span', { class: 'mp-plot__recent-time', text: timeAgo(item.ts) }),
                ));
            }
            body.appendChild(list);
        }
        body.scrollTop = keep;
    }

    function resultCard(item) {
        const t = toneOf(item.tone);
        const card = h('div', { class: 'mp-plot__result', style: { '--tone': t.color } },
            h('div', { class: 'mp-plot__result-top' },
                h('span', { class: 'mp-plot__pill', text: t.name }),
                item.twist ? h('span', { class: 'mp-plot__twist', text: 'Twist · ' + item.twist }) : null,
            ),
            h('div', { class: 'mp-plot__result-title', text: item.title }),
            h('div', { class: 'mp-plot__scene', text: item.scene }),
            item.hook ? h('div', { class: 'mp-plot__hook', text: item.hook }) : null,
            item.options?.length ? h('div', { class: 'mp-plot__options' },
                item.options.map((option, index) => h('button', {
                    type: 'button', class: 'mp-plot__option',
                    onclick: () => {
                        if (inputEl) inputEl.value = option;
                        sendToStory(option, item.tone);
                    },
                }, h('span', { class: 'mp-plot__option-index', text: String(index + 1) }), h('span', { text: option }))),
            ) : null,
            h('div', { class: 'mp-plot__actions' },
                h('button', { type: 'button', class: 'mp-plot__act', onclick: () => bring(item) }, icon('send'), 'Use in Story'),
                h('button', { type: 'button', class: 'mp-plot__act', onclick: () => copy(item) }, icon('copy'), 'Copy'),
                h('button', { type: 'button', class: 'mp-plot__act', onclick: () => draw() }, icon('refresh'), 'Reroll'),
            ),
        );
        return card;
    }

    async function draw() {
        if (busy) return;
        busy = true;
        render();
        const story = storyContext(5, 200);
        const people = (getData().world?.cast || []).map(person => person.name);
        const world = currentCharacter()?.name || '';
        let item = null;
        try {
            item = await advancePlot(tone);
        } catch (error) {
            item = plotFallback({ tone, world, people, story });
            toast('AI unavailable, using a local beat', 3000);
        }
        item.id = uid();
        item.ts = Date.now();
        const data = getData();
        data.plot = data.plot || { history: [] };
        data.plot.history = [item, ...(data.plot.history || [])].slice(0, 20);
        saveNow('data');
        result = item;
        busy = false;
        render();
        body.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function textOf(item) {
        return [
            '[Next Story Beat]',
            item.title,
            item.scene,
            item.hook,
            item.options?.length ? 'Options: ' + item.options.join(' / ') : '',
        ].filter(Boolean).join('\n');
    }

    function bring(item) {
        setOneShot(textOf(item));
        toast('Queued for next story prompt');
    }

    function bringOption(item, option) {
        setOneShot(textOf(item) + '\n[User Choice] ' + option);
        toast('Selected and queued for story');
    }

    async function copy(item) {
        try {
            await navigator.clipboard.writeText(textOf(item));
            toast('Copied');
        } catch {
            toast('Copy failed');
        }
    }

    function openHistory() {
        const history = getData().plot?.history || [];
        const content = h('div', { class: 'mp-plot__history-list' });
        if (!history.length) content.appendChild(h('div', { class: 'mp-st-hint', text: 'No beats rolled yet.' }));
        for (const item of history) {
            const t = toneOf(item.tone);
            content.appendChild(h('button', {
                type: 'button', class: 'mp-plot__history-row',
                onclick: () => { s.close(); result = item; render(); },
            },
                h('span', { class: 'mp-plot__dot', style: { background: t.color } }),
                h('span', { text: item.title || 'Story Beat' }),
                h('span', { class: 'mp-plot__recent-time', text: timeAgo(item.ts) }),
            ));
        }
        const s = sheet({ title: 'Roll History', content });
    }

    function timeAgo(ts) {
        const diff = Date.now() - ts;
        if (diff < 60000) return 'Just now';
        if (diff < 3600000) return Math.floor(diff / 60000) + 'm ago';
        if (diff < 86400000) return Math.floor(diff / 3600000) + 'h ago';
        return Math.floor(diff / 86400000) + 'd ago';
    }

    render();
    return { refresh: render };
}