import type {
  AppSettings,
  ArtworkCostItem,
  BackupPayload,
  FrameOrderBatch,
  Order,
  OrderLineItem,
  OrderStatus,
} from '../types/order';
import { formatJalaliString, parseJalaliString } from './jalali';

const VALID_STATUSES: ReadonlySet<string> = new Set<OrderStatus>([
  'registered',
  'preparing',
  'ready',
  'shipped',
]);

export function serializeBackup(
  orders: ReadonlyArray<Order>,
  exportedAt: Date = new Date(),
  settings?: AppSettings,
  frameBatches?: ReadonlyArray<FrameOrderBatch>
): string {
  const payload: BackupPayload = {
    app: 'ATOLAYA',
    version: settings ? 2 : 1,
    exportedAt: exportedAt.toISOString(),
    orders: [...orders],
  };
  if (settings) {
    payload.settings = {
      defaultPackagingCost: Math.max(0, Math.round(settings.defaultPackagingCost)),
      artworkCosts: [...settings.artworkCosts],
    };
  }
  if (frameBatches && frameBatches.length > 0) {
    payload.frameBatches = [...frameBatches];
  }
  return JSON.stringify(payload, null, 2);
}

export function parseAndValidateBackup(
  rawJson: string
):
  | { ok: true; orders: Order[]; settings?: AppSettings; frameBatches?: FrameOrderBatch[]; exportedAt?: string }
  | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'فایل انتخاب‌شده قالب JSON معتبر ندارد.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'ساختار فایل بکاپ نامعتبر است.' };
  }

  // Support both ATOLAYA wrapper object and raw array if user edited JSON
  const candidate = parsed as Partial<BackupPayload>;
  const rawOrders: unknown = Array.isArray(parsed) ? parsed : candidate.orders;

  if (!Array.isArray(rawOrders)) {
    return { ok: false, error: 'لیست سفارش‌ها در فایل بکاپ یافت نشد.' };
  }

  const validOrders: Order[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < rawOrders.length; i += 1) {
    const item = rawOrders[i];
    if (!item || typeof item !== 'object') {
      return { ok: false, error: `سفارش ردیف ${i + 1} ساختار نامعتبری دارد.` };
    }

    const row = item as Record<string, unknown>;
    const id = typeof row.id === 'string' && row.id.trim() ? row.id.trim() : '';
    const artworkName = typeof row.artworkName === 'string' ? row.artworkName.trim() : '';
    const instagramId = typeof row.instagramId === 'string' ? row.instagramId.trim() : '';
    const orderDateRaw = typeof row.orderDate === 'string' ? row.orderDate : '';
    const parsedDate = parseJalaliString(orderDateRaw);
    const salePrice = Number(row.salePrice);
    const costPrice = Number(row.costPrice);
    const packagingCost = Number(row.packagingCost);
    const status = typeof row.status === 'string' ? row.status : '';
    const createdAt = Number(row.createdAt);
    const updatedAt = Number(row.updatedAt);

    if (!id || seenIds.has(id)) {
      return { ok: false, error: `شناسه سفارش در ردیف ${i + 1} نامعتبر یا تکراری است.` };
    }
    if (!artworkName) {
      return { ok: false, error: `نام تابلو در ردیف ${i + 1} خالی است.` };
    }
    if (!parsedDate) {
      return { ok: false, error: `تاریخ شمسی در ردیف ${i + 1} نامعتبر است.` };
    }
    if (
      !Number.isFinite(salePrice) ||
      salePrice < 0 ||
      !Number.isFinite(costPrice) ||
      costPrice < 0 ||
      !Number.isFinite(packagingCost) ||
      packagingCost < 0
    ) {
      return { ok: false, error: `مبالغ مالی در ردیف ${i + 1} نامعتبر است.` };
    }
    if (!VALID_STATUSES.has(status)) {
      return { ok: false, error: `وضعیت سفارش در ردیف ${i + 1} نامعتبر است.` };
    }

    const imageDataUrl =
      typeof row.imageDataUrl === 'string' &&
      (row.imageDataUrl.startsWith('data:image/') || row.imageDataUrl === '')
        ? row.imageDataUrl || undefined
        : undefined;

    const orderRecord: Order = {
      id,
      artworkName,
      instagramId,
      orderDate: formatJalaliString(parsedDate),
      salePrice: Math.round(salePrice),
      costPrice: Math.round(costPrice),
      packagingCost: Math.round(packagingCost),
      status: status as OrderStatus,
      createdAt: Number.isFinite(createdAt) && createdAt > 0 ? createdAt : Date.now(),
      updatedAt: Number.isFinite(updatedAt) && updatedAt > 0 ? updatedAt : Date.now(),
    };
    if (imageDataUrl) {
      orderRecord.imageDataUrl = imageDataUrl;
    }
    if (typeof row.costPlanId === 'string' && row.costPlanId.trim()) {
      orderRecord.costPlanId = row.costPlanId.trim();
    }
    if (typeof row.costPlanName === 'string' && row.costPlanName.trim()) {
      orderRecord.costPlanName = row.costPlanName.trim();
    }
    if (row.items !== undefined) {
      if (!Array.isArray(row.items)) {
        return { ok: false, error: `اقلام سفارش در ردیف ${i + 1} نامعتبر است.` };
      }
      const validatedItems: OrderLineItem[] = [];
      for (let j = 0; j < row.items.length; j += 1) {
        const rawItem = row.items[j] as Record<string, unknown> | null;
        if (!rawItem || typeof rawItem !== 'object') {
          return { ok: false, error: `ردیف ${j + 1} اقلام سفارش در ردیف ${i + 1} نامعتبر است.` };
        }
        const planName = typeof rawItem.planName === 'string' ? rawItem.planName.trim() : '';
        const unitCost = Number(rawItem.unitCost);
        const quantity = Number(rawItem.quantity);
        if (
          !planName ||
          !Number.isFinite(unitCost) ||
          unitCost < 0 ||
          !Number.isInteger(quantity) ||
          quantity < 1
        ) {
          return { ok: false, error: `مقادیر اقلام سفارش در ردیف ${i + 1} نامعتبر است.` };
        }
        const line: OrderLineItem = {
          planName,
          unitCost: Math.round(unitCost),
          quantity,
        };
        if (typeof rawItem.planId === 'string' && rawItem.planId.trim()) {
          line.planId = rawItem.planId.trim();
        }
        validatedItems.push(line);
      }
      if (validatedItems.length > 0) {
        orderRecord.items = validatedItems;
      }
    }

    if (typeof row.frameOrderBatchId === 'string' && row.frameOrderBatchId.trim()) {
      orderRecord.frameOrderBatchId = row.frameOrderBatchId.trim();
    }
    if (row.frameOrderedAt !== undefined) {
      const fts = Number(row.frameOrderedAt);
      if (Number.isFinite(fts) && fts > 0) {
        orderRecord.frameOrderedAt = fts;
      }
    }

    seenIds.add(id);
    validOrders.push(orderRecord);
  }

  let validatedSettings: AppSettings | undefined;
  if (!Array.isArray(parsed) && candidate.settings !== undefined) {
    const rawSettings = candidate.settings as Partial<AppSettings> | null;
    if (!rawSettings || typeof rawSettings !== 'object') {
      return { ok: false, error: 'بخش تنظیمات در فایل بکاپ نامعتبر است.' };
    }
    const defaultPackagingCost = Number(rawSettings.defaultPackagingCost ?? 0);
    if (!Number.isFinite(defaultPackagingCost) || defaultPackagingCost < 0) {
      return { ok: false, error: 'هزینه بسته‌بندی پیش‌فرض در فایل بکاپ نامعتبر است.' };
    }
    const rawCosts = rawSettings.artworkCosts ?? [];
    if (!Array.isArray(rawCosts)) {
      return { ok: false, error: 'لیست قیمت تابلوها در فایل بکاپ نامعتبر است.' };
    }
    const artworkCosts: ArtworkCostItem[] = [];
    const seenCostIds = new Set<string>();
    for (let i = 0; i < rawCosts.length; i += 1) {
      const c = rawCosts[i] as unknown as Record<string, unknown> | null;
      if (!c || typeof c !== 'object') {
        return { ok: false, error: `قیمت تابلو در ردیف ${i + 1} تنظیمات نامعتبر است.` };
      }
      const cid = typeof c.id === 'string' && c.id.trim() ? c.id.trim() : '';
      const cname = typeof c.name === 'string' ? c.name.trim() : '';
      const cprice = Number(c.costPrice);
      const cupdated = Number(c.updatedAt);
      if (!cid || seenCostIds.has(cid) || !cname || !Number.isFinite(cprice) || cprice < 0) {
        return { ok: false, error: `اطلاعات قیمت تابلو در ردیف ${i + 1} تنظیمات نامعتبر است.` };
      }
      seenCostIds.add(cid);
      const costEntry: ArtworkCostItem = {
        id: cid,
        name: cname,
        costPrice: Math.round(cprice),
        updatedAt: Number.isFinite(cupdated) && cupdated > 0 ? cupdated : Date.now(),
      };
      if (c.salePrice !== undefined) {
        const csale = Number(c.salePrice);
        if (!Number.isFinite(csale) || csale < 0) {
          return { ok: false, error: `قیمت فروش در ردیف ${i + 1} تنظیمات نامعتبر است.` };
        }
        if (csale > 0) {
          costEntry.salePrice = Math.round(csale);
        }
      }
      artworkCosts.push(costEntry);
    }
    validatedSettings = {
      defaultPackagingCost: Math.round(defaultPackagingCost),
      artworkCosts,
    };
  }

  let validatedBatches: FrameOrderBatch[] | undefined;
  if (!Array.isArray(parsed) && candidate.frameBatches !== undefined) {
    if (!Array.isArray(candidate.frameBatches)) {
      return { ok: false, error: 'تاریخچه سفارش قاب در فایل بکاپ نامعتبر است.' };
    }
    const batches: FrameOrderBatch[] = [];
    const seenBatchIds = new Set<string>();
    for (let i = 0; i < candidate.frameBatches.length; i += 1) {
      const b = candidate.frameBatches[i] as unknown as Record<string, unknown> | null;
      if (!b || typeof b !== 'object') {
        return { ok: false, error: `ردیف ${i + 1} تاریخچه سفارش قاب نامعتبر است.` };
      }
      const bid = typeof b.id === 'string' && b.id.trim() ? b.id.trim() : '';
      const orderedAt = Number(b.orderedAt);
      const parsedOrderedDate = parseJalaliString(typeof b.orderedDate === 'string' ? b.orderedDate : '');
      const orderIds = Array.isArray(b.orderIds)
        ? b.orderIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
        : [];
      const rawItems = Array.isArray(b.items) ? b.items : [];
      if (!bid || seenBatchIds.has(bid) || !Number.isFinite(orderedAt) || orderedAt <= 0 || !parsedOrderedDate) {
        return { ok: false, error: `اطلاعات ردیف ${i + 1} تاریخچه سفارش قاب نامعتبر است.` };
      }
      const items = rawItems
        .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === 'object'))
        .map((it) => ({
          key: typeof it.key === 'string' ? it.key : String(it.planName ?? ''),
          planName: typeof it.planName === 'string' ? it.planName.trim() : 'بدون نام',
          quantity: Math.max(0, Math.round(Number(it.quantity) || 0)),
        }))
        .filter((it) => it.quantity > 0);
      seenBatchIds.add(bid);
      batches.push({
        id: bid,
        orderedAt,
        orderedDate: formatJalaliString(parsedOrderedDate),
        orderIds,
        orderCount: Math.max(0, Math.round(Number(b.orderCount) || orderIds.length)),
        totalFrames: Math.max(0, Math.round(Number(b.totalFrames) || items.reduce((s, x) => s + x.quantity, 0))),
        items,
      });
    }
    validatedBatches = batches.sort((a, b) => b.orderedAt - a.orderedAt);
  }

  return {
    ok: true,
    orders: validOrders,
    ...(validatedSettings ? { settings: validatedSettings } : {}),
    ...(validatedBatches ? { frameBatches: validatedBatches } : {}),
    exportedAt: typeof candidate.exportedAt === 'string' ? candidate.exportedAt : undefined,
  };
}
