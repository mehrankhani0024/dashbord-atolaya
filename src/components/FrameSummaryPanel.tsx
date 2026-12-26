import { useMemo, useState } from 'react';
import { Check, CheckCheck, Copy, FileText, History, RotateCcw } from 'lucide-react';
import type { FrameOrderBatch, Order } from '../types/order';
import {
  formatJalaliDisplay,
  getTodayJalaliString,
  toPersianDigits,
} from '../utils/jalali';
import {
  calculateFrameSummary,
  filterOrdersByDateRange,
  formatFrameSummaryText,
  getPresetDateRange,
} from '../utils/orders';
import { JalaliDatePicker } from './JalaliDatePicker';

type FrameRangePreset = 'all' | 'today' | 'week' | 'custom';

interface FrameSummaryPanelProps {
  orders: Order[];
  frameBatches: FrameOrderBatch[];
  onMarkFramesOrdered: (scopedOrders: Order[], onlyUnshipped: boolean) => Promise<void>;
  onUndoFrameBatch: (batchId: string) => Promise<void>;
  onNotify?: (message: string) => void;
}

const RANGE_TABS: ReadonlyArray<{ id: FrameRangePreset; label: string }> = [
  { id: 'all', label: 'همه تاریخ‌ها' },
  { id: 'today', label: 'امروز' },
  { id: 'week', label: 'این هفته' },
  { id: 'custom', label: 'بازه دلخواه' },
];

