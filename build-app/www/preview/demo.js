/**
 * Demo data for preview: three chats, Moments, Notes, and Photos.
 */
const min = 60 * 1000;
const hour = 60 * min;
const day = 24 * hour;

export function seed(data) {
    const now = Date.now();
    const photos = globalThis.__miragePreview?.photos || {};

    data.world = {
        extractedAt: now - day * 5,
        cast: [
            { id: 'p1', name: 'Julian', role: 'Watchmaker', relation: 'Old friend', desc: '26, runs a watch repair shop in Old Town. Quiet, shows care through small gestures.', style: 'Short sentences, rare exclamation marks, occasional sincere remarks.' },
            { id: 'p2', name: 'Clara', role: 'Bookshop Owner', relation: 'Reading buddy', desc: 'Owner of indie bookshop "On the Island". Talkative, sends long voice notes, photographs good quotes.', style: 'Fast-paced, uses parenthetical asides, prefers voice notes.' },
            { id: 'p3', name: 'Leo', role: 'College Student', relation: 'Your younger brother', desc: '19, thinks nobody notices when he is secretly planning a surprise.', style: 'Acts tough, uses 🥺, splits one sentence into three messages.' },
            { id: 'p4', name: 'Victor', role: 'Architect', relation: 'Former colleague', desc: 'Rational and quiet; only talks a lot after a few drinks.', style: 'Minimalist, no emojis, rare moments of blunt concern.' },
        ],
    };

    data.meta.city = 'Old Town';
    data.meta.momentsSeen = 0;
    data.meta.createdAt = now - day * 6;

    data.threads = [
        {
            id: 't1',
            name: 'Julian',
            kind: 'dm',
            members: ['Julian'],
            note: 'Old friend who runs a watch shop. Quiet, shows care in small ways.',
            unread: 2,
            pinned: true,
            updated: now - 3 * min,
            msgs: [
                { id: 'm1', from: 'them', sender: 'Julian', type: 'text', text: 'Repaired an old pocket watch today. There was an engraving inside the lid.', ts: now - 42 * min },
                { id: 'm2', from: 'me', type: 'text', text: 'What did it say?', ts: now - 40 * min },
                { id: 'm3', from: 'them', sender: 'Julian', type: 'text', text: '"For Evelyn".', ts: now - 39 * min },
                { id: 'm4', from: 'me', type: 'text', text: '...Isn\'t that my grandmother\'s name?', ts: now - 37 * min },
                { id: 'm5', from: 'them', sender: 'Julian', type: 'photo', text: 'A thin layer of snow on the windowsill', meta: { url: photos.snow }, ts: now - 20 * min },
                { id: 'm6', from: 'them', sender: 'Julian', type: 'voice', text: 'Don\'t overthink it, just come by. It\'s cold out.', meta: { sec: 7 }, ts: now - 18 * min },
                { id: 'm7', from: 'me', type: 'redpacket', text: 'For hot tea', meta: { amount: 8.88 }, ts: now - 14 * min },
                { id: 'm8', from: 'them', sender: 'Julian', type: 'voice', text: 'Thanks. I actually already brewed ginger tea.', meta: { sec: 5 }, ts: now - 12 * min },
                { id: 'm9', from: 'me', type: 'transfer', text: 'Consider that my treat to myself then', meta: { amount: 52 }, ts: now - 9 * min },
                { id: 'm10', from: 'them', sender: 'Julian', type: 'location', text: 'Old Town · Watch Shop', ts: now - 6 * min },
                { id: 'm11', from: 'them', sender: 'Julian', type: 'text', text: 'Left the light on for you.', ts: now - 3 * min },
            ],
        },
        {
            id: 't2',
            name: 'Clara',
            kind: 'dm',
            members: ['Clara'],
            note: 'Bookshop owner, talkative, loves long voice notes.',
            unread: 1,
            updated: now - 26 * min,
            msgs: [
                { id: 'n1', from: 'them', sender: 'Clara', type: 'text', text: 'Power went out at the bookshop today. Lit three candles—feels like an ancient ritual.', ts: now - hour },
                { id: 'n2', from: 'them', sender: 'Clara', type: 'photo', text: 'Candles, old books, and shadows across the wall', meta: { url: photos.window }, ts: now - hour + 3 * min },
                { id: 'n3', from: 'me', type: 'text', text: 'Sounds even prettier than usual.', ts: now - 52 * min },
                { id: 'n4', from: 'them', sender: 'Clara', type: 'voice', text: 'Knew you\'d say that. Saved the window seat for you.', meta: { sec: 9 }, ts: now - 26 * min },
            ],
        },
        {
            id: 't3',
            name: 'Weekend Plans',
            kind: 'group',
            members: ['Clara', 'Julian', 'Leo'],
            note: 'Casual group chat with the three of them.',
            unread: 3,
            updated: now - 2 * hour,
            msgs: [
                { id: 'g1', from: 'them', sender: 'Clara', type: 'text', text: 'Small poetry reading at the shop Sunday afternoon. Anyone coming?', ts: now - 3 * hour },
                { id: 'g2', from: 'them', sender: 'Leo', type: 'text', text: 'Can I come just for the snacks?', ts: now - 3 * hour + 2 * min },
                { id: 'g3', from: 'them', sender: 'Julian', type: 'text', text: 'Finish your finals first.', ts: now - 3 * hour + 4 * min },
                { id: 'g4', from: 'me', type: 'text', text: 'Count me in.', ts: now - 2 * hour - 20 * min },
                { id: 'g5', from: 'them', sender: 'Clara', type: 'text', text: 'Deal, the window seat is yours.', ts: now - 2 * hour },
                { id: 'g6', from: 'them', sender: 'Leo', type: 'sticker', text: '🥺', ts: now - 2 * hour + 1 * min },
            ],
        },
    ];

    data.moments = [
        {
            id: 'p1',
            author: 'Clara',
            text: 'Someone stood by the poetry shelf crying for ten minutes today. Didn\'t dare ask, just turned the heater up two degrees.',
            ts: now - 3 * hour,
            likes: ['Julian', 'Leo'],
            comments: [
                { id: 'c1', by: 'Julian', text: 'You always do that.', ts: now - 2 * hour },
                { id: 'c2', by: 'Leo', text: 'Still hiring at the shop? I\'m broke', ts: now - 110 * min },
            ],
        },
        {
            id: 'p2',
            author: 'Julian',
            text: 'Not snowing hard, just enough to make the porch lamp glow.',
            ts: now - 5 * hour,
            likes: ['Elena', 'Clara', 'Victor'],
            comments: [{ id: 'c3', by: 'Clara', text: 'You installed that lamp yourself, stop pretending.', ts: now - 4 * hour }],
        },
        {
            id: 'p3',
            author: 'Leo',
            text: 'Finals week day 3: out of instant noodles, moving on to crackers.',
            ts: now - day,
            likes: ['Clara'],
            comments: [{ id: 'c4', by: 'Clara', text: 'Come by the shop, I have hot cocoa.', ts: now - day + hour }],
        },
    ];

    data.notes = [
        { id: 'note1', text: 'Bring Julian that spare watch strap. He said he didn\'t need it, yet his parts drawer is already sorted.', ts: now - 2 * hour, pinned: true },
        { id: 'note2', text: 'Clara said there\'s a crate of old poetry books upstairs. Check next week.\nRemember to bring the camera.', ts: now - day, pinned: false },
        { id: 'note3', text: 'Leo\'s birthday is coming up.\nHe claims he doesn\'t want anything, but he stared at that shop window for ages.', ts: now - 2 * day, pinned: false },
    ];

    data.photos = [
        { id: 'ph1', url: photos.street, cap: 'Snowy street at night', ts: now - 2 * hour },
        { id: 'ph2', url: photos.window, cap: 'Candles at the bookshop', ts: now - day },
        { id: 'ph3', url: photos.snow, cap: 'Snow on the windowsill', ts: now - 2 * day },
    ];
    return data;
}