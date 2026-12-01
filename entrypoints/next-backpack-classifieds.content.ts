import { processListings } from "@/utils/backpack";
import { debounce } from "@/utils";
import { getSettings } from "@/utils/settings";

export default defineContentScript({
  matches: ["https://next.backpack.tf/*"],

  async main() {
    const { sites } = await getSettings();
    if (!sites.nextBackpackClassifieds && !sites.nextBackpackStats) return;

    const update = () => {
      if ((/^\/stats(?:\/|$)/.test(location.pathname) && sites.nextBackpackStats) ||
          (/^\/classifieds(?:\/|$)/.test(location.pathname) && sites.nextBackpackClassifieds)) processListings();
    };
    const observer = new MutationObserver(debounce(update, 120));
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["href"] });
    update();
  },
});
