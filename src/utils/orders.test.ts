import test from 'node:test';
import assert from 'node:assert/strict';
import type { Order } from '../types/order';
import {
  calculateAccountingSummary,
  calculateFrameSummary,
  calculateOrderItemsTotalCost,
  calculateOrderProfit,
  createFrameOrderBatch,
  filterOrdersByDateRange,
  formatFrameSummaryText,
  formatOrderItemsSummary,
  getOrderLineItems,
  getOrderTotalQuantity,
  getPresetDateRange,
  normalizeInstagramHandle,
  sortOrdersForDisplay,
  undoFrameOrderBatch,
} from './orders';

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: overrides.id ?? 'id-1',
    artworkName: overrides.artworkName ?? 'تابلو موج',
    instagramId: overrides.instagramId ?? '@atolaya_art',
    orderDate: overrides.orderDate ?? '1405/10/04',
    salePrice: overrides.salePrice ?? 1_500_000,
    costPrice: overrides.costPrice ?? 700_000,
    packagingCost: overrides.packagingCost ?? 100_000,
    ...(overrides.costPlanId !== undefined ? { costPlanId: overrides.costPlanId } : {}),
    ...(overrides.costPlanName !== undefined ? { costPlanName: overrides.costPlanName } : {}),
    ...(overrides.items !== undefined ? { items: overrides.items } : {}),
    ...(overrides.frameOrderedAt !== undefined ? { frameOrderedAt: overrides.frameOrderedAt } : {}),
    ...(overrides.frameOrderBatchId !== undefined ? { frameOrderBatchId: overrides.frameOrderBatchId } : {}),
    status: overrides.status ?? 'registered',
    createdAt: overrides.createdAt ?? 1000,
    updatedAt: overrides.updatedAt ?? 1000,
    imageDataUrl: overrides.imageDataUrl,
  };
}

test('calculateOrderProfit adds customer-paid packaging and handles losses', () => {
  assert.equal(calculateOrderProfit({ salePrice: 1_180, costPrice: 375, packagingCost: 80 }), 885);
  assert.equal(calculateOrderProfit({ salePrice: 1_500_000, costPrice: 700_000, packagingCost: 100_000 }), 900_000);
  assert.equal(calculateOrderProfit({ salePrice: 500_000, costPrice: 600_000, packagingCost: 80_000 }), -20_000);
});

test('normalizeInstagramHandle strips spaces, duplicate @, and full URLs', () => {
  assert.equal(normalizeInstagramHandle('sara.gallery'), '@sara.gallery');
  assert.equal(normalizeInstagramHandle('@@mina_art '), '@mina_art');
  assert.equal(normalizeInstagramHandle('https://www.instagram.com/atolaya.shop/?hl=fa'), '@atolaya.shop');
  assert.equal(normalizeInstagramHandle('   '), '');
});

test('sortOrdersForDisplay keeps unshipped above shipped and newest first in each group', () => {
  const orders: Order[] = [
    makeOrder({ id: 'old-shipped', orderDate: '1405/10/04', status: 'shipped', createdAt: 5000 }),
    makeOrder({ id: 'old-active', orderDate: '1405/09/15', status: 'registered', createdAt: 1000 }),
    makeOrder({ id: 'new-active-a', orderDate: '1405/10/04', status: 'preparing', createdAt: 2000 }),
    makeOrder({ id: 'new-active-b', orderDate: '1405/10/04', status: 'ready', createdAt: 3000 }),
    makeOrder({ id: 'older-shipped', orderDate: '1405/09/01', status: 'shipped', createdAt: 6000 }),
  ];

  const sorted = sortOrdersForDisplay(orders);
  assert.deepEqual(
    sorted.map((o) => o.id),
    ['new-active-b', 'new-active-a', 'old-active', 'old-shipped', 'older-shipped']
  );

  // Moving a shipped order back to preparing moves it into the top group
  const returned = sortOrdersForDisplay(
    orders.map((o) => (o.id === 'old-shipped' ? { ...o, status: 'preparing' } : o))
  );
  assert.equal(returned[0].id, 'old-shipped');
  assert.equal(returned[returned.length - 1].id, 'older-shipped');
});

