/** Heart: character relationships, intimacy preferences, outfits, and boundaries. */
import { h, icon, avatar, sheet, toast } from '../render.js';
import { getCast, getFeed, setFeed, getData, saveNow, getSelfProfile, saveSelfProfile } from '../store.js';
import { generateText, importantStoryContext, memoryContext, currentCharacter, personaDescription, userName } from '../st.js';
import { extractJson } from '../prompts.js';
import { difficultyOf, sortByDifficulty, canTake } from '../difficulty.js';
import { powerOf, statsOf, charmOf, POWER_DIMS } from '../power.js';

const STAGES = ['Stranger', 'Acquainted', 'Interested', 'Flirting', 'Lovers', 'Partners'];

function seedFor(person, index) {
    const text = [person.name, person.role, person.relation, person.desc, person.style].join('|');
    let hash = 0;
    for (const ch of text) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    const stage = STAGES[Math.min(STAGES.length - 1, 1 + (hash % 4))];
    const likes = ['Hugs', 'Kisses', 'Deep Kisses', 'Holding Hands', 'Leaning In', 'Head Pats', 'Whispers', 'Light Bites', 'Caresses', 'Cuddling'];
    const sensitive = ['Behind Ear', 'Neck', 'Collarbone', 'Chest', 'Waist', 'Lower Belly', 'Inner Thigh', 'Intimate Area', 'Back', 'Knees'];
    return {
        name: person.name,
        // 身份要带上：攻略难度靠「皇女 / 千金 / 世家」这类词判定特殊档
        role: person.role || '',
        relation: person.relation || '',
        stage,
        affection: 35 + (hash % 60),
        summary: person.desc || person.relation || 'Someone you know in this world.',
        likes: ['Interested', 'Flirting', 'Lovers', 'Partners'].includes(stage)
            ? ['Deep Kisses', 'Caresses', likes[hash % likes.length], likes[(hash + 2) % likes.length]]
            : [likes[hash % likes.length], likes[(hash + 2) % likes.length], likes[(hash + 4) % likes.length]],
        sensitive: ['Interested', 'Flirting', 'Lovers', 'Partners'].includes(stage)
            ? ['Intimate Area', 'Inner Thigh', sensitive[hash % sensitive.length], sensitive[(hash + 3) % sensitive.length]]
            : [sensitive[hash % sensitive.length], sensitive[(hash + 3) % sensitive.length], sensitive[(hash + 6) % sensitive.length]],
        outfit: {
            // 角色卡里写过的衣着优先，别再随机生成一套跟卡面不符的
            top: (() => {
                const text = String(person.desc || '') + ' ' + String(person.role || '') + ' ' + String(person.style || '');
                const hit = text.match(/穿(?:着|了)?([^，。；、\n]{2,14})/);
                return hit ? hit[1].trim() : ['Old Jacket', 'Knit Sweater', 'Dark Shirt', 'Long Coat'][hash % 4];
            })(),
            bottom: ['Dark Trousers', 'Midi Skirt', 'Jeans', 'Cargo Pants'][(hash >> 1) % 4],
            underwearTop: ['White Cotton Bra', 'Black Seamless Bra', 'Grey Sports Bra'][(hash >> 2) % 3],
            underwearBottom: ['White Cotton Briefs', 'Black Seamless Briefs', 'Grey Boxers'][(hash >> 3) % 3],
            stockings: ['None', 'Black Tights', 'Dark Grey Socks', 'White Crew Socks'][(hash >> 4) % 4],
            shoes: ['Worn Leather Boots', 'White Sneakers', 'Black Loafers', 'Canvas Shoes'][(hash >> 5) % 4],
            accessories: ['None', 'Thin Necklace', 'Vintage Watch', 'Stud Earrings'][(hash >> 6) % 4],
        },
        style: ['Clean & simple', 'Cool-toned', 'Comfy & casual', 'Worn but well-fitted'][(hash >> 2) % 4],
        custom: [],
        boundaries: ['Dislikes sudden touching', 'No PDA'],
    };
}