async function copyTextSafely(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below for iframe clipboard restrictions
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function FrameSummaryPanel({
  orders,
  frameBatches,
  onMarkFramesOrdered,
  onUndoFrameBatch,
  onNotify,
}: FrameSummaryPanelProps) {
  const [preset, setPreset] = useState<FrameRangePreset>('all');
  const [customStart, setCustomStart] = useState<string>(() => getPresetDateRange('week').start);
  const [customEnd, setCustomEnd] = useState<string>(() => getTodayJalaliString());
  const [onlyUnorderedFrames, setOnlyUnorderedFrames] = useState(true);
  const [onlyUnshipped, setOnlyUnshipped] = useState(true);
  const [showPreview, setShowPreview] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isSavingBatch, setIsSavingBatch] = useState(false);
  const [undoingId, setUndoingId] = useState<string | null>(null);

  const rangeInfo = useMemo(() => {
    if (preset === 'all') {
      return { start: '', end: '', label: 'همه تاریخ‌ها' };
    }
    if (preset === 'today') {
      const r = getPresetDateRange('today');
      return { start: r.start, end: r.end, label: formatJalaliDisplay(r.start) };
    }
    if (preset === 'week') {
      const r = getPresetDateRange('week');
      return {
        start: r.start,
        end: r.end,
        label: `${formatJalaliDisplay(r.start)} تا ${formatJalaliDisplay(r.end)}`,
      };
    }
    const label =
      customStart === customEnd
        ? formatJalaliDisplay(customStart)
        : `${formatJalaliDisplay(customStart)} تا ${formatJalaliDisplay(customEnd)}`;
    return { start: customStart, end: customEnd, label };
  }, [preset, customStart, customEnd]);

  const rangedOrders = useMemo(() => {
    if (preset === 'all') return orders;
    return filterOrdersByDateRange(orders, rangeInfo.start, rangeInfo.end);
  }, [orders, preset, rangeInfo.start, rangeInfo.end]);

  const summary = useMemo(
    () =>
      calculateFrameSummary(rangedOrders, {
        onlyUnshipped,
        onlyUnorderedFrames,
      }),
    [rangedOrders, onlyUnshipped, onlyUnorderedFrames]
  );

  const scopeLabel = useMemo(() => {
    const parts: string[] = [];
    if (onlyUnorderedFrames) parts.push('قاب سفارش‌داده‌نشده');
    if (onlyUnshipped) parts.push('ارسال‌نشده');
    return parts.length > 0 ? parts.join(' و ') : 'همه سفارش‌ها';
  }, [onlyUnorderedFrames, onlyUnshipped]);

  const exportText = useMemo(
    () => formatFrameSummaryText(summary, rangeInfo.label, scopeLabel),
    [summary, rangeInfo.label, scopeLabel]
  );

  async function handleCopy() {
    if (summary.totalFrames === 0) return;
    const ok = await copyTextSafely(exportText);
    if (ok) {
      setCopied(true);
      onNotify?.('لیست سفارش قاب کپی شد.');
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      setShowPreview(true);
      onNotify?.('متن خروجی نمایش داده شد؛ آن را انتخاب و کپی کنید.');
    }
  }

  async function handleMarkOrdered() {
    if (summary.totalFrames === 0 || isSavingBatch) return;
    setIsSavingBatch(true);
    try {
      await onMarkFramesOrdered(rangedOrders, onlyUnshipped);
      setShowPreview(false);
    } finally {
      setIsSavingBatch(false);
    }
  }

  async function handleUndoBatch(batchId: string) {
    if (undoingId) return;
    setUndoingId(batchId);
    try {
      await onUndoFrameBatch(batchId);
    } finally {
      setUndoingId(null);
    }
  }

  return (
    <section
      aria-labelledby="frame-summary-title"
      data-testid="frame-summary-panel"
      className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4"
    >
      {/* Top row: Title + total count + range tabs */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <h2 id="frame-summary-title" className="text-sm font-semibold text-slate-900">
            حساب کتاب قاب‌ها
          </h2>
          <span
            data-testid="frame-summary-total"
            className="text-xs font-medium text-[#027E8F] tabular-nums"
          >
            جمع کل: {toPersianDigits(summary.totalFrames)} قاب
          </span>
          {summary.orderCount > 0 && (
            <span className="text-xs text-slate-400 tabular-nums">
              ({toPersianDigits(summary.orderCount)} سفارش)
            </span>
          )}
        </div>

        <div
          role="tablist"
          aria-label="فیلتر بازه زمانی قاب‌ها"
          className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-[#F8FAFB] p-1"
        >
          {RANGE_TABS.map((tab) => {
            const active = preset === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPreset(tab.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40 ${
                  active
                    ? 'bg-[#02A5BB] text-white'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Jalali date range inputs */}
      {preset === 'custom' && (
        <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2 sm:max-w-lg">
          <JalaliDatePicker
            id="frame-range-start"
            label="از تاریخ"
            value={customStart}
            onChange={setCustomStart}
            align="start"
          />
          <JalaliDatePicker
            id="frame-range-end"
            label="تا تاریخ"
            value={customEnd}
            onChange={setCustomEnd}
            align="end"
          />
        </div>
      )}

      {/* Breakdown rows */}
      {summary.rows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-[#F8FAFB] px-4 py-4 text-center text-xs text-slate-500">
          {onlyUnorderedFrames
            ? 'همه قاب‌های این بازه سفارش داده شده‌اند؛ با ثبت سفارش جدید، آمار آن اینجا نمایش داده می‌شود.'
            : onlyUnshipped
              ? 'در این بازه زمانی، قاب ارسال‌نشده‌ای برای سفارش وجود ندارد.'
              : 'در این بازه زمانی، سفارشی با نوع قاب ثبت نشده است.'}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {summary.rows.map((row) => (
            <div
              key={row.key}
              data-testid="frame-summary-item"
              className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/90 bg-[#F8FAFB] px-3.5 py-2.5"
            >
              <span className="min-w-0 truncate text-xs sm:text-sm font-medium text-slate-800">
                {row.planName}
              </span>
              <span className="shrink-0 whitespace-nowrap text-sm font-bold tabular-nums text-[#027E8F]">
                {toPersianDigits(row.quantity)}{' '}
                <span className="text-[11px] font-normal text-slate-500">عدد</span>
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Controls row: Filters + Export & Mark Ordered actions */}
      <div className="flex flex-col gap-3 border-t border-slate-100 pt-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyUnorderedFrames}
              onChange={(e) => setOnlyUnorderedFrames(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#02A5BB] accent-[#02A5BB] focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40 cursor-pointer"
            />
            <span>فقط قاب‌سفارش‌داده‌نشده‌ها</span>
          </label>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyUnshipped}
              onChange={(e) => setOnlyUnshipped(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#02A5BB] accent-[#02A5BB] focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40 cursor-pointer"
            />
            <span>فقط ارسال‌نشده‌ها</span>
          </label>

          {frameBatches.length > 0 && (
            <button
              type="button"
              onClick={() => setShowHistory((prev) => !prev)}
              aria-expanded={showHistory}
              className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showHistory ? 'text-[#027E8F]' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="tabular-nums">
                تاریخچه ({toPersianDigits(frameBatches.length)})
              </span>
            </button>
          )}
        </div>

        {summary.totalFrames > 0 && (
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <button
              type="button"
              onClick={() => setShowPreview((prev) => !prev)}
              aria-expanded={showPreview}
              className="inline-flex h-9 sm:h-8 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              {showPreview ? 'بستن متن' : 'متن خروجی'}
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex h-9 sm:h-8 items-center justify-center gap-1.5 rounded-lg bg-[#E9F7F9] px-3 text-xs font-medium text-[#027E8F] transition-colors hover:bg-[#d8f1f5] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copied ? 'کپی شد' : 'کپی لیست قاب'}
            </button>

            {onlyUnorderedFrames && (
              <button
                type="button"
                disabled={isSavingBatch}
                onClick={handleMarkOrdered}
                className="col-span-2 inline-flex h-9 sm:h-8 items-center justify-center gap-1.5 rounded-lg bg-[#02A5BB] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#028FA3] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {isSavingBatch ? 'در حال ثبت...' : 'ثبت سفارش قاب'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Expandable clean text export preview */}
      {showPreview && summary.totalFrames > 0 && (
        <pre
          data-testid="frame-summary-export-text"
          className="overflow-x-auto rounded-lg border border-slate-200 bg-[#F8FAFB] p-3.5 text-xs leading-relaxed text-slate-800 whitespace-pre-wrap select-all font-sans"
        >
          {exportText}
        </pre>
      )}

      {/* Collapsible supplier batch history */}
      {showHistory && frameBatches.length > 0 && (
        <div
          data-testid="frame-batch-history"
          className="rounded-lg border border-slate-200 bg-[#F8FAFB] p-3.5 space-y-2.5"
        >
          <p className="text-xs font-semibold text-slate-700">
            تاریخچه دفعات سفارش قاب
          </p>
          <ul className="divide-y divide-slate-200/70">
            {frameBatches.map((batch) => {
              const itemsText = batch.items
                .map((row) => `${toPersianDigits(row.quantity)} عدد ${row.planName}`)
                .join(' + ');
              return (
                <li
                  key={batch.id}
                  data-testid="frame-batch-row"
                  className="flex flex-col gap-2 py-2.5 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 text-xs">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                      <span className="font-semibold text-slate-900">
                        {formatJalaliDisplay(batch.orderedDate)}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        |
                      </span>
                      <span className="font-medium text-[#027E8F]">
                        {toPersianDigits(batch.totalFrames)} قاب
                      </span>
                      <span className="text-slate-400">
                        ({toPersianDigits(batch.orderCount)} سفارش)
                      </span>
                    </div>
                    <p className="mt-1 text-slate-600 tabular-nums">{itemsText}</p>
                  </div>

                  <button
                    type="button"
                    disabled={undoingId === batch.id}
                    onClick={() => handleUndoBatch(batch.id)}
                    className="inline-flex h-7 items-center justify-center gap-1 self-start rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-600 transition-colors hover:bg-red-50 hover:border-red-200 hover:text-red-600 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 sm:self-center"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    {undoingId === batch.id ? '...' : 'برگرداندن'}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
