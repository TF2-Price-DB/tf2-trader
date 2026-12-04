import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { crateFixtureSource, runFixture } from './chromium-fixture.mjs';
import { fixtureSiteIcons } from './site-icons-fixture.mjs';

const paths = (await readFile(new URL('../utils/parity/merchant-icon-paths.js', import.meta.url), 'utf8')).replace('export const', 'const');
const crateSource = await crateFixtureSource();
const scripts = await Promise.all(['backpack-tools-runtime', 'merchant-comparison'].map(name =>
  readFile(new URL(`../utils/parity/${name}.js`, import.meta.url), 'utf8').catch(e => { if (e.code !== 'ENOENT') throw e; return ''; })));
const css = await readFile(new URL('../styles/merchant-comparison.css', import.meta.url), 'utf8')
  .catch(error => { if (error.code !== 'ENOENT') throw error; return ''; });
const key = 'Mann Co. Supply Crate Key';
const market = 'https://steamcommunity.com/market/listings/440/';
const listing = market + encodeURIComponent(key);
const keyLinks = [
  'https://mannco.store/item/440-mann-co-supply-crate-key?r=pdb',
  'https://skinport.com/tf2/item/mann-co-supply-crate-key?r=pricedb',
  'https://rustskins.com/tf2/item/mann-co-supply-crate-key?r=pricedb',
  'https://merchant.tf/trade/mann-co-supply-crate-key?ref=pricedb',
  'https://tradeit.gg/tf2/store?search=Mann+Co.+Supply+Crate+Key&aff=pdb',
];

function fixture(url, markup, exercise, response = 'throw new Error("Unexpected fetch");') {
  return runFixture(`<!doctype html><meta charset="utf-8"><style>${css}</style>${markup}<script>
    let route = new URL(${JSON.stringify(url)});
    const go = path => { route = new URL(path, route); dispatchEvent(new PopStateEvent('popstate')); };
    const wait = (ms = 100) => new Promise(resolve => setTimeout(resolve, ms));
    const report = data => document.body.dataset.result = btoa(JSON.stringify(data));
    const links = (root = document) => [...root.querySelectorAll('.pdb-merchant-icon:not(.pdb-merchant-fallback)')].map(a => a.href);
    const requests = [];
    window.fetch = async (url, options) => { requests.push([String(url), options.credentials]); ${response} };
    const crate = ${JSON.stringify(paths + "\n" + crateSource)};
    const icons = ${JSON.stringify(fixtureSiteIcons)};
    for (const source of ${JSON.stringify(scripts.map(source => source.replace('export {};', ''))).replaceAll('<', '\\u003c')}) {
      new Function('location', 'siteIcons', crate + '\\n' + source.replace(/^import .*(?:crate-referral|site-icons|merchant-icon-paths).*$/gm, ''))({get href() {return route.href;}, get origin() {return route.origin;}, get pathname() {return route.pathname;}}, icons);
    }
    (async () => { await wait(); ${exercise} })().catch(error => report({error: String(error)}));
  </script>`);
}

for (const modern of [false, true]) {
  test(`${modern ? 'Modern' : 'Legacy'} Steam shows passive-free disclosed icons next to the exact heading`, async () => {
    const result = await fixture(listing, `
      <main id="host" ${modern ? 'data-react-nav-root="CommunityTemplate"' : ''}>
      <h2><span>${key}</span></h2><button>Native</button></main>
      <a id="native" href="https://mannco.store/item/440-other?r=existing">Native</a>`, `
      const bar = document.querySelector('.pdb-merchant-links');
      const anchors = [...document.querySelectorAll('.pdb-merchant-icon:not(.pdb-merchant-fallback)')];
      const initial = links();
      const positioned = ${modern} ? bar?.parentElement.previousElementSibling === host && !host.contains(bar) &&
        bar.getBoundingClientRect().top >= host.getBoundingClientRect().bottom && getComputedStyle(bar.parentElement).position === 'static' :
        host.querySelector('h2').nextElementSibling === bar;
      const disclosed = /affiliate links.*earn a commission/.test(bar?.textContent);
      const labels = anchors.map(a => a.getAttribute('aria-label'));
      const safe = anchors.every(a => a.target === '_blank' && ['noopener', 'noreferrer', 'sponsored'].every(x => a.relList.contains(x)));
      host.querySelector('h2 span').textContent = 'Name Tag'; await wait(); const stale = links();
      host.querySelector('h2').outerHTML = '<h2>${key}</h2>'; await wait();
      report({initial, stale, restored: links(), positioned, disclosed, labels, safe, requests, native: native.href});`);
    assert.deepEqual(result, {initial: keyLinks, stale: [], restored: keyLinks, positioned: true, disclosed: true, safe: true,
      labels: ['Mannco Store', 'Skinport', 'Rustskins', 'Merchant.tf', 'Search Tradeit (not an exact match)'],
      requests: [], native: 'https://mannco.store/item/440-other?r=existing'});
  });
}