export function mountHeart(host, { nav }) {
    const body = h('div', { class: 'mp-heart__body' });
    const el = h('div', { class: 'mp-heart' },
        h('div', { class: 'mp-nav' },
            h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'Back', onclick: () => nav.home() }, icon('back')),
            h('div', { class: 'mp-nav__title' }, 'Heart', h('small', { text: 'HEART' })),
            h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'Refresh', onclick: () => refresh() }, icon('refresh')),
        ),
        body,
    );
    host.appendChild(el);
    let selected = 0;
    let busy = false;
    let selfMode = false;
    let pickerDragAt = 0;

    const OUTFIT_FIELDS = [
        ['top', 'Top'], ['bottom', 'Bottom'], ['underwearTop', 'Underwear (Top)'],
        ['underwearBottom', 'Underwear (Bottom)'], ['stockings', 'Hosiery'], ['shoes', 'Shoes'], ['accessories', 'Accessories'],
    ];

    function normalizeOutfit(outfit, fallback) {
        if (outfit && typeof outfit === 'object') {
            const merged = {};
            for (const [key] of OUTFIT_FIELDS) merged[key] = String(outfit[key] || fallback.outfit[key] || '').slice(0, 40);
            return merged;
        }
        if (typeof outfit === 'string' && outfit.trim()) {
            return { ...fallback.outfit, top: outfit.trim().slice(0, 40) };
        }
        return { ...fallback.outfit };
    }

    function load() {
        const cached = getFeed('heart')?.items;
        const cast = getCast();
        return cast.map((person, i) => {
            const seed = seedFor(person, i);
            const item = cached?.find(entry => entry.name === person.name);
            if (!item) return seed;
            return { ...seed, ...item, outfit: normalizeOutfit(item.outfit, seed), custom: Array.isArray(item.custom) ? item.custom : [] };
        });
    }

    function render() {
        // 攻略难度从高到低排，难搞的排前面
        const people = sortByDifficulty(load());
        body.innerHTML = '';
        if (!people.length) {
            body.appendChild(h('div', { class: 'mp-empty' },
                h('div', { class: 'mp-empty__icon' }, icon('heart')),
                h('div', { class: 'mp-empty__title', text: 'No one in Heart yet' }),
                h('div', { class: 'mp-empty__text', text: 'Go to Contacts and tap Find People first.' }),
                h('button', { class: 'mp-btn primary', type: 'button', text: 'Go to Contacts', onclick: () => nav.go('contacts') }),
            ));
            return;
        }
        if (selected >= people.length) selected = 0;
        const picker = h('div', { class: 'mp-heart__picker' });
        picker.appendChild(h('button', {
            type: 'button', class: 'mp-heart__pick' + (selfMode ? ' on' : ''),
            onclick: () => { if (Date.now() - pickerDragAt < 300) return; selfMode = true; render(); },
        }, avatar({ name: userName() || 'Me', size: 42 }), h('span', { text: 'Me' })));
        people.forEach((person, index) => {
            const diff = difficultyOf(person);
            picker.appendChild(h('button', {
                type: 'button', class: 'mp-heart__pick' + (!selfMode && index === selected ? ' on' : ''),
                onclick: () => { if (Date.now() - pickerDragAt < 300) return; selected = index; selfMode = false; render(); },
            }, avatar({ name: person.name, size: 42 }), h('span', { text: person.name }),
                h('span', { class: 'mp-heart__pickdiff is-' + diff.key, title: 'Difficulty ' + diff.score + ' / 100' + (diff.special ? ' (' + diff.special + ')' : ''), text: diff.label })));
        });
        enablePickerDrag(picker);
        body.appendChild(picker);

        if (selfMode) {
            renderSelf();
            return;
        }

        const person = people[selected];
        const pct = Math.max(0, Math.min(100, Number(person.affection) || 0));
        const diff = difficultyOf(person);
        body.appendChild(h('div', { class: 'mp-heart__card' },
            h('div', { class: 'mp-heart__top' },
                avatar({ name: person.name, size: 56 }),
                h('div', { class: 'mp-heart__id' },
                    h('div', { class: 'mp-heart__name' }, person.name,
                        h('span', { class: 'mp-heart__stage', text: person.stage || 'Acquainted' }),
                        h('span', {
                            class: 'mp-heart__diff is-' + diff.key,
                            title: 'Difficulty ' + diff.score + ' / 100',
                            text: 'Difficulty · ' + diff.label + (diff.special ? ' · ' + diff.special : '') + ' ' + diff.score,
                        })),
                    h('div', { class: 'mp-heart__summary', text: person.summary || '' }),
                ),
            ),
            h('div', { class: 'mp-heart__meter' },
                h('div', { class: 'mp-heart__meterhead' }, h('span', { text: 'Affection' }), h('b', { text: pct + '%' })),
                h('div', { class: 'mp-heart__bar' }, h('i', { style: { width: pct + '%' } })),
            ),
        ));

        body.appendChild(powerBlock(powerOf(person), { title: 'Power' }));
        body.appendChild(h('div', { class: 'mp-heart__meter' },
            h('div', { class: 'mp-heart__meterhead' }, h('span', { text: 'Charm' }), h('b', { text: String(charmOf(person)) })),
            h('div', { class: 'mp-heart__bar' }, h('i', { style: { width: Math.min(100, charmOf(person)) + '%' } })),
        ));
        body.appendChild(verdictLine(person));

        body.appendChild(section('Likes & Approach', (person.likes || []).map(item => chip(item, 'heart'))));
        body.appendChild(section('Sensitive Spots', (person.sensitive || []).map(item => chip(item, 'sparkle'))));
        const wearRows = OUTFIT_FIELDS
            .filter(([key]) => person.outfit?.[key])
            .map(([key, label]) => h('div', { class: 'mp-heart__wear' },
                h('span', { class: 'mp-heart__wearlabel', text: label }),
                h('b', { text: person.outfit[key] }),
            ));
        wearRows.push(h('div', { class: 'mp-heart__wear is-style' }, icon('star'), h('div', {}, h('b', { text: person.style || 'Not noted yet' }), h('span', { text: 'Preferred Style' }))));
        body.appendChild(section('Today\'s Outfit', wearRows, true));
        const custom = Array.isArray(person.custom) ? person.custom : [];
        const customChips = custom.map(tag => h('span', { class: 'mp-heart__chip is-custom' },
            tag,
            h('button', { type: 'button', class: 'mp-heart__chipdel', 'aria-label': 'Delete', onclick: event => { event.stopPropagation(); removeCustom(people, person, tag); } }, '×'),
        ));
        customChips.push(h('button', { type: 'button', class: 'mp-heart__chip is-add', onclick: () => addCustom(people, person) }, '+ Custom'));
        body.appendChild(section('Custom Tags', customChips));
        if (person.boundaries?.length) body.appendChild(section('Boundaries', person.boundaries.map(item => chip(item, 'lock'))));
        body.appendChild(h('div', { class: 'mp-heart__note', text: 'All characters are adults; this only tracks consensual preferences.' }));
    }

    /** 攻略力：总分 + 四项条。自己的那张卡多一个「作弊」按钮。 */
    function powerBlock(power, { title = 'Power', actions = null } = {}) {
        return h('div', { class: 'mp-heart__power' },
            h('div', { class: 'mp-power__head' },
                h('span', { class: 'mp-power__title', text: title }),
                h('b', { class: 'mp-power__score', text: String(power.score) }),
                h('span', { class: 'mp-power__grade', text: power.grade }),
                power.cheated ? h('span', { class: 'mp-power__cheat', text: 'Boosted' }) : null,
                actions,
            ),
            h('div', { class: 'mp-power__rows' }, ...power.rows.map(row => h('div', { class: 'mp-power__row' },
                h('span', { class: 'mp-power__label', text: row.label }),
                h('div', { class: 'mp-power__bar' }, h('i', { style: { width: row.value + '%' } })),
                h('span', { class: 'mp-power__val', text: String(row.value) }),
            ))),
        );
    }

    /** 我自己的攻略力总分（含作弊值）。 */
    function myPowerScore() {
        const me = selfProfile();
        return powerOf({ name: userName() || 'Me', desc: me.personality || '', power: me.power }).score;
    }

    /** 我的攻略力够不够拿下 TA。 */
    function verdictLine(person) {
        const verdict = canTake(myPowerScore(), person);
        return h('div', { class: 'mp-power__verdict' + (verdict.ok ? ' is-ok' : ' is-short') },
            h('span', { class: 'mp-power__mine', text: 'My Power ' + verdict.mine }),
            h('b', { text: verdict.ok ? 'Reachable' : 'Need +' + verdict.gap }),
            h('span', { class: 'mp-power__need', text: 'Required ' + verdict.need }),
        );
    }

    function section(title, children, plain = false) {
        return h('div', { class: 'mp-heart__section' },
            h('div', { class: 'mp-heart__label', text: title }),
            h('div', { class: plain ? 'mp-heart__list' : 'mp-heart__chips' }, ...children),
        );
    }

    function chip(text, iconName) {
        return h('span', { class: 'mp-heart__chip' + (iconName === 'lock' ? ' is-boundary' : '') }, icon(iconName), text);
    }

    function selfProfile() {
        // 全局的：换聊天、换角色卡都不会清空（作弊值也在这里面）
        const me = getSelfProfile();
        if (!me.personality) me.personality = personaDescription().trim().slice(0, 300);
        return me;
    }

    function enablePickerDrag(el) {
        let drag = null;
        el.addEventListener('pointerdown', event => {
            drag = { id: event.pointerId, x: event.clientX, left: el.scrollLeft, moved: false };
            el.setPointerCapture?.(event.pointerId);
        });
        el.addEventListener('pointermove', event => {
            if (!drag || event.pointerId !== drag.id) return;
            const dx = event.clientX - drag.x;
            if (!drag.moved && Math.abs(dx) < 4) return;
            drag.moved = true;
            el.scrollLeft = drag.left - dx;
            event.preventDefault();
        });
        const end = () => {
            if (!drag) return;
            if (drag.moved) pickerDragAt = Date.now();
            drag = null;
        };
        el.addEventListener('pointerup', end);
        el.addEventListener('pointercancel', end);
    }

    function renderSelf() {
        const me = selfProfile();
        const edit = h('button', { type: 'button', class: 'mp-heart__edit', onclick: () => editSelf() }, icon('edit'), 'Edit');
        body.appendChild(h('div', { class: 'mp-heart__card' },
            h('div', { class: 'mp-heart__top' },
                avatar({ name: userName() || 'Me', size: 56 }),
                h('div', { class: 'mp-heart__id' },
                    h('div', { class: 'mp-heart__name' }, userName() || 'Me', h('span', { class: 'mp-heart__stage', text: 'Myself' })),
                    h('div', { class: 'mp-heart__summary', text: me.personality || 'Write about yourself in your SillyTavern persona.' }),
                ),
            ),
            h('div', { class: 'mp-heart__selfedit' }, edit),
        ));
        body.appendChild(powerBlock(powerOf({ name: userName() || 'Me', desc: me.personality || '', power: me.power }), {
            title: 'My Power',
            actions: h('button', { type: 'button', class: 'mp-heart__cheat', onclick: () => cheatSelf() }, 'Boost'),
        }));
        const myCharm = charmOf({ name: userName() || 'Me', power: me.power });
        body.appendChild(h('div', { class: 'mp-heart__meter' },
            h('div', { class: 'mp-heart__meterhead' }, h('span', { text: 'My Charm' }), h('b', { text: String(myCharm) })),
            h('div', { class: 'mp-heart__bar' }, h('i', { style: { width: Math.min(100, myCharm) + '%' } })),
        ));
        const lines = [
            ['Looks', me.appearance],
            ['Personality', me.personality],
            ['Body', me.body],
            ['Background', me.family],
        ].filter(([, value]) => value);
        for (const [label, value] of lines) {
            body.appendChild(h('div', { class: 'mp-heart__selfrow' }, h('span', { text: label }), h('div', { text: value })));
        }
        for (const [label, list] of [['Likes', me.likes], ['Dislikes', me.dislikes], ['Custom', me.custom]]) {
            if (!Array.isArray(list) || !list.length) continue;
            body.appendChild(section(label, list.map(item => chip(item, label === 'Dislikes' ? 'lock' : 'heart'))));
        }
        if (!lines.length && !me.likes?.length) {
            body.appendChild(h('div', { class: 'mp-st-hint', text: 'Tap Edit to set your appearance, personality, body, background, and preferences.' }));
        }
        body.appendChild(h('div', { class: 'mp-heart__note', text: 'Used only for AI reference; not written directly into the story.' }));
    }

    /** 作弊：直接改自己的四项，存进 heartSelf.power。 */
    function cheatSelf() {
        const me = selfProfile();
        const seedPerson = { name: userName() || 'Me', desc: me.personality || '', power: me.power };
        const current = statsOf(seedPerson);
        const inputs = {};
        // 不封顶：想填 9999 就 9999
        const rows = POWER_DIMS.map(dim => {
            const input = h('input', {
                class: 'mp-input mp-power__num', type: 'number', inputmode: 'numeric',
                min: '1', max: '9999', step: '10', value: String(current[dim.key]),
            });
            inputs[dim.key] = input;
            return h('div', { class: 'mp-power__edit' }, h('label', { text: dim.label }), input);
        });
        const charmInput = h('input', {
            class: 'mp-input mp-power__num', type: 'number', inputmode: 'numeric',
            min: '1', max: '9999', step: '10',
            value: String(charmOf({ name: userName() || 'Me', power: me.power })),
        });
        rows.push(h('div', { class: 'mp-power__edit' }, h('label', { text: 'Charm' }), charmInput));
        const fill = amount => {
            for (const dim of POWER_DIMS) inputs[dim.key].value = String(amount);
            charmInput.value = String(amount);
        };
        const dialog = sheet({
            title: 'Boost My Stats',
            content: h('div', { class: 'mp-field-list' },
                h('div', { class: 'mp-power__edits' }, ...rows),
                h('div', { class: 'mp-power__quick' },
                    [100, 999, 9999].map(amount => h('button', {
                        class: 'mp-chip', type: 'button', text: String(amount), onclick: () => fill(amount),
                    }))),
                h('div', { class: 'mp-power__acts' },
                    h('button', { class: 'mp-btn ghost small', type: 'button', text: 'Max All (9999)', onclick: () => fill(9999) }),
                    h('button', { class: 'mp-btn ghost small', type: 'button', text: 'Reset', onclick: () => {
                        const self = selfProfile();
                        delete self.power;
                        saveSelfProfile(self);
                        dialog.close();
                        render();
                    } }),
                    h('button', { class: 'mp-btn primary small', type: 'button', text: 'Save', onclick: () => {
                        const self = selfProfile();
                        self.power = {};
                        for (const dim of POWER_DIMS) {
                            const raw = Math.round(Number(inputs[dim.key].value) || 1);
                            self.power[dim.key] = Math.max(1, Math.min(9999, raw));
                        }
                        self.power.charm = Math.max(1, Math.min(9999, Math.round(Number(charmInput.value) || 1)));
                        saveSelfProfile(self);
                        dialog.close();
                        toast('Stats updated');
                        render();
                    } }),
                ),
                h('div', { class: 'mp-st-hint', text: 'Enter any numbers (even 9999). When your Power exceeds a character\'s difficulty, they become reachable. Display-only.' }),
            ),
        });
        return dialog;
    }

    function editSelf() {
        const me = selfProfile();
        const appearance = h('input', { class: 'mp-input', type: 'text', value: me.appearance || '', placeholder: 'e.g., sharp features, warm smile' });
        const personality = h('textarea', { class: 'mp-input', rows: '3', placeholder: 'Personality, speaking style' });
        personality.value = me.personality || '';
        const bodyText = h('textarea', { class: 'mp-input', rows: '2', placeholder: 'Height, build, notable traits' });
        bodyText.value = me.body || '';
        const family = h('input', { class: 'mp-input', type: 'text', value: me.family || '', placeholder: 'Background, residence, occupation' });
        const likes = h('input', { class: 'mp-input', type: 'text', value: (me.likes || []).join('、'), placeholder: 'Separate with commas' });
        const dislikes = h('input', { class: 'mp-input', type: 'text', value: (me.dislikes || []).join('、'), placeholder: 'Separate with commas' });
        const custom = h('input', { class: 'mp-input', type: 'text', value: (me.custom || []).join('、'), placeholder: 'Custom tags' });
        const split = value => String(value || '').split(/[、,，\s]+/).map(item => item.trim()).filter(Boolean).slice(0, 12);
        const dialog = sheet({
            title: 'Edit My Profile',
            content: h('div', { class: 'mp-field-list' },
                h('div', {}, h('label', { text: 'Looks' }), appearance),
                h('div', {}, h('label', { text: 'Personality' }), personality),
                h('div', {}, h('label', { text: 'Body' }), bodyText),
                h('div', {}, h('label', { text: 'Background' }), family),
                h('div', {}, h('label', { text: 'Likes' }), likes),
                h('div', {}, h('label', { text: 'Dislikes' }), dislikes),
                h('div', {}, h('label', { text: 'Custom' }), custom),
            ),
            actions: h('button', {
                class: 'mp-btn primary small', type: 'button', text: 'Save',
                onclick: () => {
                    saveSelfProfile({
                        ...me,
                        appearance: appearance.value.trim().slice(0, 80),
                        personality: personality.value.trim().slice(0, 300),
                        body: bodyText.value.trim().slice(0, 200),
                        family: family.value.trim().slice(0, 120),
                        likes: split(likes.value), dislikes: split(dislikes.value), custom: split(custom.value),
                        power: me.power,   // 作弊出来的攻略力别被编辑资料冲掉
                    });
                    dialog.close();
                    render();
                },
            }),
        });
    }

    function persistProfiles(people) {
        setFeed('heart', people.map(person => ({ ...person })));
    }

    function addCustom(people, person) {
        const input = h('input', { class: 'mp-input', type: 'text', placeholder: 'e.g., ticklish / likes praise / collarbone' });
        const dialog = sheet({
            title: 'Add Custom Tag',
            content: h('div', { class: 'mp-field-list' }, input),
            actions: h('button', {
                class: 'mp-btn primary small', type: 'button', text: 'Add',
                onclick: () => {
                    const value = input.value.trim();
                    if (!value) return;
                    person.custom = [...new Set([...(person.custom || []), value.slice(0, 20)])];
                    persistProfiles(people);
                    dialog.close();
                    render();
                },
            }),
        });
    }

    function removeCustom(people, person, tag) {
        person.custom = (person.custom || []).filter(item => item !== tag);
        persistProfiles(people);
        render();
    }

    async function refresh() {
        if (busy) return;
        const cast = getCast();
        if (!cast.length) { toast('No contacts yet'); return; }
        busy = true;
        toast('Updating Heart data…');
        try {
            const memory = memoryContext(12).map(item => String(item.text || '').slice(0, 600)).filter(Boolean).join('\n');
            const story = importantStoryContext(80, 420).map(line => (line.isUser ? userName() : line.name) + '：' + line.text).join('\n');
            const list = cast.map(person => '- ' + person.name + '：' + [person.role, person.relation, person.desc].filter(Boolean).join(' / ')).join('\n');
            const raw = await generateText({
                system: 'Organize the relationships and intimacy preferences between main characters and the user. Output JSON only; tasteful, non-explicit.',
                prompt: (memory ? 'Memory / Summary:\n' + memory + '\n\n' : '') + 'Current story:\n' + story + '\n\nCharacters:\n' + list +
                    '\n\nOutput JSON only in English: {"people":[{"name":"Name","stage":"Stranger/Acquainted/Interested/Flirting/Lovers/Partners","affection":0-100,"summary":"One-sentence relationship summary","likes":["Hugs","Kisses","Holding Hands"],"sensitive":["Behind Ear","Neck"],"outfit":"Current outfit","style":"Preferred style","boundaries":["Dislikes"]}]}',
                length: 1800,
                json: true,
            });
            const json = extractJson(raw);
            const people = Array.isArray(json?.people) ? json.people : [];
            if (!people.length) throw new Error('Could not parse any characters');
            const previous = getFeed('heart')?.items || [];
            setFeed('heart', people.map(item => ({
                name: String(item.name || '').slice(0, 30),
                stage: String(item.stage || 'Acquainted').slice(0, 16),
                affection: Math.max(0, Math.min(100, Number(item.affection) || 50)),
                summary: String(item.summary || '').slice(0, 120),
                likes: (Array.isArray(item.likes) ? item.likes : []).slice(0, 8).map(x => String(x).slice(0, 12)),
                sensitive: (Array.isArray(item.sensitive) ? item.sensitive : []).slice(0, 8).map(x => String(x).slice(0, 12)),
                outfit: (item.outfit && typeof item.outfit === 'object') ? {
                    top: String(item.outfit.top || '').slice(0, 40),
                    bottom: String(item.outfit.bottom || '').slice(0, 40),
                    underwearTop: String(item.outfit.underwearTop || '').slice(0, 40),
                    underwearBottom: String(item.outfit.underwearBottom || '').slice(0, 40),
                    stockings: String(item.outfit.stockings || '').slice(0, 40),
                    shoes: String(item.outfit.shoes || '').slice(0, 40),
                    accessories: String(item.outfit.accessories || '').slice(0, 40),
                } : { top: String(item.outfit || '').slice(0, 40) },
                style: String(item.style || '').slice(0, 40),
                boundaries: (Array.isArray(item.boundaries) ? item.boundaries : []).slice(0, 4).map(x => String(x).slice(0, 30)),
                custom: previous.find(old => old.name === item.name)?.custom || [],
            })).filter(item => item.name));
            render();
            toast('Heart updated');
        } catch (error) {
            toast(error?.message || 'Failed to update', 3000);
        } finally {
            busy = false;
        }
    }

    render();
    return { refresh: render };
}