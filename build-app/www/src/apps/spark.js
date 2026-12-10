/**
 * Spark: describe someone you want to meet, browse candidates, and start dating.
 */
import { h, icon, avatar, sheet, confirmSheet, toast } from '../render.js';
import { getData, saveNow, upsertPerson, ensureThread, findPerson, appendMessages, getSelfProfile } from '../store.js';
import { findMatches, sparkDebug } from '../ai.js';
import { MAX_DATES, STAGES, VIBES } from '../spark.js';
import { setOneShot, sendAsUserAndGenerate, subscribe, userName } from '../st.js';
import { difficultyOf, sortByDifficulty, canTake, dualPower, relationOf } from '../difficulty.js';
import { powerOf, charmOf } from '../power.js';

const TONE_STYLE = {
    warm: 'linear-gradient(150deg, #f6b38a, #b5654f)',
    danger: 'linear-gradient(150deg, #6f5bd8, #2a1d4d)',
    young: 'linear-gradient(150deg, #8fd6c4, #3f8f86)',
    mature: 'linear-gradient(150deg, #9fb0c9, #3f4a5f)',
    mystery: 'linear-gradient(150deg, #7c6a9e, #241f36)',
};

export function mountSpark(host, { nav }) {
    let tab = 'discover';
    let busy = false;
    let index = 0;
    let vibes = [];

    const el = h('div', { class: 'mp-sp' });
    const body = h('div', { class: 'mp-sp__body' });
    const head = h('div', { class: 'mp-sp__head' },
        h('div', { class: 'mp-sp__brand' },
            h('div', { class: 'mp-sp__title', text: 'Spark' }),
            h('div', { class: 'mp-sp__sub', text: 'Describe who you want to meet' }),
        ),
        h('div', { class: 'mp-sp__tabs' },
            tabButton('discover', 'Discover'), tabButton('dates', 'Dates'),
        ),
    );
    el.append(head, body);
    host.appendChild(el);

    function tabButton(id, label) {
        return h('button', { type: 'button', class: 'mp-sp__tab' + (tab === id ? ' on' : ''), text: label, onclick: () => { tab = id; render(); } });
    }

    function render() {
        [...head.querySelectorAll('.mp-sp__tab')].forEach(button => {
            button.classList.toggle('on', button.textContent === (tab === 'discover' ? 'Discover' : 'Dates'));
        });
        const keep = body.scrollTop;
        body.innerHTML = '';
        if (tab === 'discover') renderDiscover();
        else renderDates();
        body.scrollTop = keep;
    }

    /* ------------------------------ 发现 ------------------------------ */

    function renderDiscover() {
        const data = getData();
        // 攻略难度从高到低排
        const candidates = sortByDifficulty(data.spark?.candidates || []);

        // 偏好
        body.appendChild(h('div', { class: 'mp-sp__prompt-card' },
            h('div', { class: 'mp-sp__prompt-label', text: 'Who are you looking to meet?' }),
            h('textarea', {
                class: 'mp-sp__input', rows: '3', id: 'mp_sp_desc',
                placeholder: 'e.g., someone quiet in this city who would bring you an umbrella in the rain',
                text: data.spark?.description || '',
            }),
            h('div', { class: 'mp-sp__vibes' }, VIBES.map(vibe => h('button', {
                type: 'button',
                class: 'mp-sp__vibe' + (vibes.includes(vibe.id) ? ' on' : ''),
                text: vibe.label,
                onclick: () => {
                    vibes = vibes.includes(vibe.id) ? vibes.filter(id => id !== vibe.id) : [...vibes, vibe.id];
                    render();
                },
            }))),
            h('button', {
                class: 'mp-sp__go', type: 'button', disabled: busy,
                onclick: () => { if (!busy) search(); },
            }, icon(busy ? 'refresh' : 'sparkle'), h('span', { text: busy ? 'Matching…' : 'Find Matches' })),
        ));

        if (!candidates.length) {
            body.appendChild(h('div', { class: 'mp-sp__empty' },
                h('div', { class: 'mp-sp__empty-icon' }, icon('heart')),
                h('div', { class: 'mp-sp__empty-title', text: 'No candidates yet' }),
                h('div', { class: 'mp-sp__empty-text', text: 'Describe your ideal match or tap Find Matches.' }),
            ));
            return;
        }

        if (index >= candidates.length) index = 0;
        const person = candidates[index];
        body.appendChild(candidateCard(person, candidates.length));

        body.appendChild(h('div', { class: 'mp-sp__hint', text: 'Up to ' + MAX_DATES + ' active dates at once. Matched people also appear in Chat.' }));
    }

    function candidateCard(person, total) {
        return h('div', { class: 'mp-sp__card' },
            h('div', { class: 'mp-sp__portrait', style: { background: TONE_STYLE[person.tone] || TONE_STYLE.warm } },
                h('span', { class: 'mp-sp__blob a' }),
                h('span', { class: 'mp-sp__blob b' }),
                h('span', { class: 'mp-sp__initial', text: (person.name || '?').slice(0, 1) }),
                h('div', { class: 'mp-sp__namebar' },
                    h('div', { class: 'mp-sp__name' }, person.name, person.age ? h('span', { class: 'mp-sp__age', text: person.age + ' yrs' }) : null),
                    h('div', { class: 'mp-sp__job', text: person.job || '' }),
                ),
                h('span', { class: 'mp-sp__count', text: (index + 1) + ' / ' + total }),
            ),
            h('div', { class: 'mp-sp__info' },
                (() => {
                    const diff = difficultyOf(person);
                    return h('div', { class: 'mp-sp__diffrow' },
                        h('span', { class: 'mp-sp__diff is-' + diff.key, text: 'Difficulty · ' + diff.label + (diff.special ? ' · ' + diff.special : '') }),
                        h('div', { class: 'mp-sp__diffbar' }, h('i', { style: { width: diff.score + '%' } })),
                        h('span', { class: 'mp-sp__diffnum', text: diff.score }),
                    );
                })(),
                (() => {
                    const me = getSelfProfile();
                    const mine = powerOf({ name: userName() || 'Me', desc: me.personality || '', power: me.power }).score;
                    const dual = dualPower(person, mine);
                    const myCharm = charmOf({ name: userName() || 'Me', power: me.power });
                    const herCharm = charmOf({ name: person.name, desc: person.bio || person.job || '' });
                    const relation = relationOf({ myCharm, myDefense: dual.myDefense, herCharm, herDefense: dual.defense });
                    return h('div', { class: 'mp-power__dual' },
                        h('div', { class: 'mp-power__verdict' + (dual.ok ? ' is-ok' : ' is-short') },
                            h('span', { class: 'mp-power__mine', text: 'My Power ' + dual.myAttack }),
                            h('b', { text: dual.ok ? 'Reachable' : 'Need +' + dual.gap }),
                            h('span', { class: 'mp-power__need', text: 'Required ' + dual.defense })),
                        h('div', { class: 'mp-power__second' },
                            h('span', { text: 'Their Power ' + (dual.attack || 'Unknown') }),
                            h('span', { text: 'My Defense ' + dual.myDefense })),
                        h('div', { class: 'mp-power__second' },
                            h('span', { text: 'My Charm ' + myCharm }),
                            h('span', { text: 'Their Charm ' + herCharm })),
                        h('div', { class: 'mp-power__relation is-' + relation.key, text: relation.text }));
                })(),
                h('div', { class: 'mp-sp__tags' }, (person.tags || []).slice(0, 10).map(tag => h('span', { class: 'mp-sp__tag', text: tag }))),
                h('div', { class: 'mp-sp__bio', text: person.bio }),
                person.appearance ? h('div', { class: 'mp-sp__bio', text: 'Appearance: ' + person.appearance }) : null,
                person.background ? h('div', { class: 'mp-sp__bio', text: 'Background: ' + person.background }) : null,
                person.boundaries ? h('div', { class: 'mp-sp__bio', text: 'Boundaries: ' + person.boundaries }) : null,
                person.opening ? h('div', { class: 'mp-sp__opening' },
                    h('span', { class: 'mp-sp__opening-label', text: 'First Message' }),
                    h('span', { text: '「' + person.opening + '」' }),
                ) : null,
                h('div', { class: 'mp-sp__actions' },
                    h('button', { type: 'button', class: 'mp-sp__skip', onclick: () => { index += 1; render(); } }, icon('close'), 'Skip'),
                    h('button', { type: 'button', class: 'mp-sp__like', onclick: () => like(person) }, icon('heart'), 'Like'),
                ),
            ),
        );
    }

    async function search() {
        busy = true;
        const description = document.querySelector('#mp_sp_desc')?.value?.trim() || '';
        const data = getData();
        data.spark = data.spark || { candidates: [], matches: [] };
        data.spark.description = description;
        saveNow('data');
        render();
        try {
            const candidates = await findMatches({ description, vibes });
            data.spark.candidates = candidates;
            index = 0;
            saveNow('data');
            const src = sparkDebug.source === 'ai' ? 'AI' : 'Fallback';
            toast('Found ' + candidates.length + ' matches (' + src + ')' + (sparkDebug.error ? ' · ' + sparkDebug.error.slice(0, 40) : ''), 4000);
        } catch (error) {
            toast('No matches found, try again', 3000);
        } finally {
            busy = false;
            render();
        }
    }

    function like(person) {
        const data = getData();
        const matches = data.spark?.matches || [];
        if (matches.some(match => match.name === person.name)) {
            toast('Already matched');
            return;
        }
        if (matches.length >= MAX_DATES) {
            toast('Max ' + MAX_DATES + ' active dates; end one first', 3200);
            return;
        }
        upsertPerson({
            name: person.name,
            role: person.job || '',
            relation: 'Met on Spark',
            desc: person.bio || '',
            style: 'Style: ' + (person.tags || []).join(', '),
        });
        const thread = ensureThread([person.name], { note: 'Met on Spark. ' + (person.tags || []).join(', ') });
        if (thread && person.opening) {
            appendMessages(thread.id, [{ from: 'them', sender: person.name, type: 'text', text: person.opening }], { unread: true });
        }
        data.spark.matches = [...matches, {
            id: 'm' + Date.now().toString(36),
            name: person.name,
            stage: STAGES[0],
            difficulty: difficultyOf(person).score,
            dates: [],
            ts: Date.now(),
        }];
        saveNow('data');
        toast('It\'s a match! Say hi in Chat');
        tab = 'dates';
        render();
    }

    /* ------------------------------ 约会 ------------------------------ */

    function renderDates() {
        const matches = getData().spark?.matches || [];
        if (!matches.length) {
            body.appendChild(h('div', { class: 'mp-sp__empty' },
                h('div', { class: 'mp-sp__empty-icon' }, icon('heart')),
                h('div', { class: 'mp-sp__empty-title', text: 'No active dates yet' }),
                h('div', { class: 'mp-sp__empty-text', text: 'Find someone to meet in Discover.' }),
                h('button', { class: 'mp-btn primary', type: 'button', text: 'Discover', onclick: () => { tab = 'discover'; render(); } }),
            ));
            return;
        }

        body.appendChild(h('div', { class: 'mp-sp__limit', text: 'Active ' + matches.length + ' / ' + MAX_DATES + ' (max ' + MAX_DATES + ')' }));
        for (const match of matches) {
            const last = match.dates?.[match.dates.length - 1];
            body.appendChild(h('div', { class: 'mp-sp__match' },
                avatar({ name: match.name, size: 46, cls: 'mp-sp__match-avatar' }),
                h('div', { class: 'mp-sp__match-main' },
                    h('div', { class: 'mp-sp__match-top' },
                        h('span', { class: 'mp-sp__match-name', text: match.name }),
                        h('span', { class: 'mp-sp__stage', text: match.stage }),
                        Number.isFinite(Number(match.difficulty))
                            ? h('span', { class: 'mp-sp__matchdiff is-' + difficultyOf(match).key, text: difficultyOf(match).label })
                            : null,
                    ),
                    h('div', { class: 'mp-sp__match-sub', text: last ? 'Last: ' + last.title : 'Haven\'t met yet' }),
                ),
                h('div', { class: 'mp-sp__match-actions' },
                    h('button', { type: 'button', class: 'mp-sp__mini', onclick: () => openChat(match) }, icon('message'), 'Chat'),
                    h('button', { type: 'button', class: 'mp-sp__mini accent', onclick: () => date(match) }, icon('sparkle'), 'Date'),
                    h('button', { type: 'button', class: 'mp-sp__mini ghost', onclick: () => endMatch(match) }, icon('close')),
                ),
            ));
        }
    }

    function openChat(match) {
        const thread = findThreadByMember(match.name);
        if (thread) nav.go('chat', { threadId: thread.id });
        else {
            const created = ensureThread([match.name], { note: 'Met on Spark' });
            if (created) nav.go('chat', { threadId: created.id });
        }
    }

    function findThreadByMember(name) {
        return getData().threads.find(thread => thread.members.includes(name)) || null;
    }

    async function date(match) {
        const data = getData();
        const place = data.meta?.city || 'Old Town';
        const person = findPerson(match.name) || {};
        const input = h('textarea', {
            class: 'mp-input', rows: '4',
            placeholder: 'What do you want to say or do with ' + match.name + '?',
            text: 'I invited ' + match.name + ' out today in ' + place + '.',
        });
        const s = sheet({
            title: 'Date with ' + match.name,
            content: h('div', { class: 'mp-field-list' },
                h('div', { class: 'mp-sp__hint', text: 'This will be sent to the SillyTavern chat as your action for the AI to continue.' }),
                input,
            ),
            actions: h('button', {
                class: 'mp-btn primary small', type: 'button', text: 'Send & Start Date',
                onclick: () => {
                    const own = input.value.trim();
                    if (!own) { toast('Write your message first'); return; }
                    const target = (data.spark.matches || []).find(item => item.id === match.id);
                    if (target) {
                        target.dates = [...(target.dates || []), { id: 'd' + Date.now().toString(36), title: 'A date with ' + match.name, text: own, ts: Date.now() }];
                        const step = Math.min(STAGES.length - 1, Math.floor(target.dates.length / 2) + (target.dates.length >= 1 ? 1 : 0));
                        target.stage = STAGES[Math.min(step, STAGES.length - 1)];
                        saveNow('data');
                    }
                    const profile = [
                        '[Date Partner]',
                        match.name + (person.role ? '，' + person.role : '') + '。',
                        person.desc || '',
                        person.relation ? 'Relationship: ' + person.relation + '.' : '',
                        person.style ? 'Speaking style: ' + person.style + '.' : '',
                        'Reflect their personality, role, and speaking style naturally during this date.',
                    ].filter(Boolean).join('\n');
                    setOneShot(profile);
                    let off = null;
                    try {
                        off = subscribe('GENERATION_ENDED', () => { setOneShot(''); off?.(); });
                    } catch { /* ignore */ }
                    s.close();
                    nav.close?.();
                    const ok = sendAsUserAndGenerate(own);
                    toast(ok ? 'Sent! Generating response…' : 'Could not send to SillyTavern chat', 3200);
                },
            }),
        });
    }

    async function endMatch(match) {
        if (!(await confirmSheet('End dating "' + match.name + '"? Chat history will be kept.', { ok: 'End', danger: true }))) return;
        const data = getData();
        data.spark.matches = (data.spark.matches || []).filter(item => item.id !== match.id);
        saveNow('data');
        render();
    }

    render();
    return { refresh: render };
}