test('Classic inventory links follow a late and then recycled popover without fetching', async () => {
  const result = await fixture('https://backpack.tf/profiles/76561198000000001', `
    <div id="backpack"><button class="item" id="tile" data-name="${key}"></button></div>`, `
    tile.dispatchEvent(new FocusEvent('focusin', {bubbles:true}));
    const container = document.createElement('div'); document.body.append(container);
    container.innerHTML = '<div id="tip" class="popover"><div class="popover-content"><a href="${listing}">Steam</a></div></div>';
    tile.setAttribute('aria-describedby', 'tip'); await wait(); const initial = links(tip);
    tip.querySelector('a').href = '${market}Refined%20Metal'; await wait();
    const reused = links(tip);
    tile.removeAttribute('aria-describedby'); await wait();
    report({initial, reused, closed: links(), requests});`);
  assert.deepEqual(result, {initial: keyLinks, reused: [
    'https://mannco.store/item/440-refined-metal?r=pdb', 'https://skinport.com/tf2/item/refined-metal?r=pricedb',
    'https://merchant.tf/trade/refined-metal?ref=pricedb', 'https://tradeit.gg/tf2/store?search=Refined+Metal&aff=pdb',
  ], closed: [], requests: []});
});

for (const next of [false, true]) {
  test(`${next ? 'Next' : 'Classic'} stats require one exact native SKU and clean up on route changes`, async () => {
    const native = next ? 'https://marketplace.tf/items/tf2/5021%3B6?ref=native' : 'https://marketplace.tf/partneritem?sku=5021%3B6&ref=native';
    const result = await fixture(next ? 'https://next.backpack.tf/stats?item=Key' : 'https://backpack.tf/stats/Unique/Key/Tradable/Craftable',
      '<main id="content"></main>', `
      content.innerHTML = '<a class="price-box" id="partner" href="${native}">Partner</a><div class="stats-graph"><div class="card__header__title">Suggestions</div></div>';
      await wait(); const initial = links(content);
      content.insertAdjacentHTML('beforeend', '<div class="listing"><a class="price-box" href="${native.replace('5021', '5002')}">Unrelated</a></div>');
      await wait(); const unrelated = links(content);
      const other = partner.cloneNode(); other.removeAttribute('id'); other.href = '${native.replace('5021', '5002')}'; content.append(other);
      await wait(); const ambiguous = links(); other.remove(); await wait();
      go(${JSON.stringify(next ? '/stats?item=Metal' : '/classifieds')}); await wait();
      report({initial, unrelated, ambiguous, stale: links(), native: partner.href, requests});`);
    assert.deepEqual(result, {initial: keyLinks, unrelated: keyLinks, ambiguous: [], stale: [], native, requests: []});
  });
}

for (const verified of [true, false]) {
  test(`explicit unknown Steam lookup ${verified ? 'renders verified icons' : 'does not expose returned merchant URLs for a different item'}`, async () => {
    const result = await fixture(`${market}The%20Sandvich`, '<h2>The Sandvich</h2>', `
      const before = {links: links(), requests: requests.length};
      document.querySelector('.pdb-merchant-action')?.click(); await wait();
      report({before, after: links(), requests});`, `
      if (requests.length === 1) return Response.json({success:true,data:{hasMore:false,results:[{name:'The Sandvich',sku:'42;6'}]}});
      return new Response(\`<a href="${market}${verified ? 'The%20Sandvich' : 'Some%20Other%20Item'}">Steam</a>
        <a href="https://mannco.store/item/440-the-sandvich?keep=1#buy">Verified</a>
        <a href="https://skinport.com/tf2/item/the-sandvich">Ambiguous</a>
        <a href="https://skinport.com/tf2/item/sandvich">Ambiguous</a>
        <a href="https://rustskins.com.invalid/tf2/item/the-sandvich">Invalid</a>\`, {headers:{'Content-Type':'text/html'}});`);
    const search = 'https://tradeit.gg/tf2/store?search=The+Sandvich&aff=pdb';
    assert.deepEqual(result, {before: {links: [search], requests: 0},
      after: [...(verified ? ['https://mannco.store/item/440-the-sandvich?keep=1&r=pdb#buy'] : []), search],
      requests: [['https://pricedb.io/api/search?q=The+Sandvich', 'omit'], ['https://pricedb.io/item/42%3B6', 'omit']]});
  });
}

