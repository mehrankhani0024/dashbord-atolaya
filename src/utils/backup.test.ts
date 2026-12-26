import test from 'node:test';
import assert from 'node:assert/strict';
import type { Order } from '../types/order';
import { parseAndValidateBackup, serializeBackup } from './backup';

const sampleOrder: Order = {
  id: 'ord-100',
  artworkName: 'تابلو آبستره فیروزه‌ای',
  instagramId: '@mina.art',
  orderDate: '1405/10/04',
  salePrice: 1_800_000,
  costPrice: 850_000,
  packagingCost: 120_000,
  status: 'preparing',
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

test('serializeBackup and parseAndValidateBackup round-trip orders accurately', () => {
  const json = serializeBackup([sampleOrder], new Date('2026-12-25T10:00:00.000Z'));
  const result = parseAndValidateBackup(json);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.orders.length, 1);
    assert.deepEqual(result.orders[0], sampleOrder);
    assert.equal(result.exportedAt, '2026-12-25T10:00:00.000Z');
  }
});

test('parseAndValidateBackup rejects invalid JSON and malformed records', () => {
  assert.equal(parseAndValidateBackup('{not json').ok, false);
  assert.equal(parseAndValidateBackup('{"foo": 123}').ok, false);
  assert.equal(
    parseAndValidateBackup(JSON.stringify({ orders: [{ ...sampleOrder, salePrice: -10 }] })).ok,
    false
  );
  assert.equal(
    parseAndValidateBackup(JSON.stringify({ orders: [{ ...sampleOrder, orderDate: '1404/12/30' }] })).ok,
    false
  );
  assert.equal(
    parseAndValidateBackup(JSON.stringify({ orders: [{ ...sampleOrder, status: 'unknown' }] })).ok,
    false
  );
  assert.equal(
    parseAndValidateBackup(JSON.stringify({ orders: [sampleOrder, sampleOrder] })).ok,
    false
  );
});

test('serializeBackup v2 includes settings and validates them on restore', () => {
  const settings = {
    defaultPackagingCost: 120_000,
    artworkCosts: [
      { id: 'c1', name: 'تابلو موج فیروزه‌ای', costPrice: 850_000, updatedAt: 1700000000000 },
    ],
  };
  const json = serializeBackup([sampleOrder], new Date('2026-12-25T10:00:00.000Z'), settings);
  const res = parseAndValidateBackup(json);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.deepEqual(res.settings, settings);
  }

  assert.equal(
    parseAndValidateBackup(
      JSON.stringify({ orders: [sampleOrder], settings: { defaultPackagingCost: -5, artworkCosts: [] } })
    ).ok,
    false
  );
  assert.equal(
    parseAndValidateBackup(
      JSON.stringify({
        orders: [sampleOrder],
        settings: { defaultPackagingCost: 0, artworkCosts: [{ id: 'c1', name: '', costPrice: 100 }] },
      })
    ).ok,
    false
  );
});

test('backup round-trips multi-item orders and rejects invalid item rows', () => {
  const multiOrder: Order = {
    ...sampleOrder,
    id: 'ord-multi',
    items: [
      { planId: 'p1', planName: 'A4 اقتصادی', unitCost: 250_000, quantity: 2 },
      { planId: 'p2', planName: 'A3 پریمیوم', unitCost: 600_000, quantity: 3 },
    ],
    costPrice: 2_300_000,
  };
  const json = serializeBackup([multiOrder], new Date('2026-12-25T10:00:00.000Z'));
  const res = parseAndValidateBackup(json);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.deepEqual(res.orders[0].items, multiOrder.items);
  }

  assert.equal(
    parseAndValidateBackup(
      JSON.stringify({
        orders: [{ ...multiOrder, items: [{ planName: 'A4', unitCost: 200, quantity: 0 }] }],
      })
    ).ok,
    false
  );
  assert.equal(
    parseAndValidateBackup(
      JSON.stringify({
        orders: [{ ...multiOrder, items: [{ planName: '', unitCost: 200, quantity: 1 }] }],
      })
    ).ok,
    false
  );
});

test('backup round-trips frame batches and frameOrderedAt metadata', () => {
  const stamped: Order = {
    ...sampleOrder,
    id: 'ord-stamped',
    frameOrderedAt: 1700001111000,
    frameOrderBatchId: 'batch-1',
  };
  const batch = {
    id: 'batch-1',
    orderedAt: 1700001111000,
    orderedDate: '1405/10/05',
    orderIds: ['ord-stamped'],
    orderCount: 1,
    totalFrames: 3,
    items: [{ key: 'a3 پریمیوم', planName: 'A3 پریمیوم', quantity: 3 }],
  };
  const json = serializeBackup([stamped], new Date('2026-12-26T12:00:00.000Z'), undefined, [batch]);
  const res = parseAndValidateBackup(json);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.orders[0].frameOrderBatchId, 'batch-1');
    assert.equal(res.orders[0].frameOrderedAt, 1700001111000);
    assert.deepEqual(res.frameBatches, [batch]);
  }
});
