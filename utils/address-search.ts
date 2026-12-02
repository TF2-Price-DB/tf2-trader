export function priceDBSearchURL(text: string) {
  const q = text.trim();
  return q ? `https://pricedb.io/search?${new URLSearchParams({ q })}` : "https://pricedb.io/";
}
