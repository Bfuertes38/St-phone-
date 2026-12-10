/**
 * 应用的元数据：主屏图标、应用商店条目。
 * 具体的界面在 apps/ 里，phone.js 负责注册。
 */
export const CORE_APPS = [
    { id: 'me', name: 'Me', label: 'Me', icon: 'user', cls: 'g-me', order: 0 },
    { id: 'float', name: 'Float', label: 'Float', icon: 'maximize', cls: 'g-float', order: 1 },
    { id: 'chat', label: 'Messages', icon: 'message', cls: 'g-message' },
    { id: 'moments', label: 'Moments', icon: 'moments', cls: 'g-moments' },
    { id: 'contacts', label: 'Contacts', icon: 'contacts', cls: 'g-contacts' },
    { id: 'photos', label: 'Photos', icon: 'photos', cls: 'g-photos' },
    { id: 'notes', label: 'Notes', icon: 'notes', cls: 'g-notes' },
    { id: 'wallet', label: 'Wallet', icon: 'wallet', cls: 'g-wallet' },
    { id: 'weather', label: 'Weather', icon: 'weather', cls: 'g-weather' },
    { id: 'settings', label: 'Settings', icon: 'settings', cls: 'g-settings' },
    { id: 'store', label: 'App Store', icon: 'bag', cls: 'g-store' },
    { id: 'dating', label: 'Dating', icon: 'heart', cls: 'g-dating' },
];