for (const verified of [true, false]) {
  test(`uncatalogued stats ${verified ? 'accept' : 'reject'} the returned canonical SKU before exposing direct icons`, async () => {
    const result = await fixture('https://next.backpack.tf/stats?item=Sandvich', `
      <main id="content"><a href="https://marketplace.tf/items/tf2/42%3B6">Partner</a>
      <div><div class="card__header__title">Suggestions</div></div></main>`, `
      const before = requests.length;
      document.querySelector('.pdb-merchant-action')?.click(); await wait();
      report({before, after: links(), requests});`, `
      if (String(url).startsWith('https://sku.pricedb.io/')) return Response.json({success:true,data:{name:'The Sandvich',sku:'42;6'}});
      return new Response(\`<link rel="canonical" href="https://pricedb.io/item/${verified ? '42' : '43'};6">
      <a href="${market}The%20Sandvich">Steam</a><a href="https://mannco.store/item/440-the-sandvich">Mannco</a>\`,
      {headers:{'Content-Type':'text/html'}});`);
    assert.deepEqual(result, {before: 0, after: verified ? [
      'https://mannco.store/item/440-the-sandvich?r=pdb', 'https://tradeit.gg/tf2/store?search=The+Sandvich&aff=pdb',
    ] : [], requests: [['https://sku.pricedb.io/api/sku/42%3B6', 'omit'], ['https://pricedb.io/item/42%3B6', 'omit']]});
  });
}

const bear = 'Purple Energy Polar Bear';
const bearPage = `return new Response('<link rel="canonical" href="https://pricedb.io/item/30964;5;u10">' +
  '<a href="https://steamcommunity.com/market/listings/440/Unusual%20Polar%20Bear">Steam</a>' +
  '<a href="https://skinport.com/tf2/item/polar-bear+purple-energy">Skinport</a>', {headers:{'Content-Type':'text/html'}});`;
const bearSkinport = 'https://skinport.com/tf2/item/polar-bear+purple-energy?r=pricedb';

test('Classic popover resolves the effect-specific title rather than the generic Steam listing', async () => {
  const result = await fixture('https://backpack.tf/id/example', `
    <div id="backpack"><button class="item" id="tile" aria-describedby="tip"></button></div>
    <div class="popover" id="tip"><h3 class="popover-title">${bear}</h3>
    <div class="popover-content"><a href="${market}Unusual%20Polar%20Bear">Steam</a></div></div>`, `
    tile.dispatchEvent(new FocusEvent('focusin', {bubbles:true})); await wait(550);
    report({skinport: links(tip).includes('${bearSkinport}'), requests});`, `
    if (String(url).startsWith('https://sku.pricedb.io/')) return Response.json({success:true,data:{name:'${bear}',sku:'30964;5;u10'}});
    ${bearPage}`);
  assert.deepEqual(result, {skinport:true,requests:[
    ['https://sku.pricedb.io/api/name/Purple%20Energy%20Polar%20Bear','omit'], ['https://pricedb.io/item/30964%3B5%3Bu10','omit'],
  ]});
});

test('Classic stats resolve a noncatalogued exact SKU automatically and render larger buttons', async () => {
  const result = await fixture('https://backpack.tf/stats/Unusual/Polar%20Bear/Tradable/Craftable/10', `
    <a class="price-box" href="https://marketplace.tf/partneritem?sku=30964%3B5%3Bu10">Partner</a>`, `
    await wait(550);
    const icon = document.querySelector('.pdb-merchant-icon[href="${bearSkinport}"]');
    report({width: icon?.getBoundingClientRect().width ?? 0, requests});`, `
    if (String(url).startsWith('https://sku.pricedb.io/')) return Response.json({success:true,data:{name:'${bear}',sku:'30964;5;u10'}});
    ${bearPage}`);
  assert.ok(result.width >= 44, JSON.stringify(result));
  assert.deepEqual(result.requests, [['https://sku.pricedb.io/api/sku/30964%3B5%3Bu10','omit'], ['https://pricedb.io/item/30964%3B5%3Bu10','omit']]);
});

test('Steam Market mounts affiliate buttons within the late and replaced item description', async () => {
  const url = market + 'Strange%20Count%20Transfer%20Tool';
  const result = await fixture(url, '<main id="host" data-react-nav-root="CommunityTemplate"></main>', `
    const render = () => host.innerHTML = '<article><div><div><div><div id="description"><h2><span>Strange Count Transfer Tool</span></h2><p>Level 1 Tool</p></div></div></div></div><div><div><button>Add to Watchlist</button></div></div></article>';
    render(); await wait(800); const first = links(description);
    render(); await wait(); report({first, after: links(description), groups: host.querySelectorAll('.pdb-merchant-links').length});`);
  const expected = ['https://mannco.store/item/440-strange-count-transfer-tool?r=pdb', 'https://skinport.com/tf2/item/strange-count-transfer-tool?r=pricedb', 'https://merchant.tf/trade/strange-count-transfer-tool?ref=pricedb','https://tradeit.gg/tf2/store?search=Strange+Count+Transfer+Tool&aff=pdb'];
  assert.deepEqual(result, {first:expected,after:expected,groups:1});
});

