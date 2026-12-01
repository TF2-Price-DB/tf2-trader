import "@/styles/listing-draft.css";
import { applyDraft, canPrepareDraft, identifyDraftCrate, pickListingItem, readListingDraft, validAsset } from "@/utils/listing-draft";
import { pickExactMetal } from "@/utils/trade-parity";
import { startLiveValuePanel } from "@/utils/trade-panel";
import { getSettingsFromBridge } from "@/utils/settings-bridge";
import { ParsedItem, SteamRgEntry } from "@/types";

export default defineContentScript({
  matches: ["https://steamcommunity.com/tradeoffer/new*"],
  world: "MAIN",
  runAt: "document_idle",
  async main() {
    const settings = await getSettingsFromBridge();
    if (!settings.sites.steamTradeOfferNew) return;

    const params = new URLSearchParams(location.search);

    function toTradeItem(assetId: string) {
      return { appid: 440, contextid: "2", amount: 1, assetid: assetId };
    }

    // Start on every tradeoffer/new page — no listing params required.
    startLiveValuePanel();

    // Don't run if user is using instant-trade-offer (EurekaEffect/Brom127) script
    if (
      params.has("tscript_id") ||
      params.has("tscript_price") ||
      params.has("tscript_name")
    )
      return;

    // Only run the auto-build flow when opened from a backpack.tf listing link.
    if (
      !params.has("listing_currencies_metal") &&
      !params.has("listing_currencies_keys")
    )
      return;

    const listing = readListingDraft(params);
    if (!listing || !/^\/tradeoffer\/new\/?$/.test(location.pathname)) return;
    const { intent, keys: keysNeeded, metal: metalNeeded, name: itemName, assetId: forItem, partner } = listing;

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    const waitFor = (ms: number) => new Promise((res) => setTimeout(res, ms));

    async function waitForGlobal<T>(
      getter: () => T | undefined,
      timeout = 15000,
    ): Promise<T> {
      const start = Date.now();
      while (Date.now() - start < timeout) {
        const val = getter();
        if (val !== undefined) return val;
        await waitFor(200);
      }
      throw new Error("Timeout waiting for Steam globals");
    }

    function throwError(msg: string): never { throw new Error(msg); }

    // -------------------------------------------------------------------------
    // Inventory loading
    // -------------------------------------------------------------------------

    function nameFromDescription(desc: any): string {
      let name: string = desc.market_hash_name || desc.name || "";

      if (desc.descriptions) {
        for (const d of desc.descriptions) {
          if (!d.value) continue;
          if (d.value === "( Not Usable in Crafting )") {
            name = "Non-Craftable " + name;
          } else if (d.value.startsWith("\u2605 Unusual Effect: ")) {
            const effect = d.value.substring("\u2605 Unusual Effect: ".length);
            name = name.replace("Unusual", effect);
          }
        }
      }

      return normalizeName(name);
    }

    function normalizeName(name: string) {
      return name.replace(/\s+/g, " ").replace("Series #", "#").trim();
    }

    async function fetchInventory(
      steamId: string,
    ): Promise<{ items: ParsedItem[]; rgMap: Record<string, SteamRgEntry> }> {
      const url = new URL(`https://steamcommunity.com/inventory/${steamId}/440/2?count=2000&l=english`);
      const assets: any[] = [], descriptions: any[] = [];
      const cursors = new Set<string>();
      try {
        for (let page = 0; ; page++) {
          const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
          if (!res.ok) throw res.status;
          const body = await res.json();
          assets.push(...(body.assets ?? []));
          descriptions.push(...(body.descriptions ?? []));
          if (!body.more_items || body.more_items === '0') break;
          const cursor = body.last_assetid;
          if (page >= 5 || !validAsset(cursor) || cursors.has(cursor)) throw new Error("Steam inventory pagination did not finish");
          cursors.add(cursor);
          url.searchParams.set("start_assetid", cursor);
        }
      } catch (err) {
        throwError(`Could not fetch inventory: ${err}`);
      }

      const descMap: Record<string, any> = {};
      for (const desc of descriptions) {
        const key = `${desc.classid}_${desc.instanceid ?? "0"}`;
        descMap[key] = desc;
      }

      const items: ParsedItem[] = [];
      const rgMap: Record<string, SteamRgEntry> = {};

      for (const asset of assets) {
        const key = `${asset.classid}_${asset.instanceid ?? "0"}`;
        const desc = descMap[key] ?? {};
        const id = asset.assetid;
        if (!validAsset(id) || rgMap[id] || Number(asset.amount ?? 1) !== 1 || Number(desc.tradable) !== 1) continue;
        items.push({ id, name: nameFromDescription(desc), commodity: Number(desc.commodity) === 1, crate: identifyDraftCrate(desc),
          uncraftable: Array.isArray(desc.descriptions) && desc.descriptions.some((line: { value?: string }) => /not usable in crafting/i.test(line.value ?? "")),
        });
        // Build a Steam-compatible rgInventory entry.
        // Steam's UpdateSlots accesses entry.rgItem — Steam sets this as a
        // self-reference (the merged entry IS the item description).
        const entry: SteamRgEntry = {
          ...desc,
          id,
          assetid: id,
          classid: asset.classid,
          instanceid: asset.instanceid ?? "0",
          amount: asset.amount ?? "1",
          appid: 440,
          contextid: "2",
        };
        // rgItem is a self-reference — Steam's UpdateSlots reads e.g.
        // entry.rgItem.market_hash_name, which resolves via entry.market_hash_name
        entry.rgItem = entry;
        rgMap[id] = entry;
      }

      return { items, rgMap };
    }

    async function loadBothInventories(): Promise<
      [
        ParsedItem[],
        ParsedItem[],
        Record<string, SteamRgEntry>,
        Record<string, SteamRgEntry>,
      ]
    > {
      const win = window as any;

      // Wait for Steam's global user objects
      const UserYou = await waitForGlobal<any>(() => win.UserYou);
      const UserThem = await waitForGlobal<any>(() => win.UserThem);
      const partnerSteamId: string =
        win.g_ulTradePartnerSteamID?.toString() ??
        (await waitForGlobal<string>(() =>
          win.g_ulTradePartnerSteamID?.toString(),
        ));

      const mySteamId: string = UserYou?.strSteamId;
      if (!mySteamId) throwError("Could not determine your Steam ID");
      if (!partnerSteamId) throwError("Could not determine partner Steam ID");

      if (!canPrepareDraft(win.g_rgCurrentTradeStatus, partnerSteamId, partner, forItem)) throwError("The partner or draft changed. No items were added.");
      const [mine, theirs] = await Promise.all([
        fetchInventory(mySteamId),
        fetchInventory(partnerSteamId),
      ]);
      return [mine.items, theirs.items, mine.rgMap, theirs.rgMap];
    }

    // -------------------------------------------------------------------------
    // Currency picking
    // -------------------------------------------------------------------------

    /**
     * Converts picked currency items back to a { keys, metal } summary so we
     * can compare against the listing's requested amounts.
     */
    function pickedCurrencyValue(items: ParsedItem[]): {
      keys: number;
      metal: number;
    } {
      let keys = 0;
      let totalScrap = 0;
      for (const item of items) {
        if (item.name === "Mann Co. Supply Crate Key") keys++;
        else if (item.name === "Refined Metal") totalScrap += 9;
        else if (item.name === "Reclaimed Metal") totalScrap += 3;
        else if (item.name === "Scrap Metal") totalScrap += 1;
      }
      return { keys, metal: totalScrap / 9 };
    }

    /**
     * Validates that the picked currency matches the listing exactly.
     * Metal comparison uses scrap-level integer math to avoid float drift
     * (e.g. 1.33 ref == 12 scrap).  Shows a non-blocking alert if there's a
     * mismatch so the user can review before sending.
     */
    function validateCurrencyMatch(
      picked: ParsedItem[],
      requestedKeys: number,
      requestedMetal: number,
    ): void {
      const { keys: pickedKeys, metal: pickedMetal } =
        pickedCurrencyValue(picked);

      const requestedScrap = Math.round(requestedMetal * 9);
      const pickedScrap = Math.round(pickedMetal * 9);

      const keyMismatch = pickedKeys !== requestedKeys;
      const metalMismatch = pickedScrap !== requestedScrap;

      if (!keyMismatch && !metalMismatch) return;

      throwError("The available currency does not match the listing price.");
    }

    // Fetch asset IDs committed to pending outgoing trade offers so we can
    // avoid re-selecting those same currency items.  Parses assetid patterns
    // from Steam's embedded JavaScript on the sent-offers page.  Fails silently
    // — if the page is unreachable or contains no parseable data the caller
    // receives an empty set and falls through without disruption.
    async function fetchSentOfferAssetIds(): Promise<Set<string>> {
      try {
        const res = await fetch(
          "https://steamcommunity.com/tradeoffer/sentoffers/",
          { credentials: "include" },
        );
        if (!res.ok) return new Set();
        const html = await res.text();
        const ids = new Set<string>();
        for (const m of html.matchAll(/"assetid"\s*:\s*"(\d+)"/g)) {
          ids.add(m[1]);
        }
        return ids;
      } catch {
        return new Set();
      }
    }

    function pickCurrencyItems(
      inventory: ParsedItem[],
      keys: number,
      metal: number,
      lockedAssetIds: Set<string> = new Set(),
    ): ParsedItem[] {
      const invKeys = inventory.filter(item => item.name === "Mann Co. Supply Crate Key" && !lockedAssetIds.has(item.id));
      if (invKeys.length < keys) throwError("Insufficient Keys in inventory");
      const picked = pickExactMetal(inventory, metal, lockedAssetIds);
      if (!picked) throwError("Cannot make the exact listing price with available craftable metal. No currency was added.");
      return [...invKeys.slice(0, keys), ...picked];
    }

    // -------------------------------------------------------------------------
    // Main flow
    // -------------------------------------------------------------------------

    const panel = document.createElement("div");
    panel.className = "tf2trader-draft-controls";
    const prepare = document.createElement("button");
    prepare.type = "button";
    prepare.textContent = "Prepare listing draft";
    const feedback = document.createElement("div");
    feedback.setAttribute("role", "status");
    panel.append(prepare, feedback);
    const anchor = document.querySelector("#inventory_box");
    if (anchor) anchor.before(panel); else document.body.prepend(panel);

    async function prepareOffer() {
      if (prepare.disabled) return;
      prepare.disabled = true;
      feedback.textContent = "Checking Steam inventories…";
      const w = window as any;
      try {
        const draft = await waitForGlobal(() => w.g_rgCurrentTradeStatus?.me?.assets ? w.g_rgCurrentTradeStatus : undefined);
        const partnerId = await waitForGlobal<string>(() => w.g_ulTradePartnerSteamID?.toString());
        if (!canPrepareDraft(draft, partnerId, partner, forItem) || w.g_bReadOnly) throwError("The partner does not match or the trade already contains other items.");

        console.log("[tf2-trader] Loading inventories...");
        const [myInventory, theirInventory, myRgMap, theirRgMap] =
          await loadBothInventories();
        console.log("[tf2-trader] My inventory:", myInventory.length, "items");
        console.log(
          "[tf2-trader] Their inventory:",
          theirInventory.length,
          "items",
        );

        console.log(
          "[tf2-trader] Checking pending sent offers for locked items...",
        );
        const lockedAssetIds = await fetchSentOfferAssetIds();
        if (lockedAssetIds.size > 0) {
          console.log(
            `[tf2-trader] ${lockedAssetIds.size} assetids locked in pending offers — will skip those.`,
          );
        }

        const itemsToGive: ReturnType<typeof toTradeItem>[] = [];
        let substituted = false;
        const itemsToReceive: ReturnType<typeof toTradeItem>[] = [];

        if (intent === "1") {
          // Sell listing — they are selling, we are buying their item
          const listedItem = pickListingItem(theirInventory, normalizeName(itemName ?? ""), forItem);
          if (!listedItem) {
            throwError("The exact listing item could not be verified in the partner's inventory.");
          }
          substituted = Boolean(forItem && listedItem.id !== forItem);
          itemsToReceive.push(toTradeItem(listedItem.id));

          // Add our currency — skip items already in pending sent offers
          const currencyItems = pickCurrencyItems(
            myInventory,
            keysNeeded,
            metalNeeded,
            lockedAssetIds,
          );
          console.log(
            "[tf2-trader] Currency items to give:",
            currencyItems.map((i) => i.name),
          );

          // Validate that what we picked matches the listing exactly
          validateCurrencyMatch(currencyItems, keysNeeded, metalNeeded);

          currencyItems.forEach((i) => itemsToGive.push(toTradeItem(i.id)));
        } else if (intent === "0") {
          // Buy listing — they are buying, we are selling our item + receiving currency
          const listedItem = pickListingItem(myInventory, normalizeName(itemName ?? ""), null, lockedAssetIds);
          if (!listedItem) throwError("No unique unlocked item matches this listing. Select it manually in Steam.");
          itemsToGive.push(toTradeItem(listedItem.id));

          // Add their currency
          const currencyItems = pickCurrencyItems(
            theirInventory,
            keysNeeded,
            metalNeeded,
          );
          console.log(
            "[tf2-trader] Currency items to receive:",
            currencyItems.map((i) => i.name),
          );

          // Validate that what we picked matches the listing exactly
          validateCurrencyMatch(currencyItems, keysNeeded, metalNeeded);

          currencyItems.forEach((i) => itemsToReceive.push(toTradeItem(i.id)));
        } else {
          throwError("Unknown listing_intent value");
        }

        console.log("[tf2-trader] itemsToGive:", itemsToGive);
        console.log("[tf2-trader] itemsToReceive:", itemsToReceive);

        const win2 = window as any;

        // Trigger Steam to load both inventories
        console.log("[tf2-trader] Triggering inventory loads...");
        const UserYou = await waitForGlobal<any>(() => win2.UserYou);
        const UserThem = await waitForGlobal<any>(() => win2.UserThem);
        const partnerSteamId = win2.g_ulTradePartnerSteamID?.toString();
        const mySteamId: string = UserYou.strSteamId;

        await waitForGlobal<any>(() =>
          UserYou.rgContexts?.["440"] ? true : undefined,
        );
        if (!UserYou.rgContexts?.["440"]?.["2"]?.inventory?.rgInventory) {
          UserYou.getInventory(440, 2);
        }

        UserThem.LoadForeignAppContextData(partnerSteamId, 440, 2);
        await waitForGlobal<any>(() =>
          UserThem.rgContexts?.["440"]?.["2"] ? true : undefined,
        );
        if (UserThem.cLoadsInFlight === 0) {
          UserThem.loadInventory(440, 2);
        }

        console.log("[tf2-trader] Waiting for Steam inventory caches...");
        await waitForGlobal<any>(() => {
          const youInv =
            UserYou.rgContexts?.["440"]?.["2"]?.inventory?.rgInventory;
          const themInv =
            UserThem.rgContexts?.["440"]?.["2"]?.inventory?.rgInventory;
          return youInv && themInv ? true : undefined;
        }, 30000);
        const youCache = UserYou.rgContexts["440"]["2"].inventory.rgInventory;
        const themCache = UserThem.rgContexts["440"]["2"].inventory.rgInventory;
        console.log(
          "[tf2-trader] Inventory caches ready:",
          Object.keys(youCache).length,
          "vs",
          Object.keys(themCache).length,
        );

        // -----------------------------------------------------------------------
        // Ensure every trade item has a DOM element.
        //
        // Steam's UpdateSlots calls user.findAssetElement(appid, contextid, id),
        // which resolves to document.getElementById('item_STEAMID_440_2_ASSETID').
        // Items not rendered in the inventory panel have no such element, causing
        // "Cannot read properties of undefined (reading 'rgItem')".
        //
        // For each missing element we:
        //   1. Try inventory.BuildItemElement(item) — creates a proper Steam element
        //   2. Fall back to a minimal <div> with rgItem set manually
        //
        // We also inject missing assetids into the rgInventory caches so Steam's
        // item-description lookups inside BuildItemElement work.
        // -----------------------------------------------------------------------

        // Off-screen container for item elements that Steam hasn't rendered yet.
        // We must NOT use display:none on the elements themselves — Steam's
        // PutItemInSlot moves them into the trade slot without changing display,
        // so a hidden element stays invisible in the slot (blank box).
        let offscreenContainer = document.getElementById(
          "tf2trader-items",
        ) as HTMLElement | null;
        if (!offscreenContainer) {
          offscreenContainer = document.createElement("div");
          offscreenContainer.id = "tf2trader-items";
          offscreenContainer.style.cssText =
            "position:fixed;left:-9999px;top:-9999px;width:0;height:0;overflow:hidden;pointer-events:none;";
          document.body.appendChild(offscreenContainer);
        }

        function ensureItemElement(
          user: any,
          steamId: string,
          cache: Record<string, any>,
          rgMap: Record<string, SteamRgEntry>,
          assetid: string,
        ) {
          // Inject into rgInventory if missing — use the actual rgMap object,
          // not a copy, so any property writes (like .element) persist in cache
          if (!cache[assetid]) {
            if (!rgMap[assetid]) {
              console.warn(`[tf2-trader] No data for assetid ${assetid}`);
              return;
            }
            cache[assetid] = rgMap[assetid];
          }

          const itemData = cache[assetid];
          const elId = `item_${steamId}_440_2_${assetid}`;

          // If there's already a DOM element (Steam rendered it in the inventory
          // panel), nothing to do — it'll be found by getElementById.
          if (document.getElementById(elId)) return;

          // Prepare itemData fields Steam expects on rgInventory entries
          if (!itemData.homeElement) itemData.homeElement = offscreenContainer;
          if (!itemData.rgItem) itemData.rgItem = itemData;
          itemData.id = assetid;
          itemData.appid = 440;
          itemData.contextid = "2";
          itemData.unknown = false;
          if (itemData.is_stackable === undefined) itemData.is_stackable = false;

          // Try Steam's BuildItemElement — produces a properly styled item card
          try {
            const inv = user.getInventory?.(440, 2);
            if (inv?.BuildItemElement) {
              const el = inv.BuildItemElement(itemData);
              if (el) {
                if (el.id !== elId) el.id = elId;
                // Place in off-screen container (NOT display:none) so it's
                // visible when Steam moves it into the trade slot
                offscreenContainer!.appendChild(el);
                if (!itemData.element) itemData.element = el;
                console.log(`[tf2-trader] BuildItemElement created: ${elId}`);
                return;
              }
            }
          } catch (e) {
            console.warn(
              `[tf2-trader] BuildItemElement failed for ${assetid}:`,
              e,
            );
          }

          // Manual fallback — bare div, still in off-screen container not hidden
          const el = document.createElement("div");
          el.id = elId;
          (el as any).rgItem = itemData;
          itemData.element = el;
          offscreenContainer!.appendChild(el);
          console.log(`[tf2-trader] Manual element created: ${elId}`);
        }

        for (const a of itemsToGive) {
          ensureItemElement(UserYou, mySteamId, youCache, myRgMap, a.assetid);
        }
        for (const a of itemsToReceive) {
          ensureItemElement(
            UserThem,
            partnerSteamId,
            themCache,
            theirRgMap,
            a.assetid,
          );
        }

        const current = win2.g_rgCurrentTradeStatus;
        if (current !== draft || win2.g_bReadOnly || win2.UserThem?.strSteamId !== partnerId ||
            !canPrepareDraft(current, partnerId, partner, forItem) || typeof win2.RefreshTradeStatus !== "function") {
          throwError("The Steam draft changed while loading. No items were added.");
        }
        const ids = [...itemsToGive, ...itemsToReceive].map(item => item.assetid);
        if (new Set(ids).size !== ids.length) throwError("Duplicate assets in draft.");
        applyDraft(current, itemsToGive, itemsToReceive, () => win2.RefreshTradeStatus(current, true));
        feedback.textContent = substituted
          ? "The listed asset was unavailable. Draft uses one identical commodity instead. Review both sides before sending."
          : "Draft ready. Review both sides and send it yourself in Steam.";
      } catch (error) {
        feedback.textContent = error instanceof Error ? error.message : "Could not prepare the draft. Review it in Steam.";
        prepare.disabled = false;
      }
    }
    prepare.addEventListener("click", event => { if (event.isTrusted) void prepareOffer(); });
    const source = URL.parse(document.referrer)?.origin;
    if (params.getAll("listing_prepare").length === 1 && params.get("listing_prepare") === "1" &&
        (source === "https://backpack.tf" || source === "https://next.backpack.tf")) void prepareOffer();
  },
});
