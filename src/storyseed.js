/** Seed initial content for apps from story text and memory. */
import { generateText, importantStoryContext, memoryContext, userName } from './st.js';
import { getCast, getFeed } from './store.js';
import { extractJson } from './prompts.js';

function context() {
    const story = importantStoryContext(80, 340).map(line => (line.isUser ? userName() : line.name) + '：' + line.text).join('\n');
    const memory = memoryContext(12).map(item => String(item.text || '').slice(0, 500)).filter(Boolean).join('\n');
    return [
        memory ? 'Memory / Summary:\n' + memory : '',
        story ? 'Recent Story:\n' + story : '',
    ].filter(Boolean).join('\n\n');
}

export async function generateFacebook() {
    const cast = getCast().map(person => person.name);
    const prompt = [
        context(),
        cast.length ? 'People in this world: ' + cast.join(', ') : '',
        'Generate 6 Facebook posts by characters from this world reflecting recent story events.',
        'Output JSON only: {"posts":[{"author":"Name","text":"Post body","time":"Just now","likes":12,"comments":3}]}',
    ].filter(Boolean).join('\n');
    try {
        const raw = await generateText({ system: 'You generate a Facebook feed for a story world. Write in natural English like real posts. Output JSON only.', prompt, length: 900, json: true });
        const json = extractJson(raw) || {};
        return (Array.isArray(json.posts) ? json.posts : []).map(post => ({
            author: String(post.author || cast[0] || 'Local Resident').slice(0, 24),
            text: String(post.text || '').slice(0, 400),
            time: String(post.time || 'Just now').slice(0, 16),
            likes: Math.max(0, Number(post.likes) || 0),
            comments: Math.max(0, Number(post.comments) || 0),
        })).filter(post => post.text);
    } catch {
        return [];
    }
}

export async function generateSignal() {
    const cast = getCast().map(person => person.name);
    const prompt = [
        context(),
        cast.length ? 'People in this world: ' + cast.join(', ') : '',
        'Generate 5 Signal threads whose previews feel like recent DMs tied to the story.',
        'Output JSON only: {"chats":[{"name":"Name","preview":"Last message","time":"Just now","unread":0,"group":false}]}',
    ].filter(Boolean).join('\n');
    try {
        const raw = await generateText({ system: 'You generate a Signal chat list for a story world. Write in English. Output JSON only.', prompt, length: 700, json: true });
        const json = extractJson(raw) || {};
        return (Array.isArray(json.chats) ? json.chats : []).map(chat => ({
            id: 'sg-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
            name: String(chat.name || 'Someone').slice(0, 24),
            group: !!chat.group,
            unread: Math.max(0, Number(chat.unread) || 0),
            preview: String(chat.preview || 'You around?').slice(0, 120),
            time: String(chat.time || 'Just now').slice(0, 16),
            messages: [],
        })).filter(chat => chat.name);
    } catch {
        return [];
    }
}
export async function generateShoppingProducts(brandName) {
    const prompt = [
        context(),
        'Generate 8 products sold on "' + brandName + '" tied to the story and characters\' daily lives.',
        'Output JSON only: {"products":[{"title":"Product name","price":59.9,"sold":1200,"category":"Lifestyle","desc":"Short pitch"}]}',
    ].filter(Boolean).join('\n');
    try {
        const raw = await generateText({ system: 'You generate product listings for a shopping app in a story world. Write in English. Output JSON only.', prompt, length: 900, json: true });
        const json = extractJson(raw) || {};
        return (Array.isArray(json.products) ? json.products : []).map(item => ({
            title: String(item.title || '').slice(0, 60),
            price: Math.max(0.01, Number(item.price) || 9.9),
            sold: Math.max(0, Number(item.sold) || 0),
            category: String(item.category || 'Lifestyle').slice(0, 16),
            desc: String(item.desc || '').slice(0, 200),
        })).filter(item => item.title);
    } catch {
        return [];
    }
}
export async function generateSearchResults({ engine = 'Google', query = '' } = {}) {
    const prompt = [
        context(),
        'Search with "' + engine + '": ' + query,
        'Generate 4 search results whose titles and snippets fit this world and recent events.',
        'Output JSON only: {"results":[{"title":"Title","url":"example.com/xxx","snippet":"Two-line summary"}]}',
    ].filter(Boolean).join('\n');
    try {
        const raw = await generateText({ system: 'You generate search engine results for a story world. Write in English. Output JSON only.', prompt, length: 800, json: true });
        const json = extractJson(raw) || {};
        return (Array.isArray(json.results) ? json.results : []).slice(0, 6).map(item => ({
            title: String(item.title || '').slice(0, 100),
            url: String(item.url || 'example.com').slice(0, 120),
            snippet: String(item.snippet || '').slice(0, 300),
        })).filter(item => item.title);
    } catch {
        return [];
    }
}

