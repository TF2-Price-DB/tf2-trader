(async () => {
  'use strict';

  // Stats URL formats and TF2 defindex aliases: HairGMan killstreak kit additions 0.2.
  const classic = 'https://backpack.tf';
  const next = 'https://next.backpack.tf';
  if (![classic, next].includes(location.origin)) return;
  const prefixes = ['', 'Killstreak ', 'Specialized Killstreak ', 'Professional Killstreak '];
  const labels = ['No Kit', 'Basic', 'Specialized', 'Professional'];
  const aliases = new Map(Object.entries({
    1: 191, 4: 194, 5: 195, 8: 198, 10: 199, 13: 200, 14: 201, 15: 202, 16: 203,
    17: 204, 18: 205, 20: 207, 21: 208, 23: 209, 24: 210, 29: 211, 169: 197, 266: 132,
    294: 160, 832: 811, 833: 812, 834: 813, 1071: 264, 30474: 208,
  }));
  const families = new Map(Object.entries({
    Shotgun: 199, 'Rocket Launcher': 205, Pistol: 209, Scattergun: 200, 'Force-A-Nature': 45,
    'Holy Mackerel': 221, Bat: 190, 'Black Box': 228, 'Flame Thrower': 208, Backburner: 40,
    'Flare Gun': 39, Axtinguisher: 38, 'Grenade Launcher': 206, 'Stickybomb Launcher': 207,
    "Chargin' Targe": 131, Eyelander: 132, Minigun: 202, 'Gloves of Running Urgently': 239,
    'Frontier Justice': 141, "Crusader's Crossbow": 305, 'Medi Gun': 211, Bonesaw: 198,
    Ubersaw: 37, 'Sniper Rifle': 201, Huntsman: 56, SMG: 203, Revolver: 210, Ambassador: 61, Knife: 194,
  }));
  const fabricators = ['', '', '6523', '6526'];
  const knownWeaponSlot = /^(?:primary|secondary|melee|pda)$/;
  const cleanId = value => /^[1-9]\d{0,5}$/.test(value ?? '');
  const pathStats = /^\/stats\/([^/]+)\/([^/]+)\/(Tradable|Non-Tradable)\/(Craftable|Non-Craftable)(?:\/(\d+(?:-\d+)*))?\/?$/;
  const prefixPattern = /^(?:(?:Specialized |Professional )?Killstreak )/;
  const restrictedQualities = new Set(['Normal', 'Decorated Weapon', 'Decorated', 'Community', 'Valve', 'Self-Made']);
  const controlSelector = '.stats-header-controls';
  const itemSelector = '.item[data-base_name]';
  const overviewSelector = '.stats-breadcrumbs';
  const relevant = [controlSelector, itemSelector, overviewSelector].join(', ');
  let navigation, currentKey, pending, request;

  function decode(value) {
    try { return decodeURIComponent(value); } catch { return ''; }
  }

  function pathInfo(url) {
    const match = pathStats.exec(url.pathname);
    if (!match) return;
    const quality = decode(match[1]);
    const item = decode(match[2]);
    if (!quality || !item || /[\u0000-\u001f/\\]/.test(item) || /^\.{1,2}$/.test(item)) return;
    return { quality, item, trade: match[3], craft: match[4], index: match[5] };
  }

  function familyName(name) {
    return name.replace(/^Australium /, '').replace(/^Festive /, '')
      .replace(/^(?:Blood|Gold|Silver|Rust|Carbonado|Diamond) Botkiller (.+) Mk\.(?:II|I)$/, '$1');
  }

  function kitTarget(item) {
    const name = item.dataset.base_name;
    const id = item.dataset.defindex;
    if (/^(?:Festive |\w+ Botkiller )/.test(name)) return families.get(familyName(name));
    return aliases.get(id) ?? (cleanId(id) && id);
  }

  function weaponUrl(path, tier, origin) {
    const item = path.item.replace(prefixPattern, '');
    return `${origin}/stats/${encodeURIComponent(path.quality)}/${encodeURIComponent(prefixes[tier] + item)}` +
      `/${path.trade}/${path.craft}${path.index ? '/' + path.index : ''}`;
  }

  const kitUrl = (tier, id) => `${classic}/stats/Unique/Killstreak%20Kit/Tradable/Non-Craftable/${tier}-${id}`;
  const fabricatorUrl = (tier, id) => `${classic}/stats/Unique/Fabricator/Tradable/Craftable/${fabricators[tier]}-6-${id}`;

  function overviewUrl(id) {
    const breadcrumbs = document.querySelector(overviewSelector);
    const native = breadcrumbs?.querySelector('a[href^="/overview/"], a[href^="https://backpack.tf/overview/"]');
    const href = native ? URL.parse(native.getAttribute('href'), classic) : null;
    const name = href ? decode(href.pathname.slice('/overview/'.length)) : breadcrumbs?.children[1]?.textContent.trim();
    if (!name || /[/\\]/.test(name) || /^\.{1,2}$/.test(name) || (families.has(name) && String(families.get(name)) !== id)) return;
    return new URL(`/overview/${encodeURIComponent(name)}`, classic);
  }

  function addLink(parent, label, href, active = false) {
    const link = document.createElement('a');
    link.className = active ? 'btn btn-default active' : 'btn btn-default';
    link.href = href;
    link.textContent = label;
    if (active) link.setAttribute('aria-current', 'page');
    parent.append(link);
  }

  function addVariants(nav, overview, tier) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn-default';
    button.textContent = 'Load applicable weapons';
    const status = document.createElement('span');
    status.setAttribute('role', 'status');
    const results = document.createElement('div');
    nav.append(button, status, results);
    button.addEventListener('click', async () => {
      if (button.disabled || location.href !== currentKey?.[0]) return;
      button.disabled = true;
      status.textContent = ' Loading applicable weapons…';
      const controller = new AbortController();
      request = controller;
      let loaded = false;
      try {
        const response = await fetch(overview.href, { signal: controller.signal, redirect: 'error' });
        if (!response.ok) throw new Error('Overview unavailable');
        const html = await response.text();
        if (controller.signal.aborted || !nav.isConnected || location.href !== currentKey?.[0]) return;
        // Parse into an inert template; render only verified URLs and plain labels.
        const template = document.createElement('template');
        template.innerHTML = html;
        const name = decode(overview.pathname.split('/').at(-1));
        const seen = new Set();
        for (const anchor of template.content.querySelectorAll('.overview-quality-list a[href]')) {
          const url = URL.parse(anchor.getAttribute('href'), overview);
          const path = url?.origin === classic && pathInfo(url);
          if (!path || restrictedQualities.has(path.quality) || prefixPattern.test(path.item) || familyName(path.item) !== name) continue;
          const target = weaponUrl(path, tier, classic);
          if (!seen.has(target)) addLink(results, anchor.textContent.trim() || path.quality, target);
          seen.add(target);
        }
        loaded = true;
        status.textContent = seen.size ? ` ${seen.size} applicable weapon variants.` : ' No applicable weapon variants confirmed.';
      } catch {
        if (!controller.signal.aborted) status.textContent = ' Could not load applicable weapons. Try again.';
      } finally {
        if (request === controller) request = undefined;
        if (!loaded && !controller.signal.aborted) button.disabled = false;
      }
    });
  }

  function render() {
    pending = undefined;
    const header = document.querySelector(controlSelector);
    const item = document.querySelector(`.stats-header ${itemSelector}`) ??
      document.querySelector(`${itemSelector}:not(.listing *)`);
    const overview = document.querySelector(overviewSelector);
    const key = [location.href, header, item, item?.dataset.base_name, item?.dataset.defindex,
      item?.dataset.ks_tier, item?.dataset.slot, item?.dataset.australium, overview?.textContent,
      overview?.querySelector('a[href*="/overview/"]')?.getAttribute('href')];
    if (currentKey && key.every((value, index) => value === currentKey[index]) && (!navigation || header?.contains(navigation))) return;
    currentKey = key;
    request?.abort();
    navigation?.remove();
    navigation = undefined;
    const url = new URL(location.href);
    if (!header || !/^\/stats(?:\/|$)/.test(url.pathname)) return;
    const path = pathInfo(url);
    const nav = document.createElement('nav');
    nav.className = 'pdb-killstreak-navigation btn-group btn-group-sm';
    nav.setAttribute('aria-label', 'PriceDB killstreak navigation');

    const kit = path?.quality === 'Unique' && path.trade === 'Tradable' && path.craft === 'Non-Craftable' &&
      path.item === 'Killstreak Kit' && /^([123])-([1-9]\d{0,5})$/.exec(path.index ?? '');
    const fabricator = path?.quality === 'Unique' && path.trade === 'Tradable' && path.craft === 'Craftable' &&
      path.item === 'Fabricator' && /^(6523|6526)-6-([1-9]\d{0,5})$/.exec(path.index ?? '');
    if (kit && (!item || item.dataset.base_name === 'Kit')) {
      const [, tier, id] = kit;
      for (const other of [1, 2, 3]) addLink(nav, labels[other], kitUrl(other, id), other === Number(tier));
      if (tier !== '1') addLink(nav, 'Fabricator Stats', fabricatorUrl(tier, id));
      const weaponOverview = url.origin === classic && overviewUrl(id);
      if (weaponOverview) addVariants(nav, weaponOverview, Number(tier));
    } else if (fabricator && (!item || item.dataset.base_name === 'Fabricator')) {
      const [, code, id] = fabricator;
      const tier = fabricators.indexOf(code);
      for (const other of [2, 3]) addLink(nav, labels[other], fabricatorUrl(other, id), other === tier);
      addLink(nav, 'Kit Stats', kitUrl(tier, id));
    } else if (item && knownWeaponSlot.test(item.dataset.slot)) {
      const { base_name: name, australium, ks_tier: tierAttribute } = item.dataset;
      const tier = Number(tierAttribute || 0);
      const weapon = australium === '1' && !name.startsWith('Australium ') ? `Australium ${name}` : name;
      if (!Number.isInteger(tier) || !labels[tier] || !weapon) return;
      if (path && !restrictedQualities.has(path.quality) && path.item === prefixes[tier] + weapon) {
        labels.forEach((label, other) => addLink(nav, label, weaponUrl(path, other, url.origin), other === tier));
      } else if (url.origin === next && /^\/stats\/?$/.test(url.pathname) && url.searchParams.get('item') === name &&
          Number(url.searchParams.get('killstreakTier') ?? 0) === tier &&
          !['0', '7', '8', '9', '15'].includes(url.searchParams.get('quality')) && !url.searchParams.has('texture')) {
        labels.forEach((label, other) => {
          const target = new URL(url);
          if (other === 0) target.searchParams.delete('killstreakTier');
          else target.searchParams.set('killstreakTier', other);
          target.searchParams.delete('sheen');
          target.searchParams.delete('killstreaker');
          addLink(nav, label, other === tier ? url.href : target.href, other === tier);
        });
      } else return;
      const id = kitTarget(item);
      if (tier && id) addLink(nav, 'Kit Stats', kitUrl(tier, id));
    }
    if (nav.childElementCount) {
      header.append(nav);
      navigation = nav;
    }
  }

  function schedule() {
    if (pending === undefined) pending = setTimeout(render, 0);
  }
  new MutationObserver(records => {
    if (location.href !== currentKey?.[0] || records.some(({target, addedNodes, removedNodes}) => {
      const element = target.nodeType === Node.ELEMENT_NODE ? target : target.parentElement;
      if (element?.closest('.pdb-killstreak-navigation')) return false;
      if (element?.closest(relevant)) return true;
      return [...addedNodes, ...removedNodes].some(node => node.nodeType === Node.ELEMENT_NODE &&
        (node.matches(relevant) || node.querySelector(`${controlSelector}, .stats-header, ${overviewSelector}`)));
    })) schedule();
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true,
    attributeFilter: ['class', 'href', 'data-base_name', 'data-defindex', 'data-ks_tier', 'data-slot', 'data-australium'] });
  addEventListener('popstate', schedule);
  globalThis.navigation?.addEventListener('currententrychange', schedule);
  schedule();
})();

export {};
