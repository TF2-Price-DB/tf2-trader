import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runFixture } from './chromium-fixture.mjs';

const script = new URL('../utils/parity/killstreak.js', import.meta.url);
const base = 'https://backpack.tf/stats';

async function stats(path, item, checks, setup = '') {
  const source = await readFile(script, 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return '';
  });
  return runFixture(`<!doctype html><meta charset=utf-8><body><header class="stats-header">
    <div class="item" ${item}></div><div class="stats-header-controls"><button>Native</button></div>
    <div class="stats-breadcrumbs"><span>Unique</span><a href="/overview/Rocket%20Launcher">Rocket Launcher</a></div>
    </header><script>
    const route = new URL(${JSON.stringify(path)}, '${base}');
    ${setup}
    ((location) => { ${source.replace('export {};', '')}\n })(route);
    const pause = () => new Promise(resolve => setTimeout(resolve, 120));
    const nav = () => document.querySelector('.stats-header-controls nav');
    const links = () => Object.fromEntries(Array.from(nav()?.querySelectorAll('a') ?? [], a => [a.textContent.trim(), a.href]));
    const current = () => nav()?.querySelector('[aria-current="page"]')?.textContent ?? null;
    (async () => { await pause(); ${checks} })().then(result => { document.body.dataset.result = btoa(JSON.stringify(result)); });
    </script>`);
}

test('weapon links preserve exact variant and map stock or Australium defindex to its kit', async () => {
  assert.deepEqual(await stats('/stats/Strange/Professional%20Killstreak%20Australium%20Rocket%20Launcher/Tradable/Craftable',
    'data-base_name="Rocket Launcher" data-defindex="18" data-slot="primary" data-ks_tier="3" data-australium="1"', `
    return {links: links(), current: current(), native: document.querySelector('.stats-header-controls > button').textContent};
  `), {links: {
    'No Kit': `${base}/Strange/Australium%20Rocket%20Launcher/Tradable/Craftable`,
    Basic: `${base}/Strange/Killstreak%20Australium%20Rocket%20Launcher/Tradable/Craftable`,
    Specialized: `${base}/Strange/Specialized%20Killstreak%20Australium%20Rocket%20Launcher/Tradable/Craftable`,
    Professional: `${base}/Strange/Professional%20Killstreak%20Australium%20Rocket%20Launcher/Tradable/Craftable`,
    'Kit Stats': `${base}/Unique/Killstreak%20Kit/Tradable/Non-Craftable/3-205`,
  }, current: 'Professional', native: 'Native'});
});

test('kit offers tier and fabricator links, and only loads applicable variants on demand', async () => {
  assert.deepEqual(await stats('/stats/Unique/Killstreak%20Kit/Tradable/Non-Craftable/2-205',
    'data-base_name="Kit" data-ks_tier="2"', `
    const before = links();
    const active = current();
    const passiveRequests = requests.length;
    nav()?.querySelector('button')?.click();
    await pause();
    return {before, active, passiveRequests, requests, after: links(), injected: Boolean(document.querySelector('#hostile'))};
  `, `
    const requests = [];
    window.fetch = async url => {
      requests.push(String(url));
      return new Response(\
        '<div class="overview-quality-list">' +
        '<a href="/stats/Unique/Rocket%20Launcher/Tradable/Craftable">Unique</a>' +
        '<a href="/stats/Strange/Australium%20Rocket%20Launcher/Tradable/Craftable">Strange Australium</a>' +
        '<a href="/stats/Normal/Rocket%20Launcher/Non-Tradable/Non-Craftable">Stock</a>' +
        '<a href="/stats/Unique/Shotgun/Tradable/Craftable">Other weapon</a>' +
        '<a href="https://example.com/stats/Unique/Rocket%20Launcher/Tradable/Craftable">Foreign</a>' +
        '<img id="hostile" src="https://example.com/pixel"></div>');
    };
  `), {
    before: {
      Basic: `${base}/Unique/Killstreak%20Kit/Tradable/Non-Craftable/1-205`,
      Specialized: `${base}/Unique/Killstreak%20Kit/Tradable/Non-Craftable/2-205`,
      Professional: `${base}/Unique/Killstreak%20Kit/Tradable/Non-Craftable/3-205`,
      'Fabricator Stats': `${base}/Unique/Fabricator/Tradable/Craftable/6523-6-205`,
    }, active: 'Specialized', passiveRequests: 0, requests: ['https://backpack.tf/overview/Rocket%20Launcher'],
    after: {
      Basic: `${base}/Unique/Killstreak%20Kit/Tradable/Non-Craftable/1-205`,
      Specialized: `${base}/Unique/Killstreak%20Kit/Tradable/Non-Craftable/2-205`,
      Professional: `${base}/Unique/Killstreak%20Kit/Tradable/Non-Craftable/3-205`,
      'Fabricator Stats': `${base}/Unique/Fabricator/Tradable/Craftable/6523-6-205`,
      Unique: `${base}/Unique/Specialized%20Killstreak%20Rocket%20Launcher/Tradable/Craftable`,
      'Strange Australium': `${base}/Strange/Specialized%20Killstreak%20Australium%20Rocket%20Launcher/Tradable/Craftable`,
    }, injected: false,
  });
});

test('fabricator links to its resulting kit and clears stale navigation on an invalid SPA route', async () => {
  assert.deepEqual(await stats('/stats/Unique/Fabricator/Tradable/Craftable/6526-6-205',
    'data-base_name="Fabricator" data-ks_tier="3"', `
    const before = links();
    const active = current();
    route.pathname = '/stats/Unique/Fabricator/Tradable/Craftable/9999-6-205';
    dispatchEvent(new PopStateEvent('popstate'));
    await pause();
    return {before, active, after: links()};
  `), {before: {
    Specialized: `${base}/Unique/Fabricator/Tradable/Craftable/6523-6-205`,
    Professional: `${base}/Unique/Fabricator/Tradable/Craftable/6526-6-205`,
    'Kit Stats': `${base}/Unique/Killstreak%20Kit/Tradable/Non-Craftable/3-205`,
  }, active: 'Professional', after: {}});
});

test('unknown Festive mapping and unsupported decorated stats do not produce guessed destinations', async () => {
  assert.deepEqual(await stats('/stats/Unique/Killstreak%20Festive%20Unknown/Tradable/Craftable',
    'data-base_name="Festive Unknown" data-slot="secondary" data-defindex="99999" data-ks_tier="1"', `
    const unknownKit = links()['Kit Stats'] ?? null;
    route.pathname = '/stats/Decorated%20Weapon/Some%20Skin%20%7C%20Rocket%20Launcher%20(Field-Tested)/Tradable/Craftable';
    document.querySelector('.item').dataset.base_name = 'Rocket Launcher';
    document.querySelector('.item').dataset.ks_tier = '0';
    await pause();
    return {unknownKit, decorated: links()};
  `), {unknownKit: null, decorated: {}});
});
