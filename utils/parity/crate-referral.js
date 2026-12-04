import { toCrateTfItemUrl } from "@cratetf/item-url-codec";

export function crateItemURL(sku) {
  if (typeof sku !== 'string' || !/^\d{1,8};\d{1,2}(?:;[a-z0-9-]+){1,12}$/.test(sku)) return;
  const series = sku.split(';').slice(2).filter(part => /^c\d/.test(part));
  if (series.length !== 1 || !/^c[1-9]\d{0,7}$/.test(series[0])) return;
  const url = new URL(toCrateTfItemUrl(sku));
  url.searchParams.set("r", "bliss");
  return url.href;
}

export function steamCrateSeries(item) {
  if (!Array.isArray(item.tags)) return;
  const tag = item.tags.find(tag => tag?.category === 'Series');
  const tagged = /^(?:series_)?([1-9]\d{0,7})$/i.exec(tag?.internal_name ?? '')?.[1] ??
    /^#([1-9]\d{0,7})$/.exec(tag?.localized_tag_name ?? '')?.[1];
  if (tagged) return tagged;
  const type = item.tags.find(tag => tag?.category === 'Type');
  if (type && /crate|case/i.test(`${type.internal_name ?? ''} ${type.localized_tag_name ?? ''}`)) {
    return /#([1-9]\d{0,7})$/.exec(item.market_hash_name ?? '')?.[1];
  }
}
