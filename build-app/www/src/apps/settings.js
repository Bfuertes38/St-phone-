/**
 * 设置：外观、手机、AI、数据。改完立刻生效。
 */
import { h, icon, sheet, confirmSheet, toast } from '../render.js';
import { getSettings, getData, patchSettings, replaceData, resetData, saveNow } from '../store.js';
import { ACCENTS, WALLPAPERS, DEFAULT_STYLE } from '../state.js';
import { storeImage } from '../images.js';
import { previewInjection } from '../ai.js';
import { isNarrow } from '../st.js';
import { generateImage } from '../imagegen.js';
import { ttsVoices, ttsVoiceList, ttsSupported, speak } from '../tts.js';
import { autoWindow } from '../memory.js';

export function mountSettings(host, { nav }) {
    const body = h('div', { class: 'mp-body' });
    const el = h('div', { class: 'mp-conv' },
        h('div', { class: 'mp-nav' },
            h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'Back', onclick: () => nav.home() }, icon('back')),
            h('div', { class: 'mp-nav__title' }, 'Settings', h('small', { text: 'MIRAGE PHONE' })),
            h('div', { class: 'mp-nav__spacer' }),
        ),
        body,
    );
    host.appendChild(el);

    function render() {
      try {
        renderInner();
      } catch (error) {
        console.error('[Mirage Phone] Settings render failed', error);
        body.innerHTML = '';
        body.appendChild(h('div', { class: 'mp-st-hint', style: { padding: '16px', lineHeight: '1.6', color: '#ff8a8a' } },
            'Settings failed to render: ' + String(error?.message || error),
            h('div', { style: { marginTop: '8px', color: 'var(--mp-text-3)' }, text: 'Share this message when reporting the issue.' })));
      }
    }

    function renderInner() {
        const settings = getSettings();
        const keep = body.scrollTop;
        body.innerHTML = '';
        const wrap = h('div', { class: 'mp-settings' });

        /* ---------------- 外观 ---------------- */
        wrap.appendChild(section('Appearance', [
            row({ icon: 'grid', label: 'UI Style', hint: 'Switches the full layout, typography, and components—not just colors' },
                h('div', { class: 'mp-skins' },
                    ...[['mirage', 'Default', 'Frosted glass & gradients'], ['paper', 'Paper', 'Paper texture, serif, crisp borders'], ['neon', 'Neon', 'Terminal, neon, chamfered edges']].map(([id, name, hint]) =>
                        h('button', {
                            type: 'button', class: 'mp-skin is-' + id + (settings.skin === id ? ' on' : ''),
                            onclick: () => { patchSettings('skin', id); nav.applyTheme(); render(); },
                        }, h('span', { class: 'mp-skin__preview' }), h('b', { text: name }), h('small', { text: hint })),
                    ),
                )),
            row({ icon: 'sun', label: 'Theme', hint: 'Auto follows your SillyTavern / device theme' },
                choices([['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], settings.theme, value => {
                    patchSettings('theme', value);
                    nav.applyTheme();
                    render();
                })),
            row({ icon: 'sparkle', label: 'Accent Color', hint: 'Highlight color for bubbles, buttons, and icons' },
                swatches(settings.accent, value => {
                    patchSettings('accent', value);
                    nav.applyTheme();
                    render();
                })),
            row({ icon: 'globe', label: 'Real Photos', hint: 'Fetches photos from Picsum by name/topic; falls back to offline art on error' },
                toggle(settings.realPhotos !== false, value => { patchSettings('realPhotos', value); globalThis.__mpRealPhotos = value; nav.applyTheme(); })),
            row({ icon: 'image', label: 'Bundled Photo Pack', hint: '240 offline covers; when off, only freshly generated images are used' },
                toggle(settings.artPack !== false, value => { patchSettings('artPack', value); globalThis.__mpArtPack = value; nav.applyTheme(); })),
            row({ icon: 'image', label: 'Wallpaper', hint: 'Tap to switch' },
                h('div', { class: 'mp-wallpapers' },
                    ...Object.entries(WALLPAPERS).filter(([id]) => id !== 'custom').map(([id, wall]) =>
                        h('div', {
                            class: 'mp-wall-card' + (settings.wallpaper === id ? ' on' : ''),
                            onclick: () => { patchSettings('wallpaper', id); nav.applyTheme(); render(); },
                        }, h('div', { class: 'mp-wallpaper', 'data-wall': id }), h('span', { text: wall.name })),
                    ),
                    h('div', {
                        class: 'mp-wall-card is-upload' + (settings.wallpaper === 'custom' ? ' on' : ''),
                        onclick: () => uploadWallpaper(),
                    }, icon('plus'), h('span', { text: 'Custom Photo' })),
                )),
            row({ icon: 'eye', label: 'Glass Blur', hint: 'Higher blur creates a stronger frosted glass look' },
                slider(0, 1.4, 0.05, settings.glass, v => Math.round(v * 100) + '%', value => {
                    patchSettings('glass', value);
                    nav.applyTheme();
                })),
            row({ icon: 'edit', label: 'Bio / Signature', hint: 'Shown on your Moments profile card' },
                h('div', { class: 'mp-field' }, textInput(settings.signature || '', 'Write a short bio', value => { patchSettings('signature', value); }))),
        ]));

        /* ---------------- 小号 ---------------- */
        const alts = Array.isArray(settings.alts) ? settings.alts.slice() : [];
        const altList = h('div', { class: 'mp-field-list' },
            h('button', {
                type: 'button', class: 'mp-chip' + (!settings.activeAlt ? ' on' : ''), text: 'Self',
                onclick: () => {
                    settings.activeAlt = '';
                    globalThis.__mpActiveAlt = '';
                    saveNow('settings');
                    render();
                    toast('Switched back to Self');
                },
            }),
            ...alts.map(name => h('button', {
                type: 'button', class: 'mp-chip' + (settings.activeAlt === name ? ' on' : ''), text: name,
                onclick: () => {
                    settings.activeAlt = name;
                    globalThis.__mpActiveAlt = name;
                    saveNow('settings');
                    render();
                    toast('Switched to alt: ' + name);
                },
                oncontextmenu: event => {
                    event.preventDefault();
                    settings.alts = (settings.alts || []).filter(item => item !== name);
                    if (settings.activeAlt === name) { settings.activeAlt = ''; globalThis.__mpActiveAlt = ''; }
                    saveNow('settings');
                    render();
                    toast('Deleted alt: ' + name);
                },
            })),
        );
        const altInput = h('input', { type: 'text', placeholder: 'New alt account name', class: 'mp-input' });
        wrap.appendChild(section('Alt Accounts', [
            row({ icon: 'users', label: 'Active Identity', hint: 'Name used for posts/comments; long-press an alt to delete' }, altList),
            row({ icon: 'plus', label: 'Add Alt', hint: 'e.g., "Anon", "Rumor Mill"' },
                h('div', { class: 'mp-field-list' },
                    altInput,
                    h('button', {
                        type: 'button', class: 'mp-btn primary small', text: 'Add',
                        onclick: () => {
                            const name = String(altInput.value || '').trim().slice(0, 16);
                            if (!name) { toast('Enter a name first'); return; }
                            settings.alts = [...new Set([...(settings.alts || []), name])];
                            saveNow('settings');
                            render();
                            toast('Added alt: ' + name);
                        },
                    }),
                )),
        ]));

        /* ---------------- 手机 ---------------- */
        wrap.appendChild(section('Phone', [
            row({ icon: 'maximize', label: 'Fullscreen Mode', hint: 'Fills the entire screen without the phone frame or rounded corners' },
                toggle(getSettings().full, value => {
                    globalThis.MiragePhone?.setFull?.(value);
                    render();
                })),
            isNarrow() ? null : row({ icon: 'settings', label: 'Window Size', hint: 'Drag the top status bar to move the phone anywhere' },
                slider(0.7, 1.35, 0.05, settings.scale, v => Math.round(v * 100) + '%', value => {
                    patchSettings('scale', value);
                    nav.applyTheme();
                })),
            row({ icon: 'ai', label: 'Dynamic Island', hint: 'Expands when receiving messages or typing' }, toggle(settings.island, value => { patchSettings('island', value); })),
            row({ icon: 'phone', label: 'Haptic Feedback', hint: 'Subtle vibration when sending or claiming' }, toggle(settings.haptics, value => { patchSettings('haptics', value); })),
            row({ icon: 'maximize', label: 'Floating Window on Mobile', hint: 'Use a draggable window on narrow screens instead of fullscreen' },
                toggle(globalThis.localStorage?.getItem('mirage_mobile_float') === '1', value => {
                    try { globalThis.localStorage?.setItem('mirage_mobile_float', value ? '1' : '0'); } catch { /* ignore */ }
                    toast('Takes effect after refresh');
                })),
            row({ icon: 'power', label: 'Performance Mode', hint: 'Lite disables blur and animations for smoother performance' },
                choices([['auto', 'Auto'], ['lite', 'Lite'], ['full', 'Full']], settings.perf || 'auto', value => {
                    patchSettings('perf', value);
                    nav.applyTheme();
                    render();
                })),
        ]));

        /* ---------------- AI ---------------- */
        wrap.appendChild(section('AI', [
            row({ icon: 'comment', label: 'Comment Style', hint: 'Tone used when generating comment sections' },
                choices([['Realistic', 'Realistic'], ['Gentle', 'Gentle'], ['Snarky', 'Snarky'], ['Otaku', 'Otaku'], ['Literary', 'Literary'], ['Brief', 'Brief']], settings.ai?.commentStyle || 'Realistic', value => {
                    patchSettings('ai.commentStyle', value);
                    toast('Comment style updated');
                })),
            row({ icon: 'edit', label: 'Custom Tone', hint: 'Add extra instructions, e.g., "snarky forum regulars" or "passive-aggressive"' },
                h('div', { class: 'mp-field' }, textInput(settings.ai?.commentTone || '', 'e.g., nitpicky neighborhood chat', value => {
                    patchSettings('ai.commentTone', value);
                }))),
            row({ icon: 'sliders', label: 'Style Strength', hint: '100% normal; 500% extreme; 0% minimal' },
                slider(0, 5, 0.1, (Number(settings.ai?.commentStrength ?? 100) || 0) / 100, v => Math.round(v * 100) + '%', value => {
                    patchSettings('ai.commentStrength', Math.round(value * 100));
                })),
            row({ icon: 'message', label: 'Reply Length', hint: 'Max tokens per phone reply; too high may get wordy' },
                slider(120, 800, 20, settings.ai.length, v => Math.round(v) + ' tokens', value => {
                    patchSettings('ai.length', Math.round(value));
                })),
            row({ icon: 'sparkle', label: 'Tone Rules', hint: 'Included in every phone reply prompt' },
                h('div', { class: 'mp-field' },
                    h('textarea', {
                        rows: '7',
                        onchange: event => { patchSettings('ai.style', event.target.value.trim() || DEFAULT_STYLE); toast('Saved'); },
                        text: settings.ai.style,
                    }),
                    h('div', { class: 'mp-st-hint', text: 'Leave blank and save to restore default.' }),
                )),
            row({ icon: 'bell', label: 'Proactive Messages', hint: 'After each story reply, let characters decide whether to text you (adds 1 API call)' },
                toggle(settings.proactive.enabled, value => { patchSettings('proactive.enabled', value); render(); })),
            settings.proactive.enabled ? row({ icon: 'clock', label: 'Min Cooldown', hint: 'Minimum wait between proactive messages' },
                slider(30, 600, 30, settings.proactive.cooldown, v => Math.round(v / 60) + ' min', value => {
                    patchSettings('proactive.cooldown', Math.round(value));
                })) : null,
            row({ icon: 'download', label: 'Inject Phone Context', hint: 'Lets the main story know what happened on the phone' },
                toggle(settings.inject.enabled, value => { patchSettings('inject.enabled', value); render(); })),
            settings.inject.enabled ? row({ icon: 'more', label: 'Injection Depth', hint: 'Smaller values place it closer to the end of context' },
                slider(0, 10, 1, settings.inject.depth, v => 'Depth ' + Math.round(v), value => {
                    patchSettings('inject.depth', Math.round(value));
                })) : null,
            row({ icon: 'eye', label: 'Preview Injected Context' },
                h('button', {
                    class: 'mp-btn small', type: 'button', text: 'Preview',
                    onclick: () => {
                        const text = previewInjection();
                        sheet({ title: 'Injected Context', content: h('div', { class: 'mp-sheet-body' }, h('pre', { class: 'mp-pre', text: text || 'No phone messages to inject yet.' })) });
                    },
                })),
        ]));

        /* ---------------- 手机 AI 接口 ---------------- */
        wrap.appendChild(section('Phone AI API', [
            row({ icon: 'sparkle', label: 'Use SillyTavern Main API', hint: 'Turn off to use a separate API below for the phone while story stays on main API' },
                toggle(settings.ai?.useMain !== false, value => patchAI({ useMain: value }))),
            settings.ai?.useMain === false ? row({ icon: 'globe', label: 'Base URL', hint: 'OpenAI-compatible, e.g., https://api.deepseek.com/v1' },
                h('div', { class: 'mp-field' }, h('input', {
                    type: 'text', value: settings.ai?.baseUrl || '', placeholder: 'https://…/v1',
                    onchange: event => patchAI({ baseUrl: event.target.value.trim() }),
                }))) : null,
            settings.ai?.useMain === false ? row({ icon: 'key', label: 'API Key', hint: 'Stored locally in settings only' },
                h('div', { class: 'mp-field' }, h('input', {
                    type: 'password', value: settings.ai?.apiKey || '', placeholder: 'sk-…',
                    onchange: event => patchAI({ apiKey: event.target.value.trim() }),
                }))) : null,
            settings.ai?.useMain === false ? row({ icon: 'grid', label: 'Model', hint: 'e.g., deepseek-chat' },
                h('div', { class: 'mp-field' }, h('input', {
                    type: 'text', value: settings.ai?.model || '', placeholder: 'deepseek-chat',
                    onchange: event => patchAI({ model: event.target.value.trim() }),
                }))) : null,
        ]));

        /* ---------------- 生图 ---------------- */
        wrap.appendChild(section('AI Image Gen', [
            row({ icon: 'image', label: 'Enable', hint: 'Use your own image API for feeds/photos; otherwise procedural art is used' },
                toggle(settings.image?.enabled, value => { patchImage({ enabled: value }); })),
            settings.image?.enabled ? row({ icon: 'globe', label: 'Provider', hint: 'OpenAI-compatible / SD WebUI / ComfyUI / Stability / Custom' },
                choices([['openai', 'OpenAI'], ['gemini', 'Gemini / Banana'], ['novelai', 'NovelAI'], ['sd', 'SD WebUI'], ['comfyui', 'ComfyUI'], ['stability', 'Stability'], ['custom', 'Custom']], settings.image?.provider || 'openai', value => patchImage({ provider: value }))) : null,
            settings.image?.enabled ? row({ icon: 'link', label: 'Endpoint URL', hint: 'OpenAI: .../v1 | Gemini/NovelAI: blank for official | SD: :7860 | ComfyUI: :8188' },
                h('div', { class: 'mp-field' }, h('input', {
                    type: 'text', value: settings.image?.endpoint || '', placeholder: 'https://…',
                    onchange: event => patchImage({ endpoint: event.target.value.trim() }),
                }))) : null,
            settings.image?.enabled && ['openai', 'gemini', 'stability', 'novelai'].includes(settings.image?.provider || 'openai') ? row({ icon: 'key', label: 'API Key', hint: 'Stored locally in settings only' },
                h('div', { class: 'mp-field' }, h('input', {
                    type: 'password', value: settings.image?.apiKey || '', placeholder: 'sk-…',
                    onchange: event => patchImage({ apiKey: event.target.value.trim() }),
                }))) : null,
            settings.image?.enabled && (settings.image?.provider || 'openai') === 'openai' ? row({ icon: 'sparkle', label: 'Quality', hint: 'auto / low / medium / high' },
                h('div', { class: 'mp-field' }, h('input', {
                    type: 'text', value: settings.image?.quality || 'auto', placeholder: 'auto',
                    onchange: event => patchImage({ quality: event.target.value.trim() || 'auto' }),
                }))) : null,
            settings.image?.enabled && ['openai', 'gemini', 'novelai'].includes(settings.image?.provider || 'openai') ? row({ icon: 'grid', label: 'Model / Size', hint: settings.image?.provider === 'novelai' ? 'nai-diffusion-4-5-full / nai-diffusion-4-5-curated / nai-diffusion-3 | e.g., 832x1216' : 'e.g., gpt-image-1 · 1024x1024' },
                h('div', { class: 'mp-field' }, h('input', {
                    type: 'text', value: (settings.image?.model || '') + ' ' + (settings.image?.size || ''), placeholder: 'gpt-image-1 1024x1024',
                    onchange: event => {
                        const [model, size] = event.target.value.trim().split(/\s+/);
                        patchImage({ model: model || 'gpt-image-1', size: size || '1024x1024' });
                    },
                }))) : null,
            settings.image?.enabled && (settings.image?.provider || 'openai') !== 'openai' ? row({ icon: 'edit', label: 'Negative / Steps / CFG', hint: 'Comma-separated, e.g.: lowres, blurry / 24 / 6' },
                h('div', { class: 'mp-field' }, h('input', {
                    type: 'text', value: (settings.image?.negative || '') + ' / ' + (settings.image?.steps || 24) + ' / ' + (settings.image?.cfg || 6),
                    placeholder: 'lowres, blurry / 24 / 6',
                    onchange: event => {
                        const [negative = '', steps = '24', cfg = '6'] = event.target.value.split('/').map(part => part.trim());
                        patchImage({ negative, steps: Number(steps) || 24, cfg: Number(cfg) || 6 });
                    },
                }))) : null,
            settings.image?.enabled && (settings.image?.provider || 'openai') === 'custom' ? row({ icon: 'settings', label: 'Custom Request', hint: 'Headers JSON / Body ({{prompt}} placeholder) / Response path' },
                h('div', { class: 'mp-field-list' },
                    h('input', {
                        type: 'text', value: settings.image?.customHeaders || '', placeholder: '{"Authorization":"Bearer …"}',
                        onchange: event => patchImage({ customHeaders: event.target.value.trim() }),
                    }),
                    h('input', {
                        type: 'text', value: settings.image?.customBody || '', placeholder: '{"prompt":"{{prompt}}","n":1}',
                        onchange: event => patchImage({ customBody: event.target.value.trim() }),
                    }),
                    h('input', {
                        type: 'text', value: settings.image?.customPath || 'data.0.b64_json', placeholder: 'data.0.b64_json or data.0.url',
                        onchange: event => patchImage({ customPath: event.target.value.trim() }),
                    }),
                )) : null,
            settings.image?.enabled && (settings.image?.provider || 'openai') === 'comfyui' ? row({ icon: 'grid', label: 'Checkpoint Name', hint: 'ckpt filename in ComfyUI CheckpointLoaderSimple' },
                h('div', { class: 'mp-field' }, h('input', {
                    type: 'text', value: settings.image?.comfyCheckpoint || '', placeholder: 'sd_xl_base_1.0.safetensors',
                    onchange: event => patchImage({ comfyCheckpoint: event.target.value.trim() }),
                }))) : null,
            settings.image?.enabled && (settings.image?.provider || 'openai') === 'comfyui' ? row({ icon: 'edit', label: 'Workflow JSON', hint: 'Optional; leave blank for built-in txt2img workflow ({{prompt}} / {{negative}})' },
                workflowField()) : null,
            settings.image?.enabled ? row({ icon: 'refresh', label: 'Test API', hint: 'Generates a test image and previews it on success' },
                h('div', { class: 'mp-image-test' },
                    (() => {
                        const preview = h('div', { class: 'mp-image-test__preview' });
                        const btn = h('button', {
                            class: 'mp-btn small', type: 'button', text: 'Generate Test',
                            onclick: async () => {
                                if (btn.disabled) return;
                                btn.disabled = true;
                                toast('Generating...');
                                try {
                                    const url = await generateImage('Old quarter street on a snowy night, a warmly lit corner shop, cinematic photo');
                                    preview.style.backgroundImage = 'url("' + url + '")';
                                    toast('API connected');
                                } catch (error) { toast(String(error?.message || 'Generation failed'), 3200); }
                                finally { btn.disabled = false; }
                            },
                        });
                        return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '7px' } }, btn, preview);
                    })(),
                )) : null,
        ]));

        /* ---------------- 语音 ---------------- */
        const voices = ttsVoiceList();
        const ttsProvider = settings.tts?.provider || 'browser';
        if (!voices.length && ttsSupported()) {
            // Chrome 的语音是异步加载的，加载完再画一次，否则"声音"下拉是空的
            const synth = globalThis.speechSynthesis;
            const refreshVoices = () => {
                try { synth.removeEventListener?.('voiceschanged', refreshVoices); } catch { /* ignore */ }
                if (ttsVoices().length) render();
            };
            try { synth.addEventListener?.('voiceschanged', refreshVoices); } catch { /* ignore */ }
        }
        wrap.appendChild(section('Text-to-Speech (TTS)', [
            row({ icon: 'volume', label: 'Enable TTS', hint: ttsSupported() ? 'Read phone messages aloud via system or API voice' : 'Browser TTS unsupported here; use an API provider' },
                toggle(settings.tts?.enabled, value => patchTTS({ enabled: value }))),
            settings.tts?.enabled ? row({ icon: 'bell', label: 'Auto-Read', hint: 'Automatically read new replies aloud' },
                toggle(settings.tts?.auto, value => patchTTS({ auto: value }))) : null,
            settings.tts?.enabled ? row({ icon: 'globe', label: 'Voice Source', hint: 'System voice is free; API TTS uses OpenAI-compatible /audio/speech' },
                choices([['browser', 'System'], ['openai', 'OpenAI'], ['elevenlabs', 'ElevenLabs'], ['azure', 'Azure'], ['custom', 'Custom']], ttsProvider, value => patchTTS({ provider: value }))) : null,
            settings.tts?.enabled && ttsProvider !== 'browser' ? row({ icon: 'link', label: 'TTS Endpoint', hint: ttsProvider === 'elevenlabs' ? 'Default https://api.elevenlabs.io' : ttsProvider === 'azure' ? 'Default https://<region>.tts.speech.microsoft.com' : 'e.g., https://api.openai.com/v1' },
                h('div', { class: 'mp-field' }, h('input', {
                    type: 'text', value: settings.tts?.baseUrl || '', placeholder: 'https://…/v1',
                    onchange: event => patchTTS({ baseUrl: event.target.value.trim() }),
                }))) : null,
            settings.tts?.enabled && ttsProvider !== 'browser' ? row({ icon: 'key', label: 'TTS Key', hint: 'Stored locally in settings only' },
                h('div', { class: 'mp-field' }, h('input', {
                    type: 'password', value: settings.tts?.apiKey || '', placeholder: 'sk-…',
                    onchange: event => patchTTS({ apiKey: event.target.value.trim() }),
                }))) : null,
            settings.tts?.enabled && ttsProvider === 'openai' ? row({ icon: 'grid', label: 'Model', hint: 'tts-1 (fast), tts-1-hd (crisp), 4o-mini-tts (natural)' },
                choices([['tts-1', 'tts-1'], ['tts-1-hd', 'tts-1-hd'], ['gpt-4o-mini-tts', '4o-mini-tts']], settings.tts?.model || 'tts-1', value => patchTTS({ model: value }))) : null,
            settings.tts?.enabled && ttsProvider === 'custom' ? row({ icon: 'settings', label: 'Custom Request', hint: 'Headers JSON / Body ({{text}} {{voice}} {{speed}}) / Audio path' },
                h('div', { class: 'mp-field-list' },
                    h('input', {
                        type: 'text', value: settings.tts?.customHeaders || '', placeholder: '{"Content-Type":"application/json"}',
                        onchange: event => patchTTS({ customHeaders: event.target.value.trim() }),
                    }),
                    h('input', {
                        type: 'text', value: settings.tts?.customBody || '', placeholder: '{"text":"{{text}}","voice":"{{voice}}"}',
                        onchange: event => patchTTS({ customBody: event.target.value.trim() }),
                    }),
                    h('input', {
                        type: 'text', value: settings.tts?.customPath || 'data', placeholder: 'data or audio.base64',
                        onchange: event => patchTTS({ customPath: event.target.value.trim() }),
                    }),
                )) : null,
            settings.tts?.enabled && ttsProvider === 'azure' ? row({ icon: 'globe', label: 'Region', hint: 'e.g., eastus, eastasia' },
                h('div', { class: 'mp-field' }, h('input', {
                    type: 'text', value: settings.tts?.region || 'eastasia', placeholder: 'eastasia',
                    onchange: event => patchTTS({ region: event.target.value.trim() || 'eastasia' }),
                }))) : null,
            settings.tts?.enabled && ttsProvider === 'openai' ? row({ icon: 'user', label: 'API Voice', hint: 'nova / shimmer (female), onyx / echo (male)' },
                choices([['alloy', 'alloy'], ['nova', 'nova'], ['shimmer', 'shimmer'], ['echo', 'echo'], ['fable', 'fable'], ['onyx', 'onyx'], ['coral', 'coral'], ['sage', 'sage']], settings.tts?.apiVoice || 'alloy', value => patchTTS({ apiVoice: value }))) : null,
            settings.tts?.enabled && ttsProvider === 'browser' ? row({ icon: 'user', label: 'Voice', hint: voices.length ? 'Available system voices' : 'No system voices returned' },
                h('select', {
                    class: 'text_pole',
                    onchange: event => patchTTS({ voice: event.target.value }),
                }, h('option', { value: '', text: 'System Default' }), ...voices.map(voice => h('option', {
                    value: voice.name, selected: settings.tts?.voice === voice.name,
                    text: voice.name + (voice.lang ? ' · ' + voice.lang : ''),
                })))) : null,
            settings.tts?.enabled && ttsProvider === 'browser' ? row({ icon: 'users', label: 'Per-Contact Voice', hint: voices.length > 1 ? 'Assigns a consistent voice per contact' : 'Only 1 system voice available' },
                toggle(settings.tts?.multiVoice !== false, value => patchTTS({ multiVoice: value }))) : null,
            settings.tts?.enabled ? row({ icon: 'music', label: 'Speed', hint: '0.6 slow – 1.6 fast, 1.0 normal' },
                slider(0.6, 1.6, 0.05, Number(settings.tts?.rate) || 1, value => value.toFixed(2), value => updateTts({ rate: value }))) : null,
            settings.tts?.enabled ? row({ icon: 'music', label: 'Pitch', hint: '0.80 low – 1.30 high' },
                slider(0.8, 1.3, 0.01, Number(settings.tts?.pitch) || 1, value => value.toFixed(2), value => updateTts({ pitch: value }))) : null,
            settings.tts?.enabled ? row({ icon: 'volume', label: 'Volume', hint: '' },
                slider(0, 1, 0.05, Number(settings.tts?.volume ?? 1), value => Math.round(value * 100) + '%', value => updateTts({ volume: value }))) : null,
            settings.tts?.enabled ? row({ icon: 'play', label: 'Test Voice', hint: 'Speak a sample line with current settings' },
                h('button', { class: 'mp-btn small', type: 'button', text: 'Play Sample', onclick: () => speak('This is a Mirage Phone voice test.') })) : null,
        ]));

        /* ---------------- 记忆 ---------------- */
        wrap.appendChild(section('Memory', [
            row({ icon: 'refresh', label: 'Auto-Summarize', hint: 'Quietly summarizes every N messages' },
                toggle(settings.memory?.auto === true, value => { patchSettings('memory.auto', value); render(); })),
            settings.memory?.auto === true ? row({ icon: 'hash', label: 'Summarize Interval', hint: 'Default: every 20 messages' },
                slider(4, 60, 1, Number(settings.memory?.every) || 20, v => Math.round(v) + ' msgs', value => {
                    patchSettings('memory.every', Math.round(value));
                })) : null,
            row({ icon: 'book', label: 'Summary Window', hint: '0 = Auto (estimates from SillyTavern context window); set a number for fixed count' },
                slider(0, 80, 1, Number(settings.memory?.window) || 0, v => (Number(v) ? Math.round(v) + ' msgs' : 'Auto (~' + autoWindow() + ' msgs)'), value => {
                    patchSettings('memory.window', Math.round(value));
                })),
            row({ icon: 'book', label: 'Inject Long-Term Memory', hint: 'Includes summarized memories in story context' },
                toggle(settings.memory?.inject !== false, value => { patchSettings('memory.inject', value); render(); })),
            row({ icon: 'slider', label: 'Injected Count', hint: 'How many memories to include per turn' },
                slider(1, 8, 1, Number(settings.memory?.limit) || 4, v => String(Math.round(v)), value => {
                    patchSettings('memory.limit', Math.round(value));
                })),
        ]));

        /* ---------------- 数据 ---------------- */
        wrap.appendChild(section('Data', [
            row({ icon: 'download', label: 'Export Phone Data', hint: 'Saves chats, Moments, and notes as a JSON file' },
                h('button', { class: 'mp-btn small', type: 'button', text: 'Export', onclick: () => exportData() })),
            row({ icon: 'upload', label: 'Import', hint: 'Overwrites phone data in the current chat' },
                h('button', { class: 'mp-btn small', type: 'button', text: 'Choose File', onclick: () => importData() })),
            row({ icon: 'trash', label: 'Reset Phone', hint: 'Clears current chat phone data only; story and card are untouched' },
                h('button', { class: 'mp-btn small danger', type: 'button', text: 'Clear', onclick: () => clearAll() })),
        ]));

        /* ---------------- 关于 ---------------- */
        wrap.appendChild(section('About', [
            h('div', { class: 'mp-about' },
                h('div', { class: 'mp-about__logo' }, icon('phone')),
                h('div', { class: 'mp-about__name', text: 'Mirage Phone' }),
                h('div', { class: 'mp-about__ver', text: 'Mirage Phone · v1.6.5' }),
                h('div', { class: 'mp-about__text', text: 'A companion phone for SillyTavern. Everything is generated by your connected model and stored per chat.' }),
            ),
            helpRow('Drag', 'Hold the top status bar to drag the phone anywhere'),
            helpRow('Double-Click', 'Double-click the top bar to toggle window / fullscreen'),
            helpRow('Long-Press Msg', 'Copy, bring into story, or delete'),
            helpRow('Chat History', 'Tap ··· in the top right to send the conversation into the next story turn'),
        ]));

        body.appendChild(wrap);
        body.scrollTop = keep;
    }

    /* ------------------------------ 组件 ------------------------------ */

    function patchAI(patch) {
        const current = getSettings();
        current.ai = { ...(current.ai || {}), ...patch };
        saveNow('settings');
        render();
    }

    function patchTTS(patch) {
        const current = getSettings();
        current.tts = { ...(current.tts || {}), ...patch };
        saveNow('settings');
        render();
    }

    /**
     * 工作流输入框：边打边存（不重渲染，粘贴不会被打断），
     * 另外给「读剪贴板」「选文件」两个入口——手机长按弹不出粘贴菜单时也能进。
     */
    function workflowField() {
        const textarea = h('textarea', {
            class: 'mp-input mp-workflow__input', rows: '6', spellcheck: 'false',
            placeholder: '{ "3": { "class_type": "KSampler", ... } }',
        });
        textarea.value = getSettings().image?.comfyWorkflow || '';
        const info = h('div', { class: 'mp-st-hint' });
        let timer = 0;

        const commit = text => {
            const value = String(text || '');
            const current = getSettings();
            current.image = { ...(current.image || {}), comfyWorkflow: value };
            saveNow('settings');
            if (!value.trim()) { info.textContent = 'Blank = use built-in txt2img workflow'; return; }
            try {
                const parsed = JSON.parse(value);
                const uiFormat = parsed && Array.isArray(parsed.nodes) && Array.isArray(parsed.links);
                info.textContent = uiFormat
                    ? 'Saved · ' + value.length + ' chars · This is ComfyUI UI format; please use Export (API) format'
                    : 'Saved · ' + value.length + ' chars · Valid JSON';
            } catch {
                info.textContent = 'Saved · ' + value.length + ' chars · Invalid JSON';
            }
        };

        textarea.addEventListener('input', () => {
            clearTimeout(timer);
            timer = setTimeout(() => commit(textarea.value), 400);
        });
        textarea.addEventListener('change', () => { clearTimeout(timer); commit(textarea.value); });

        const readClipboard = h('button', { type: 'button', class: 'mp-btn ghost small', text: 'Paste Clipboard' });
        readClipboard.addEventListener('click', async () => {
            try {
                const text = await navigator.clipboard.readText();
                if (!text.trim()) { toast('Clipboard is empty'); return; }
                textarea.value = text;
                commit(text);
                toast('Pasted ' + text.length + ' chars');
            } catch {
                toast('Cannot read clipboard: paste manually or use Choose File', 3600);
            }
        });

        const fileInput = h('input', { type: 'file', accept: '.json,application/json,text/plain', style: { display: 'none' } });
        fileInput.addEventListener('change', async () => {
            const file = fileInput.files?.[0];
            fileInput.remove();
            if (!file) return;
            try {
                const text = await file.text();
                textarea.value = text;
                commit(text);
                toast('Imported ' + file.name);
            } catch {
                toast('Failed to read file', 3000);
            }
        });
        const pick = h('button', { type: 'button', class: 'mp-btn ghost small', text: 'Choose File' });
        pick.addEventListener('click', () => { document.body.appendChild(fileInput); fileInput.click(); });

        return h('div', { class: 'mp-field mp-workflow' },
            textarea,
            h('div', { class: 'mp-workflow__bar' }, readClipboard, pick),
            info,
        );
    }

    /** 滑杆用：只写设置、不重渲染，拖的时候不会被重画打断。 */
    function updateTts(patch) {
        const current = getSettings();
        current.tts = { ...(current.tts || {}), ...patch };
        saveNow('settings');
    }

    function patchImage(patch) {
        const current = getSettings();
        current.image = { ...(current.image || {}), ...patch };
        saveNow('settings');
        render();
    }

    function section(title, rows) {
        return h('div', { class: 'mp-section' },
            h('div', { class: 'mp-section__title', text: title }),
            h('div', { class: 'mp-card' }, rows.filter(Boolean)),
        );
    }

    function row({ icon: iconName, label, hint, control, onClick }, ...rest) {
        const content = control || rest[0] || null;
        if (content && (content.classList?.contains('mp-choices') || content.classList?.contains('mp-wallpapers') || content.classList?.contains('mp-swatches') || content.classList?.contains('mp-field') || content.classList?.contains('mp-range'))) {
            return h('div', { class: 'mp-row is-block' + (onClick ? ' is-tap' : '') },
                h('div', { class: 'mp-row__head' },
                    h('span', { class: 'mp-row__icon' }, icon(iconName || 'settings')),
                    h('div', { class: 'mp-row__main' },
                        h('div', { class: 'mp-row__label', text: label }),
                        hint ? h('div', { class: 'mp-row__hint', text: hint }) : null,
                    ),
                ),
                content,
            );
        }
        return h('div', { class: 'mp-row' + (onClick ? ' is-tap' : ''), onclick: onClick },
            h('span', { class: 'mp-row__icon' }, icon(iconName || 'settings')),
            h('div', { class: 'mp-row__main' },
                h('div', { class: 'mp-row__label', text: label }),
                hint ? h('div', { class: 'mp-row__hint', text: hint }) : null,
            ),
            content,
        );
    }

    function helpRow(title, text) {
        return h('div', { class: 'mp-row' },
            h('div', { class: 'mp-row__main' },
                h('div', { class: 'mp-row__label', text: title }),
                h('div', { class: 'mp-row__hint', text }),
            ),
        );
    }

    function choices(list, value, onPick) {
        return h('div', { class: 'mp-choices' }, list.map(([id, label]) =>
            h('button', { class: 'mp-choice' + (value === id ? ' on' : ''), type: 'button', text: label, onclick: () => onPick(id) }),
        ));
    }

    function swatches(value, onPick) {
        return h('div', { class: 'mp-swatches' }, Object.entries(ACCENTS).map(([id, accent]) =>
            h('button', {
                class: 'mp-swatch' + (value === id ? ' on' : ''),
                type: 'button',
                title: accent.name,
                'aria-label': accent.name,
                style: { background: 'linear-gradient(145deg,' + accent.soft + ',' + accent.color + ')' },
                onclick: () => onPick(id),
            }),
        ));
    }

    function toggle(value, onChange) {
        const btn = h('button', { class: 'mp-switch', type: 'button', role: 'switch', 'aria-checked': value ? 'true' : 'false' });
        btn.addEventListener('click', () => {
            const next = btn.getAttribute('aria-checked') !== 'true';
            btn.setAttribute('aria-checked', next ? 'true' : 'false');
            onChange(next);
        });
        return btn;
    }

    function slider(min, max, step, value, format, onInput) {
        const out = h('span', { class: 'mp-row__value', text: format(value) });
        const input = h('input', {
            class: 'mp-slider', type: 'range', min: String(min), max: String(max), step: String(step), value: String(value),
            oninput: event => {
                const v = Number(event.target.value);
                out.textContent = format(v);
                onInput(v);
            },
        });
        return h('div', { class: 'mp-range' }, h('div', { class: 'mp-range__top' }, h('span', { text: '' }), out), input);
    }

    function textInput(value, placeholder, onInput) {
        return h('input', {
            class: 'mp-input', type: 'text', value: value || '', placeholder,
            onchange: event => onInput(event.target.value.trim()),
        });
    }

    /* ------------------------------ 动作 ------------------------------ */

    function uploadWallpaper() {
        const file = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
        file.addEventListener('change', async () => {
            const f = file.files?.[0];
            if (!f) return;
            try {
                const stored = await storeImage(f);
                localStorage.setItem('mirage_phone_wall', stored.url);
                patchSettings('wallpaper', 'custom');
                nav.applyTheme();
                toast('Wallpaper updated');
                render();
            } catch (error) {
                toast('Cannot use this image: ' + error.message);
            }
        });
        document.body.appendChild(file);
        file.click();
        setTimeout(() => file.remove(), 60000);
    }

    function exportData() {
        const payload = { app: 'mirage-phone', version: 1, exportedAt: new Date().toISOString(), data: getData() };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = h('a', { href: url, download: 'mirage-phone-' + new Date().toISOString().slice(0, 10) + '.json' });
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 3000);
        toast('Exported');
    }

    function importData() {
        const file = h('input', { type: 'file', accept: 'application/json,.json', style: { display: 'none' } });
        file.addEventListener('change', async () => {
            const f = file.files?.[0];
            if (!f) return;
            try {
                const text = await f.text();
                const parsed = JSON.parse(text);
                const ok = await confirmSheet('Importing will overwrite phone data in this chat. Continue?', { ok: 'Import' });
                if (!ok) return;
                replaceData(parsed.data || parsed);
                toast('Import complete');
                render();
                nav.refreshAll();
            } catch (error) {
                toast('Cannot read file: ' + error.message);
            }
        });
        document.body.appendChild(file);
        file.click();
        setTimeout(() => file.remove(), 60000);
    }

    async function clearAll() {
        const ok = await confirmSheet('Clear all phone data in this chat? Chats, Moments, and notes will be removed. SillyTavern story is unaffected.', { ok: 'Clear', danger: true });
        if (!ok) return;
        resetData();
        toast('Cleared');
        nav.home();
        nav.refreshAll();
    }

    render();
    return { refresh: render };
}