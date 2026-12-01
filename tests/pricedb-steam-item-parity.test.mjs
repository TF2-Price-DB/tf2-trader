import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runFixture } from './chromium-fixture.mjs';
import { fixtureSiteIcons } from './site-icons-fixture.mjs';

const paths = (await readFile(new URL('../utils/parity/merchant-icon-paths.js', import.meta.url), 'utf8')).replace('export const', 'const');
const crateReferral = (await readFile(new URL('../utils/parity/crate-referral.js', import.meta.url), 'utf8')).replaceAll('export function', 'function');

async function fixture(files, path, html, setup, checks) {
  const scripts = await Promise.all(files.map(file => readFile(new URL(`../utils/parity/${file}.js`, import.meta.url), 'utf8').catch(e => { if (e.code !== 'ENOENT') throw e; return ''; })));
  return runFixture(`<!doctype html><meta charset=utf-8>${html}
<script>
let page = new URL(${JSON.stringify(path.startsWith("https://") ? path : `https://steamcommunity.com${path}`)});
const wait = () => new Promise(resolve => setTimeout(resolve, 100));
const report = value => document.body.dataset.result = btoa(JSON.stringify(value));
${setup}
new Function('location', 'siteIcons', ${JSON.stringify(paths + "\n" + crateReferral + "\n" + scripts.map((source, index) => files[index] === 'steam-items' ? source.replace('export function', 'function') + '\nmountSteamItems(window.effectFixtureOptions);' : source).join('\n').replaceAll('export {};', '').replace('export const pdbSteamEffectIds', 'const pdbSteamEffectIds').replaceAll('export function', 'function').replace(/^import .*(?:steam-items-effects|crate-referral|site-icons|merchant-icon-paths).*$/gm, '')).replaceAll('<', '\\u003c')})({
  get origin() { return page.origin; }, get pathname() { return page.pathname; }, get href() { return page.href; },
}, ${JSON.stringify(files.includes('merchant-comparison') ? fixtureSiteIcons : {})});
(async () => { await wait(); ${checks} })().catch(error => report({error: error.message}));
</script>`);
}

const items = ['steam-items-effects', 'steam-items'];
const sample = {
  appid: 440, classid: '12', instanceid: '34', name: 'Unusual Team Captain #42', market_hash_name: 'Unusual Team Captain',
  name_color: '8650AC', type: 'Strange Hat - Points Scored: 0',
  descriptions: [
    { color: 'ffd700', value: '★ Unusual Effect: Burning Flames' },
    { value: '( Not Usable in Crafting )' },
    { color: '7ea9d1', value: 'Halloween: Voices From Below (spell only active during event)' },
  ],
};

test('offer editor badges do not fetch previews or keep stale recycled item markers', async () => {
  assert.deepEqual(await fixture(items, '/tradeoffer/new/', '<div id="inventories"><div class="item" id="item440_2_123"><img alt="Steam"></div></div>', `
const tile = document.querySelector('.item');
tile.rgItem = ${JSON.stringify(sample)};
`, `
const badges = () => [...tile.querySelectorAll('.pdb-item-badge')].map(el => el.title);
const initial = badges();
const craft = tile.querySelector('.pdb-item-lowcraft')?.textContent;
const spell = tile.querySelector('svg[role=img]')?.getAttribute('aria-label');
const passive = document.querySelector('.pdb-item-preview img')?.src ?? null;
tile.querySelector('.pdb-item-effect')?.click();
const preview = document.querySelector('.pdb-item-preview img')?.src ?? null;
tile.rgItem = { appid: 730 };
tile.id = 'item730_2_123';
await wait();
report({initial, craft, spell, passive, preview, after: badges(), markersRemoved: !tile.querySelector('.pdb-item-markers'), native: tile.querySelector('img')?.alt});
`), {
    initial: ['Unusual effect: Burning Flames', 'Strangified', 'Uncraftable'], craft: '#42', spell: 'Halloween spell attached', passive: null,
    preview: 'https://itempedia.tf/assets/particles/13_94x94.png', after: [], markersRemoved: true, native: 'Steam',
  });
});

for (const [path, cls] of [['/id/a/tradeoffers/sent/', 'trade_item'], ['/profiles/76561198000000000/', 'item_showcase_item']]) {
  test(`${cls} classinfo waits for a sustained hover, dedupes repeats, and never adds an info button`, async () => {
    assert.deepEqual(await fixture(items, path, `<div class="${cls}" data-economy-item="classinfo/440/12/34"></div>
      <div class="${cls}" data-economy-item="classinfo/440/12/34"></div><div class="${cls}" data-economy-item="classinfo/440/56/0"></div>`, `
const calls = [];
window.fetch = async (url, options) => {
  calls.push([new URL(url).pathname, options.credentials]);
  return new Response("<script>BuildHover('economy_item_42', " + ${JSON.stringify(JSON.stringify(sample))} + ");<" + "/script>");
};
`, `
const [first, duplicate, skipped] = document.querySelectorAll('.${cls}');
const over = tile => tile.dispatchEvent(new PointerEvent('pointerover', {bubbles:true}));
const out = tile => tile.dispatchEvent(new PointerEvent('pointerout', {bubbles:true}));
const passive = {requests: calls.length, buttons: document.querySelectorAll('button').length};
over(skipped); out(skipped); over(first);
await new Promise(resolve => setTimeout(resolve, 1050));
const effect = first.querySelector('.pdb-item-effect')?.title;
out(first); over(duplicate); await wait();
const repeat = duplicate.querySelector('.pdb-item-lowcraft')?.textContent;
page = new URL('/id/a/tradehistory/', page);
dispatchEvent(new PopStateEvent('popstate'));
await wait();
report({passive, calls, effect, repeat, removed: !document.querySelector('.pdb-item-markers')});
`), { passive: {requests:0, buttons:0}, calls: [['/economy/itemclasshover/440/12/34', 'omit']],
      effect: 'Unusual effect: Burning Flames', repeat: '#42', removed: true });
  });
}

test('profile tiles reuse matching native Steam hover metadata without an extension request', async () => {
  assert.deepEqual(await fixture(items, '/id/a/', '<a class="item_showcase_item" data-economy-item="classinfo/440/12/34" href="#native">Native</a>', `
let calls = 0;
window.fetch = () => { calls++; throw new Error('Unexpected extension request'); };
`, `
const tile = document.querySelector('.item_showcase_item');
tile.dispatchEvent(new PointerEvent('pointerover', {bubbles: true}));
const hover = document.createElement('div');
hover.className = 'economyitem_hover_content';
const script = document.createElement('script');
script.type = 'application/json';
script.textContent = "BuildHover('economy_item_42', " + ${JSON.stringify(JSON.stringify(sample))} + ");";
hover.append(script); document.body.append(hover);
await new Promise(resolve => setTimeout(resolve, 1050));
report({calls, craft: tile.querySelector('.pdb-item-lowcraft')?.textContent, nestedButtons: tile.querySelectorAll('button').length, native: tile.getAttribute('href')});
`), {calls: 0, craft: '#42', nestedButtons: 0, native: '#native'});
});


test('class hover sweeps cap concurrent requests and reject a result for a recycled tile', async () => {
  assert.deepEqual(await fixture(items, '/id/a/tradeoffers/', '<div id="offers"></div>', `
const calls = [];
const finish = [];
window.fetch = url => {
  calls.push(new URL(url).pathname);
  return new Promise(resolve => finish.push(resolve));
};
const tiles = ['12/34', '21/0', '31/0'].map(id => {
  const tile = document.createElement('div');
  tile.className = 'trade_item'; tile.dataset.economyItem = 'classinfo/440/' + id;
  document.querySelector('#offers').append(tile);
  return tile;
});
`, `
for (const tile of tiles) {
  tile.dispatchEvent(new PointerEvent('pointerover', {bubbles: true}));
  await new Promise(resolve => setTimeout(resolve, 790));
}
tiles[0].dataset.economyItem = 'classinfo/440/25/0';
finish[0]?.(new Response("BuildHover('economy_item_42', " + ${JSON.stringify(JSON.stringify(sample))} + ");"));
finish[1]?.(new Response("BuildHover('economy_item_42', " + ${JSON.stringify(JSON.stringify(sample))} + ");"));
await wait();
report({calls, marks: document.querySelectorAll('.pdb-item-markers').length});
`), {calls: ['/economy/itemclasshover/440/12/34', '/economy/itemclasshover/440/21/0'], marks: 0});
});

test('inventory price links follow selection and distinguish exact SKU from uncertain search', async () => {
  assert.deepEqual(await fixture(items, '/id/a/inventory/', `
<div id="inventories"><div class="item" id="76561198000000000_440_2_100"></div><div class="item" id="76561198000000000_440_2_200"></div></div>
<div id="iteminfo0"><span class="native">Steam details</span><div id="iteminfo0_item_actions">
<a id="inspect" href="steam://rungame/440/123">Inspect in Game...</a></div></div>`, `
const [key, unusual] = document.querySelectorAll('.item');
key.rgItem = {appid: 440, description: {market_hash_name: 'Mann Co. Supply Crate Key', name_color: '7D6D00', commodity: 1}};
unusual.rgItem = ${JSON.stringify(sample)};
`, `
const link = () => document.querySelector('.pdb-item-price')?.href ?? null;
const before = link();
key.click(); await wait(); const exact = link();
const bottom = document.querySelector('#iteminfo0').lastElementChild?.classList.contains('pdb-item-actions');
unusual.click(); await wait(); const search = link();
key.rgItem = {appid: 730}; key.click(); await wait();
report({before, exact, bottom, search, stale: link(), native: document.querySelector('.native')?.textContent});
`), {
    before: null, exact: 'https://pricedb.io/item/5021%3B6', bottom: true,
    search: 'https://pricedb.io/search?q=Burning+Flames+Team+Captain', stale: null, native: 'Steam details',
  });
});

test('Steam inventory puts an exact Crate.tf affiliate link beside PriceDB at the bottom', async () => {
  const result = await fixture(items, '/id/a/inventory/', `
    <div id="inventories"><div class="item" id="440_2_100"></div><div class="item" id="440_2_200"></div></div>
    <div id="iteminfo0"><div class="item_desc_actions"><a href="steam://rungame/440/123">Inspect</a></div><div id="nativeMarket">Market and Sell</div></div>`, `
    const [crate, plain] = document.querySelectorAll('.item');
    crate.rgItem = {appid:440, market_hash_name:'Supply Crate #72', tags:[{category:'Series', internal_name:'series_72'}], app_data:{def_index:'5708',quality:'6'}};
    plain.rgItem = {appid:440, market_hash_name:'Other Crate', app_data:{def_index:'5708',quality:'6'}};
    `, `
    crate.click(); await wait();
    const row = document.querySelector('#iteminfo0').lastElementChild;
    const links = [...row.querySelectorAll('a')].map(a => [a.href, a.relList.contains('sponsored')]);
    const bottom = row.previousElementSibling?.id ?? null;
    plain.click(); await wait();
    report({bottom, links, remaining: document.querySelectorAll('a[href^="https://crate.tf/"]').length});
    `);
  assert.deepEqual(result, {bottom:'nativeMarket', links:[
    ['https://pricedb.io/item/5708%3B6%3Bc72',false],
    ['https://crate.tf/item/5708;6;c72?r=bliss&utm_source=pricedb&utm_medium=referral&utm_campaign=item_links',true],
  ],remaining:0});
});

test('the offer editor action menu adds the exact PriceDB variant beside native Inspect and clears when reused', async () => {
  assert.deepEqual(await fixture(items, '/tradeoffer/new/', `
<div class="itemHolder"><div class="item" id="item440_2_123"></div><a class="slot_actionmenu_button" href="#">Actions</a></div>
<div id="trade_action_popup" style="display:none"><div id="trade_action_popup_itemactions"></div></div>`, `
const trigger = document.querySelector('.slot_actionmenu_button');
const holder = trigger.parentElement;
const actions = document.querySelector('#trade_action_popup_itemactions');
const popup = document.querySelector('#trade_action_popup');
trigger.addEventListener('click', event => {
  event.preventDefault();
  actions.innerHTML = '<a class="popup_menu_item" href="steam://rungame/440/123">Inspect in Game...</a>';
  popup.style.display = 'block';
});
const rocket = {appid: 440, market_hash_name: 'Strange Professional Killstreak Rocket Launcher', name_color:'CF6A32',
  app_data:{def_index:'205', quality:'11'}};
holder.rgItem = rocket;
`, `
const read = () => [...actions.querySelectorAll('a')].map(a => [a.textContent, a.href]);
trigger.click(); await wait(); const exact = read();
holder.rgItem = {appid: 440, market_hash_name: 'Supply Crate Series #42', name: 'Supply Crate Series #42'};
trigger.click(); await wait(); const uncertain = read();
holder.rgItem = {appid: 730}; trigger.click(); await wait();
report({exact, uncertain, after: read(), falseCraft: !!document.querySelector('.pdb-item-lowcraft')});
`), {
    exact: [['Inspect in Game...', 'steam://rungame/440/123'], ['Check prices on PriceDB.io', 'https://pricedb.io/item/205%3B11%3Bkt-3']],
    uncertain: [['Inspect in Game...', 'steam://rungame/440/123'], ['Search PriceDB.io for this item', 'https://pricedb.io/search?q=Supply+Crate+Series+%2342']],
    after: [['Inspect in Game...', 'steam://rungame/440/123']], falseCraft: false,
  });
});

const marketRoute = '/market/listings/440/';
test('classic market rows identify the asset by listing ID and clear recycled rows', async () => {
  assert.deepEqual(await fixture(items, `${marketRoute}Unusual%20Team%20Captain`, `
<div id="searchResultsRows"><div class="market_listing_row" id="listing_800"><div class="market_listing_item_img_container"><img alt="Steam"></div>
<div class="market_listing_buy_button"><a href="javascript:BuyMarketListing('listing', '800', 440, '2', '123')">Buy</a></div></div></div>`, `
window.g_rgAssets = {440: {2: {123: ${JSON.stringify(sample)}}}};
`, `
const effect = () => document.querySelector('.pdb-item-effect')?.title ?? null;
const initial = effect();
const buy = document.querySelector('.market_listing_buy_button a');
buy.setAttribute('href', "javascript:BuyMarketListing('listing', '801', 440, '2', '123')");
await wait();
report({initial, stale: effect(), native: buy.textContent});
`), { initial: 'Unusual effect: Burning Flames', stale: null, native: 'Buy' });
});

test('modern market previews describe captured variants without guessing which row they belong to', async () => {
  const name = 'Unusual Team Captain';
  const queryData = JSON.stringify({ queries: [{ queryKey: ['market_item_search', { appid: 440, strItemName: name }],
    state: { data: { pages: [{ listings: [{ description: sample }, { description: sample }] }] } } }] });
  assert.deepEqual(await fixture(items, `${marketRoute}Unusual%20Team%20Captain`, `<div><h2>${name}</h2></div><div id="native-listing">Buy</div>
<script type="application/json" id="valve-ssr-data">${JSON.stringify({ route: '/market/listings/:appid/:name/:bucket?', renderContext: { queryData } })}</script>`, '', `
report({previews: document.querySelectorAll('.pdb-market-variants .pdb-item-effect').length, native: document.querySelector('#native-listing').textContent, passive: document.querySelectorAll('.pdb-market-variants img').length, spells: document.querySelectorAll('.pdb-market-variants svg[role=img]').length});
`), { previews: 1, native: 'Buy', passive: 0, spells: 1 });
});

for (const [name, expected] of [
  ['Mann Co. Supply Crate Key', [
    ['Mannco Store', 'https://mannco.store/item/440-mann-co-supply-crate-key?r=pdb'],
    ['Skinport', 'https://skinport.com/tf2/item/mann-co-supply-crate-key?r=pricedb'],
    ['Rustskins', 'https://rustskins.com/tf2/item/mann-co-supply-crate-key?r=pricedb'],
    ['Merchant.tf', 'https://merchant.tf/trade/mann-co-supply-crate-key?ref=pricedb'],
    ['Search Tradeit (not an exact match)', 'https://tradeit.gg/tf2/store?search=Mann+Co.+Supply+Crate+Key&aff=pdb'],
  ]],
  ['Tour of Duty Ticket', [
    ['Mannco Store', 'https://mannco.store/item/440-tour-of-duty-ticket?r=pdb'],
    ['Skinport', 'https://skinport.com/tf2/item/tour-of-duty-ticket?r=pricedb'],
    ['Rustskins', 'https://rustskins.com/tf2/item/tour-of-duty-ticket?r=pricedb'],
    ['Search Tradeit (not an exact match)', 'https://tradeit.gg/tf2/store?search=Tour+of+Duty+Ticket&aff=pdb'],
  ]],
  ['Refined Metal', [
    ['Mannco Store', 'https://mannco.store/item/440-refined-metal?r=pdb'],
    ['Skinport', 'https://skinport.com/tf2/item/refined-metal?r=pricedb'],
    ['Merchant.tf', 'https://merchant.tf/trade/refined-metal?ref=pricedb'],
    ['Search Tradeit (not an exact match)', 'https://tradeit.gg/tf2/store?search=Refined+Metal&aff=pdb'],
  ]],
  ["Operator's Overalls", [
    ['Mannco Store', 'https://mannco.store/item/440-operators-overalls?r=pdb'],
    ['Skinport', 'https://skinport.com/tf2/item/operator-s-overalls?r=pricedb'],
    ['Merchant.tf', 'https://merchant.tf/trade/operators-overalls?ref=pricedb'],
    ['Search Tradeit (not an exact match)', 'https://tradeit.gg/tf2/store?search=Operator%27s+Overalls&aff=pdb'],
  ]],
  ['Strange Rocket Launcher', [
    ['Mannco Store', 'https://mannco.store/item/440-strange-rocket-launcher?r=pdb'],
    ['Skinport', 'https://skinport.com/tf2/item/strange-rocket-launcher?r=pricedb'],
    ['Search Tradeit (not an exact match)', 'https://tradeit.gg/tf2/store?search=Strange+Rocket+Launcher&aff=pdb'],
  ]],
  ['Color No. 216-190-216', [
    ['Mannco Store', 'https://mannco.store/item/440-color-no-216-190-216?r=pdb'],
    ['Skinport', 'https://skinport.com/tf2/item/color-no-216-190-216?r=pricedb'],
    ['Merchant.tf', 'https://merchant.tf/trade/color-no-216-190-216?ref=pricedb'],
    ['Search Tradeit (not an exact match)', 'https://tradeit.gg/tf2/store?search=Color+No.+216-190-216&aff=pdb'],
  ]],
  ['Strangifier', [
    ['Mannco Store', 'https://mannco.store/item/440-strangifier?r=pdb'],
    ['Skinport', 'https://skinport.com/tf2/item/strangifier?r=pricedb'],
    ['Search Tradeit (not an exact match)', 'https://tradeit.gg/tf2/store?search=Strangifier&aff=pdb'],
  ]],
]) {
  test(`comparison for ${name} shows its verified merchant icons without a request`, async () => {
    const native = 'https://mannco.store/item/440-other?r=existing&foo=1#buy';
    const result = await fixture(['merchant-comparison'], marketRoute + encodeURIComponent(name), `
<div><h2><span>${name}</span></h2></div><a id="native" href="${native.replace('&', '&amp;')}">Native</a>`, `
const requests = [];
window.fetch = (...args) => { requests.push('fetch'); return Promise.reject(new Error('Unexpected fetch')); };
XMLHttpRequest.prototype.open = () => { requests.push('XHR'); throw new Error('Unexpected XHR'); };
navigator.sendBeacon = () => { requests.push('beacon'); return false; };
`, `
const anchors = () => [...document.querySelectorAll('.pdb-merchant-icon:not(.pdb-merchant-fallback)')];
const links = () => anchors().map(a => [a.getAttribute('aria-label'), a.href]);
const before = links();
const isolated = anchors().every(a => a.target === '_blank' && ['noopener', 'noreferrer', 'sponsored'].every(token => a.relList.contains(token)));
page = new URL('/market/listings/440/Unusual%20Team%20Captain', page);
document.querySelector('h2').textContent = 'Unusual Team Captain';
dispatchEvent(new PopStateEvent('popstate'));
await wait();
report({before, isolated, stale: links().filter(([name]) => !name.startsWith('Search Tradeit')),
  remainingControls: document.querySelectorAll('.pdb-merchant-action').length,
  native: document.querySelector('#native').href, requests,
  resources: performance.getEntriesByType('resource').map(entry => entry.name)});
`);
    assert.deepEqual(result, { before: expected, isolated: true, stale: [], remainingControls: 1, native, requests: [], resources: [] });
  });
}

test('comparison requires the exact listing heading before offering lookup', async () => {
  assert.deepEqual(await fixture(['merchant-comparison'], marketRoute + 'Rocket%20Launcher',
    '<h2>Rocket Launcher</h2>', '', `
const count = () => document.querySelectorAll('.pdb-merchant-links').length;
const nearMatch = count();
page = new URL('/market/listings/440/Strange%20Rocket%20Launcher', page);
dispatchEvent(new PopStateEvent('popstate'));
await wait();
const mismatched = count();
document.querySelector('h2').firstChild.data = 'Strange Rocket Launcher';
await wait();
report({nearMatch, mismatched, exact: count()});
`), { nearMatch: 1, mismatched: 0, exact: 1 });
});

for (const verified of [true, false]) {
  test(`uncatalogued merchant lookup ${verified ? 'verifies the Steam identity and tags approved URLs' : 'rejects a mismatched PriceDB item'}`, async () => {
    const result = await fixture(['merchant-comparison'], `${marketRoute}The%20Sandvich`, '<h2>The Sandvich</h2>', `
const calls = [];
window.fetch = async (url, options) => {
  calls.push([String(url), options.credentials]);
  if (calls.length === 1) return Response.json({success:true,data:{hasMore:false,results:[{name:'The Sandvich',sku:'42;6'}]}});
  return new Response(\`<a href="https://steamcommunity.com/market/listings/440/${verified ? 'The Sandvich' : 'Other'}">Steam</a>
    <a href="https://mannco.store/item/440-the-sandvich?r=old&amp;extra=1#buy">Merchant</a>
    <a href="https://skinport.com/tf2/item/the-sandvich">Skinport</a>
    <a href="https://skinport.com.evil.invalid/tf2/item/the-sandvich">Spoof</a>\`, {headers:{'Content-Type':'text/html'}});
};`, `
const before = calls.length;
document.querySelector('.pdb-merchant-action')?.click(); await wait();
const links = [...document.querySelectorAll('.pdb-merchant-icon:not(.pdb-merchant-fallback)')].map(a => a.href);
report({before, calls, links});`);
    assert.deepEqual(result, {before:0, calls:[['https://pricedb.io/api/search?q=The+Sandvich','omit'], ['https://pricedb.io/item/42%3B6','omit']], links:[
      ...(verified ? ['https://mannco.store/item/440-the-sandvich?r=pdb&extra=1#buy', 'https://skinport.com/tf2/item/the-sandvich?r=pricedb'] : []),
      'https://tradeit.gg/tf2/store?search=The+Sandvich&aff=pdb',
    ]});
  });
}


