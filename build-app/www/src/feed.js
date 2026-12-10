/**
 * 应用商店里几个内容类 App 的「内容配方」：
 * 提示词、解析、以及没有 AI / 生成失败时的兜底内容。
 */
import { extractJson, trim } from './prompts.js';

function pick(list, index) {
    if (!list.length) return 'Someone';
    return list[index % list.length];
}

function baseContext({ world, people, user, story, memory }) {
    const lines = [];
    if (world) lines.push('World: ' + world);
    if (people.length) lines.push('Characters: ' + people.join(', '));
    lines.push('User: ' + user);
    const storyText = (story || []).map(line => (line.isUser ? 'User' : line.name) + ': ' + trim(line.text, 160)).join('\n');
    if (storyText) lines.push('Recent story:\n' + storyText);
    const memoryText = (memory || []).map(item => String(item.text || '').slice(0, 500)).filter(Boolean).join('\n');
    if (memoryText) lines.push('Memory / Summary:\n' + memoryText);
    return lines.join('\n');
}

function creatorNames(people, count) {
    if (people.length) return people;
    return ['LocalNetizen', 'Passerby', 'CityResident'];
}

export const FEEDS = {
    tiktok: {
        name: 'TikTok',
        count: 6,
        system: ctx => [
            'Generate a TikTok short-video feed for a story world.',
            baseContext(ctx),
            '',
            'Include realistic short clips: daily life, crafts, street views, pets, moods, rants, late-night thoughts.',
            'Authors are locals or netizens; keep it natural, no ad-speak, do not mention the user in every post.',
            'Output ONLY JSON:',
            '{"videos":[{"author":"Author","title":"Short title","desc":"1-2 sentence video description","tags":["tag1","tag2"],"likes":1234,"comments":86,"shares":12,"music":"Track name","mood":"warm|cold|night|neon|street"}]}',
        ].join('\n'),
        prompt: ({ count }) => 'Generate ' + count + ' short videos with varied authors and moods.',
        parse: raw => {
            const json = extractJson(raw);
            const list = Array.isArray(json?.videos) ? json.videos : (Array.isArray(json) ? json : []);
            return list.slice(0, 8).map((item, index) => ({
                id: 'tt' + index,
                author: String(item.author || 'User').slice(0, 20),
                title: String(item.title || '').slice(0, 60),
                desc: String(item.desc || item.text || '').slice(0, 220),
                tags: (Array.isArray(item.tags) ? item.tags : []).slice(0, 4).map(t => String(t).slice(0, 12)),
                likes: Math.max(0, Math.round(Number(item.likes) || 0)),
                comments: Math.max(0, Math.round(Number(item.comments) || 0)),
                shares: Math.max(0, Math.round(Number(item.shares) || 0)),
                music: String(item.music || 'Original Audio').slice(0, 40),
                mood: ['warm', 'cold', 'night', 'neon', 'street'].includes(item.mood) ? item.mood : 'night',
            })).filter(item => item.desc || item.title);
        },
        fallback: ctx => {
            const names = creatorNames(ctx.people, 4);
            const world = ctx.world || 'This City';
            return [
                { author: pick(names, 0), title: 'Streetlight stayed on all night in the snow', desc: 'Was just passing by, ended up standing there watching the snow fall.', tags: ['NightCity', 'Snowfall'], likes: 12800, comments: 342, shares: 88, music: 'Slow Piano', mood: 'cold' },
                { author: pick(names, 1), title: 'Three hours to fix a vintage watch', desc: 'Disassemble, clean, oil, reassemble. Can\'t rush it.', tags: ['Craft', 'Satisfying'], likes: 5200, comments: 129, shares: 21, music: 'Original Audio', mood: 'warm' },
                { author: pick(names, 2), title: 'Late-night convenience store hits different', desc: 'Hot oden, warm milk, and rain outside the glass.', tags: ['LateNight', 'Solo'], likes: 8600, comments: 210, shares: 45, music: 'lo-fi', mood: 'night' },
                { author: 'CityStranger', title: 'Ever pretend to scroll on the subway?', desc: 'Just avoiding eye contact with everyone.', tags: ['Relatable', 'Commute'], likes: 23000, comments: 1200, shares: 300, music: 'Ambient', mood: 'street' },
                { author: pick(names, 3), title: '3 AM in ' + world, desc: 'Only streetlights and the corner store are awake.', tags: ['3AM', 'City'], likes: 4100, comments: 66, shares: 12, music: 'Night Breeze', mood: 'neon' },
            ];
        },
    },

    weibo: {
        name: 'Weibo',
        count: 5,
        system: ctx => [
            'Generate Weibo trending topics and feed posts for a story world.',
            baseContext(ctx),
            '',
            'Trending topics should fit this world: weather, local news, quirks, debates, small moments.',
            'Posts should sound like real social updates with hashtags and personality.',
            'Output ONLY JSON:',
            '{"hot":[{"title":"Trending topic","heat":"1.2M","tag":"Hot|New|Viral"}],"posts":[{"author":"Author","time":"3m ago","text":"Post body","topic":"#Topic#","likes":123,"comments":45,"reposts":12}]}',
        ].join('\n'),
        prompt: ({ count }) => 'Generate 6 trending topics and ' + count + ' posts.',
        parse: raw => {
            const json = extractJson(raw);
            const posts = Array.isArray(json?.posts) ? json.posts : [];
            const hot = Array.isArray(json?.hot) ? json.hot : [];
            return {
                hot: hot.slice(0, 8).map((item, index) => ({
                    id: 'h' + index,
                    title: String(item.title || '').slice(0, 60),
                    heat: String(item.heat || '').slice(0, 12),
                    tag: ['Hot', 'New', 'Viral', '热', '新', '沸'].includes(item.tag) ? item.tag : '',
                })).filter(item => item.title),
                posts: posts.slice(0, 8).map((item, index) => ({
                    id: 'w' + index,
                    author: String(item.author || 'User').slice(0, 24),
                    time: String(item.time || 'Just now').slice(0, 16),
                    text: String(item.text || '').slice(0, 400),
                    topic: String(item.topic || '').slice(0, 40),
                    likes: Math.max(0, Math.round(Number(item.likes) || 0)),
                    comments: Math.max(0, Math.round(Number(item.comments) || 0)),
                    reposts: Math.max(0, Math.round(Number(item.reposts) || 0)),
                })).filter(item => item.text),
            };
        },
        fallback: ctx => {
            const names = creatorNames(ctx.people, 4);
            return {
                hot: [
                    { id: 'h1', title: 'First snow of the year in Old Town', heat: '1.28M', tag: 'Hot' },
                    { id: 'h2', title: 'Watch shop porch light is back on', heat: '760K', tag: 'New' },
                    { id: 'h3', title: 'Is the midnight bookstore still open?', heat: '420K', tag: '' },
                    { id: 'h4', title: 'Corner store snacks price hike', heat: '230K', tag: '' },
                ],
                posts: [
                    { id: 'w1', author: pick(names, 0), time: '12m ago', text: 'Snow stopped. Forgot to turn off the porch light—stayed on all night.', topic: '#OldTownWinter#', likes: 3200, comments: 210, reposts: 88 },
                    { id: 'w2', author: pick(names, 1), time: '1h ago', text: 'A customer stood by the poetry shelf crying for ten minutes. I pretended to shelve books.', topic: '#BookstoreLife#', likes: 1800, comments: 302, reposts: 45 },
                    { id: 'w3', author: 'Old Town Weather', time: 'Today 06:20', text: 'Light snow turning cloudy, low 7°C. Roads are slick—bring an umbrella.', topic: '#Weather#', likes: 620, comments: 44, reposts: 120 },
                ],
            };
        },
    },

    xhs: {
        name: 'RedNote',
        count: 6,
        system: ctx => [
            'Generate RedNote lifestyle posts for a story world.',
            baseContext(ctx),
            '',
            'Share café finds, outfits, room setups, books, food, and moods. Catchy short titles, natural voice.',
            'Output ONLY JSON:',
            '{"notes":[{"author":"Author","title":"Title","text":"Body","likes":1234,"collects":300,"mood":"warm|cold|night|neon|street"}]}',
        ].join('\n'),
        prompt: ({ count }) => 'Generate ' + count + ' posts with different authors.',
        parse: raw => {
            const json = extractJson(raw);
            const list = Array.isArray(json?.notes) ? json.notes : [];
            return list.slice(0, 9).map((item, index) => ({
                id: 'x' + index,
                author: String(item.author || 'User').slice(0, 20),
                title: String(item.title || '').slice(0, 60),
                text: String(item.text || '').slice(0, 400),
                likes: Math.max(0, Math.round(Number(item.likes) || 0)),
                collects: Math.max(0, Math.round(Number(item.collects) || 0)),
                mood: ['warm', 'cold', 'night', 'neon', 'street'].includes(item.mood) ? item.mood : 'warm',
            })).filter(item => item.title || item.text);
        },
        fallback: ctx => {
            const names = creatorNames(ctx.people, 4);
            return [
                { id: 'x1', author: pick(names, 0), title: '4 hidden gems I found in year 3 of living in Old Town', text: 'The watch shop sells vintage straps. Upstairs at the bookstore has unopened poetry boxes. Plus a midnight noodle spot.', likes: 4300, collects: 2100, mood: 'warm' },
                { id: 'x2', author: pick(names, 1), title: 'Coziest room setup for a snowy day', text: 'A warm lamp, a blanket, and hot milk. Crack the curtain open to watch the snow.', likes: 8900, collects: 5200, mood: 'cold' },
                { id: 'x3', author: 'NextDoorReader', title: 'My late-night reading list for sleepless nights', text: 'Nothing too heavy—just pages you can stare at and drift off to.', likes: 2300, collects: 1800, mood: 'night' },
                { id: 'x4', author: pick(names, 2), title: 'Let the radish simmer a little longer', text: 'The store clerk knows me now and always saves me an extra piece.', likes: 1200, collects: 340, mood: 'street' },
            ];
        },
    },

    bili: {
        name: 'Bilibili',
        count: 6,
        system: ctx => [
            'Generate Bilibili recommended videos for a story world.',
            baseContext(ctx),
            '',
            'Mix of crafts, vlogs, gaming, essays, music, and daily life. Engaging titles.',
            'Output ONLY JSON:',
            '{"videos":[{"author":"Creator","title":"Title","tag":"Category","views":"123K","danmaku":"4.2K","duration":"12:34","mood":"warm|cold|night|neon|street"}]}',
        ].join('\n'),
        prompt: ({ count }) => 'Generate ' + count + ' videos with varied categories and durations.',
        parse: raw => {
            const json = extractJson(raw);
            const list = Array.isArray(json?.videos) ? json.videos : [];
            return list.slice(0, 9).map((item, index) => ({
                id: 'b' + index,
                author: String(item.author || 'Creator').slice(0, 24),
                title: String(item.title || '').slice(0, 80),
                tag: String(item.tag || 'Daily').slice(0, 12),
                views: String(item.views || '10K').slice(0, 12),
                danmaku: String(item.danmaku || '100').slice(0, 12),
                duration: String(item.duration || '03:00').slice(0, 10),
                mood: ['warm', 'cold', 'night', 'neon', 'street'].includes(item.mood) ? item.mood : 'night',
            })).filter(item => item.title);
        },
        fallback: ctx => {
            const names = creatorNames(ctx.people, 4);
            return [
                { id: 'b1', author: pick(names, 0), title: '[4K] Snow in Old Town & a Watch Shop Open Till Dawn', tag: 'Vlog', views: '321K', danmaku: '12K', duration: '18:42', mood: 'cold' },
                { id: 'b2', author: 'CraftsmanWood', title: 'Restoring a Watch That Stopped 20 Years Ago', tag: 'Craft', views: '128K', danmaku: '4.3K', duration: '24:10', mood: 'warm' },
                { id: 'b3', author: pick(names, 1), title: 'Midnight Bookstore | Poetry Reading Night', tag: 'Culture', views: '86K', danmaku: '2.1K', duration: '42:05', mood: 'night' },
                { id: 'b4', author: 'FoodieCrew', title: 'Ranking Every Late-Night Snack in Old Town', tag: 'Food', views: '214K', danmaku: '5.6K', duration: '09:18', mood: 'street' },
                { id: 'b5', author: 'NightRadio', title: '3 AM City Ambience | 2 Hours of Rain & Streets', tag: 'Music', views: '52K', danmaku: '880', duration: '2:00:00', mood: 'neon' },
            ];
        },
    },
};

export function feedConfig(appId) {
    return FEEDS[appId] || null;
}