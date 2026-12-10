/**
 * 提示词与解析：把手机里的聊天记录、人设、剧情拼成请求，
 * 再把模型回来的文字拆成一条条真实的消息。
 * 这里全部是纯函数，方便单独测试。
 */

const TAG_RE = /^[\[【]\s*(image|photo|picture|voice\s*call|voice|call|red\s*packet|red\s*envelope|transfer|location|sticker|emoji|video|图片|照片|语音|红包|s?转账|转帐|位置|表情|语音通话|通话)[^\]】]*[\]】]\s*([\s\S]*)$/i;
const NAME_RE = /^\s*(?:\*\*)?([^：:\n]{1,24}?)(?:\*\*)?\s*[：:]\s*([\s\S]+)$/;

export function trim(text, max) {
    const s = String(text || '').replace(/\r/g, '').trim();
    return s.length > max ? s.slice(0, max) + '…' : s;
}

export function secondsToClock(sec) {
    const s = Math.max(1, Math.round(Number(sec) || 1));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

/** 模型偶尔会加 markdown 代码块或前后缀。 */
export function stripFence(text) {
    let out = String(text || '').trim();
    out = out.replace(/^\`\`\`[\w-]*\s*/i, '').replace(/\s*\`\`\`$/i, '');
    out = out.replace(/^<\/?[a-z][\w:-]*(?:\s[^>]*)?>/i, '').trim();
    return out;
}

export function stripQuotes(text) {
    let s = String(text || '').trim();
    for (let i = 0; i < 3; i++) {
        const before = s;
        s = s.replace(/^["'“”「『（(]+/, '').replace(/["'“”」』）)]+$/, '').trim();
        if (s === before) break;
    }
    return s;
}

function isEmojiOnly(text) {
    const s = String(text || '').trim();
    if (!s || s.length > 12) return false;
    try {
        return /^[\p{Extended_Pictographic}\u200d\uFE0F\s]+$/u.test(s);
    } catch {
        return /^[\u2600-\u27BF\s]+$/.test(s);
    }
}

/**
 * 把一行文字拆成 {type,text,meta}。
 * 支持：[图片] 描述 / [语音] 说的话 / [红包 ¥8.88] 祝福 / [转账 ¥52] 备注 / [位置] 地点 / [表情] 😊
 */
export function parseLine(line) {
    let raw = String(line || '').replace(/^\s*[-*•·]\s*/, '').trim();
    raw = raw.replace(/^\*\*(.*)\*\*$/s, '$1').trim();
    if (!raw) return null;

    const tag = raw.match(TAG_RE);
    if (tag) {
        let kind = tag[1].toLowerCase().trim();
        if (kind === '转账' || kind === 's转账' || kind === 's转帐' || kind === '转帐' || kind === 'transfer') kind = 'transfer';
        if (kind === 'image' || kind === 'photo' || kind === 'picture' || kind === '图片' || kind === '照片') kind = 'photo';
        if (kind === 'voice' || kind === 'voice call' || kind === 'call' || kind === '语音' || kind === '语音通话' || kind === '通话') kind = 'voice';
        if (kind === 'red packet' || kind === 'red envelope' || kind === '红包') kind = 'redpacket';
        if (kind === 'location' || kind === '位置') kind = 'location';
        if (kind === 'sticker' || kind === 'emoji' || kind === '表情') kind = 'sticker';
        const rest = tag[2].trim();
        const inside = raw.match(/^[\[【]([^\]】]*)[\]】]/)?.[1] || '';
        if (kind === 'photo') return { type: 'photo', text: stripQuotes(rest) || 'A photo', meta: { caption: stripQuotes(rest) } };
        if (kind === 'voice') {
            const secs = Math.min(60, Math.max(2, Math.round((stripQuotes(rest).length || 8) * 0.35)));
            return { type: 'voice', text: stripQuotes(rest), meta: { sec: secs } };
        }
        if (kind === 'redpacket') {
            const amount = Number((inside.match(/[$¥￥]\s*([\d.]+)/) || inside.match(/([\d.]+)/) || [])[1] || 0);
            return { type: 'redpacket', text: stripQuotes(rest) || 'Best wishes!', meta: { amount: amount > 0 ? amount : 6.66 } };
        }
        if (kind === 'transfer') {
            const amount = Number((inside.match(/[$¥￥]\s*([\d.]+)/) || inside.match(/([\d.]+)/) || [])[1] || 0);
            return { type: 'transfer', text: stripQuotes(rest) || 'Transfer', meta: { amount: amount > 0 ? amount : 20 } };
        }
        if (kind === 'location') return { type: 'location', text: stripQuotes(rest) || 'Somewhere', meta: {} };
        if (kind === 'sticker') return { type: 'sticker', text: stripQuotes(rest) || '😊', meta: {} };
    }

    const text = stripQuotes(raw);
    if (!text) return null;
    if (isEmojiOnly(text)) return { type: 'sticker', text, meta: {} };
    return { type: 'text', text, meta: {} };
}

/** 去掉行首的说话人前缀（群聊会用到）。返回 {name, body}。 */
export function splitSpeaker(line, members = []) {
    const raw = String(line || '').trim();
    const m = raw.match(NAME_RE);
    if (!m) return { name: '', body: raw };
    const candidate = m[1].replace(/^[「『【\[]|[」』】\]]$/g, '').trim();
    const hit = members.find(name => name === candidate)
        || members.find(name => candidate && (name.includes(candidate) || candidate.includes(name)));
    if (!hit && !/^(me|you|system|narrator|我|你|系统|旁白)$/i.test(candidate)) return { name: '', body: raw };
    return { name: hit || candidate, body: m[2].trim() };
}

export function cleanReply(raw) {
    let text = stripFence(raw);
    text = text.replace(/^\s*\[(?:no\s*reply|skip|none|不发)\]\s*$/gmi, '').trim();
    if (/^\[(?:no\s*reply|skip|none|不发)\]/i.test(text)) return [];
    return text.split(/\n+/).map(l => l.trim()).filter(Boolean);
}

/**
 * 解析一段聊天回复。
 * members: 可选说话人（群聊）；fallbackSender: 没写名字时算谁说的。
 */
export function parseChatReply(raw, { members = [], fallbackSender = '', max = 8 } = {}) {
    const lines = cleanReply(raw);
    const out = [];
    for (const line of lines) {
        let body = line;
        let sender = fallbackSender || members[0] || '';
        if (members.length > 1) {
            const split = splitSpeaker(line, members);
            if (split.name) { sender = split.name; body = split.body; }
            // 没写名字的续行，沿用上一条的说话人
            else if (out.length) { sender = out[out.length - 1].sender; }
        } else {
            const split = splitSpeaker(line, members);
            if (!split.name) body = split.body;
        }
        const parsed = parseLine(body);
        if (!parsed) continue;
        if (parsed.type === 'text' && parsed.text.length > 900) parsed.text = parsed.text.slice(0, 900) + '…';
        out.push({ sender, ...parsed, ts: Date.now() });
        if (out.length >= max) break;
    }
    return out;
}

/** 从模型回复里抠出第一段 JSON。 */
export function extractJson(raw) {
    let text = String(raw || '').trim();
    text = text.replace(/^\`\`\`(?:json)?\s*/i, '').replace(/\s*\`\`\`$/, '');
    const start = text.indexOf('{');
    if (start < 0) return null;
    const body = text.slice(start);
    const end = body.lastIndexOf('}');
    const trimmed = end > 0 ? body.slice(0, end + 1) : body;

    // 1) 完整 JSON（后面还跟了说明文字也能用）
    for (const candidate of [trimmed, body]) {
        try { return JSON.parse(candidate); } catch { /* 继续 */ }
    }
    // 2) 常见的小毛病
    try { return JSON.parse(trimmed.replace(/,\s*([}\]])/g, '$1').replace(/“|”/g, '"')); } catch { /* 继续 */ }
    // 3) 被 max_tokens 截断：补全
    return repairJson(body) || repairJson(trimmed);
}

export function repairJson(text) {
    let s = String(text || '').trim();
    if (!s || (s[0] !== '{' && s[0] !== '[')) return null;

    const stack = [];
    let inString = false;
    let escaped = false;
    for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (inString) {
            if (escaped) escaped = false;
            else if (ch === '\\') escaped = true;
            else if (ch === '"') inString = false;
            continue;
        }
        if (ch === '"') inString = true;
        else if (ch === '{' || ch === '[') stack.push(ch);
        else if (ch === '}' || ch === ']') stack.pop();
    }

    let candidate = s.replace(/[,\s]+$/, '');
    if (inString) candidate += '"';
    for (let i = stack.length - 1; i >= 0; i--) candidate += stack[i] === '{' ? '}' : ']';

    try { return JSON.parse(candidate); } catch { /* 最后的兜底 */ }

    // 再退一步：去掉最后一个不完整的对象，只保留已经完整的部分
    const cut = candidate.lastIndexOf('},');
    if (cut > 0) {
        try { return JSON.parse(candidate.slice(0, cut + 1) + ']}'); } catch { /* ignore */ }
    }
    return null;
}

export function parseMoments(raw, { contacts = [], user = 'Me', max = 5 } = {}) {
    const json = extractJson(raw);
    const posts = [];
    const push = (author, text, likes, comments) => {
        const body = String(text || '').trim();
        if (!body) return;
        const who = contacts.includes(author) || author === user ? author : (contacts[0] || author || 'Someone');
        posts.push({
            author: who,
            text: body.slice(0, 1200),
            likes: (Array.isArray(likes) ? likes : []).map(String).filter(n => n && n !== author).slice(0, 12),
            comments: (Array.isArray(comments) ? comments : []).map(c => ({
                by: String(c?.by || c?.author || '').trim() || 'Someone',
                text: String(c?.text || c?.content || '').trim().slice(0, 400),
            })).filter(c => c.text).slice(0, 10),
        });
    };
    if (json && Array.isArray(json.posts)) {
        for (const post of json.posts.slice(0, max)) push(post?.author, post?.text || post?.content, post?.likes, post?.comments);
    }
    if (!posts.length) {
        // 退化：按「作者：内容」逐行读，后半段的短行当评论
        for (const line of String(raw || '').split(/\n+/)) {
            const split = splitSpeaker(line, contacts);
            if (split.name && split.body) push(split.name, split.body, [], []);
        }
    }
    return posts;
}

/* ------------------------------- 提示词拼装 ------------------------------- */

export function personaBlock(name, card) {
    if (!card) return '';
    const parts = [];
    if (card.description) parts.push(trim(card.description, 1400));
    if (card.personality) parts.push('Personality: ' + trim(card.personality, 400));
    if (card.scenario) parts.push('Scenario: ' + trim(card.scenario, 300));
    return parts.join('\n');
}

export function storyBlock(story, { each = 300, max = 6 } = {}) {
    if (!story || !story.length) return '';
    return story.slice(-max).map(line => (line.isUser ? 'User' : line.name) + ': ' + trim(line.text, each)).join('\n');
}

export function historyBlock(msgs, { user = 'Me', members = [], max = 24, each = 240 } = {}) {
    const list = (msgs || []).filter(m => m.from !== 'sys' && m.type !== 'call').slice(-max);
    return list.map(m => {
        const who = m.from === 'me' ? user : (m.sender || members[0] || 'Other');
        if (m.type === 'voice') return who + ': [Voice] ' + trim(m.text, each);
        if (m.type === 'photo') return who + ': [Image] ' + trim(m.text, each);
        if (m.type === 'redpacket') return who + ': [Red Packet $' + (m.meta?.amount || 0) + '] ' + trim(m.text, 60);
        if (m.type === 'transfer') return who + ': [Transfer $' + (m.meta?.amount || 0) + '] ' + trim(m.text, 60);
        if (m.type === 'location') return who + ': [Location] ' + trim(m.text, 80);
        if (m.type === 'sticker') return who + ': ' + trim(m.text, 20);
        return who + ': ' + trim(m.text, each);
    }).join('\n');
}

/**
 * 手机聊天的系统提示。
 * person 是这个世界里的「人」，不是角色卡本身；world 是卡名，card 提供世界设定。
 */
export function chatSystemPrompt({ thread, person = null, world = '', card = null, settings, user, story, memory = [], reply = true }) {
    const members = thread.members || [];
    const who = person?.name || (members.length > 1 ? members.join(', ') : members[0]);
    const lines = [];
    lines.push('You are roleplaying as "' + who + '"' + (world ? ' in the world of "' + world + '"' : '') + ', texting "' + user + '" on a phone messaging app.');
    if (members.length > 1) {
        lines.push('This is a group chat with members: ' + members.join(', ') + '. You may have one or two members speak, or have multiple members chime in.');
        lines.push('Format each message as "Name: content", starting with the member\'s name.');
    }

    const personaParts = [];
    if (person?.role) personaParts.push('Role: ' + person.role);
    if (person?.desc) personaParts.push(person.desc);
    if (person?.style) personaParts.push('Speech style: ' + person.style);
    if (!personaParts.length) {
        const fallback = personaBlock(who, card);
        if (fallback) personaParts.push(fallback);
    }
    if (personaParts.length) lines.push('\n[Who You Are]\n' + personaParts.join('\n'));

    const relation = thread.note || person?.relation || '';
    if (relation) lines.push('\n[Your Relationship / Note]\n' + trim(relation, 500));

    if (card) {
        const worldParts = [];
        if (card.scenario) worldParts.push('Scenario: ' + trim(card.scenario, 500));
        if (card.description) worldParts.push('World setting: ' + trim(card.description, 900));
        if (worldParts.length) lines.push('\n[The World]\n' + worldParts.join('\n'));
    }

    const storyText = storyBlock(story);
    if (storyText) lines.push('\n[Recent Story Events (background only, do not recap)]\n' + storyText);
    const memoryText = (memory || []).map(item => String(item.text || '').slice(0, 600)).filter(Boolean).join('\n');
    if (memoryText) lines.push('\n[Memory / Long-term Summary (background only, do not recap)]\n' + memoryText);
    lines.push('\n[Tone & Style]\n' + ((settings?.ai?.style || '').slice(0, 2500)));
    lines.push([
        '\n[Phone Message Format] One line equals one message. Send plain text or any of these tags:',
        '[Image] description of what is in the photo',
        '[Voice] what you say in the voice message',
        '[Red Packet $amount] greeting note',
        '[Transfer $amount] memo',
        '[Location] place name',
        '[Sticker] 😊',
        'Send 1 to 5 messages per turn depending on the character\'s current mood; vary the count naturally.',
    ].join('\n'));
    if (!reply) lines.push('\nIf you do not want to send any message right now, output only [No Reply].');
    lines.push('\nOutput only the messages themselves. Do not include narration, actions, inner thoughts, timestamps, or explanations.');
    return lines.join('\n');
}

export function chatUserPrompt({ thread, user, limit = 24, story = [], memory = [] }) {
    const members = thread.members || [];
    const history = historyBlock(thread.msgs, { user, members, max: limit });
    const last = thread.msgs?.[thread.msgs.length - 1];
    const lines = [];
    const storyText = storyBlock(story, { each: 500, max: 12 });
    const memoryText = (memory || []).map(item => String(item.text || '').slice(0, 500)).filter(Boolean).join('\n');
    if (storyText) lines.push('[Recent Story Events (background only, do not recap)]\n' + storyText + '\n');
    if (memoryText) lines.push('[Memory / Summary (background only, do not recap)]\n' + memoryText + '\n');
    lines.push('Recent chat history:');
    lines.push(history || '(No messages yet)');
    if (last?.from === 'me') lines.push('\n' + user + ' just sent the last message and is waiting for your reply.');
    else lines.push('\nContinue the conversation naturally.');
    lines.push('It is your turn to text.');
    return lines.join('\n');
}

/** 从当前聊天里找出这个世界里的人。 */
export function castSystemPrompt({ user }) {
    return [
        'You are a chat log analyzer. Extract people who actually appear in the current story with "' + user + '".',
        'Prioritize characters who have spoken or been explicitly mentioned in the chat; do not invent people solely from the character card.',
        'If only one or two people appear in the chat, you may add implied family members, coworkers, or shopkeepers hinted at in context, without inventing major plot events.',
        'All characters must belong to this current world; do not mix in people from previous chats or other character cards.',
        'If long-term memory/summaries are provided, prioritize extracting characters from them first.',
        'Output ONLY valid JSON, nothing else:',
        '{"people":[{"name":"Name","role":"Role (e.g., Watchmaker / Old Friend / Younger Brother)","relation":"Relationship to ' + user + '","desc":"1-2 sentence bio","style":"Speech style"}]}',
    ].join('\n');
}

export function castUserPrompt({ card, story = [], user = 'Me' }) {
    const parts = [];
    if (story.length) {
        parts.push('Recent chat content (use this as primary source):');
        parts.push(story.map(line => (line.isUser ? user : line.name) + ': ' + trim(line.text, 840)).join('\n'));
    }
    if (card) {
        parts.push('\nCharacter card info (background reference only; do not replace people from the chat with unmentioned card characters):');
        parts.push('Card name: ' + (card.name || 'Unnamed'));
        if (card.description) parts.push('Description: ' + trim(card.description, 600));
        if (card.scenario) parts.push('Scenario: ' + trim(card.scenario, 400));
    }
    parts.push('\nExtract 4 to 8 people from this world, prioritizing those in the chat above.');
    return parts.join('\n');
}

export function momentsSystemPrompt({ contacts, user, story, memory = [] }) {
    const lines = [];
    lines.push('You are generating social feed (Moments) posts for a story world. Contacts on the phone: ' + contacts.join(', ') + '.');
    const storyText = storyBlock(story, { each: 320, max: 6 });
    if (storyText) lines.push('\nRecent story events (background only):\n' + storyText);
    const memoryText = (memory || []).map(item => String(item.text || '').slice(0, 600)).filter(Boolean).join('\n');
    if (memoryText) lines.push('\nMemory / Long-term Summary (background only, do not recap):\n' + memoryText);
    lines.push([
        '\nWrite like real people posting on social media: 1-2 sentences or a short paragraph about daily life, mood, sightings, banter, or reactions to recent events.',
        'Keep it casual and natural, emojis allowed, no narration or action descriptions. Match each person\'s persona and avoid repetitive phrasing.',
        'Do not recap the plot, and do not post on behalf of "' + user + '". Friends like and comment on each other\'s posts casually.',
    ].join('\n'));
    lines.push([
        '\nOutput ONLY valid JSON, nothing else:',
        '{"posts":[{"author":"Author Name","text":"Post text","likes":["Liker Name"],"comments":[{"by":"Commenter Name","text":"Comment"}]}]}',
    ].join('\n'));
    return lines.join('\n');
}

export function momentsUserPrompt({ count = 4, recent = [] }) {
    const hints = recent.length ? 'Do not repeat these already-posted updates:\n' + recent.map(t => '- ' + trim(t, 80)).join('\n') + '\n\n' : '';
    return hints + 'Generate ' + count + ' new Moments posts, picking different contacts as authors.';
}

export function commentSystemPrompt({ contacts, user, memory = [] }) {
    const memoryText = (memory || []).map(item => String(item.text || '').slice(0, 500)).filter(Boolean).join('\n');
    return [
        'You are generating interactions for a social feed post in a story world. Contacts: ' + contacts.join(', ') + '.',
        '"' + user + '" just posted an update; friends will like and comment. Keep comments short, casual, and in-character.',
        memoryText ? 'Remembered story / summary:\n' + memoryText : '',
        'Output ONLY JSON: {"likes":["Name"],"comments":[{"by":"Name","text":"Comment"}]}',
    ].filter(Boolean).join('\n');
}

export function commentUserPrompt({ text, user }) {
    return user + ' posted:\n"' + trim(text, 500) + '"\n\nGenerate 1 to 4 likes and 1 to 3 comments.';
}

export function proactivePrompt({ thread, user, story }) {
    return [
        'It is late or everyone is busy with their own things; you are not currently chatting.',
        'Based on recent story events and your chat history, decide whether "' + thread.members.join(', ') + '" would proactively text "' + user + '" right now.',
        storyBlock(story, { each: 260, max: 5 }) ? '\nRecent story:\n' + storyBlock(story, { each: 260, max: 5 }) : '',
        '\nIf yes, send 1 to 3 messages in format; if not, output ONLY [No Reply]. Do not explain.',
    ].filter(Boolean).join('\n');
}

/** 注入正文的手机状态摘要。 */
export function phoneStateSummary({ threads, user, hearts = [], selfProfile = null, worldProfile = null, extras = [], power = null, maxThreads = 20, maxMsgs = 10 }) {
    const lines = [];
    const sorted = [...(threads || [])].filter(t => t.msgs?.length).sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, maxThreads);
    for (const thread of sorted) {
        const name = thread.members.join(', ');
        const msgs = thread.msgs.filter(m => m.from !== 'sys').slice(-maxMsgs);
        if (!msgs.length) continue;
        const body = msgs.map(m => {
            const who = m.from === 'me' ? user : (m.sender || thread.members[0]);
            const value = m.type === 'voice' ? '[Voice]' + m.text : m.type === 'photo' ? '[Image]' + m.text : m.type === 'redpacket' ? '[Red Packet]' : m.text;
            return who + ': ' + trim(value, 40);
        }).join(' / ');
        lines.push('- With "' + name + '": ' + body);
    }
    const parts = [];
    if (lines.length) {
        parts.push('[Recent Phone Messages]');
        parts.push('The following are established facts from recent phone chats (they happened in-story and you know about them):');
        parts.push(...lines);
        parts.push('Treat these as events that already happened and reference them naturally if relevant, without quoting raw chat logs or writing "the phone said" or showing a chat UI.');
    }
    if (extras.length) {
        parts.push('[Established Facts from Phone]');
        parts.push('These events also happened in-story; use only the facts (who did what, plans made) without quoting raw chat logs:');
        parts.push(...extras);
        parts.push('Phone plans and the main story share the same timeline: both can naturally reference each other.');
    }
    const heartLines = [];
    for (const person of hearts.slice(0, 6)) {
        if (!person?.name) continue;
        const outfit = person.outfit && typeof person.outfit === 'object'
            ? [person.outfit.top, person.outfit.bottom, person.outfit.stockings, person.outfit.shoes].filter(Boolean).join('/')
            : String(person.outfit || '');
        const fields = [
            person.stage ? person.stage + (person.affection ? ' ' + person.affection + '%' : '') : '',
            person.sensitive?.length ? 'Sensitive: ' + person.sensitive.join(', ') : '',
            person.likes?.length ? 'Likes: ' + person.likes.join(', ') : '',
            person.custom?.length ? 'Custom: ' + person.custom.join(', ') : '',
            outfit ? 'Outfit: ' + outfit : '',
            person.boundaries?.length ? 'Boundaries: ' + person.boundaries.join(', ') : '',
        ].filter(Boolean);
        if (fields.length) heartLines.push('- ' + person.name + ': ' + trim(fields.join(' | '), 220));
    }
    if (heartLines.length) {
        parts.push('[Character Details (recorded in Phone Heart, consenting adult characters)]');
        parts.push(...heartLines);
        parts.push('Bring up naturally when relevant without stiffly reciting.');
    }
    if (power && Array.isArray(power.lines) && power.lines.length) {
        const mine = power.mine || {};
        parts.push('[Romance Stats (from Phone Heart)]');
        parts.push('- Me: Charm ' + mine.score + ' (' + mine.grade + (mine.cheated ? ', boosted' : '') + ')'
            + (mine.rows ? ' (' + mine.rows.map(row => row.label + ' ' + row.value).join('/') + ')' : ''));
        parts.push(...power.lines);
        parts.push('If asked about romance difficulty or stats, answer using these figures; otherwise do not recite raw numbers.');
    }
    if (worldProfile && typeof worldProfile === 'object') {
        const worldFields = [
            worldProfile.name ? 'Name: ' + worldProfile.name : '',
            worldProfile.type ? 'Type: ' + worldProfile.type : '',
            worldProfile.scale ? 'Scale: ' + worldProfile.scale : '',
            worldProfile.era ? 'Era: ' + worldProfile.era : '',
            worldProfile.rules ? 'Rules: ' + worldProfile.rules : '',
            worldProfile.factions?.length ? 'Factions: ' + worldProfile.factions.join(', ') : '',
            worldProfile.places?.length ? 'Places: ' + worldProfile.places.join(', ') : '',
            worldProfile.notes ? 'Notes: ' + worldProfile.notes : '',
        ].filter(Boolean);
        if (worldFields.length) {
            parts.push('[World Setting (from Phone World)]');
            parts.push('- ' + trim(worldFields.join(' | '), 700));
            parts.push('Keep world details consistent without dumping them into narration.');
        }
    }
    if (selfProfile && typeof selfProfile === 'object') {
        const selfFields = [
            selfProfile.appearance ? 'Appearance: ' + selfProfile.appearance : '',
            selfProfile.personality ? 'Personality: ' + selfProfile.personality : '',
            selfProfile.body ? 'Physique: ' + selfProfile.body : '',
            selfProfile.family ? 'Background: ' + selfProfile.family : '',
            selfProfile.likes?.length ? 'Likes: ' + selfProfile.likes.join(', ') : '',
            selfProfile.dislikes?.length ? 'Dislikes: ' + selfProfile.dislikes.join(', ') : '',
            selfProfile.custom?.length ? 'Custom: ' + selfProfile.custom.join(', ') : '',
        ].filter(Boolean);
        if (selfFields.length) {
            parts.push('[About User (from Phone Heart)]');
            parts.push('- ' + trim(selfFields.join(' | '), 500));
            parts.push('Keep user appearance, background, and preferences consistent without dumping them into narration.');
        }
    }
    return parts.join('\n');
}

/** 带进剧情的一段话。 */
export function bringToStoryText({ thread, user }) {
    const msgs = (thread.msgs || []).filter(m => m.from !== 'sys').slice(-8);
    const lines = msgs.map(m => (m.from === 'me' ? user : (m.sender || thread.members[0])) + ': ' + trim(m.text, 120));
    return [
        '[Recent Phone Conversation]',
        '"' + user + '" and "' + thread.members.join(', ') + '" just exchanged these messages on the phone:',
        ...lines,
        'The upcoming story can naturally continue, mention, or respond to this conversation without verbatim repetition.',
    ].join('\n');
}