test('Classic inventory popover shows tagged merchant links for the hovered key without a passive request', async () => {
  assert.deepEqual(await fixture(['merchant-comparison'], 'https://backpack.tf/profiles/76561198000000001', `
    <ul id="backpack"><li class="item" data-name="Mann Co. Supply Crate Key" aria-describedby="tip"></li></ul>
    <div id="tip" class="popover"><div class="popover-content"><a href="https://steamcommunity.com/market/listings/440/Mann%20Co.%20Supply%20Crate%20Key">Steam</a></div></div>`,
  'let calls = 0; window.fetch = async () => { calls++; throw new Error(); };', `
    document.querySelector('.item').dispatchEvent(new MouseEvent('mouseover', {bubbles:true}));
    document.querySelector('.pdb-merchant-action')?.click();
    await wait();
    report({links: [...document.querySelectorAll('#tip .pdb-merchant-icon:not(.pdb-merchant-fallback)')].map(a => a.href), calls});
  `), {links: [
    'https://mannco.store/item/440-mann-co-supply-crate-key?r=pdb',
    'https://skinport.com/tf2/item/mann-co-supply-crate-key?r=pricedb',
    'https://rustskins.com/tf2/item/mann-co-supply-crate-key?r=pricedb',
    'https://merchant.tf/trade/mann-co-supply-crate-key?ref=pricedb',
    'https://tradeit.gg/tf2/store?search=Mann+Co.+Supply+Crate+Key&aff=pdb',
  ], calls:0});
});

