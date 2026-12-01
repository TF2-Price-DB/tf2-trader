(async () => {
  'use strict';
  const { onRoute, watch } = globalThis.PriceDBBackpackTools;
  const skuPattern = /^\d{1,6};\d{1,2}(?:;[a-z0-9]+){0,16}$/i;
  const staleLinks = new WeakMap();
  const preference = 'backpackGraphExpanded';
  const storage = (globalThis.browser ?? globalThis.chrome)?.storage?.local;
  let expanded = true;
  let saved;
  try { expanded = (await storage?.get(preference))?.[preference] !== false; }
  catch { /* Storage unavailable; retain the default. */ }

  function save(show) {
    expanded = show;
    if (storage) saved = Promise.resolve(saved).then(() => storage.set({[preference]: show})).catch(() => {});
  }

  function skuFrom(link, isNext) {
    try {
      const url = new URL(link.getAttribute('href'));
      if (url.origin !== 'https://marketplace.tf' || url.username || url.password) return null;
      let sku;
      if (isNext) {
        const match = /^\/items\/tf2\/([^/]+)\/?$/.exec(url.pathname);
        sku = match && decodeURIComponent(match[1]);
      } else if (/^\/partneritem\/?$/.test(url.pathname) && url.searchParams.getAll('sku').length === 1) {
        sku = url.searchParams.get('sku');
      }
      return sku && skuPattern.test(sku) ? sku : null;
    } catch {
      return null;
    }
  }

  function createPanel(sku, isNext) {
    const href = `https://pricedb.io/api/graph/${encodeURIComponent(sku)}`;
    const panel = document.createElement('div');
    panel.className = isNext ? 'pdb-backpack-graph col-12' : 'pdb-backpack-graph';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    const link = document.createElement('a');
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Open chart on PriceDB.io';
    const controls = document.createElement('div');
    controls.className = 'pdb-graph-controls';
    controls.append(toggle, link);
    panel.append(controls);
    let frame;
    function update(show) {
      if (show && !frame) {
        frame = document.createElement('iframe');
        frame.title = 'PriceDB item price history';
        frame.referrerPolicy = 'no-referrer';
        frame.src = href;
        panel.append(frame);
      } else if (!show) {
        frame?.remove();
        frame = undefined;
      }
      toggle.setAttribute('aria-expanded', String(show));
      toggle.textContent = `${show ? 'Hide' : 'Show'} PriceDB price history`;
    }
    toggle.addEventListener('click', () => {
      const show = toggle.getAttribute('aria-expanded') === 'false';
      save(show);
      update(show);
    });
    update(expanded);
    return panel;
  }

  onRoute(url => (url.hostname === 'backpack.tf' && /^\/stats\/.+/.test(url.pathname)) ||
    (url.hostname === 'next.backpack.tf' && /^\/stats(?:\/|$)/.test(url.pathname)), url => {
    const isNext = url.hostname === 'next.backpack.tf';
    const linkSelector = isNext ? '#content a[href*="marketplace.tf/items/tf2/"]' : 'a.price-box[href*="marketplace.tf/partneritem"]';
    const placement = isNext ? '.card__header__title' : '.stats-graph, .stats-body h2, h2';
    const links = new Map();
    const positions = new Set();
    let timer;
    let panel;
    let displayedSku;

    function render() {
      timer = undefined;
      const skus = new Set();
      for (const [link, href] of links) {
        if (staleLinks.get(link) === href) continue;
        staleLinks.delete(link);
        const sku = skuFrom(link, isNext);
        if (sku) skus.add(sku);
      }
      let anchor;
      for (const node of positions) {
        if (isNext) {
          if (node.textContent.trim() !== 'Suggestions') continue;
          const content = node.closest('#content');
          if (!content) continue;
          anchor = node;
          while (anchor.parentElement !== content) anchor = anchor.parentElement;
          break;
        }
        if (node.matches('.stats-graph')) {
          anchor = node.closest('.guttered') || node;
          break;
        }
        anchor ||= node;
      }
      const sku = skus.size === 1 && skus.values().next().value;
      if (displayedSku !== sku || !anchor) {
        panel?.remove();
        panel = undefined;
      }
      displayedSku = sku;
      if (sku && anchor) {
        panel ||= createPanel(sku, isNext);
        if (anchor.previousElementSibling !== panel) anchor.before(panel);
      }
    }

    const stop = watch(document.body, `${linkSelector}, ${placement}`, element => {
      const source = element.isConnected && !element.closest('.listing') && element.matches(linkSelector);
      const target = element.isConnected && !element.closest('.listing') && element.matches(placement);
      if (!source && !target && !links.has(element) && !positions.has(element)) return;
      if (source) links.set(element, element.getAttribute('href')); else links.delete(element);
      if (target) positions.add(element); else positions.delete(element);
      timer ??= setTimeout(render, 0);
    }, ['href', 'class'], true);

    return () => {
      stop();
      clearTimeout(timer);
      if (isNext) {
        // Nuxt can change the route before replacing the old item DOM.
        for (const [link, href] of links) staleLinks.set(link, href);
      }
      panel?.remove();
    };
  });
})();

export {};
