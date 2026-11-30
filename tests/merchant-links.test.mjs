import assert from 'node:assert/strict';
import { test } from 'node:test';

import { marketplaceURLs as build } from '../utils/merchant-links.ts';

test('the key uses the five supplied PriceDB partner destinations', () => {
  assert.deepEqual(build('Mann Co. Supply Crate Key'), {
    skinport: 'https://skinport.com/tf2/item/mann-co-supply-crate-key?r=pricedb',
    mannco: 'https://mannco.store/item/440-mann-co-supply-crate-key?r=pdb',
    tradeit: 'https://tradeit.gg/tf2/store?search=Mann+Co.+Supply+Crate+Key&aff=pdb',
    rustskins: 'https://rustskins.com/tf2/item/mann-co-supply-crate-key?r=pricedb',
    merchant: 'https://merchant.tf/trade/mann-co-supply-crate-key?ref=pricedb',
  });
});

test('other variants use marketplace search, not guessed item slugs or injected query parameters', () => {
  const name = 'Unusual Hat & aff=legacy';
  const urls = build(name);
  const tradeit = new URL(urls.tradeit);
  assert.deepEqual([...tradeit.searchParams], [['search', name], ['aff', 'pdb']]);
  assert.equal(new URL(urls.skinport).searchParams.get('search'), name);
  assert.equal(new URL(urls.skinport).searchParams.get('r'), 'pricedb');
  assert.equal(urls.rustskins, undefined);
  assert.equal(urls.mannco, undefined);
  assert.equal(urls.merchant, undefined);
});
