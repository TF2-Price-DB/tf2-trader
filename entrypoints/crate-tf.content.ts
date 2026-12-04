import "@/styles/crate-tools.css";
import { getSettings } from "@/utils/settings";

export default defineContentScript({
  matches: ["https://crate.tf/item/*", "https://crate.tf/items", "https://crate.tf/items/"],
  runAt: "document_idle",
  async main() {
    if ((await getSettings()).sites.crateTf) await import("@/utils/parity/crate-tools.js");
  },
});
