import { crateItemURL } from "@/utils/parity/crate-referral.js";
import { createEffectCache } from "@/utils/parity/steam-items-effects.js";
import { addressSearchURL } from "@/utils/address-search";

export default defineBackground(() => {
  const effectCacheKey = "pdbSteamEffectsV1";
  const getSteamEffects = createEffectCache({
    load: async () => (await browser.storage.local.get(effectCacheKey))[effectCacheKey],
    save: (value: unknown) => browser.storage.local.set({ [effectCacheKey]: value }),
  });
  browser.omnibox?.setDefaultSuggestion({ description: "Search PriceDB, or type cratetf followed by a search term" });
  browser.omnibox?.onInputEntered.addListener((text, disposition) => {
    const url = addressSearchURL(text);
    const navigation = disposition === "currentTab" ? browser.tabs.update({ url })
      : browser.tabs.create({ url, active: disposition !== "newBackgroundTab" });
    void navigation.catch(() => {});
  });

  // Proxy PriceDB requests from content scripts running in world:MAIN.
  // Those scripts are subject to the host page's CSP and cannot fetch
  // external URLs directly; the background service worker is not.
  //
  // Must use the explicit sendResponse + `return true` pattern — returning a
  // Promise from an async listener is unreliable when other extensions (e.g.
  // Steam Inventory Helper) also have onMessage listeners, causing the channel
  // to close before the response arrives.
  browser.runtime.onMessage.addListener(
    (
      message: unknown,
      _sender: unknown,
      sendResponse: (r: unknown) => void,
    ) => {
      const msg = message as { type?: string; sku?: string; query?: string; baseSku?: string };

      if (msg?.type === "pricedb_steam_effects") {
        void getSteamEffects().then(sendResponse, () => sendResponse(null));
        return true;
      }

      if (msg?.type === "pricedb_fetch" && msg.sku) {
        fetch(`https://pricedb.io/api/item/${encodeURIComponent(msg.sku)}`)
          .then(async (res) => {
            if (!res.ok) {
              sendResponse(null);
              return;
            }
            const data = await res.json();
            const price = data?.price ?? data?.sell ?? data;
            const keys = typeof price?.keys === "number" ? price.keys : 0;
            const metal = typeof price?.metal === "number" ? price.metal : 0;
            sendResponse(keys === 0 && metal === 0 ? null : { keys, metal });
          })
          .catch(() => sendResponse(null));
        return true;
      }

      if (msg?.type === "pricedb_search" && msg.query) {
        // "Mann Co. Supply Crate Series #75" → "Mann Co. Supply Crate #75"
        const q = (msg.query as string).replace(/\bSeries\s+(?=#\d)/i, "");
        fetch(`https://pricedb.io/api/search?q=${encodeURIComponent(q)}&limit=5`)
          .then(async (res) => {
            if (!res.ok) {
              sendResponse(null);
              return;
            }
            const data = await res.json();
            const results: any[] = data?.data?.results ?? [];
            if (results.length === 0) { sendResponse(null); return; }
            // Prefer the first result that has a series suffix (;cNNN) in its SKU.
            // Fall back to the first result if none has one.
            const withSeries = results.find((r: any) => typeof r.sku === "string" && /;c\d+/.test(r.sku));
            const item = withSeries ?? results[0];
            const normalize = (name: string) => name.replace(/\bSeries\s+(?=#\d)/i, "").trim().toLowerCase();
            const exact = results.filter(r => typeof r?.name === "string" && normalize(r.name) === normalize(q));
            const exactCrateSku = data?.data?.hasMore === false && exact.length === 1 && crateItemURL(exact[0].sku)
              ? exact[0].sku as string : undefined;
            const price = item.sell ?? item.buy ?? {};
            const keys = typeof price?.keys === "number" ? price.keys : 0;
            const metal = typeof price?.metal === "number" ? price.metal : 0;
            sendResponse(
              keys === 0 && metal === 0 ? null : { keys, metal, sku: item.sku, exactCrateSku },
            );
          })
          .catch(() => sendResponse(null));
        return true;
      }

      return false; // not our message
    },
  );
});