test('Classic stats can resolve an exact item even when Marketplace.tf has no price box', async () => {
  const result = await fixture('https://backpack.tf/stats/Unique/The%20Sandvich/Tradable/Craftable', `
    <h2>The Sandvich</h2><a class="price-box" href="${market}The%20Sandvich">Steam Market</a>`, `
    await wait(550); report({links:links(), requests});`, `
    if (String(url).startsWith('https://sku.pricedb.io/')) return Response.json({success:true,data:{name:'The Sandvich',sku:'42;6'}});
    return new Response('<link rel="canonical" href="https://pricedb.io/item/42;6"><a href="https://mannco.store/item/440-the-sandvich">Mannco</a>', {headers:{'Content-Type':'text/html'}});`);
  assert.deepEqual(result,{links:['https://mannco.store/item/440-the-sandvich?r=pdb','https://tradeit.gg/tf2/store?search=The+Sandvich&aff=pdb'], requests:[['https://sku.pricedb.io/api/name/The%20Sandvich','omit'],['https://pricedb.io/item/42%3B6','omit']]});
});

const scrap = 'https://scrap.tf/buy/keys';
const marketplace = 'https://marketplace.tf/items/tf2/';
const scrapKeyTile = `<div id="tile" class="item hoverable quality6" data-defindex="5021" data-title="${key}" aria-describedby="native-tip">Key</div>`;

test('Scrap.TF hover exposes one disclosed comparison popup without touching the native tooltip', async () => {
  const result = await fixture(scrap, `${scrapKeyTile}<div id="native-tip">Native details</div><button id="outside">Outside</button>`, `
    const hover = (target, type, relatedTarget) => target.dispatchEvent(new MouseEvent(type, {bubbles:true, relatedTarget}));
    const before = links();
    hover(tile, 'mouseover', outside); await wait();
    const popup = document.querySelector('.pdb-merchant-scrap');
    const initial = links();
    const disclosure = popup?.querySelector('.pdb-merchant-disclosure');
    const visible = !!disclosure && disclosure.getBoundingClientRect().width > 1;
    if (popup) { hover(tile, 'mouseout', popup); hover(popup, 'mouseover', tile); }
    await wait(350); const retained = links();
    if (popup) hover(popup, 'mouseout', outside);
    await wait(350);
    report({before, initial, visible, retained, closed:links(), native:tile.getAttribute('aria-describedby'), requests});`);
  assert.deepEqual(result, {before:[], initial:keyLinks, visible:true, retained:keyLinks, closed:[], native:'native-tip', requests:[]});
});

test('Scrap.TF keyboard focus opens the popup; Escape restores tile focus and dismisses it', async () => {
  const result = await fixture(scrap, `${scrapKeyTile}<div id="native-tip">Native details</div><button id="outside">Outside</button>`, `
    tile.focus(); await wait();
    const before = links();
    const first = document.querySelector('.pdb-merchant-icon');
    first?.focus(); await wait(350);
    const interactive = !!first && document.activeElement === first && links().length > 0;
    first?.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true, cancelable:true}));
    await wait();
    report({before, interactive, closed:links(), returned:document.activeElement === tile});`);
  assert.deepEqual(result, {before:keyLinks, interactive:true, closed:[], returned:true});
});

test('Scrap.TF invalidates a recycled tile and aborts an unfinished exact lookup', async () => {
  const result = await fixture(scrap, '<div id="tile" class="item hoverable" data-sku="30964;5;u10"></div>', `
    tile.focus(); await wait(350);
    const readsBeforeClick = requests.length;
    document.querySelector('.pdb-merchant-action')?.click(); await wait();
    tile.dataset.sku = 'invalid'; await wait(350);
    report({readsBeforeClick, links:links(), fallback:!!document.querySelector('.pdb-merchant-fallback'), aborted:window.aborted ?? false, requests});`, `
    await new Promise((resolve, reject) => options.signal.addEventListener('abort', () => { window.aborted = true; reject(options.signal.reason); }, {once:true}));`);
  assert.deepEqual(result, {readsBeforeClick:0, links:[], fallback:false, aborted:true,
    requests:[['https://sku.pricedb.io/api/sku/30964%3B5%3Bu10','omit']]});
});

