import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ImagePlus, Minus, Plus, Trash2, X } from 'lucide-react';
import {
  ORDER_STATUS_OPTIONS,
  type AppSettings,
  type Order,
  type OrderDraft,
  type OrderLineItem,
  type OrderStatus,
} from '../types/order';
import {
  formatNumberInput,
  formatToman,
  getTodayJalaliString,
  isValidJalaliString,
  parseNumberInput,
  toPersianDigits,
} from '../utils/jalali';
import {
  calculateOrderItemsTotalCost,
  calculateOrderProfit,
  getOrderLineItems,
  normalizeInstagramHandle,
} from '../utils/orders';
import { processArtworkImage } from '../utils/image';
import { JalaliDatePicker } from './JalaliDatePicker';
import { OrderArtwork } from './OrderArtwork';

interface OrderFormModalProps {
  isOpen: boolean;
  editingOrder: Order | null;
  settings: AppSettings;
  onClose: () => void;
  onGoToSettings: () => void;
  onSubmit: (draft: OrderDraft, editingId?: string) => Promise<void>;
}

interface FormErrors {
  artworkName?: string;
  costPlan?: string;
  orderDate?: string;
  salePrice?: string;
  image?: string;
  submit?: string;
}

interface PlanRow {
  key: string;
  planId?: string;
  planName: string;
  unitCost: number;
  unitSalePrice?: number;
  quantity: number;
  isHistoricalOnly?: boolean;
}

function buildInitialPlanRows(
  editingOrder: Order | null,
  settings: AppSettings
): PlanRow[] {
  const rows: PlanRow[] = [];
  const usedPlanIds = new Set<string>();
  const usedNames = new Set<string>();

  if (editingOrder) {
    const existingItems = getOrderLineItems(editingOrder);
    for (let i = 0; i < existingItems.length; i += 1) {
      const item = existingItems[i];
      const matchingPlan = item.planId
        ? settings.artworkCosts.find((p) => p.id === item.planId)
        : settings.artworkCosts.find((p) => p.name.trim() === item.planName.trim());
      if (matchingPlan) {
        usedPlanIds.add(matchingPlan.id);
        usedNames.add(matchingPlan.name.trim());
        rows.push({
          key: `plan:${matchingPlan.id}`,
          planId: matchingPlan.id,
          planName: item.planName,
          unitCost: item.unitCost,
          ...(matchingPlan.salePrice && matchingPlan.salePrice > 0
            ? { unitSalePrice: matchingPlan.salePrice }
            : {}),
          quantity: item.quantity,
        });
      } else {
        rows.push({
          key: `hist:${i}:${item.planName}`,
          planId: item.planId,
          planName: item.planName,
          unitCost: item.unitCost,
          quantity: item.quantity,
          isHistoricalOnly: true,
        });
      }
    }
    for (const plan of settings.artworkCosts) {
      if (!usedPlanIds.has(plan.id) && !usedNames.has(plan.name.trim())) {
        rows.push({
          key: `plan:${plan.id}`,
          planId: plan.id,
          planName: plan.name,
          unitCost: plan.costPrice,
          ...(plan.salePrice && plan.salePrice > 0 ? { unitSalePrice: plan.salePrice } : {}),
          quantity: 0,
        });
      }
    }
    return rows;
  }

  return settings.artworkCosts.map((plan) => ({
    key: `plan:${plan.id}`,
    planId: plan.id,
    planName: plan.name,
    unitCost: plan.costPrice,
    ...(plan.salePrice && plan.salePrice > 0 ? { unitSalePrice: plan.salePrice } : {}),
    quantity: settings.artworkCosts.length === 1 ? 1 : 0,
  }));
}

