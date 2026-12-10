/** Stocks: quotes, holdings, watchlist, trade history, plus story-synced companies. */
import { h, icon, sheet, toast } from '../render.js';
import { getData, saveNow } from '../store.js';
import { seedCompanies, changeOf, makeCompany, priceWalk } from '../stocks.js';
import { extractCompanies } from '../ai.js';
import { currentCharacter } from '../st.js';
import { openSearchSheet } from './search-sheet.js';

export function mountStocks(host, { nav }) {
    nav.setChrome?.('dark');
    let tab = 'Quotes';
    let selected = null;

    const el = h('div', { class: 'mp-stk' });
    const body = h('div', { class: 'mp-stk__body' });
    const tabsEl = h('div', { class: 'mp-stk__tabs' });
    const head = h('div', { class: 'mp-stk__head' },
        h('div', {},
            h('div', { class: 'mp-stk__title', text: 'Stocks' }),
            h('div', { class: 'mp-stk__sub', text: 'Old Town Exchange · Paper Trading' }),
        ),
        h('div', { class: 'mp-stk__tools' },
            h('button', { type: 'button', class: 'mp-stk__tool', 'aria-label': 'Search', onclick: () => openSearch() }, icon('search')),
            h('button', { type: 'button', class: 'mp-stk__tool', 'aria-label': 'Sync from Story', onclick: () => sync() }, icon('download')),
            h('button', { type: 'button', class: 'mp-stk__tool', 'aria-label': 'Refresh Quotes', onclick: () => tick(true) }, icon('refresh')),
        ),
    );
    el.append(head, tabsEl, body);
    host.appendChild(el);

    function ensure() {
        const data = getData();
        data.stocks = data.stocks || { companies: [], holdings: {}, cash: 100000, lastTick: 0 };
        const stock = data.stocks;
        if (!stock.companies.length) stock.companies = seedCompanies();
        stock.holdings = stock.holdings || {};
        stock.watchlist = Array.isArray(stock.watchlist) ? stock.watchlist : [];
        stock.trades = Array.isArray(stock.trades) ? stock.trades : [];
        stock.assetHistory = Array.isArray(stock.assetHistory) ? stock.assetHistory : [];
        for (const company of stock.companies) {
            if (!Array.isArray(company.history) || !company.history.length) {
                company.history = [Math.round(company.price * (0.96 + Math.random() * 0.04) * 100) / 100, company.price];
            }
        }
        return stock;
    }

    function totalOf(stock) {
        let value = 0;
        for (const company of stock.companies) {
            const qty = Number(stock.holdings[company.code]?.qty) || 0;
            value += qty * company.price;
        }
        return { total: stock.cash + value, marketValue: value };
    }

    function tick(manual = false) {
        const stock = ensure();
        const now = Date.now();
        if (!manual && now - stock.lastTick < 30000) return;
        const salt = Math.floor(now / 60000);
        for (const company of stock.companies) {
            company.prev = company.price;
            company.price = priceWalk(company, salt);
            company.history = [...(company.history || []), company.price].slice(-40);
        }
        stock.lastTick = now;
        const { total } = totalOf(stock);
        stock.assetHistory = [...(stock.assetHistory || []), { ts: now, total }].slice(-80);
        saveNow('data');
        if (manual) toast('Quotes updated');
        render();
    }

    function setTab(next) {
        tab = next;
        render();
    }

    function paintTabs() {
        tabsEl.innerHTML = '';
        for (const name of ['Quotes', 'Holdings', 'Watchlist']) {
            tabsEl.appendChild(h('button', {
                type: 'button', class: 'mp-stk__tab' + (tab === name ? ' on' : ''), text: name,
                onclick: () => setTab(name),
            }));
        }
    }

    function render() {
        const stock = ensure();
        paintTabs();
        body.innerHTML = '';
        const { total, marketValue } = totalOf(stock);
        const profit = total - 100000;

        body.appendChild(h('div', { class: 'mp-stk__asset' },
            h('div', { class: 'mp-stk__asset-label', text: 'Total Assets' }),
            h('div', { class: 'mp-stk__asset-value', text: '¥' + fmt(total) }),
            h('div', { class: 'mp-stk__asset-row' },
                h('span', { text: 'Cash $' + fmt(stock.cash) }),
                h('span', { text: 'Holdings $' + fmt(marketValue) }),
                h('span', { class: profit >= 0 ? 'up' : 'down', text: (profit >= 0 ? '+' : '') + fmt(profit) }),
            ),
        ));

        if (tab === 'Holdings') {
            paintHoldings(stock);
        } else if (tab === 'Watchlist') {
            paintWatch(stock);
        } else {
            paintMarket(stock);
        }
        body.appendChild(h('button', { type: 'button', class: 'mp-stk__add', onclick: () => addManual() }, icon('plus'), 'Add Company Manually'));
    }

    function paintMarket(stock) {
        const sorted = [...stock.companies].sort((a, b) => changeOf(b) - changeOf(a));
        body.appendChild(movers('Top Gainers', sorted.slice(0, 3), 'up'));
        body.appendChild(movers('Top Losers', sorted.slice(-3).reverse(), 'down'));

        const sectors = [...new Set(stock.companies.map(item => item.sector))];
        for (const sector of sectors) {
            body.appendChild(h('div', { class: 'mp-stk__sector', text: sector }));
            for (const company of stock.companies.filter(item => item.sector === sector)) {
                body.appendChild(companyRow(stock, company));
            }
        }
    }

    function movers(title, list, cls) {
        const row = h('div', { class: 'mp-stk__movers' },
            h('div', { class: 'mp-stk__movers-title', text: title }),
            h('div', { class: 'mp-stk__moverlist' }),
        );
        const listEl = row.lastChild;
        for (const company of list) {
            const change = changeOf(company);
            listEl.appendChild(h('button', { type: 'button', class: 'mp-stk__mover', onclick: () => openDetail(company) },
                h('b', { text: company.name }),
                h('span', { class: cls, text: (change >= 0 ? '+' : '') + change.toFixed(2) + '%' }),
            ));
        }
        return row;
    }

    function companyRow(stock, company) {
        const change = changeOf(company);
        const watching = stock.watchlist.includes(company.code);
        const star = h('span', {
            class: 'mp-stk__star' + (watching ? ' on' : ''),
            onclick: event => {
                event.stopPropagation();
                if (watching) stock.watchlist = stock.watchlist.filter(code => code !== company.code);
                else stock.watchlist.push(company.code);
                saveNow('data');
                render();
            },
        }, icon('star'));
        return h('button', { type: 'button', class: 'mp-stk__row', onclick: () => openDetail(company) },
            h('div', { class: 'mp-stk__name' }, h('b', { text: company.name }), h('span', { class: 'mp-stk__code', text: company.code })),
            h('div', { class: 'mp-stk__price' },
                star,
                h('b', { text: company.price.toFixed(2) }),
                h('span', { class: change >= 0 ? 'up' : 'down', text: (change >= 0 ? '+' : '') + change.toFixed(2) + '%' }),
            ),
        );
    }

    function paintHoldings(stock) {
        const rows = stock.companies.filter(company => Number(stock.holdings[company.code]?.qty) > 0);
        if (!rows.length) {
            body.appendChild(h('div', { class: 'mp-stk__empty', text: 'No holdings yet. Buy shares in Quotes.' }));
        }
        for (const company of rows) {
            const holding = stock.holdings[company.code];
            const avg = holding.qty ? holding.cost / holding.qty : 0;
            const value = holding.qty * company.price;
            const pnl = value - holding.cost;
            body.appendChild(h('button', { type: 'button', class: 'mp-stk__holding', onclick: () => openDetail(company) },
                h('div', { class: 'mp-stk__name' }, h('b', { text: company.name }), h('span', { class: 'mp-stk__code', text: holding.qty + ' sh · Avg ' + avg.toFixed(2) })),
                h('div', { class: 'mp-stk__price' },
                    h('b', { text: '¥' + fmt(value) }),
                    h('span', { class: pnl >= 0 ? 'up' : 'down', text: (pnl >= 0 ? '+' : '') + fmt(pnl) }),
                ),
            ));
        }
        body.appendChild(h('div', { class: 'mp-stk__sector', text: 'Recent Trades' }));
        if (!stock.trades.length) body.appendChild(h('div', { class: 'mp-stk__empty', text: 'No trade history yet.' }));
        for (const trade of [...stock.trades].reverse().slice(0, 12)) {
            body.appendChild(h('div', { class: 'mp-stk__trade-row' },
                h('span', { text: trade.side === 'buy' ? 'Buy' : 'Sell' }),
                h('b', { text: trade.name }),
                h('span', { text: trade.qty + ' sh · $' + trade.price.toFixed(2) }),
            ));
        }
    }

    function paintWatch(stock) {
        const list = stock.companies.filter(company => stock.watchlist.includes(company.code));
        if (!list.length) {
            body.appendChild(h('div', { class: 'mp-stk__empty', text: 'Watchlist is empty. Tap ☆ on any stock to add.' }));
            return;
        }
        for (const company of list) body.appendChild(companyRow(stock, company));
    }

    function openSearch() {
        const stock = ensure();
        openSearchSheet({
            title: 'Search Stocks',
            placeholder: 'Search company or ticker',
            items: stock.companies,
            textOf: company => company.name + ' ' + company.code + ' ' + company.sector,
            onPick: company => openDetail(company),
        });
    }

    function openDetail(company) {
        selected = company;
        const stock = ensure();
        const holding = stock.holdings?.[company.code] || { qty: 0, cost: 0 };
        const change = changeOf(company);
        const history = company.history || [company.price];
        const high = Math.max(...history, company.price);
        const low = Math.min(...history, company.price);
        const qtyInput = h('input', { type: 'number', min: '1', step: '1', value: '10', class: 'mp-stk__qty' });
        const estimate = h('div', { class: 'mp-stk__estimate', text: 'Est. $' + fmt(company.price * 10) });
        const updateEstimate = () => { estimate.textContent = 'Est. $' + fmt(company.price * Math.max(1, Math.floor(Number(qtyInput.value) || 0))); };
        qtyInput.addEventListener('input', updateEstimate);
        const quick = (qty) => h('button', { type: 'button', class: 'mp-stk__quick', text: qty === 0 ? 'Max' : String(qty), onclick: () => {
            qtyInput.value = qty === 0 ? String(Math.floor(stock.cash / company.price)) : String(qty);
            updateEstimate();
        } });

        const action = side => {
            const qty = Math.max(1, Math.floor(Number(qtyInput.value) || 0));
            const cost = qty * company.price;
            if (side === 'buy') {
                if (stock.cash < cost) { toast('Insufficient cash'); return; }
                stock.cash -= cost;
                const prev = stock.holdings[company.code] || { qty: 0, cost: 0 };
                stock.holdings[company.code] = { qty: prev.qty + qty, cost: prev.cost + cost };
            } else {
                if (!holding.qty || holding.qty < qty) { toast('Not enough shares'); return; }
                stock.cash += cost;
                stock.holdings[company.code] = { qty: holding.qty - qty, cost: Math.max(0, holding.cost * ((holding.qty - qty) / holding.qty)) };
            }
            stock.trades = [...(stock.trades || []), { ts: Date.now(), side, code: company.code, name: company.name, qty, price: company.price }].slice(-60);
            saveNow('data');
            s.close();
            toast(side === 'buy' ? 'Bought ' + qty + ' shares' : 'Sold ' + qty + ' shares');
            render();
        };

        const s = sheet({
            title: company.name + ' · ' + company.code,
            content: h('div', { class: 'mp-stk__detail' },
                h('div', { class: 'mp-stk__detail-price' },
                    h('b', { text: company.price.toFixed(2) }),
                    h('span', { class: change >= 0 ? 'up' : 'down', text: (change >= 0 ? '+' : '') + change.toFixed(2) + '%' }),
                ),
                h('div', { class: 'mp-stk__stats' },
                    h('span', { text: 'High ' + high.toFixed(2) }),
                    h('span', { text: 'Low ' + low.toFixed(2) }),
                    h('span', { text: 'Prev ' + (company.prev || company.price).toFixed(2) }),
                ),
                h('div', { class: 'mp-stk__chart' }, sparkline(company)),
                h('p', { class: 'mp-stk__desc', text: company.desc }),
                h('div', { class: 'mp-stk__hold' }, holding.qty
                    ? 'Held ' + holding.qty + ' sh · Avg ' + (holding.cost / holding.qty).toFixed(2) + ' · P&L ' + ((company.price - holding.cost / holding.qty) * holding.qty >= 0 ? '+' : '') + fmt((company.price - holding.cost / holding.qty) * holding.qty)
                    : 'No position'),
                h('div', { class: 'mp-stk__qtyrow' }, qtyInput, quick(10), quick(100), quick(0)),
                estimate,
                h('div', { class: 'mp-stk__trade' },
                    h('button', { type: 'button', class: 'mp-stk__sell', onclick: () => action('sell') }, 'Sell'),
                    h('button', { type: 'button', class: 'mp-stk__buy', onclick: () => action('buy') }, 'Buy'),
                ),
            ),
        });
    }

    function sparkline(company) {
        const values = (company.history && company.history.length > 1 ? company.history : [company.price * 0.98, company.price]).slice(-24);
        const min = Math.min(...values);
        const max = Math.max(...values);
        const width = 240, height = 80;
        const path = values.map((value, index) => {
            const x = (index / Math.max(1, values.length - 1)) * width;
            const y = height - ((value - min) / Math.max(0.01, max - min)) * (height - 12) - 6;
            return (index ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
        }).join(' ');
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 240 80');
        svg.setAttribute('class', 'mp-stk__spark');
        svg.innerHTML = '<path d="' + path + '" fill="none" stroke="' + (changeOf(company) >= 0 ? '#ff6b6b' : '#4fc3a1') + '" stroke-width="2"/>';
        return svg;
    }

    async function sync() {
        toast('Scanning story for companies…');
        try {
            const names = await extractCompanies();
            const stock = ensure();
            const world = currentCharacter()?.name || '';
            let added = 0;
            for (const name of names) {
                if (!name || stock.companies.some(item => item.name === name)) continue;
                const company = makeCompany(name, world);
                if (!company) continue;
                company.prev = company.price;
                company.history = [company.price];
                stock.companies.push(company);
                added++;
            }
            if (added) { saveNow('data'); render(); toast('Added ' + added + ' companies'); }
            else toast('No new companies found in story');
        } catch (error) {
            toast('Sync failed: ' + (error?.message || error), 3000);
        }
    }

    function addManual() {
        const input = h('input', { type: 'text', placeholder: 'Company name', class: 'mp-stk__qty' });
        const s = sheet({
            title: 'Add Company',
            content: h('div', { class: 'mp-stk__detail' }, input),
            actions: h('button', {
                class: 'mp-btn primary small', type: 'button', text: 'Add',
                onclick: () => {
                    const company = makeCompany(input.value, currentCharacter()?.name || '');
                    if (!company) { toast('Name cannot be empty'); return; }
                    const stock = ensure();
                    if (stock.companies.some(item => item.name === company.name)) { toast('Already exists'); return; }
                    company.prev = company.price;
                    company.history = [company.price];
                    stock.companies.push(company);
                    saveNow('data');
                    s.close();
                    render();
                },
            }),
        });
    }

    tick();
    render();
    const bootStock = ensure();
    if (!bootStock.storySynced) {
        bootStock.storySynced = true;
        saveNow('data');
        setTimeout(() => {
            extractCompanies().then(names => {
                const stock = ensure();
                let added = 0;
                for (const name of names) {
                    if (!name || stock.companies.some(item => item.name === name)) continue;
                    const company = makeCompany(name, currentCharacter()?.name || '');
                    if (!company) continue;
                    company.history = [company.price];
                    stock.companies.push(company);
                    added++;
                }
                if (added) { saveNow('data'); render(); }
            }).catch(() => {});
        }, 900);
    }
    return { refresh: render };
}

function fmt(value) {
    return Math.round(value).toLocaleString('zh-CN');
}