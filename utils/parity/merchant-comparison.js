import { merchantIconPaths } from "./merchant-icon-paths.js";
import { siteIcons } from "../site-icons.js";
import { crateItemURL } from "./crate-referral.js";
(async () => {
  'use strict';
  function parseURL(value, base) {
    if (!value) return null;
    try { return new URL(value, base); } catch { return null; }
  }
  if (globalThis.PriceDBPreferences && !await globalThis.PriceDBPreferences('merchants')) return;
  const steam = 'https://steamcommunity.com';
  const isNextInventory = url => url.origin === 'https://next.backpack.tf' && /^\/(?:id|profiles)\/[^/]+(?:\/inventory)?\/?$/.test(url.pathname);
  const classic = location.origin === 'https://backpack.tf' && /^\/(?:id|profiles)\/[^/]+\/?$/.test(location.pathname);
  const backpack = location.origin === 'https://backpack.tf' || location.origin === 'https://next.backpack.tf';
  const scrap = location.origin === 'https://scrap.tf';
  const marketplace = location.origin === 'https://marketplace.tf';
  if (location.origin !== steam && !backpack && !scrap && !marketplace) return;

  // Source: https://pricedb.io/item/<SKU>. Match the Steam link's exact listing name;
  // keep each merchant's observed path, since even the same item can use different slugs.
  const items = [
    ['Mayflower Cosmetic Case #102', { mannco: 'mayflower-cosmetic-case', skinport: 'mayflower-cosmetic-case', merchant: 'mayflower-cosmetic-case-series-102', tradeit: true }, '5849;6;c102'],
    ["Strange Herald's Helm", { mannco: 'strange-heralds-helm', skinport: 'strange-herald-s-helm' }, '30769;11'],
    ['Strasbourg Scholar', { mannco: 'strasbourg-scholar', skinport: 'strasbourg-scholar', merchant: 'strasbourg-scholar' }, '31427;6'],
    ['Mann Co. Supply Crate Key', { mannco: 'mann-co-supply-crate-key', skinport: 'mann-co-supply-crate-key', rustskins: 'mann-co-supply-crate-key', merchant: 'mann-co-supply-crate-key', tradeit: true }, '5021;6'],
    ['Tour of Duty Ticket', { mannco: 'tour-of-duty-ticket', skinport: 'tour-of-duty-ticket', rustskins: 'tour-of-duty-ticket', tradeit: true }, '725;6'],
    ['Refined Metal', { mannco: 'refined-metal', skinport: 'refined-metal', merchant: 'refined-metal', tradeit: true }, '5002;6'],
    ['Backpack Expander', { mannco: 'backpack-expander', skinport: 'backpack-expander', merchant: 'backpack-expander', tradeit: true }, '5050;6'],
    ['Description Tag', { mannco: 'description-tag', skinport: 'description-tag', merchant: 'description-tag', tradeit: true }, '5044;6'],
    ['Name Tag', { mannco: 'name-tag', skinport: 'name-tag', merchant: 'name-tag', tradeit: true }, '5020;6'],
    ['Strange Rocket Launcher', { mannco: 'strange-rocket-launcher', skinport: 'strange-rocket-launcher', tradeit: true }, '205;11'],
    ["Operator's Overalls", { mannco: 'operators-overalls', skinport: 'operator-s-overalls', merchant: 'operators-overalls', tradeit: true }, '5060;6'],
    ['Color No. 216-190-216', { mannco: 'color-no-216-190-216', skinport: 'color-no-216-190-216', merchant: 'color-no-216-190-216' }, '5030;6'],
    ['Mann Co. Orange', { mannco: 'mann-co-orange', skinport: 'mann-co-orange', merchant: 'mann-co-orange', tradeit: true }, '5032;6'],
    ['Aged Moustache Grey', { mannco: 'aged-moustache-grey', skinport: 'aged-moustache-grey', merchant: 'aged-moustache-grey', tradeit: true }, '5038;6'],
    ['Pink as Hell', { mannco: 'pink-as-hell', skinport: 'pink-as-hell', tradeit: true }, '5051;6'],
    ['A Color Similar to Slate', { mannco: 'a-color-similar-to-slate', skinport: 'a-color-similar-to-slate', tradeit: true }, '5052;6'],
    ['Drably Olive', { mannco: 'drably-olive', skinport: 'drably-olive', merchant: 'drably-olive', tradeit: true }, '5053;6'],
    ['The Bitter Taste of Defeat and Lime', { mannco: 'the-bitter-taste-of-defeat-and-lime', skinport: 'the-bitter-taste-of-defeat-and-lime', tradeit: true }, '5054;6'],
    ['Dark Salmon Injustice', { mannco: 'dark-salmon-injustice', skinport: 'dark-salmon-injustice', merchant: 'dark-salmon-injustice', tradeit: true }, '5056;6'],
    ['Waterlogged Lab Coat', { mannco: 'waterlogged-lab-coat', skinport: 'waterlogged-lab-coat', merchant: 'waterlogged-lab-coat', tradeit: true }, '5061;6'],
    ['Balaclavas Are Forever', { mannco: 'balaclavas-are-forever', skinport: 'balaclavas-are-forever', merchant: 'balaclavas-are-forever', tradeit: true }, '5062;6'],
    ['An Air of Debonair', { mannco: 'an-air-of-debonair', skinport: 'an-air-of-debonair', tradeit: true }, '5063;6'],
    ['The Value of Teamwork', { mannco: 'the-value-of-teamwork', skinport: 'the-value-of-teamwork', merchant: 'the-value-of-teamwork', tradeit: true }, '5064;6'],
    ['Cream Spirit', { mannco: 'cream-spirit', skinport: 'cream-spirit', merchant: 'cream-spirit', tradeit: true }, '5065;6'],
    ['After Eight', { mannco: 'after-eight', skinport: 'after-eight', tradeit: true }, '5077;6'],
    ['Strange Count Transfer Tool', { mannco: 'strange-count-transfer-tool', skinport: 'strange-count-transfer-tool', merchant: 'strange-count-transfer-tool', tradeit: true }, '5818;6'],
    ['Strangifier', { mannco: 'strangifier', skinport: 'strangifier' }, '5661;6'],
  ];
  const catalog = new Map(items);
  const skuByName = new Map(items.map(([name, , sku]) => [name, sku]));
  const namesBySku = new Map(items.map(([name, , sku]) => [sku, name]));
  const wears = ['Factory New', 'Minimal Wear', 'Field-Tested', 'Well-Worn', 'Battle Scarred'];
  const skuPattern = /^\d{1,8};\d{1,2}(?:;[a-z0-9-]+){0,12}$/;
  const crateName = name => /\b(?:crate|case)(?: #\d+)?$/i.test(name);
  const numberedSeries = name => / #([1-9]\d{0,7})$/.exec(name)?.[1];
  const selector = '#largeiteminfo .market_listing_item_name, h1, h2, [role="heading"]';
  let observer, control, pending, marketHeading, companion, currentName, currentPath;

  function listingName(path = location.pathname) {
    const match = /^\/market\/listings\/440\/([^/]+)\/?$/.exec(path);
    if (!match) return;
    try { return decodeURIComponent(match[1]); } catch { return undefined; }
  }

  const marks = new Map([['Crate.tf', 'CT'], ['Mannco Store', 'MC'], ['Skinport', 'SP'], ['Rustskins', 'RS'], ['Merchant.tf', 'MT'], ['Search Tradeit (not an exact match)', 'T↗']]);

  function steamName(url) {
    return url?.origin === steam && !url.username && !url.password ? listingName(url.pathname) : undefined;
  }

  const brandIcons = new Map([["MC", "iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAYAAADgdz34AAAEtklEQVRIx5WUW2xUVRSGv3+fM1NKlUIvlApCoGDoA9haSSwYNcTGEH0QNLEGNd4vL8YHL/FVE30xmuiDSky8RGNCYuItUeiDgWDVljuFYNpSIBGn9DJop3Omc+bs5UNbGI1CXcneOVnZa/3n/9dF/Ie1tnQAaOYYYIcOd836AdysH+DQ4a5/zaOW629HUrOZbQSumgkoAgVgvRnXSJwDfpR0AFhpZpvNWC3xB9AraY+ZDUqyfwKptaWjGfjAe99uZrNuMzNSqVCpVEpxHBPHpSgI3ID3vtE5V1dRUUGSJBSLxZKkY865V83sK0m+HCQEbkiSZP2GDS1qb78R50T/wJBGR8bZsmUzixvqGB0dp6trb+WP+3rWNTWt4O67t9DUtILJyTzd3fvD3bv3tObz0RvOuRFgXzmDEEgniQ/WrVvLI4/eh3OOkZExnERtXc3Fh+3tbXzzdRftG9tobl6DJABuvW0jjY0N7Njx6Srv/YOSfmpt6UhmWTjAJPAX5YHa2hryUYG+vpPk8xEAixfX8ehjndTX13L06Amy2QsAVFSkufOu27lm6RKSxLcB9eUM3L9VfmjoDC88/wpPP/USO3d+Q5IkAExM5Hj9tbd56skXeevNHUxO5gGorr6a+roavPfVkhZdEWBw8Az9/UNksxf4+af9RFEBgGz2An19v5LLTdLTc5jx8WkWQgRhMNvW7ooAZobkkBzeG7PqmTck4dx0mPe+LOjibeW5QuZguvihKz1Km9lSYKC1paP4nwzmauVw8h4lpUaS5F3MPgY2Y6ZwWhJwZX8n6VK0LmUq9wsj8sbB3BTHsxGZdW04q0zZ7+eaGBluUim+Dml7COCcyGTO09t7hCBwDA6eATOcExN/5jh44BjzqyoZzowQF2MEROkK3h6d5OTECH8WPL79NoK2W/Ajo+jj92BooJEgWKbWlo6bzeyTVCpcmU6nASglCcWpYsHM8kEQLKqYVyEB3swKUQFLvFJb74RtWyERdn4cn53AL6yDs2fho/dQPrcH5zpDM/tF0svFYnzH1FRx3owUiaRDkgaSJLkjN5GrBlKSmiWtVhhUumVLURjgvccfPIDt2gXzq8AMRbkY6TMgE0qKgZ3Oua/Kij67URNJ3wVBUIPZc5i/xUpJGid85jzBzAy4TTdjDUvh6BHsQA8YDqd6zNxl+o5Lu99sO2bvW31Dla5dDqf6wUF4/32o5QYsmEdSMqxo2Inj8PmHKDt2Euc6g8sBNC5pAkhj9oSl05vofIhg2z0oFNbTiz9+Ajt9GuRgUS2mAKttgPExdLq/Eud65zIHBpQww8URAVOoMEmw6SbCe7fC8Hn8t1/D2OjMhhUsWAi4FGaVc5nkGOd+oBQ/YF9+UVP6eR8UItLPPA7LV6C2DfhcAV9dO71SkhI6dxbM51A4elmJMplTszINSZqwKFpmmeEazZ8fuLVr0IIFWNXVULUAM2GTEereC917UFI6gvSO5sBguthmAdJygxdl9jCVlfPc6lWwpBFcCh9F8Ntv2JkhFMfDOPcs0s45Afyto6DazO7HrBPv1wALgQCIBWMEwTGkHcD3M77/ZzNsQKoD1gPXAikgAk4BfchNYJ5Dh7v4C1UyKydhFTdNAAAAAElFTkSuQmCC"], ["SP", "iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAYAAADgdz34AAAE+klEQVRIx7WVaWyVVRCGn/Mt92vv2u220Dbl0tKNtEqhgAQhLtVYoyYCYjQgqJHqP41BjRERjRqQmMgPQzAmxohGDe5aqAsUpUFpEERoxIW2SoXcIr177/J94w9btIhBjU5ykvNjzrwzc955B/5nU+dzyLS7x68WkANsV2fyvwH4Q3CAhWOnC/gSyP4dIO28HiK6wEKBACLLENmGyFrl2OWpawqQy/8lwM+LKkEEoEqJ87ju2JsUUuEovdLWjPtspT+rR6MNiTY38k9bJO3g2CZAqSj1ZMLyrzgWrNePll3IiUAFWc1kci4qDW521F61ZK237sIjQBxAqYkhjXMC5HQ0O1ucyvc/1je5ZXlX0w36ocrZxPILyImiwWcwr65EVfuNK92W2QT0Ai8DnSIS/yPInyqQyxVExTpVMfmhXY3XrX53xjIr7JuMEkEcmxojzd2zplAdDJz9NAJsBZ4Ajo9XM+EPZC7snLuEcGVl23szlq16dc6d1rBvEpo4KIS8dJxFoQDVQf9ZPBAcxwmIyCpgPTDpTIsy7e4CIAbYP/hDXLr7de9Ll92zsqtpSWnS5UVzHFCKbCZDs5mmdUrZhMLD4TBdH33M4OAgs1tbjQUXz19qWdYAsE5EMtpYSfcDZXvrrmDz1Y9M6264Zm40vwiFnGGIJCLMLPXizc+bkL0jwmd79rDlued44MEH6dyxwwRWAheN09QB1iCy8ebdzwS3Ny9tOemvKAVBiaCUwhFBj48wtWhiawD6+/vp7e1Fz3eTDTXzXncPkUikHLgJsDTgFWAIuDESCHY4Sr9UlGYpERhng+OQiY2gnYPUiUSSVCqFnufBN3024cQo8VgM4BJgmgbsFdiokGTazFtRmByej1K/Bx9jQzSVZs/ho+RsewJAQ309jY2NpEeGGdq2mSJnFLfHQyaTqRSRVn1NrSlAViHXJjVX+ZuBOUbEU5LvMnS0sZQ1TcO2bQ7s30+eoREqK8EyDZRSeL1epoZCxGIxKkpLuOO2W0lnMuzc1a3X19UNGGPD0Cao6kAmtvfwN4P7j59Uq4IlBWZhoR+3Jx+XaaAHSokXVPLoy528s7uXluoqggEv5SWFzLuggaef2oBt2/h8Po5++y0ej1tXSoWMsWmehlJJS3IvRB39E3U6PK8/Eps5oGuYhoFu6GhKodk5MnYBpw4O0LdvPyPKIpqDh5e1c+/y68/IxLSaGqqnTkXXdbcB2MAuoNdBvTK09f5kx+Jbtm7Pm940SJErbWcgDaaT47Z4D632ECHtF2qMMO+4pvNoromy4sIJGqRpGpqmAUT1NbUmQB/wpSiVPVRbyeLUgQGXODO/N4PVp3UPKIWRjtMxvIPbswcJ5U7hc9K876rj02whrlySuqoKgkUFiOOglLKBLPCaMbY0nN+16Bi9hc1Dd8U/3VSbC7ds8LcV77OmkHGEnrSfG/MM8pXDh1oVL3rmknJ72NZziAUzGiWeSqVqqyqkOOD7AkgAH+hn83rdMdhcFcHCDtfmwrWzsj8mDpoVn/9oFjuDiawnPTqqH6RErQ9cqb73hgTTlbHFGf7uyNfdgz+d2Hj1gtlvuPOs54G3gO/OuQ/S7W4EpXRxig17lI2+tsTq4NJyTv/cbIX7Q8pbVDRaWm2g63EFx8XO9dHX8w09WyO/re70X8v1eW3fKSi24O2vUJ91Q3ERsqXjH4f5z+xXi2b73UOGz7kAAAAASUVORK5CYII="], ["T↗", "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"]]);

  const officialIcons = { CT: siteIcons.crate, RS: siteIcons.rustskins, MT: siteIcons.merchant, PDB: siteIcons.priceDB };

  const shortNames = { MC: 'Mannco', SP: 'Skinport', RS: 'RustSk', MT: 'Merchant', 'T↗': 'Tradeit', CT: 'Crate.tf', PDB: 'PriceDB' };

  function link(label, url, sponsored = true, mark = marks.get(label)) {
    const node = document.createElement('a');
    node.className = 'pdb-merchant-icon';
    node.dataset.merchant = mark;
    node.setAttribute('aria-label', label);
    node.title = label;
    const src = officialIcons[mark] ?? (brandIcons.has(mark) && `data:image/png;base64,${brandIcons.get(mark)}`);
    if (backpack && merchantIconPaths[mark]) {
      const ns = 'http://www.w3.org/2000/svg';
      const icon = document.createElementNS(ns, 'svg');
      icon.setAttribute('viewBox', '0 0 18 18');
      icon.setAttribute('aria-hidden', 'true');
      for (const [fill, opacity, d] of merchantIconPaths[mark]) {
        const path = document.createElementNS(ns, 'path');
        path.setAttribute('fill', fill);
        if (opacity !== 1) path.setAttribute('fill-opacity', opacity);
        path.setAttribute('d', d);
        icon.append(path);
      }
      node.append(icon, shortNames[mark]);
    } else if (src) {
      const image = document.createElement('img');
      image.alt = '';
      image.width = image.height = 18;
      image.src = src;
      image.onerror = () => { node.textContent = mark; };
      node.append(image);
    } else node.textContent = mark;
    node.href = url;
    node.target = '_blank';
    node.rel = sponsored ? 'noopener noreferrer sponsored' : 'noopener noreferrer';
    return node;
  }

  function comparison(name) {
    const { mannco, skinport, rustskins, merchant } = catalog.get(name) ?? { tradeit: true };
    const listing = document.createElement('div');
    listing.className = backpack ? 'pdb-merchant-links pdb-merchant-backpack' : 'pdb-merchant-links';
    listing.setAttribute('role', 'group');
    listing.setAttribute('aria-label', 'PriceDB merchant links');
    const notice = document.createElement('span');
    notice.className = 'pdb-merchant-disclosure';
    notice.textContent = 'PriceDB affiliate links; PriceDB may earn a commission.';
    const direct = document.createElement('span');
    direct.className = 'pdb-merchant-direct';
    for (const [label, url] of [
      ...(mannco ? [['Mannco Store', `https://mannco.store/item/440-${mannco}?r=pdb`]] : []),
      ...(skinport ? [['Skinport', `https://skinport.com/tf2/item/${skinport}?r=pricedb`]] : []),
      ...(rustskins ? [['Rustskins', `https://rustskins.com/tf2/item/${rustskins}?r=pricedb`]] : []),
      ...(merchant ? [['Merchant.tf', `https://merchant.tf/trade/${merchant}?ref=pricedb`]] : []),
    ]) {
      direct.append(link(label, url));
    }
    listing.title = notice.textContent;
    listing.append(notice, direct);
    if (name) addTradeit(listing, name);
    return listing;
  }

  function addTradeit(listing, name) {
    const search = new URL('https://tradeit.gg/tf2/store');
    search.searchParams.set('search', name);
    search.searchParams.set('aff', 'pdb');
    const anchor = link('Search Tradeit (not an exact match)', search);
    const action = listing.querySelector('button');
    if (action) action.before(anchor); else listing.append(anchor);
  }

  const stores = new Map([
    ['https://mannco.store', ['Mannco Store', /^\/item\/440-[a-z0-9-]+$/, 'r', 'pdb']],
    ['https://skinport.com', ['Skinport', /^\/tf2\/item\/[a-z0-9+-]+$/, 'r', 'pricedb']],
    ['https://rustskins.com', ['Rustskins', /^\/tf2\/item\/[a-z0-9-]+$/, 'r', 'pricedb']],
    ['https://merchant.tf', ['Merchant.tf', /^\/trade\/[a-z0-9-]+$/, 'ref', 'pricedb']],
  ]);

  async function read(url, contentType, limit, signal) {
    const response = await fetch(url, {credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', signal});
    if (!response.ok || !response.body || response.headers.get('Content-Type')?.split(';')[0].trim() !== contentType) throw new Error();
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let size = 0, text = '';
    try {
      while (true) {
        const {done, value} = await reader.read();
        if (done) return text + decoder.decode();
        size += value.byteLength;
        if (size > limit) throw new Error();
        text += decoder.decode(value, {stream: true});
      }
    } finally { void reader.cancel().catch(() => {}); }
  }

  const resolved = new Map();
  let scheduled;

  async function discover(name, sku, signal, useSkuService, requiredModifiers) {
    if (useSkuService) {
      const kind = sku ? 'sku' : 'name';
      const lookup = `https://sku.pricedb.io/api/${kind}/${encodeURIComponent(sku ?? name)}`;
      let result;
      try { result = JSON.parse(await read(lookup, 'application/json', 65536, signal)); }
      catch (error) {
        const series = !sku && requiredModifiers?.find(value => /^c[1-9]\d*$/.test(value));
        if (!series || signal.aborted) throw error;
        const query = name.replace(/ #\d+$/, '');
        const search = new URL('https://pricedb.io/api/search');
        search.searchParams.set('q', query);
        const {success, data} = JSON.parse(await read(search, 'application/json', 65536, signal));
        if (!success || data?.hasMore !== false || !Array.isArray(data.results)) return;
        const matches = data.results.filter(item => item?.name === name && skuPattern.test(item.sku) && item.sku.split(';').includes(series));
        if (matches.length !== 1) return;
        result = JSON.parse(await read(`https://sku.pricedb.io/api/sku/${encodeURIComponent(matches[0].sku)}`, 'application/json', 65536, signal));
        if (result?.data?.sku !== matches[0].sku) return;
      }
      const {success, data} = result;
      if (!success || typeof data?.sku !== 'string' || !skuPattern.test(data.sku) ||
        typeof data.name !== 'string' || !data.name || data.name.length > 200 ||
        (sku && sku !== data.sku) || (name && name !== data.name)) return;
      ({name, sku} = data);
    } else if (!sku) {
      const search = new URL('https://pricedb.io/api/search');
      search.searchParams.set('q', name);
      const {success, data} = JSON.parse(await read(search, 'application/json', 65536, signal));
      if (!success || data?.hasMore !== false || !Array.isArray(data.results)) return;
      const matches = data.results.filter(item => item?.name === name);
      if (matches.length !== 1 || !skuPattern.test(matches[0].sku)) return;
      sku = matches[0].sku;
    }
    if (requiredModifiers?.some(modifier => !sku.split(';').includes(modifier))) return;
    const url = `https://pricedb.io/item/${encodeURIComponent(sku)}`;
    const crate = crateItemURL(sku) && name ? { name, sku, destinations: [] } : undefined;
    const template = document.createElement('template');
    try { template.innerHTML = await read(url, 'text/html', 512 * 1024, signal); }
    catch { return crate; }
    const links = Array.from(template.content.querySelectorAll('a[href]'), a => parseURL(a.getAttribute('href'))).filter(Boolean);
    const steamNames = new Set(links.map(steamName).filter(Boolean));
    if (!useSkuService && (steamNames.size !== 1 || (name && !steamNames.has(name)))) return crate;
    if (useSkuService || !name) {
      const canonical = template.content.querySelectorAll('link[rel="canonical"][href]');
      const identity = canonical.length === 1 && parseURL(canonical[0].getAttribute('href'));
      if (identity?.origin !== 'https://pricedb.io' || identity.username || identity.password ||
        decodeURIComponent(identity.pathname) !== `/item/${sku}`) return crate;
      name ??= steamNames.values().next().value;
      if (!name || name.length > 200) return;
    }
    const destinations = Array.from(stores, ([origin, [label, path, field, tag]]) => {
      const candidates = links.filter(link => link.origin === origin && path.test(link.pathname) && !link.username && !link.password);
      const exact = new Set(candidates.map(link => {
        link.searchParams.set(field, tag);
        return link.href;
      }));
      return exact.size === 1 ? [label, exact.values().next().value] : null;
    }).filter(Boolean);
    return { name, sku, destinations };
  }

  function mount(name, anchor, valid, after = true, sku, surface, requiredModifiers, before) {
    const bar = comparison(name);
    const direct = bar.querySelector('.pdb-merchant-direct');
    const addCrate = exact => {
      const url = crateItemURL(exact);
      if (url && !direct.querySelector('[data-merchant="CT"]')) direct.append(link('Crate.tf (affiliate link)', url, true, 'CT'));
    };
    const candidate = sku ?? skuByName.get(name);
    addCrate(candidate && !requiredModifiers?.some(modifier => !candidate.split(';').includes(modifier)) ? candidate : undefined);
    if (surface === 'inventory') bar.classList.add('pdb-merchant-inventory');
    if (surface === 'stats') bar.classList.add('pdb-merchant-stats');
    const external = surface === 'scrap' || surface === 'marketplace';
    if (external) bar.classList.add('pdb-merchant-host', `pdb-merchant-${surface}-links`);
    if (surface === 'market') bar.classList.add('pdb-merchant-steam-market');
    const fallback = link('View on PriceDB', 'https://pricedb.io/', false, 'PDB');
    fallback.classList.add('pdb-merchant-fallback');
    function priceLink(exact) {
      fallback.title = exact ? 'View on PriceDB' : 'Search PriceDB';
      fallback.setAttribute('aria-label', fallback.title);
      fallback.href = exact ? `https://pricedb.io/item/${encodeURIComponent(exact)}`
        : `https://pricedb.io/search?${new URLSearchParams({q: name})}`;
    }
    priceLink(sku ?? skuByName.get(name));
    bar.append(fallback);
    if (!catalog.has(name)) {
      const action = document.createElement('button');
      action.type = 'button';
      action.className = 'pdb-merchant-action';
      action.textContent = 'Find exact merchant links';
      const status = document.createElement('span');
      status.setAttribute('role', 'status');
      bar.append(action, status);
      const key = sku ? `sku:${sku}` : `name:${name}:${requiredModifiers?.join(';') ?? ''}`;
      const apply = result => {
        direct.append(...result.destinations.map(([label, url]) => link(label, url)));
        addCrate(result.sku);
        priceLink(result.sku);
        if (!name) addTradeit(bar, result.name);
        if (external && document.activeElement === action) (bar.querySelector('.pdb-merchant-icon') ?? fallback).focus();
        action.hidden = true;
        status.textContent = direct.childElementCount ? '' : 'No verified direct links found.';
      };
      const marketCrate = location.origin === steam && !sku && crateName(name);
      async function resolve() {
        clearTimeout(scheduled);
        if (pending || !bar.isConnected || !valid()) return;
        if (surface && resolved.has(key)) { apply(resolved.get(key)); return; }
        const controller = new AbortController();
        pending = controller;
        if (external) action.setAttribute('aria-disabled', 'true');
        else action.disabled = true;
        status.textContent = 'Checking PriceDB…';
        const timeout = setTimeout(() => controller.abort(), 7000);
        let result;
        try { result = await discover(name, sku, controller.signal, marketCrate || Boolean(surface && surface !== 'market'), requiredModifiers); } catch { /* No exact link is safer than a guess. */ }
        finally { clearTimeout(timeout); }
        if (pending !== controller) return;
        pending = undefined;
        if (!bar.isConnected || !valid()) return;
        if (!controller.signal.aborted && result) {
          if (surface) {
            if (resolved.size >= 64) resolved.delete(resolved.keys().next().value);
            resolved.set(key, result);
          }
          apply(result);
        } else {
          status.textContent = 'No verified direct links found.';
          action.removeAttribute('aria-disabled');
          action.disabled = false;
        }
      }
      action.addEventListener('click', event => {
        if (event.isTrusted || document.location.protocol === 'file:') void resolve();
      });
      if (marketCrate || (surface && surface !== 'scrap')) scheduled = setTimeout(resolve, 300);
    }
    if (before?.parentElement === anchor) anchor.insertBefore(bar, before);
    else if (after) anchor.after(bar); else anchor.append(bar);
    return bar;
  }

  function marketplaceSku() {
    const match = /^\/items\/tf2\/([^/]+)\/?$/.exec(location.pathname);
    if (!match) return;
    try {
      const sku = decodeURIComponent(match[1]);
      if (skuPattern.test(sku)) return sku;
    } catch { /* Invalid URL encoding. */ }
  }

  function marketplaceItem() {
    const nativeAnchor = () => document.querySelector('a#btnBackpackTFStats') ?? document.getElementById('itemSalesGraphContainer');
    let sku, anchor, action, queued;
    const resize = new ResizeObserver(size);
    function size() {
      const height = action?.getBoundingClientRect().height;
      if (height > 0) control?.style.setProperty('--pdb-marketplace-action-height', `${height}px`);
    }
    function sync() {
      const nextSku = marketplaceSku();
      const nextAnchor = nextSku && nativeAnchor();
      const nextAction = nextAnchor?.id === 'btnBackpackTFStats' &&
        ([...nextAnchor.parentElement.children].find(node => node.matches('a, button, [role="button"]') &&
          /^Watch Item$/i.test(node.textContent.trim())) ?? nextAnchor);
      if (sku === nextSku && anchor === nextAnchor && action === nextAction && control?.isConnected) return;
      resize.disconnect();
      clearMarket();
      sku = nextSku;
      anchor = nextAnchor;
      action = nextAction;
      if (!anchor) return;
      const valid = () => marketplaceSku() === nextSku && nativeAnchor() === nextAnchor;
      control = mount(namesBySku.get(sku), anchor, valid, true, sku, 'marketplace');
      if (action) {
        action.before(control);
        control.classList.add('pdb-merchant-marketplace-actions');
        size();
        resize.observe(action);
      } else anchor.before(control);
    }
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      setTimeout(() => { queued = false; sync(); }, 0);
    }).observe(document.body, {subtree: true, childList: true, attributeFilter: ['id']});
    window.addEventListener('popstate', sync);
    window.navigation?.addEventListener('currententrychange', sync);
    sync();
  }

  const scrapTiles = '.item.hoverable';
  function scrapSku(tile) {
    if (!tile?.isConnected || !tile.matches(scrapTiles)) return;
    const {sku, defindex, title, itemGroupHash, content, effectId} = tile.dataset;
    if (sku !== undefined) return skuPattern.test(sku) ? sku : undefined;
    if (!/^\d{1,8}$/.test(defindex ?? '') || effectId || tile.classList.contains('uncraft') ||
        /\b(?:effect|painted|killstreak|war paint|wear|festivi[sz]ed|australium)\b/i.test(content ?? '')) return;
    const group = /^it-(\d+)-0-(\d{1,2})---craft-1$/.exec(itemGroupHash ?? '');
    const qualities = [...tile.classList].filter(name => /^quality\d{1,2}$/.test(name)).map(name => name.slice(7));
    if (qualities.length > 1 || (itemGroupHash && (!group || group[1] !== defindex || (qualities.length && group[2] !== qualities[0])))) return;
    const exact = `${defindex};${group?.[2] ?? qualities[0]}`;
    // Without an explicit SKU, only infer a plain, unambiguous catalog item.
    if (namesBySku.has(exact) && namesBySku.get(exact) === title?.trim()) return exact;
  }

  function scrapInventory() {
    const runtime = globalThis.PriceDBBackpackTools;
    if (!runtime || !HTMLElement.prototype.showPopover) return;
    const addedTabStops = new WeakSet();
    const nativeFocus = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex^="-"])';
    let tile, popup, sku, trigger, dismissed, pointerInside, closeTimer;
    const resize = new ResizeObserver(position);

    function close() {
      clearTimeout(closeTimer);
      clearMarket();
      resize.disconnect();
      popup?.remove();
      tile = popup = sku = trigger = pointerInside = undefined;
    }
    const inside = target => target instanceof Node && (tile?.contains(target) || popup?.contains(target));
    function leave() {
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => {
        if (!pointerInside && !inside(document.activeElement)) close();
      }, 200);
    }
    function position() {
      if (!popup) return;
      if (!popup.isConnected || scrapSku(tile) !== sku) { close(); return; }
      const rect = tile.getBoundingClientRect();
      const {width, height} = popup.getBoundingClientRect();
      const above = rect.bottom + height > innerHeight - 8 && rect.top > innerHeight - rect.bottom;
      const middle = (rect.left + rect.right) / 2;
      const left = Math.max(8, Math.min(middle - width / 2, innerWidth - width - 8));
      const top = Math.max(8, Math.min(above ? rect.top - height : rect.bottom, innerHeight - height - 8));
      popup.style.left = `${left}px`;
      popup.style.top = `${top}px`;
      popup.style.setProperty('--pdb-merchant-arrow', `${Math.max(12, Math.min(middle - left, width - 12))}px`);
      popup.classList.toggle('pdb-merchant-above', above);
    }
    function open(next, source) {
      const exact = scrapSku(next);
      if (!exact || next === dismissed) return;
      if (next === tile && sku === exact && popup?.isConnected) {
        if (source) trigger = source;
        return;
      }
      close();
      tile = next;
      sku = exact;
      trigger = source;
      const panel = document.createElement('div');
      popup = panel;
      panel.className = 'pdb-merchant-scrap';
      panel.setAttribute('popover', 'manual');
      const heading = document.createElement('strong');
      heading.textContent = 'Compare on PriceDB';
      panel.append(heading);
      tile.after(panel);
      control = mount(namesBySku.get(exact), panel, () => panel.isConnected && scrapSku(next) === exact, false, exact, 'scrap');
      panel.showPopover();
      position();
      resize.observe(panel);
    }

    runtime.watch(document.body, scrapTiles, item => {
      const exact = scrapSku(item);
      if (item === tile && exact !== sku) close();
      if (addedTabStops.has(item) && item.getAttribute('tabindex') !== '0') addedTabStops.delete(item);
      if (exact && !item.hasAttribute('tabindex') && !item.matches(nativeFocus) && !item.querySelector(nativeFocus)) {
        item.tabIndex = 0;
        addedTabStops.add(item);
      } else if (!exact && addedTabStops.has(item)) {
        addedTabStops.delete(item);
        item.removeAttribute('tabindex');
      }
    }, ['class', 'data-sku', 'data-defindex', 'data-title', 'data-item-group-hash', 'data-content', 'data-effect-id']);

    document.addEventListener('mouseover', event => {
      const next = event.target.closest?.(scrapTiles);
      if (next && !popup?.contains(document.activeElement)) open(next);
      if (inside(event.target)) pointerInside = true;
    });
    document.addEventListener('mouseout', event => {
      if (dismissed?.contains(event.target) && !dismissed.contains(event.relatedTarget)) dismissed = undefined;
      if (inside(event.target) && !inside(event.relatedTarget)) { pointerInside = false; leave(); }
    });
    document.addEventListener('focusin', event => {
      if (dismissed && !dismissed.contains(event.target)) dismissed = undefined;
      const next = event.target.closest?.(scrapTiles);
      if (next) open(next, event.target);
      else if (!inside(event.target)) leave();
    });
    document.addEventListener('focusout', event => {
      if (inside(event.target) && !inside(event.relatedTarget)) leave();
    });
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !popup) return;
      const handledFocus = inside(event.target);
      const restore = popup.contains(document.activeElement) ? trigger : undefined;
      dismissed = tile;
      close();
      restore?.focus({preventScroll: true});
      if (handledFocus) event.preventDefault();
    });
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, {capture: true, passive: true});
  }

  function marketCard(anchor, root) {
    for (let node = anchor.parentElement, depth = 0; node && node !== root && depth < 7; node = node.parentElement, depth++) {
      if ([...node.querySelectorAll('button, [role="button"]')].some(button => /\bwatchlist\b/i.test(button.textContent))) return anchor.parentElement;
    }
  }

  function findMarketHeading(root) {
    const heading = [...root.querySelectorAll(selector)].find(node => node.textContent.trim() === currentName);
    if (heading) return heading;
    for (const button of root.querySelectorAll('button, [role="button"]')) {
      if (!/\bwatchlist\b/i.test(button.textContent)) continue;
      const reactRoot = button.closest('[data-react-nav-root]');
      if (!reactRoot) continue;
      for (let card = button.parentElement, depth = 0; card && card !== reactRoot && depth < 4; card = card.parentElement, depth++) {
        const title = [...card.querySelectorAll('div, span, h3')].find(node => node.textContent.trim() === currentName && ![...node.children].some(child => child.textContent.trim() === currentName));
        if (title) return title;
      }
    }
  }

  let marketReady = false;
  function attach(anchor) {
    if (anchor?.textContent.trim() !== currentName || control?.isConnected) return;
    const name = currentName;
    const series = crateName(name) && numberedSeries(name);
    const modifiers = series ? [`c${series}`] : undefined;
    marketHeading = anchor;
    const reactRoot = anchor.closest('[data-react-nav-root]');
    const card = reactRoot && marketCard(anchor, reactRoot);
    if (card) {
      if (!marketReady) return;
      control = mount(name, card, () => listingName() === name && anchor.isConnected && anchor.textContent.trim() === name, false, undefined, 'market', modifiers);
      return;
    }
    if (reactRoot) {
      // Inserting into the server-rendered tree breaks Steam's React hydration.
      companion = document.createElement('aside');
      companion.className = 'pdb-merchant-market';
      reactRoot.after(companion);
    }
    control = mount(name, companion ?? anchor, () => listingName() === name && anchor.isConnected && anchor.textContent.trim() === name, !companion, undefined, reactRoot ? 'market' : undefined, modifiers);
  }

  function classicInventory(nextInventory = false) {
    const tiles = nextInventory ? '.item, [data-item-id], [data-assetid], [aria-describedby], [class*="item__"]' : '#backpack .item';
    let tile, tip, mountedName, expiry;
    const tileWatch = new MutationObserver(sync);
    const popupWatch = new MutationObserver(sync);
    let floatingTip;
    const appearanceWatch = new MutationObserver(records => {
      if (nextInventory) {
        for (const record of records) for (const node of record.addedNodes) {
          if (node instanceof HTMLElement) floatingTip = nextFloatingTip(node) ?? floatingTip;
        }
      }
      sync();
    });
    function reset() {
      clearTimeout(scheduled);
      pending?.abort();
      pending = undefined;
      control?.remove();
      control = mountedName = undefined;
    }
    function nextFloatingTip(root) {
      const historyHint = /On Click:\s*View Item History/i;
      if (!historyHint.test(root.textContent)) return;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let text; (text = walker.nextNode()); ) {
        if (!historyHint.test(text.textContent)) continue;
        for (let panel = text.parentElement, depth = 0; panel && depth < 5; panel = panel.parentElement, depth++) {
          if (panel.contains(tile)) break;
          if (popoverName(panel)) return panel;
        }
      }
    }
    function activeTip() {
      if (!tile?.isConnected) return null;
      for (const id of (tile.getAttribute('aria-describedby') ?? '').split(/\s+/)) {
        const popup = id ? document.getElementById(id) : null;
        if (popup?.getClientRects().length && popup.getAttribute('aria-hidden') !== 'true' && (nextInventory || popup.matches('.popover'))) return popup;
      }
      if (nextInventory) {
        const tips = [...document.querySelectorAll('[role="tooltip"], [data-tippy-root]')]
          .filter(node => node.getClientRects().length && node.getAttribute('aria-hidden') !== 'true' &&
            !node.parentElement?.closest('[data-tippy-root]') && popoverName(node));
        if (tips.length === 1) return tips[0];
        if (floatingTip?.getClientRects().length && popoverName(floatingTip)) return floatingTip;
      }
    }
    function popoverName(popup) {
      const names = new Set();
      for (const anchor of popup.querySelectorAll('a[href]')) {
        const url = parseURL(anchor.href);
        const name = steamName(url);
        if (name) names.add(name);
      }
      const title = popup.querySelector('.popover-title, h2, h3, h4, [role=heading]')?.textContent.trim();
      if (nextInventory) {
        for (const anchor of popup.querySelectorAll('a[href*="/stats?"]')) {
          const url = parseURL(anchor.href);
          const name = nextStatsName(url);
          if (name && panelHasName(popup, name)) return name;
        }
        if (!title && /On Click:\s*View Item History/i.test(popup.textContent)) {
          const heading = popup.querySelector('strong, b, [class*="item__name"], [class*="item__title"]');
          const name = heading?.textContent.trim();
          if (name && name.length <= 200) return name;
        }
      }
      if (names.size > 1) return;
      const steam = names.values().next().value;
      // Steam's Unusual market category omits the particle effect shown in the popover title.
      if (!steam || (steam.startsWith('Unusual ') && title?.endsWith(` ${steam.slice(8)}`))) return title;
      return steam;
    }
    function sync() {
      const popup = activeTip();
      if (tip !== popup) {
        tip = popup;
        popupWatch.disconnect();
        if (popup) {
          appearanceWatch.disconnect();
          popupWatch.observe(popup, {subtree: true, childList: true, characterData: true, attributeFilter: ['href', 'class']});
          for (let parent = popup.parentElement; parent; parent = parent.parentElement) {
            popupWatch.observe(parent, {childList: true});
            if (parent === document.body) break;
          }
        }
      }
      const footer = nextInventory && popup && [...popup.querySelectorAll('footer, div, span, small')].find(node =>
        /^On Click:\s*View Item History$/i.test(node.textContent.trim()) && !node.parentElement?.closest('.pdb-merchant-links'));
      const content = popup && (nextInventory ? footer?.parentElement ?? popup.querySelector('.tippy-content') ?? popup : popup.querySelector('.popover-content'));
      const name = content && popoverName(popup);
      if (!name || name.length > 200) { reset(); return; }
      if (mountedName === name && control?.parentElement === content) return;
      reset();
      mountedName = name;
      control = mount(name, content, () => tile?.isConnected && activeTip() === popup && popoverName(popup) === name, false, undefined, 'inventory', name.match(/ #([1-9]\d*)$/)?.slice(1).map(series => `c${series}`), footer || undefined);
    }
    function activate(event) {
      const next = event.target.closest?.(tiles);
      if (!next || (next === tile && control?.isConnected)) return;
      if (tile !== next) { reset(); floatingTip = undefined; }
      tile = next;
      tileWatch.disconnect();
      clearTimeout(expiry);
      tileWatch.observe(tile, {attributeFilter: ['aria-describedby', 'data-name']});
      appearanceWatch.observe(document.body, {childList: true, subtree: true});
      expiry = setTimeout(() => appearanceWatch.disconnect(), 1600);
      sync();
    }
    document.addEventListener('mouseover', activate);
    document.addEventListener('focusin', activate);
    return () => {
      reset();
      clearTimeout(expiry);
      for (const watcher of [tileWatch, popupWatch, appearanceWatch]) watcher.disconnect();
      document.removeEventListener('mouseover', activate);
      document.removeEventListener('focusin', activate);
    };
  }

  function nextStatsName(url) {
    if (url?.origin !== 'https://next.backpack.tf' || url.pathname !== '/stats' ||
        url.searchParams.get('quality') !== 'Unique' ||
        [...url.searchParams.keys()].some(key => !['item', 'quality', 'craftable', 'priceindex'].includes(key) || url.searchParams.getAll(key).length !== 1) ||
        ![null, 'true', '1'].includes(url.searchParams.get('craftable'))) return;
    const name = url.searchParams.get('item');
    const series = url.searchParams.get('priceindex');
    if (name && name.length <= 180 && (series === null || /^[1-9]\d{0,7}$/.test(series))) return series ? `${name} #${series}` : name;
  }

  function panelHasName(panel, name) {
    return [...panel.querySelectorAll('h1, h2, h3, h4, strong, b, [class*="title"], [class*="name"], span, div')]
      .some(node => !node.closest('.pdb-merchant-links') && node.textContent.trim() === name);
  }

  const hasDirectText = (node, text) => [...node.childNodes].some(child => child.nodeType === Node.TEXT_NODE && child.textContent.trim() === text);
  const itemInfoHeader = node => hasDirectText(node, 'Item Information') && !node.closest('.listing');

  function stats() {
    const runtime = globalThis.PriceDBBackpackTools;
    if (!runtime) return;
    const stale = new WeakMap();
    const isNext = location.origin === 'https://next.backpack.tf';
    runtime.onRoute(url => isNext ? /^\/stats(?:\/|$)/.test(url.pathname) : /^\/stats\/.+/.test(url.pathname), route => {
      const selector = isNext ? 'a[href*="marketplace.tf/items/tf2/"], a[href*="marketplace.tf/partneritem"], a[href*="steamcommunity.com/market/listings/440/"]' : 'a.price-box:is([href*="marketplace.tf/partneritem"], [href*="steamcommunity.com/market/listings/440/"])';
      const sources = new Map();
      let timer, previousItem, previousAnchor;
      function identity() {
        const skus = new Map();
        for (const [node, href] of sources) {
          if (!node.isConnected || node.getAttribute('href') !== href || stale.get(node) === href || node.closest('.listing')) continue;
          stale.delete(node);
          const url = parseURL(href);
          if (url?.origin !== 'https://marketplace.tf' || url.username || url.password) continue;
          let sku;
          try {
            if (isNext && url.pathname.startsWith('/items/tf2/')) sku = decodeURIComponent(/^\/items\/tf2\/([^/]+)\/?$/.exec(url.pathname)?.[1] || '');
            else if (/^\/partneritem\/?$/.test(url.pathname) && url.searchParams.getAll('sku').length === 1) sku = url.searchParams.get('sku');
          } catch { continue; }
          if (sku && skuPattern.test(sku) && !skus.has(sku)) skus.set(sku, node);
        }
        return skus.size > 1 ? null : skus.entries().next().value ?? [];
      }
      function fallback() {
        if (isNext) {
          const name = nextStatsName(route);
          if (!name) return [];
          const series = route.searchParams.get('priceindex');
          const modifiers = series ? [`c${series}`] : [];
          const headings = document.querySelectorAll('.card__header__title, h2, h3, div, span');
          for (const header of headings) {
            if (header.childElementCount > 3 || !itemInfoHeader(header)) continue;
            for (let group = header, depth = 0; group && depth < 4; group = group.parentElement, depth++) {
              const body = group.nextElementSibling ?? group.querySelector('.card__body, .card-body');
              if (body && panelHasName(body, name)) return [name, body, modifiers, true];
            }
          }
          for (const [node, href] of sources) {
            if (node.isConnected && stale.get(node) !== href && steamName(parseURL(href)) === name) return [name, node, modifiers];
          }
          return [];
        }
        const routeItem = /^\/stats\/([^/]+)\/([^/]+)\/Tradable\/(Craftable|Non-Craftable)(?:\/(\d+))?\/?$/.exec(route.pathname);
        if (!routeItem) return [];
        let quality, routeName;
        try { [quality, routeName] = routeItem.slice(1, 3).map(decodeURIComponent); } catch { return []; }
        const base = routeName.replace(/\s+\|\s+/g, ' ');
        if (!base || base.length > 200) return [];
        const effect = ['Unusual', 'Decorated Weapon'].includes(quality) ? routeItem[4] : undefined;
        const crateSeries = quality === 'Unique' && crateName(base) && /^[1-9]\d{0,7}$/.test(routeItem[4] ?? '') ? routeItem[4] : undefined;
        if (routeItem[4] && !effect && !crateSeries) return [];
        if (crateSeries && numberedSeries(base) && numberedSeries(base) !== crateSeries) return [];
        const wear = wears.findIndex(label => base.endsWith(` (${label})`)) + 1;
        const modifiers = [...(effect ? [`u${effect}`] : []), ...(crateSeries ? [`c${crateSeries}`] : []), ...(wear ? [`w${wear}`] : []),
          ...(routeItem[3] === 'Non-Craftable' ? ['uncraftable'] : [])];
        const headings = document.querySelectorAll('.stats-header :is(h1,h2), h1.stats-header, h2.stats-header');
        for (const [node, href] of sources) {
          if (!node.isConnected || node.getAttribute('href') !== href || stale.get(node) === href || node.closest('.listing')) continue;
          const marketName = steamName(parseURL(href));
          const seriesName = crateSeries && !numberedSeries(base) ? `${base} #${crateSeries}` : base;
          const expected = quality === 'Unique' || quality === 'Decorated Weapon' ? seriesName : `${quality} ${base}`;
          if (effect && marketName === `Unusual ${base}`) {
            const names = new Set([...headings].map(heading => heading.textContent.trim().replace(/\s+\|\s+/g, ' ').replace(/\s+/g, ' '))
              .filter(title => title.length <= 200 && title.endsWith(` ${base}`) && title !== marketName));
            if (names.size === 1) return [names.values().next().value, node, modifiers];
          } else if (!effect && marketName === expected) return [expected, node, modifiers];
        }
        return [];
      }

      function render() {
        timer = undefined;
        const partner = identity();
        const [sku, source] = partner ?? [];
        const [fallbackName, fallbackAnchor, modifiers, inside] = partner?.length === 0 ? fallback() : [];
        let anchor = source ?? fallbackAnchor;
        if (anchor && isNext && !inside) {
          const native = anchor;
          const content = native.closest('#content') ?? document;
          anchor = [...content.querySelectorAll('.card__header__title')].find(node => node.textContent.trim() === 'Suggestions' && !node.closest('.listing'));
          if (anchor && content !== document) while (anchor.parentElement && anchor.parentElement !== content) anchor = anchor.parentElement;
          anchor ??= native.closest('.card__body, .card-body')?.lastElementChild ?? native;
        }
        const item = sku ?? fallbackName;
        if (item === previousItem && anchor === previousAnchor && control?.isConnected) return;
        clearMarket();
        previousItem = item;
        previousAnchor = anchor;
        if (!anchor) return;
        control = mount(namesBySku.get(sku) ?? fallbackName, anchor, () => anchor.isConnected && (sku ? identity()?.[0] === sku : identity()?.length === 0 && fallback()[0] === fallbackName), !inside, sku ?? (inside ? skuByName.get(fallbackName) : undefined), 'stats', modifiers);
        if (isNext) control.classList.add('col-12');
      }
      const extra = isNext ? '.card__header__title, .card__body, .card-body, h2, h3' : '.stats-header :is(h1,h2), h1.stats-header, h2.stats-header';
      let infoHeader;
      const expectedName = isNext && nextStatsName(route);
      const stop = runtime.watch(document.body, `${selector}, ${extra}${isNext ? ', span, div' : ''}`, node => {
        const info = isNext && (node === infoHeader || itemInfoHeader(node));
        const title = expectedName && hasDirectText(node, expectedName) && !node.closest('.listing');
        if (info) infoHeader = node.isConnected ? node : undefined;
        const source = node.isConnected && node.matches(selector) && !node.closest('.listing');
        if (source) sources.set(node, node.getAttribute('href'));
        else if (!sources.delete(node) && !node.matches(extra) && !info && !title) return;
        timer ??= setTimeout(render, 0);
      }, ['href', 'class'], true);
      return () => {
        stop();
        clearTimeout(timer);
        for (const [node, href] of sources) stale.set(node, href);
        clearMarket();
      };
    });
  }

  if (classic) { classicInventory(); return; }
  if (backpack) {
    globalThis.PriceDBBackpackTools?.onRoute(isNextInventory, () => classicInventory(true));
    stats();
    return;
  }
  if (scrap) { scrapInventory(); return; }
  if (marketplace) { marketplaceItem(); return; }

  function clearMarket() {
    clearTimeout(scheduled);
    control?.remove();
    pending?.abort();
    companion?.remove();
    control = pending = marketHeading = companion = undefined;
  }

  function refresh() {
    if (currentPath === location.pathname) return;
    currentPath = location.pathname;
    currentName = listingName();
    observer?.disconnect();
    clearMarket();
    if (!currentName || currentName.length > 200) return;
    attach(findMarketHeading(document));
    observer = new MutationObserver(records => {
      if (currentPath !== location.pathname) { refresh(); return; }
      if (marketHeading) {
        if (!marketHeading.isConnected || marketHeading.textContent.trim() !== currentName || !control?.isConnected) {
          const previous = marketHeading;
          clearMarket();
          if (previous.isConnected) attach(previous);
        }
      }
      if (control?.isConnected) return;
      for (const record of records) {
        const target = record.target instanceof Element ? record.target : record.target.parentElement;
        attach(target?.closest(selector));
        for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue;
          if (node.matches(selector)) attach(node);
          if (control?.isConnected) return;
          attach(findMarketHeading(node));
          if (control?.isConnected) return;
        }
      }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });
  }

  // Let Steam hydrate its server-rendered card before adding a child to it.
  const enableMarketCard = () => setTimeout(() => {
    marketReady = true;
    if (!control?.isConnected && currentName) attach(findMarketHeading(document));
  }, 600);
  if (document.readyState === 'complete') enableMarketCard();
  else window.addEventListener('load', enableMarketCard, {once: true});
  window.addEventListener('popstate', refresh);
  window.navigation?.addEventListener('currententrychange', refresh);
  refresh();
})();

export {};
