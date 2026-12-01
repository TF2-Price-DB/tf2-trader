import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runFixture } from './chromium-fixture.mjs';

const script = new URL('../utils/parity/spells.js', import.meta.url);
const css = new URL('../styles/spells.css', import.meta.url).href;

async function spells(url, html, checks) {
  const source = await readFile(script, 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return '';
  });
  return runFixture(`<!doctype html><meta charset=utf-8><link rel="stylesheet" href="${css}">
    <body>${html}<script>
    const route = new URL(${JSON.stringify(url)});
    ((location) => { ${source.replace('export {};', '')}\n })(route);
    const pause = () => new Promise(resolve => setTimeout(resolve, 120));
    const outlined = id => getComputedStyle(document.getElementById(id)).outlineStyle === 'dashed';
    (async () => { ${checks} })().then(result => { document.body.dataset.result = btoa(JSON.stringify(result)); });
    </script>`);
}

test('Classic outlines use spell colors and update slot-two, replaced and recycled items', async () => {
  assert.deepEqual(await spells('https://backpack.tf/profiles/76561198000000000', `
    <div class="item" id="one" style="background: black" data-spell_1="Spectral Spectrum"></div>
    <div class="item" id="two" data-spell_2="Halloween: Voices from Below (spell only active during event)"></div>
    <div class="item" id="plain" data-spell_1=""></div>`, `
    await pause();
    const one = document.querySelector('#one');
    const initial = [outlined('one'), outlined('two'), outlined('plain'), getComputedStyle(one).outlineColor];
    one.removeAttribute('data-spell_1');
    document.querySelector('#plain').setAttribute('data-spell_1', 'Headless Horseshoes');
    document.body.insertAdjacentHTML('beforeend', '<div><div id="late" class="item" data-spell_2="Die Job"></div></div>');
    await pause();
    return {initial, recycled: [outlined('one'), outlined('plain'), outlined('late')], background: one.style.background};
  `), {initial: [true, true, false, 'rgb(255, 153, 0)'], recycled: [false, true, true], background: 'black'});
});

test('Classic toggle hides only spelled buy orders, including comment matches, and preserves native visibility', async () => {
  assert.deepEqual(await spells('https://backpack.tf/stats/Unique/Hat/Tradable/Craftable', `
    <ul class="media-list"><li id="sale" class="listing"><div class="listing-item"><div class="item" data-spell_1="Exorcism"></div></div></li></ul>
    <ul class="media-list" id="buy">
      <li class="listing" id="meta"><div class="listing-item"><div class="item" data-spell_2="Headless Horseshoes"></div></div></li>
      <li class="listing" id="comment" style="display: grid"><span data-listing_comment="Buying 𝐬𝐩𝐞𝐥𝐥𝐞𝐝 only"></span></li>
      <li class="listing" id="plain"><span data-listing_comment="dispelled rumors"></span></li>
      <li class="listing" id="native" hidden><span data-listing_comment="Only HH"></span></li>
    </ul>`, `
    const display = id => getComputedStyle(document.getElementById(id)).display;
    const states = () => ['sale', 'meta', 'comment', 'plain', 'native'].map(display);
    await pause();
    const initial = states();
    const toggle = document.querySelector('button[aria-pressed]');
    toggle?.click();
    await pause();
    const shown = states();
    const pressed = toggle?.getAttribute('aria-pressed') ?? null;
    document.querySelector('#comment span').setAttribute('data-listing_comment', 'Unpainted only');
    document.querySelector('#buy').insertAdjacentHTML('beforeend', '<li class="listing" id="new"><span data-listing_comment="CC/SS only"></span></li>');
    await pause();
    toggle?.click();
    await pause();
    const again = [...states(), display('new')];
    route.pathname = '/';
    dispatchEvent(new PopStateEvent('popstate'));
    await pause();
    return {initial, shown, pressed, again, controlsAfterRoute: document.querySelectorAll('button[aria-pressed]').length, restored: display('new')};
  `), {initial: ['list-item', 'none', 'none', 'list-item', 'none'], shown: ['list-item', 'list-item', 'grid', 'list-item', 'none'], pressed: 'false', again: ['list-item', 'none', 'grid', 'list-item', 'none', 'none'], controlsAfterRoute: 0, restored: 'list-item'});
});

