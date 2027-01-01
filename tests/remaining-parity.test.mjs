import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { addressSearchURL } from '../utils/address-search.ts';
import { applyDraft, canPrepareDraft, readListingDraft } from '../utils/listing-draft.ts';
test('Steam shortcuts and showcases have a packaged entrypoint and partner links include everyday.tf', async () => {
  const entry = await readFile(new URL('../entrypoints/steam-item-shortcuts.content.ts', import.meta.url), 'utf8');
  for (const route of ['steamcommunity.com/id/', 'steamcommunity.com/profiles/', 'steamcommunity.com/tradeoffer/']) assert.ok(entry.includes(route), route);
  const partners = await readFile(new URL('../entrypoints/steam-tradeoffers.content.ts', import.meta.url), 'utf8');
  assert.ok(partners.includes('https://everyday.tf/inventory/%steamid%'));
});
test('address search encodes the query instead of navigating to a typed URL', async () => {
  assert.equal(addressSearchURL(' https://example.com/?foo&bar '), 'https://pricedb.io/search?q=https%3A%2F%2Fexample.com%2F%3Ffoo%26bar');
  assert.equal(addressSearchURL(' '), 'https://pricedb.io/');
});
test('address search routes the cratetf prefix to Crate.tf and encodes the term', () => {
  assert.equal(addressSearchURL('cratetf abom'), 'https://crate.tf/items?search=abom');
  assert.equal(addressSearchURL('  CrateTF  Mann Co. & + #51  '), 'https://crate.tf/items?search=Mann+Co.+%26+%2B+%2351');
});
test('address search keeps ordinary and incomplete prefix queries on PriceDB', () => {
  assert.equal(addressSearchURL('abom'), 'https://pricedb.io/search?q=abom');
  assert.equal(addressSearchURL('cratetf'), 'https://pricedb.io/search?q=cratetf');
  assert.equal(addressSearchURL('cratetf-tools abom'), 'https://pricedb.io/search?q=cratetf-tools+abom');
});
test('listing input rejects conflicting fields and invalid currency or asset identities', async () => {
  const base = 'partner=123&listing_intent=1&listing_currencies_keys=2&listing_currencies_metal=1.33&for_item=440_2_123';
  assert.deepEqual(readListingDraft(new URLSearchParams(base)), { partner: '123', intent: '1', keys: 2, metal: 1.33, assetId: '123', name: null });
  for (const invalid of [base + '&for_item=440_2_456', base.replace('1.33','1.34'), base.replace('440_2','730_2'), base.replace('=2&','=2e2&')]) assert.equal(readListingDraft(new URLSearchParams(invalid)), null);
});
test('draft protection rejects foreign, nonempty, or not-yet-ready drafts', async () => {
  const empty = { me: { assets: [], currency: [] }, them: { assets: [], currency: [] } };
  assert.equal(canPrepareDraft(empty, '76561197960265851', '123'), true);
  assert.equal(canPrepareDraft(empty, '76561197960265852', '123'), false);
  assert.equal(canPrepareDraft({ ...empty, them: { assets: [{ assetid: '123' }] } }, '76561197960265851', '123'), false);
  assert.equal(canPrepareDraft({}, '76561197960265851', '123'), false);
});


test('a failed Steam refresh restores both sides of the draft', () => {
  const native = { appid: 440, contextid: '2', assetid: '123', amount: 1 };
  const status = { me: { assets: [], currency: [] }, them: { assets: [native], currency: [] } };
  assert.equal(canPrepareDraft(status, '76561197960265851', '123', '123'), true);
  let refreshes = 0;
  assert.throws(() => applyDraft(status, [{ ...native, assetid: '456' }], [], () => {
    refreshes++;
    if (refreshes === 1) throw new Error('Steam refresh failed');
  }), /Steam refresh failed/);
  assert.deepEqual(status.me.assets, []);
  assert.deepEqual(status.them.assets, [native]);
  assert.equal(refreshes, 2);
});

