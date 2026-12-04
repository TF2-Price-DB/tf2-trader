import "@/styles/backpack-listing-draft.css";
import { listingDraftURL } from "./listing-draft";
import { Currencies } from "@/types";

export const refinedToKeys = (refValue: number, keyValue: number): number => {
  return Math.round((refValue / keyValue) * 10) / 10;
};

export const parseItem = (itemEl: HTMLElement) => {
  const data = itemEl.dataset;
  const details: any = {
    raw: data.price ? parseFloat(data.price) : 0,
    refined: 0,
    currency: "",
    average: 0,
  };

  const pBptf = data.p_bptf || "";
  const match = pBptf.match(/^([\d\.]*)[\-\u2013]?([\d\.]*)? (\w*)/);

  if (match) {
    const currencyNames: Record<string, string> = {
      metal: "metal",
      ref: "metal",
      keys: "keys",
      key: "keys",
    };
    details.value = parseFloat(match[1]);
    details.currency = currencyNames[match[3]] || "";
    details.average = match[2]
      ? (details.value + parseFloat(match[2])) / 2
      : details.value;
  }

  const refStr = data.p_bptf_all || "";
  const matchRef = refStr.replace(/,/g, "").match(/(\d+\.?\d*) ref/);
  const refVal = matchRef ? parseFloat(matchRef[1]) : 0;

  details.refined =
    refVal.toFixed(2) === details.raw.toFixed(2)
      ? details.raw
      : refVal || details.raw;

  return details;
};

export const getKeysListedValue = (items: HTMLElement[], keyValue: number) => {
  let totalRef = 0;
  items.forEach((el) => {
    const listingPrice = el.dataset.listing_price || "";
    const keysMatch = listingPrice.match(/(\d+\.?\d*) keys?/);
    const refMatch = listingPrice.match(/(\d+\.?\d*) ref/);

    const keys = keysMatch ? parseFloat(keysMatch[1]) : 0;
    const ref = refMatch ? parseFloat(refMatch[1]) : 0;
    totalRef += keys * keyValue + ref;
  });
  return refinedToKeys(totalRef, keyValue);
};

const stringToCurrencies = (str: string | undefined): Currencies | null => {
  if (!str) return null;

  const cleaned = str.trim().replace(/\s+/g, " ");
  const prices = cleaned.split(",");
  const currencies: Currencies = {};

  for (const price of prices) {
    const match = price.trim().match(/^(\d+(?:\.\d+)?) (keys?|metal|ref)$/i);
    if (!match) return null;

    const value = parseFloat(match[1]);
    const currency = match[2].toLowerCase();

    const field = currency.startsWith("key") ? "keys" : "metal";
    if (currencies[field] !== undefined) return null;
    currencies[field] = value;
  }

  return Object.keys(currencies).length === 0 ? null : currencies;
};

function nextOrderIntent(listing: HTMLElement, header: Element | null) {
  const sell = header?.querySelector(".text-sell");
  const buy = header?.querySelector(".text-buy");
  if (sell || buy) return sell && buy ? null : sell ? "sell" : "buy";
  for (let parent = listing.parentElement, depth = 0; parent && depth < 5; parent = parent.parentElement, depth++) {
    const headings = [...parent.querySelectorAll("h2, h3, h4, .card__header__title")]
      .filter(node => !node.closest(".listing") && /^(Buy|Sell) Orders\b/i.test(node.textContent.trim()));
    const intents = new Set(headings.map(node => /^Buy/i.test(node.textContent.trim()) ? "buy" : "sell"));
    if (intents.size) return intents.size === 1 ? intents.values().next().value ?? null : null;
  }
  return null;
}

export const processListings = () => {
  const isNext = location.hostname === "next.backpack.tf";
  for (const listing of document.querySelectorAll<HTMLElement>(".listing")) {
    const current = listing.querySelector<HTMLAnchorElement>(".pdb-listing-draft");
    const actions = listing.querySelector(isNext ? ".listing__details__actions" : ".listing-buttons");
    const native = [...(actions ?? (isNext ? listing : null))?.querySelectorAll<HTMLAnchorElement>("a[href]:not(.pdb-listing-draft)") ?? []].find(link => {
      const target = URL.parse(link.href);
      return target?.origin === "https://steamcommunity.com" && /^\/tradeoffer\/new\/?$/.test(target.pathname);
    });
    const item = listing.querySelector<HTMLElement>(".item");
    const header = listing.querySelector(isNext ? ".listing__details__header" : ".listing-title h5");
    const intent = isNext ? nextOrderIntent(listing, header) : item?.dataset.listing_intent ?? null;
    const title = header?.cloneNode(true) as HTMLElement | undefined;
    title?.querySelectorAll(".text-sell, .text-buy, svg, small, .listing__details__actions, .pdb-listing-draft, a[href*='steamcommunity.com/tradeoffer/']").forEach(node => node.remove());
    const name = (title?.textContent?.trim() || item?.dataset.item_name || item?.dataset.name || "").replace(/\s+/g, " ").replace(/\s+\(x\d+\)$/i, "");
    const price = (isNext ? listing.querySelector(".item__price")?.textContent || item?.dataset.listing_price : item?.dataset.listing_price) ?? "";
    const amounts = stringToCurrencies(price.trim());
    const assets = new Set([...listing.querySelectorAll<HTMLAnchorElement>('a[href*="/classifieds/440_"]')]
      .map(link => URL.parse(link.href)).filter(url => url?.origin === location.origin)
      .map(url => /^\/classifieds\/440_(\d+)\/?$/.exec(url!.pathname)?.[1]).filter(Boolean));
    if (!isNext && item?.dataset.id && /^\d+$/.test(item.dataset.id)) assets.add(item.dataset.id);
    const url = native && amounts && (intent === "buy" || assets.size <= 1) && listingDraftURL(native.href, intent, name, amounts, assets.values().next().value);
    if (!url) { current?.remove(); continue; }
    url.searchParams.set("listing_prepare", "1");
    if (current?.href === url.href && current.previousElementSibling === native) continue;
    const link = current ?? document.createElement("a");
    link.className = isNext ? "pdb-listing-draft listing__details__actions__action" : "pdb-listing-draft pdb-listing-draft-classic";
    if (!isNext) {
      const box = getComputedStyle(native);
      if (native.offsetWidth && native.offsetHeight) {
        link.style.setProperty("--pdb-draft-width", `${native.offsetWidth}px`);
        link.style.setProperty("--pdb-draft-height", `${native.offsetHeight}px`);
        link.style.setProperty("--pdb-draft-radius", box.borderRadius);
        link.style.verticalAlign = box.verticalAlign;
      }
    }
    link.href = url.href;
    link.target = "_blank";
    link.rel = "noopener";
    link.referrerPolicy = "origin";
    link.title = "1 Click";
    link.setAttribute("aria-label", "1 Click — prepare Steam offer without sending");
    if (!link.firstChild) {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 16 16");
      svg.setAttribute("aria-hidden", "true");
      const bolt = document.createElementNS(svg.namespaceURI, "path");
      bolt.setAttribute("d", "M8 1 4 9h3l-1 6 6-9H9l2-5z");
      svg.append(bolt);
      link.append(svg);
    }
    native.after(link);
  }
};
