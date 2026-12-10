/**
 * AI 编排：手机里的回复、朋友圈、评论、主动来信、正文注入。
 * 全部走酒馆当前连接，用 generateRaw 在后台生成，不写进正文。
 */
import { generateText, storyContext, importantStoryContext, memoryContext, userName, findCharacter, worldBookText, setPhonePrompt, currentCharacter, allCharacters } from './st.js';
import {
    getSettings, getData, findThread, appendMessages, ensureThread, addMoment, addNote, saveNow,
    getCast, setCast, findPerson, setFeed, getFeed, getSelfProfile,
} from './store.js';
import {
    chatSystemPrompt, chatUserPrompt, momentsSystemPrompt, momentsUserPrompt,
    commentSystemPrompt, commentUserPrompt, proactivePrompt, parseChatReply, parseMoments,
    extractJson, phoneStateSummary, personaBlock, trim, castSystemPrompt, castUserPrompt,
} from './prompts.js';
import { powerRoster } from './roster.js';
import { powerOf, charmOf } from './power.js';
import { difficultyOf, relationOf } from './difficulty.js';
import { FEEDS } from './feed.js';
import { SOCIAL } from './social.js';
import { EXTRA } from './extra.js';
import {
    chatFloors, memoryCursor, bestDepth, plannedDepth, summarizeDue, saveMemoryEntry, memoryBlock,
} from './memory.js';
import { plotSystemPrompt, plotUserPrompt, plotFallback, toneOf } from './plot.js';
import { sparkSystemPrompt, sparkUserPrompt, sparkFallback, dateSystemPrompt, dateFallback } from './spark.js';
import { webSystemPrompt, webUserPrompt, webFallback } from './web.js';

const busy = new Set();

/** 把酒馆/接口的英文报错翻译成人话。 */
export function friendlyError(error) {
    const raw = String(error?.message || error || '').trim();
    if (/No message generated/i.test(raw)) return 'Model returned no content: check SillyTavern API settings or try another model';
    if (/\b404\b|Not Found/i.test(raw)) return 'API endpoint returned 404: check API URL and model name';
    if (/\b401\b|invalid.*key|unauthorized/i.test(raw)) return 'Invalid or expired API Key';
    if (/\b429\b|rate limit/i.test(raw)) return 'Rate limit reached, please try again shortly';
    if (/\b403\b|forbidden/i.test(raw)) return 'API Key lacks permission or request was blocked';
    if (/timeout|超时/i.test(raw)) return raw || 'Generation timed out, please try again';
    if (/未知错误|unknown error/i.test(raw)) return 'Unknown API error: check API URL/model or switch models';
    return raw || 'Generation failed';
}
export const aiEvents = new EventTarget();

function emit(type, detail) {
    try { aiEvents.dispatchEvent(new CustomEvent(type, { detail })); } catch { /* ignore */ }
}

export function isBusy(threadId) {
    return busy.has(threadId);
}

export function anyBusy() {
    return busy.size > 0;
}

function contactCandidates() {
    const names = [];
    const add = n => { const s = String(n || '').trim(); if (s && !names.includes(s)) names.push(s); };
    for (const person of getCast()) add(person.name);
    for (const thread of getData().threads) for (const m of thread.members) add(m);
    if (!names.length) {
        const current = currentCharacter();
        if (current?.group) for (const m of current.members || []) add(m);
        else add(current?.name);
    }
    return names;
}

function allContactCandidates() {
    const names = contactCandidates();
    for (const person of getCast()) if (!names.includes(person.name)) names.push(person.name);
    return names.slice(0, 10);
}

/** 让某个会话的人回消息。返回新增的消息数组。 */
export async function replyToThread(threadId, { proactive = false } = {}) {
    const thread = findThread(threadId);
    if (!thread) throw new Error('Conversation not found');
    if (busy.has(threadId)) return [];
    busy.add(threadId);
    emit('typing', { threadId, typing: true });
    try {
        const settings = getSettings();
        const user = userName();
        const story = importantStoryContext(80, 500);
        const memory = memoryContext(12);
        const members = thread.members;
        const worldCard = currentCharacter();
        const world = worldCard?.group ? worldCard.name : (worldCard?.name || '');
        const card = findCharacter(worldCard?.name) || worldCard;
        const person = findPerson(members[0]);
        let system = chatSystemPrompt({ thread, person, world, card, settings, user, story, memory, reply: !proactive });
        if (members.length > 1) {
            const blocks = [];
            for (const name of members.slice(0, 4)) {
                const member = findPerson(name);
                const block = member
                    ? [member.role && 'Role: ' + member.role, member.desc, member.style && 'Speech style: ' + member.style].filter(Boolean).join('\n')
                    : personaBlock(name, findCharacter(name));
                if (block) blocks.push('【' + name + '】\n' + block);
            }
            if (blocks.length) system += '\n\n[Group Member Profiles]\n' + blocks.join('\n\n');
        }
        const prompt = proactive
            ? proactivePrompt({ thread, user, story })
            : chatUserPrompt({ thread, user, limit: 24, story, memory });
        let raw = '';
        try {
            raw = await generateText({ system, prompt, length: proactive ? Math.min(220, settings.ai.length) : settings.ai.length });
        } catch (error) {
            if (proactive) return [];
            console.warn('[Mirage Phone] Generation failed, using local fallback', error);
            const last = [...(thread.msgs || [])].reverse().find(msg => msg.from === 'me')?.text || '';
            const fallback = localReply(thread, last);
            const saved = appendMessages(threadId, fallback.map(m => ({ ...m, from: 'them' })), { unread: true });
            emit('reply', { threadId, messages: saved });
            return saved;
        }
        const messages = parseChatReply(raw, {
            members,
            fallbackSender: members[0],
            max: proactive ? 4 : 7,
        });
        if (!messages.length) {
            if (!proactive) emit('empty', { threadId });
            return [];
        }
        const saved = appendMessages(threadId, messages.map(m => ({ ...m, from: 'them' })), { unread: true });
        emit('reply', { threadId, messages: saved });
        return saved;
    } finally {
        busy.delete(threadId);
        emit('typing', { threadId, typing: false });
    }
}

function localReply(thread, lastText = '') {
    const name = thread.members?.[0] || 'Contact';
    const text = String(lastText || '');
    const asks = /[?？]|how|what|where|who|when|why|吗|呢|怎么|什么|哪|谁/i.test(text);
    const lines = asks
        ? ['I\'m here. Just checked my phone.', 'Got it, give me a moment.']
        : ['Okay, got it.', 'Just saw this—let\'s talk in a bit.'];
    const pick = lines[Math.floor(Math.random() * lines.length)];
    return [{ sender: name, type: 'text', text: pick, ts: Date.now() }];
}

/** 生成朋友圈。 */
export async function generateMoments(count = 4) {
    const settings = getSettings();
    const data = getData();
    const user = userName();
    const contacts = allContactCandidates();
    if (!contacts.length) throw new Error('Open a character in SillyTavern first, or add someone in Contacts');
    const story = storyContext(80, 340);
    const memory = memoryContext(12);
    const recent = data.moments.slice(0, 6).map(m => m.text);
    const system = momentsSystemPrompt({ contacts, user, story, memory });
    const prompt = momentsUserPrompt({ count: Math.max(1, Math.min(5, count)), recent });
    const raw = await generateText({ system, prompt, length: Math.min(700, 140 * count) });
    const posts = parseMoments(raw, { contacts, user, max: count });
    if (!posts.length) throw new Error('No posts generated this time, please try again');
    const created = [];
    for (const post of posts) {
        const moment = addMoment({ author: post.author, text: post.text, likes: post.likes, comments: post.comments.map(c => ({ ...c, ts: Date.now() })) });
        if (moment) created.push(moment);
    }
    emit('moments', { created });
    return created;
}