test('everyday listing tile follows structured spells and late or recycled item details, never seller comments', async () => {
  assert.deepEqual(await spells('https://everyday.tf/listings', `
    <ul><li data-classifieds-order><div id="tile" data-item-border-color="#FFD700"></div>
      <button type="button" command="show-popover" commandfor="details">Item details</button>
      <p data-listing-description>Buying Spectral Spectrum spells</p></li>
    <li data-classifieds-order><div id="structured" data-item-border-color="#FFD700" data-spell_2="Exorcism"></div></li></ul>`, `
    await pause();
    const initial = [outlined('tile'), outlined('structured')];
    document.body.insertAdjacentHTML('beforeend', '<div id="details" popover="hint"><section aria-label="Item attributes"><span id="spell">Team Spirit Footprints</span></section></div>');
    await pause();
    const late = outlined('tile');
    document.querySelector('#spell').firstChild.data = 'Quality: Unique';
    await pause();
    return {initial, late, recycled: outlined('tile'), toggles: document.querySelectorAll('button[aria-pressed]').length};
  `), {initial: [false, true], late: true, recycled: false, toggles: 0});
});

test('Classic uses native listing intent in a mixed list and recomputes recycled sell rows', async () => {
  assert.deepEqual(await spells('https://backpack.tf/classifieds', `
    <ul class="media-list">
      <li class="listing" id="buy"><div class="listing-item"><div class="item" data-listing_intent="buy" data-spell_1="Exorcism"></div></div></li>
      <li class="listing" id="sell"><div class="listing-item"><div class="item" data-listing_intent="sell" data-spell_1="Exorcism"></div></div></li>
    </ul>`, `
    const view = () => ['buy', 'sell'].map(id => getComputedStyle(document.getElementById(id)).display);
    await pause();
    const before = view();
    document.querySelector('#buy .item').setAttribute('data-listing_intent', 'sell');
    await pause();
    return {before, after: view(), controls: document.querySelectorAll('button[aria-pressed]').length};
  `), {before: ['none', 'list-item'], after: ['list-item', 'list-item'], controls: 0});
});

test('Next uses the native order direction rather than the position of listing cards', async () => {
  assert.deepEqual(await spells('https://next.backpack.tf/stats?item=Rocket+Launcher', `
    <div class="listing" id="buy"><div class="listing__details__header"><span class="text-buy">Buying</span></div>
      <div class="item" data-spell_1="Exorcism"></div></div>
    <div class="listing" id="sell"><div class="listing__details__header"><span class="text-sell">Selling</span></div>
      <div class="item" data-spell_1="Exorcism"></div></div>`, `
    await pause();
    return ['buy', 'sell'].map(id => getComputedStyle(document.getElementById(id)).display);
  `), ['none', 'block']);
});


test('Classic sale displays a glow for known spell badges but not for seller text', async () => {
  assert.deepEqual(await spells('https://backpack.tf/stats/Strange/Hat/Tradable/Craftable', `
    <ul class="media-list"><li class="listing"><div class="listing-item"><div class="item" id="known"><i data-original-title="Halloween: Exorcism"></i></div></div></li>
    <li class="listing"><div class="listing-item"><div class="item" id="plain"></div></div><p title="Halloween: Exorcism">Seller note</p></li></ul>`, `
    await pause();
    return [getComputedStyle(known).boxShadow !== 'none', getComputedStyle(plain).boxShadow !== 'none'];
  `), [true, false]);
});

test('Everyday inventory uses the spell from the card’s linked detail panel', async () => {
  assert.deepEqual(await spells('https://everyday.tf/inventory/76561198083901668', `
    <div class="inventory-item-card"><div><div id="spelled" data-item-border-color="#cf6a32"></div><button interestfor="details" commandfor="details">Details</button></div></div>
    <div class="inventory-item-card"><div id="plain" data-item-border-color="#cf6a32"></div></div>
    <div id="details" popover="hint"><section aria-label="Item attributes"><span><svg></svg>Exorcism</span></section></div>`, `
    await pause();
    return [outlined('spelled'), outlined('plain')];
  `), [true, false]);
});
