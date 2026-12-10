/**
 * Nearby: people around you. Separate DMs (not mixed with Chat), global profile, switchable circles.
 */
import { h, icon, avatar, sheet, toast } from '../render.js';
import { getData, getCast, saveNow, getSettings, getSelfProfile } from '../store.js';
import { userName } from '../st.js';
import { replyInChat, generateDatingBoard } from '../ai.js';
import { powerOf } from '../power.js';
import { storeImage } from '../images.js';

const GROUPS = [
  { id: 'nearby', name: 'Nearby', tier: 0, levels: ['Student', 'Clerk', 'Freelancer', 'Office Worker', 'Courier'] },
  { id: 'nights', name: 'Nightlife', tier: 1, levels: ['Bartender', 'Night Model', 'Lounge Singer', 'Photographer'] },
  { id: 'debutante', name: 'Socialites', tier: 2, levels: ['Socialite', 'Heiress', 'Rising Actress', 'Gallery Owner'] },
  { id: 'noble', name: 'Aristocracy', tier: 3, levels: ['Countess', 'Heir', 'Chaebol Heiress', 'Princess'] },
];
const INTENTS = ['Right now', 'Free tonight', 'Drinks first', 'Ongoing', 'No small talk'];
const NEEDS = [
  'Tonight, no long chatting. Good stamina and no hesitation.',
  'Just want to be held till morning. Comfortable build, no twenty questions.',
  'Looking for someone regular, long-term. Clean, perceptive, no fake act.',
  'Drinks first, see if we click. Good stamina is a must, the rest is negotiable.',
  'Free after midnight, don\'t text during the day. Be direct, no clinginess.',
  'I don\'t beat around the bush. If you\'re into it, come over; if not, don\'t waste my time.',
];
const DEMANDS = [
  'At least 180cm, toned build. Swipe left if you\'re indecisive.',
  'Not too skinny—strong enough to lift me. Freshly showered, no smoke smell.',
  'Both stamina and energy need to be on point. Don\'t waste my time otherwise.',
  'Good-looking and well-groomed. No seeing other people on the side.',
  'Able to pick me up by car. Keep your word and don\'t flake.',
];
const DESCS = [
  'Night shift at a convenience store, mostly asleep by day. Quiet, but very direct.',
  'Long-haul driver, always on the road. If we meet, we meet—no dragging it out.',
  'Designer, living alone in a spotless place. Prefer quiet company.',
  'Bar owner with an upside-down schedule. Looking for someone who gets it without much talk.',
  'Recent grad renting near Old Town. Shy at first, very affectionate once close.',
];

const pick = (list, index) => list[index % list.length];

function profile() {
  const settings = getSettings();
  if (!settings.dating || typeof settings.dating !== 'object') settings.dating = {};
  settings.dating.profile = settings.dating.profile || {};
  const me = settings.dating.profile;
  // 第一次进来自动从「心」里补：名字 + 自我描述
  if (!me.name) me.name = userName() || 'Me';
  if (!me.desc) {
    const intro = heartIntro();
    if (intro) me.desc = intro;
  }
  return me;
}

function state() {
  const data = getData();
  if (!data.dating || typeof data.dating !== 'object') data.dating = {};
  if (typeof data.dating.group !== 'string') data.dating.group = 'nearby';
  if (!data.dating.board || typeof data.dating.board !== 'object') data.dating.board = {};
  if (!data.dating.chats || typeof data.dating.chats !== 'object') data.dating.chats = {};
  if (!Array.isArray(data.dating.inbox)) data.dating.inbox = [];
  return data.dating;
}

/**
 * 读「心」里的自画像。
 * 注意：心里存的是 power 对象（颜值/谈吐/金钱/家境四维），不是单个数字，
 * 以前 Number(self.power) 得到 NaN → 永远 0 档，所以 9999 也显示"不够"。
 */
function heartScore() {
  try {
    const self = getSelfProfile() || {};
    return powerOf({ name: userName() || 'Me', desc: self.personality || '', power: self.power }).score;
  } catch { return 0; }
}