export function OrderFormModal({
  isOpen,
  editingOrder,
  settings,
  onClose,
  onGoToSettings,
  onSubmit,
}: OrderFormModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const [planRows, setPlanRows] = useState<PlanRow[]>([]);
  const [isPlansOpen, setIsPlansOpen] = useState(false);
  const [artworkName, setArtworkName] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(undefined);
  const [instagramId, setInstagramId] = useState('');
  const [orderDate, setOrderDate] = useState(getTodayJalaliString);
  const [salePriceRaw, setSalePriceRaw] = useState('');
  const [packagingCostRaw, setPackagingCostRaw] = useState('');
  const [status, setStatus] = useState<OrderStatus>('registered');

  const [errors, setErrors] = useState<FormErrors>({});
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const initialRows = buildInitialPlanRows(editingOrder, settings);
    setPlanRows(initialRows);
    setIsPlansOpen(false);
    if (editingOrder) {
      setArtworkName(editingOrder.artworkName);
      setImageDataUrl(editingOrder.imageDataUrl);
      setInstagramId(editingOrder.instagramId);
      setOrderDate(editingOrder.orderDate);
      setSalePriceRaw(editingOrder.salePrice > 0 ? formatNumberInput(String(editingOrder.salePrice)) : '');
      setPackagingCostRaw(
        editingOrder.packagingCost > 0 ? formatNumberInput(String(editingOrder.packagingCost)) : ''
      );
      setStatus(editingOrder.status);
    } else {
      setArtworkName('');
      setImageDataUrl(undefined);
      setInstagramId('');
      setOrderDate(getTodayJalaliString());
      const preselected = initialRows.filter((r) => r.quantity > 0);
      if (preselected.length > 0 && preselected.every((r) => r.unitSalePrice && r.unitSalePrice > 0)) {
        const autoTotal = preselected.reduce((sum, r) => sum + (r.unitSalePrice ?? 0) * r.quantity, 0);
        setSalePriceRaw(autoTotal > 0 ? formatNumberInput(String(autoTotal)) : '');
      } else {
        setSalePriceRaw('');
      }
      setPackagingCostRaw('');
      setStatus('registered');
    }
    setErrors({});
    setIsProcessingImage(false);
    setIsSaving(false);

    const timer = window.setTimeout(() => {
      const active = document.activeElement;
      if (!active || active === document.body) {
        nameInputRef.current?.focus();
      }
    }, 30);
    return () => window.clearTimeout(timer);
  }, [isOpen, editingOrder, settings]);

  useEffect(() => {
    if (!isOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const selectedItems: OrderLineItem[] = planRows
    .filter((row) => row.quantity > 0)
    .map((row) => {
      const item: OrderLineItem = {
        planName: row.planName,
        unitCost: row.unitCost,
        quantity: row.quantity,
      };
      if (row.planId) item.planId = row.planId;
      return item;
    });

  const totalFrames = selectedItems.reduce((sum, item) => sum + item.quantity, 0);
  const costPrice = calculateOrderItemsTotalCost(selectedItems);
  const salePrice = parseNumberInput(salePriceRaw);
  const packagingCost = parseNumberInput(packagingCostRaw);
  const liveProfit = calculateOrderProfit({ salePrice, costPrice, packagingCost });

  const selectedRows = planRows.filter((row) => row.quantity > 0);
  const allSelectedHaveSalePrice =
    selectedRows.length > 0 && selectedRows.every((row) => row.unitSalePrice && row.unitSalePrice > 0);
  const suggestedSaleTotal = allSelectedHaveSalePrice
    ? selectedRows.reduce((sum, row) => sum + (row.unitSalePrice ?? 0) * row.quantity, 0)
    : 0;

  function updateQuantity(rowKey: string, nextQty: number) {
    const safeQty = Math.max(0, Math.min(999, Math.round(nextQty)));
    const nextRows = planRows.map((row) =>
      row.key === rowKey ? { ...row, quantity: safeQty } : row
    );
    setPlanRows(nextRows);

    const nextSelected = nextRows.filter((r) => r.quantity > 0);
    if (nextSelected.length > 0 && nextSelected.every((r) => r.unitSalePrice && r.unitSalePrice > 0)) {
      const autoSale = nextSelected.reduce((sum, r) => sum + (r.unitSalePrice ?? 0) * r.quantity, 0);
      setSalePriceRaw(autoSale > 0 ? formatNumberInput(String(autoSale)) : '');
      if (errors.salePrice && autoSale > 0) {
        setErrors((prev) => ({ ...prev, salePrice: undefined }));
      }
    }

    if (errors.costPlan && safeQty > 0) {
      setErrors((prev) => ({ ...prev, costPlan: undefined }));
    }
  }

  async function handleImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrors((prev) => ({ ...prev, image: undefined }));
    setIsProcessingImage(true);
    try {
      const dataUrl = await processArtworkImage(file);
      setImageDataUrl(dataUrl);
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        image: err instanceof Error ? err.message : 'بارگذاری تصویر ناموفق بود.',
      }));
    } finally {
      setIsProcessingImage(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const nextErrors: FormErrors = {};

    const cleanName = artworkName.trim();
    if (!cleanName) {
      nextErrors.artworkName = 'نام تابلو یا طرح را وارد کنید.';
    }
    if (planRows.length > 0 && selectedItems.length === 0) {
      nextErrors.costPlan = 'لطفاً حداقل یک قاب با تعداد مشخص انتخاب کنید.';
      setIsPlansOpen(true);
    }
    if (!isValidJalaliString(orderDate)) {
      nextErrors.orderDate = 'یک تاریخ شمسی معتبر انتخاب کنید.';
    }
    if (!salePriceRaw.trim() || salePrice <= 0) {
      nextErrors.salePrice = 'مبلغ دریافتی باید بیشتر از صفر باشد.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setIsSaving(true);
    try {
      const draft: OrderDraft = {
        artworkName: cleanName,
        imageDataUrl,
        instagramId: normalizeInstagramHandle(instagramId),
        orderDate,
        salePrice,
        costPrice,
        packagingCost,
        status,
      };
      if (selectedItems.length > 0) {
        draft.items = selectedItems;
        if (selectedItems.length === 1 && selectedItems[0].planId) {
          draft.costPlanId = selectedItems[0].planId;
        }
        draft.costPlanName = selectedItems
          .map((item) => `${toPersianDigits(item.quantity)} عدد ${item.planName}`)
          .join(' + ');
      }
      await onSubmit(draft, editingOrder?.id);
      onClose();
    } catch (err) {
      setErrors({
        submit: err instanceof Error ? err.message : 'ذخیره سفارش ناموفق بود.',
      });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-3 sm:p-4 backdrop-blur-[1px] animate-overlay-in"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-form-title"
        className="flex max-h-[92dvh] w-full max-w-xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl animate-modal-in"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
          <h2 id="order-form-title" className="text-base font-semibold text-slate-900">
            {editingOrder ? 'ویرایش سفارش' : 'ثبت سفارش جدید'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن فرم سفارش"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto px-5 py-5 sm:px-6" noValidate>
          <div className="space-y-4">
            {/* Artwork image upload (optional) */}
            <div className="flex items-center gap-4">
              <OrderArtwork src={imageDataUrl} alt={artworkName || 'تصویر تابلو'} size="lg" />
              <div className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-slate-700">
                  تصویر تابلو <span className="text-xs font-normal text-slate-400">(اختیاری)</span>
                </span>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    id="order-image-input"
                    type="file"
                    accept="image/*"
                    onChange={handleImageChange}
                    className="sr-only"
                  />
                  <button
                    type="button"
                    disabled={isProcessingImage}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <ImagePlus className="h-3.5 w-3.5 text-[#02A5BB]" aria-hidden="true" />
                    {isProcessingImage
                      ? 'در حال آماده‌سازی...'
                      : imageDataUrl
                        ? 'تغییر تصویر'
                        : 'انتخاب تصویر'}
                  </button>
                  {imageDataUrl && (
                    <button
                      type="button"
                      onClick={() => setImageDataUrl(undefined)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      حذف تصویر
                    </button>
                  )}
                </div>
                {errors.image && <p className="mt-1 text-xs text-red-600">{errors.image}</p>}
              </div>
            </div>

            {/* Artwork Name */}
            <div>
              <label htmlFor="order-artwork-name" className="mb-1.5 block text-sm font-medium text-slate-700">
                نام تابلو یا طرح <span className="text-[#02A5BB]">*</span>
              </label>
              <input
                ref={nameInputRef}
                id="order-artwork-name"
                type="text"
                value={artworkName}
                onChange={(e) => {
                  setArtworkName(e.target.value);
                  if (errors.artworkName) setErrors((prev) => ({ ...prev, artworkName: undefined }));
                }}
                placeholder="مثال: موج فیروزه‌ای"
                className={`w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40 ${
                  errors.artworkName ? 'border-red-400' : 'border-slate-200 hover:border-slate-300 focus:border-[#02A5BB]'
                }`}
              />
              {errors.artworkName && <p className="mt-1 text-xs text-red-600">{errors.artworkName}</p>}
            </div>

            {/* Collapsible Multi-item Frame Type / Quantity selector */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-slate-700">
                  نوع و تعداد قاب {planRows.length > 0 && (
                    <span className="text-[#02A5BB]">*</span>
                  )}
                </span>

                {planRows.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setIsPlansOpen((prev) => !prev)}
                    aria-expanded={isPlansOpen}
                    aria-controls="order-plans-drawer"
                    className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40 ${
                      isPlansOpen
                        ? 'border-[#02A5BB]/40 bg-[#E9F7F9] text-[#027E8F]'
                        : errors.costPlan
                          ? 'border-red-300 bg-white text-red-700 hover:bg-red-50'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300'
                    }`}
                  >
                    <span>
                      {isPlansOpen
                        ? 'بستن لیست'
                        : totalFrames > 0
                          ? `تغییر (${toPersianDigits(totalFrames)} قاب)`
                          : 'انتخاب قاب'}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-150 ${isPlansOpen ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                )}
              </div>

              {planRows.length === 0 ? (
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-slate-300 bg-[#F8FAFB] px-3.5 py-3 text-xs text-slate-600">
                  <span>هنوز نوع یا پلن تابلویی در تنظیمات تعریف نشده است.</span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onGoToSettings();
                    }}
                    className="font-semibold text-[#02A5BB] hover:text-[#028FA3] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    رفتن به تنظیمات
                  </button>
                </div>
              ) : (
                <>
                  {/* Compact summary line when collapsed */}
                  {!isPlansOpen && selectedItems.length > 0 && (
                    <p
                      data-testid="selected-plans-summary"
                      className="mt-1.5 rounded-lg border border-[#02A5BB]/25 bg-[#E9F7F9]/50 px-3 py-2 text-xs text-[#027E8F] tabular-nums"
                    >
                      {selectedItems
                        .map((item) => `${toPersianDigits(item.quantity)} عدد ${item.planName}`)
                        .join(' + ')}
                    </p>
                  )}

                  {!isPlansOpen && selectedItems.length === 0 && !errors.costPlan && (
                    <p className="mt-1.5 text-xs text-slate-400">
                      هنوز قابی انتخاب نشده است؛ روی دکمه «انتخاب قاب» بزنید.
                    </p>
                  )}

                  {/* Scrollable dropdown list of frames with quantity steppers */}
                  {isPlansOpen && (
                    <div
                      id="order-plans-drawer"
                      role="group"
                      aria-label="انتخاب نوع و تعداد قاب"
                      className="mt-2 max-h-[240px] overflow-y-auto space-y-2 rounded-lg border border-slate-200 bg-[#F8FAFB] p-2"
                    >
                      {planRows.map((row) => {
                        const qty = row.quantity;
                        return (
                          <div
                            key={row.key}
                            data-testid="plan-stepper-row"
                            className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 transition-colors ${
                              qty > 0
                                ? 'border-[#02A5BB] bg-[#E9F7F9]/70'
                                : errors.costPlan
                                  ? 'border-red-300 bg-white'
                                  : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => updateQuantity(row.key, qty + 1)}
                              className="min-w-0 flex-1 text-right focus-visible:outline-none cursor-pointer"
                            >
                              <span
                                className={`block text-sm font-medium truncate ${
                                  qty > 0 ? 'text-[#027E8F]' : 'text-slate-900'
                                }`}
                              >
                                {row.planName}
                                {row.isHistoricalOnly && (
                                  <span className="mr-1.5 text-[11px] font-normal text-slate-400">
                                    (ثبت قبلی)
                                  </span>
                                )}
                              </span>
                              <span className="block text-xs tabular-nums text-slate-500">
                                {row.unitSalePrice && row.unitSalePrice > 0 ? (
                                  <>
                                    فروش: {formatToman(row.unitSalePrice)} · هزینه: {formatToman(row.unitCost)} تومان
                                  </>
                                ) : (
                                  <>
                                    هزینه: {formatToman(row.unitCost)} تومان
                                    {qty > 1 ? ` · جمع: ${formatToman(row.unitCost * qty)}` : ''}
                                  </>
                                )}
                              </span>
                            </button>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={qty === 0}
                                aria-label={`کاهش تعداد ${row.planName}`}
                                onClick={() => updateQuantity(row.key, qty - 1)}
                                className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <span
                                data-testid={`plan-qty-${row.planName}`}
                                className={`min-w-[24px] text-center text-sm font-semibold tabular-nums ${
                                  qty > 0 ? 'text-[#027E8F]' : 'text-slate-400'
                                }`}
                              >
                                {toPersianDigits(qty)}
                              </span>
                              <button
                                type="button"
                                aria-label={`افزایش تعداد ${row.planName}`}
                                onClick={() => updateQuantity(row.key, qty + 1)}
                                className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-[#E9F7F9] hover:border-[#02A5BB]/50 hover:text-[#027E8F] cursor-pointer"
                              >
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {errors.costPlan && <p className="mt-1.5 text-xs text-red-600">{errors.costPlan}</p>}
            </div>

            {/* Instagram & Shamsi Date */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="order-instagram" className="mb-1.5 block text-sm font-medium text-slate-700">
                  آیدی اینستاگرام مشتری
                </label>
                <input
                  id="order-instagram"
                  type="text"
                  dir="ltr"
                  value={instagramId}
                  onChange={(e) => setInstagramId(e.target.value)}
                  placeholder="@username"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left text-sm text-slate-900 placeholder:text-slate-400 transition-colors hover:border-slate-300 focus:border-[#02A5BB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40"
                />
              </div>

              <JalaliDatePicker
                id="order-date"
                label="تاریخ ثبت سفارش"
                value={orderDate}
                required
                error={errors.orderDate}
                align="end"
                onChange={(next) => {
                  setOrderDate(next);
                  if (errors.orderDate) setErrors((prev) => ({ ...prev, orderDate: undefined }));
                }}
              />
            </div>

            {/* Money fields: Total sale price + Packaging cost */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="order-sale-price" className="text-sm font-medium text-slate-700">
                    مبلغ فروش کل (تومان) <span className="text-[#02A5BB]">*</span>
                  </label>

                  {totalFrames > 1 && salePrice > 0 && !allSelectedHaveSalePrice && (
                    <button
                      type="button"
                      onClick={() => {
                        setSalePriceRaw(formatNumberInput(String(salePrice * totalFrames)));
                        if (errors.salePrice) setErrors((prev) => ({ ...prev, salePrice: undefined }));
                      }}
                      className="text-[11px] font-semibold text-[#02A5BB] hover:text-[#028FA3] whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
                    >
                      × {toPersianDigits(totalFrames)} قاب
                    </button>
                  )}

                  {allSelectedHaveSalePrice && suggestedSaleTotal > 0 && salePrice !== suggestedSaleTotal && (
                    <button
                      type="button"
                      onClick={() => {
                        setSalePriceRaw(formatNumberInput(String(suggestedSaleTotal)));
                        if (errors.salePrice) setErrors((prev) => ({ ...prev, salePrice: undefined }));
                      }}
                      className="text-[11px] font-semibold text-[#02A5BB] hover:text-[#028FA3] whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
                    >
                      محاسبه ({formatToman(suggestedSaleTotal)})
                    </button>
                  )}
                </div>
                <input
                  id="order-sale-price"
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={salePriceRaw}
                  onChange={(e) => {
                    setSalePriceRaw(formatNumberInput(e.target.value));
                    if (errors.salePrice) setErrors((prev) => ({ ...prev, salePrice: undefined }));
                  }}
                  placeholder="0"
                  className={`w-full rounded-lg border bg-white px-3.5 py-2.5 text-left text-sm tabular-nums text-slate-900 placeholder:text-slate-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40 ${
                    errors.salePrice ? 'border-red-400' : 'border-slate-200 hover:border-slate-300 focus:border-[#02A5BB]'
                  }`}
                />
                {allSelectedHaveSalePrice && suggestedSaleTotal > 0 && salePrice === suggestedSaleTotal && (
                  <p className="mt-1 text-[11px] text-[#027E8F] tabular-nums">
                    محاسبه خودکار برای {toPersianDigits(totalFrames)} قاب
                  </p>
                )}
                {errors.salePrice && <p className="mt-1 text-xs text-red-600">{errors.salePrice}</p>}
              </div>

              <div>
                <label htmlFor="order-packaging-cost" className="mb-1.5 block text-sm font-medium text-slate-700">
                  بسته‌بندی (تومان)
                </label>
                <input
                  id="order-packaging-cost"
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={packagingCostRaw}
                  onChange={(e) => setPackagingCostRaw(formatNumberInput(e.target.value))}
                  placeholder="0"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-left text-sm tabular-nums text-slate-900 placeholder:text-slate-400 transition-colors hover:border-slate-300 focus:border-[#02A5BB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40"
                />
              </div>
            </div>

            {/* Order status */}
            <div>
              <label htmlFor="order-status" className="mb-1.5 block text-sm font-medium text-slate-700">
                وضعیت سفارش
              </label>
              <div className="relative">
                <select
                  id="order-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as OrderStatus)}
                  className="w-full appearance-none rounded-lg border border-slate-200 bg-white py-2.5 pr-3.5 pl-9 text-right text-sm text-slate-900 transition-colors hover:border-slate-300 focus:border-[#02A5BB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40 cursor-pointer"
                >
                  {ORDER_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
              </div>
            </div>

            {/* Automatic live profit summary with clear formula breakdown */}
            <div className="border-t border-slate-100 pt-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="font-medium text-slate-700">سود خالص این سفارش</span>
                <span
                  className={`font-bold tabular-nums ${
                    liveProfit > 0
                      ? 'text-emerald-700'
                      : liveProfit < 0
                        ? 'text-red-600'
                        : 'text-slate-700'
                  }`}
                >
                  {formatToman(liveProfit)} تومان
                </span>
              </div>
              {(salePrice > 0 || costPrice > 0 || packagingCost > 0) && (
                <p className="text-xs text-slate-500 tabular-nums">
                  {formatToman(salePrice)} دریافتی
                  {' + '}
                  {formatToman(packagingCost)} بسته‌بندی
                  {' − '}
                  {formatToman(costPrice)}{' '}
                  {totalFrames > 0
                    ? `(${toPersianDigits(totalFrames)} قاب)`
                    : 'هزینه تابلو'}
                </p>
              )}
            </div>

            {errors.submit && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {errors.submit}
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={isSaving || isProcessingImage}
              className="rounded-lg bg-[#02A5BB] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#028FA3] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {isSaving ? 'در حال ذخیره...' : editingOrder ? 'ذخیره تغییرات' : 'ثبت سفارش'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
