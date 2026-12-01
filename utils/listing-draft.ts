const account = /^[1-9]\d{0,9}$/;
const asset = /^[1-9]\d{0,19}$/;
const steamBase = 76561197960265728n;

export function readListingDraft(params: URLSearchParams) {
  const fields = ["partner", "token", "listing_intent", "listing_currencies_keys", "listing_currencies_metal", "for_item", "listing_item_name"];
  if (fields.some(key => params.getAll(key).length > 1)) return null;
  const [partner, token, intent, rawKeys, rawMetal, forItem, rawName] = fields.map(key => params.get(key));
  const keys = Number(rawKeys ?? "0"), metal = Number(rawMetal ?? "0");
  const fraction = (rawMetal ?? "").split(".")[1] ?? "";
  const assetId = /^440_2_([1-9]\d{0,19})$/.exec(forItem ?? "")?.[1] ?? null;
  const name = rawName?.trim() || null;
  if (!partner || !account.test(partner) || Number(partner) > 4294967295 ||
      (token !== null && !/^[\w-]{1,64}$/.test(token)) ||
      (intent !== "0" && intent !== "1") || !/^\d{1,4}$/.test(rawKeys ?? "0") ||
      !/^\d{1,4}(?:\.\d{1,2})?$/.test(rawMetal ?? "0") || Number(fraction.padEnd(2, "0")) % 11 !== 0 || Number(fraction.padEnd(2, "0")) > 88 ||
      (!keys && !metal) || (forItem !== null && (!assetId || !validAsset(assetId) || intent !== "1")) ||
      (name && (name.length > 256 || /[\u0000-\u001f]/.test(name))) || (!assetId && !name)) return null;
  return { partner, intent, keys, metal, assetId, name };
}

export function listingDraftURL(href: string, intent: string | null, name: string, currencies: { keys?: number; metal?: number }, assetId?: string) {
  const url = URL.parse(href);
  if (!url || url.origin !== "https://steamcommunity.com" || url.username || url.password ||
      !/^\/tradeoffer\/new\/?$/.test(url.pathname) || (intent !== "buy" && intent !== "sell") ||
      [...url.searchParams.keys()].some(key => key.startsWith("tscript_") || key.startsWith("listing_"))) return null;
  const params = url.searchParams;
  if (assetId && intent === "sell") {
    const existing = params.getAll("for_item");
    const proposed = `440_2_${assetId}`;
    if (existing.length && (existing.length !== 1 || existing[0] !== proposed)) return null;
    params.set("for_item", proposed);
  }
  params.set("listing_intent", intent === "sell" ? "1" : "0");
  if (name) params.set("listing_item_name", name);
  if (currencies.keys) params.set("listing_currencies_keys", String(currencies.keys));
  if (currencies.metal) params.set("listing_currencies_metal", String(currencies.metal));
  return readListingDraft(params) ? url : null;
}

const standardKey = "Mann Co. Supply Crate Key";

export function pickListingItem<T extends { id: string; name: string; uncraftable?: boolean; commodity?: boolean }>(
  items: T[], name: string, assetId: string | null, locked: ReadonlySet<string> = new Set(),
): T | undefined {
  const eligible = (item: T) => !locked.has(item.id) && (!name || item.name === name) &&
    (name !== standardKey || !item.uncraftable);
  const exact = assetId && items.find(item => item.id === assetId);
  if (exact) return eligible(exact) ? exact : undefined;
  if (!name) return;
  const matches = items.filter(eligible);
  if (!assetId && matches.length === 1) return matches[0];
  return matches.find(item => !item.uncraftable && (name === standardKey || item.commodity));
}

export function validAsset(id: string) {
  return typeof id === "string" && asset.test(id) && BigInt(id) <= 18446744073709551615n;
}

type DraftItem = { appid: string | number; contextid: string | number; assetid: string; amount: string | number };
type Draft = Record<"me" | "them", { assets: DraftItem[]; currency: unknown[] }>;

export function canPrepareDraft(status: unknown, partnerSteamId: string, partner: string, preloaded?: string | null): status is Draft {
  if (!account.test(partner) || Number(partner) > 4294967295 || String(steamBase + BigInt(partner)) !== partnerSteamId) return false;
  const draft = status as Partial<Draft> | null;
  const { me, them } = draft ?? {};
  if (!me || !them || !Array.isArray(me.assets) || me.assets.length || !Array.isArray(them.assets) ||
      !Array.isArray(me.currency) || me.currency.length || !Array.isArray(them.currency) || them.currency.length) return false;
  const item = them.assets[0];
  return them.assets.length === 0 || Boolean(them.assets.length === 1 && preloaded && item &&
    String(item.assetid) === preloaded && Number(item.appid) === 440 && Number(item.contextid) === 2 && Number(item.amount) === 1);
}

export function applyDraft(status: Draft, mine: DraftItem[], theirs: DraftItem[], refresh: () => void) {
  const oldMine = status.me.assets.slice(), oldTheirs = status.them.assets.slice();
  status.me.assets.splice(0, status.me.assets.length, ...mine);
  status.them.assets.splice(0, status.them.assets.length, ...theirs);
  try { refresh(); } catch (error) {
    status.me.assets.splice(0, status.me.assets.length, ...oldMine);
    status.them.assets.splice(0, status.them.assets.length, ...oldTheirs);
    try { refresh(); } catch { /* Steam may still be unavailable. */ }
    throw error;
  }
}
