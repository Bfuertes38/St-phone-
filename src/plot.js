/**
 * 启程：给不知道剧情怎么往下走的人，摇一个可以立刻写下去的推进。
 */
export const TONES = [
    {
        id: 'intense', name: 'Intense', color: '#ff5a5f', icon: 'flame',
        desc: 'Confrontation: interrogation, conflict, danger, confession',
        hint: 'Force someone to make a choice right now. Tension and pressure without mindless melodrama.',
    },
    {
        id: 'dream', name: 'Dreamlike', color: '#a98bf0', icon: 'sparkle',
        desc: 'Surreal moment: dreams, illusions, lights in the rain',
        hint: 'Add a touch of unreality: slipped time, dreams, recurring motifs, unspoken feelings.',
    },
    {
        id: 'plain', name: 'Slice of Life', color: '#e8a33c', icon: 'notes',
        desc: 'Everyday moments: a meal, a walk, a passing remark',
        hint: 'Focus on small daily details: food, weather, small gestures, things left unsaid.',
    },
    {
        id: 'normal', name: 'Steady', color: '#5aa7f5', icon: 'compass',
        desc: 'Smooth progression: a new message, a new place',
        hint: 'Move the story forward naturally: a new invite, a clue, or a request needing an answer.',
    },
    {
        id: 'shura', name: 'Love Triangle', color: '#ff4d8d', icon: 'heart',
        desc: 'Rivals collide in one room, nobody backing down',
        hint: 'Put multiple love interests in the same room: polite on the surface, sharp tension underneath.',
    },
    {
        id: 'yuri', name: 'GL / Tender', color: '#ff8fc7', icon: 'sparkle',
        desc: 'Quiet closeness, hesitation, and butterflies between women',
        hint: 'Focus on subtle chemistry: lingering glances, proximity, and delicate tension.',
    },
    {
        id: 'mystery', name: 'Mystery', color: '#7c8cff', icon: 'search',
        desc: 'Something unexplained: clues, discrepancies, secrets',
        hint: 'Drop an odd detail or contradiction that begs to be investigated.',
    },
    {
        id: 'scheme', name: 'Intrigue', color: '#4fbf9f', icon: 'users',
        desc: 'Backroom deals: leverage, trades, shifting alliances',
        hint: 'Turn the scene into a negotiation: conditions, testing boundaries, half-spoken truths.',
    },
];

export function toneOf(id) {
    return TONES.find(tone => tone.id === id) || TONES[3];
}

const TWISTS = ['A misdialed call', 'Sudden weather shift', 'An unexpected stranger', 'An old keepsake', 'A slip of the tongue', 'Power outage', 'A late arrival', 'An unsent letter'];

export function plotSystemPrompt({ world, people, user }) {
    return [
        'You are helping an interactive story writer brainstorm what happens next.',
        'World: ' + (world || 'An ordinary city'),
        people.length ? 'People possibly present: ' + people.join(', ') : '',
        'User plays as: ' + user,
        'Give one immediately usable plot hook—do not write a full chapter or decide for the user.',
        'Output JSON:',
        '{"title":"One-line title","scene":"2-3 sentences setting where and what happens","hook":"A hook or question for the user","twist":"An unexpected element","options":["Choice 1","Choice 2","Choice 3"]}',
    ].filter(Boolean).join('\n');
}

export function plotUserPrompt({ tone, story, recent }) {
    const t = toneOf(tone);
    const lines = [];
    const storyText = (story || []).map(line => (line.isUser ? 'User' : line.name) + ': ' + line.text).join('\n');
    if (storyText) lines.push('Recent story:\n' + storyText);
    if (recent?.title) lines.push('Previous prompt was "' + recent.title + '"; pick a different direction.');
    lines.push('Desired direction: ' + t.name + '. ' + t.hint);
    lines.push('Be specific enough to drop straight into the story.');
    return lines.join('\n');
}

