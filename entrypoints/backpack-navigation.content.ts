import "@/styles/backpack-navigation.css";
import { getSettings } from "@/utils/settings";

export default defineContentScript({
  matches: ["https://backpack.tf/stats/*", "https://next.backpack.tf/*"],
  runAt: "document_idle",
  async main() {
    const { sites } = await getSettings();
    if (!(location.hostname === "next.backpack.tf" ? sites.nextBackpackStats : sites.backpackStats)) return;
    await import("@/utils/parity/backpack-tools-runtime.js");
    await Promise.all([
      import("@/utils/parity/backpack-tools-graph.js"),
      import("@/utils/parity/killstreak.js"),
    ]);
  },
});