/** 用户发动态后，好友来点赞评论。 */
export async function commentOnMoment(momentId) {
    const data = getData();
    const moment = data.moments.find(m => m.id === momentId);
    if (!moment) throw new Error('Post not found');
    const contacts = allContactCandidates().filter(n => n !== moment.author);
    if (!contacts.length) return { likes: [], comments: [] };
    const system = commentSystemPrompt({ contacts, user: moment.author, memory: memoryContext(10) });
    const prompt = commentUserPrompt({ text: moment.text, user: moment.author });
    const raw = await generateText({ system, prompt, length: 220 });
    const json = extractJson(raw) || {};
    const likes = (Array.isArray(json.likes) ? json.likes : []).map(String).filter(n => contacts.includes(n));
    const comments = (Array.isArray(json.comments) ? json.comments : []).map(c => ({
        by: String(c?.by || '').trim(),
        text: String(c?.text || '').trim(),
    })).filter(c => c.text && c.by);
    if (likes.length) moment.likes = [...new Set([...moment.likes, ...likes])].slice(0, 30);
    for (const c of comments.slice(0, 4)) {
        moment.comments.push({ id: Math.random().toString(36).slice(2, 10), by: contacts.includes(c.by) ? c.by : contacts[0], text: c.text.slice(0, 300), ts: Date.now() });
    }
    moment.comments = moment.comments.slice(-30);
    saveNow('data');
    emit('moments', { updated: momentId });
    return { likes, comments };
}

/** 剧情之后，角色可能主动发来消息。 */
export async function runProactive({ force = false } = {}) {
    const settings = getSettings();
    const data = getData();
    if (!settings.proactive.enabled && !force) return null;
    const now = Date.now();
    const meta = data.meta;
    if (!force) {
        if (now - (meta.lastProactive || 0) < settings.proactive.cooldown * 1000) return null;
        const recent = (meta.proactiveTimes || []).filter(t => now - t < 3600_000);
        if (recent.length >= settings.proactive.perHour) return null;
    }
    meta.lastProactive = now;
    meta.proactiveTimes = [...(meta.proactiveTimes || []).filter(t => now - t < 3600_000), now].slice(-20);
    saveNow('data');

    const current = currentCharacter();
    let target = null;
    const candidates = data.threads.filter(t => !t.muted && t.msgs.length);

    // 魅力决定"谁会主动来找你"：魅力越高，身份越高的人越先动手
    let myCharm = 0;
    try {
        const me = getSelfProfile() || {};
        myCharm = charmOf({ name: userName() || 'Me', power: me.power });
    } catch { /* ignore */ }
    const statusOf = name => {
        try {
            return difficultyOf({ name, role: findPerson(name)?.role || '', desc: findPerson(name)?.desc || '' }).score;
        } catch { return 50; }
    };

    if (candidates.length) {
        const recent = [...candidates].sort((a, b) => (b.updated || 0) - (a.updated || 0));
        let pool = recent;
        if (myCharm >= 60) {
            // 魅力够高：优先让"难搞的人"主动，而不是永远最近聊过的那个
            const weighted = recent.map(thread => {
                const name = (thread.people || [])[0] || thread.name || '';
                const status = statusOf(name);
                const bonus = Math.max(0, myCharm - status) / 100;
                return { thread, score: status * (0.6 + bonus) + (thread.updated || 0) / 1e13 };
            }).sort((a, b) => b.score - a.score);
            pool = weighted.map(item => item.thread);
        }
        const last = pool[0];
        if (!last) return null;
        const tail = last.msgs[last.msgs.length - 1];
        if (!tail || (tail.from === 'them' && now - tail.ts < 20 * 60000)) return null;
        target = last;
    } else if (myCharm >= 70) {
        // 还没有聊天记录：高魅力会让身份最高的那个人先来打招呼
        const cast = (getCast() || []).filter(person => person?.name);
        const best = [...cast].sort((a, b) => statusOf(b.name) - statusOf(a.name))[0];
        if (best) target = ensureThread([best.name]);
    } else if (current && !current.group && current.name) {
        target = ensureThread([current.name]);
    }
    if (!target) return null;
    try {
        const messages = await replyToThread(target.id, { proactive: true });
        return messages.length ? { threadId: target.id, messages } : null;
    } catch (error) {
        console.warn('[Mirage Phone] Proactive message failed', error);
        return null;
    }
}

/** 把手机里的消息摘要注入正文。 */
function relevantHearts(data) {
    const all = getFeed('heart')?.items || [];
    if (!all.length) return [];
    const recent = storyContext(8, 320).map(line => line.text).join(' ');
    const threads = (data.threads || []).slice(0, 4).flatMap(thread => thread.members || []);
    const active = all.filter(person => person.name && (recent.includes(person.name) || threads.includes(person.name)));
    if (active.length) return active.slice(0, 4);
    // 最近剧情没提到任何人时，只带上好感最高的两个人，避免无关注入
    return [...all].sort((a, b) => (Number(b.affection) || 0) - (Number(a.affection) || 0)).slice(0, 2);
}

export function recentOtherChats() {
    const lines = [];
    const clean = (value) => String(value || '').replace(/\s+/g, ' ').trim().slice(0, 70);

    const telegram = getFeed('telegram')?.chats || [];
    for (const chat of telegram.slice(0, 4)) {
        const msgs = (chat.messages || []).slice(-5);
        if (!msgs.length) continue;
        const body = msgs.map(msg => (msg.mine || msg.name === userName() ? userName() : (msg.name || chat.name)) + '：' + clean(msg.text)).join(' / ');
        lines.push('· Telegram「' + chat.name + '」' + (chat.style ? '（' + chat.style + '）' : '') + '：' + body);
    }

    const signal = getFeed('signal')?.items || [];
    for (const chat of (Array.isArray(signal) ? signal : []).slice(0, 4)) {
        const msgs = (chat.messages || []).slice(-4);
        if (!msgs.length) continue;
        const body = msgs.map(msg => (msg.mine ? userName() : (msg.name || chat.name)) + '：' + clean(msg.text)).join(' / ');
        lines.push('· Signal「' + chat.name + '」' + (chat.style ? '（' + chat.style + '）' : '') + '：' + body);
    }

    const discord = getFeed('discord')?.servers || [];
    for (const server of discord.slice(0, 3)) {
        for (const channel of (server.channels || []).slice(0, 2)) {
            const msgs = (channel.messages || []).slice(-2);
            if (!msgs.length) continue;
            const body = msgs.map(msg => (msg.author || 'User') + ': ' + clean(msg.text)).join(' / ');
            lines.push('· Discord「' + server.name + ' / #' + channel.name + '」：' + body);
        }
    }

    const dating = getData().dating?.chats || {};
    for (const [name, chat] of Object.entries(dating).slice(0, 4)) {
        const msgs = (chat?.messages || []).slice(-4);
        if (!msgs.length) continue;
        const body = msgs.map(msg => (msg.from === 'me' ? userName() : name) + '：' + clean(msg.text || msg.url || '')).join(' / ');
        lines.push('- Dating "' + name + '": ' + body);
    }

    const emails = getFeed('gmail')?.emails || [];
    for (const mail of emails.filter(item => item.replies?.length).slice(0, 3)) {
        const body = mail.replies.slice(-2).map(reply => (reply.mine ? userName() : (reply.from || mail.from)) + '：' + clean(reply.text)).join(' / ');
        lines.push('· Gmail「' + mail.subject + '」：' + body);
    }
    return lines.slice(0, 20);
}

