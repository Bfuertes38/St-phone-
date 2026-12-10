/** Me: personal hub with profile, assets, world info, account, and shortcuts. */
import { h, icon, avatar, sheet, toast } from '../render.js';
import { getData, getSettings, installedApps } from '../store.js';
import { getCast } from '../store.js';
import { changeAvatar, changeAvatarUrl, removeAvatar } from '../avatars.js';
import { userName, personaAvatarUrl, currentCharacter, personaDescription } from '../st.js';
import { openFavorites } from '../favorites.js';


export function mountMe(host, { nav }) {
    nav.setChrome?.('dark');
    const el = h('div', { class: 'mp-me-page' });
    const body = h('div', { class: 'mp-me-page__body' });
    el.appendChild(body);
    host.appendChild(el);

    function render() {
        const data = getData();
        const settings = getSettings();
        const name = userName() || 'Me';
        const cast = getCast();
        const world = currentCharacter()?.name || 'No Character Selected';
        const unread = (data.threads || []).reduce((sum, thread) => sum + (thread.unread || 0), 0);
        const apps = installedApps();
        body.innerHTML = '';

        const meAvatar = avatar({ name, size: 72, src: personaAvatarUrl(), link: false });
        meAvatar.style.cursor = 'pointer';
        meAvatar.title = 'Tap to change avatar';
        meAvatar.addEventListener('click', () => avatarSheet(name));
        body.appendChild(h('div', { class: 'mp-me-page__hero' },
            meAvatar,
            h('div', { class: 'mp-me-page__id' },
                h('div', { class: 'mp-me-page__name', text: name }),
                h('div', { class: 'mp-me-page__sub', text: world }),
                h('div', { class: 'mp-me-page__bio', text: (personaDescription() || 'Owner of this phone in this world.').slice(0, 80) }),
            ),
            h('button', { type: 'button', class: 'mp-me-page__edit', 'aria-label': 'Settings', onclick: () => nav.go('settings') }, icon('settings')),
        ));

        body.appendChild(h('div', { class: 'mp-me-page__stats' },
            stat('Contacts', String(cast.length)),
            stat('Unread', String(unread)),
            stat('Assets', '$' + Math.round(data.stocks?.cash ?? 100000).toLocaleString('en-US')),
        ));

        body.appendChild(section('My Stuff', [
            row('Favorites', ((data.favorites || []).length || 0) + ' posts', 'star', () => openFavorites()),
            row('Wallet', 'Balance & transactions', 'wallet', () => nav.go('wallet')),
            row('Photos', 'Photos taken in this world', 'photos', () => nav.go('photos')),
            row('Spark', 'People you are dating', 'spark', () => nav.go('spark')),
            row('Stocks', 'My portfolio', 'stocks', () => nav.go('stocks')),
        ]));

        body.appendChild(section('Account', [
            row('Current Character', world, 'user', () => toast('Switch character cards in SillyTavern')),
            row('Window Mode', 'Toggle Fullscreen / Floating', 'maximize', () => { globalThis.MiragePhone?.toggleFloat?.(); toast('Window mode toggled'); }),
            row('Phone AI', settings.ai?.useMain !== false ? 'Follow Main ST API' : 'Custom API', 'sparkle', () => nav.go('settings')),
            row('Installed Apps', apps.map(app => app.name).join(', ') || 'Built-in apps only', 'grid', () => nav.go('store')),
        ]));

        body.appendChild(section('About', [
            row('Version', 'Mirage Phone ' + (settings.version || '1.4.2'), 'info', () => toast('Mirage Phone')),
            row('Settings', 'Appearance, AI, Data', 'settings', () => nav.go('settings')),
        ]));
    }

    function avatarSheet(name) {
        const s = sheet({
            title: 'My Avatar',
            content: h('div', { class: 'mp-field-list' },
                h('button', { class: 'mp-chip', type: 'button', onclick: () => { s.close(); uploadAvatar(name); } }, icon('camera'), 'Upload Image'),
                h('button', { class: 'mp-chip', type: 'button', onclick: () => { s.close(); urlAvatar(name); } }, icon('link'), 'Paste URL'),
                h('button', { class: 'mp-chip', type: 'button', onclick: () => { removeAvatar(name); s.close(); render(); } }, icon('trash'), 'Reset Default'),
            ),
        });
    }

    function urlAvatar(name) {
        const input = h('input', { class: 'mp-input', type: 'text', placeholder: 'https://… direct image URL' });
        const s = sheet({
            title: 'Avatar URL',
            content: h('div', { class: 'mp-field-list' }, input, h('div', { class: 'mp-st-hint', text: 'Supports Catbox, Picsum, or any direct image URL.' })),
            actions: h('button', { class: 'mp-btn primary small', type: 'button', text: 'Save', onclick: () => {
                try { changeAvatarUrl(name, input.value); s.close(); toast('Avatar updated'); render(); }
                catch (error) { toast(String(error?.message || 'Invalid URL'), 3000); }
            } }),
        });
    }

    function uploadAvatar(name) {
        const file = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
        file.addEventListener('change', async () => {
            const picked = file.files?.[0];
            file.remove();
            if (!picked) return;
            try {
                await changeAvatar(name, picked);
                toast('Avatar updated');
                render();
            } catch (error) {
                toast(String(error?.message || 'Failed to update avatar'), 3000);
            }
        });
        document.body.appendChild(file);
        file.click();
    }

    function stat(label, value) {
        return h('div', { class: 'mp-me-page__stat' }, h('b', { text: value }), h('span', { text: label }));
    }

    function section(title, rows) {
        return h('div', { class: 'mp-me-page__section' },
            h('div', { class: 'mp-me-page__section-title', text: title }),
            h('div', { class: 'mp-me-page__card' }, ...rows),
        );
    }

    function row(title, sub, iconName, onClick) {
        return h('button', { type: 'button', class: 'mp-me-page__row', onclick: onClick },
            h('span', { class: 'mp-me-page__ico' }, icon(iconName)),
            h('span', { class: 'mp-me-page__rowmain' }, h('b', { text: title }), h('span', { text: sub })),
            icon('chevron'),
        );
    }

    render();
    return { refresh: render };
}