export function plotFallback({ tone, world, people, story }) {
    const t = toneOf(tone);
    const who = people[0] || 'Someone';
    const other = people[1] || who;
    const place = world || 'this city';
    const last = (story || [])[story.length - 1];
    const lastText = last ? (last.isUser ? 'You' : last.name) + ' just said: "' + String(last.text).slice(0, 40) + '"' : '';
    const twist = TWISTS[Math.floor(Math.random() * TWISTS.length)];

    const packs = {
        intense: {
            title: who + ' puts it on the table',
            scene: 'At the entrance of ' + place + '. ' + who + ' doesn\'t dodge the subject like usual—standing right in front of you, asking a question you can\'t brush off.' + (lastText ? ' The words "' + lastText.slice(0, 30) + '" still hang in the air.' : ''),
            hook: 'Tell the truth, or walk away right now.',
            options: ['Say the whole truth, even if it stings', 'Turn the question back on them', 'Say nothing and pull them away from here'],
        },
        dream: {
            title: 'The same night happens again',
            scene: 'You step into ' + place + ' and find the exact scene replaying: the same lights, the same snow, the same faces. Only ' + who + ' meets your eyes, as if they know which loop this is.',
            hook: 'Are you going to do something different this time?',
            options: ['Play along and see where it leads', 'Grab ' + who + ' and ask if they remember last time', 'Walk out and head to ' + other + '\'s place'],
        },
        plain: {
            title: 'An unfinished meal',
            scene: 'Half a bowl of soup sits on the table. ' + who + ' blows gently on the steam and mentions something small—how the trees at the corner were trimmed today.' + (lastText ? ' ' + lastText.slice(0, 24) + ' can wait a moment.' : ''),
            hook: 'An ordinary remark might be the one thing worth catching today.',
            options: ['Keep talking about small things', 'Ask why they brought that up', 'Get up to pay and leave it hanging'],
        },
        normal: {
            title: 'A new message',
            scene: 'Your phone lights up. ' + other + ' sent a short text—somewhere they want to take you tonight. ' + who + ' glances at your screen beside you and says nothing.',
            hook: 'Who are you saying yes to?',
            options: ['Reply to ' + other + ': see you tonight', 'Put the phone face down and watch ' + who + '\'s reaction', 'Ask where it is before deciding'],
        },
        shura: {
            title: 'Both of them in the same room',
            scene: 'The living room in ' + place + '. Both ' + who + ' and ' + other + ' are there—one peeling fruit, one flipping a book. Both look up when you enter, then look away at the exact same moment.',
            hook: 'Now you have to pick a seat.',
            options: ['Sit beside ' + who + ' and act natural', 'Sit in the middle, neutral', 'Stay standing and clear the air'],
        },
        yuri: {
            title: 'Straightening your collar',
            scene: 'Only the two of you remain in the hallway. ' + who + ' reaches out to straighten your crooked collar, fingers lingering a beat before pulling back to look at a poster behind you.',
            hook: 'Do you say something in that second?',
            options: ['Catch their hand and say thanks', 'Pretend not to notice and change the subject', 'Ask what they were just thinking'],
        },
        mystery: {
            title: 'An extra umbrella',
            scene: 'An unfamiliar umbrella sits by the door with a scratch on the handle. ' + who + ' claims they didn\'t bring one today, yet the hems of their shoes are damp.',
            hook: 'Do you press the question right now?',
            options: ['Point at the umbrella and ask directly', 'Say nothing and put the umbrella away', 'Head out first and look into it later'],
        },
        scheme: {
            title: 'A list you weren\'t meant to see',
            scene: 'A handwritten list lies open on the table, the last line underlined twice. ' + other + ' slides a drink over, saying it\'s just a preview—"we have plenty left to negotiate."',
            hook: 'Take the list, or ask the price first?',
            options: ['Read the whole list first', 'Ask what it will cost', 'Push it back and say you need to think'],
        },
    };

    return { ...packs[t.id] || packs.normal, tone: t.id, twist };
}
