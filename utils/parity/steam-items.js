import { crateReferralURL, steamCrateSeries } from "./crate-referral.js";
import { effectEntries, pdbSteamEffectIds } from "./steam-items-effects.js";
/** @param {{ decorate?: boolean, loadEffects?: () => Promise<unknown> }} [options] */
export function mountSteamItems({ decorate = true, loadEffects = undefined } = {}) {
  if (location.origin !== 'https://steamcommunity.com') return;

  const selectors = {
    inventory: '.item[id]', editor: '.item[id]',
    offers: '.trade_item[data-economy-item]', profile: '.item_showcase_item[data-economy-item]',
    market: '#searchResultsRows .market_listing_row',
  };
  const knownSkus = new Map([
    ['Mann Co. Supply Crate Key', '5021;6'], ['Refined Metal', '5002;6'], ['Tour of Duty Ticket', '725;6'],
  ]);
  const own = '[data-pdb-steam-items]';
  const showcaseSlot = '.profile_customization .showcase_slot.item_showcase_item';
  let mounted;
  let currentPath;
  let effects = pdbSteamEffectIds, refreshEffects, requestedEffects;

  function route(path) {
    if (/^\/market\/listings\/440\/[^/]+(?:\/[^/]+)?\/?$/.test(path)) return 'market';
    if (/^\/tradeoffer\/(?:new|\d+)\/?$/.test(path)) return 'editor';
    const match = /^\/(?:id\/[^/]+|profiles\/\d{17})(\/.*)?$/.exec(path);
    if (!match) return;
    const tail = match[1] ?? '/';
    if (tail === '/') return 'profile';
    if (/^\/tradeoffers(?:\/sent)?\/?$/.test(tail)) return 'offers';
    if (/^\/inventory\/?$/.test(tail)) return 'inventory';
  }

  function catalogSku(item, flags, color) {
    // Steam supplies the TF2 definition and quality, not a Steam class ID disguised as a SKU.
    const { def_index: def, quality } = item.app_data ?? {};
    const { name, effect, strange, uncraft, lowcraft, spelled } = flags;
    if (lowcraft || spelled || /★|\((?:Factory New|Minimal Wear|Field-Tested|Well-Worn|Battle Scarred)\)|\b(?:War Paint|Chemistry Set|Strangifier|Killstreak .*Kit Fabricator)\b/i.test(name)) return;
    if (!/^\d{1,8}$/.test(def ?? '') || !/^(?:0|1|3|5|6|7|8|9|11|13|14)$/.test(quality ?? '')) {
      if (color === '7d6d00' && Number(item.commodity) === 1 && !uncraft && !effect && !strange && Number(item.tradable) !== 0) return knownSkus.get(name);
      return;
    }
    const unusual = effects.get(effect);
    if ((Number(quality) === 5 && !unusual) || (effect && !unusual)) return;
    const modifiers = [];
    const series = steamCrateSeries(item);
    if (series) modifiers.push(`c${series}`);
    if (Number(item.tradable) === 0) modifiers.push('untradable');
    if (uncraft) modifiers.push('uncraftable');
    if (unusual) modifiers.push(`u${unusual}`);
    if (/\bAustralium\b/.test(name) && Number(quality) === 11) modifiers.push('australium');
    const killstreak = !/ Kit$/.test(name) && /\b(?:(Professional|Specialized) )?Killstreak (?!Kit\b)/.exec(name);
    if (killstreak) modifiers.push(`kt-${killstreak[1] === 'Professional' ? 3 : killstreak[1] === 'Specialized' ? 2 : 1}`);
    if (/\bFestivized\b/.test(name)) modifiers.push('festive');
    if (strange) modifiers.push('strange');
    return [def, quality, ...modifiers].join(';');
  }

  function classKey(raw) {
    const match = /^classinfo\/440\/(\d{1,20})(?:\/(\d{1,20}))?(?:\/a:\d{1,20})?$/.exec(raw);
    return match && `${match[1]}/${match[2] ?? 0}`;
  }

  function hoverDescription(text, key) {
    if (!text || text.length > 150_000) return;
    const json = /\bBuildHover\(\s*['"]economy_item_[a-z\d]+['"]\s*,[ \t]*(\{[^\r\n]*\})\s*\);/i.exec(text)?.[1];
    if (!json) return;
    try {
      const raw = JSON.parse(json);
      if (`${raw.classid}/${raw.instanceid ?? 0}` === key && describe(raw)) return raw;
    } catch { /* Steam returned no usable item metadata. */ }
  }

  async function readHover(response) {
    if (!response.ok || !response.body) return;
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let size = 0, text = '';
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) return text + decoder.decode();
        size += value.byteLength;
        if (size > 150_000) return;
        text += decoder.decode(value, { stream: true });
      }
    } finally { void reader.cancel().catch(() => {}); }
  }

  function describe(raw, app) {
    const item = raw?.description ?? raw;
    if (!item || raw.unknown || item.unknown || String(item.appid ?? raw.appid ?? app) !== '440') return;
    const name = item.market_hash_name ?? item.name;
    if (typeof name !== 'string' || !name.trim() || name.length > 300) return;
    const color = String(item.name_color).toLowerCase();
    const quality = Array.isArray(item.tags) && item.tags.find(tag => tag?.category === 'Quality')?.internal_name;
    const strangeQuality = color === 'cf6a32' || String(quality).toLowerCase() === 'strange';
    const craft = typeof item.name === 'string' && / #([1-9]\d{0,8})$/.exec(item.name);
    const flags = { name, strange: !strangeQuality && /^Strange .+ - .+: \d+\s*$/.test(item.type ?? '') };
    if (craft && !/\b(?:Series|Crate) #\d+$/i.test(item.name) && !item.market_hash_name?.endsWith?.(craft[0])) {
      flags.lowcraft = craft[1];
      if (/^[\da-f]{6}$/.test(color)) flags.craftColor = `#${color}`;
    }
    for (const line of Array.isArray(item.descriptions) ? item.descriptions.slice(0, 120) : []) {
      if (typeof line?.value !== 'string') continue;
      const value = line.value.trim();
      const tint = String(line.color).toLowerCase();
      if (tint === 'ffd700' && color !== '7d6d00' && quality !== 'Unique') {
        const effect = /^★ Unusual Effect: (.{1,120})$/.exec(value);
        if (effect) flags.effect ??= effect[1];
      }
      if (!line.color && /^\(\s*Not(?: Tradable or)? Usable in Crafting\s*\)$/i.test(value)) flags.uncraft = true;
      if (tint === '7ea9d1' && /\(spell only active during event\)/i.test(value)) flags.spelled = true;
      if (!strangeQuality && tint === 'cf6a32' && value === 'Strange Stat Clock Attached') flags.strange = true;
    }
    flags.sku = catalogSku(item, flags, color);
    if (flags.effect && typeof item.market_hash_name === 'string') {
      // Steam uses a generic Unusual prefix even for exact decorated weapons.
      const variant = /^(Strange )?Unusual (.+)$/.exec(item.market_hash_name);
      if (variant) flags.renderName = `${variant[1] ?? ''}${flags.effect} ${variant[2]}`;
    }
    return flags;
  }

  function inventoryItem(tile) {
    const id = /^(?:item_?|\d{17}_)?440_(\d+)_(\d+)$/.exec(tile.id);
    if (!id) return;
    const [, context, asset] = id;
    const inventory = window.g_ActiveInventory;
    const active = String(inventory?.m_appid) === '440' && String(inventory?.m_contextid) === context;
    return describe(tile.rgItem ?? (active ? inventory.m_rgAssets?.[asset] : undefined), 440);
  }

  function marketItem(row) {
    const href = row.querySelector('.market_listing_buy_button a')?.getAttribute('href');
    const pattern = /^javascript:BuyMarketListing\(\s*['"]listing['"],\s*['"](\d+)['"],\s*['"]?440['"]?,\s*['"](\d+)['"],\s*['"](\d+)['"]\s*\)\s*;?$/;
    const asset = pattern.exec(href);
    if (asset && row.id === `listing_${asset[1]}`) return describe(window.g_rgAssets?.[440]?.[asset[2]]?.[asset[3]], 440);
  }

  function initialMarketItems(name) {
    const text = document.getElementById('valve-ssr-data')?.textContent;
    if (!text || text.length > 1_000_000) return [];
    try {
      const { route: source, renderContext } = JSON.parse(text);
      if (source !== '/market/listings/:appid/:name/:bucket?') return [];
      const match = JSON.parse(renderContext.queryData).queries.find(({queryKey}) => {
        const [kind, query] = queryKey;
        return kind === 'market_item_search' && Number(query?.appid) === 440 && query.strItemName === name;
      });
      return match?.state?.data?.pages?.[0]?.listings?.slice(0, 30) ?? [];
    } catch {
      return [];
    }
  }

  function element(tag, cls, text) {
    const node = document.createElement(tag);
    node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  function owned(tag, cls, text) {
    const node = element(tag, cls, text);
    node.dataset.pdbSteamItems = '';
    return node;
  }

  function button(cls, label, title, action) {
    const control = element('button', cls, label);
    control.type = 'button';
    control.title = title;
    control.setAttribute('aria-label', title);
    for (const type of ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'dragstart']) {
      control.addEventListener(type, event => event.stopPropagation());
    }
    control.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      action(control);
    });
    return control;
  }

  function effectPreview(name, id, opener) {
    const dialog = owned('dialog', 'pdb-item-preview');
    dialog.setAttribute('aria-label', `Unusual effect: ${name}`);
    const img = element('img', 'pdb-item-preview-image');
    img.alt = `${name} unusual effect`;
    img.referrerPolicy = 'no-referrer';
    img.crossOrigin = 'anonymous';
    const note = element('p', 'pdb-item-preview-source', 'Effect image from Itempedia.tf');
    img.addEventListener('error', () => { note.textContent = 'Preview image unavailable.'; });
    dialog.append(element('strong', 'pdb-item-preview-name', name), img, note,
      button('pdb-item-close', 'Close', 'Close unusual effect preview', () => dialog.close()));
    dialog.addEventListener('close', () => { dialog.remove(); if (opener.isConnected) opener.focus(); });
    document.body.append(dialog);
    dialog.showModal();
    img.src = `https://itempedia.tf/assets/particles/${id}_94x94.png`;
  }

  function spellIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('pdb-item-spell');
    svg.setAttribute('viewBox', '0 0 18 24');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Halloween spell attached');
    const shapes = [
      ['M10 3l5 2-1 4c4 4 3 10-1 12-4 3-10 1-11-3-2-5 1-9 5-11l2-4z', '#39404d', '#c7c8d0'],
      ['M3 14c4-2 7-1 12 1 0 4-2 6-6 6-4 0-6-3-6-7z', '#aaa1c3'],
      ['M11 1l5 2-1 4-5-2z', '#cb9a64', '#543a2a'],
      ['M5 16h1v1H5zm4 2h1v1H9zm3-3h1v1h-1z', '#eee5ff'],
    ];
    for (const [d, fill, stroke] of shapes) {
      const shape = document.createElementNS(svg.namespaceURI, 'path');
      shape.setAttribute('d', d);
      shape.setAttribute('fill', fill);
      if (stroke) shape.setAttribute('stroke', stroke);
      svg.append(shape);
    }
    return svg;
  }

  function badges(node, item, effectHost = node) {
    if (item.lowcraft) {
      const craft = element('span', 'pdb-item-lowcraft', `#${item.lowcraft}`);
      craft.title = `Craft number ${item.lowcraft}`;
      if (item.craftColor) craft.style.color = item.craftColor;
      node.append(craft);
    }
    if (item.spelled) node.append(spellIcon());
    if (item.effect) {
      const title = `Unusual effect: ${item.effect}`;
      const id = effects.get(item.effect);
      const badge = id ? button('pdb-item-badge pdb-item-effect', 'U', title,
        opener => effectPreview(item.effect, id, opener)) : element('span', 'pdb-item-badge', 'U');
      badge.title = title;
      if (id) badge.setAttribute('aria-description', 'Opens a preview image from Itempedia.tf');
      effectHost.append(badge);
    }
    for (const [key, label, title] of [['strange', 'S', 'Strangified'], ['uncraft', 'NC', 'Uncraftable']]) {
      if (!item[key]) continue;
      const badge = element('span', `pdb-item-badge pdb-item-${key}`, label);
      badge.title = title;
      node.append(badge);
    }
  }

  function mount(kind) {
    const path = location.pathname;
    const selector = selectors[kind];
    const life = new AbortController();
    const tiles = new WeakMap();
    const queue = new Set();
    const walkers = [];
    const cache = new Map();
    const attempted = new Set();
    const showcaseQueue = new Map();
    const renders = new WeakMap();
    const renderQueue = new Set();
    let rendering = 0, renderAttempts = 0;
    // The captured two showcases contain 30 distinct class/instance pairs.
    const requestLimit = kind === 'profile' ? 32 : 24;
    let scheduled, priceTimer, selected, menuTrigger, price, priceRow, crateLink, marketPanel, marketItems;
    let hoverTimer, hoverTile, pending = 0;
    let marketName;
    if (kind === 'market') {
      try { marketName = decodeURIComponent(path.split('/')[4]); } catch { return; }
    }

    function hoverKey(tile) {
      if ((kind === 'offers' || kind === 'profile') && tile?.isConnected && tile.matches(selector)) {
        return classKey(tile.getAttribute('data-economy-item'));
      }
    }

    function storeHover(key, item) {
      if (!cache.has(key) && cache.size >= 128) cache.delete(cache.keys().next().value);
      cache.set(key, item);
    }

    async function loadHover(tile, key) {
      if (location.pathname !== path || key !== hoverKey(tile) || cache.has(key) || describe(tile.rgItem, 440) ||
        attempted.has(key) || attempted.size >= requestLimit || pending >= 2) return;
      attempted.add(key);
      pending++;
      try {
        const res = await fetch(`${location.origin}/economy/itemclasshover/440/${key}?content_only=1&l=english`, {
          credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
          signal: AbortSignal.any([life.signal, AbortSignal.timeout(8000)]),
        });
        const item = hoverDescription(await readHover(res), key);
        if (!item || life.signal.aborted || location.pathname !== path) return;
        storeHover(key, item);
        for (const candidate of showcaseQueue.get(key) ?? [tile]) {
          if (hoverKey(candidate) === key) enqueue(candidate);
        }
        if (hoverKey(hoverTile) === key) enqueue(hoverTile);
      } catch { /* Native Steam hover continues to work independently. */ }
      finally {
        showcaseQueue.delete(key);
        pending--;
        drainShowcase();
      }
    }

    function drainShowcase() {
      if (life.signal.aborted || location.pathname !== path) return;
      if (attempted.size >= requestLimit) {
        for (const key of showcaseQueue.keys()) if (!attempted.has(key)) showcaseQueue.delete(key);
        return;
      }
      for (const [key, candidates] of showcaseQueue) {
        if (pending >= 2 || attempted.size >= requestLimit) break;
        if (attempted.has(key)) continue;
        const tile = [...candidates].find(candidate => hoverKey(candidate) === key &&
          candidate.matches(showcaseSlot) && !describe(candidate.rgItem, 440));
        if (!tile || cache.has(key)) {
          showcaseQueue.delete(key);
          continue;
        }
        void loadHover(tile, key);
      }
    }

    function queueShowcase(tile, key) {
      if (!key || !tile.matches(showcaseSlot)) return;
      const candidates = showcaseQueue.get(key);
      if (candidates) { candidates.add(tile); return; }
      if (attempted.has(key) || attempted.size >= requestLimit || showcaseQueue.size >= requestLimit) return;
      showcaseQueue.set(key, new Set([tile]));
      drainShowcase();
    }

    function considerHover(tile) {
      if (hoverTile === tile) return;
      clearTimeout(hoverTimer);
      const key = hoverKey(tile);
      hoverTile = key ? tile : null;
      if (!key || cache.has(key) || attempted.has(key) || (kind === 'profile' && tile.matches(showcaseSlot))) return;
      // Steam's own popup gets the first chance. No page-wide prefetch or retry loop.
      hoverTimer = setTimeout(() => void loadHover(tile, key), 750);
    }

    function drainRenders() {
      while (!life.signal.aborted && rendering < 2 && renderAttempts < requestLimit && renderQueue.size) {
        const job = renderQueue.values().next().value;
        renderQueue.delete(job);
        const { tile, native, key, url } = job;
        const current = () => location.pathname === path && key === hoverKey(tile) &&
          renders.get(tile) === job && tile.contains(native);
        if (!current()) continue;
        renderAttempts++;
        rendering++;
        const img = owned('img', 'item_image pdb-showcase-render');
        img.alt = native.alt;
        img.decoding = 'async';
        img.setAttribute('fetchpriority', 'low');
        img.crossOrigin = 'anonymous';
        img.referrerPolicy = 'no-referrer';
        const done = () => {
          clearTimeout(timer);
          life.signal.removeEventListener('abort', cancel);
          img.onload = img.onerror = null;
          rendering--;
          drainRenders();
        };
        const cancel = () => { img.removeAttribute('src'); done(); };
        const timer = setTimeout(cancel, 10_000);
        life.signal.addEventListener('abort', cancel, {once: true});
        img.onload = () => {
          if (current() && img.naturalWidth) {
            job.image = img;
            native.after(img);
          }
          done();
        };
        img.onerror = done;
        img.src = url;
      }
      if (renderAttempts >= requestLimit) renderQueue.clear();
    }

    function updateRender(tile, key, item) {
      const native = tile.matches(showcaseSlot) && tile.querySelector('a > img.item_image:not(.pdb-showcase-render)');
      const url = item?.effect && (item.renderName ?
        `https://sku.pricedb.io/api/name/${encodeURIComponent(item.renderName)}/image` : item.sku &&
        `https://sku.pricedb.io/api/sku/${encodeURIComponent(item.sku)}/image`);
      const previous = renders.get(tile);
      if (previous && previous.key === key && previous.native === native && previous.url === url &&
        (!previous.image || previous.image.previousElementSibling === native)) return;
      if (previous) {
        previous.image?.remove();
        renderQueue.delete(previous);
        renders.delete(tile);
      }
      if (!native || !url || !key || renderAttempts >= requestLimit) return;
      const job = { tile, key, native, url };
      renders.set(tile, job);
      renderQueue.add(job);
      drainRenders();
    }

    function updateTile(tile) {
      const previous = tiles.get(tile);
      const eligible = tile.matches(selector);
      const key = hoverKey(tile);
      const item = !eligible ? undefined : kind === 'market' ? marketItem(tile) :
        kind === 'inventory' || kind === 'editor' ? inventoryItem(tile) : key ? describe(tile.rgItem, 440) ?? describe(cache.get(key)) : undefined;
      if (kind === 'profile') {
        if (!item) queueShowcase(tile, key);
        updateRender(tile, key, item);
      }
      const host = kind === 'market' ? tile.querySelector('.market_listing_item_img_container') : tile;
      const link = host?.closest('a,button');
      const signature = JSON.stringify([item, effects.get(item?.effect)]);
      if (previous && previous.signature === signature && previous.host === host && previous.nodes.every(node => node.isConnected)) return;
      previous?.nodes.forEach(node => node.remove());
      tiles.delete(tile);
      if (!host || !item) return;
      const node = owned('span', 'pdb-item-markers pdb-item-overlay');
      // Tile badges can live inside a native link, but the preview button cannot.
      const effectHost = link && item.effect ? owned('span', 'pdb-item-markers') : node;
      badges(node, item, effectHost);
      const nodes = [];
      if (node.childElementCount) { host.append(node); nodes.push(node); }
      if (effectHost !== node) { link.after(effectHost); nodes.push(effectHost); }
      if (nodes.length) tiles.set(tile, { signature, nodes, host });
    }

    function updateMarket(heading) {
      if (heading.textContent.trim() !== marketName || marketPanel?.isConnected) return;
      marketItems ??= initialMarketItems(marketName);
      const panel = owned('details', 'pdb-market-variants');
      const unique = new Set();
      for (const listing of marketItems) {
        const item = describe(listing?.description);
        if (!item || item.name !== marketName) continue;
        const identity = JSON.stringify(item);
        if (unique.has(identity)) continue;
        unique.add(identity);
        const row = element('div', 'pdb-market-variant');
        badges(row, item);
        if (row.childElementCount) {
          row.prepend(document.createTextNode(item.effect ?? item.name));
          panel.append(row);
        }
      }
      if (!panel.childElementCount) return;
      panel.prepend(element('summary', 'pdb-market-variants-label', 'PriceDB: Item effects and badges from the initial listings'));
      (heading.closest('[data-react-nav-root]') ?? heading).after(panel);
      marketPanel = panel;
    }

    function findInspect(actions) {
      return [...(actions?.querySelectorAll('a[href]') ?? [])].find(link =>
        /^steam:\/\/(?:rungame|run)\/440(?:\/|$)/i.test(link.getAttribute('href')) ||
        /inspect in game/i.test(link.textContent));
    }

    function updatePrice() {
      if (location.pathname !== path) return;
      let item, visible, inspect;
      if (kind === 'inventory') {
        const panels = [...document.querySelectorAll('#iteminfo0, #iteminfo1')];
        visible = panels.find(panel => panel.getClientRects().length && panel.builtFor?.element === selected && selected)
          ?? panels.find(panel => panel.getClientRects().length);
        item = selected?.isConnected && (visible?.builtFor
          ? (visible.builtFor.element === selected || visible.builtFor === selected.rgItem) && describe(visible.builtFor, 440)
          : inventoryItem(selected));
      } else if (kind === 'editor') {
        const popup = document.getElementById('trade_action_popup');
        const actions = popup?.querySelector('#trade_action_popup_itemactions');
        visible = actions?.getClientRects().length && actions;
        item = menuTrigger?.isConnected && describe(menuTrigger.parentElement?.rgItem);
        inspect = findInspect(visible);
      }
      if (!item || !visible || (kind === 'inventory' && visible.querySelector('#pricedb-btn'))) {
        priceRow?.remove();
        price?.remove();
        crateLink?.remove();
        return;
      }
      const search = item.effect ? `${item.effect} ${item.name.replace(/^(Strange )?Unusual /, '$1')}` : item.name;
      const url = item.sku ? `https://pricedb.io/item/${encodeURIComponent(item.sku)}` :
        `https://pricedb.io/search?${new URLSearchParams({ q: search })}`;
      const host = inspect?.parentElement ?? visible;
      if (price?.href === url && (kind === 'inventory'
        ? priceRow?.parentElement === visible && priceRow === visible.lastElementChild
        : price.parentElement === host && (!inspect || inspect.nextElementSibling === price))) return;
      priceRow?.remove();
      price?.remove();
      crateLink?.remove();
      price = owned('a', 'pdb-item-price', item.sku ? 'Check prices on PriceDB.io' : 'Search PriceDB.io for this item');
      price.href = url;
      price.target = '_blank';
      price.rel = 'noopener noreferrer';
      if (kind === 'inventory') {
        priceRow = owned('div', 'pdb-item-actions');
        priceRow.append(price);
        visible.append(priceRow);
      } else if (inspect) {
        price.classList.add('pdb-item-price-adjacent');
        inspect.after(price);
      } else visible.append(price);
      const crateURL = crateReferralURL(item.sku);
      if (crateURL) {
        crateLink = owned('a', 'pdb-item-price', 'View on Crate.tf (affiliate link)');
        crateLink.href = crateURL;
        crateLink.target = '_blank';
        crateLink.rel = 'noopener noreferrer sponsored';
        price.after(crateLink);
      }
    }

    function schedulePrice() {
      clearTimeout(priceTimer);
      priceTimer = setTimeout(updatePrice, 0);
    }

    function marketHeading(node) {
      if (node.matches('h1, h2, h3, [role="heading"]')) return node;
      if (!node.matches('button, [role="button"]') || !/\bwatchlist\b/i.test(node.textContent)) return;
      const root = node.closest('[data-react-nav-root]');
      if (!root) return;
      for (let card = node.parentElement, depth = 0; card && card !== root && depth < 4; card = card.parentElement, depth++) {
        const title = [...card.querySelectorAll('div, span')].find(element =>
          element.textContent.trim() === marketName && ![...element.children].some(child => child.textContent.trim() === marketName));
        if (title) return title;
      }
    }

    function scan(node) {
      if (node.closest(own)) return;
      if (decorate && (tiles.has(node) || node.matches(selector))) updateTile(node);
      const heading = kind === 'market' && !marketPanel?.isConnected && marketHeading(node);
      if (heading) updateMarket(heading);
      if (node.tagName === 'SCRIPT' && node.closest('.economyitem_hover_content')) {
        const key = hoverKey(hoverTile);
        const item = key && hoverDescription(node.textContent, key);
        if (item) {
          storeHover(key, item);
          enqueue(hoverTile);
        }
      }
    }

    function runBatch() {
      scheduled = undefined;
      if (location.pathname !== path) { refresh(); return; }
      const deadline = performance.now() + 6;
      for (let n = 0; n < 100 && performance.now() < deadline; n++) {
        const first = queue.values().next().value;
        if (first) {
          queue.delete(first);
          if (first.isConnected) scan(first);
          continue;
        }
        const walker = walkers[0];
        if (!walker) break;
        const node = walker.root.isConnected && walker.nextNode();
        if (node) scan(node);
        else walkers.shift();
      }
      if (queue.size || walkers.length) schedule();
    }

    function schedule() {
      if (scheduled === undefined) scheduled = setTimeout(runBatch, 16);
    }

    function enqueue(node) {
      queue.add(node);
      schedule();
    }

    function walk(node) {
      if (!(node instanceof Element) || node.matches(own)) return;
      enqueue(node);
      if (node.firstElementChild) walkers.push(document.createTreeWalker(node, NodeFilter.SHOW_ELEMENT));
    }

    const observer = new MutationObserver(records => {
      if (location.pathname !== path) { refresh(); return; }
      for (const record of records) {
        const target = record.target instanceof Element ? record.target : record.target.parentElement;
        if (!target || target.closest(own)) continue;
        const external = record.type !== 'childList' || [...record.addedNodes, ...record.removedNodes].some(node =>
          !(node instanceof Element) || !node.matches(own));
        if (!external) continue;
        const tile = tiles.has(target) ? target : target.closest(selector);
        if (decorate && tile) enqueue(tile);
        const heading = kind === 'market' && target.closest('h2');
        if (heading) enqueue(heading);
        if (kind === 'inventory' && selected && (!selected.isConnected || tile === selected || target.closest('#iteminfo0, #iteminfo1'))) schedulePrice();
        if (kind === 'editor' && menuTrigger && (!menuTrigger.isConnected || target.closest('#trade_action_popup'))) schedulePrice();
        for (const removed of record.removedNodes) {
          if (!removed.isConnected) tiles.get(removed)?.nodes.forEach(node => node.remove());
        }
        if (decorate) for (const added of record.addedNodes) walk(added);
      }
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: kind === 'market',
      attributes: true, attributeFilter: ['id', 'class', 'data-economy-item', 'href', 'src', 'style'] });
    if (decorate) walk(document.body);
    refreshEffects = () => {
      marketPanel?.remove();
      if (decorate) walk(document.body);
      if (selected || menuTrigger) schedulePrice();
    };

    for (const event of ['pointerover', 'focusin', 'click']) {
      document.addEventListener(event, e => {
        if (!(e.target instanceof Element) || e.target.closest(own)) return;
        const tile = e.target.closest(selector);
        if (decorate && tile) enqueue(tile);
        if (event === 'pointerover' || event === 'focusin') considerHover(tile);
        if (kind === 'editor' && event === 'click') {
          const trigger = e.target.closest('.slot_actionmenu_button');
          if (trigger || (menuTrigger && !e.target.closest('#trade_action_popup'))) {
            menuTrigger = trigger;
            schedulePrice();
          }
        }
        if (kind === 'inventory' && event === 'click' && (tile || e.target.closest('#inventories, #games_list, .games_list_tabs'))) {
          selected = tile;
          schedulePrice();
        }
      }, { capture: true, signal: life.signal });
    }

    for (const event of ['pointerout', 'focusout']) {
      document.addEventListener(event, e => {
        if (hoverTile?.contains(e.target) && !hoverTile.contains(e.relatedTarget)) considerHover(null);
      }, { capture: true, signal: life.signal });
    }

    return () => {
      observer.disconnect();
      clearTimeout(hoverTimer);
      life.abort();
      showcaseQueue.clear();
      renderQueue.clear();
      clearTimeout(scheduled);
      clearTimeout(priceTimer);
      document.querySelectorAll(own).forEach(node => node.remove());
    };
  }

  function refresh() {
    if (currentPath === location.pathname) return;
    currentPath = location.pathname;
    mounted?.();
    refreshEffects = undefined;
    const kind = route(currentPath);
    mounted = kind && mount(kind);
    if (mounted && loadEffects && !requestedEffects) {
      requestedEffects = true;
      void Promise.resolve().then(loadEffects).then(result => {
        const entries = effectEntries(result);
        if (!entries?.some(([name, id]) => effects.get(name) !== id)) return;
        effects = new Map([...pdbSteamEffectIds, ...entries]);
        refreshEffects?.();
      }).catch(() => {});
    }
  }

  window.addEventListener('popstate', refresh);
  window.navigation?.addEventListener('currententrychange', refresh);
  refresh();
}