test('filterOrdersByDateRange filters inclusive Jalali ranges and preset ranges', () => {
  const orders: Order[] = [
    makeOrder({ id: 'a', orderDate: '1405/09/27' }),
    makeOrder({ id: 'b', orderDate: '1405/09/28' }),
    makeOrder({ id: 'c', orderDate: '1405/10/01' }),
    makeOrder({ id: 'd', orderDate: '1405/10/04' }),
    makeOrder({ id: 'e', orderDate: '1404/12/29' }),
  ];

  const dec25 = new Date(2026, 11, 25); // 1405/10/04 (Friday)
  const today = getPresetDateRange('today', dec25);
  assert.deepEqual(
    filterOrdersByDateRange(orders, today.start, today.end).map((o) => o.id),
    ['d']
  );

  const week = getPresetDateRange('week', dec25);
  assert.deepEqual(
    filterOrdersByDateRange(orders, week.start, week.end).map((o) => o.id),
    ['b', 'c', 'd']
  );

  const month = getPresetDateRange('month', dec25);
  assert.deepEqual(
    filterOrdersByDateRange(orders, month.start, month.end).map((o) => o.id),
    ['c', 'd']
  );

  const year = getPresetDateRange('year', dec25);
  assert.deepEqual(
    filterOrdersByDateRange(orders, year.start, year.end).map((o) => o.id),
    ['a', 'b', 'c', 'd']
  );

  // Handles reversed custom bounds softly
  assert.deepEqual(
    filterOrdersByDateRange(orders, '1405/10/01', '1405/09/28').map((o) => o.id),
    ['b', 'c']
  );
});

test('calculateAccountingSummary aggregates accurately and ignores cancelled orders', () => {
  const summary = calculateAccountingSummary([
    makeOrder({ id: '1', salePrice: 2_000_000, costPrice: 1_000_000, packagingCost: 150_000, status: 'registered' }),
    makeOrder({ id: '2', salePrice: 1_200_000, costPrice: 500_000, packagingCost: 100_000, status: 'shipped' }),
    {
      ...makeOrder({ id: '3', salePrice: 5_000_000, costPrice: 1_000_000, packagingCost: 200_000 }),
      status: 'cancelled',
    },
  ]);

  assert.deepEqual(summary, {
    totalSales: 3_200_000,
    totalCount: 2,
    totalPackagingCost: 250_000,
    totalProductCost: 1_500_000,
    netProfit: 1_950_000,
  });
});

test('multi-item helpers calculate total cost, quantities, and readable summary', () => {
  const multiOrder = makeOrder({
    id: 'multi-1',
    items: [
      { planId: 'p1', planName: 'A4 اقتصادی', unitCost: 250, quantity: 2 },
      { planId: 'p2', planName: 'A3 پریمیوم', unitCost: 600, quantity: 3 },
    ],
    costPrice: 2300,
    salePrice: 4000,
    packagingCost: 100,
  });

  assert.equal(calculateOrderItemsTotalCost(multiOrder.items!), 2300);
  assert.equal(getOrderTotalQuantity(multiOrder), 5);
  assert.equal(formatOrderItemsSummary(multiOrder), '۲ عدد A4 اقتصادی + ۳ عدد A3 پریمیوم');

  // Legacy order without items array synthesizes 1 item
  const legacyOrder = makeOrder({
    id: 'legacy-1',
    costPlanName: 'A3 اقتصادی',
    costPrice: 375,
  });
  assert.deepEqual(getOrderLineItems(legacyOrder), [
    { planName: 'A3 اقتصادی', unitCost: 375, quantity: 1 },
  ]);
  assert.equal(getOrderTotalQuantity(legacyOrder), 1);

  // Accounting summary counts total boards across multi-quantity orders
  const acc = calculateAccountingSummary([multiOrder, legacyOrder]);
  assert.equal(acc.totalCount, 6);
  assert.equal(acc.totalProductCost, 2675);
});

