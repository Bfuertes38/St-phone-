/** Pinduoduo / Taobao / JD / Amazon: product feed, search, detail, and cart. */
import { h, icon, sheet, toast } from '../render.js';
import { getData, saveNow } from '../store.js';
import { artFor } from '../art.js';
import { generateShoppingProducts } from '../storyseed.js';

const BRANDS = {
    pdd: {
        name: 'Pinduoduo', sub: 'PDD', currency: '$', tagline: 'Group Deals · Save More Together',
        categories: ['All', 'Deals', 'Home', 'Tech', 'Food'],
        seeds: [
            ['Fleece Winter Pajamas', 19.9, 'Home', 'Warm enough for Old Town winters', 120000],
            ['Vintage Enamel Mug', 5.9, 'Home', 'Classic blue rim', 86000],
            ['Pocket Hand Warmer', 9.9, 'Tech', 'Lasts all night on one charge', 54000],
            ['Instant Wontons (20 pcs)', 6.8, 'Food', 'Quick bowl after a night shift', 210000],
            ['Knit Scarf', 12.9, 'Home', 'Soft snow-white knit', 33000],
            ['Warm Desk Nightlight', 8.9, 'Tech', 'Soft amber glow, easy on the eyes', 41000],
        ],
    },
    taobao: {
        name: 'Taobao', sub: 'TAOBAO', currency: '$', tagline: 'Everything You Could Want',
        categories: ['All', 'Apparel', 'Home', 'Tech', 'Stationery'],
        seeds: [
            ['Vintage Plaid Overcoat', 68, 'Apparel', 'Great for chilly winters', 4200],
            ['Pour-Over Coffee Set', 39, 'Home', 'Slow weekend mornings', 1800],
            ['87-Key Mechanical Keyboard', 79, 'Tech', 'Quiet switches for late nights', 960],
            ['Brass Bookmark', 8.9, 'Stationery', 'Engraved with a short line', 5300],
            ['Wool Felt Gloves', 18, 'Apparel', 'Keeps your fingertips warm', 2400],
            ['Cedarwood Scented Candle', 22, 'Home', 'Smells like timber after snow', 3100],
        ],
    },
    jd: {
        name: 'JD.com', sub: 'JD', currency: '$', tagline: 'Direct · Next-Day Delivery',
        categories: ['All', 'Direct', 'Tech', 'Appliances', 'Food'],
        seeds: [
            ['ANC Headphones', 149, 'Tech', 'Great for commutes and night shifts', 7200],
            ['Electric Kettle 1.5L', 29, 'Appliances', 'Boils fast', 15000],
            ['Mechanical Keyboard', 89, 'Tech', 'Next-day direct shipping', 3800],
            ['Whole Milk Case (12x)', 16.9, 'Food', 'Quick breakfast grab', 28000],
            ['Ultrasonic Humidifier', 39, 'Appliances', 'Beats the dry winter air', 6400],
            ['Portable SSD 2TB', 119, 'Tech', 'Back up all your photos', 2100],
        ],
    },
    amazon: {
        name: 'Amazon', sub: 'AMAZON', currency: '$', tagline: 'Global Store · Prime 2-Day Delivery',
        categories: ['All', 'Global', 'Books', 'Tech', 'Home'],
        seeds: [
            ['The Night Market', 18.99, 'Books', 'A novel set in an old harbor city', 2400],
            ['Travel Adapter', 24.99, 'Tech', 'Universal multi-country plug', 5100],
            ['Wool Throw Blanket', 39.99, 'Home', 'Cozy for the couch', 1800],
            ['Noise Cancelling Earbuds', 129.99, 'Tech', 'Great for long flights', 9600],
            ['Snow Globe', 22.5, 'Home', 'A tiny winter town inside', 700],
            ['Notebook Set', 14.99, 'Books', 'Set of three', 3300],
        ],
    },
};

export function mountShop(brandId) {
    return (host, { nav }) => mount(host, nav, brandId);
}