export const STORE_APPS = [
    {
        id: 'plot', name: 'Plot', sub: 'Story', label: 'Plot', icon: 'compass', cls: 'g-plot',
        category: 'Creative', size: '28 MB', rating: '5.0', color: '#4b3f8f', accent: '#8a7cf0',
        desc: 'Not sure where the story goes next? Roll a prompt',
    },
    {
        id: 'spark', name: 'Spark', sub: 'Meet', label: 'Spark', icon: 'heart', cls: 'g-spark',
        category: 'Social', size: '46 MB', rating: '4.9', color: '#7a1f45', accent: '#ff5a8a',
        desc: 'Describe someone you want to meet and connect',
    },
    {
        id: 'maps', name: 'Atlas', sub: 'Maps', label: 'Maps', icon: 'map', cls: 'g-maps',
        category: 'Tools', size: '64 MB', rating: '4.7', color: '#123140', accent: '#4fb79c',
        desc: 'Globe, flat map, and transit routes',
    },
    {
        id: 'browser', name: 'Browser', sub: 'Web', label: 'Browser', icon: 'globe', cls: 'g-browser',
        category: 'Tools', size: '52 MB', rating: '4.6', color: '#2a4b8f', accent: '#5aa7f5',
        desc: 'Browse the web of this story world',
    },

    { id: 'x', name: 'X', sub: 'Twitter', label: 'X', icon: 'xlogo', cls: 'g-x', category: 'Social', size: '88 MB', rating: '4.4', color: '#0f1419', accent: '#536471', desc: 'See what is happening in this world' },
    { id: 'instagram', name: 'Instagram', sub: 'Ins', label: 'Ins', icon: 'instagram', cls: 'g-ins', category: 'Social', size: '132 MB', rating: '4.6', color: '#8134af', accent: '#dd2a7b', desc: 'Capture today in photos' },
    { id: 'reddit', name: 'Reddit', sub: 'r/', label: 'Reddit', icon: 'reddit', cls: 'g-reddit', category: 'Community', size: '76 MB', rating: '4.3', color: '#ff4500', accent: '#ff8717', desc: 'A community for every topic' },
    { id: 'zhihu', name: 'Zhihu', sub: 'Q&A', label: 'Zhihu', icon: 'zhihu', cls: 'g-zhihu', category: 'Community', size: '94 MB', rating: '4.5', color: '#0066ff', accent: '#4d94ff', desc: 'Ask questions, find answers' },
    { id: 'quora', name: 'Quora', sub: 'Q&A', label: 'Quora', icon: 'quora', cls: 'g-quora', category: 'Community', size: '82 MB', rating: '4.2', color: '#b92b27', accent: '#d9584f', desc: 'A place to share knowledge' },
    { id: 'youtube', name: 'YouTube', sub: 'YT', label: 'YouTube', icon: 'youtube', cls: 'g-yt', category: 'Video', size: '210 MB', rating: '4.7', color: '#ff0000', accent: '#ff4d4d', desc: 'Videos tailored to your interests' },
    { id: 'discord', name: 'Discord', sub: 'Discord', label: 'Discord', icon: 'discord', cls: 'g-dc', category: 'Social', size: '96 MB', rating: '4.4', color: '#5865f2', accent: '#7983f5', desc: 'Servers, channels, and late-night chats' },
    { id: 'memory', name: 'Memory', sub: 'Archive', label: 'Memory', icon: 'book', cls: 'g-memory', category: 'Tools', size: '12 MB', rating: '4.8', color: '#7c8cff', accent: '#a3b0ff', desc: 'Save past story events into long-term memory' },
    { id: 'patreon', name: 'Patreon', sub: 'Membership', label: 'Patreon', icon: 'heart', cls: 'g-patreon', category: 'Social', size: '76 MB', rating: '4.5', color: '#f96854', accent: '#ff8a7a', desc: 'Support creators and unlock member content' },
    { id: 'telegram', name: 'Telegram', sub: 'TG', label: 'Telegram', icon: 'telegram', cls: 'g-tg', category: 'Social', size: '78 MB', rating: '4.6', color: '#229ed9', accent: '#54b9e8', desc: 'Fast, lightweight encrypted messaging' },
    { id: 'spotify', name: 'Spotify', sub: 'Spotify', label: 'Spotify', icon: 'music', cls: 'g-sp', category: 'Music', size: '124 MB', rating: '4.7', color: '#1db954', accent: '#1ed760', desc: 'Playlists from this world' },
    { id: 'gmail', name: 'Gmail', sub: 'Mail', label: 'Gmail', icon: 'mail', cls: 'g-gm', category: 'Tools', size: '88 MB', rating: '4.5', color: '#ea4335', accent: '#fbbc04', desc: 'There is always an email waiting for you' },
    { id: 'stocks', name: 'Stocks', sub: 'Market', label: 'Stocks', icon: 'chart', cls: 'g-stk', category: 'Tools', size: '48 MB', rating: '4.6', color: '#0e3b2e', accent: '#4fc3a1', desc: 'City Exchange paper trading' },
    {
        id: 'tiktok', name: 'TikTok', sub: 'Shorts', label: 'TikTok', icon: 'play', cls: 'g-tiktok',
        category: 'Entertainment', size: '128 MB', rating: '4.8', color: '#161823', accent: '#fe2c55',
        desc: 'Short videos—just one more before sleep',
    },
    {
        id: 'weibo', name: 'Weibo', sub: 'Feed', label: 'Weibo', icon: 'hash', cls: 'g-weibo',
        category: 'News', size: '96 MB', rating: '4.5', color: '#ff8200', accent: '#ff8200',
        desc: 'Trending topics and live buzz',
    },
    {
        id: 'xhs', name: 'RedNote', sub: 'RED', label: 'RedNote', icon: 'book', cls: 'g-xhs',
        category: 'Lifestyle', size: '112 MB', rating: '4.7', color: '#ff2442', accent: '#ff2442',
        desc: 'Share daily life and discover others',
    },
    {
        id: 'bili', name: 'Bilibili', sub: 'Video', label: 'Bilibili', icon: 'tv', cls: 'g-bili',
        category: 'Video', size: '156 MB', rating: '4.9', color: '#fb7299', accent: '#fb7299',
        desc: 'Videos tailored to your interests',
    },
    { id: 'tieba', name: 'Tieba', sub: 'Forum', label: 'Tieba', icon: 'tieba', cls: 'g-tieba', category: 'Community', size: '86 MB', rating: '4.4', color: '#3385ff', accent: '#5aa0ff', desc: 'Local forums where everyone posts' },
    { id: 'calendar', name: 'Calendar', sub: 'Schedule', label: 'Calendar', icon: 'calendar', cls: 'g-calendar', category: 'Tools', size: '42 MB', rating: '4.6', color: '#8f2f2f', accent: '#ff8a7a', desc: 'Extract schedules and dates from the story' },
    { id: 'live', name: 'Live', sub: 'Stream', label: 'Live', icon: 'live', cls: 'g-live', category: 'Video', size: '168 MB', rating: '4.5', color: '#5a1f5f', accent: '#ff5ca8', desc: 'Watch character livestreams with live chat' },
    { id: 'douban', name: 'Douban', sub: 'Reviews', label: 'Douban', icon: 'douban', cls: 'g-douban', category: 'Reading', size: '76 MB', rating: '4.7', color: '#1f4a2e', accent: '#6fcf8a', desc: 'Character ratings and reviews for books & films' },
    { id: 'xianyu', name: 'Xianyu', sub: 'Resale', label: 'Xianyu', icon: 'xianyu', cls: 'g-xianyu', category: 'Shopping', size: '96 MB', rating: '4.5', color: '#8a6a10', accent: '#ffd65c', desc: 'Buy secondhand items listed by characters' },
    { id: 'travel', name: 'Travel', sub: 'Transit', label: 'Travel', icon: 'train', cls: 'g-travel', category: 'Tools', size: '88 MB', rating: '4.5', color: '#1c4a6b', accent: '#6fd0ff', desc: 'Rides, trains, and city routes' },
    { id: 'google', name: 'Google', sub: 'Search', label: 'Google', icon: 'search', cls: 'g-google', category: 'Tools', size: '74 MB', rating: '4.8', color: '#1a3f8f', accent: '#6b9cff', desc: 'Search what is happening in this world' },
    { id: 'yandex', name: 'Yandex', sub: 'Search', label: 'Yandex', icon: 'search', cls: 'g-yandex', category: 'Tools', size: '92 MB', rating: '4.5', color: '#8f1c1c', accent: '#ff5d5d', desc: 'Alternative web search' },
    { id: 'wiki', name: 'Wikipedia', sub: 'Encyclopedia', label: 'Wikipedia', icon: 'book', cls: 'g-wiki', category: 'Tools', size: '46 MB', rating: '4.9', color: '#3a3a3a', accent: '#d9d9d9', desc: 'World encyclopedia generated from the story' },
    { id: 'zlib', name: 'Z-Library', sub: 'Books', label: 'Z-Library', icon: 'book', cls: 'g-zlib', category: 'Tools', size: '118 MB', rating: '4.6', color: '#2c2c2c', accent: '#c46a4a', desc: 'E-book library generated from the story' },
    { id: 'pdd', name: 'Pinduoduo', sub: 'Deals', label: 'PDD', icon: 'pdd', cls: 'g-pdd', category: 'Shopping', size: '156 MB', rating: '4.6', color: '#b3271e', accent: '#ff5a4e', desc: 'Group deals and flash discounts' },
    { id: 'taobao', name: 'Taobao', sub: 'Shop', label: 'Taobao', icon: 'taobao', cls: 'g-taobao', category: 'Shopping', size: '202 MB', rating: '4.7', color: '#b34a15', accent: '#ff8a3d', desc: 'Find almost anything online' },
    { id: 'jd', name: 'JD.com', sub: 'Tech', label: 'JD', icon: 'jd', cls: 'g-jd', category: 'Shopping', size: '188 MB', rating: '4.7', color: '#9e1f2b', accent: '#ff5c6a', desc: 'Next-day delivery & electronics' },
    { id: 'amazon', name: 'Amazon', sub: 'Amazon', label: 'Amazon', icon: 'amazon', cls: 'g-amazon', category: 'Shopping', size: '214 MB', rating: '4.6', color: '#16324f', accent: '#ffb04d', desc: 'Global shopping, books & Prime delivery' },
    { id: 'deepseek', name: 'DeepSeek', sub: 'DeepSeek', label: 'DeepSeek', icon: 'deepseek', cls: 'g-deepseek', category: 'Tools', size: '110 MB', rating: '4.8', color: '#1b3b6f', accent: '#5b9dff', desc: 'Ask DeepSeek about the phone & story' },
    { id: 'chatgpt', name: 'ChatGPT', sub: 'OpenAI', label: 'ChatGPT', icon: 'chatgpt', cls: 'g-chatgpt', category: 'Tools', size: '128 MB', rating: '4.8', color: '#1f4a3d', accent: '#5fd6a8', desc: 'Ask ChatGPT about the phone & story' },
    { id: 'claude', name: 'Claude', sub: 'Anthropic', label: 'Claude', icon: 'claude', cls: 'g-claude', category: 'Tools', size: '96 MB', rating: '4.7', color: '#5a3320', accent: '#e8a06b', desc: 'Ask Claude about the phone & story' },
    { id: 'gemini', name: 'Gemini', sub: 'Google', label: 'Gemini', icon: 'gemini', cls: 'g-gemini', category: 'Tools', size: '104 MB', rating: '4.6', color: '#2d2a6b', accent: '#a99bff', desc: 'Ask Gemini about the phone & story' },
    { id: 'ai', name: 'AI', sub: 'Assistant', label: 'AI', icon: 'sparkle', cls: 'g-ai', category: 'Tools', size: '120 MB', rating: '4.9', color: '#2b2f6b', accent: '#8f9bff', desc: 'Answer questions using story & phone context' },
    { id: 'world', name: 'World', sub: 'Lore', label: 'World', icon: 'globe', cls: 'g-world', category: 'Tools', size: '36 MB', rating: '4.9', color: '#1d4a5c', accent: '#5fd0c0', desc: 'What this world looks like and how it works' },
    { id: 'heart', name: 'Heart', sub: 'Bond', label: 'Heart', icon: 'heart', cls: 'g-heart', category: 'Social', size: '42 MB', rating: '4.8', color: '#8f1f45', accent: '#ff6b9a', desc: 'Relationships, preferences, and outfits' },
    { id: 'facebook', name: 'Facebook', sub: 'FB', label: 'Facebook', icon: 'facebook', cls: 'g-fb', category: 'Social', size: '120 MB', rating: '4.3', color: '#1877f2', accent: '#4a9bff', desc: 'Stay connected with friends and the world' },
    { id: 'signal', name: 'Signal', sub: 'Signal', label: 'Signal', icon: 'signal', cls: 'g-signal', category: 'Social', size: '62 MB', rating: '4.8', color: '#3a76f0', accent: '#6a9bff', desc: 'End-to-end encrypted private chats' },
];

export const APP_META = Object.fromEntries([...CORE_APPS, ...STORE_APPS].map(app => [app.id, app]));

export function appMeta(id) {
    return APP_META[id] || null;
}

export function installedAppMeta(ids = []) {
    return ids.map(id => STORE_APPS.find(app => app.id === id)).filter(Boolean);
}