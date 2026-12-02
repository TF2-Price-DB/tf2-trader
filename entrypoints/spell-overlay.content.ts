import "@/styles/spells.css";
import { getSettings } from "@/utils/settings";

export default defineContentScript({
  matches: ["https://backpack.tf/profiles/*", "https://backpack.tf/id/*", "https://backpack.tf/stats/*", "https://backpack.tf/classifieds*", "https://next.backpack.tf/*", "https://everyday.tf/inventory/*", "https://everyday.tf/listings*", "https://everyday.tf/classifieds*"],
  runAt: "document_idle",
  async main() {
    if ((await getSettings()).sites.spellOverlay) await import("@/utils/parity/spells.js");
  },
});