test('calculateFrameSummary aggregates quantities across orders and filters shipped status', () => {
  const orders: Order[] = [
    makeOrder({
      id: 'o1',
      orderDate: '1405/10/01',
      status: 'registered',
      items: [
        { planId: 'p1', planName: 'A4 اقتصادی', unitCost: 250, quantity: 2 },
        { planId: 'p2', planName: 'A3 پریمیوم', unitCost: 600, quantity: 3 },
      ],
    }),
    makeOrder({
      id: 'o2',
      orderDate: '1405/10/03',
      status: 'preparing',
      items: [
        { planId: 'p1', planName: '  A4  اقتصادی ', unitCost: 260, quantity: 1 },
        { planId: 'p3', planName: 'A3 اقتصادی', unitCost: 380, quantity: 2 },
      ],
    }),
    makeOrder({
      id: 'o3',
      orderDate: '1405/10/02',
      status: 'shipped',
      costPlanName: 'A3 پریمیوم',
      costPrice: 600,
    }),
  ];

  const activeOnly = calculateFrameSummary(orders, { onlyUnshipped: true });
  assert.equal(activeOnly.orderCount, 2);
  assert.equal(activeOnly.totalFrames, 8);
  assert.deepEqual(
    activeOnly.rows.map((r) => [r.planName, r.quantity]),
    [
      ['A3 پریمیوم', 3],
      ['A4 اقتصادی', 3],
      ['A3 اقتصادی', 2],
    ]
  );

  const includeShipped = calculateFrameSummary(orders, { onlyUnshipped: false });
  assert.equal(includeShipped.orderCount, 3);
  assert.equal(includeShipped.totalFrames, 9);
  assert.equal(includeShipped.rows[0].planName, 'A3 پریمیوم');
  assert.equal(includeShipped.rows[0].quantity, 4);

  const text = formatFrameSummaryText(activeOnly, '۱۴۰۵/۱۰/۰۱ تا ۱۴۰۵/۱۰/۰۴', true);
  assert.match(text, /A3 پریمیوم: ۳ عدد/);
  assert.match(text, /A4 اقتصادی: ۳ عدد/);
  assert.match(text, /جمع کل: ۸ قاب/);
});

test('createFrameOrderBatch stamps only unordered orders and undo restores them cleanly', () => {
  const o1 = makeOrder({
    id: 'o1',
    items: [
      { planId: 'p1', planName: 'A4 اقتصادی', unitCost: 250, quantity: 2 },
      { planId: 'p2', planName: 'A3 پریمیوم', unitCost: 600, quantity: 3 },
    ],
  });
  const o2 = makeOrder({
    id: 'o2',
    items: [{ planId: 'p1', planName: 'A4 اقتصادی', unitCost: 250, quantity: 1 }],
  });

  const created = createFrameOrderBatch([o1], { onlyUnshipped: true, now: new Date(2026, 11, 26) });
  assert.ok(created);
  assert.equal(created.batch.totalFrames, 5);
  assert.equal(created.batch.orderCount, 1);
  assert.equal(created.batch.orderedDate, '1405/10/05');
  assert.ok(created.updatedOrders[0].frameOrderedAt);

  // After stamping o1, only o2 should appear in unordered frame summary
  const combined = [...created.updatedOrders, o2];
  const remaining = calculateFrameSummary(combined, { onlyUnshipped: true, onlyUnorderedFrames: true });
  assert.equal(remaining.totalFrames, 1);
  assert.equal(remaining.orderCount, 1);
  assert.equal(remaining.rows[0].planName, 'A4 اقتصادی');

  // Re-batching stamped o1 alone yields null
  assert.equal(createFrameOrderBatch(created.updatedOrders, { onlyUnshipped: true }), null);

  // Undoing the batch restores o1 back into unordered summary
  const restored = undoFrameOrderBatch(combined, created.batch.id);
  assert.equal(restored.length, 1);
  assert.equal(restored[0].frameOrderedAt, undefined);
  assert.equal(restored[0].frameOrderBatchId, undefined);
  const afterUndo = calculateFrameSummary([restored[0], o2], { onlyUnshipped: true, onlyUnorderedFrames: true });
  assert.equal(afterUndo.totalFrames, 6);
});