test('Marketplace.TF mounts next to native item controls without modifying them and follows exact route SKUs', async () => {
  const result = await fixture(`${marketplace}5021%3B6`, '<main id="host"></main>', `
    const initial = links();
    host.innerHTML = '<h1>Anything</h1><div id="native"><a id="btnBackpackTFStats" href="https://next.backpack.tf/stats?item=Key">Native</a></div>';
    await wait(); const mounted = links(native);
    go('/items/tf2/5002;6'); await wait(); const next = links(native);
    go('/items/tf2/bad'); await wait();
    report({initial, mounted, next, stale:links(), native:btnBackpackTFStats.href, requests});`);
  assert.deepEqual(result, {initial:[], mounted:keyLinks, next:[
    'https://mannco.store/item/440-refined-metal?r=pdb','https://skinport.com/tf2/item/refined-metal?r=pricedb',
    'https://merchant.tf/trade/refined-metal?ref=pricedb','https://tradeit.gg/tf2/store?search=Refined+Metal&aff=pdb',
  ], stale:[], native:'https://next.backpack.tf/stats?item=Key', requests:[]});
});

for (const verified of [true, false]) {
  test(`Marketplace.TF ${verified ? 'shows verified variant buttons' : 'keeps only the exact PriceDB fallback when verification fails'}`, async () => {
    const result = await fixture(`${marketplace}30964%3B5%3Bu10`, '<main><div id="itemSalesGraphContainer"></div></main>', `
      await wait(550);
      const fallback = document.querySelector('.pdb-merchant-fallback');
      report({links:links(), fallback:fallback?.href ?? null, sponsored:fallback?.relList.contains('sponsored') ?? false, requests});`, `
      if (String(url).startsWith('https://sku.pricedb.io/')) return Response.json({success:true,data:{name:'${bear}',sku:'30964;5;u10'}});
      ${verified ? bearPage : 'return new Response("Unavailable", {status:503});'}`);
    assert.deepEqual(result, {links:verified ? [bearSkinport,'https://tradeit.gg/tf2/store?search=Purple+Energy+Polar+Bear&aff=pdb'] : [],
      fallback:'https://pricedb.io/item/30964%3B5%3Bu10', sponsored:false,
      requests:[['https://sku.pricedb.io/api/sku/30964%3B5%3Bu10','omit'],['https://pricedb.io/item/30964%3B5%3Bu10','omit']]});
  });
}

test('Scrap.TF Escape dismisses a hover popup even when keyboard focus is elsewhere', async () => {
  const result = await fixture(scrap, `${scrapKeyTile}<button id="outside">Outside</button>`, `
    outside.focus();
    tile.dispatchEvent(new MouseEvent('mouseover', {bubbles:true})); await wait();
    const shown = links().length;
    outside.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true, cancelable:true}));
    await wait(); report({shown, closed:links(), focus:document.activeElement.id});`);
  assert.deepEqual(result, {shown:keyLinks.length, closed:[], focus:'outside'});
});

test('Scrap.TF does not display base-item affiliates for conflicting or incomplete variant metadata', async () => {
  const result = await fixture(scrap, `
    <div class="item hoverable quality6" data-defindex="5021" data-title="${key}" data-item-group-hash="it-5021-0-6---craft-0"></div>
    <div class="item hoverable quality6" data-defindex="5021" data-title="${key}" data-content="Effect: Purple Energy"></div>
    <div class="item hoverable quality6" data-defindex="5021" data-title="Tour of Duty Ticket"></div>
    <div class="item hoverable" data-title="${key}"></div>`, `
    const seen = [];
    for (const node of document.querySelectorAll('.item')) {
      node.dispatchEvent(new MouseEvent('mouseover', {bubbles:true})); await wait();
      seen.push([links(), node.hasAttribute('tabindex')]);
    }
    report({seen, requests});`);
  assert.deepEqual(result, {seen:[[[],false],[[],false],[[],false],[[],false]], requests:[]});
});

