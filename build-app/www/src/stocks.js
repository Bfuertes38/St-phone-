/** Stock Market: built-in companies + new companies discovered from the story. */
export const SECTORS = ['Tech', 'Energy', 'Pharma', 'Media', 'Logistics', 'Real Estate', 'Finance', 'Consumer'];

const SEED = [
    { name: 'Farpeak Tech', code: 'YSKJ', sector: 'Tech', price: 128.4, desc: 'Urban sensor-network company that recently deployed arrays across the Old Quarter.' },
    { name: 'Huaxu Institute', code: 'HXYJ', sector: 'Tech', price: 206.8, desc: 'Researches resonance and acoustic tech; privately backed with a thin public float.' },
    { name: 'Jinzhou Energy', code: 'JZNY', sector: 'Energy', price: 43.2, desc: 'City power and heating utility; shares move whenever snowstorms roll in.' },
    { name: 'Nightrun Logistics', code: 'XNWL', sector: 'Logistics', price: 18.7, desc: 'More night drivers than day shifts—rumored to deliver anywhere.' },
    { name: 'Egret Media', code: 'BLCM', sector: 'Media', price: 9.6, desc: 'Produces documentaries and late-night radio; currently filming snow in the Old Quarter.' },
    { name: 'Starbay Pharma', code: 'XHZY', sector: 'Pharma', price: 77.5, desc: 'Developing a drug to ease resonance side effects, still pre-market.' },
    { name: 'Longnight Mining', code: 'KYKY', sector: 'Energy', price: 56.1, desc: 'Extracts a luminescent ore up north amid fierce controversy.' },
    { name: 'Southwind Realty', code: 'NFDC', sector: 'Real Estate', price: 12.3, desc: 'Lead developer for Old Quarter renewal, carrying heavy leverage.' },
    { name: 'HereNow Net', code: 'CJWL', sector: 'Tech', price: 88.8, desc: 'Local services app installed on nearly every phone in town.' },
    { name: 'Cloudline Air', code: 'YSHK', sector: 'Logistics', price: 31.4, desc: 'Regional carrier linking north and south; prone to winter delays.' },
    { name: 'Northshore Bio', code: 'BASW', sector: 'Pharma', price: 145.2, desc: 'Marine biotech lab with past joint projects alongside the Institute.' },
    { name: 'Old Quarter Bank', code: 'JCBK', sector: 'Finance', price: 6.8, desc: 'The oldest bank in town—low interest, yet everyone trusts it with their savings.' },
];

function hash(text) {
    let value = 2166136261;
    for (let i = 0; i < text.length; i++) { value ^= text.charCodeAt(i); value = Math.imul(value, 16777619); }
    return value >>> 0;
}

export function seedCompanies() {
    return SEED.map(item => ({ ...item, prev: item.price }));
}

export function priceWalk(company, salt = 1) {
    const rand = (hash(company.code + ':' + salt) % 1000) / 1000;
    const swing = (rand - 0.48) * 0.09;
    const next = Math.max(0.5, company.price * (1 + swing));
    return Math.round(next * 100) / 100;
}

export function makeCompany(name, world = '') {
    const clean = String(name || '').trim().slice(0, 20);
    if (!clean) return null;
    const code = clean.replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || 'NEW';
    return {
        name: clean,
        code: code + (hash(clean) % 90 + 10),
        sector: SECTORS[hash(clean) % SECTORS.length],
        price: Math.round((8 + (hash(clean) % 290) + Math.random() * 10) * 100) / 100,
        prev: 0,
        desc: world ? 'Mentioned in the story of ' + world + '.' : 'Company discovered from story text.',
    };
}

export function changeOf(company) {
    const base = company.prev || company.price;
    return base ? ((company.price - base) / base) * 100 : 0;
}