export async function generateWikiArticle(query) {
    const prompt = [
        context(),
        'Write a Wikipedia-style encyclopedia entry for "' + query + '": definition, history, and connection to this world.',
        'Output JSON only: {"title":"Entry Title","summary":"One-sentence definition","sections":[{"h":"Heading","p":"Body text"}]}',
    ].filter(Boolean).join('\n');
    try {
        const raw = await generateText({ system: 'You write encyclopedia entries for a story world. Objective tone in English. Output JSON only.', prompt, length: 900, json: true });
        const json = extractJson(raw) || {};
        if (!json.title) return null;
        return {
            title: String(json.title).slice(0, 80),
            summary: String(json.summary || '').slice(0, 300),
            sections: (Array.isArray(json.sections) ? json.sections : []).slice(0, 6).map(section => ({
                h: String(section.h || '').slice(0, 60),
                p: String(section.p || '').slice(0, 800),
            })).filter(section => section.p),
        };
    } catch {
        return null;
    }
}

export async function generateBooks(query) {
    const cast = getCast();
    const hearts = getFeed('heart')?.items || [];
    const characters = cast.map(person => {
        const heart = hearts.find(item => item.name === person.name);
        return '- ' + person.name + '：' + [
            person.role && 'Role: ' + person.role,
            person.relation && 'Relation: ' + person.relation,
            person.desc && person.desc.slice(0, 160),
            person.style && 'Speech style: ' + person.style,
            heart?.stage && 'Stage: ' + heart.stage,
            heart?.likes?.length && 'Likes: ' + heart.likes.join(', '),
            heart?.boundaries?.length && 'Boundaries: ' + heart.boundaries.join(', '),
        ].filter(Boolean).join('；');
    }).join('\n');
    const prompt = [
        context(),
        characters ? 'People in this world:\n' + characters : '',
        'Search Z-Library for: ' + (query || 'Old Quarter'),
        'If the query is a character\'s name, generate books they would read, collect, or write; otherwise generate books circulating in this world.',
        'Match each book to the character\'s personality, worldview, background, stance, and class—not just a title swap.',
        'Mark at least 2 books as written or read by a character.',
        'Output JSON only: {"books":[{"title":"Title","author":"Author","owner":"For/By whom","why":"Why they read or wrote it","year":2024,"desc":"Summary","format":"EPUB"}]}',
    ].filter(Boolean).join('\n');
    try {
        const raw = await generateText({ system: 'You generate ebook library search results for a story world. Write in English. Output JSON only.', prompt, length: 700, json: true });
        const json = extractJson(raw) || {};
        return (Array.isArray(json.books) ? json.books : []).slice(0, 10).map(item => ({
            title: String(item.title || '').slice(0, 100),
            author: String(item.author || '').slice(0, 60),
            year: Math.max(0, Number(item.year) || 0),
            desc: String(item.desc || '').slice(0, 300),
            format: String(item.format || 'EPUB').slice(0, 8),
            owner: String(item.owner || '').slice(0, 40),
            why: String(item.why || '').slice(0, 300),
        })).filter(item => item.title);
    } catch {
        return [];
    }
}
/** Preview: ask the model to write the opening pages, with a local fallback. */
export async function generateBookExcerpt(book = {}) {
    const prompt = [
        context(),
        'Title: ' + (book.title || ''),
        'Author: ' + (book.author || 'Anonymous'),
        book.owner ? 'Related character: ' + book.owner : '',
        book.desc ? 'Description: ' + book.desc : '',
        'Write the opening pages like a real book: a chapter heading + three paragraphs matching the book\'s tone.',
        'Output JSON only: {"chapter":"Chapter title","text":"Body text separated by \\n"}',
    ].filter(Boolean).join('\n');
    try {
        const raw = await generateText({ system: 'You write the opening pages of a book in a story world. Write in English. Output JSON only.', prompt, length: 900, json: true });
        const json = extractJson(raw) || {};
        if (json.text) return { chapter: String(json.chapter || 'Chapter 1').slice(0, 40), text: String(json.text).slice(0, 2000) };
    } catch { /* fallback */ }
    return {
        chapter: 'Chapter 1',
        text: [
            (book.desc || 'This book has circulated in this world for a long time.') + '\n',
            'Opening the first page, the scent of paper arrives before the words.' + (book.owner ? ' A small inscription on the flyleaf bears the name ' + book.owner + '.' : ''),
            'By the third paragraph, the author pauses mid-thought—as if leaving something unsaid.',
        ].join('\n'),
    };
}