function mount(host, nav, brandId) {
    const brand = BRANDS[brandId] || BRANDS.taobao;
    const hadCache = (getData().shopping?.[brandId]?.products || []).length > 0;
    nav.setChrome?.(brandId === 'amazon' ? 'dark' : 'light');
    let keyword = '';
    let category = 'All';
    let generating = false;

    const el = h('div', { class: 'mp-shop mp-shop--' + brandId });
    const body = h('div', { class: 'mp-shop__body' });
    const tabs = h('div', { class: 'mp-shop__tabs' });
    const navEl = h('div', { class: 'mp-shop__bar' },
        h('button', { type: 'button', class: 'mp-nav__btn', 'aria-label': 'Back', onclick: () => nav.home() }, icon('back')),
        h('div', { class: 'mp-shop__brand' }, brand.name, h('small', { text: brand.sub })),
        h('div', { class: 'mp-shop__tools' },
            h('button', { type: 'button', class: 'mp-shop__tool', 'aria-label': 'Refresh', onclick: () => refresh() }, icon('refresh')),
            h('button', { type: 'button', class: 'mp-shop__tool', 'aria-label': 'Cart', onclick: () => cartSheet() }, icon('bag')),
        ),
    );
    const search = h('input', { class: 'mp-shop__search', type: 'text', placeholder: 'Search products, brands' });
    search.addEventListener('input', () => { keyword = search.value.trim(); render(); });
    el.append(navEl, search, tabs, body);
    host.appendChild(el);

    function state() {
        const data = getData();
        data.shopping = data.shopping && typeof data.shopping === 'object' ? data.shopping : {};
        const shop = data.shopping[brandId] && typeof data.shopping[brandId] === 'object' ? data.shopping[brandId] : {};
        shop.products = Array.isArray(shop.products) ? shop.products : [];
        shop.cart = Array.isArray(shop.cart) ? shop.cart : [];
        shop.orders = Array.isArray(shop.orders) ? shop.orders : [];
        if (!shop.products.length) {
            shop.products = brand.seeds.map((item, index) => ({
                id: brandId + '-seed-' + index,
                title: item[0], price: item[1], category: item[2], desc: item[3], sold: item[4],
                image: artFor(brandId + item[0], brandId === 'amazon' ? 'night' : 'dusk'),
            }));
        }
        data.shopping[brandId] = shop;
        return shop;
    }

    function money(value) {
        return brand.currency + (Number(value) || 0).toFixed(2);
    }

    function paintTabs() {
        tabs.innerHTML = '';
        for (const name of brand.categories) {
            tabs.appendChild(h('button', {
                type: 'button', class: 'mp-shop__tab' + (category === name ? ' on' : ''), text: name,
                onclick: () => { category = name; paintTabs(); render(); },
            }));
        }
    }

    function filtered(shop) {
        let list = shop.products;
        if (category !== 'All') list = list.filter(item => item.category === category || (category === 'Direct' && item.jd));
        if (keyword) {
            const key = keyword.toLowerCase();
            list = list.filter(item => [item.title, item.desc, item.category].join(' ').toLowerCase().includes(key));
        }
        return list;
    }

    function render() {
        const shop = state();
        paintTabs();
        body.innerHTML = '';
        const list = filtered(shop);
        const grid = h('div', { class: 'mp-shop__grid' });
        for (const item of list) grid.appendChild(productCard(item));
        body.appendChild(grid);
        if (!list.length) body.appendChild(h('div', { class: 'mp-shop__empty', text: 'No matching products found.' }));
        if (!keyword && category === 'All') {
            body.appendChild(h('button', { type: 'button', class: 'mp-shop__more', onclick: () => refresh() }, generating ? 'Refreshing…' : 'Refresh Items'));
        }
    }

    function productCard(item) {
        return h('button', { type: 'button', class: 'mp-shop__card', onclick: () => openProduct(item) },
            h('div', { class: 'mp-shop__cover', style: { backgroundImage: item.image } },
                h('span', { class: 'mp-shop__tag', text: item.category }),
            ),
            h('div', { class: 'mp-shop__title', text: item.title }),
            h('div', { class: 'mp-shop__price', text: money(item.price) }),
            h('div', { class: 'mp-shop__sold', text: (item.sold || 0).toLocaleString('en-US') + ' sold' }),
        );
    }

    function openProduct(item) {
        const shop = state();
        const qty = h('input', { class: 'mp-input', type: 'number', min: '1', value: '1' });
        const qtyValue = () => Math.max(1, Math.floor(Number(qty.value) || 1));
        const add = () => {
            const count = qtyValue();
            const row = shop.cart.find(entry => entry.id === item.id);
            if (row) row.qty += count;
            else shop.cart.push({ id: item.id, title: item.title, price: item.price, qty: count });
            saveNow('data');
            toast('Added to cart');
            s.close();
        };
        const buy = () => {
            const count = qtyValue();
            shop.orders.push({ id: 'o' + Date.now().toString(36), title: item.title, price: item.price, qty: count, ts: Date.now() });
            saveNow('data');
            s.close();
            toast('Order placed: ' + item.title);
        };
        const s = sheet({
            title: item.title,
            content: h('div', { class: 'mp-shop__detail' },
                h('div', { class: 'mp-shop__detail-cover', style: { backgroundImage: item.image } }),
                h('div', { class: 'mp-shop__detail-price', text: money(item.price) }),
                h('div', { class: 'mp-shop__detail-desc', text: item.desc }),
                h('div', { class: 'mp-shop__detail-meta', text: (item.sold || 0).toLocaleString('en-US') + ' sold · ' + brand.tagline }),
                h('div', { class: 'mp-shop__qty' }, h('span', { text: 'Qty' }), qty),
                h('div', { class: 'mp-shop__detail-actions' },
                    h('button', { type: 'button', class: 'mp-shop__cartbtn', onclick: add }, 'Add to Cart'),
                    h('button', { type: 'button', class: 'mp-shop__buybtn', onclick: buy }, 'Buy Now'),
                ),
            ),
        });
    }

    function cartSheet() {
        const shop = state();
        const list = h('div', { class: 'mp-field-list' });
        const total = () => shop.cart.reduce((sum, row) => sum + row.price * row.qty, 0);
        const draw = () => {
            list.innerHTML = '';
            if (!shop.cart.length) {
                list.appendChild(h('div', { class: 'mp-shop__empty', text: 'Your cart is empty.' }));
            }
            for (const row of shop.cart) {
                list.appendChild(h('div', { class: 'mp-shop__cartrow' },
                    h('div', {}, h('b', { text: row.title }), h('div', { class: 'mp-shop__sold', text: money(row.price) + ' × ' + row.qty })),
                    h('button', { type: 'button', class: 'mp-shop__remove', onclick: () => { shop.cart = shop.cart.filter(entry => entry.id !== row.id); saveNow('data'); draw(); } }, icon('trash')),
                ));
            }
            list.appendChild(h('div', { class: 'mp-shop__total' }, h('span', { text: 'Total' }), h('b', { text: money(total()) })));
        };
        draw();
        const s = sheet({
            title: 'Cart',
            content: list,
            actions: h('button', {
                class: 'mp-btn primary small', type: 'button', text: 'Checkout',
                onclick: () => {
                    if (!shop.cart.length) { toast('Cart is empty'); return; }
                    const amount = total();
                    shop.orders.push({ id: 'o' + Date.now().toString(36), items: [...shop.cart], total: amount, ts: Date.now() });
                    shop.cart = [];
                    saveNow('data');
                    s.close();
                    toast('Order placed, total ' + money(amount));
                    render();
                },
            }),
        });
    }

    async function refresh() {
        if (generating) return;
        generating = true;
        toast('Loading new items…');
        try {
            const products = await generateShoppingProducts(brand.name);
            const shop = state();
            if (products.length) {
                shop.products = products.map((item, index) => ({
                    ...item,
                    id: brandId + '-' + Date.now().toString(36) + index,
                    image: artFor(brandId + item.title, brandId === 'amazon' ? 'night' : 'dusk'),
                }));
            } else {
                shop.products = shop.products.map(item => ({ ...item, sold: (item.sold || 0) + Math.floor(Math.random() * 800) }));
            }
            saveNow('data');
            render();
            toast('Items updated');
        } catch (error) {
            toast('Refresh failed: ' + (error?.message || error), 3000);
        } finally {
            generating = false;
        }
    }

    paintTabs();
    render();
    if (!hadCache) setTimeout(() => refresh(), 600);
    return { refresh: render };
}