/** 从夜约私聊里识别"约在哪里做什么"，让正文能接上这件事。 */
/** 解析「几点」：21:30 / 九点半 / 晚上10点 → 分钟数，用于排序 */
function parseTime(text) {
    const src = String(text || '');
    let h = null, m = 0;
    const hm = src.match(/(\d{1,2})[:：](\d{2})/);
    if (hm) { h = Number(hm[1]); m = Number(hm[2]); }
    if (h === null) {
        const cn = src.match(/([一二三四五六七八九十两]{1,3}|\d{1,2})\s*(?:点|时)(半|\d{1,2})?/);
        if (cn) {
            const table = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
            const raw = cn[1];
            if (/^\d+$/.test(raw)) h = Number(raw);
            else if (raw === '十一') h = 11;
            else if (raw === '十二') h = 12;
            else if (raw.startsWith('十')) h = 10 + (table[raw[1]] || 0);
            else if (raw.endsWith('十')) h = (table[raw[0]] || 0) * 10;
            else h = table[raw] ?? null;
            if (cn[2] === '半') m = 30;
            else if (/^\d+/.test(cn[2] || '')) m = Number((cn[2] || '').match(/\d+/)[0]);
        }
    }
    if (h === null) return null;
    if (/下午|晚上|傍晚|夜|pm/i.test(src) && h < 12) h += 12;
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return h * 60 + m;
    return null;
}

/** 从夜约私聊识别「谁 / 在哪 / 几点 / 几号房」，按时间排序后交给正文。 */
export function datingAppointments(data) {
    const chats = data?.dating?.chats || {};
    const placeRe = /([\u4e00-\u9fa5A-Za-z0-9]{2,10}(?:酒店|宾馆|旅馆|公寓|民宿|会所|酒吧|房间|号房))/g;
    const roomRe = /([0-9一二三四五六七八九十百]{1,4})\s*号房|([0-9]{2,4})\s*房/;
    const found = [];
    for (const [name, chat] of Object.entries(chats)) {
        const messages = Array.isArray(chat?.messages) ? chat.messages.slice(-16) : [];
        if (!messages.length) continue;
        let place = '', when = null, room = '';
        for (const message of messages) {
            const text = String(message.text || '');
            const hits = text.match(placeRe);
            if (hits && hits.length) place = hits[hits.length - 1];
            const t = parseTime(text);
            if (t !== null) when = t;
            const rm = text.match(roomRe);
            if (rm) room = 'Room ' + (rm[1] || rm[2] || '');
        }
        if (!place) continue;
        found.push({ who: name, place, when, room });
    }
    found.sort((a, b) => (a.when === null ? 9999 : a.when) - (b.when === null ? 9999 : b.when));
    return found.slice(0, 4).map(item => {
        const clock = item.when === null
            ? 'Time TBD'
            : String(Math.floor(item.when / 60)).padStart(2, '0') + ':' + String(item.when % 60).padStart(2, '0');
        const where = item.place + (item.room ? ' ' + item.room : '');
        return '- ' + clock + ' meeting "' + item.who + '" at ' + where
            + ' (agreed in DM; when the story reaches this place or time, treat it as meeting ' + item.who + ').';
    });
}

/** 双向：正文出现约定地点时，把赴约写回夜约私聊。 */
export function syncStoryToDating(data, storyLines = []) {
    const chats = data?.dating?.chats || {};
    const places = [];
    for (const [name, chat] of Object.entries(chats)) {
        for (const message of (chat.messages || []).slice(-16)) {
            const hits = String(message.text || '').match(/([\u4e00-\u9fa5A-Za-z0-9]{2,10}(?:酒店|宾馆|旅馆|公寓|民宿|会所|酒吧))/g);
            if (hits) places.push({ name, place: hits[hits.length - 1] });
        }
    }
    if (!places.length || !storyLines.length) return 0;
    const storyText = storyLines.map(line => String(line.text || '')).join('\n');
    let touched = 0;
    const seen = new Set();
    for (const item of places) {
        if (seen.has(item.name) || storyText.indexOf(item.place) === -1) continue;
        seen.add(item.name);
        const chat = chats[item.name];
        if (!chat || !Array.isArray(chat.messages)) continue;
        const last = chat.messages[chat.messages.length - 1];
        if (last && last.storyEcho && last.place === item.place) continue;
        chat.messages.push({
            from: item.name,
            text: '(In the story you went to ' + item.place + '—I\'m waiting here for you.)',
            ts: Date.now(),
            storyEcho: true,
            place: item.place,
        });
        touched += 1;
    }
    return touched;
}

export function refreshInjection() {
    const settings = getSettings();
    const data = getData();
    const memoryText = settings.memory?.inject === false ? '' : memoryBlock({
        limit: Number(settings.memory?.limit) || 4,
        people: (data.world?.cast || []).map(person => person.name),
    });
    const base = phoneStateSummary({ threads: data.threads, user: userName(), hearts: relevantHearts(data), selfProfile: getSelfProfile(), worldProfile: data.worldInfo || null, extras: recentOtherChats(), power: powerRoster({ selfProfile: getSelfProfile() }) });
    // 双向同步：正文里出现了约定地点，就写回夜约私聊
    try { syncStoryToDating(data, storyContext(14, 220)); } catch { /* ignore */ }
    const appointments = datingAppointments(data);
    const withDates = appointments.length
        ? base + '\n\n[Dates Agreed in Dating DMs]\n' + appointments.join('\n')
        : base;
    const text = memoryText ? (withDates + '\n\n' + memoryText) : withDates;
    setPhonePrompt(text, { depth: settings.inject.depth, enabled: settings.inject.enabled && !!text });
    return text;
}

export function previewInjection() {
    const data = getData();
    return phoneStateSummary({ threads: data.threads, user: userName(), hearts: relevantHearts(data), extras: recentOtherChats(), power: powerRoster({ selfProfile: getSelfProfile() }) });
}

/**
 * 从当前角色卡里找出这个世界里的人。
 * 用户说的是「和卡里的人物聊天」，所以人物是手机通讯录的基本单位。
 */
export async function extractCast() {
    const current = currentCharacter();
    if (!current) throw new Error('Open a character card in SillyTavern first');
    if (current.group) throw new Error('Group cards are not supported for cast extraction yet; select a single character card');
    const user = userName();
    const card = findCharacter(current.name) || current;
    const memory = memoryContext(12);
    const story = importantStoryContext(80, 840);
    const raw = await generateText({
        system: castSystemPrompt({ user }),
        prompt: castUserPrompt({ card, story, memory, user }),
        length: 1500,
        json: true,
    });
    const json = extractJson(raw);
    const people = Array.isArray(json?.people) ? json.people : [];
    if (!people.length) throw new Error('No characters extracted this time; try another model');
    const cast = people
        .map(person => ({
            name: String(person?.name || '').trim(),
            role: String(person?.role || '').trim(),
            relation: String(person?.relation || '').trim(),
            desc: String(person?.desc || person?.persona || '').trim(),
            style: String(person?.style || '').trim(),
        }))
        .filter(person => person.name && person.name !== user)
        .slice(0, 8);
    if (!cast.length) throw new Error('No characters found to add to Contacts');

    // 已有的人以"第一次认出来的"为准：模型后面把货车司机说成屠夫，也不许改掉
    const existing = new Map(getCast().map(person => [person.name, person]));
    const merged = cast.map(person => {
        const prev = existing.get(person.name);
        if (!prev) return person;
        return {
            ...prev,
            role: prev.role || person.role,
            relation: prev.relation || person.relation,
            desc: prev.desc || person.desc,
            style: prev.style || person.style,
        };
    });
    // 新一版没提到的人也别丢
    for (const person of existing.values()) {
        if (!merged.some(item => item.name === person.name)) merged.push(person);
    }
    // 主角本人的描述以角色卡为准（比模型猜的可靠）
    const cardName = String(card?.name || '').trim();
    if (cardName) {
        const target = merged.find(item => item.name === cardName);
        const cardText = String(card?.description || card?.persona || '').trim();
        if (target && cardText && cardText.length > String(target.desc || '').length) {
            target.desc = cardText.slice(0, 1200);
        }
    }
    return setCast(merged, { extracted: true });
}