const forestName = 'Energy Orb Professional Killstreak Forest Fire Flame Thrower (Well-Worn)';
const forestSku = '15005;15;u704;w4;pk9;kt-3';
const forestRoute = 'https://backpack.tf/stats/Decorated%20Weapon/Professional%20Killstreak%20Forest%20Fire%20%7C%20Flame%20Thrower%20(Well-Worn)/Tradable/Craftable/704';
for (const effect of [704, 701]) {
  test(`Classic decorated stats ${effect === 704 ? 'use the exact effect and wear' : 'reject a mismatched effect SKU'}`, async () => {
    const sku = forestSku.replace('u704', `u${effect}`);
    const result = await fixture(forestRoute, `<header class="stats-header">
      <h1>${forestName}</h1>
      <a class="price-box" href="${market}Unusual%20Professional%20Killstreak%20Forest%20Fire%20Flame%20Thrower%20(Well-Worn)">Steam</a>
      </header>`, `await wait(650); report({links:links(),requests});`, `
      if (String(url).includes('/api/name/')) return Response.json({success:true,data:{name:${JSON.stringify(forestName)},sku:'${sku}'}});
      return new Response('<link rel="canonical" href="https://pricedb.io/item/${sku}"><a href="https://skinport.com/tf2/item/professional-killstreak-forest-fire-flame-thrower-well-worn+energy-orb">Skinport</a>',{headers:{'Content-Type':'text/html'}});`);
    assert.equal(result.requests[0]?.[0], `https://sku.pricedb.io/api/name/${encodeURIComponent(forestName)}`);
    assert.equal(result.requests.length, effect === 704 ? 2 : 1);
    assert.deepEqual(result.links.map(href => new URL(href).hostname), effect === 704 ? ['skinport.com','tradeit.gg'] : ['tradeit.gg']);
    if (effect === 704) assert.equal(new URL(result.links[0]).searchParams.get('r'), 'pricedb');
  });
}

test('Marketplace.TF merchant buttons align before Watch Item and match its height', async () => {
  const result = await fixture(`${marketplace}5021;6`, `<div style="font:14px/20px sans-serif;text-align:right">
    <button id="watch" style="height:36px;vertical-align:middle">Watch Item</button>
    <a id="btnBackpackTFStats" style="display:inline-block;height:36px;vertical-align:middle">BackpackTF</a></div>`, `
    const button = document.querySelector('.pdb-merchant-icon').getBoundingClientRect();
    const native = watch.getBoundingClientRect();
    const last = [...document.querySelectorAll('.pdb-merchant-icon, .pdb-merchant-fallback')].at(-1).getBoundingClientRect();
    report({before:last.right < native.left, sameHeight:button.height === native.height, sameTop:button.top === native.top});`);
  assert.deepEqual(result, {before:true,sameHeight:true,sameTop:true});
});

test('an exact crate SKU gets a disclosed Crate.tf affiliate button without waiting for lookup', async () => {
  const result = await fixture('https://backpack.tf/stats/Unique/Crate/Tradable/Craftable/72', `
    <a class="price-box" href="https://marketplace.tf/partneritem?sku=5708%3B6%3Bc72">Partner</a>`, `
    const link = document.querySelector('a[href^="https://crate.tf/"]');
    report({href: link?.href ?? null, label: link?.getAttribute('aria-label'), sponsored: link?.relList.contains('sponsored') ?? false, requests});`);
  assert.deepEqual(result, {
    href: 'https://crate.tf/item/5708-6-c72?r=bliss',
    label: 'Crate.tf (affiliate link)',
    sponsored: true, requests: [],
  });
});


test('crate URL keeps modifiers and rejects missing or conflicting series', async () => {
  const { crateItemURL } = await import('../utils/parity/crate-referral.js');
  assert.equal(crateItemURL('5627;6;c51'), 'https://crate.tf/item/5627-6-c51?r=bliss');
  assert.equal(crateItemURL('5708;6;uncraftable;kt-2;c72'), 'https://crate.tf/item/5708-6-uncraftable-kt-2-c72?r=bliss');
  for (const sku of ['5021;6', '5708;6;uncraftable', '5708;6;c72;c73', '5708;6;c72?ref=other', '5708;6;c0']) {
    assert.equal(crateItemURL(sku), undefined, sku);
  }
});

test('Next stats links do not depend on a Suggestions card', async () => {
  const result = await fixture('https://next.backpack.tf/stats?item=Mann+Co.+Supply+Crate+Key&quality=Unique', `
    <main id="content"><section id="info"><h2>Item Information</h2><a href="https://marketplace.tf/items/tf2/5021%3B6">Marketplace</a></section></main>`, `
    report({links: links(info), price: info.querySelector('.pdb-merchant-fallback')?.href ?? null});`);
  assert.deepEqual(result, {links: keyLinks, price: 'https://pricedb.io/item/5021%3B6'});
});

test('Next inventory hover decorates the native tooltip with verified links and PriceDB', async () => {
  const result = await fixture('https://next.backpack.tf/profiles/76561198083901668', `
    <button class="item" id="tile" aria-describedby="tip">Key</button>
    <div id="tip" role="tooltip"><a href="${listing}">Market</a></div>`, `
    tile.dispatchEvent(new FocusEvent('focusin', {bubbles:true})); await wait();
    report({links: links(tip), price: tip.querySelector('.pdb-merchant-fallback')?.href ?? null});`);
  assert.deepEqual(result, {links: keyLinks, price: 'https://pricedb.io/item/5021%3B6'});
});