async function askJson(prompt, system) {
    try {
        const raw = await generateText({ system, prompt, length: 1000, json: true });
        return extractJson(raw) || {};
    } catch {
        return {};
    }
}

export async function generateCalendarEvents() {
    const today = new Date().toISOString().slice(0, 10);
    const json = await askJson([
        context(),
        'Today is ' + today + '. Extract upcoming events from the recent story: dates, exams, meetups, birthdays, anniversaries.',
        'Estimate plausible dates if unspecified; up to 6 items.',
        'Output JSON only: {"events":[{"title":"Event","date":"YYYY-MM-DD","time":"19:30","note":"Who and where"}]}',
    ].filter(Boolean).join('\n'), 'You organize story calendar events. Write in English. Output JSON only.');
    return (Array.isArray(json.events) ? json.events : []).slice(0, 6).map(item => ({
        title: String(item.title || '').slice(0, 50),
        date: String(item.date || '').slice(0, 10),
        time: String(item.time || '').slice(0, 5),
        note: String(item.note || '').slice(0, 120),
    })).filter(item => item.title && /^\d{4}-\d{2}-\d{2}$/.test(item.date));
}

export async function generateLiveRooms() {
    const cast = getCast().map(person => person.name);
    const json = await askJson([
        context(),
        cast.length ? 'People in this world: ' + cast.join(', ') : '',
        'Generate 4 active livestreams: streamer, title, viewer count, topic, and chat messages tied to recent story events.',
        'Output JSON only: {"rooms":[{"title":"Stream Title","streamer":"Streamer","viewers":1200,"category":"Chat","messages":[{"name":"Viewer","text":"Chat line"}]}]}',
    ].filter(Boolean).join('\n'), 'You generate a livestream platform for a story world. Write in English. Output JSON only.');
    return (Array.isArray(json.rooms) ? json.rooms : []).slice(0, 6).map(room => ({
        title: String(room.title || '').slice(0, 60),
        streamer: String(room.streamer || cast[0] || 'Streamer').slice(0, 24),
        viewers: Math.max(0, Number(room.viewers) || 0),
        category: String(room.category || 'Chat').slice(0, 16),
        messages: (Array.isArray(room.messages) ? room.messages : []).slice(0, 5).map(message => ({
            name: String(message.name || 'Viewer').slice(0, 20),
            text: String(message.text || '').slice(0, 100),
        })).filter(message => message.text),
    })).filter(room => room.title);
}

export async function generateDouban(kind = 'Book') {
    const cast = getCast().map(person => person.name);
    const json = await askJson([
        context(),
        cast.length ? 'People in this world: ' + cast.join(', ') : '',
        'Generate 5 Douban "' + kind + '" entries, each with a short review by someone in this world matching their personality and stance.',
        'Output JSON only: {"items":[{"title":"Title","creator":"Author/Director/Artist","rating":4.2,"review":"Short review","reviewer":"Reviewer","year":2024}]}',
    ].filter(Boolean).join('\n'), 'You generate Douban book/film/music entries for a story world. Write in English. Output JSON only.');
    return (Array.isArray(json.items) ? json.items : []).slice(0, 8).map(item => ({
        title: String(item.title || '').slice(0, 80),
        creator: String(item.creator || '').slice(0, 50),
        rating: Math.max(0, Math.min(5, Number(item.rating) || 4)),
        review: String(item.review || '').slice(0, 400),
        reviewer: String(item.reviewer || cast[0] || 'Netizen').slice(0, 24),
        year: Math.max(0, Number(item.year) || 0),
    })).filter(item => item.title);
}

export async function generateXianyu() {
    const cast = getCast().map(person => person.name);
    const json = await askJson([
        context(),
        cast.length ? 'People in this world: ' + cast.join(', ') : '',
        'Generate 6 secondhand listings (used items, gifts, books, electronics) with wear details and seller backstories.',
        'Output JSON only: {"items":[{"title":"Item","price":88,"condition":"Condition","seller":"Seller","desc":"Reason for selling","category":"Tech"}]}',
    ].filter(Boolean).join('\n'), 'You generate a secondhand marketplace for a story world. Write in English. Output JSON only.');
    return (Array.isArray(json.items) ? json.items : []).slice(0, 8).map(item => ({
        title: String(item.title || '').slice(0, 60),
        price: Math.max(1, Number(item.price) || 20),
        condition: String(item.condition || 'Gently Used').slice(0, 20),
        seller: String(item.seller || cast[0] || 'Local Seller').slice(0, 24),
        desc: String(item.desc || '').slice(0, 300),
        category: String(item.category || 'Lifestyle').slice(0, 16),
    })).filter(item => item.title);
}
