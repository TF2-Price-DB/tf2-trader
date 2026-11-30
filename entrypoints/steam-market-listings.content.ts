import "@/styles/steam-market-listings.css";
import "@/styles/merchant-comparison.css";
import "@/styles/steam-items-pricedb-parity.css";
import { getSettingsFromBridge } from "@/utils/settings-bridge";

export default defineContentScript({
  matches: ["https://steamcommunity.com/market/listings/440/*"],
  world: "MAIN",
  runAt: "document_idle",
  async main() {
    if (!(await getSettingsFromBridge()).sites.steamMarket) return;
    await Promise.all([
      import("@/utils/parity/steam-items.js"),
      import("@/utils/parity/merchant-comparison.js"),
    ]);
  },
});
