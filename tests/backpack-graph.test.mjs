import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runFixture } from './chromium-fixture.mjs';

async function fixture(route, feature, markup, exercise) {
  const scripts = await Promise.all(['runtime', feature].map(name =>
    readFile(new URL(`../utils/parity/backpack-tools-${name}.js`, import.meta.url), 'utf8')
      .catch(error => { if (error.code === 'ENOENT') return ''; throw error; })));
  const css = await readFile(new URL('../styles/backpack-navigation.css', import.meta.url), 'utf8')
    .catch(error => { if (error.code === 'ENOENT') return ''; throw error; });
  return runFixture(`<!doctype html><meta charset="utf-8"><style>${css}</style>${markup}
    <script>
    let pageUrl = new URL(${JSON.stringify(route)});
    const go = path => { pageUrl = new URL(path, pageUrl); dispatchEvent(new PopStateEvent('popstate')); };
    const siteLocation = { get href() { return pageUrl.href; } };
    for (const source of ${JSON.stringify(scripts.map(source => source.replace('export {};', ''))).replaceAll('<', '\\u003c')}) {
      new Function('location', source)(siteLocation);
    }
    const settle = () => new Promise(resolve => setTimeout(resolve, 150));
    const finish = result => { document.body.dataset.result = btoa(unescape(encodeURIComponent(JSON.stringify(result)))); };
    (async () => { ${exercise} })().catch(error => finish({error: String(error)}));
    </script>`);
}

test('Classic graph defaults open and carries its collapsed preference to a new Next document', async () => {
  const result = await fixture('https://backpack.tf/stats/Unusual/Test/Tradable/Craftable/13', 'graph', `
    <script>
      let persisted = {};
      window.browser = { storage: {local: {get: async () => persisted, set: async values => { persisted = values; }}} };
    </script>
    <div class="main-content"><a class="price-box" href="https://marketplace.tf/partneritem?sku=3000%3B5%3Bu13%3Buncraftable">Partner</a>
    <div id="native" class="guttered"><div class="stats-graph"></div></div></div>`, `
    await settle();
    const panel = document.querySelector('.pdb-backpack-graph');
    const toggle = panel?.querySelector('button');
    const frame = panel?.querySelector('iframe');
    const initial = [toggle?.getAttribute('aria-expanded'), frame?.src, Boolean(frame?.title)];
    toggle?.click();
    const collapsed = [toggle?.getAttribute('aria-expanded'), Boolean(panel?.querySelector('iframe'))];
    await settle();
    finish({before: panel?.nextElementSibling?.id, initial, collapsed, persisted});`);
  assert.equal(result.before, 'native');
  assert.deepEqual(result.initial, ['true', 'https://pricedb.io/api/graph/3000%3B5%3Bu13%3Buncraftable', true]);
  assert.deepEqual(result.collapsed, ['false', false]);
  assert.deepEqual(Object.values(result.persisted), [false]);

  const next = await fixture('https://next.backpack.tf/stats?item=Key', 'graph', `
    <script>
      let persisted = ${JSON.stringify(result.persisted)};
      window.browser = { storage: {local: {get: async () => persisted, set: async values => { persisted = values; }}} };
    </script>
    <main id="content"><a href="https://marketplace.tf/items/tf2/5021%3B6">Partner</a>
    <div><div class="card__header__title">Suggestions</div></div></main>`, `
    await settle();
    const panel = document.querySelector('.pdb-backpack-graph');
    const toggle = panel?.querySelector('button');
    const initial = [toggle?.getAttribute('aria-expanded'), Boolean(panel?.querySelector('iframe'))];
    toggle?.click(); await settle();
    finish({initial, expanded: toggle?.getAttribute('aria-expanded'), src: panel?.querySelector('iframe')?.src,
      count: panel?.querySelectorAll('iframe').length, persisted});`);
  assert.deepEqual(next, {initial: ['false', false], expanded: 'true', src: 'https://pricedb.io/api/graph/5021%3B6',
    count: 1, persisted: Object.fromEntries(Object.keys(result.persisted).map(key => [key, true]))});
});

test('Next graph handles late stats, route changes, and rejects foreign or ambiguous SKUs', async () => {
  const result = await fixture('https://next.backpack.tf/classifieds', 'graph', '<main id="content"></main>', `
    const panel = () => document.querySelector('.pdb-backpack-graph');
    go('/stats?item=Test');
    content.innerHTML = '<div id="suggestions"><div class="card__header__title"><span>Suggestions</span></div></div>' +
      '<a id="sku" href="https://marketplace.tf.evil.invalid/items/tf2/5021;6">Partner</a>';
    await settle(); const foreign = Boolean(panel());
    sku.href = 'https://marketplace.tf/items/tf2/5021%3B6?ref=native';
    await settle(); const before = panel()?.nextElementSibling?.id;
    const src = panel()?.querySelector('iframe')?.src;
    go('/stats?item=Different'); await settle(); const stale = Boolean(panel());
    sku.href = 'https://marketplace.tf/items/tf2/18;6';
    await settle(); const next = panel()?.querySelector('a')?.href;
    const duplicate = sku.cloneNode(); duplicate.href = 'https://marketplace.tf/items/tf2/19;6'; content.append(duplicate);
    await settle(); const ambiguous = Boolean(panel());
    duplicate.remove(); await settle();
    go('/classifieds'); await settle();
    finish({foreign, before, src, stale, next, ambiguous, exited: !panel()});`);
  assert.deepEqual(result, {foreign: false, before: 'suggestions',
    src: 'https://pricedb.io/api/graph/5021%3B6', stale: false,
    next: 'https://pricedb.io/api/graph/18%3B6', ambiguous: false, exited: true});
});
