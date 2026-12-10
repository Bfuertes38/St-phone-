/** 社交 App 的内容配方：六个共用一套引擎。 */
import { extractJson, trim } from './prompts.js';

const ctxText = ({ world, people, user, story }) => [
    world ? 'World: ' + world : '',
    people.length ? 'Characters: ' + people.join(', ') : '',
    'User: ' + user,
    (story || []).length ? 'Recent story:\n' + story.map(l => (l.isUser ? 'User' : l.name) + ': ' + trim(l.text, 120)).join('\n') : '',
].filter(Boolean).join('\n');

const schema = {
    x: '{"posts":[{"author":"Name","handle":"@id","time":"3m ago","text":"Post text","likes":12,"reposts":3,"replies":2}]}',
    instagram: '{"posts":[{"author":"Name","caption":"Caption","likes":123,"comments":8,"mood":"warm|cold|night|neon|street"}]}',
    reddit: '{"threads":[{"author":"u/name","sub":"r/community","title":"Title","text":"Body","votes":123,"comments":45}]}',
    zhihu: '{"questions":[{"title":"Question","author":"Asker","answers":12,"excerpt":"Short answer excerpt","votes":340}]}',
    quora: '{"questions":[{"title":"Question","author":"Asker","answers":8,"excerpt":"Answer excerpt","votes":120}]}',
    youtube: '{"videos":[{"author":"Channel","title":"Title","views":"120K","duration":"12:30","mood":"warm|cold|night|neon|street"}]}',
};

const prompt = {
    x: 'Generate 6 X / Twitter posts: short, expressive, occasional hashtags.',
    instagram: 'Generate 8 Instagram posts with short photo-diary captions.',
    reddit: 'Generate 6 Reddit threads with realistic titles and subreddits.',
    zhihu: 'Generate 6 Zhihu Q&A items with short answer excerpts.',
    quora: 'Generate 6 Quora questions with short answer excerpts.',
    youtube: 'Generate 6 YouTube videos with engaging, non-clickbait titles.',
};

const title = { x: 'X', instagram: 'Instagram', reddit: 'Reddit', zhihu: 'Zhihu', quora: 'Quora', youtube: 'YouTube' };

export const SOCIAL = Object.fromEntries(Object.keys(schema).map(id => [id, {
    id,
    name: title[id],
    count: 6,
    system: ctx => ['Generate "' + title[id] + '" content for this story world.', ctxText(ctx), 'Output ONLY JSON: ' + schema[id]].join('\n'),
    prompt: () => prompt[id],
    parse: raw => {
        const json = extractJson(raw) || {};
        const list = json.posts || json.threads || json.questions || json.videos || [];
        return list.slice(0, 10).map((item, index) => ({
            id: id + index,
            author: String(item.author || 'User').slice(0, 30),
            handle: String(item.handle || '').slice(0, 24),
            time: String(item.time || 'Just now').slice(0, 16),
            text: String(item.text || item.caption || item.excerpt || item.title || '').slice(0, 500),
            title: String(item.title || item.caption || '').slice(0, 100),
            sub: String(item.sub || '').slice(0, 30),
            answers: Math.max(0, Number(item.answers) || 0),
            votes: Math.max(0, Number(item.votes) || 0),
            likes: Math.max(0, Number(item.likes) || 0),
            comments: Math.max(0, Number(item.comments) || 0),
            reposts: Math.max(0, Number(item.reposts) || 0),
            views: String(item.views || '').slice(0, 12),
            duration: String(item.duration || '').slice(0, 10),
            mood: ['warm', 'cold', 'night', 'neon', 'street'].includes(item.mood) ? item.mood : 'night',
        })).filter(item => item.text || item.title);
    },
    fallback: ctx => {
        const who = ctx.people[0] || 'LocalUser';
        const base = [
            { author: who, handle: '@' + (ctx.people[0] || 'someone').slice(0, 8), text: 'Snow stopped. Porch light stayed on all night.', likes: 320, reposts: 12, replies: 8, title: 'The light last night', sub: 'r/city', answers: 3, votes: 45, comments: 6, views: '120K', duration: '03:20', mood: 'cold' },
            { author: 'Passerby', handle: '@passerby', text: 'Walked around Old Town for hours with nowhere to be.', likes: 120, reposts: 3, replies: 2, title: 'A few thoughts on Old Town', sub: 'r/askcity', answers: 12, votes: 120, comments: 18, views: '32K', duration: '08:10', mood: 'street' },
            { author: ctx.people[1] || 'NightOwl', handle: '@night', text: '2 AM corner store—the hot snacks are still fresh.', likes: 640, reposts: 22, replies: 14, title: 'Late-night store review', sub: 'r/food', answers: 5, votes: 300, comments: 40, views: '210K', duration: '12:30', mood: 'night' },
        ];
        return id === 'instagram' ? base.map(item => ({ ...item, caption: item.text })) : base;
    },
}]));