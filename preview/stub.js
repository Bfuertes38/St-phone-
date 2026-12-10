/**
 * SillyTavern stub for local UI preview: provides getContext, mock generation, avatars, and chat history.
 */

const USER = 'Elena';

function svgAvatar(text, from, to) {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200">' +
        '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="' + from + '"/><stop offset="1" stop-color="' + to + '"/>' +
        '</linearGradient></defs>' +
        '<rect width="200" height="200" fill="url(#g)"/>' +
        '<circle cx="150" cy="42" r="46" fill="rgba(255,255,255,.18)"/>' +
        '<text x="100" y="132" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="92" font-weight="600" fill="#fff" text-anchor="middle">' + text + '</text></svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function svgPhoto(a, b, c) {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="450">' +
        '<defs><linearGradient id="s" x1="0" y1="0" x2="1" y2="1">' +
        '<stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + c + '"/></linearGradient>' +
        '<filter id="b"><feGaussianBlur stdDeviation="26"/></filter></defs>' +
        '<rect width="600" height="450" fill="url(#s)"/>' +
        '<circle cx="470" cy="120" r="90" fill="' + b + '" opacity=".75" filter="url(#b)"/>' +
        '<circle cx="150" cy="360" r="130" fill="' + a + '" opacity=".5" filter="url(#b)"/>' +
        '<rect y="300" width="600" height="150" fill="rgba(0,0,0,.18)"/></svg>';
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

const CHARACTERS = [
    {
        name: 'Julian', avatar: svgAvatar('J', '#f0a35e', '#c25f4a'),
        description: '26, runs a watch repair shop in Old Town. Quiet, shows care through small gestures—remembers you get cold easily and brews tea ahead of time.',
        personality: 'Quiet, restrained, soft-hearted, though he never admits it.',
        scenario: 'The last winter before Old Town is redeveloped.',
    },
    {
        name: 'Clara', avatar: svgAvatar('C', '#8a86f0', '#4c6fc4'),
        description: 'Owner of indie bookshop "On the Island". Talkative, sends long voice notes, photographs good quotes for friends.',
        personality: 'Warm, spirited, deeply empathetic.',
        scenario: 'A window seat upstairs at the bookshop is always saved.',
    },
    {
        name: 'Leo', avatar: svgAvatar('L', '#5fc7a5', '#2b8f7c'),
        description: '19-year-old college student, your younger brother. Thinks nobody knows he is planning a surprise.',
        personality: 'Acts tough, stubborn, a bit dramatic.',
        scenario: 'Finals week, college dorm.',
    },
    {
        name: 'Victor', avatar: svgAvatar('V', '#9aa3b8', '#4e5669'),
        description: 'Partner at an architecture firm, your former colleague. Rational and quiet unless he has had a few drinks.',
        personality: 'Cool-headed, reliable, occasionally gentle.',
        scenario: 'A winter night of back-to-back overtime.',
    },
];

const PHOTOS = {
    snow: svgPhoto('#7ba7c9', '#e8f4ff', '#2b3b55'),
    window: svgPhoto('#f0a35e', '#ffd9ae', '#5a2f1f'),
    street: svgPhoto('#5b7cfa', '#b9c8ff', '#171a2b'),
};

const CHAT = [
    { name: 'Julian', is_user: false, mes: 'It\'s snowing outside. If you\'re not home yet, stop by my shop for a bit.' },
    { name: USER, is_user: true, mes: 'On my way, the snow is pretty heavy.' },
    { name: 'Julian', is_user: false, mes: 'Left the porch light on for you. Watch your step.' },
];

const listeners = new Map();
const eventSource = {
    on(event, handler) { const list = listeners.get(event) || []; list.push(handler); listeners.set(event, list); },
    removeListener(event, handler) { const list = listeners.get(event) || []; listeners.set(event, list.filter(fn => fn !== handler)); },
    once(event, handler) { this.on(event, handler); },
    emit(event, ...args) { for (const fn of listeners.get(event) || []) fn(...args); },
};

let callCount = 0;
const REPLIES = {
    Julian: [
        '[Image] A thin layer of snow on the windowsill',
        'Glad you made it.',
        'The tea is still hot.',
    ],
    Clara: [
        'You won\'t believe it—a customer stood by the poetry shelf crying for ten minutes today.',
        'I pretended to organize books while keeping an eye on her.',
        '[Voice] She ended up buying a Rilke collection and thanked me on the way out. Almost made me cry too.',
    ],
    Leo: [
        'Hey sis',
        'Any allowance left this month?',
        'No worries if not, I can live on instant noodles',
        '[Sticker] 🥺',
    ],
    Victor: [
        'Still up?',
        'The convenience store downstairs is still open. Want to come down?',
    ],
};

function sleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

function pickReply(system, prompt) {
    const name = CHARACTERS.find(c => system.includes(c.name))?.name
        || 'Julian';
    const list = REPLIES[name] || REPLIES['Julian'];
    callCount += 1;
    if (callCount % 4 === 0) return ['...', 'You go first.'].join('\n');
    return list.join('\n');
}

export function installStub() {
    const context = {
        name1: USER,
        name2: 'Julian',
        characters: CHARACTERS,
        chat: CHAT,
        chatId: 'preview-chat',
        characterId: 0,
        chatMetadata: {},
        extensionSettings: {},
        powerUserSettings: { persona_description: 'An illustrator in Old Town who likes walking out late at night.' },
        eventTypes: {},
        eventSource,
        isMobile: false,
        getCurrentChatId: () => 'preview-chat',
        getRequestHeaders: () => ({}),
        getThumbnailUrl: (type, file) => (String(file || '').startsWith('data:') ? file : ''),
        saveMetadataDebounced: () => {},
        saveMetadata: () => {},
        saveSettingsDebounced: () => {},
        setExtensionPrompt: () => {},
        generateQuietPrompt: async () => '',
        generateRaw: async ({ system = '', systemPrompt = '', prompt = '', responseLength }) => {
            await sleep(520);
            system = system || systemPrompt || '';
            if (system.includes('extract') || system.includes('Cast') || system.includes('整理助手')) {
                return JSON.stringify({ people: [
                    { name: 'Julian', role: 'Watchmaker', relation: 'Old friend', desc: 'Runs a watch repair shop in Old Town, quiet.', style: 'Short sentences.' },
                    { name: 'Clara', role: 'Bookshop Owner', relation: 'Reading buddy', desc: 'Talkative, sends voice notes.', style: 'Fast-paced.' },
                    { name: 'Leo', role: 'College Student', relation: 'Your younger brother', desc: 'Acts tough.', style: 'Splits messages.' },
                    { name: 'Victor', role: 'Architect', relation: 'Former colleague', desc: 'Rational and quiet.', style: 'Minimalist.' },
                ] });
            }
            if (system.includes('TikTok')) {
                return JSON.stringify({ videos: [
                    { author: 'Julian', title: 'The porch light stayed on all night in the snow', desc: 'Forgot to switch it off at first, then decided it looked nice.', tags: ['NightCity', 'Snowfall'], likes: 12000, comments: 231, shares: 42, music: 'Slow Piano', mood: 'cold' },
                    { author: 'Leo', title: 'Finals week day 3: out of noodles', desc: 'Eating crackers now. Body in the dorm, soul at the bookshop.', tags: ['College', 'Daily'], likes: 3200, comments: 88, shares: 12, music: 'Original', mood: 'warm' },
                    { author: 'City Stranger', title: 'People pretending to check their phones on the subway', desc: 'Mostly just avoiding eye contact.', tags: ['Relatable'], likes: 23000, comments: 1200, shares: 300, music: 'Ambient', mood: 'street' },
                ] });
            }
            if (system.includes('Weibo') || system.includes('微博')) {
                return JSON.stringify({
                    hot: [
                        { title: 'First snow of the year in Old Town', heat: '1.28M', tag: 'Hot' },
                        { title: 'Watch shop porch light is back on', heat: '760K', tag: 'New' },
                        { title: 'Is the late-night bookshop still open?', heat: '420K', tag: '' },
                    ],
                    posts: [
                        { author: 'Clara', time: '12m ago', text: 'Snow stopped. Forgot to turn off the porch lamp—it stayed lit all night.', topic: '#OldTownWinter#', likes: 3200, comments: 210, reposts: 88 },
                        { author: 'Julian', time: '1h ago', text: 'Quiet day at the shop. Polished all the vintage watches in the cabinet.', topic: '#WatchShopDaily#', likes: 1800, comments: 62, reposts: 20 },
                    ],
                });
            }
            if (system.includes('RedNote') || system.includes('小红书')) {
                return JSON.stringify({ notes: [
                    { author: 'Clara', title: 'Four hidden shops I found in my third year in Old Town', text: 'The watch shop also sells vintage straps. Upstairs at the bookshop there is an unopened crate of poetry.', likes: 4300, collects: 2100, mood: 'warm' },
                    { author: 'Leo', title: 'Best room setup for a snowy day', text: 'One warm lamp, a blanket, and a mug of hot milk.', likes: 8900, collects: 5200, mood: 'cold' },
                    { author: 'Passerby', title: 'Late-night reading list for sleepless nights', text: 'Nothing too thick, nothing too heavy on plot.', likes: 2300, collects: 1800, mood: 'night' },
                ] });
            }
            if (system.includes('Bilibili') || system.includes('哔哩哔哩')) {
                return JSON.stringify({ videos: [
                    { author: 'Julian', title: '[4K] Snow in Old Town and a watch shop open past midnight', tag: 'Life', views: '321K', danmaku: '12K', duration: '18:42', mood: 'cold' },
                    { author: 'Craftsman Wood', title: 'Restoring a mechanical watch that stopped 20 years ago', tag: 'Craft', views: '128K', danmaku: '4.3K', duration: '24:10', mood: 'warm' },
                    { author: 'Clara', title: 'Late-Night Bookshop | Live Poetry Reading', tag: 'Culture', views: '86K', danmaku: '2.1K', duration: '42:05', mood: 'night' },
                ] });
            }
            if ((system.includes('Moments') || system.includes('朋友圈')) && system.includes('JSON')) {
                return JSON.stringify({
                    posts: [
                        { author: 'Clara', text: 'Someone stood by the poetry shelf crying for ten minutes today. Turned the heater up two degrees.', likes: ['Julian', 'Leo'], comments: [{ by: 'Julian', text: 'You always do that.' }, { by: 'Leo', text: 'Still hiring? I\'m broke' }] },
                        { author: 'Leo', text: 'Finals week day 3: out of instant noodles, moving on to crackers.', likes: ['Clara'], comments: [{ by: 'Clara', text: 'Come by the shop, I have hot cocoa.' }] },
                        { author: 'Victor', text: '3 AM at the site—more floodlights than stars.', likes: [], comments: [{ by: 'Clara', text: 'Get some sleep soon.' }] },
                    ],
                });
            }
            if (system.includes('comment') || system.includes('Comment') || system.includes('评论')) {
                return JSON.stringify({ likes: ['Julian', 'Clara'], comments: [{ by: 'Julian', text: 'Get some sleep.' }, { by: 'Clara', text: 'Great shot.' }] });
            }
            if (system.includes('diary') || system.includes('Diary') || system.includes('日记')) {
                return 'The first snow of winter fell today.\n\nNot many customers at the watch shop, so I wiped down the old desk lamp again. When she texted that she was on her way, I left the porch light on and brewed a fresh pot of tea.\n\nSome things are still left unsaid. For now, I\'ll just ask if she\'s cold when she walks in.';
            }
            if (system.includes('messaging app') || system.includes('手机聊天软件')) {
                return pickReply(system, prompt);
            }
            return 'Mm.';
        },
    };
    globalThis.__miragePersonaAvatar = svgAvatar('E', '#ffb36b', '#b46a5a');
    globalThis.SillyTavern = { getContext: () => context };
    globalThis.__miragePreview = { characters: CHARACTERS, photos: PHOTOS, user: USER, eventSource };
    return context;
}