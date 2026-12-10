/** Discord / Telegram / Spotify / Gmail：内容配方与兜底。 */
const base = ({ world, people, user, story, memory }) => {
    const lines = [
        world ? 'World: ' + world : '',
        people.length ? 'Characters: ' + people.join(', ') : '',
        'User: ' + user,
    ].filter(Boolean);
    const text = (story || []).map(line => (line.isUser ? 'User' : line.name) + ': ' + String(line.text || '').slice(0, 200)).join('\n');
    if (text) lines.push('Recent story:\n' + text);
    const memoryText = (memory || []).map(item => String(item.text || '').slice(0, 600)).filter(Boolean).join('\n');
    if (memoryText) lines.push('Memory / Summary:\n' + memoryText);
    return lines.join('\n');
};

export const EXTRA = {
    discord: {
        name: 'Discord',
        system: ctx => ['Generate a Discord server/channel/message feed for a story world.', base(ctx), 'Output ONLY JSON: {"servers":[{"name":"Server Name","channels":[{"name":"channel","messages":[{"author":"Name","text":"Message","time":"21:02"}]}]}]}'].join('\n'),
        prompt: () => 'Generate 2 servers, 2 channels each, 3 late-night chat messages per channel.',
        parse: raw => {
            const json = raw || {};
            return { servers: (Array.isArray(json.servers) ? json.servers : []).slice(0, 3).map(server => ({
                name: String(server?.name || 'Server').slice(0, 24),
                channels: (Array.isArray(server?.channels) ? server.channels : []).slice(0, 4).map(channel => ({
                    name: String(channel?.name || 'channel').slice(0, 24),
                    messages: (Array.isArray(channel?.messages) ? channel.messages : []).slice(0, 8).map(message => ({
                        author: String(message?.author || 'User').slice(0, 24),
                        text: String(message?.text || '').slice(0, 240),
                        time: String(message?.time || '').slice(0, 10),
                    })),
                })),
            })).filter(server => server.channels.length) };
        },
        fallback: ctx => ({
            servers: [
                { name: 'Old Town', channels: [{ name: 'general', messages: ctx.people.slice(0, 3).map((name, i) => ({ author: name, text: ['Porch light is still on.', 'On my way, 10 mins.', 'Anyone drop by today?'][i], time: ['21:02', '21:14', '21:20'][i] })) }] },
                { name: 'Night Watch', channels: [{ name: 'on-duty', messages: ctx.people.slice(0, 2).map((name, i) => ({ author: name, text: ['Archive door was left open.', 'I\'ll go check.'][i], time: ['20:40', '20:46'][i] })) }] },
            ],
        }),
    },
    telegram: {
        name: 'Telegram',
        system: ctx => ['Generate a Telegram chat list including DMs and groups.', base(ctx), 'Output ONLY JSON: {"chats":[{"name":"Name","preview":"Last message","time":"21:20","unread":2,"group":true,"members":12}]}'].join('\n'),
        prompt: () => 'Generate 6 chats with realistic message previews.',
        parse: raw => ({ chats: (Array.isArray(raw?.chats) ? raw.chats : []).slice(0, 10).map(chat => ({ name: String(chat?.name || 'Chat').slice(0, 24), preview: String(chat?.preview || '').slice(0, 120), time: String(chat?.time || '').slice(0, 10), unread: Math.max(0, Number(chat?.unread) || 0), group: !!chat?.group, members: Math.max(0, Number(chat?.members) || 0) })) }),
        fallback: ctx => ({ chats: [
                { name: 'Old Town Night Chat', preview: 'Still open tonight?', time: '21:40', unread: 6, group: true, members: 12 },
                { name: 'Watch Duty Room', preview: 'Archive door was left open.', time: '21:22', unread: 0, group: true, members: 5 },
                ...ctx.people.map((name, i) => ({ name, preview: ['You up?', 'Left the porch light on for you.', 'Coming by today?', 'Just got home.'][i % 4], time: '21:2' + (i % 9), unread: i === 0 ? 2 : 0 })),
            ] }),
    },
    spotify: {
        name: 'Spotify',
        system: ctx => ['Generate a music playlist for this world.', base(ctx), 'Output ONLY JSON: {"now":{"title":"Track","artist":"Artist"},"tracks":[{"title":"Track","artist":"Artist","time":"3:42"}]}'].join('\n'),
        prompt: () => 'Generate 12 tracks with varied styles fitting this story world.',
        parse: raw => ({
            now: raw?.now?.title ? { title: String(raw.now.title).slice(0, 60), artist: String(raw.now.artist || '').slice(0, 40) } : null,
            tracks: (Array.isArray(raw?.tracks) ? raw.tracks : []).slice(0, 14).map(track => ({ title: String(track?.title || '').slice(0, 60), artist: String(track?.artist || '').slice(0, 40), time: String(track?.time || '').slice(0, 8) })),
        }),
        fallback: ctx => ({ now: { title: 'After the Snow', artist: 'Old Town Radio' }, tracks: ['After the Snow', 'Porch Light', '2AM Convenience Store', 'Old Town', 'Way Back', 'Last Train', 'Rain on the Eaves', 'Old Vinyl', 'North Street Wind', 'After Goodnight', 'Rooftop Stars', 'Slow Walk'].map((title, i) => ({ title, artist: ['Old Town Radio', ctx.people[0] || 'Aria', 'Night Shift Choir', 'Nobody', ctx.people[1] || 'Evelyn', 'Old Town Radio', 'Leo', 'Julian', 'Night Shift Choir', 'Aria', 'Nobody', 'Old Town Radio'][i], time: ['3:42', '4:05', '3:18', '5:12', '2:56', '3:31', '4:22', '3:07', '4:48', '3:55', '2:41', '4:12'][i] })) }),
    },
    gmail: {
        name: 'Gmail',
        system: ctx => ['Generate an email inbox.', base(ctx), 'Output ONLY JSON: {"emails":[{"from":"Sender","subject":"Subject","preview":"Preview","time":"21:10"}]}'].join('\n'),
        prompt: () => 'Generate 6 realistic emails.',
        parse: raw => ({ emails: (Array.isArray(raw?.emails) ? raw.emails : []).slice(0, 10).map(mail => ({ from: String(mail?.from || '').slice(0, 30), subject: String(mail?.subject || '').slice(0, 80), preview: String(mail?.preview || '').slice(0, 160), time: String(mail?.time || '').slice(0, 10) })) }),
        fallback: ctx => ({ emails: [
            { from: 'Old Town Books', subject: 'Your book order arrived', preview: 'Holding it under the counter, pick it up tonight.', time: '21:10' },
            { from: ctx.people[0] || 'Aria', subject: 'Free tonight?', preview: 'The corner place is still open, waiting till 10.', time: '20:42' },
            { from: 'Night Watch', subject: 'Regarding yesterday\'s log', preview: 'Please add your companion\'s details.', time: '18:05' },
        ] }),
    },
};