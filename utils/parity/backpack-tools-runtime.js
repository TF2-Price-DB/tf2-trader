(() => {
  'use strict';
  if (globalThis.PriceDBBackpackTools) return;

  function onRoute(matches, start) {
    let previous;
    let stop;
    const update = () => {
      const url = new URL(location.href);
      const key = url.origin + url.pathname + url.search;
      if (key === previous) return;
      previous = key;
      stop?.();
      stop = matches(url) ? start(url) : undefined;
    };
    window.addEventListener('popstate', update);
    window.addEventListener('pageshow', update);
    if (window.navigation) {
      window.navigation.addEventListener('currententrychange', update);
    } else if (new URL(location.href).hostname === 'next.backpack.tf') {
      // Older Firefox does not expose Navigation; Nuxt renders after a route change.
      new MutationObserver(update).observe(document.body, { childList: true, subtree: true });
    }
    update();
  }

  function watch(root, selector, handle, attributes = [], descendants = false) {
    const scans = new Map();
    const pending = new Set();
    let timer;
    function scan(element) {
      if (element.nodeType === Node.ELEMENT_NODE) scans.set(element, null);
    }
    function schedule() {
      if (timer === undefined && (scans.size || pending.size)) timer = setTimeout(flush, 0);
    }
    function flush() {
      timer = undefined;
      const deadline = performance.now() + 6;
      for (let steps = 0; steps < 250 && performance.now() < deadline; steps++) {
        if (pending.size) {
          const element = pending.values().next().value;
          pending.delete(element);
          handle(element);
          continue;
        }
        if (!scans.size) break;
        const [element, walker] = scans.entries().next().value;
        const current = walker ? walker.nextNode() : element;
        if (!current) {
          scans.delete(element);
          continue;
        }
        if (!walker) scans.set(element, document.createTreeWalker(element, NodeFilter.SHOW_ELEMENT));
        if (current.matches(selector)) handle(current);
      }
      schedule();
    }
    const observer = new MutationObserver(records => {
      for (const record of records) {
        const target = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
        const match = descendants ? target?.closest(selector) : target?.matches(selector) && target;
        if (match) pending.add(match);
        // A node that lost the selector still needs to release its prior enhancement.
        if (record.type === 'attributes' && target) pending.add(target);
        for (const element of record.addedNodes) scan(element);
        for (const element of record.removedNodes) scan(element);
      }
      schedule();
    });
    observer.observe(root, {
      childList: true, subtree: true, characterData: descendants,
      ...(attributes.length && { attributeFilter: attributes }),
    });
    scan(root);
    schedule();
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }

  globalThis.PriceDBBackpackTools = { onRoute, watch };
})();

export {};
