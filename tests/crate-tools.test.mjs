import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runFixture } from './chromium-fixture.mjs';

const source = await readFile(new URL('../utils/parity/crate-tools.js', import.meta.url), 'utf8').catch(error => {
  if (error.code !== 'ENOENT') throw error;
  return '';
});
const panel = `<section class="surface-panel"><div><h1>Blue Moon Cosmetic Case #119</h1>
  <div class="md:block"><div data-nosnippet>
    <div><img alt="Robin Walkers"><div>Robin Walkers</div></div>
    <div><img alt="An ambiguous name"><div>Different visible name</div></div>
    <div><a href="/item/5978-6-c151"><img alt="Summer 2026 Cosmetic Case #151">Summer 2026 Cosmetic Case #151</a></div>
  </div></div></div>
  <div class="grid"><div class="surface-panel"><button>Sell</button></div><div class="surface-panel"><button>Buy</button></div></div>
  <details><summary>Show possible contents</summary><div id="item-contents-mobile" data-nosnippet>
    <div><img alt="Robin Walkers"><div>Robin Walkers</div></div>
  </div></details></section>`;

function fixture(exercise, { disabled = false, path = '/item/5893-6-c119' } = {}) {
  return runFixture(`<!doctype html><link rel="canonical" href="https://crate.tf${path}"><main>${panel}</main><script>
    let route = new URL('https://crate.tf${path}');
    globalThis.PriceDBPreferences = async name => name !== 'crateTools' || ${!disabled};
    const requests = [];
    window.fetch = (...args) => { requests.push(String(args[0])); throw Error('Unexpected request'); };
    const go = path => {
      route = new URL(path, route);
      document.querySelector('link').href = route.href;
      dispatchEvent(new PopStateEvent('popstate'));
    };
    const read = () => [...document.querySelectorAll('main a[href^="https://pricedb.io/"]')].map(a => [a.textContent, a.href]);
    const wait = () => new Promise(resolve => setTimeout(resolve, 80));
    new Function('location', ${JSON.stringify(source.replace('export {};', '')).replaceAll('<', '\\u003c')})({get href() {return route.href;}});
    (async () => { await wait(); ${exercise} })().catch(error => report({error:String(error)}));
    function report(value) { document.body.dataset.result = btoa(JSON.stringify(value)); }
  </script>`);
}

test('Crate.tf adds a series-specific comparison by Buy and Sell and safe desktop/mobile drop lookups without fetching', async () => {
  const data = await fixture(`const details = document.querySelector('details');
    details.open = true; await wait();
    const compare = document.querySelector('a[href*="5893%3B6%3Bc119"]');
    report({links:read(), placement:compare?.parentElement.previousElementSibling?.textContent.trim(),
      native:[...document.querySelectorAll('button,summary')].map(n=>n.textContent), requests});`);
  assert.deepEqual(data, {
    links: [['PriceDB', 'https://pricedb.io/search?q=Robin+Walkers'],
      ['PriceDB', 'https://pricedb.io/item/5978%3B6%3Bc151'],
      ['Compare on PriceDB', 'https://pricedb.io/item/5893%3B6%3Bc119'],
      ['PriceDB', 'https://pricedb.io/search?q=Robin+Walkers']],
    placement:'SellBuy', native:['Sell','Buy','Show possible contents'], requests:[],
  });
});

test('Crate.tf clears stale links and uses the new exact SKU after native navigation and panel replacement', async () => {
  assert.deepEqual(await fixture(`const first = read().find(([text]) => text.startsWith('Compare'))?.[1];
    go('/item/5978-6-c151'); await wait();
    const heading = document.querySelector('h1'); heading.textContent = 'Summer 2026 Cosmetic Case #151';
    await wait();
    const second = read().filter(([text]) => text.startsWith('Compare')).map(([,href]) => href);
    go('/item/not-a-sku'); await wait(); report({first,second,remaining:read()});`), {
    first:'https://pricedb.io/item/5893%3B6%3Bc119', second:['https://pricedb.io/item/5978%3B6%3Bc151'], remaining:[],
  });
});

test('Crate.tf does not modify pages when disabled or given an invalid route', async () => {
  for (const options of [{disabled:true}, {path:'/item/5893-6-c119-extra-token'}, {path:'/trade'}]) {
    assert.deepEqual(await fixture('report({links:read(),requests});', options), {links:[],requests:[]});
  }
});
