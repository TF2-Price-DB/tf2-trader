import assert from 'node:assert/strict';
import { test } from 'node:test';

import { pickExactMetal, activeTradeApp, tradeAssetFromId } from '../utils/trade-parity.ts';
const metal = (counts) => ['Refined', 'Reclaimed', 'Scrap'].flatMap((name, i) =>
  Array.from({ length: counts[i] }, (_, id) => ({ name: `${name} Metal`, id: `${i}-${id}` })));

test('metal selection fails closed rather than overpaying when exact change is missing', () => {
  assert.equal(pickExactMetal(metal([3, 2, 0]), 1.44), null);
});
test('metal selection makes change using smaller denominations and honors locked assets', () => {
  assert.deepEqual(pickExactMetal(metal([2, 1, 4]), 1.44, new Set(['0-0']))?.map(item => item.id),
    ['0-1', '1-0', '2-0']);
  assert.equal(pickExactMetal(metal([2, 1, 1]), 2.44, new Set(['0-0'])), null);
});
test('the active trade app is available before inventory hydration', () => {
  assert.equal(activeTradeApp('', 'https://cdn.steamstatic.com/steam/apps/440/icon.jpg', [], ''), '440');
  assert.equal(activeTradeApp('', '', ['440'], ''), '440');
  assert.equal(activeTradeApp('', '', ['440', '730'], ''), '');
  assert.equal(activeTradeApp('inventory_76561198000000000_730_2', '', ['440'], '440_2_123'), '730');
});
test('summary accepts native slot identity without inventory metadata and rejects placeholders', () => {
  assert.deepEqual(tradeAssetFromId('item440_2_18446744073709551615'), ['440', '2', '18446744073709551615']);
  assert.equal(tradeAssetFromId('slot_0'), undefined);
});
