export type OrderStatus = 'registered' | 'preparing' | 'ready' | 'shipped';

export type OrderStatusExtended = OrderStatus | 'cancelled';

export interface OrderLineItem {
  planId?: string;
  planName: string;
  unitCost: number;
  quantity: number;
}

export interface FrameSummaryRow {
  key: string;
  planName: string;
  quantity: number;
}

export interface FrameSummaryResult {
  rows: FrameSummaryRow[];
  totalFrames: number;
  orderCount: number;
}

export interface FrameOrderBatch {
  id: string;
  orderedAt: number;
  /** Jalali date stored in normalized ASCII format YYYY/MM/DD */
  orderedDate: string;
  orderIds: string[];
  orderCount: number;
  totalFrames: number;
  items: FrameSummaryRow[];
}

export interface Order {
  id: string;
  artworkName: string;
  imageDataUrl?: string;
  instagramId: string;
  /** Jalali date stored in normalized ASCII format YYYY/MM/DD */
  orderDate: string;
  salePrice: number;
  costPrice: number;
  packagingCost: number;
  costPlanId?: string;
  costPlanName?: string;
  items?: OrderLineItem[];
  frameOrderedAt?: number;
  frameOrderBatchId?: string;
  status: OrderStatus;
  createdAt: number;
  updatedAt: number;
}

export interface OrderDraft {
  artworkName: string;
  imageDataUrl?: string;
  instagramId: string;
  orderDate: string;
  salePrice: number;
  costPrice: number;
  packagingCost: number;
  costPlanId?: string;
  costPlanName?: string;
  items?: OrderLineItem[];
  status: OrderStatus;
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  registered: 'ثبت شده',
  preparing: 'در حال آماده‌سازی',
  ready: 'آماده ارسال',
  shipped: 'ارسال شده',
};

export const ORDER_STATUS_OPTIONS: ReadonlyArray<{ value: OrderStatus; label: string }> = [
  { value: 'registered', label: 'ثبت شده' },
  { value: 'preparing', label: 'در حال آماده‌سازی' },
  { value: 'ready', label: 'آماده ارسال' },
  { value: 'shipped', label: 'ارسال شده' },
];

export type DateFilterPreset = 'today' | 'week' | 'month' | 'year' | 'custom';

export interface JalaliDate {
  jy: number;
  jm: number;
  jd: number;
}

export interface AccountingSummary {
  totalSales: number;
  totalCount: number;
  totalPackagingCost: number;
  totalProductCost: number;
  netProfit: number;
}

export interface ArtworkCostItem {
  id: string;
  name: string;
  costPrice: number;
  salePrice?: number;
  updatedAt: number;
}

export interface AppSettings {
  defaultPackagingCost: number;
  artworkCosts: ArtworkCostItem[];
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  defaultPackagingCost: 0,
  artworkCosts: [],
};

export interface BackupPayload {
  app: 'ATOLAYA';
  version: 1 | 2;
  exportedAt: string;
  orders: Order[];
  settings?: AppSettings;
  frameBatches?: FrameOrderBatch[];
}
