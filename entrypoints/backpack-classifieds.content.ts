import { processListings } from "@/utils/backpack";
import { getSettings } from "@/utils/settings";

export default defineContentScript({
  matches: ["*://backpack.tf/classifieds*"],

  async main() {
    const settings = await getSettings();
    if (!settings.sites.backpackClassifieds) return;

    processListings();
    let timer: ReturnType<typeof setTimeout>;
    new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(processListings, 100);
    }).observe(document.body, { childList: true, subtree: true });
  },
});
