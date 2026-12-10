/** In-phone AI assistant: answers using story, memory, chats, and other apps. */
import { h, icon, avatar, sheet, toast } from '../render.js';
import { getData, getFeed, saveNow, getSettings, getSelfProfile } from '../store.js';
import { generateText, importantStoryContext, memoryContext, userName, currentCharacter } from '../st.js';
import { phoneStateSummary } from '../prompts.js';
import { recentOtherChats } from '../ai.js';
import { powerRoster } from '../roster.js';

const PROVIDERS = {
    inherit: { name: 'Follow Extension Settings', baseUrl: '', model: '' },
    deepseek: { name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
    openai: { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
    moonshot: { name: 'Moonshot / Kimi', baseUrl: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k' },
    zhipu: { name: 'Zhipu GLM', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4-flash' },
    gemini: { name: 'Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.0-flash' },
    claude: { name: 'Claude', baseUrl: 'https://api.anthropic.com/v1', model: 'claude-3-5-haiku-latest' },
    custom: { name: 'Custom', baseUrl: '', model: '' },
};

export function mountAI(host, ctx) {
    return mountAssistant(host, ctx, {});
}

export function mountAssistant(host, { nav }, brand = {}) {
    nav.setChrome?.('dark');
    const appId = brand.id || 'ai';
    const appName = brand.name || 'AI';
    const appSub = brand.sub || 'ASSISTANT';
    const fixedProvider = brand.provider || '';
    const body = h('div', { class: 'mp-aiapp__body' });
    const el = h('div', { class: 'mp-aiapp' },
        h('div', { class: 'mp-nav' },
            h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'Back', onclick: () => nav.home() }, icon('back')),
            h('div', { class: 'mp-nav__title' }, appName, h('small', { text: appSub })),
            h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'Model Settings', onclick: () => providerSheet() }, icon('settings')),
            h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'New Chat', onclick: () => reset() }, icon('plus')),
        ),
        body,
    );
    host.appendChild(el);
    let busy = false;

    function appConfig() {
        const settings = getSettings();
        settings.aiApps = settings.aiApps && typeof settings.aiApps === 'object' ? settings.aiApps : {};
        const config = settings.aiApps[appId] && typeof settings.aiApps[appId] === 'object' ? settings.aiApps[appId] : {};
        return {
            provider: fixedProvider || config.provider || settings.aiApp?.provider || 'inherit',
            baseUrl: config.baseUrl || '',
            apiKey: config.apiKey || '',
            model: config.model || '',
        };
    }

    function data() {
        const current = getData();
        current.aiApps = current.aiApps && typeof current.aiApps === 'object' ? current.aiApps : {};
        current.aiApps[appId] = current.aiApps[appId] && typeof current.aiApps[appId] === 'object' ? current.aiApps[appId] : { messages: [] };
        current.aiApps[appId].messages = Array.isArray(current.aiApps[appId].messages) ? current.aiApps[appId].messages : [];
        return current.aiApps[appId];
    }

    function context() {
        const current = getData();
        const memory = memoryContext(12).map(item => String(item.text || '').slice(0, 500)).filter(Boolean).join('\n');
        const story = importantStoryContext(80, 360).map(line => (line.isUser ? userName() : line.name) + '：' + line.text).join('\n');
        const phone = phoneStateSummary({
            threads: current.threads,
            user: userName(),
            hearts: getFeed('heart')?.items || [],
            selfProfile: getSelfProfile(),
            worldProfile: current.worldInfo || null,
            extras: recentOtherChats(),
            power: powerRoster({ selfProfile: getSelfProfile() }),
        });
        return [
            story ? '[Recent Story Events]\n' + story : '',
            memory ? '[Memory / Summary]\n' + memory : '',
            phone,
        ].filter(Boolean).join('\n\n');
    }

    function scrollBottom() {
        requestAnimationFrame(() => { body.scrollTop = body.scrollHeight; });
    }

    function drawTyping() {
        let node = body.querySelector('.mp-aiapp__typing');
        if (!node) {
            node = h('div', { class: 'mp-aiapp__msg is-ai mp-aiapp__typing' },
                h('div', { class: 'mp-aiapp__bubble' }, h('i'), h('i'), h('i')),
            );
            body.appendChild(node);
        }
        scrollBottom();
    }

    function removeTyping() { body.querySelector('.mp-aiapp__typing')?.remove(); }

    function render() {
        const app = data();
        body.innerHTML = '';
        if (!app.messages.length) {
            body.appendChild(h('div', { class: 'mp-aiapp__hello' },
                h('div', { class: 'mp-aiapp__logo' }, icon(brand.icon || 'sparkle')),
                h('div', { class: 'mp-aiapp__title', text: 'I know everything on this phone and the recent story' }),
                h('div', { class: 'mp-aiapp__sub', text: 'Ask about the plot, what people are chatting about, who likes you, or anything else.' }),
                h('div', { class: 'mp-aiapp__chips' },
                    ...['Summarize recent plot', 'What is everyone talking about?', 'Who has feelings for me?'].map(text => h('button', {
                        type: 'button', class: 'mp-aiapp__chip', text, onclick: () => send(text),
                    })),
                ),
            ));
        }
        for (const msg of app.messages) {
            body.appendChild(h('div', { class: 'mp-aiapp__msg ' + (msg.role === 'user' ? 'is-user' : 'is-ai') },
                msg.role === 'ai' ? h('div', { class: 'mp-aiapp__avatar' }, avatar({ name: 'AI', size: 24 })) : null,
                h('div', { class: 'mp-aiapp__bubble', text: msg.text }),
            ));
        }
        if (busy) drawTyping();
        scrollBottom();
    }

    function reset() {
        if (busy) return;
        data().messages.length = 0;
        saveNow('data');
        render();
    }

    async function callModel({ system, prompt, length }) {
        const config = appConfig();
        const provider = PROVIDERS[config.provider] ? config.provider : 'inherit';
        if (provider === 'inherit' || !config.apiKey) {
            return generateText({ system, prompt, length });
        }
        const preset = PROVIDERS[provider];
        const baseUrl = String(config.baseUrl || preset.baseUrl).replace(/\/$/, '');
        const model = String(config.model || preset.model);
        if (!baseUrl || !model) throw new Error('Set the API URL and model in Model Settings first');
        if (provider === 'claude') {
            const response = await fetch(baseUrl + '/messages', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-api-key': config.apiKey || '',
                    'anthropic-version': '2023-06-01',
                    'anthropic-dangerous-direct-browser-access': 'true',
                },
                body: JSON.stringify({
                    model,
                    max_tokens: Math.max(128, Math.round(length)),
                    system,
                    messages: [{ role: 'user', content: prompt }],
                }),
            });
            if (!response.ok) {
                let detail = '';
                try { detail = (await response.text()).slice(0, 200); } catch { /* ignore */ }
                throw new Error('Claude returned ' + response.status + (detail ? ': ' + detail : ''));
            }
            const json = await response.json();
            const answer = (json?.content || []).map(part => part?.text || '').join('').trim();
            if (!answer) throw new Error('Claude returned empty content');
            return answer;
        }
        const response = await fetch(baseUrl + '/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (config.apiKey || '') },
            body: JSON.stringify({
                model,
                messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
                max_tokens: Math.max(128, Math.round(length)),
                temperature: 0.8,
            }),
        });
        if (!response.ok) {
            let detail = '';
            try { detail = (await response.text()).slice(0, 200); } catch { /* ignore */ }
            throw new Error('API returned ' + response.status + (detail ? ': ' + detail : ''));
        }
        const json = await response.json();
        const answer = json?.choices?.[0]?.message?.content || json?.choices?.[0]?.text || '';
        if (!answer) throw new Error('API returned empty content');
        return String(answer).trim();
    }

    function providerSheet() {
        const config = appConfig();
        let provider = fixedProvider || config.provider || 'inherit';
        const baseInput = h('input', { class: 'mp-input', type: 'text', value: config.baseUrl || '', placeholder: 'API URL, e.g. https://api.openai.com/v1' });
        const modelInput = h('input', { class: 'mp-input', type: 'text', value: config.model || '', placeholder: 'Model name, e.g. gpt-4o-mini' });
        const keyInput = h('input', { class: 'mp-input', type: 'password', value: config.apiKey || '', placeholder: 'API Key (stored locally only)' });
        const hint = h('div', { class: 'mp-st-hint', text: 'Follow Extension Settings: uses SillyTavern\'s current API or the extension\'s custom API.' });
        const applyPreset = () => {
            const preset = PROVIDERS[provider];
            baseInput.disabled = provider === 'inherit';
            modelInput.disabled = provider === 'inherit';
            keyInput.disabled = provider === 'inherit';
            if (preset.baseUrl && !baseInput.value) baseInput.value = preset.baseUrl;
            if (preset.model && !modelInput.value) modelInput.value = preset.model;
            hint.textContent = provider === 'inherit' ? 'Uses SillyTavern\'s current API or the extension\'s custom API.' : 'Note: API Key is saved locally in extension settings only.';
        };
        applyPreset();
        const choices = h('div', { class: 'mp-aiapp__chips' });
        if (!fixedProvider) for (const [id, preset] of Object.entries(PROVIDERS)) {
            choices.appendChild(h('button', {
                type: 'button', class: 'mp-aiapp__chip' + (provider === id ? ' is-on' : ''), text: preset.name,
                onclick: event => {
                    provider = id;
                    [...choices.children].forEach(btn => btn.classList.toggle('is-on', btn === event.currentTarget));
                    const item = PROVIDERS[id];
                    if (item.baseUrl) baseInput.value = item.baseUrl;
                    if (item.model) modelInput.value = item.model;
                    applyPreset();
                },
            }));
        }
        const dialog = sheet({
            title: appName + ' Model',
            content: h('div', { class: 'mp-field-list' },
                h('div', { class: 'mp-aiapp__chips' }, choices),
                h('div', {}, h('label', { text: 'API URL' }), baseInput),
                h('div', {}, h('label', { text: 'Model' }), modelInput),
                h('div', {}, h('label', { text: 'API Key' }), keyInput),
                hint,
            ),
            actions: h('button', {
                class: 'mp-btn primary small', type: 'button', text: 'Save',
                onclick: () => {
                    const current = getSettings();
                    current.aiApps = current.aiApps && typeof current.aiApps === 'object' ? current.aiApps : {};
                    current.aiApps[appId] = {
                        provider,
                        baseUrl: baseInput.value.trim(),
                        model: modelInput.value.trim(),
                        apiKey: keyInput.value.trim(),
                    };
                    saveNow('settings');
                    dialog.close();
                    toast('Model saved');
                },
            }),
        });
    }

    async function send(text) {
        const value = String(text || '').trim();
        if (!value || busy) return;
        const app = data();
        app.messages.push({ role: 'user', text: value.slice(0, 2000), ts: Date.now() });
        saveNow('data');
        busy = true;
        render();
        try {
            const raw = await callModel({
                system: [
                    'You are the AI assistant inside Mirage Phone, aware of the SillyTavern story and everything happening on the phone.',
                    'Answer based on the provided context first; if something is not in the context, say you don\'t know instead of making it up.',
                    'Respond in natural, concise English using bullet points when helpful. Do not write narration or mention "prompt injection" or "context".',
                ].join('\n'),
                prompt: context() + '\n\nUser question: ' + value,
                length: 900,
            });
            const answer = String(raw || '').trim() || 'I couldn\'t read any usable content.';
            app.messages.push({ role: 'ai', text: answer.slice(0, 3000), ts: Date.now() });
        } catch (error) {
            app.messages.push({ role: 'ai', text: 'Generation failed: ' + (error?.message || 'Unknown error'), ts: Date.now() });
        } finally {
            busy = false;
            saveNow('data');
            render();
        }
    }

    /* Bottom input */
    const input = h('input', { class: 'mp-cm__input', type: 'text', placeholder: 'Ask AI…' });
    const sendBtn = h('button', { class: 'mp-cm__send', type: 'button', onclick: () => { const value = input.value; input.value = ''; send(value); } }, icon('send'));
    el.appendChild(h('div', { class: 'mp-aiapp__composer' }, input, sendBtn));
    input.addEventListener('keydown', event => {
        if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); const value = input.value; input.value = ''; send(value); }
    });

    render();
    return { refresh: render };
}