test('modern Strasbourg Scholar restores verified marketplace buttons and a PriceDB link', async () => {
  const result = await fixture(`${market}Strasbourg%20Scholar`, `
    <main data-react-nav-root="CommunityTemplate"><section><h2><span>Strasbourg Scholar</span></h2><button>Add to Watchlist</button></section></main>`, `
    await wait(700); report({links: links(), price: document.querySelector('.pdb-merchant-fallback')?.href ?? null});`);
  assert.deepEqual(result, {links: [
    'https://mannco.store/item/440-strasbourg-scholar?r=pdb',
    'https://skinport.com/tf2/item/strasbourg-scholar?r=pricedb',
    'https://merchant.tf/trade/strasbourg-scholar?ref=pricedb',
    'https://tradeit.gg/tf2/store?search=Strasbourg+Scholar&aff=pdb',
  ], price: 'https://pricedb.io/item/31427%3B6'});
});

test('modern Market merchant and PriceDB buttons have matching size and decoded site icons', async () => {
  const result = await fixture(listing, `<main data-react-nav-root="CommunityTemplate"><section><h2>${key}</h2><button>Add to Watchlist</button></section></main>`, `
    await wait(700);
    const buttons = [document.querySelector('[data-merchant="RS"]'), document.querySelector('[data-merchant="MT"]'), document.querySelector('.pdb-merchant-fallback')];
    const sizes = buttons.map(button => { const {width, height} = button.getBoundingClientRect(); return [width, height]; });
    report({sizes, icons: buttons.map(button => button.querySelector('img')?.naturalWidth > 0), priceSponsored: buttons[2].relList.contains('sponsored')});`);
  assert.deepEqual(result, {sizes: [[44,44],[44,44],[44,44]], icons: [true,true,true], priceSponsored: false});
});

const mayflowerStats = 'https://next.backpack.tf/stats?item=Mayflower%20Cosmetic%20Case&quality=Unique&priceindex=102';
const mayflowerPrice = 'https://pricedb.io/item/5849%3B6%3Bc102';

test('Next stats inserts the case actions inside Item Information without external price anchors', async () => {
  const result = await fixture(mayflowerStats, `<main id="content"><section><header class="card__header__title">Item Information</header><div class="card__body" id="itemInfo"><strong>Mayflower Cosmetic Case #102</strong><button>View SCM</button></div></section></main>`, `
    report({price: itemInfo.querySelector('.pdb-merchant-fallback')?.href, crate: links(itemInfo).some(url => url.startsWith('https://crate.tf/item/5849-6-c102?r=bliss'))});`);
  assert.deepEqual(result, {price: mayflowerPrice, crate: true});
});

test('Next profile mounts inside a floating item panel without an ARIA tooltip or Steam link', async () => {
  const result = await fixture('https://next.backpack.tf/profiles/123', `<button class="item" id="tile">#102</button><div id="portal"></div>`, `
    tile.dispatchEvent(new MouseEvent('mouseover', {bubbles:true}));
    portal.innerHTML = '<div id="tip"><strong>Mayflower Cosmetic Case #102</strong><div>Level 1 Supply Crate</div><button>Aggs</button><footer>On Click: View Item History</footer></div>';
    await wait(); report({price: tip.querySelector('.pdb-merchant-fallback')?.href, crate: links(tip).some(url => url.startsWith('https://crate.tf/item/5849-6-c102?r=bliss'))});`);
  assert.deepEqual(result, {price: mayflowerPrice, crate: true});
});

test('Classic popover merchant icons remain inside their own buttons under host image styles', async () => {
  const result = await fixture('https://backpack.tf/profiles/123', `<style>.popover-content a img {position:absolute;margin-left:45px}</style><div id="backpack"><button class="item" id="tile" aria-describedby="tip"></button></div><div id="tip" class="popover" style="width:165px"><div class="popover-content"><a href="${listing}">Steam</a></div></div>`, `
    tile.dispatchEvent(new MouseEvent('mouseover',{bubbles:true})); await wait();
    const badges = [...tip.querySelectorAll('.pdb-merchant-icon')];
    const inside = badges.every(a => {const b = a.getBoundingClientRect(), i = a.firstElementChild.getBoundingClientRect(), t = tip.getBoundingClientRect(); return i.left >= b.left && i.right <= b.right && b.right <= t.right;});
    report({count:badges.length, inside});`);
  assert.deepEqual(result, {count:6, inside:true});
});

