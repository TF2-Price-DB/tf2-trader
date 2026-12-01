import "@/styles/steam-items-pricedb-parity.css";
import { getSettingsFromBridge, loadSteamEffects } from "@/utils/settings-bridge";
import { mountSteamItems } from "@/utils/parity/steam-items.js";

export default defineContentScript({
  matches: ["https://steamcommunity.com/id/*", "https://steamcommunity.com/profiles/*", "https://steamcommunity.com/tradeoffer/*"],
  world: "MAIN",
  runAt: "document_idle",
  async main() {
    const { sites } = await getSettingsFromBridge();
    const path = location.pathname;
    const profile = /^\/(?:id|profiles)\/[^/]+\/?$/.test(path);
    const enabled = path.startsWith("/tradeoffer/") ? sites.steamTradeOffer
      : /\/inventory\/?$/.test(path) ? sites.steamInventory : profile && sites.steamProfile;
    if (enabled) mountSteamItems({ decorate: profile, loadEffects: loadSteamEffects });
  },
});