/** 应用商店里的内容类 App：拉一次新内容。 */
export async function generateFeed(appId) {
    const config = FEEDS[appId];
    if (!config) throw new Error('App not found');
    const user = userName();
    const current = currentCharacter();
    const world = current?.group ? current.name : (current?.name || '');
    const people = getCast().map(person => person.name);
    const story = storyContext(80, 340);
    const memory = memoryContext(12);
    const system = config.system({ world, people, user, story, memory });
    const prompt = config.prompt({ count: config.count, people });
    const raw = await generateText({ system, prompt, length: 1500, json: true });
    const items = config.parse(raw);
    const empty = !items
        || (Array.isArray(items) && !items.length)
        || (!Array.isArray(items) && !(items.posts?.length || items.hot?.length));
    if (empty) throw new Error('Nothing generated this time, refresh to try again');
    setFeed(appId, items);
    return items;
}

/** 启程：摇一次剧情推进。 */
export async function advancePlot(toneId) {
    const user = userName();
    const current = currentCharacter();
    const world = current?.group ? current.name : (current?.name || '');
    const people = getCast().map(person => person.name);
    const story = storyContext(5, 220);
    const data = getData();
    const recent = data.plot?.history?.[0] || null;
    const raw = await generateText({
        system: plotSystemPrompt({ world, people, user }),
        prompt: plotUserPrompt({ tone: toneId, story, recent }),
        length: 1100,
        json: true,
    });
    const json = extractJson(raw);
    if (!json || !(json.title || json.scene)) {
        return plotFallback({ tone: toneId, world, people, story });
    }
    return {
        tone: toneOf(toneId).id,
        title: String(json.title || '').slice(0, 80),
        scene: String(json.scene || '').slice(0, 600),
        hook: String(json.hook || '').slice(0, 400),
        twist: String(json.twist || '').slice(0, 60),
        options: (Array.isArray(json.options) ? json.options : []).slice(0, 4).map(String),
    };
}

/** 相遇：按描述找几个候选人。 */
let sparkFallbackCursor = 0;
/** 最近一次匹配的结果来源与错误，给界面显示用 */
export const sparkDebug = { source: '', error: '' };

