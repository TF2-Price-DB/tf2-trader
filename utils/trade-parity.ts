export function pickExactMetal<T extends { name: string; id: string; uncraftable?: boolean }>(
  inventory: T[], refined: number, locked = new Set<string>(),
): T[] | null {
  if (!Number.isFinite(refined) || refined < 0) return null;
  let remaining = Math.round(refined * 9);
  const picked: T[] = [];
  const seen = new Set(locked);
  for (const [name, value] of [["Refined Metal", 9], ["Reclaimed Metal", 3], ["Scrap Metal", 1]] as const) {
    for (const item of inventory) {
      if (remaining < value) break;
      if (item.name !== name || item.uncraftable || seen.has(item.id)) continue;
      picked.push(item);
      seen.add(item.id);
      remaining -= value;
    }
  }
  return remaining === 0 ? picked : null;
}

export function activeTradeApp(inventoryId: string, icon: string, options: string[], forItem: string): string {
  const apps = [...new Set(options)];
  return /^inventory_\d+_(\d+)_\d+$/.exec(inventoryId)?.[1] ??
    /\/(?:apps|steamcommunity\/public\/images\/apps)\/(\d+)(?:\/|$)/.exec(icon)?.[1] ??
    /^(\d+)_\d+_\d+$/.exec(forItem)?.[1] ??
    (apps.length === 1 ? apps[0] : "");
}

export function tradeAssetFromId(id: string): [string, string, string] | undefined {
  const match = /^item(\d+)_(\d+)_(\d+)$/.exec(id);
  if (match) return [match[1], match[2], match[3]];
}
