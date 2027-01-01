export function addressSearchURL(text: string) {
  const q = text.trim();
  const crateTerm = q.match(/^cratetf\s+(.+)$/i)?.[1];
  if (crateTerm) return `https://crate.tf/items?${new URLSearchParams({ search: crateTerm })}`;
  return q ? `https://pricedb.io/search?${new URLSearchParams({ q })}` : "https://pricedb.io/";
}
