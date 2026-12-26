import type {
  AccountingSummary,
  DateFilterPreset,
  FrameSummaryResult,
  Order,
  OrderLineItem,
  OrderStatusExtended,
} from '../types/order';
import {
  compareJalaliDates,
  formatJalaliString,
  getIranianWeekRange,
  getJalaliMonthRange,
  getJalaliYearRange,
  getTodayJalali,
  toPersianDigits,
} from './jalali';
import { normalizeArtworkNameKey } from './settings';

export function calculateOrderProfit(order: Pick<Order, 'salePrice' | 'costPrice' | 'packagingCost'>): number {
  return order.salePrice + order.packagingCost - order.costPrice;
}

export function getOrderLineItems(
  order: Pick<Order, 'items' | 'costPlanId' | 'costPlanName' | 'costPrice'>
): OrderLineItem[] {
  if (order.items && order.items.length > 0) {
    return order.items
      .filter((item) => item.quantity > 0)
      .map((item) => {
        const cleaned: OrderLineItem = {
          planName: item.planName.trim() || 'بدون نام',
          unitCost: Math.max(0, Math.round(item.unitCost)),
          quantity: Math.max(1, Math.round(item.quantity)),
        };
        if (item.planId) cleaned.planId = item.planId;
        return cleaned;
      });
  }

  if (order.costPlanName || order.costPlanId || order.costPrice > 0) {
    const legacy: OrderLineItem = {
      planName: (order.costPlanName ?? '').trim() || 'بدون دسته‌بندی',
      unitCost: Math.max(0, Math.round(order.costPrice)),
      quantity: 1,
    };
    if (order.costPlanId) legacy.planId = order.costPlanId;
    return [legacy];
  }

  return [];
}

export function calculateOrderItemsTotalCost(items: ReadonlyArray<Pick<OrderLineItem, 'unitCost' | 'quantity'>>): number {
  let total = 0;
  for (const item of items) {
    if (item.quantity > 0 && item.unitCost > 0) {
      total += Math.round(item.unitCost) * Math.round(item.quantity);
    }
  }
  return total;
}

