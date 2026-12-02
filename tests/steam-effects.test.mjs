import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as metadata from '../utils/parity/steam-items-effects.js';

const extra = ['Fixture Unusual Effect', 9001];
const rows = () => [...metadata.pdbSteamEffectIds, extra].map(([name, id]) => ({name, id}));
const response = data => new Response(JSON.stringify({success:true, data}));
const DAY = 24 * 60 * 60 * 1000;

function harness() {
  let cached, requests = 0, now = DAY;
  let reply = () => response(rows());
  const create = () => metadata.createEffectCache?.({
    load: async () => structuredClone(cached), save: async value => { cached = structuredClone(value); },
    now: () => now,
    fetchList: async (url, options) => {
      assert.equal(url, 'https://sku.pricedb.io/api/effect/list');
      assert.equal(options.credentials, 'omit');
      requests++;
      return reply();
    },
  });
  return {create, setReply: fn => {reply = fn;}, advance: ms => {now += ms;}, requests: () => requests};
}

test('Steam effect refresh coalesces requests and reuses the persistent fresh cache', async () => {
  const h = harness();
  const cache = h.create();
  const [first, concurrent] = await Promise.all([cache?.(), cache?.()]);
  assert.equal(first?.find(([name]) => name === extra[0])?.[1], 9001);
  assert.deepEqual(concurrent, first);
  assert.deepEqual(await h.create()(), first);
  assert.equal(h.requests(), 1);
});

test('invalid refresh keeps the last good map and backs off across background restarts', async () => {
  const h = harness();
  const first = await h.create()?.();
  assert.ok(first);
  h.advance(DAY);
  h.setReply(() => response([...rows(), {name:extra[0], id:9002}]));
  assert.deepEqual(await h.create()(), first);
  assert.deepEqual(await h.create()(), first);
  assert.equal(h.requests(), 2);
  h.advance(60 * 60 * 1000);
  h.setReply(() => response([...rows(), {name:'New Fixture Effect', id:9003}]));
  assert.ok((await h.create()()).some(([name]) => name === 'New Fixture Effect'));
  assert.equal(h.requests(), 3);
});

test('cold offline, malformed, truncated and oversized responses do not replace the shipped data', async () => {
  for (const reply of [() => {throw Error('offline');}, () => response([{name:'Burning Flames', id:13}]),
    () => new Response('{'), () => new Response('x'.repeat(140000))]) {
    const h = harness();
    h.setReply(reply);
    assert.equal(await h.create()?.(), null);
    assert.equal(metadata.pdbSteamEffectIds.get('Burning Flames'), 13);
  }
});
