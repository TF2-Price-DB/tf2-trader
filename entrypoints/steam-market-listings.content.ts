import "@/styles/steam-market-listings.css";
import "@/styles/steam-items-pricedb-parity.css";
import { mountSteamItems } from "@/utils/parity/steam-items.js";
import { getSettingsFromBridge, loadSteamEffects } from "@/utils/settings-bridge";

export default defineContentScript({
  matches: ["https://steamcommunity.com/market/listings/440/*"],
  world: "MAIN",
  runAt: "document_idle",
  async main() {
    if (!(await getSettingsFromBridge()).sites.steamMarket) return;
    mountSteamItems({ loadEffects: loadSteamEffects });
  },
});