function powerTier() {
  const score = heartScore();
  if (score >= 900) return 3;
  if (score >= 500) return 2;
  if (score >= 250) return 1;
  return 0;
}

/** 把「心」里的自画像拼成一段自我简介，夜约这边没写的时候自动填。 */
function heartIntro() {
  try {
    const self = getSelfProfile() || {};
    const parts = [
      self.appearance ? 'Appearance: ' + self.appearance : '',
      self.body ? 'Build: ' + self.body : '',
      self.family ? 'Background: ' + self.family : '',
      self.personality ? 'Personality: ' + self.personality : '',
      (self.custom || []).length ? 'Other: ' + self.custom.join(', ') : '',
    ].filter(Boolean);
    return parts.join('；').slice(0, 400);
  } catch { return ''; }
}

/** 内置圈子 + 自己加的圈子。 */
function customGroups() {
  const settings = getSettings();
  if (!settings.dating || typeof settings.dating !== 'object') settings.dating = {};
  if (!Array.isArray(settings.dating.groups)) settings.dating.groups = [];
  return settings.dating.groups;
}

function allGroups() {
  return [...GROUPS, ...customGroups()];
}

const groupOf = id => allGroups().find(group => group.id === id) || GROUPS[0];

/** 新建一个自定义圈子：名字 + 门槛档位。 */
function addGroupSheet(onDone) {
  const name = h('input', { class: 'mp-input', type: 'text', placeholder: 'Circle name, e.g. VIP Lounge' });
  const intro = h('input', { class: 'mp-input', type: 'text', placeholder: 'One-line intro (optional)' });
  const owned = customGroups();
  const manage = h('div', { class: 'mp-field-list' },
    ...(owned.length
      ? owned.map(group => h('div', { class: 'mp-row' },
        h('div', { class: 'mp-row__label', text: group.name + (group.intro ? ' · ' + group.intro : '') }),
        h('button', {
          class: 'mp-btn ghost small', type: 'button', text: 'Delete',
          onclick: () => {
            const settings = getSettings();
            settings.dating.groups = (settings.dating.groups || []).filter(item => item.id !== group.id);
            saveNow('settings');
            toast('Deleted "' + group.name + '"');
            onDone?.();
          },
        })))
      : [h('div', { class: 'mp-st-hint', text: 'No custom circles yet' })])
  );
  const tiers = h('div', { class: 'mp-dt__chips' },
    ...GROUPS.map((group, index) => h('button', {
      type: 'button', class: 'mp-dt__chip' + (index === 0 ? ' on' : ''), text: 'Tier: ' + group.name,
      onclick: event => {
        tiers.querySelectorAll('.mp-dt__chip').forEach(node => node.classList.remove('on'));
        event.currentTarget.classList.add('on');
        name.dataset.tier = String(index);
      },
    })));
  name.dataset.tier = '0';
  return sheet({
    title: 'New Circle',
    content: h('div', { class: 'mp-field-list' }, name, intro,
      h('div', { class: 'mp-st-hint', text: 'Higher tiers are hidden if your Charm/Power is too low' }), tiers,
      h('div', { class: 'mp-group__label', text: 'My Circles' }), manage),
    actions: h('button', {
      class: 'mp-btn primary small', type: 'button', text: 'Create',
      onclick: () => {
        const value = String(name.value || '').trim().slice(0, 12);
        if (!value) { toast('Enter a name first'); return; }
        const list = customGroups();
        list.push({
          id: 'c-' + Date.now().toString(36),
          name: value,
          intro: String(intro.value || '').trim().slice(0, 40),
          tier: Number(name.dataset.tier) || 0,
          levels: ['Insider', 'Newcomer', 'Regular'],
        });
        saveNow('settings');
        toast('Circle created');
        onDone?.();
      },
    }),
  });
}