test('Classic hover displays site graphics and short names even when images are blocked', async () => {
  const result = await fixture('https://backpack.tf/profiles/123', `<meta http-equiv="Content-Security-Policy" content="img-src 'none'"><div id="backpack"><button class="item" id="tile" aria-describedby="tip"></button></div><div id="tip" class="popover"><div class="popover-content"><a href="${listing}">Steam</a></div></div>`, `
    tile.dispatchEvent(new MouseEvent('mouseover',{bubbles:true})); await wait();
    report([...tip.querySelectorAll('.pdb-merchant-icon')].map(a => [a.textContent, !!a.querySelector('svg path') || a.querySelector('img')?.naturalWidth > 0]));`);
  assert.deepEqual(result, ['Mannco','Skinport','RustSk','Merchant','Tradeit','PriceDB'].map(name => [name,true]));
});

test('Next floating wrapper grows the painted card, not the transparent positioner', async () => {
  const result = await fixture('https://next.backpack.tf/profiles/123', `<button class="item" id="tile">#102</button><div id="portal"></div>`, `
    tile.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));
    portal.innerHTML = '<div id="positioner"><strong>Mayflower Cosmetic Case #102</strong><div id="painted"><button>Aggs</button><footer id="footer">On Click: View Item History</footer></div></div>';
    const before = painted.offsetHeight; await wait();
    const bar = painted.querySelector('.pdb-merchant-links');
    report({inside: bar?.nextElementSibling === footer && painted.offsetHeight > before});`);
  assert.deepEqual(result, {inside:true});
});

test('Next stats recognizes plain-text card headings and resolves an exact case series even when full-name lookup fails', async () => {
  const result = await fixture('https://next.backpack.tf/stats?item=Haunted%20Hoard%20Case&quality=Unique&priceindex=153', `
    <section id="card"><div><span>Item Information</span><a>Wiki</a></div><div id="itemInfo"><span>Haunted Hoard Case #153</span><button>266 for sale</button></div></section>`, `
    await wait(500); report({price: itemInfo.querySelector('.pdb-merchant-fallback')?.href ?? null, exact: links(itemInfo).includes('https://merchant.tf/trade/haunted-hoard-case-series-153?ref=pricedb')});`, `
    if (String(url).includes('/api/name/')) return new Response(null,{status:404});
    if (String(url).includes('/api/search')) return Response.json({success:true,data:{hasMore:false,results:[{name:'Haunted Hoard Case #153',sku:'5981;6;c153'}]}});
    if (String(url).includes('/api/sku/')) return Response.json({success:true,data:{name:'Haunted Hoard Case #153',sku:'5981;6;c153'}});
    return new Response('<link rel="canonical" href="https://pricedb.io/item/5981;6;c153"><a href="https://merchant.tf/trade/haunted-hoard-case-series-153">Merchant</a>',{headers:{'Content-Type':'text/html'}});`);
  assert.deepEqual(result, {price:'https://pricedb.io/item/5981%3B6%3Bc153', exact:true});
});

for (const [host, route, markup] of [
  ['Steam Market', `${market}Ghoulish%20Gains%20Case%20%23137`, '<h2>Ghoulish Gains Case #137</h2>'],
  ['Backpack Classic stats', 'https://backpack.tf/stats/Unique/Ghoulish%20Gains%20Case/Tradable/Craftable/137',
    `<header class="stats-header"><a class="price-box" href="${market}Ghoulish%20Gains%20Case%20%23137">Steam</a></header>`],
]) {
  for (const series of [137, 138]) {
    test(`${host} ${series === 137 ? 'links the exact series even if the merchant page is unavailable' : 'omits a conflicting series'}`, async () => {
      const result = await fixture(route, markup, `await wait(500); report(links().filter(url => new URL(url).hostname === 'crate.tf'));`, `
        if (String(url) === 'https://sku.pricedb.io/api/name/Ghoulish%20Gains%20Case%20%23137') {
          return Response.json({success:true,data:{name:'Ghoulish Gains Case #137',sku:'5939;6;c${series}'}});
        }
        return new Response(null,{status:404});`);
      assert.deepEqual(result, series === 137 ? ['https://crate.tf/item/5939-6-c137?r=bliss'] : []);
    });
  }
}

for (const [host, route, markup, activate] of [
  ['Marketplace.TF', `${marketplace}5939%3B6%3Bc137`, '<a id="btnBackpackTFStats">BackpackTF</a>', ''],
  ['Scrap.TF', scrap, '<div id="tile" class="item hoverable" data-sku="5939;6;c137"></div>',
    'tile.dispatchEvent(new MouseEvent("mouseover", {bubbles:true})); await wait();'],
]) {
  test(`${host} links an exact crate SKU without a lookup`, async () => {
    const result = await fixture(route, markup, `${activate}
      report({crate:links().filter(url => new URL(url).hostname === 'crate.tf'), requests});`);
    assert.deepEqual(result, {crate:['https://crate.tf/item/5939-6-c137?r=bliss'], requests:[]});
  });
}