test('modern Steam Market drops a stale control and remounts when the exact item header returns', async () => {
  const name = 'Strange Count Transfer Tool';
  assert.deepEqual(await fixture(['merchant-comparison'], marketRoute + encodeURIComponent(name), `
    <div id="market" data-react-nav-root="CommunityTemplate"><h2><span>${name}</span></h2><button>Add to Watchlist</button></div>`, '', `
    const count = () => document.querySelectorAll('#market + .pdb-merchant-market .pdb-merchant-links').length;
    const initial = count();
    document.querySelector('h2 span').textContent = 'Name Tag';
    await wait();
    const stale = count();
    document.querySelector('h2').outerHTML = '<h2><span>Strange Count Transfer Tool</span></h2>';
    await wait();
    report({initial, stale, restored:count(), watchlist:document.querySelector('#market button:last-child').textContent});
  `), {initial:1, stale:0, restored:1, watchlist:'Add to Watchlist'});
});

test('modern market effect previews mount outside a React card without a semantic heading', async () => {
  const name = 'Unusual Team Captain';
  const queryData = JSON.stringify({ queries: [{ queryKey: ['market_item_search', { appid: 440, strItemName: name }],
    state: { data: { pages: [{ listings: [{ description: sample }] }] } } }] });
  assert.deepEqual(await fixture(items, `${marketRoute}Unusual%20Team%20Captain`, `
<div data-react-nav-root><section><div><span>${name}</span></div><button>Add to Watchlist</button></section></div>
<script type="application/json" id="valve-ssr-data">${JSON.stringify({ route: '/market/listings/:appid/:name/:bucket?', renderContext: { queryData } })}</script>`, '', `
const root = document.querySelector('[data-react-nav-root]');
report({ outside: !!root.nextElementSibling?.querySelector('.pdb-item-effect'), inside: !!root.querySelector('.pdb-item-effect') });
`), { outside: true, inside: false });
});

test('an already-rendered Steam effect badge upgrades after the background map arrives', async () => {
  const result = await fixture(items, '/id/a/', '<div class="item_showcase_item" data-economy-item="classinfo/440/12/34" id="tile"></div>', `
    let provide;
    window.effectFixtureOptions = { loadEffects: () => new Promise(resolve => { provide = resolve; }) };
    tile.rgItem = ${JSON.stringify(sample)};
    tile.rgItem.descriptions = [{color:'ffd700', value:'★ Unusual Effect: Fixture Unusual Effect'}];
  `, `
    const before = [...tile.querySelectorAll('.pdb-item-badge')].find(badge => badge.title === 'Unusual effect: Fixture Unusual Effect')?.tagName;
    provide([['Fixture Unusual Effect', 9001]]);
    await wait();
    const after = tile.querySelector('.pdb-item-effect')?.tagName;
    report({before, after});
  `);
  assert.deepEqual(result, {before:'SPAN', after:'BUTTON'});
});
