import { useMemo, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import {
  ORDER_STATUS_LABELS,
  type DateFilterPreset,
  type Order,
} from '../types/order';
import {
  formatJalaliDisplay,
  formatToman,
  getTodayJalaliString,
  toPersianDigits,
} from '../utils/jalali';
import {
  calculateAccountingSummary,
  calculateOrderProfit,
  filterOrdersByDateRange,
  formatOrderItemsSummary,
  getPresetDateRange,
} from '../utils/orders';
import { JalaliDatePicker } from './JalaliDatePicker';

interface AccountingViewProps {
  orders: Order[];
}

const PRESET_TABS: ReadonlyArray<{ id: DateFilterPreset; label: string }> = [
  { id: 'today', label: 'امروز' },
  { id: 'week', label: 'این هفته' },
  { id: 'month', label: 'این ماه' },
  { id: 'year', label: 'امسال' },
  { id: 'custom', label: 'بازه تاریخی دلخواه' },
];

export function AccountingView({ orders }: AccountingViewProps) {
  const [preset, setPreset] = useState<DateFilterPreset>('month');
  const [customStart, setCustomStart] = useState<string>(() => getPresetDateRange('month').start);
  const [customEnd, setCustomEnd] = useState<string>(() => getTodayJalaliString());

  const activeRange = useMemo(() => {
    if (preset === 'custom') {
      return { start: customStart, end: customEnd };
    }
    return getPresetDateRange(preset);
  }, [preset, customStart, customEnd]);

  const filteredOrders = useMemo(
    () => filterOrdersByDateRange(orders, activeRange.start, activeRange.end),
    [orders, activeRange.start, activeRange.end]
  );

  const summary = useMemo(
    () => calculateAccountingSummary(filteredOrders),
    [filteredOrders]
  );

  const rangeLabel =
    activeRange.start === activeRange.end
      ? formatJalaliDisplay(activeRange.start)
      : `از ${formatJalaliDisplay(activeRange.start)} تا ${formatJalaliDisplay(activeRange.end)}`;

  return (
    <div className="space-y-6">
      {/* Heading & Filter Controls */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">حسابداری و سود</h1>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">بازه گزارش: {rangeLabel}</p>
        </div>

        {/* Interactive segmented filter tabs */}
        <div
          role="tablist"
          aria-label="فیلتر بازه زمانی حسابداری"
          className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1"
        >
          {PRESET_TABS.map((tab) => {
            const isActive = preset === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setPreset(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40 ${
                  isActive
                    ? 'bg-[#02A5BB] text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Jalali Date Range Picker */}
      {preset === 'custom' && (
        <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 sm:max-w-xl">
          <JalaliDatePicker
            id="accounting-range-start"
            label="از تاریخ"
            value={customStart}
            onChange={setCustomStart}
            align="start"
          />
          <JalaliDatePicker
            id="accounting-range-end"
            label="تا تاریخ"
            value={customEnd}
            onChange={setCustomEnd}
            align="end"
          />
        </div>
      )}

      {/* 5 Summary Metrics in clean single-level grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="block text-xs font-medium text-slate-500">مجموع فروش</span>
          <div className="mt-2.5 flex items-baseline gap-1.5">
            <span
              data-testid="metric-total-sales"
              className="text-xl font-bold tabular-nums text-slate-900"
            >
              {formatToman(summary.totalSales)}
            </span>
            <span className="text-xs text-slate-400">تومان</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="block text-xs font-medium text-slate-500">تعداد تابلوهای فروخته‌شده</span>
          <div className="mt-2.5 flex items-baseline gap-1.5">
            <span
              data-testid="metric-total-count"
              className="text-xl font-bold tabular-nums text-slate-900"
            >
              {toPersianDigits(summary.totalCount)}
            </span>
            <span className="text-xs text-slate-400">عدد</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="block text-xs font-medium text-slate-500">مجموع بسته‌بندی دریافتی</span>
          <div className="mt-2.5 flex items-baseline gap-1.5">
            <span
              data-testid="metric-total-packaging"
              className="text-xl font-bold tabular-nums text-slate-900"
            >
              {formatToman(summary.totalPackagingCost)}
            </span>
            <span className="text-xs text-slate-400">تومان</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <span className="block text-xs font-medium text-slate-500">مجموع هزینه تمام‌شده</span>
          <div className="mt-2.5 flex items-baseline gap-1.5">
            <span
              data-testid="metric-total-cost"
              className="text-xl font-bold tabular-nums text-slate-900"
            >
              {formatToman(summary.totalProductCost)}
            </span>
            <span className="text-xs text-slate-400">تومان</span>
          </div>
        </div>

        <div className="rounded-xl border border-[#02A5BB]/35 bg-[#E9F7F9]/60 p-5 sm:col-span-2 lg:col-span-1">
          <span className="block text-xs font-medium text-[#027E8F]">مجموع سود خالص</span>
          <div className="mt-2.5 flex items-baseline gap-1.5">
            <span
              data-testid="metric-net-profit"
              className={`text-xl font-bold tabular-nums ${
                summary.netProfit < 0 ? 'text-red-600' : 'text-[#027E8F]'
              }`}
            >
              {formatToman(summary.netProfit)}
            </span>
            <span className="text-xs text-[#027E8F]/75">تومان</span>
          </div>
        </div>
      </div>

      {/* Formula note (quiet unboxed text) */}
      <p className="text-xs text-slate-500">
        فرمول محاسبه: سود هر سفارش = مبلغ فروش + بسته‌بندی − هزینه تمام‌شده تابلو. سفارش‌های حذف‌شده در محاسبات لحاظ نمی‌شوند.
      </p>

      {/* Filtered orders financial breakdown */}
      {filteredOrders.length === 0 ? (
        <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
            <BarChart3 className="h-6 w-6 stroke-[1.5]" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-sm font-semibold text-slate-900">
            سفارشی در این بازه زمانی یافت نشد
          </h2>
          <p className="mt-1.5 text-xs text-slate-500">
            بازه زمانی دیگری انتخاب کنید یا سفارش جدیدی ثبت نمایید.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-5 py-3.5">
            <h2 className="text-sm font-semibold text-slate-900 tabular-nums">
              جزئیات سفارش‌های این بازه ({toPersianDigits(filteredOrders.length)})
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-right text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F8FAFB] text-xs font-medium text-slate-500">
                  <th scope="col" className="px-4 py-3">
                    نام تابلو
                  </th>
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">
                    تاریخ
                  </th>
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">
                    وضعیت
                  </th>
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">
                    مبلغ فروش (تومان)
                  </th>
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">
                    هزینه تمام‌شده (تومان)
                  </th>
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">
                    بسته‌بندی (تومان)
                  </th>
                  <th scope="col" className="px-4 py-3 whitespace-nowrap">
                    سود خالص (تومان)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((order) => {
                  const profit = calculateOrderProfit(order);
                  return (
                    <tr key={order.id} className="hover:bg-[#F8FAFB]">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        <span>{order.artworkName}</span>
                        {(() => {
                          const itemsText = formatOrderItemsSummary(order);
                          return itemsText ? (
                            <span className="mt-0.5 block text-xs font-normal text-slate-400 tabular-nums">
                              {itemsText}
                            </span>
                          ) : null;
                        })()}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums text-slate-600">
                        {formatJalaliDisplay(order.orderDate)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-600">
                        {ORDER_STATUS_LABELS[order.status]}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums text-slate-800">
                        {formatToman(order.salePrice)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums text-slate-600">
                        {formatToman(order.costPrice)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums text-slate-600">
                        {formatToman(order.packagingCost)}
                      </td>
                      <td
                        className={`px-4 py-3 whitespace-nowrap tabular-nums font-semibold ${
                          profit > 0
                            ? 'text-emerald-700'
                            : profit < 0
                              ? 'text-red-600'
                              : 'text-slate-700'
                        }`}
                      >
                        {formatToman(profit)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