function seedBoard(groupId, me) {
  const group = groupOf(groupId);
  const cast = getCast().map(person => person.name).filter(Boolean);
  const base = cast.length ? cast : ['Clara', 'Julian', 'Elena', 'Sora', 'Nightcat'];
  // 人少的时候补足到 8 个，别刷出来就一两个人
  const extra = ['Alex', 'Mia', 'Victor', 'Chloe', 'Leo', 'K', 'Rin', 'Evan'];
  const names = [...base];
  for (const name of extra) {
    if (names.length >= 8) break;
    if (!names.includes(name)) names.push(name);
  }
  const tier = Math.max(group.tier, Math.min(powerTier(), GROUPS.length - 1));
  const high = GROUPS[tier];
  return names.slice(0, 10).map((name, index) => ({
    id: 'dt-' + groupId + '-' + index,
    name,
    age: 20 + ((name.length * 3 + index) % 14),
    height: 155 + ((name.length * 7 + index * 3) % 30),
    build: ['Balanced', 'Slim', 'Toned', 'Curvy'][index % 4],
    role: (getCast().find(person => person.name === name)?.role) || pick(group.levels, index + name.length),
    tierName: high.tier > group.tier ? high.name : group.name,
    intent: pick(INTENTS, index + name.length),
    when: ['Now', 'Tonight', 'Weekend', 'After work'][index % 4],
    need: pick(NEEDS, index + name.length),
    demand: pick(DEMANDS, index + name.length + 1),
    desc: pick(DESCS, index + name.length),
    note: 'Don\'t ask too much, let\'s talk when we meet.',
    distance: (0.3 + index * 0.8).toFixed(1),
    now: index % 3 === 0,
    mine: !!(me?.published && me?.name && name === me.name),
  }));
}

