import { defineConfig } from "wxt";
import { version } from "./version";

export default defineConfig({
  modules: ["@wxt-dev/module-vue"],
  manifest: ({ browser }) => ({
    name: "TF2 Trader",
    description: "Enhance Your Team Fortress 2 Trading Experience.",
    version: version,
    omnibox: { keyword: "pricedb" },
    ...(browser === "firefox" ? {
      chrome_settings_overrides: {
        search_provider: {
          name: "PriceDB",
          search_url: "https://pricedb.io/search?q={searchTerms}",
          favicon_url: "icon/32.png",
          is_default: false,
        },
      },
    } : {}),
    permissions: ["storage"],
    host_permissions: ["https://pricedb.io/*", "https://sku.pricedb.io/*"],
  }),
});
