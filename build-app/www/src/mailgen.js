/** Gmail：按正文与记忆生成一封回信。 */
import { generateText, importantStoryContext, memoryContext, userName } from './st.js';

export async function generateMailReply({ mail }) {
    const story = importantStoryContext(80, 320).map(line => (line.isUser ? userName() : line.name) + '：' + line.text).join('\n');
    const memory = memoryContext(12).map(item => String(item.text || '').slice(0, 500)).filter(Boolean).join('\n');
    const replies = (mail.replies || []).slice(-4).map(item => (item.mine ? userName() : mail.from) + '：' + item.text).join('\n');
    const system = 'Write an email reply in a story world in English. Natural email tone, 2-4 short paragraphs, no narration or subject header.';
    const prompt = [
        memory ? 'Memory / Summary:\n' + memory : '',
        story ? 'Recent story:\n' + story : '',
        'From: ' + mail.from,
        'Subject: ' + mail.subject,
        'Original email:\n' + String(mail.body || mail.preview || '').slice(0, 1200),
        replies ? 'Previous replies:\n' + replies : '',
        'Write a reply as "' + mail.from + '".',
    ].filter(Boolean).join('\n');
    try {
        const raw = await generateText({ system, prompt, length: 500 });
        const text = String(raw || '').replace(/^["「]|["」]$/g, '').trim();
        if (text) return text.slice(0, 1200);
    } catch { /* 兜底 */ }
    return 'Got your email. Things are a bit busy on my end—I\'ll fill you in once things settle down.';
}