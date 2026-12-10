/**
 * Spark: a dating app for meeting new people.
 * Describe who you're looking for to get candidates; date up to two people at once.
 */
export const MAX_DATES = 2;
export const STAGES = ['Just Met', 'Clicking', 'Flirting', 'Dating', 'Exclusive'];

export const VIBES = [
    { id: 'warm', label: 'Warm', text: 'Gentle, patient, remembers the little things you mentioned' },
    { id: 'danger', label: 'Edgy', text: 'A bit dangerous and hard to read, yet magnetic' },
    { id: 'young', label: 'Younger', text: 'Younger than you, direct, clingy, wears feelings on their sleeve' },
    { id: 'mature', label: 'Mature', text: 'Mature, composed, used to keeping everything organized' },
    { id: 'mystery', label: 'Mysterious', text: 'Quiet, carrying unspoken stories beneath the surface' },
];

export function sparkSystemPrompt({ world, people, user }) {
    return [
        'You are generating match candidates for a dating app.',
        'World: ' + (world || 'an ordinary city'),
        people.length ? 'Existing people in this world: ' + people.join(', ') : '',
        'User: ' + user,
        'Candidates are grounded people living in this world—not celebrities, and do not reuse existing names.',
        'Make each person concrete: job, age, speaking style, and a small flaw.',
        'Provide 8-10 tags covering personality, vibe, lifestyle, job traits, hobbies, boundaries, speech habits, and physical details. Keep tags short (1-3 words), no duplicates or fluff.',
        'Write bio (40-80 words): specific look/outfit, daily routine, a slice-of-life detail, and a flaw or boundary so they feel vivid. Avoid vague praise like "kind and caring".',
        'Write appearance (20-45 words): height/build, hairstyle, typical outfit, and one memorable detail (e.g., beaded bracelet on left wrist, touches earlobe when talking).',
        'Write background (25-55 words): where they come from, how they make a living, and their tie to this world.',
        'Write boundaries (20-40 words): what makes them snap or turn cold.',
        'must is 3-5 hard requirement tags (key appearance/identity/vibe traits) used to verify they match the user description.',
        'Every requirement in the user description must be satisfied; if there is any conflict, follow the user description verbatim.',
        'difficulty is romance difficulty (integer 0-100, higher = harder to win over). Derive it from the user description instead of fixed tiers:',
        '  - Terms like "world\'s #1", "breathtaking", "peerless", "supreme" -> 92-99',
        '  - Terms like "aloof", "ice queen/king", "noble", "aristocrat", "princess", "queen", "stoic" -> 82-92',
        '  - Terms like "pretty", "handsome", "talented", "well-known" -> 65-78',
        '  - Ordinary descriptions -> 45-70',
        'The three candidates\' difficulty values should vary only slightly (±6) within that range.',
        'Output JSON only:',
        '{"candidates":[{"name":"Name","age":"27","job":"Occupation","tags":["personality","vibe","lifestyle","job trait","hobby","boundary","speech habit","visual detail"],"bio":"Bio","appearance":"Appearance","background":"Background","boundaries":"Boundaries","must":["key trait"],"opening":"First message they send you","tone":"warm|danger|young|mature|mystery","difficulty":62}]}',
    ].filter(Boolean).join('\n');
}

export function sparkUserPrompt({ description, vibes }) {
    const chosen = VIBES.filter(vibe => vibes.includes(vibe.id)).map(vibe => vibe.text);
    return [
        description ? 'User is looking for: ' + description : 'No specific description given; offer a few distinct personalities.',
        chosen.length ? 'Preferences: ' + chosen.join('; ') : '',
        'Provide 3 distinct candidates.',
    ].filter(Boolean).join('\n');
}

const POOL = [
    { name: 'Ethan Shen', age: '29', job: 'Used Bookstore Night Clerk', tags: ['Gentle', 'Slow-burn'], bio: 'Sleeps by day, minds the shop by night. Saves forgotten bookmarks in case their owners return.', opening: 'Were you here last night? You left a book half-read—I set it aside for you.', tone: 'warm' },
    { name: 'Lucas Lin', age: '24', job: 'Indie Band Drummer', tags: ['Direct', 'Night Owl'], bio: 'Never beats around the bush. Eats convenience-store onigiri alone on the steps after rehearsal.', opening: 'You said you wanted to catch a live set. This Friday—you in?', tone: 'danger' },
    { name: 'Julian Zhou', age: '22', job: 'Art School Student', tags: ['Clingy', 'Painter'], bio: 'Paints past midnight and texts you whenever he gets hungry. Every emotion shows on his face.', opening: 'What are you up to? I hit a wall on this canvas and just want to hear your voice.', tone: 'young' },
    { name: 'Victor Cheng', age: '34', job: 'Architecture Firm Partner', tags: ['Composed', 'Reliable'], bio: 'Keeps a packed calendar, but occasionally asks if you want late-night noodles after overtime.', opening: 'The place downstairs is still open. Coming down? I\'ll wait ten minutes.', tone: 'mature' },
    { name: 'Caleb Jiang', age: '31', job: 'Late-Night Radio Host', tags: ['Mysterious', 'Velvet Voice'], bio: 'Hosts a 2 AM show and rarely talks about himself. Listeners think he has no life off-air.', opening: 'That last track was for you. Guess you didn\'t catch it.', tone: 'mystery' },
    { name: 'Nolan Xu', age: '26', job: 'Flower Shop Owner', tags: ['Bright', 'Attentive'], bio: 'Remembers every regular\'s favorite blooms, though he only ever keeps the cheapest stem for himself.', opening: 'Fresh spirea came in today. Saved a bunch for you.', tone: 'warm' },
];

export function sparkFallback({ description, vibes, offset = 0 }) {
    const pool = [...POOL];
    if (vibes?.length) {
        pool.sort((a, b) => Number(vibes.includes(b.tone)) - Number(vibes.includes(a.tone)));
    }
    const picked = [];
    for (let i = 0; i < 3; i++) {
        const source = pool[(i + offset) % pool.length];
        picked.push({ ...source, bio: description ? source.bio + ' (Looking for: ' + String(description).slice(0, 30) + ')' : source.bio });
    }
    return { candidates: picked };
}

export function dateSystemPrompt({ world, person, stage, dates, user }) {
    return [
        'You are writing a short date scene. World: ' + (world || 'an ordinary city'),
        'Character: ' + person.name + ', ' + (person.role || '') + '. ' + (person.desc || ''),
        'Relationship stage: ' + stage + '. Met ' + dates + ' times so far.',
        'User: ' + user,
        'Write a concrete vignette: where you are, what you did, and one moment that nudges the relationship forward. Do not summarize.',
        'Output JSON only: {"title":"Date title","scene":"3-5 sentence scene","moment":"One moment to bring back to chat"}',
    ].join('\n');
}

export function dateFallback({ person, stage }) {
    return {
        title: 'Meeting ' + person.name,
        scene: 'You met around dusk. ' + person.name + ' arrived first, sitting by the window with two glasses of water, sliding one toward your seat. You talked about nothing in particular until the streetlights flickered on and they asked, "Stay a little longer?"',
        moment: 'When leaving, ' + person.name + ' pulled their scarf up and said next time they\'d come to you.',
    };
}