export function mountDating(host, { nav }) {
  let tab = 'browse';
  let filter = '';
  let chatWith = '';
  let busy = false;

  /** AI 给的人不足 8 个时，用本地样例补足（名字不重复）。 */
  function padBoard(list, groupId, me) {
    const out = Array.isArray(list) ? list.slice() : [];
    if (out.length >= 8) return out.slice(0, 12);
    const seen = new Set(out.map(item => item.name));
    for (const person of seedBoard(groupId, me)) {
      if (out.length >= 8) break;
      if (seen.has(person.name)) continue;
      seen.add(person.name);
      out.push(person);
    }
    return out;
  }

  /** 先让模型按圈子写一批人（描述和需求都是它写的），失败再用本地样例。 */
  async function refreshBoard(data) {
    if (busy) return;
    busy = true;
    render();
    try {
      const group = groupOf(data.group);
      const me = profile();
      const self = {
        name: me.name || userName(),
        ...(getSelfProfile() || {}),
        intent: me.intent,
        need: me.need,
        demand: me.demand,
      };
      const list = await generateDatingBoard({ group: group.name, tier: group.tier, count: 10, self });
      const merged = padBoard(list, data.group, me);
      data.board[data.group] = merged;
      toast(merged.length + ' people nearby');
    } catch (error) {
      data.board[data.group] = seedBoard(data.group, profile());
      toast('AI error: ' + String(error?.message || 'Unknown').slice(0, 30), 3200);
    } finally {
      busy = false;
      saveNow('data');
      render();
    }
  }
  const el = h('div', { class: 'mp-dt' });
  const body = h('div', { class: 'mp-dt__body' });
  el.append(
    h('div', { class: 'mp-nav' },
      h('button', { class: 'mp-nav__btn', type: 'button', 'aria-label': 'Back', onclick: () => (chatWith ? closeChat() : nav.home()) }, icon('back')),
      h('div', { class: 'mp-nav__title' }, 'Nearby', h('small', { text: 'NEARBY' })),
      h('div', { class: 'mp-nav__spacer' }),
    ),
    body,
  );
  host.appendChild(el);

  function render() {
    if (chatWith) return renderChat();
    const data = state();
    body.innerHTML = '';
    body.appendChild(h('div', { class: 'mp-dt__tabs' },
      ...[['browse', 'Nearby'], ['me', 'My Profile'], ['mail', 'Inbox']].map(([id, label]) => h('button', {
        type: 'button', class: 'mp-dt__tab' + (tab === id ? ' on' : ''), text: label,
        onclick: () => { tab = id; render(); },
      }))));
    body.appendChild(h('div', { class: 'mp-dt__groups' }, ...allGroups().map(group => h('button', {
      type: 'button',
      class: 'mp-dt__group' + (data.group === group.id ? ' on' : '') + (powerTier() < group.tier ? ' locked' : ''),
      text: group.name + (powerTier() < group.tier ? ' 🔒' : ''),
      onclick: () => {
        if (powerTier() < group.tier) { toast('Power too low to enter ' + group.name); return; }
        data.group = group.id;
        data.board[group.id] = seedBoard(group.id, profile());
        saveNow('data');
        render();
      },
    })), h('button', {
      type: 'button', class: 'mp-dt__group', text: '＋',
      onclick: () => addGroupSheet(() => render()),
    })));
    if (tab === 'me') return renderMe(data);
    if (tab === 'mail') return renderMail(data);
    renderBrowse(data);
  }

  function renderBrowse(data) {
    const input = h('input', { class: 'mp-input', type: 'text', placeholder: 'Search name, job, or preference (Enter to AI search)', value: filter,
      oninput: event => { filter = event.target.value.trim(); renderList(); },
      onkeydown: event => { if (event.key === 'Enter') searchPeople(); } });
    async function searchPeople() {
      const query = String(input.value || '').trim();
      if (!query) { toast('Describe who you are looking for'); return; }
      if (typeof busy !== 'undefined') busy = true;
      toast('Searching for "' + query + '"…');
      try {
        const found = await generateDatingBoard({
          group: groupOf(data.group).name, tier: groupOf(data.group).tier, count: 6, self: profile(), query,
        });
        const board = data.board[data.group] || [];
        const names = new Set(board.map(item => item.name));
        let added = 0;
        for (const person of found) {
          if (!person?.name || names.has(person.name)) continue;
          board.push(person);
          names.add(person.name);
          added += 1;
        }
        data.board[data.group] = board.slice(0, 40);
        saveNow('data');
        render();
        toast(added ? 'Found ' + added : 'No matches, try another description');
      } catch (error) {
        toast('Search failed: ' + error.message);
      }
    }
    body.appendChild(h('div', { class: 'mp-dt__search' }, icon('search'), input));
    const list = h('div', { class: 'mp-dt__list' });
    body.appendChild(list);
    body.appendChild(h('div', { class: 'mp-dt__publish' },
      h('button', {
        class: 'mp-btn small', type: 'button', text: busy ? 'Searching…' : 'Refresh Nearby',
        disabled: busy,
        onclick: () => refreshBoard(data),
      }),
      h('button', {
        class: 'mp-btn ghost small', type: 'button', text: 'Inbox (' + data.inbox.length + ')',
        onclick: () => { tab = 'mail'; render(); },
      }),
    ));
    function renderList() {
      list.innerHTML = '';
      const board = data.board[data.group]?.length ? data.board[data.group] : (data.board[data.group] = seedBoard(data.group, profile()));
      const shown = filter ? board.filter(item => [item.name, item.role, item.intent].join(' ').includes(filter)) : board;
      if (!shown.length) {
        list.appendChild(h('div', { class: 'mp-st-hint', text: 'No matching people nearby.' }));
        if (filter) {
          list.appendChild(h('button', {
            class: 'mp-btn small', type: 'button', text: 'Search "' + filter.slice(0, 12) + '"',
            onclick: () => searchPeople(),
          }));
        }
      }
      for (const item of shown) {
        list.appendChild(h('div', { class: 'mp-dt__card', onclick: () => openDetail(item) },
          avatar({ name: item.name, size: 46, link: false }),
          h('div', { class: 'mp-dt__main' },
            h('div', { class: 'mp-dt__line' },
              h('span', { class: 'mp-dt__name', text: item.name }),
              item.mine ? h('span', { class: 'mp-dt__mine', text: 'Me' }) : null,
              item.now ? h('span', { class: 'mp-dt__now', text: 'Right Now' }) : null,
              h('span', { class: 'mp-dt__dist', text: item.distance + ' km' })),
            h('div', { class: 'mp-dt__meta', text: [item.age + ' yrs', item.height + 'cm', item.build, item.role].join(' · ') }),
            h('div', { class: 'mp-dt__tags' },
              h('span', { class: 'mp-dt__tag', text: item.intent }),
              h('span', { class: 'mp-dt__tag', text: item.when })),
            item.need ? h('div', { class: 'mp-dt__need', text: 'Looking for: ' + item.need }) : null,
            item.demand ? h('div', { class: 'mp-dt__need', text: 'Requirements: ' + item.demand }) : null,
            item.desc ? h('div', { class: 'mp-dt__meta', text: item.desc }) : null,
          )));
      }
    }
    renderList();
  }

  function openDetail(item) {
    return sheet({
      title: item.name,
      content: h('div', { class: 'mp-field-list' },
        h('div', { class: 'mp-dt__detail' },
          avatar({ name: item.name, size: 60, link: false }),
          h('div', {}, h('div', { class: 'mp-dt__detail-name', text: item.name }),
            h('div', { class: 'mp-dt__meta', text: [item.age + ' yrs', item.height + 'cm', item.build, item.role].filter(Boolean).join(' · ') }),
            h('div', { class: 'mp-dt__meta', text: item.tierName || '' }))),
        item.desc ? h('div', { class: 'mp-dt__descbox' }, h('span', { class: 'mp-dt__needlabel', text: 'About Them' }), h('div', { class: 'mp-me__bio', text: item.desc })) : null,
        item.need ? h('div', { class: 'mp-dt__needbox' }, h('span', { class: 'mp-dt__needlabel', text: 'Looking For' }), h('div', { class: 'mp-me__bio', text: item.need })) : null,
        item.demand ? h('div', { class: 'mp-dt__needbox' }, h('span', { class: 'mp-dt__needlabel', text: 'Requirements' }), h('div', { class: 'mp-me__bio', text: item.demand })) : null,
      ),
      actions: h('div', { style: { display: 'flex', gap: '8px' } },
        h('button', { class: 'mp-btn small', type: 'button', text: 'Message',
          onclick: () => { close(); openChatWith(item.name); } }),
        h('button', { class: 'mp-btn primary small', type: 'button', text: 'Ask Out',
          onclick: () => { close(); openWhen(item); } }),
      ),
    });
    function close() { try { document.querySelector('.mp-sheet-backdrop')?.click(); } catch { /* ignore */ } }
  }

  function openWhen(item) {
    const when = h('input', { class: 'mp-input', type: 'text', placeholder: 'When', value: item.now ? 'Now' : '' });
    const where = h('input', { class: 'mp-input', type: 'text', placeholder: 'Where to meet' });
    const extra = h('textarea', { class: 'mp-input', rows: '2', placeholder: 'Add a note (optional)' });
    return sheet({
      title: 'Meet ' + item.name,
      content: h('div', { class: 'mp-field-list' }, when, where, extra),
      actions: h('button', {
        class: 'mp-btn primary small', type: 'button', text: 'Send',
        onclick: () => {
          const parts = [when.value.trim(), where.value.trim(), extra.value.trim()].filter(Boolean);
          openChatWith(item.name, parts.join(' · ') || 'Free right now?');
        },
      }),
    });
  }

  function openChatWith(name, seedText = '') {
    const data = state();
    if (!data.chats[name]) data.chats[name] = { messages: [], at: Date.now() };
    if (seedText) data.chats[name].messages.push({ from: 'me', text: seedText, ts: Date.now() });
    saveNow('data');
    chatWith = name;
    render();
  }

  function closeChat() { chatWith = ''; render(); }

  function renderChat() {
    const data = state();
    const chat = data.chats[chatWith] || { messages: [] };
    if (!chat.messages) chat.messages = [];
    body.innerHTML = '';
    body.appendChild(h('div', { class: 'mp-dt__chat-head' },
      h('button', { type: 'button', class: 'mp-dt__chat-back', text: '‹ Back', onclick: closeChat }),
      h('div', { class: 'mp-dt__chat-name', text: chatWith }),
      h('button', { type: 'button', class: 'mp-dt__chat-clear', text: 'Clear', onclick: () => {
        chat.messages = [];
        saveNow('data');
        render();
      } }),
    ));
    const list = h('div', { class: 'mp-dt__msgs' });
    for (const msg of chat.messages) {
      const kind = msg.type === 'image' ? 'Image' : msg.type === 'video' ? 'Video' : '';
      list.appendChild(h('div', { class: 'mp-dt__msg' + (msg.from === 'me' ? ' mine' : '') },
        h('div', { class: 'mp-dt__bubble' + (kind ? ' is-media' : '') },
          msg.type === 'image' && msg.url
            ? h('img', { class: 'mp-dt__photo', src: msg.url, alt: '' })
            : null,
          msg.type === 'video' && msg.url
            ? h('video', { class: 'mp-dt__video', src: msg.url, controls: 'true', playsinline: 'true' })
            : null,
          kind ? h('div', { class: 'mp-dt__media-tag', text: (kind === 'Image' ? '📷 ' : '📹 ') + kind }) : null,
          (!msg.url && msg.url_text) ? h('div', { class: 'mp-dt__media-url', text: msg.url_text }) : null,
          h('div', { class: 'mp-dt__media-desc', text: msg.text }))));
    }
    body.appendChild(list);
    const input = h('input', { class: 'mp-input', type: 'text', placeholder: 'Say something…' });
    const send = async () => {
      const text = input.value.trim();
      if (!text) return;
      input.value = '';
      chat.messages.push({ from: 'me', text, ts: Date.now() });
      saveNow('data');
      render();
      const pending = { from: 'them', text: '…' };
      chat.messages.push(pending);
      render();
      try {
        const reply = await replyInChat({
          app: 'Nearby',
          chat: { name: chatWith },
          messages: chat.messages.map(m => ({ mine: m.from === 'me', text: m.text, name: m.from === 'me' ? userName() : chatWith })),
        });
        pending.text = reply || '……';
      } catch { pending.text = '……'; }
      saveNow('data');
      render();
    };
    // 图片 / 视频 / 表情：可以自己描述
    const mediaRow = h('div', { class: 'mp-tg__media' },
      h('button', { type: 'button', class: 'mp-chip', text: 'Emoji', onclick: () => {
        const pick = ['🙂', '😏', '😍', '🥵', '😈', '💦', '🔥', '❤️'][Math.floor(Math.random() * 8)];
        input.value += pick;
        input.focus?.();
      } }),
      h('button', { type: 'button', class: 'mp-chip', text: 'Image', onclick: () => sendMedia('image') }),
      h('button', { type: 'button', class: 'mp-chip', text: 'Video', onclick: () => sendMedia('video') }),
      h('button', {
        type: 'button', class: 'mp-chip',
        text: 'Length ' + (Number(getSettings()?.dating?.replyTokens) || 160) + 't',
        onclick: () => {
          const settings = getSettings();
          if (!settings.dating || typeof settings.dating !== 'object') settings.dating = {};
          const steps = [80, 160, 320, 600];
          const current = Number(settings.dating.replyTokens) || 160;
          const next = steps[(steps.indexOf(current) + 1) % steps.length] || 160;
          settings.dating.replyTokens = next;
          saveNow('settings');
          toast('Reply length set to ~' + next + ' tokens');
          render();
        },
      }),
    );
    body.appendChild(mediaRow);

    function sendMedia(kind) {
      const label = kind === 'image' ? 'Image' : 'Video';
      const file = h('input', {
        type: 'file', accept: kind === 'image' ? 'image/*' : 'video/*',
        style: { display: 'none' },
      });
      const pick = h('button', { class: 'mp-btn', type: 'button', text: 'Choose ' + label + ' from Device' });
      const preview = h('div', { class: 'mp-photo-preview' });
      const desc = h('input', { class: 'mp-input', type: 'text', placeholder: 'Caption (optional)' });
      let mediaUrl = '';
      pick.addEventListener('click', () => file.click());
      file.addEventListener('change', async () => {
        const picked = file.files && file.files[0];
        if (!picked) return;
        try {
          if (kind === 'image') {
            const stored = await storeImage(picked);
            mediaUrl = stored.url;
          } else {
            mediaUrl = await new Promise((resolve, reject) => {
              if (picked.size > 12 * 1024 * 1024) {
                reject(new Error('Video too large (max 12MB)'));
                return;
              }
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result || ''));
              reader.onerror = () => reject(new Error('Failed to read file'));
              reader.readAsDataURL(picked);
            });
          }
          preview.innerHTML = '';
          preview.appendChild(kind === 'image'
            ? h('img', { src: mediaUrl, alt: '' })
            : h('video', { src: mediaUrl, controls: 'true', playsinline: 'true' }));
          toast(label + ' ready');
        } catch (error) {
          toast('Could not read ' + label + ': ' + error.message);
        }
      });
      const box = sheet({
        title: 'Send ' + label,
        content: h('div', { class: 'mp-field-list' }, preview, pick, file, desc),
        actions: h('button', {
          class: 'mp-btn primary small', type: 'button', text: 'Send',
          onclick: () => {
            const text = desc.value.trim() || '（' + label + '）';
            box.close();
            chat.messages.push({
              from: 'me', type: kind, text,
              url: mediaUrl, ts: Date.now(),
            });
            saveNow('data');
            render();
          },
        }),
      });
      return box;
    }

    body.appendChild(h('div', { class: 'mp-cm__composer' }, input,
      h('button', { type: 'button', class: 'mp-cm__send', onclick: send }, 'Send')));
    requestAnimationFrame(() => { list.scrollTop = list.scrollHeight; });
  }

  function renderMail(data) {
    body.appendChild(h('div', { class: 'mp-group__label', text: 'Invitations (' + data.inbox.length + ')' }));
    if (!data.inbox.length) {
      body.appendChild(h('div', { class: 'mp-st-hint', text: 'No messages yet. Publish your profile in My Profile to get invitations.' }));
    }
    for (const mail of data.inbox) {
      body.appendChild(h('div', { class: 'mp-dt__invite', onclick: () => openChatWith(mail.name, '') },
        h('div', { class: 'mp-dt__line' },
          h('span', { class: 'mp-dt__name', text: mail.name }),
          h('span', { class: 'mp-dt__dist', text: 'Reply' })),
        mail.desc ? h('div', { class: 'mp-dt__need', text: mail.desc }) : null,
        mail.need ? h('div', { class: 'mp-dt__need', text: 'Looking for: ' + mail.need }) : null,
        h('div', { class: 'mp-dt__invite-text', text: mail.text }),
      ));
    }
  }

  /** 一键把《心》里的资料抄过来（长相/身体/家世/性格/自定义/喜好）。 */
  function fillFromHeart() {
    const me = profile();
    const self = getSelfProfile() || {};
    me.name = String(me.name || userName() || 'Me').slice(0, 20);
    const parts = [
      self.appearance ? 'Appearance: ' + self.appearance : '',
      self.body ? 'Build: ' + self.body : '',
      self.family ? 'Background: ' + self.family : '',
      self.personality ? 'Personality: ' + self.personality : '',
      (self.custom || []).length ? 'Other: ' + self.custom.join(', ') : '',
    ].filter(Boolean);
    if (parts.length) me.desc = parts.join('；').slice(0, 400);
    if (!me.need && (self.likes || []).length) me.need = 'Likes: ' + self.likes.join(', ');
    if (!me.demand && (self.dislikes || []).length) me.demand = 'Dislikes: ' + self.dislikes.join(', ');
    saveNow('settings');
    return me;
  }

  function renderMe(data) {
    const me = profile();
    body.appendChild(h('div', { class: 'mp-dt__me-head' },
      avatar({ name: me.name || userName() || 'Me', size: 56, link: false }),
      h('div', {},
        h('div', { class: 'mp-dt__name', text: me.name || userName() || 'Me' }),
        h('div', { class: 'mp-dt__meta', text: [me.age, me.height && me.height + 'cm', me.build, me.role].filter(Boolean).join(' · ') || 'Profile incomplete' })),
    ));
    const rows = h('div', { class: 'mp-field-list' });
    for (const [key, label, placeholder] of [['name', 'Name', userName() || 'Me'], ['age', 'Age', '23'], ['height', 'Height', '170'], ['build', 'Build', 'Balanced'], ['role', 'Job', 'Student']]) {
      const input = h('input', { class: 'mp-input', type: 'text', placeholder });
      input.value = me[key] || '';
      input.addEventListener('change', () => { me[key] = input.value.trim(); saveNow('settings'); });
      rows.append(h('div', { class: 'mp-group__label', text: label }), input);
    }
    rows.appendChild(h('div', { class: 'mp-group__label', text: 'Preferences' }));
    rows.appendChild(h('div', { class: 'mp-dt__chips' }, ...INTENTS.map(value => h('button', {
      type: 'button', class: 'mp-dt__chip' + (me.intent === value ? ' on' : ''), text: value,
      onclick: () => { me.intent = value; saveNow('settings'); render(); },
    }))));
    for (const [key, label, placeholder] of [
      ['desc', 'About Me', 'Hobbies, personality, physique, etc.'],
      ['need', 'Looking For', 'Type of person, build, or experience'],
      ['demand', 'Requirements', 'Appearance, build, timing, boundaries'],
    ]) {
      const area = h('textarea', { class: 'mp-input', rows: '4', placeholder });
      area.value = me[key] || '';
      area.addEventListener('change', () => { me[key] = area.value.trim(); saveNow('settings'); });
      rows.append(h('div', { class: 'mp-group__label', text: label }), area);
    }
    body.appendChild(rows);
    body.appendChild(h('div', { class: 'mp-dt__publish' },
      h('button', {
        class: 'mp-btn small', type: 'button', text: 'Auto-fill from Heart',
        onclick: () => {
          fillFromHeart();
          render();
          toast('Filled from Heart profile');
        },
      }),
      h('button', {
        class: 'mp-btn primary small', type: 'button',
        text: me.published ? 'Published (waiting for replies)' : 'Publish Profile',
        onclick: () => {
          me.published = !me.published;
          me.name = me.name || userName() || 'Me';
          saveNow('settings');
          if (me.published) {
            const pool = seedBoard(data.group, me).filter(item => item.name !== me.name).slice(0, 3);
            data.inbox = pool.map((item, index) => ({
              id: 'iv-' + Date.now().toString(36) + index,
              name: item.name,
              desc: item.desc,
              need: item.need,
              text: ['Saw your post—free tonight?', 'You sound like a great match. Pick a time.', 'I\'m free whenever, you decide.'][index % 3],
              at: Date.now(),
            }));
            saveNow('data');
            toast('Published! ' + data.inbox.length + ' messages in inbox');
          } else {
            data.inbox = [];
            saveNow('data');
            toast('Unpublished');
          }
          render();
        },
      }),
      h('button', {
        class: 'mp-btn ghost small', type: 'button',
        text: 'Heart Power ' + heartScore() + ' · Circle: ' + groupOf(state().group).name,
        onclick: () => nav.go('heart'),
      }),
    ));
  }

  render();
  return { refresh: render };
}
