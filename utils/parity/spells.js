(async () => {
  'use strict';
  if (globalThis.PriceDBPreferences && !await globalThis.PriceDBPreferences('spells')) return;

  // Behavioral references: Pocket Deer Spell Display 1.0; moostoet spell toggler 0.4.
  const palette = new Map(Object.entries({
    'spectral spectrum': 'orange', 'chromatic corruption': 'lavender', 'die job': 'mustard',
    'dye job': 'mustard', 'putrescent pigmentation': 'lime', 'sinister staining': 'mint',
    'headless horseshoes': 'violet', 'rotten orange footprints': 'amber', 'gangreen footprints': 'yellow',
    'bruised purple footprints': 'salmon', 'team spirit footprints': 'red', 'teamspirit footprints': 'red',
    'violent violet footprints': 'peach', 'corpse gray footprints': 'sage', 'corspegray footprints': 'sage',
    'pumpkin bombs': 'amber', 'halloween fire': 'amber', 'exorcism': 'green', 'voices from below': 'green',
  }));
  const spellAttrs = ['data-spell_1', 'data-spell_2', 'data-spell-1', 'data-spell-2', 'data-spell', 'data-spells'];
  const tiles = '[data-item-border-color]';
  const backpackTiles = isNext => isNext ? `.item, ${tiles}, .listing > a[href^="/classifieds/440_"]:not(.listing__details__header)` : '.item';
  const badgeSelector = '[data-original-title], [title], [aria-label]';

  function badgeSpell(tile) {
    for (const badge of tile.querySelectorAll(badgeSelector)) {
      const label = (badge.getAttribute('data-original-title') || badge.getAttribute('title') || badge.getAttribute('aria-label') || '')
        .replace(/^(?:halloween|spell):\s*/i, '').replace(/\s*\(spell only active during event\)$/i, '').trim();
      if (palette.has(label.toLowerCase())) return label;
    }
    return '';
  }
  const everydayRows = '[data-classifieds-order], .inventory-item-card';
  const intentAttrs = ['data-listing_intent', 'data-listing-intent', 'data-intent'];
  const intentSelector = intentAttrs.map(name => `.listing-item [${name}]`).join(', ');
  const intent = element => element && intentAttrs.map(name => element.getAttribute(name)).find(value => value !== null);
  const commentPattern = /\b(?:spells?|spelled|only\s+hh|ro\s+fp|cc\s*\/\s*ss|horseshoes\s*\/\s*rotten\s+orange|headless\s+horse(?:shoes)?|spectral\s+spectrum)\b/i;
  const isBackpack = /^(?:next\.)?backpack\.tf$/.test(location.hostname);
  const isEveryday = location.hostname === 'everyday.tf';
  if (!isBackpack && !isEveryday) return;
  const isNext = location.hostname === 'next.backpack.tf';
  const rowSelector = isNext ? '.listing' : 'li.listing';
  const backpackTile = backpackTiles(isNext);

  const highlighted = new Set();
  const matchingOrders = new Map();
  const popoverRows = new Map();
  const rowReference = new WeakMap();
  const rowTile = new WeakMap();
  const visited = new Set();
  const pending = new Map();
  const detailsSelector = '[popover][id]';
  const mediaLists = new Set();
  let route, timer, walk;
  let controls, hideSpelled = true, listsChanged = false;
  let flags = {};

  function metadata(node) {
    if (!node) return '';
    for (const name of spellAttrs) {
      const value = node.getAttribute(name)?.trim();
      if (value && !/^(?:none|null|false|0|\[\])$/i.test(value)) return value;
    }
    return '';
  }

  function color(value) {
    const text = value.toLowerCase();
    for (const [name, shade] of palette) if (text.includes(name)) return shade;
    return 'unknown';
  }

  function outline(tile, value) {
    if (!tile) return;
    if (value) {
      tile.dataset.pdbSpellOutline = color(value);
      highlighted.add(tile);
    } else if (highlighted.delete(tile)) {
      tile.removeAttribute('data-pdb-spell-outline');
    }
  }

  function forgetReference(row) {
    const id = rowReference.get(row);
    if (!id) return;
    const rows = popoverRows.get(id);
    rows.delete(row);
    if (!rows.size) popoverRows.delete(id);
    rowReference.delete(row);
  }

  function everydayOrder(row) {
    forgetReference(row);
    const tile = row.isConnected && row.matches(everydayRows) ? row.querySelector(tiles) : null;
    if (rowTile.get(row) !== tile) outline(rowTile.get(row), '');
    if (!tile) {
      rowTile.delete(row);
      return;
    }
    rowTile.set(row, tile);
    const trigger = row.querySelector('[commandfor], [interestfor], [popovertarget]');
    const id = trigger?.getAttribute('commandfor') ?? trigger?.getAttribute('interestfor') ?? trigger?.getAttribute('popovertarget');
    if (id) {
      if (!popoverRows.has(id)) popoverRows.set(id, new Set());
      popoverRows.get(id).add(row);
      rowReference.set(row, id);
    }
    const details = id ? document.getElementById(id) : null;
    const attributes = details?.matches('[popover]') ? details.querySelector('[aria-label="Item attributes"]') : null;
    const badges = tile?.querySelectorAll('[title], [aria-label]') ?? [];
    const candidates = [...badges, ...(attributes?.querySelectorAll('span, [title], [aria-label]') ?? [])];
    const spell = candidates.map(node => node.getAttribute('title') ?? node.getAttribute('aria-label') ?? node.textContent)
      .find(text => palette.has(text.replace(/^spell:\s*/i, '').trim().toLowerCase()));
    outline(tile, metadata(tile) || metadata(row) || spell);
  }

  function buyOrder(row) {
    const list = row.closest('.media-list');
    const explicit = intent(row) ?? intent(row.querySelector(intentSelector)) ?? intent(list);
    const nextHeader = isNext && row.querySelector('.listing__details__header');
    const buy = explicit == null ? (isNext
      ? nextHeader?.querySelector('.text-buy') && !nextHeader.querySelector('.text-sell')
      : list && list === flags.classicBuyList) : /^buy$/i.test(explicit);
    const tile = buy && row.querySelector(backpackTile);
    const spelled = row.isConnected && row.matches(rowSelector) && buy && (
      metadata(row) || metadata(tile) || (tile && badgeSpell(tile)) ||
      [...row.querySelectorAll('[data-listing_comment]'), row].some(node =>
        commentPattern.test((node.getAttribute('data-listing_comment') ?? '').normalize('NFKC')))
    );
    if (spelled) {
      matchingOrders.set(row, list ?? row.parentElement);
      row.toggleAttribute('data-pdb-spelled-order', true);
    } else if (matchingOrders.delete(row)) {
      row.removeAttribute('data-pdb-spelled-order');
    }
  }

  function updateControls() {
    if (!matchingOrders.size) {
      controls?.remove();
      controls = undefined;
      return;
    }
    if (!controls) {
      controls = document.createElement('div');
      controls.className = 'pdb-spell-controls';
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Hide spelled buy orders';
      const count = document.createElement('span');
      count.setAttribute('role', 'status');
      controls.append(button, count);
      button.addEventListener('click', () => {
        hideSpelled = !hideSpelled;
        updateControls();
      });
    }
    const host = matchingOrders.values().next().value;
    const anchor = host?.matches('ul, ol, .media-list') ? host : matchingOrders.keys().next().value;
    if (anchor && controls.nextElementSibling !== anchor) anchor.before(controls);
    controls.toggleAttribute('data-pdb-hide-spells', hideSpelled);
    controls.firstChild.setAttribute('aria-pressed', String(hideSpelled));
    const count = `${matchingOrders.size} spelled buy ${matchingOrders.size === 1 ? 'order' : 'orders'}`;
    if (controls.lastChild.textContent !== count) controls.lastChild.textContent = count;
  }

  function visit(node) {
    if (flags.outlines && isBackpack) {
      const tile = node.closest(backpackTile);
      if (highlighted.has(node) && (!node.isConnected || tile !== node)) outline(node, '');
      if (tile?.isConnected && !visited.has(tile)) {
        visited.add(tile);
        outline(tile, metadata(tile) || badgeSpell(tile));
      }
    }
    if (flags.buyOrders && !isNext && (node.matches('.media-list') || mediaLists.has(node))) {
      if (node.isConnected && node.matches('.media-list')) mediaLists.add(node);
      else mediaLists.delete(node);
      listsChanged = true;
    }
    if (flags.buyOrders) {
      const row = node.closest(rowSelector) ?? (matchingOrders.has(node) && node);
      if (row && !visited.has(row)) {
        visited.add(row);
        buyOrder(row);
      }
    }
    if (isEveryday && flags.outlines) {
      const row = node.closest(everydayRows) ?? (rowTile.has(node) && node);
      if (row && !visited.has(row)) {
        visited.add(row);
        everydayOrder(row);
      }
      if (highlighted.has(node) && (!node.isConnected || !node.matches(tiles) || !row)) outline(node, '');
      const details = node.closest(detailsSelector);
      for (const order of popoverRows.get(details?.id) ?? []) enqueue(order, false);
    }
  }

  function enqueue(node, deep = true) {
    if (node?.nodeType === Node.ELEMENT_NODE && !node.closest('.pdb-spell-controls')) {
      pending.set(node, deep || pending.get(node));
    }
  }

  function drain() {
    timer = undefined;
    if (syncRoute()) return;
    visited.clear();
    // Bound even a single inserted subtree across tasks; do not materialize all descendants.
    for (let budget = 160; budget > 0 && (walk || pending.size); budget--) {
      if (walk) {
        const node = walk.nextNode();
        if (node) visit(node);
        else walk = undefined;
      } else {
        const [root, deep] = pending.entries().next().value;
        pending.delete(root);
        visit(root);
        if (deep) {
          walk = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
        }
      }
    }
    if (listsChanged) {
      listsChanged = false;
      const lists = [...mediaLists].filter(list => list.isConnected).sort((a, b) =>
        a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
      const next = lists[1];
      if (flags.classicBuyList !== next) {
        enqueue(flags.classicBuyList);
        enqueue(next);
        flags.classicBuyList = next;
      }
    }
    updateControls();
    schedule();
  }

  function schedule() {
    if (timer === undefined && (pending.size || walk)) timer = setTimeout(drain, 0);
  }

  function syncRoute() {
    const key = location.pathname;
    if (route === key) return false;
    route = key;
    clearTimeout(timer);
    timer = walk = undefined;
    pending.clear();
    for (const tile of highlighted) tile.removeAttribute('data-pdb-spell-outline');
    highlighted.clear();
    for (const row of matchingOrders.keys()) row.removeAttribute('data-pdb-spelled-order');
    matchingOrders.clear();
    for (const rows of popoverRows.values()) for (const row of rows) rowReference.delete(row);
    popoverRows.clear();
    mediaLists.clear();
    listsChanged = false;
    hideSpelled = true;
    updateControls();
    flags = {
      outlines: isBackpack ? /^\/(?:profiles?|id|stats|classifieds|item|inventory|backpack|overview)(?:\/|$)/.test(key)
        : /^\/(?:listings|classifieds|inventory)(?:\/|$)/.test(key),
      buyOrders: isBackpack && /^\/(?:stats|classifieds)(?:\/|$)/.test(key),
    };
    if (flags.outlines) enqueue(document.body);
    schedule();
    return true;
  }

  const observer = new MutationObserver(records => {
    if (syncRoute() || !flags.outlines) return;
    for (const record of records) {
      const target = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
      const listChanged = flags.buyOrders && intentAttrs.includes(record.attributeName) && target?.matches('.media-list');
      if (record.type !== 'childList' || target !== document.body) enqueue(target, listChanged);
      if (isEveryday && record.attributeName === 'id') {
        for (const row of popoverRows.get(record.oldValue) ?? []) enqueue(row, false);
      }
      if (isEveryday && record.attributeName === 'popover') {
        for (const row of popoverRows.get(target?.id) ?? []) enqueue(row, false);
      }
      for (const node of record.addedNodes) enqueue(node);
      for (const node of record.removedNodes) enqueue(node);
    }
    schedule();
  });
  observer.observe(document.body, { subtree: true, childList: true, characterData: isEveryday,
    attributes: true, attributeOldValue: isEveryday, attributeFilter: [...spellAttrs, ...intentAttrs, 'class',
      'data-listing_comment', 'data-classifieds-order', 'data-item-border-color',
      'id', 'popover', 'data-original-title', 'title', 'href', 'aria-label', 'commandfor', 'interestfor', 'popovertarget'] });
  addEventListener('popstate', syncRoute);
  globalThis.navigation?.addEventListener('currententrychange', syncRoute);
  syncRoute();
})();

export {};