export function getOrderTotalQuantity(
  order: Pick<Order, 'items' | 'costPlanId' | 'costPlanName' | 'costPrice'>
): number {
  const items = getOrderLineItems(order);
  if (items.length === 0) return 1;
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export function formatOrderItemsSummary(
  order: Pick<Order, 'items' | 'costPlanId' | 'costPlanName' | 'costPrice'>
): string {
  const items = getOrderLineItems(order);
  if (items.length === 0) return '';
  return items
    .map((item) => `${toPersianDigits(item.quantity)} عدد ${item.planName}`)
    .join(' + ');
}

export function calculateFrameSummary(
  orders: ReadonlyArray<Order>,
  options: { onlyUnshipped?: boolean; onlyUnorderedFrames?: boolean } = {}
): FrameSummaryResult {
  const onlyUnshipped = options.onlyUnshipped ?? true;
  const onlyUnorderedFrames = options.onlyUnorderedFrames ?? false;
  const buckets = new Map<string, { planName: string; quantity: number }>();
  let totalFrames = 0;
  let orderCount = 0;

  for (const order of orders) {
    if (onlyUnshipped && order.status === 'shipped') {
      continue;
    }
    if (onlyUnorderedFrames && order.frameOrderedAt) {
      continue;
    }
    const items = getOrderLineItems(order);
    if (items.length === 0) {
      continue;
    }
    orderCount += 1;
    for (const item of items) {
      const key = normalizeArtworkNameKey(item.planName) || 'بدون دسته‌بندی';
      const existing = buckets.get(key);
      if (existing) {
        existing.quantity += item.quantity;
      } else {
        buckets.set(key, { planName: item.planName.trim() || 'بدون دسته‌بندی', quantity: item.quantity });
      }
      totalFrames += item.quantity;
    }
  }

  const rows = Array.from(buckets.entries())
    .map(([key, value]) => ({ key, planName: value.planName, quantity: value.quantity }))
    .sort((a, b) => {
      if (b.quantity !== a.quantity) return b.quantity - a.quantity;
      return a.planName.localeCompare(b.planName, 'fa');
    });

  return { rows, totalFrames, orderCount };
}

export function createFrameBatchId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `batch-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function createFrameOrderBatch(
  orders: ReadonlyArray<Order>,
  options: { onlyUnshipped?: boolean; now?: Date } = {}
): { batch: import('../types/order').FrameOrderBatch; updatedOrders: Order[] } | null {
  const onlyUnshipped = options.onlyUnshipped ?? true;
  const nowDate = options.now ?? new Date();
  const timestamp = nowDate.getTime();
  const todayJalali = formatJalaliString(getTodayJalali(nowDate));

  const eligible = orders.filter((order) => {
    if (onlyUnshipped && order.status === 'shipped') return false;
    if (order.frameOrderedAt) return false;
    return getOrderLineItems(order).length > 0;
  });

  if (eligible.length === 0) {
    return null;
  }

  const summary = calculateFrameSummary(eligible, { onlyUnshipped: false, onlyUnorderedFrames: false });
  if (summary.totalFrames === 0) {
    return null;
  }

  const batchId = createFrameBatchId();
  const batch: import('../types/order').FrameOrderBatch = {
    id: batchId,
    orderedAt: timestamp,
    orderedDate: todayJalali,
    orderIds: eligible.map((o) => o.id),
    orderCount: eligible.length,
    totalFrames: summary.totalFrames,
    items: summary.rows,
  };

  const updatedOrders: Order[] = eligible.map((order) => ({
    ...order,
    frameOrderedAt: timestamp,
    frameOrderBatchId: batchId,
    updatedAt: timestamp,
  }));

  return { batch, updatedOrders };
}

export function undoFrameOrderBatch(
  orders: ReadonlyArray<Order>,
  batchId: string
): Order[] {
  const updated: Order[] = [];
  const now = Date.now();
  for (const order of orders) {
    if (order.frameOrderBatchId === batchId) {
      const next: Order = { ...order, updatedAt: now };
      delete next.frameOrderedAt;
      delete next.frameOrderBatchId;
      updated.push(next);
    }
  }
  return updated;
}

export function formatFrameSummaryText(
  summary: FrameSummaryResult,
  rangeLabel: string,
  scopeLabel: string | boolean
): string {
  const scope =
    typeof scopeLabel === 'string'
      ? scopeLabel
      : scopeLabel
        ? 'فقط ارسال‌نشده‌ها'
        : 'همه وضعیت‌ها';
  const lines = [`سفارش قاب آتولایا — ${rangeLabel} (${scope})`];
  for (const row of summary.rows) {
    lines.push(`- ${row.planName}: ${toPersianDigits(row.quantity)} عدد`);
  }
  lines.push(`جمع کل: ${toPersianDigits(summary.totalFrames)} قاب`);
  return lines.join('\n');
}

export function normalizeInstagramHandle(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, '');
  if (!trimmed) return '';
  // Strip accidental full instagram URLs
  const urlMatch = /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#]+)/i.exec(trimmed);
  const handle = (urlMatch ? urlMatch[1] : trimmed).replace(/^@+/, '');
  return handle ? `@${handle}` : '';
}

export function createOrderId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Mandatory auto-sort rule:
 * 1. All unshipped orders appear above shipped orders.
 * 2. Within each group, newer orders (by Jalali orderDate desc, then createdAt desc) appear higher.
 */
export function sortOrdersForDisplay(orders: ReadonlyArray<Order>): Order[] {
  return [...orders].sort((a, b) => {
    const aShipped = a.status === 'shipped' ? 1 : 0;
    const bShipped = b.status === 'shipped' ? 1 : 0;
    if (aShipped !== bShipped) {
      return aShipped - bShipped;
    }

    const dateCmp = compareJalaliDates(b.orderDate, a.orderDate);
    if (dateCmp !== 0) {
      return dateCmp;
    }

    return b.createdAt - a.createdAt;
  });
}

export function getPresetDateRange(
  preset: Exclude<DateFilterPreset, 'custom'>,
  referenceDate: Date = new Date()
): { start: string; end: string } {
  const today = getTodayJalali(referenceDate);
  switch (preset) {
    case 'today': {
      const s = formatJalaliString(today);
      return { start: s, end: s };
    }
    case 'week':
      return getIranianWeekRange(today);
    case 'month':
      return getJalaliMonthRange(today);
    case 'year':
      return getJalaliYearRange(today);
  }
}

export function filterOrdersByDateRange(
  orders: ReadonlyArray<Order>,
  startDate: string,
  endDate: string
): Order[] {
  const hasStart = Boolean(startDate);
  const hasEnd = Boolean(endDate);
  if (!hasStart && !hasEnd) return [...orders];

  // If user enters inverted range, normalize softly so results remain intuitive
  let min = startDate;
  let max = endDate;
  if (hasStart && hasEnd && compareJalaliDates(min, max) > 0) {
    min = endDate;
    max = startDate;
  }

  return orders.filter((order) => {
    if (hasStart && compareJalaliDates(order.orderDate, min) < 0) return false;
    if (hasEnd && compareJalaliDates(order.orderDate, max) > 0) return false;
    return true;
  });
}

export function calculateAccountingSummary(
  orders: ReadonlyArray<Omit<Order, 'status'> & { status: OrderStatusExtended }>
): AccountingSummary {
  let totalSales = 0;
  let totalCount = 0;
  let totalPackagingCost = 0;
  let totalProductCost = 0;
  let netProfit = 0;

  for (const order of orders) {
    if (order.status === 'cancelled') {
      continue;
    }
    totalSales += order.salePrice;
    totalCount += getOrderTotalQuantity(order);
    totalPackagingCost += order.packagingCost;
    totalProductCost += order.costPrice;
    netProfit += calculateOrderProfit(order);
  }

  return {
    totalSales,
    totalCount,
    totalPackagingCost,
    totalProductCost,
    netProfit,
  };
}
