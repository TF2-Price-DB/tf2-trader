import "@/styles/merchant-comparison.css";
import { getSettings } from "@/utils/settings";

export default defineContentScript({
  matches: ["https://steamcommunity.com/market/listings/440/*","https://backpack.tf/id/*", "https://backpack.tf/profiles/*", "https://backpack.tf/stats/*", "https://next.backpack.tf/*", "https://scrap.tf/buy*", "https://scrap.tf/sell*", "https://scrap.tf/unusuals*", "https://marketplace.tf/items/tf2/*"],
  runAt: "document_idle",
  async main() {
    const { sites } = await getSettings();
    if (location.hostname === "steamcommunity.com" ? !sites.steamMarket : !sites.itemComparisons) return;
    await import("@/utils/parity/backpack-tools-runtime.js");
    await import("@/utils/parity/merchant-comparison.js");
  },
});