export async function findMatches({ description = '', vibes = [] } = {}) {
    const user = userName();
    const current = currentCharacter();
    const world = current?.group ? current.name : (current?.name || '');
    const castList = (() => {
        const list = [];
        try { list.push(...getCast().filter(person => person?.name)); } catch { /* ignore */ }
        try {
            const fromData = (getData()?.world?.cast || []).filter(person => person?.name)
                .map(person => ({ name: person.name, role: person.role || '', desc: person.desc || '', tags: person.tags || [] }));
            for (const person of fromData) {
                if (!list.some(item => item.name === person.name)) list.push(person);
            }
        } catch { /* ignore */ }
        return list;
    })();
    const people = castList.map(person => person.name);
    // 用户点名了角色卡里已有的人：直接把这个人做出来，不用等"遇见"
    const asked = String(description || '').trim();
    // 先按名字在 cast 里找，找不到就去所有角色卡里找（哪怕她还没出现在当前剧情里）
    const norm = text => String(text || '').replace(/[\s·・.、,，。!！?？"'“”「」『』【】()（）]/g, '').toLowerCase();
    const askedNorm = norm(asked);
    const nameHit = (list, person) => {
        const name = norm(person?.name);
        if (!askedNorm || !name) return false;
        if (askedNorm.includes(name)) return true;
        // 名字被截短/加后缀也认（比如 绘梨衣酱 / 绘梨衣同学）
        if (name.length >= 2 && name.includes(askedNorm) && askedNorm.length >= 2) return true;
        // 去姓：只留最后 2-3 个字再比一次
        const tail = name.slice(-2);
        return tail.length === 2 && askedNorm.includes(tail) && name.length >= 2;
    };
    let named = castList.find(person => nameHit(castList, person)) || null;
    if (!named && asked) {
        try {
            const cards = allCharacters() || [];
            const normCard = text => String(text || '').replace(/[\s·・.、,，。!！?？"'“”「」『』【】()（）]/g, '').toLowerCase();
            const hit = cards.find(card => {
                const name = normCard(card?.name);
                return name && (askedNorm.includes(name) || name.includes(askedNorm) && askedNorm.length >= 2);
            });
            if (hit) {
                named = {
                    name: hit.name,
                    role: String(hit.personality || '').slice(0, 20),
                    desc: [hit.description, hit.scenario].filter(Boolean).join('\n').slice(0, 400),
                    tags: String(hit.personality || '').split(/[、,，\s]+/).filter(Boolean).slice(0, 10),
                };
            }
        } catch { /* ignore */ }
    }
    if (named) {
        try {
        const namedCandidate = {
            id: 'c' + Date.now().toString(36) + 'n',
            name: named.name,
            age: '',
            job: String(named.role || '').slice(0, 40),
            tags: [named.role, ...(Array.isArray(named.tags) ? named.tags : [])]
                .map(tag => String(tag || '').trim()).filter(Boolean).slice(0, 10),
            bio: String(named.desc || named.role || 'Someone you met in the character card.').slice(0, 400),
            appearance: '',
            background: '',
            boundaries: '',
            must: [named.name],
            opening: 'Were you looking for me?',
            tone: 'mystery',
            known: true,
        };
        // 其他人继续交给模型生成，名单里保留这个名字
        const rest = await findMatchesWithCastExcluded({ description: asked, vibes, exclude: [named.name], castList });
        return [namedCandidate, ...rest].slice(0, 4);
        } catch (error) {
            console.warn('[Spark] Targeted generation failed, falling back:', error);
        }
    }
    // 只有真的在卡/名单里找到人名才算"点名"；「贵族」「皇女」这类是描述不是名字
    const looksLikeName = false;
    if (!named && looksLikeName) {
        named = { name: asked, role: '', desc: 'Specifically requested by the user.', tags: [] };
    }

    let raw = '';
    try {
        try {
            raw = await generateText({
                system: sparkSystemPrompt({ world, people, user }) + (named ? '\nCandidate name MUST be: ' + named.name : ''),
                prompt: sparkUserPrompt({ description, vibes }),
                length: 1600,
                json: true,
            });
        } catch (jsonModeError) {
            // 有些后端不支持 JSON 模式：退回普通生成，再自己抠 JSON
            console.warn('[Spark] JSON mode failed, falling back to standard generation:', jsonModeError?.message || jsonModeError);
            raw = await generateText({
                system: sparkSystemPrompt({ world, people, user }) + (named ? '\nCandidate name MUST be: ' + named.name : ''),
                prompt: sparkUserPrompt({ description, vibes }),
                length: 1600,
                json: false,
            });
        }
    } catch (error) {
        // 模型没回：也要按用户点的名字给出这个人，不能拿默认名单糊弄
        sparkDebug.source = 'fallback';
        sparkDebug.error = String(error?.message || error || '');
        console.warn('[Spark] Generation failed, using fallback roster:', sparkDebug.error);
        const forced = named?.name || '';
        sparkFallbackCursor += 1;
        const pool = sparkFallback({ description, vibes, offset: sparkFallbackCursor * 3 }).candidates;
        if (!forced) return pool;
        const local = {
            id: 'c' + Date.now().toString(36) + 'f',
            name: forced,
            age: '',
            job: named?.role || 'Someone you wanted to meet',
            tags: (named?.tags || []).length ? named.tags.slice(0, 10) : ['Mysterious', 'Aloof'],
            bio: named?.desc || ('Created a profile for "' + asked + '" while the model is offline.'),
            appearance: '',
            background: '',
            boundaries: '',
            must: [forced],
            opening: 'So you\'re the one who\'s been looking for me?',
            tone: 'mystery',
            known: true,
        };
        return [local, ...pool.filter(item => item.name !== forced)].slice(0, 4);
    }
    const json = extractJson(raw);
    const list = Array.isArray(json?.candidates) ? json.candidates : [];

    /** 难度下限：描述说「世界第一美人」就不该只有五六十 */
    const baselineOf = text => {
        const src = String(text || '');
        if (/世界第一|第一美|绝美|倾国|倾城|无双|无人能及|至高|顶级|最漂亮|最美/.test(src)) return 94;
        if (/高冷|冰山|禁欲|名门|贵族|女皇|女王|公主|圣女|长老|千金/.test(src)) return 84;
        if (/漂亮|好看|美|优秀|才华|有名|小有名/.test(src)) return 68;
        return 50;
    };
    const baseline = baselineOf(asked);
    const lift = (value, index) => {
        const base = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
        const floor = Math.max(baseline - index * 6, 0);
        return Math.max(base, Math.min(100, floor));
    };

    sparkDebug.source = list.length ? 'ai' : 'empty';
    sparkDebug.error = list.length ? '' : String(raw || '').slice(0, 120);
    if (!list.length) {
        sparkFallbackCursor += 1;
        return sparkFallback({ description, vibes, offset: sparkFallbackCursor * 3 }).candidates;
    }
    // 用户点了名字：第一个候选人必须叫这个名字
    if (named?.name && list[0]) list[0].name = named.name;
    return list.slice(0, 4).map((item, index) => {
        const difficulty = Number.isFinite(Number(item.difficulty))
            ? lift(item.difficulty, index)
            : lift(baseline - index * 6, index);
        return ({
        id: 'c' + Date.now().toString(36) + index,
        name: String(item.name || 'Someone').slice(0, 24),
        age: String(item.age || '').slice(0, 8),
        job: String(item.job || '').slice(0, 40),
        tags: (Array.isArray(item.tags) ? item.tags : [])
            .map(tag => String(tag || '').trim().slice(0, 12))
            .filter(Boolean)
            .slice(0, 10),
        bio: String(item.bio || '').slice(0, 400),
        appearance: String(item.appearance || '').slice(0, 200),
        background: String(item.background || '').slice(0, 200),
        boundaries: String(item.boundaries || '').slice(0, 200),
        must: (Array.isArray(item.must) ? item.must : []).map(String).slice(0, 5),
        opening: String(item.opening || '').slice(0, 200),
        tone: ['warm', 'danger', 'young', 'mature', 'mystery'].includes(item.tone) ? item.tone : 'warm',
        difficulty,
        });
    });
}

/** 相遇的辅助：点名某个人之后，用模型补齐剩下几个候选人。 */
async function findMatchesWithCastExcluded({ description = '', vibes = [], exclude = [] } = {}) {
    try {
        const current = currentCharacter();
        const world = current?.group ? current.name : (current?.name || '');
        const people = getCast().map(person => person.name).filter(name => !exclude.includes(name));
        const raw = await generateText({
            system: sparkSystemPrompt({ world, people, user: userName() })
                .replace('three candidates', 'candidates')
                + '\nDo not include these in this batch: ' + exclude.join(', '),
            prompt: sparkUserPrompt({ description, vibes }),
            length: 1600,
            json: true,
        });
        const json = extractJson(raw);
        const list = Array.isArray(json?.candidates) ? json.candidates : [];
        return list.slice(0, 3).map((item, index) => ({
            id: 'c' + Date.now().toString(36) + 'x' + index,
            name: String(item.name || 'Someone').slice(0, 24),
            age: String(item.age || '').slice(0, 8),
            job: String(item.job || '').slice(0, 40),
            tags: (Array.isArray(item.tags) ? item.tags : []).map(String).slice(0, 10),
            bio: String(item.bio || '').slice(0, 400),
            appearance: String(item.appearance || '').slice(0, 200),
            background: String(item.background || '').slice(0, 200),
            boundaries: String(item.boundaries || '').slice(0, 200),
            must: (Array.isArray(item.must) ? item.must : []).map(String).slice(0, 5),
            opening: String(item.opening || '').slice(0, 200),
            tone: ['warm', 'danger', 'young', 'mature', 'mystery'].includes(item.tone) ? item.tone : 'warm',
        }));
    } catch {
        return [];
    }
}

/** 相遇：安排一次约会。 */
export async function planDate(match) {
    const user = userName();
    const current = currentCharacter();
    const world = current?.group ? current.name : (current?.name || '');
    const person = findPerson(match.name) || { name: match.name, role: '', desc: '' };
    try {
        const raw = await generateText({
            system: dateSystemPrompt({ world, person, stage: match.stage, dates: match.dates?.length || 0, user }),
            prompt: 'Plan this meetup.' + (match.dates?.length ? ' Last time: ' + match.dates[match.dates.length - 1].title : ''),
            length: 900,
            json: true,
        });
        const json = extractJson(raw);
        if (json?.scene) {
            return {
                title: String(json.title || 'A Meetup').slice(0, 60),
                scene: String(json.scene).slice(0, 900),
                moment: String(json.moment || '').slice(0, 300),
            };
        }
    } catch { /* 用本地版本 */ }
    return dateFallback({ person, stage: match.stage });
}

/** 轻量聊天页（Telegram / Signal / Discord 私聊）里，让对方回一句。 */
/** 夜约的回复 token 数：设置里可调，默认 160。 */
export function datingTokens() {
    const raw = Number(getSettings()?.dating?.replyTokens);
    if (!Number.isFinite(raw) || raw <= 0) return 160;
    return Math.max(60, Math.min(1200, Math.round(raw)));
}

export async function replyInChat({ app = 'Chat', chat = {}, messages = [] } = {}) {
    const user = userName();
    const current = currentCharacter();
    const world = current?.name || '';
    const style = chat.style || '';
    const person = chat.name ? findPerson(chat.name) : null;
    const persona = person
        ? [person.role && 'Role: ' + person.role, person.desc, person.style && 'Speech style: ' + person.style].filter(Boolean).join('; ')
        : '';
    // 让私聊的人知道正文发生了什么，否则像两个互不相识的人
    const story = storyContext(24, 260).map(line => (line.isUser ? user : line.name) + '：' + line.text).join('\n');
    const recent = messages.slice(-10).map(line => (line.mine ? user : (line.name || chat.name)) + '：' + String(line.text || '').slice(0, 100)).join('\n');
    try {
        const raw = await generateText({
            system: [
                'You are roleplaying as a chat contact in this story world. Reply in English with a single message.',
                world ? 'World: ' + world : '',
                persona ? 'Your (' + (chat.name || 'Contact') + ') profile: ' + persona : '',
                person ? 'Personality anchors (must always hold regardless of familiarity or intimacy): ' +
                    [
                        person.role ? 'Base demeanor defined by role "' + person.role + '"' : '',
                        (person.tags || []).length ? 'Core traits: ' + (person.tags || []).slice(0, 6).join(', ') : '',
                        person.boundaries ? 'Boundaries: ' + person.boundaries : '',
                        'Aloof characters stay composed from start to finish—they may talk a bit more or allow closeness, but never suddenly turn clingy or overly bubbly.',
                        'Do not change speech cadence, word choice, or presence just because affection is high.',
                        'Stay true to character over pleasing the user: agree coolly rather than acting uncharacteristically warm.',
                    ].filter(Boolean).join('；') : '',
                style ? 'Speech style: ' + style : '',
                (() => {
                    try {
                        const me = getSelfProfile() || {};
                        const myPower = powerOf({ name: user, desc: me.personality || '', power: me.power });
                        const myCharm = charmOf({ name: user, power: me.power });
                        const herCharm = charmOf({ name: chat.name || 'Contact', desc: person?.desc || '' });
                        const herDefense = difficultyOf({ name: chat.name || 'Contact', role: person?.role || '', desc: person?.desc || '' }).score;
                        const myDefense = Math.max(10, Math.min(100, Math.round(herDefense * Math.min(1.4, myPower.score / 100 || 0.5))));
                        const relation = relationOf({ myCharm, myDefense, herCharm, herDefense });
                        return [
                            'Relationship stats (who is pursuing whom):',
                            '  My charm power ' + myPower.score + ', allure ' + myCharm + ', defense ' + myDefense,
                            '  Their charm power ' + powerOf({ name: chat.name || '', desc: person?.desc || '' }).score + ', allure ' + herCharm + ', defense ' + herDefense,
                            '  Current dynamic: ' + relation.text,
                            relation.key === 'simp' ? 'They will initiate and stay even if brushed off.' : '',
                            relation.key === 'win' ? 'They show clear interest and initiative while keeping their pride.' : '',
                        ].filter(Boolean).join('\n');
                    } catch { return ''; }
                })(),
                story ? 'Recent story events (both of you know):\n' + story.slice(-1200) : '',
                (app === 'Dating' || app === '夜约') ? [
        'This is a private DM on an adult hookup/dating app (Dating). Both sides know why they are here—not for a traditional romance.',
        'You posted your profile here intentionally and know what you want: be direct about interest, timing, place, and expectations.',
        'Keep the tone natural, flirty, and purposeful; do not act coy or suddenly talk about life philosophy.',
        'Do not break character or explain the app premise; just speak in tone.',
        'Reply length: around ' + datingTokens() + ' tokens, like real texting—no walls of text.',
    ].join('') : '',
                (app === 'Dating' || app === '夜约') ? 'Text like a real person; no narration or quotation marks.' : 'Reply with one short line (under 40 words), like real texting—no narration or quotation marks.',
            ].filter(Boolean).join('\n'),
            prompt: 'Chat history:\n' + recent + '\n\nYou are "' + (chat.name || 'Contact') + '". Send one reply.',
            length: (app === 'Dating' || app === '夜约') ? datingTokens() : 160,
        });
        const text = String(raw || '').split('\n').map(line => line.trim()).filter(Boolean).pop() || '';
        const maxChars = (app === 'Dating' || app === '夜约') ? Math.round(datingTokens() * 2.5) : 160;
        if (text) return text.replace(/^["「]|["」]$/g, '').slice(0, maxChars);
    } catch { /* 用兜底 */ }
    const fallback = ['Yeah, I\'m here.', 'Just saw this, give me a sec.', 'Got it.', 'Go ahead.'];
    return fallback[Math.floor(Math.random() * fallback.length)];
}

/** 浏览器：生成一个网页。 */
export async function browse(query) {
    const user = userName();
    const current = currentCharacter();
    const world = current?.group ? current.name : (current?.name || '');
    const people = getCast().map(person => person.name);
    const story = storyContext(80, 320);
    const memory = memoryContext(12);
    try {
        const raw = await generateText({
            system: webSystemPrompt({ world, people, user, story, memory }),
            prompt: webUserPrompt(query),
            length: 1200,
            json: true,
        });
        const json = extractJson(raw);
        if (json?.title) {
            return {
                url: String(query).slice(0, 80),
                title: String(json.title).slice(0, 100),
                summary: String(json.summary || '').slice(0, 300),
                sections: (Array.isArray(json.sections) ? json.sections : []).slice(0, 6).map(section => ({
                    h: String(section?.h || '').slice(0, 60),
                    p: String(section?.p || '').slice(0, 700),
                })),
                links: (Array.isArray(json.links) ? json.links : []).slice(0, 6).map(link => ({
                    title: String(link?.title || '').slice(0, 60),
                    url: String(link?.url || '').slice(0, 80),
                })),
                ts: Date.now(),
            };
        }
    } catch { /* 本地兜底 */ }
    return { ...webFallback({ query, world, people }), url: query, ts: Date.now() };
}

/** 自动总结：够 N 层就悄悄跑一次（失败不打扰）。 */
let autoMemoryBusy = false;
export async function autoSummarizeMemory() {
    if (autoMemoryBusy) return null;
    if (!summarizeDue()) return null;
    autoMemoryBusy = true;
    try {
        return await summarizeMemory({});
    } catch (error) {
        console.warn('[Mirage Phone] Auto-summary failed', error);
        return null;
    } finally {
        autoMemoryBusy = false;
    }
}

/** 把最近若干楼层总结成一条长期记忆（含隐藏楼层）。 */
export async function summarizeMemory({ turns = 0 } = {}) {
    const floors = chatFloors();
    if (!floors.length) throw new Error('No messages in this chat yet');
    const cursor = memoryCursor();
    const start = Math.max(0, Math.min(floors.length - 1, cursor));
    const available = Math.max(1, floors.length - start);
    const depth = Math.max(4, Math.min(120, Number(turns) || plannedDepth(available)));
    const slice = floors.slice(start, start + depth);
    if (slice.length < 4) throw new Error('Too few messages to summarize yet');
    const hiddenCount = slice.filter(item => item.hidden).length;
    const transcript = slice.map(item => {
        const who = item.isUser ? userName() : (item.name || 'Character');
        return '[#' + item.index + (item.hidden ? ' Hidden' : '') + '] ' + who + ': ' + item.text.replace(/\s+/g, ' ').slice(0, 600);
    }).join('\n');
    const current = currentCharacter();
    const world = current?.group ? current.name : (current?.name || '');
    const raw = await generateText({
        system: [
            'You are creating a long-term memory archive for a roleplay story—not a recap or continuation.',
            world ? 'World: ' + world : '',
            'Record only what actually happened and matters later: actions taken, relationship shifts, promises made, and open threads.',
            'Do not invent unstated motives; write "unspecified" if unclear.',
            'Output ONLY JSON: {"title":"Short title (under 8 words)","summary":"120-220 words in chronological order","facts":["3-6 short facts"],"people":["Characters present"]}',
        ].filter(Boolean).join('\n'),
        prompt: 'Story:\n' + transcript,
        length: 900,
        json: true,
    });
    const json = extractJson(raw);
    if (!json?.summary) throw new Error('Failed to generate summary; please try again');
    const entry = {
        id: 'mem-' + Date.now().toString(36),
        title: String(json.title || 'A Memory').slice(0, 40),
        text: String(json.summary).slice(0, 600),
        facts: (Array.isArray(json.facts) ? json.facts : []).map(item => String(item).slice(0, 60)).slice(0, 6),
        people: (Array.isArray(json.people) ? json.people : []).map(item => String(item).slice(0, 20)).slice(0, 8),
        from: slice[0].index,
        to: slice[slice.length - 1].index,
        hidden: hiddenCount,
        ts: Date.now(),
    };
    saveMemoryEntry(entry);
    saveNow('data');
    return entry;
}

/** 夜约：按圈子生成一批人（描述和需求都让模型写，不套模板）。 */
export async function generateDatingBoard({ group = 'Nearby', tier = 0, count = 10, self = null, query = '' } = {}) {
    const current = currentCharacter();
    const world = current?.group ? current.name : (current?.name || '');
    const cast = getCast();
    const people = cast.map(person => person.name);
    const castLines = cast.slice(0, 8).map(person => person.name + (person.role ? '（' + person.role + '）' : '') + (person.desc ? '：' + String(person.desc).slice(0, 60) : '')).join('\n');
    const cardText = String(current?.description || current?.persona || '').slice(0, 400);
    const worldBook = worldBookText(1200);
    const story = storyContext(40, 240).map(line => (line.isUser ? userName() : line.name) + '：' + line.text).join('\n');
    const levels = ['Everyday (students, baristas, office workers)', 'Nightlife (bartenders, models, singers)', 'High Society (heiresses, actresses, gallery owners)', 'Aristocracy (countesses, noble heirs, princesses)'];
    try {
        const raw = await generateText({
            system: [
                'You are generating nearby profiles for an adult dating/hookup app called "Dating".',
                'Everyone here posted their profile intentionally and knows what they want (one-night stand, FWB, sugar arrangement, meet & see)—write profiles and desires directly, not like a wholesome marriage agency.',
                query ? 'User is searching for "' + String(query).slice(0, 40) + '"—strictly match roles and vibes to this query.' : '',
                world ? 'World: ' + world : '',
                cardText ? 'Current character card:\n' + cardText : '',
                worldBook ? 'World lore (roles must fit this setting):\n' + worldBook : '',
                castLines ? 'Existing characters in this world (prioritize them with consistent roles):\n' + castLines : '',
                story ? 'Recent story:\n' + story.slice(-700) : '',
                self && Object.keys(self).length
                    ? 'Viewer profile: ' + [
                        self.name ? 'Name ' + self.name : '',
                        self.looks ? 'Looks ' + self.looks : '',
                        self.talk ? 'Charm ' + self.talk : '',
                        self.money ? 'Wealth ' + self.money : '',
                        self.family ? 'Status ' + self.family : '',
                        self.power ? 'Power ' + self.power : '',
                        self.intent ? 'Looking for ' + self.intent : '',
                        self.need ? 'Wants: ' + String(self.need).slice(0, 80) : '',
                        self.demand ? 'Requirements: ' + String(self.demand).slice(0, 80) : '',
                    ].filter(Boolean).join('；')
                    : '',
                'Match generated profiles to the viewer\'s tier.',
                'Each person needs: name, age, height (cm), build, role, intent, short bio, need, and demand.',
                'need = what they personally crave (under 100 chars, direct).',
                'demand = what they require in a partner (under 100 chars, candid).',
                'Write naturally like real app posts, never stiff or generic.',
                'Include fun contrasts: reserved professionals (teachers, doctors, seniors) can have bold desires.',
                'Output ONLY JSON: {"people":[{"name":"...","age":24,"height":168,"build":"Fit","role":"...","intent":"Tonight","desc":"...","need":"...","demand":"...","now":true}]}',
            ].filter(Boolean).join('\n'),
            prompt: 'Tier: ' + levels[Math.max(0, Math.min(3, tier))] + '. Generate ' + Math.max(8, count) + ' profiles (at least 8).',
            length: 1800,
            json: true,
        });
        const json = extractJson(raw);
        const list = Array.isArray(json?.people) ? json.people : [];
        return list.slice(0, 14).map((entry, index) => ({
            id: 'ai-' + Date.now().toString(36) + index,
            name: String(entry?.name || 'Anonymous').slice(0, 20),
            age: Math.max(18, Math.min(60, Number(entry?.age) || 24)),
            height: Math.max(140, Math.min(210, Number(entry?.height) || 168)),
            build: String(entry?.build || 'Fit').slice(0, 14),
            role: String(entry?.role || '').slice(0, 20),
            intent: String(entry?.intent || 'Tonight').slice(0, 16),
            when: String(entry?.when || 'Tonight').slice(0, 16),
            desc: String(entry?.desc || '').slice(0, 200),
            need: String(entry?.need || '').slice(0, 200),
            demand: String(entry?.demand || '').slice(0, 200),
            note: '',
            distance: (0.3 + index * 0.7).toFixed(1),
            now: !!entry?.now,
            mine: false,
        }));
    } catch {
        return [];
    }
}

/** 八卦区：读最近的正文，写成一堆网友爆料帖。 */
export async function generateGossip({ app = 'Weibo' } = {}) {
    const user = userName();
    const current = currentCharacter();
    const world = current?.group ? current.name : (current?.name || '');
    const people = getCast().map(person => person.name);
    const story = storyContext(60, 320).map(line => (line.isUser ? user : line.name) + '：' + line.text).join('\n');
    const memory = memoryContext(10).map(entry => String(entry.text || '').slice(0, 280)).filter(Boolean).join('\n');
    try {
        const raw = await generateText({
            system: [
                'You are posting in the gossip section of "' + app + '" for curious netizens.',
                world ? 'World: ' + world : '',
                people.length ? 'People in this world: ' + people.join(', ') : '',
                memory ? 'Background:\n' + memory : '',
                'Write 6 gossip posts based on the story below: catchy trending headlines, 30-80 word posts sounding like online rumors.',
                'Do not copy narration verbatim—frame as "heard that" or "someone spotted", with exaggeration or conflicting takes.',
                'Output ONLY JSON: {"posts":[{"title":"...","text":"...","author":"Handle","hot":"120K"}]}',
            ].filter(Boolean).join('\n'),
            prompt: 'Recent story:\n' + (story || '(Not much story yet—write local rumors from this world)'),
            length: 1200,
            json: true,
        });
        const json = extractJson(raw);
        const list = Array.isArray(json?.posts) ? json.posts : [];
        if (list.length) {
            return list.slice(0, 8).map((entry, index) => ({
                id: 'gp-' + Date.now().toString(36) + index,
                title: String(entry?.title || 'Word has it...').slice(0, 60),
                text: String(entry?.text || '').slice(0, 300),
                author: String(entry?.author || 'Anon').slice(0, 20),
                hot: String(entry?.hot || '').slice(0, 10),
                time: 'Just now',
            }));
        }
    } catch { /* 本地兜底 */ }
    const lines = (story || 'Quiet lately').split('\n').slice(-3);
    const authors = ['Bystander', 'City Insider', 'Anon Tip'];
    return lines.map((line, index) => ({
        id: 'gp-' + Date.now().toString(36) + index,
        title: ['Spotted', 'Heard', 'Rumor'][index % 3] + ': ' + String(line).slice(0, 26),
        text: 'Heard that ' + String(line).slice(0, 90) + '... Not sure if true, anyone know details?',
        author: authors[index % authors.length],
        hot: (Math.floor(Math.random() * 90) + 10) + 'K',
        time: 'Just now',
    }));
}

/** 浏览器：先出一个"搜索结果页"（一排排条目），点进去再生成正文。 */
export async function searchWeb(query) {
    const user = userName();
    const current = currentCharacter();
    const world = current?.group ? current.name : (current?.name || '');
    const people = getCast().map(person => person.name);
    const story = storyContext(80, 320);
    const memory = memoryContext(12);
    const value = String(query || '').slice(0, 80);
    try {
        const raw = await generateText({
            system: [
                webSystemPrompt({ world, people, user, story, memory }),
                'Act as a search engine results page (not full web pages). Output ONLY JSON:',
                '{"results":[{"site":"Wiki","title":"...","url":"...","snippet":"..."}],"related":["..."]}',
                'site must be one of: Wiki / Library / News / Forum / Q&A / Board / Official / Blog / Video / Maps.',
                'Return 8 to 10 specific results with 40-90 word snippets.',
            ].filter(Boolean).join('\n'),
            prompt: 'Search: ' + value,
            length: 1400,
            json: true,
        });
        const json = extractJson(raw);
        const list = Array.isArray(json?.results) ? json.results : [];
        if (list.length) {
            return {
                type: 'results',
                query: value,
                results: list.slice(0, 10).map((entry, index) => ({
                    site: String(entry?.site || 'Web').slice(0, 10),
                    title: String(entry?.title || 'Result ' + (index + 1)).slice(0, 80),
                    url: String(entry?.url || '').slice(0, 80),
                    snippet: String(entry?.snippet || '').slice(0, 180),
                })),
                related: (Array.isArray(json?.related) ? json.related : []).map(item => String(item).slice(0, 24)).slice(0, 6),
                ts: Date.now(),
            };
        }
    } catch { /* 本地兜底 */ }
    const sites = ['Wiki', 'Library', 'News', 'Forum', 'Q&A', 'Board'];
    return {
        type: 'results',
        query: value,
        results: sites.map(site => ({
            site,
            title: value + ' · ' + site,
            url: site + '.oldcity/' + encodeURIComponent(value.slice(0, 12)),
            snippet: site + ' entry for "' + value + '", including local accounts and recent updates.',
        })),
        related: [value + ' explained', value + ' latest', value + ' discussion'],
        ts: Date.now(),
    };
}

/** 商店里的社交 App：拉一次内容。 */
export async function generateSocial(appId) {
    const config = SOCIAL[appId];
    if (!config) throw new Error('App not found');
    const user = userName();
    const current = currentCharacter();
    const world = current?.group ? current.name : (current?.name || '');
    const people = getCast().map(person => person.name);
    const story = storyContext(80, 340);
    const raw = await generateText({
        system: config.system({ world, people, user, story }),
        prompt: config.prompt({ count: config.count }),
        length: 1400,
        json: true,
    });
    const items = config.parse(raw);
    if (!items.length) throw new Error('No content generated this time');
    setFeed(appId, items);
    return items;
}

/** Discord / Telegram / Spotify / Gmail。 */
export async function generateExtra(appId) {
    const config = EXTRA[appId];
    if (!config) throw new Error('App not found');
    const user = userName();
    const current = currentCharacter();
    const world = current?.group ? current.name : (current?.name || '');
    const people = getCast().map(person => person.name);
    const story = storyContext(80, 340);
    const memory = memoryContext(12);
    const raw = await generateText({ system: config.system({ world, people, user, story, memory }), prompt: config.prompt(), length: 1300, json: true });
    const parsed = config.parse(extractJson(raw) || {});
    const has = (parsed.servers?.length || parsed.chats?.length || parsed.tracks?.length || parsed.emails?.length);
    if (!has) throw new Error('No content generated this time');
    setFeed(appId, parsed);
    return parsed;
}

/** 从最近正文里找出公司名。 */
export async function extractCompanies() {
    const user = userName();
    const current = currentCharacter();
    const world = current?.group ? current.name : (current?.name || '');
    const story = storyContext(80, 300);
    const memory = memoryContext(8).map(item => String(item.text || '').slice(0, 400)).filter(Boolean).join('\n');
    const text = [memory, ...story.map(line => (line.isUser ? 'User' : line.name) + ': ' + line.text)].join('\n');
    if (!text) return [];
    try {
        const raw = await generateText({
            system: 'Extract companies, organizations, shops, or institutions mentioned in the story. Output ONLY JSON: {"companies":[{"name":"Name"}]}. Do not invent.',
            prompt: 'World: ' + world + '\nRecent story:\n' + text,
            length: 700,
            json: true,
        });
        const json = extractJson(raw);
        const list = Array.isArray(json?.companies) ? json.companies : [];
        if (list.length) return [...new Set(list.map(item => String(item?.name || '').trim()).filter(Boolean))].slice(0, 8);
    } catch { /* 用正则兜底 */ }
    const found = text.match(/[\u4e00-\u9fa5A-Za-z0-9]{2,10}(?:公司|集团|科技|银行|能源|传媒|制药|矿业|航空|地产|研究院|事务所|商会|店铺|书店)/g) || [];
    return [...new Set(found)].slice(0, 8);
}

/** 生成评论区：每个内容一套，风格可调。 */
export async function generateComments(item, app = 'Post') {
    const user = userName();
    const current = currentCharacter();
    const world = current?.group ? current.name : (current?.name || '');
    const people = getCast().map(person => person.name);
    const ai = getSettings().ai || {};
    const style = ai.commentStyle || 'Realistic';
    const tone = String(ai.commentTone || '').trim();
    const strength = Math.max(0, Math.min(500, Number(ai.commentStrength ?? 100))) / 100;
    const strengthText = strength <= 0.3
        ? 'Minimal styling—just casual passersby commenting.'
        : strength >= 3
            ? 'Push this style to the extreme in every single comment; exaggeration encouraged.'
            : 'Normal intensity—keep it natural and believable.';
    const story = storyContext(80, 340).map(line => (line.isUser ? user : line.name) + '：' + line.text).join('\n');
    const memory = memoryContext(12).map(entry => String(entry.text || '').slice(0, 500)).filter(Boolean).join('\n');
    const raw = await generateText({
        system: [
            'You are generating a comment section for "' + app + '" in a story world.',
            world ? 'World: ' + world : '',
            people.length ? 'People in this world: ' + people.join(', ') : '',
            memory ? 'Memory / Summary (background):\n' + memory : '',
            story ? 'Recent story (background):\n' + story : '',
            'Comment style: ' + style + (tone ? ' (' + tone + ')' : '') + ', intensity ' + Math.round(strength * 100) + '%.',
            'Intensity guide: ' + strengthText,
            'Write like real netizens: short, specific, reactive, no parroting the title.',
            'React naturally: if a claim sounds wild or unbelievable, commenters are skeptical, joke around, or demand proof unless the story already proved it.',
            
            
            'Include varied reactions—some believing, some roasting, some memeing.',
            'Use internet handles for names, not real character names.',
            'Output ONLY JSON: {"comments":[{"name":"Handle","text":"Comment","likes":12}]}',
        ].filter(Boolean).join('\n'),
        prompt: 'Title: ' + (item.title || '') + '\nBody: ' + String(item.text || item.desc || '').slice(0, 600) + '\nAuthor: ' + (item.author || '') + '\nGenerate 5 comments.',
        length: 900,
        json: true,
    });
    const json = extractJson(raw);
    const list = Array.isArray(json?.comments) ? json.comments : [];
    if (!list.length) throw new Error('No comments generated this time');
    return list.slice(0, 8).map((entry, index) => ({
        name: String(entry?.name || ('User' + (index + 1))).slice(0, 20),
        text: String(entry?.text || '').slice(0, 160),
        likes: Math.max(0, Number(entry?.likes) || 0),
    })).filter(entry => entry.text);
}

/** 备忘录里的「今天的日记」：用当前角色的口吻写最近发生的事。 */
export async function writeDiary() {
    const user = userName();
    const story = storyContext(80, 360);
    const memory = memoryContext(12).map(item => String(item.text || '').slice(0, 600)).filter(Boolean).join('\n');
    const current = currentCharacter();
    const who = current?.name || 'Me';
    if (!story.length) throw new Error('No story events to write about yet');
    const system = [
        'Write a personal diary entry as "' + who + '" for your own eyes only.',
        'First-person, natural, with sensory details, mood, weather, and passing thoughts.',
        'No chapter headings, no plot summary, and do not speak for "' + user + '".',
        'Length: 150 to 350 words.',
    ].join('\n');
    const prompt = (memory ? 'Memory / Summary:\n' + memory + '\n\n' : '') + 'Recent events:\n' + story.map(line => (line.isUser ? user : line.name) + ': ' + line.text).join('\n') +
        '\n\nWrite today\'s diary entry.';
    const raw = await generateText({ system, prompt, length: 700 });
    const text = String(raw || '').trim();
    if (!text) throw new Error('Nothing generated for today\'s diary');
    return addNote(text);
}

export function quoteForBring(thread) {
    const user = userName();
    if (!thread) return '';
    return [
        '[Phone Conversation]',
        user + ' and ' + thread.members.join(', ') + ' just chatted on the phone:',
        ...thread.msgs.filter(m => m.from !== 'sys').slice(-6).map(m => (m.from === 'me' ? user : (m.sender || thread.members[0])) + '：' + trim(m.text, 120)),
        'The upcoming story can naturally pick up from this conversation without verbatim repetition.',
    ].join('\n');
}