test('listing draft links preserve Steam terms and reject conflicting assets or non-payable prices', async () => {
  const { listingDraftURL } = await import('../utils/listing-draft.ts');
  const native = 'https://steamcommunity.com/tradeoffer/new/?partner=123&token=AbCd';
  const url = listingDraftURL?.(native, 'sell', 'Strasbourg Scholar', { metal: 10.22 }, '123456');
  assert.equal(url?.searchParams.get('for_item'), '440_2_123456');
  assert.equal(url.searchParams.get('listing_currencies_metal'), '10.22');
  assert.equal(url.searchParams.get('token'), 'AbCd');
  assert.equal(listingDraftURL(native + '&for_item=440_2_999', 'sell', 'Strasbourg Scholar', { metal: 10.22 }, '123456'), null);
  assert.equal(listingDraftURL(native, 'buy', 'Strasbourg Scholar', { metal: 10.16 }), null);
});

test('Everyday inventory is the first extension link on Steam profiles', async () => {
  const profile = await readFile(new URL('../entrypoints/steam-profile.content.ts', import.meta.url), 'utf8');
  const links = profile.slice(profile.indexOf('const SITES:'));
  assert.match(links, /= \[\s*\{ label: "everyday.tf", url: `https:\/\/everyday\.tf\/inventory\/\$\{steam64\}`/);
});

test('1 Click selects an available standard key even when the inventory contains duplicates', async () => {
  const { pickListingItem } = await import('../utils/listing-draft.ts');
  const key = 'Mann Co. Supply Crate Key';
  const items = [{id:'1', name:key}, {id:'2', name:key}, {id:'3', name:key}, {id:'4', name:key, uncraftable:true}];
  assert.equal(pickListingItem?.(items, key, null, new Set(['1']))?.id, '2');
  assert.equal(pickListingItem(items, key, '4'), undefined);
  assert.equal(pickListingItem(items, key, '3')?.id, '3');
  assert.equal(pickListingItem(items.map(item => ({...item, name:'Strange Soda Cap'})), 'Strange Soda Cap', null), undefined);
});

test('selling listing prefers its exact asset and replaces a stale asset only with one identical commodity', async () => {
  const { pickListingItem, readListingDraft } = await import('../utils/listing-draft.ts');
  const name = 'Mann Co. Supply Crate Key';
  const draft = readListingDraft(new URLSearchParams({partner:'123', for_item:'440_2_98', listing_intent:'1', listing_item_name:name, listing_currencies_metal:'71.77'}));
  const keys = [{id:'1',name,commodity:true},{id:'2',name,commodity:true},{id:'98',name,commodity:true}];
  assert.equal(pickListingItem(keys, name, draft.assetId)?.id, '98');
  assert.equal(pickListingItem(keys.slice(0, 2), name, draft.assetId)?.id, '1');
  assert.equal(pickListingItem([...keys.slice(0,2), {id:'98',name:'Tour of Duty Ticket',commodity:true}], name, draft.assetId), undefined);
  assert.equal(pickListingItem([{id:'1',name:'Strange Soda Cap'}], 'Strange Soda Cap', draft.assetId), undefined);
});

test('Next order without the legacy intent icon uses its order-column heading and preserves the native Steam link', async () => {
  const { runFixture } = await import('./chromium-fixture.mjs');
  const { stripTypeScriptTypes } = await import('node:module');
  const draft = await readFile(new URL('../utils/listing-draft.ts', import.meta.url), 'utf8');
  const backpack = await readFile(new URL('../utils/backpack.ts', import.meta.url), 'utf8');
  const source = stripTypeScriptTypes(`${draft}\n${backpack}`.replace(/^import .*$/gm, '').replace(/^export /gm, ''));
  const result = await runFixture(`<section><h2>Buy Orders <small>89 in demand</small></h2><div class="listing"><div class="item"><span class="item__price">71.77 ref</span></div><div class="listing__details__header"><strong>Mann Co. Supply Crate Key</strong><a id="trade" href="https://steamcommunity.com/tradeoffer/new/?partner=123&token=Fixture" aria-label="Trade">⇄</a></div></div></section><script>
  new Function('location', ${JSON.stringify(source + '\nprocessListings();')})({hostname:'next.backpack.tf',origin:'https://next.backpack.tf'});
  const link = document.querySelector('.pdb-listing-draft');
  document.body.dataset.result = btoa(JSON.stringify({intent:link && new URL(link.href).searchParams.get('listing_intent'), name:link && new URL(link.href).searchParams.get('listing_item_name'), after:link?.previousElementSibling?.id ?? null, native:trade.getAttribute('href')}));
  </script>`);
  assert.deepEqual(result, {intent:'0', name:'Mann Co. Supply Crate Key', after:'trade', native:'https://steamcommunity.com/tradeoffer/new/?partner=123&token=Fixture'});
});

test('1 Click recognizes matching numbered crates from Steam metadata even without the commodity bit', async () => {
  const { pickListingItem, identifyDraftCrate } = await import('../utils/listing-draft.ts');
  const name = 'Mayflower Cosmetic Case #102';
  const crate = (id, series) => ({id, name:'Mayflower Cosmetic Case', crate: identifyDraftCrate?.({market_hash_name:'Mayflower Cosmetic Case', tags:[{category:'Type',localized_tag_name:'Supply Crate'},{category:'Quality',internal_name:'Unique'}], descriptions:[{value:`Crate Series #${series}`}]})});
  const items = [crate('1', 103), crate('2', 102), crate('3', 102)];
  assert.equal(pickListingItem(items, name, '3')?.id, '3');
  assert.equal(pickListingItem(items, name, '99')?.id, '2');
  assert.equal(pickListingItem(items, name, null, new Set(['2']))?.id, '3');
  assert.equal(pickListingItem(items, name, '1'), undefined);
  assert.equal(pickListingItem([{id:'4',name,commodity:true}], name, '99'), undefined);
  assert.equal(identifyDraftCrate({market_hash_name:name,type:'Level 1 Supply Crate',descriptions:[{value:'Crate Series #103'}]}), undefined);
  assert.equal(identifyDraftCrate({market_hash_name:'Mayflower Cosmetic Case',type:'Level 1 Supply Crate',tags:[{category:'Series',internal_name:'series_102'}]}), name);
  assert.equal(identifyDraftCrate({market_hash_name:name,type:'Level 1 Supply Crate',tags:[{category:'Quality',internal_name:'Unusual'}]}), undefined);
});

test('Classic blue bolt matches the native trade button geometry', async () => {
  const { runFixture } = await import('./chromium-fixture.mjs');
  const { stripTypeScriptTypes } = await import('node:module');
  const [draft, backpack, css] = await Promise.all(['../utils/listing-draft.ts','../utils/backpack.ts','../styles/backpack-listing-draft.css'].map(file => readFile(new URL(file, import.meta.url), 'utf8')));
  const source = stripTypeScriptTypes(`${draft}\n${backpack}`.replace(/^import .*$/gm, '').replace(/^export /gm, ''));
  const result = await runFixture(`<style>${css} .listing-buttons {display:flex;align-items:end;gap:3px} #trade {display:inline-grid;place-items:center;background:green;width:25px;height:24px;border-radius:4px 4px 0 0}</style>
  <div class="listing"><div class="item" data-listing_intent="buy" data-listing_price="8.88 ref" data-item_name="Mayflower Cosmetic Case #102"></div><div class="listing-buttons"><a id="trade" href="https://steamcommunity.com/tradeoffer/new/?partner=123&amp;token=Fixture">⚡</a></div></div><script>
  new Function('location', ${JSON.stringify(source + '\nprocessListings();')})({hostname:'backpack.tf',origin:'https://backpack.tf'});
  const draft = document.querySelector('.pdb-listing-draft');
  const dims = button => [button.offsetWidth,button.offsetHeight,getComputedStyle(button).borderRadius];
  document.body.dataset.result = btoa(JSON.stringify({geometry:dims(draft), native:dims(trade), tip:draft.title}));
  </script>`);
  assert.deepEqual(result, {geometry:[25,24,'4px 4px 0px 0px'],native:[25,24,'4px 4px 0px 0px'],tip:'1 Click'});
});

test('Everyday profile shortcut bundles the Eclipse header emblem', async () => {
  const { fixtureSiteIcons } = await import('./site-icons-fixture.mjs');
  const [mime, encoded] = fixtureSiteIcons.everyday.split(',');
  assert.equal(mime, 'data:image/svg+xml;base64');
  const artwork = Buffer.from(encoded, 'base64').toString('utf8');
  assert.match(artwork, /<title>everyday\.tf Eclipse emblem<\/title>/);
});
