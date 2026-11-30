type Merchant = "mannco" | "skinport" | "rustskins" | "merchant";
type Slugs = Partial<Record<Merchant, string>>;

const verifiedListings = new Map<string, Slugs>([
  ['Mann Co. Supply Crate Key', { mannco: 'mann-co-supply-crate-key', skinport: 'mann-co-supply-crate-key', rustskins: 'mann-co-supply-crate-key', merchant: 'mann-co-supply-crate-key' }],
  ['Tour of Duty Ticket', { mannco: 'tour-of-duty-ticket', skinport: 'tour-of-duty-ticket', rustskins: 'tour-of-duty-ticket' }],
  ['Refined Metal', { mannco: 'refined-metal', skinport: 'refined-metal', merchant: 'refined-metal' }],
  ['Backpack Expander', { mannco: 'backpack-expander', skinport: 'backpack-expander', merchant: 'backpack-expander' }],
  ['Description Tag', { mannco: 'description-tag', skinport: 'description-tag', merchant: 'description-tag' }],
  ['Name Tag', { mannco: 'name-tag', skinport: 'name-tag', merchant: 'name-tag' }],
  ['Strange Rocket Launcher', { mannco: 'strange-rocket-launcher', skinport: 'strange-rocket-launcher' }],
  ["Operator's Overalls", { mannco: 'operators-overalls', skinport: 'operator-s-overalls', merchant: 'operators-overalls' }],
  ['Color No. 216-190-216', { mannco: 'color-no-216-190-216', skinport: 'color-no-216-190-216', merchant: 'color-no-216-190-216' }],
  ['Mann Co. Orange', { mannco: 'mann-co-orange', skinport: 'mann-co-orange', merchant: 'mann-co-orange' }],
  ['Aged Moustache Grey', { mannco: 'aged-moustache-grey', skinport: 'aged-moustache-grey', merchant: 'aged-moustache-grey' }],
  ['Pink as Hell', { mannco: 'pink-as-hell', skinport: 'pink-as-hell' }],
  ['A Color Similar to Slate', { mannco: 'a-color-similar-to-slate', skinport: 'a-color-similar-to-slate' }],
  ['Drably Olive', { mannco: 'drably-olive', skinport: 'drably-olive', merchant: 'drably-olive' }],
  ['The Bitter Taste of Defeat and Lime', { mannco: 'the-bitter-taste-of-defeat-and-lime', skinport: 'the-bitter-taste-of-defeat-and-lime' }],
  ['Dark Salmon Injustice', { mannco: 'dark-salmon-injustice', skinport: 'dark-salmon-injustice', merchant: 'dark-salmon-injustice' }],
  ['Waterlogged Lab Coat', { mannco: 'waterlogged-lab-coat', skinport: 'waterlogged-lab-coat', merchant: 'waterlogged-lab-coat' }],
  ['Balaclavas Are Forever', { mannco: 'balaclavas-are-forever', skinport: 'balaclavas-are-forever', merchant: 'balaclavas-are-forever' }],
  ['An Air of Debonair', { mannco: 'an-air-of-debonair', skinport: 'an-air-of-debonair' }],
  ['The Value of Teamwork', { mannco: 'the-value-of-teamwork', skinport: 'the-value-of-teamwork', merchant: 'the-value-of-teamwork' }],
  ['Cream Spirit', { mannco: 'cream-spirit', skinport: 'cream-spirit', merchant: 'cream-spirit' }],
  ['After Eight', { mannco: 'after-eight', skinport: 'after-eight' }],
  ['Strange Count Transfer Tool', { mannco: 'strange-count-transfer-tool', skinport: 'strange-count-transfer-tool', merchant: 'strange-count-transfer-tool' }],
  ['Strangifier', { mannco: 'strangifier', skinport: 'strangifier' }],
]);

export function marketplaceURLs(name: string): Partial<Record<Merchant | "tradeit", string>> {
  const item = name.trim();
  if (!item) return {};
  const { mannco, skinport, rustskins, merchant } = verifiedListings.get(item) ?? {};
  const params = (key: string, value: string) => new URLSearchParams({ search: item, [key]: value });
  return {
    skinport: skinport ? `https://skinport.com/tf2/item/${skinport}?r=pricedb` :
      `https://skinport.com/market/440?${params("r", "pricedb")}`,
    ...(mannco && { mannco: `https://mannco.store/item/440-${mannco}?r=pdb` }),
    tradeit: `https://tradeit.gg/tf2/store?${params("aff", "pdb")}`,
    ...(rustskins && { rustskins: `https://rustskins.com/tf2/item/${rustskins}?r=pricedb` }),
    ...(merchant && { merchant: `https://merchant.tf/trade/${merchant}?ref=pricedb` }),
  };
}
