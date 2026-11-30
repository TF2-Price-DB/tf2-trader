import "@/styles/steam-market-listings.css";
import { addAttributesToElement } from "@/utils/inventory";
import { getSettingsFromBridge } from "@/utils/settings-bridge";
import { marketplaceURLs } from "@/utils/merchant-links";

export default defineContentScript({
  matches: ["*://steamcommunity.com/market/listings/440/*"],
  world: "MAIN",

  async main() {
    const settings = await getSettingsFromBridge();

    if (!settings.sites.steamMarket) return;

    // const autobotEnabled =
    //   settings.autobot.enabled && settings.autobot.sites.steamMarket;

    const getItemIdsFromRow = (rowEl: HTMLElement) => {
      const buyButtonLinkEl = rowEl.querySelector(
        "div.market_listing_buy_button a",
      );
      if (!buyButtonLinkEl) return null;

      const href = buyButtonLinkEl.getAttribute("href") || "";
      const params = href
        .replace("javascript:BuyMarketListing", "")
        .replace(/[\,\(/) ]/g, "");
      const split = params.split(/'(.+?)'/g).filter(Boolean);

      return {
        appid: split[2],
        contextid: split[3],
        assetid: split[4],
      };
    };

    const getAssetData = (ids: {
      appid: string;
      contextid: string;
      assetid: string;
    }) => {
      const win = window as any;
      const assets = win.g_rgAssets;
      const asset = assets?.[ids.appid]?.[ids.contextid]?.[ids.assetid];
      return asset;
    };

    const addAttributesToResults = () => {
      const resultsRows = document.getElementById("searchResultsRows");

      if (!resultsRows) return;

      const rowsList = resultsRows.getElementsByClassName("market_listing_row");

      Array.from(rowsList).forEach((row) => {
        const rowEl = row as HTMLElement;
        if (rowEl.hasAttribute("data-checked")) return;

        const ids = getItemIdsFromRow(rowEl);
        const asset = ids ? getAssetData(ids) : null;

        if (!asset) return;

        const itemImgContainerEl = rowEl.querySelector(
          "div.market_listing_item_img_container",
        );
        const itemImgEl = itemImgContainerEl?.querySelector(
          "img.market_listing_item_img",
        ) as HTMLImageElement;

        if (itemImgContainerEl && itemImgEl) {
          const itemWrapper = document.createElement("div");
          const imgSrc = itemImgEl.getAttribute("src");

          itemWrapper.classList.add(
            "market_listing_item_img",
            "economy_item_hoverable",
          );
          itemWrapper.setAttribute(
            "style",
            itemImgEl.getAttribute("style") || "",
          );
          itemWrapper.style.position = "relative";
          itemWrapper.style.backgroundImage = `url('${imgSrc}')`;

          itemImgEl.classList.remove("market_listing_item_img");
          itemImgEl.style.backgroundColor = "transparent";

          itemImgEl.parentNode?.replaceChild(itemWrapper, itemImgEl);
          itemWrapper.appendChild(itemImgEl);
          addAttributesToElement(itemWrapper, asset);
          rowEl.setAttribute("data-checked", "1");
        }
      });
    };

    function getItemNameFromUrl(): string | null {
      try {
        const url = new URL(window.location.href);
        const pathParts = url.pathname.split("/");
        const lastPart = pathParts[pathParts.length - 1];

        if (lastPart) {
          const itemName = decodeURIComponent(lastPart);
          return itemName;
        }
      } catch (e) {
        console.error("Failed to parse name from URL", e);
      }

      return null;
    }

    const resultsRows = document.getElementById("searchResultsRows");
    if (resultsRows) {
      const observer = new MutationObserver(addAttributesToResults);
      observer.observe(resultsRows, { childList: true });

      addAttributesToResults();
    }

    const fullName = getItemNameFromUrl();

    const urls = marketplaceURLs(fullName ?? "");
    const sites = [
      { name: "Skinport.com", url: urls.skinport, icon: "https://skinport.com/favicon.ico" },
      { name: "ManncoStore", url: urls.mannco ?? "https://mannco.store/", icon: "https://mannco.store/statics/img/logo.svg" },
      { name: "Tradeit.gg", url: urls.tradeit, icon: "https://tradeit.gg/images/logo-full.svg" },
      { name: "MarketplaceTF", url: "https://marketplace.tf/", icon: "https://marketplace.tf/favicon.ico" },
      { name: "MerchantTF", url: urls.merchant ?? "https://merchant.tf/", icon: "https://merchant.tf/favicon.ico" },
      { name: "Rustskins", url: urls.rustskins, icon: "https://rustskins.com/favicon.ico" },
      { name: "CS.TRADE", url: "https://cs.trade/", icon: "https://cs.trade/favicon.ico" },
      { name: "SkinsCash", url: "https://skins.cash/", icon: "https://skins.cash/favicon.ico" },
      { name: "CTrade.tf", url: "https://ctrade.tf/", icon: "https://ctrade.tf/icon.ico" },
    ];

    const buildReferralBlock = () => {
      const referralContainer = document.createElement("div");
      referralContainer.className = "referral-container";
      referralContainer.style.cssText =
        "display:block;overflow:visible;padding:12px 0;margin:8px 0;";

      const compare = document.createElement("button");
      compare.type = "button";
      compare.className = "btn_grey_grey btn_small";
      compare.textContent = "Compare marketplaces";
      referralContainer.appendChild(compare);

      const title = document.createElement("span");
      title.className = "sites_ad_title";
      title.style.cssText =
        "display:block;font-size:1.25em;color:#cde46f;margin-bottom:8px;";
      title.textContent =
        "Alternative marketplaces · PriceDB may earn a commission from some links.";
      const showLinks = () => {
        referralContainer.appendChild(title);

        const adsContainer = document.createElement("div");
        adsContainer.className = "tf2t-site-ads";
        adsContainer.style.setProperty("display", "flex", "important");
        adsContainer.style.cssText +=
          "flex-wrap:wrap;align-items:flex-start;justify-content:center;gap:25px;margin:10px auto;max-width:100%;overflow:visible;height:auto;";
        adsContainer.style.setProperty("display", "flex", "important");

        sites.forEach((site) => {
          if (!site.url) return;
          const siteAd = document.createElement("div");
          siteAd.className = "tf2t-site-ad";
          siteAd.style.setProperty("display", "block", "important");
          siteAd.style.cssText += "text-align:center;flex:0 0 auto;";
          siteAd.style.setProperty("display", "block", "important");

          const link = document.createElement("a");
          link.href = site.url;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.className = "tf2t-site-ad-link";
          link.style.setProperty("display", "inline-block", "important");
          link.style.cssText +=
            "text-decoration:none;color:inherit;white-space:nowrap;font-size:1.1rem;";
          link.style.setProperty("display", "inline-block", "important");

          const iconWrapper = document.createElement("div");
          iconWrapper.style.setProperty("display", "block", "important");

          const img = document.createElement("img");
          img.alt = site.name;
          img.src = site.icon;
          img.style.setProperty("display", "block", "important");
          img.style.cssText +=
            "margin:0 auto 5px;height:50px;max-width:100%;object-fit:contain;";
          img.style.setProperty("display", "block", "important");
          iconWrapper.appendChild(img);

          const nameSpan = document.createElement("span");
          nameSpan.className = "tf2t-site-ad-name";
          nameSpan.style.setProperty("display", "block", "important");
          nameSpan.textContent = site.name;

          link.appendChild(iconWrapper);
          link.appendChild(nameSpan);
          siteAd.appendChild(link);
          adsContainer.appendChild(siteAd);
        });

        referralContainer.appendChild(adsContainer);

      };
      compare.addEventListener("click", () => {
        compare.remove();
        showLinks();
        referralContainer.querySelector("a")?.focus();
      }, { once: true });

      return referralContainer;
    };

    const tryInsertReferralBlock = () => {
      if (document.querySelector(".referral-container")) return true;

      const block = buildReferralBlock();

      // For commodity items: insert directly before the first
      // .market_commodity_orders_block (which contains the Buy button),
      // inside #market_commodity_order_spread so it sits right above the
      // buy/sell order tables.
      const firstOrdersBlock = document.querySelector<HTMLElement>(
        "#market_commodity_order_spread .market_commodity_orders_block",
      );

      if (firstOrdersBlock?.parentNode) {
        firstOrdersBlock.parentNode.insertBefore(block, firstOrdersBlock);
      } else {
        // Non-commodity fallback: after the large item info panel.
        const itemInfo =
          document.querySelector<HTMLElement>("#largeiteminfo_warning") ??
          document.querySelector<HTMLElement>("#largeiteminfo");
        if (!itemInfo?.parentNode) return false;
        itemInfo.parentNode.insertBefore(block, itemInfo.nextSibling);
      }

      return true;
    };

    if (!tryInsertReferralBlock()) {
      const observer = new MutationObserver(() => {
        if (tryInsertReferralBlock()) observer.disconnect();
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
  },
});
