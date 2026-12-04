(async () => {
  'use strict';
  function parseURL(value, base) {
    if (!value) return null;
    try { return new URL(value, base); } catch { return null; }
  }
  if (globalThis.PriceDBPreferences && !await globalThis.PriceDBPreferences('crateTools')) return;
  const host = 'https://crate.tf';
  const pricedb = 'https://pricedb.io';
  const marker = 'data-pdb-crate';
  const main = document.querySelector('main');
  if (!main) return;

  function itemSku(url) {
    if (url?.origin !== host || url.username || url.password) return;
    const match = /^\/item\/(\d{1,8}-\d{1,2}(?:-c\d{1,8})?)\/?$/.exec(url.pathname);
    return match?.[1].replaceAll('-', ';');
  }

  function itemURL(sku) {
    return `${pricedb}/item/${encodeURIComponent(sku)}`;
  }

  function link(text, url, label = text) {
    const anchor = document.createElement('a');
    anchor.textContent = text;
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.setAttribute('aria-label', label);
    return anchor;
  }

  function dropLookup(row) {
    if (row.hasAttribute(marker)) return [];
    const native = row.matches('a[href]') ? row : row.querySelector(`a[href]:not([${marker}])`);
    const sku = native && itemSku(parseURL(native.getAttribute('href'), host));
    const name = row.querySelector('img[alt]')?.alt.trim();
    if (sku) return [itemURL(sku), `View ${name || 'this item'} on PriceDB`];
    if (!name || name.length > 200 || row.firstElementChild?.nextElementSibling?.textContent.trim() !== name) return [];
    const query = new URL('/search', pricedb);
    query.searchParams.set('q', name);
    return [query.href, `Search PriceDB for ${name}`];
  }

  let panel, sku, timer, compare;
  const drops = new Map();
  function render() {
    timer = undefined;
    const current = itemSku(parseURL(location.href));
    const canonical = document.querySelector('link[rel="canonical"]');
    const heading = main.querySelector('h1');
    const series = current?.split(';')[2]?.slice(1);
    const titleSeries = heading?.textContent.match(/#\s*(\d+)\s*$/)?.[1];
    const next = current && (!canonical || itemSku(parseURL(canonical.href)) === current) &&
      (!series || series === titleSeries) ? heading?.closest('section.surface-panel') : undefined;
    if (next !== panel || current !== sku) {
      compare?.remove();
      for (const anchor of drops.values()) anchor.remove();
      drops.clear();
      compare = undefined;
      panel = next;
      sku = current;
    }
    if (!panel) return;

    const quotes = [...panel.children].find(node => node.matches('.grid') &&
      node.querySelectorAll(':scope > .surface-panel').length === 2);
    if (quotes && compare?.previousElementSibling !== quotes) {
      compare?.remove();
      compare = document.createElement('div');
      compare.setAttribute(marker, 'compare');
      compare.append(link('Compare on PriceDB', itemURL(sku)));
      quotes.after(compare);
    } else if (!quotes) compare?.remove();

    const remaining = new Set(drops.keys());
    for (const contents of panel.querySelectorAll('[data-nosnippet]')) {
      for (const row of [...contents.children]) {
        const [url, label] = dropLookup(row);
        if (!url) continue;
        const anchor = drops.get(row);
        remaining.delete(row);
        if (anchor?.href === url && anchor.isConnected) continue;
        anchor?.remove();
        const lookup = link('PriceDB', url, label);
        lookup.setAttribute(marker, 'drop');
        if (row.matches('a')) row.after(lookup); else row.append(lookup);
        drops.set(row, lookup);
      }
    }
    for (const row of remaining) {
      drops.get(row).remove();
      drops.delete(row);
    }
  }

  function queue() {
    timer ??= setTimeout(render, 0);
  }
  const observer = new MutationObserver(queue);
  observer.observe(main, { childList: true, subtree: true, characterData: true, attributeFilter: ['alt', 'href'] });
  observer.observe(document.head, { childList: true, subtree: true, attributeFilter: ['href'] });
  window.addEventListener('popstate', queue);
  window.addEventListener('pageshow', queue);
  window.navigation?.addEventListener('currententrychange', queue);
  queue();
})();

export {};
