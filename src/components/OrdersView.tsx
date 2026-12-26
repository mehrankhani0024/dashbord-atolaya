import { Fragment } from 'react';
import { ChevronDown, Frame, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  ORDER_STATUS_OPTIONS,
  type FrameOrderBatch,
  type Order,
  type OrderStatus,
} from '../types/order';
import { formatJalaliDisplay, formatToman, toPersianDigits } from '../utils/jalali';
import { formatOrderItemsSummary } from '../utils/orders';
import { FrameSummaryPanel } from './FrameSummaryPanel';
import { OrderArtwork } from './OrderArtwork';

interface OrdersViewProps {
  orders: Order[];
  frameBatches: FrameOrderBatch[];
  isLoading: boolean;
  onCreateClick: () => void;
  onEditOrder: (order: Order) => void;
  onDeleteRequest: (order: Order) => void;
  onStatusChange: (order: Order, nextStatus: OrderStatus) => void;
  onMarkFramesOrdered: (scopedOrders: Order[], onlyUnshipped: boolean) => Promise<void>;
  onUndoFrameBatch: (batchId: string) => Promise<void>;
  onNotify?: (message: string) => void;
}

const STATUS_SELECT_STYLE: Record<OrderStatus, string> = {
  registered: 'text-slate-700 border-slate-200 bg-slate-50/70',
  preparing: 'text-amber-800 border-amber-200 bg-amber-50/70',
  ready: 'text-[#027E8F] border-[#02A5BB]/30 bg-[#E9F7F9]/70',
  shipped: 'text-emerald-800 border-emerald-200 bg-emerald-50/70',
};

export function OrdersView({
  orders,
  frameBatches,
  isLoading,
  onCreateClick,
  onEditOrder,
  onDeleteRequest,
  onStatusChange,
  onMarkFramesOrdered,
  onUndoFrameBatch,
  onNotify,
}: OrdersViewProps) {
  const activeCount = orders.filter((o) => o.status !== 'shipped').length;
  const shippedCount = orders.length - activeCount;

  if (isLoading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="divide-y divide-slate-100">
          {[1, 2, 3].map((row) => (
            <div key={row} className="flex items-center gap-4 px-5 py-4 animate-pulse">
              <div className="h-14 w-14 rounded-lg bg-slate-100" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-44 rounded bg-slate-100" />
                <div className="h-3 w-28 rounded bg-slate-100" />
              </div>
              <div className="h-8 w-28 rounded-lg bg-slate-100" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="flex min-h-[420px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#E9F7F9] text-[#02A5BB]">
          <Frame className="h-7 w-7 stroke-[1.5]" aria-hidden="true" />
        </div>
        <h2 className="mt-5 text-lg font-semibold text-slate-900">هنوز سفارشی ثبت نشده است</h2>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-500">
          برای شروع مدیریت سفارش‌های آتولایا، اولین سفارش را با نام تابلو، تاریخ شمسی و مبالغ فروش ثبت کنید.
        </p>
        <button
          type="button"
          onClick={onCreateClick}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#02A5BB] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#028FA3] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          ثبت اولین سفارش
        </button>
      </div>
    );
  }

  const firstShippedIndex = orders.findIndex((o) => o.status === 'shipped');

  return (
    <div className="space-y-5">
      {/* Frame supplier counter & date-filtered export summary */}
      <FrameSummaryPanel
        orders={orders}
        frameBatches={frameBatches}
        onMarkFramesOrdered={onMarkFramesOrdered}
        onUndoFrameBatch={onUndoFrameBatch}
        onNotify={onNotify}
      />

      {/* Quiet unboxed summary line */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm pt-1">
        <h1 className="text-lg font-semibold text-slate-900">لیست سفارشات</h1>
        <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
          <span>{toPersianDigits(activeCount)} سفارش در صف ارسال</span>
          <span aria-hidden="true">·</span>
          <span>{toPersianDigits(shippedCount)} ارسال شده</span>
        </div>
      </div>

      {/* Desktop table */}
      <div className="hidden md:block overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-right text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-[#F8FAFB] text-xs font-medium text-slate-500">
                <th scope="col" className="w-[84px] px-4 py-3.5 text-center">
                  تصویر تابلو
                </th>
                <th scope="col" className="px-4 py-3.5">
                  نام تابلو
                </th>
                <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                  آیدی اینستاگرام
                </th>
                <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                  تاریخ ثبت
                </th>
                <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                  مبلغ فروش
                </th>
                <th scope="col" className="px-4 py-3.5 whitespace-nowrap">
                  هزینه بسته‌بندی
                </th>
                <th scope="col" className="w-[176px] px-4 py-3.5">
                  وضعیت سفارش
                </th>
                <th scope="col" className="w-[100px] px-4 py-3.5 text-center">
                  عملیات
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((order, index) => {
                const isShipped = order.status === 'shipped';
                const showHistoryDivider =
                  firstShippedIndex > 0 && index === firstShippedIndex;

                return (
                  <Fragment key={order.id}>
                    {showHistoryDivider && (
                      <tr className="bg-[#F6F8F9]">
                        <td
                          colSpan={8}
                          className="px-4 py-2 text-xs font-medium text-slate-500 tabular-nums"
                        >
                          تاریخچه سفارش‌های ارسال‌شده ({toPersianDigits(shippedCount)})
                        </td>
                      </tr>
                    )}
                    <tr
                      data-testid="order-row"
                      data-status={order.status}
                      className={`transition-colors hover:bg-[#F8FAFB] ${
                        isShipped ? 'text-slate-500 bg-slate-50/40' : 'text-slate-800'
                      }`}
                    >
                      <td className="px-4 py-3 text-center">
                        <div className="inline-flex justify-center">
                          <OrderArtwork
                            src={order.imageDataUrl}
                            alt={order.artworkName}
                            size="md"
                          />
                        </div>
                      </td>

                      <td className="px-4 py-3 font-medium">
                        <span className={isShipped ? 'text-slate-600' : 'text-slate-900'}>
                          {order.artworkName}
                        </span>
                        {(() => {
                          const summary = formatOrderItemsSummary(order);
                          if (!summary && !order.frameOrderedAt) return null;
                          return (
                            <>
                              {summary && (
                                <span className="mt-0.5 block text-xs font-normal text-slate-400 tabular-nums">
                                  {summary}
                                </span>
                              )}
                              {order.frameOrderedAt && (
                                <span className="mt-0.5 block whitespace-nowrap text-xs font-medium text-[#027E8F]">
                                  قاب سفارش شده
                                </span>
                              )}
                            </>
                          );
                        })()}
                      </td>

                      <td className="px-4 py-3">
                        {order.instagramId ? (
                          <span dir="ltr" className="inline-block text-sm text-slate-600">
                            {order.instagramId}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap tabular-nums text-slate-600">
                        {formatJalaliDisplay(order.orderDate)}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap tabular-nums font-medium">
                        <span className={isShipped ? 'text-slate-600' : 'text-slate-900'}>
                          {formatToman(order.salePrice)}
                        </span>
                        <span className="mr-1 text-xs font-normal text-slate-400">تومان</span>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap tabular-nums text-slate-600">
                        {formatToman(order.packagingCost)}
                        <span className="mr-1 text-xs text-slate-400">تومان</span>
                      </td>

                      <td className="px-4 py-3">
                        <div className="relative">
                          <select
                            aria-label={`وضعیت سفارش ${order.artworkName}`}
                            value={order.status}
                            onChange={(e) => onStatusChange(order, e.target.value as OrderStatus)}
                            className={`w-full appearance-none rounded-lg border py-1.5 pr-3 pl-8 text-right text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40 cursor-pointer ${STATUS_SELECT_STYLE[order.status]}`}
                          >
                            {ORDER_STATUS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value} className="bg-white text-slate-900">
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <ChevronDown
                            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 opacity-60"
                            aria-hidden="true"
                          />
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditOrder(order)}
                            aria-label={`ویرایش سفارش ${order.artworkName}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-[#E9F7F9] hover:text-[#02A5BB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRequest(order)}
                            aria-label={`حذف سفارش ${order.artworkName}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400/40"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile card list (clean single elevation, zero horizontal overflow) */}
      <div className="space-y-3 md:hidden">
        {orders.map((order, index) => {
          const isShipped = order.status === 'shipped';
          const showHistoryDivider =
            firstShippedIndex > 0 && index === firstShippedIndex;

          return (
            <Fragment key={order.id}>
              {showHistoryDivider && (
                <div className="pt-2 pb-1 text-xs font-medium text-slate-500 tabular-nums">
                  تاریخچه سفارش‌های ارسال‌شده ({toPersianDigits(shippedCount)})
                </div>
              )}
              <article
                data-testid="order-card"
                data-status={order.status}
                className={`rounded-xl border border-slate-200 p-4 ${
                  isShipped ? 'bg-slate-50/70' : 'bg-white'
                }`}
              >
                <div className="flex items-start gap-3">
                  <OrderArtwork src={order.imageDataUrl} alt={order.artworkName} size="md" />
                  <div className="min-w-0 flex-1">
                    <h3 className={`text-sm font-semibold truncate ${isShipped ? 'text-slate-600' : 'text-slate-900'}`}>
                      {order.artworkName}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 tabular-nums">
                      <span>{formatJalaliDisplay(order.orderDate)}</span>
                      {(() => {
                        const summary = formatOrderItemsSummary(order);
                        return summary ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{summary}</span>
                          </>
                        ) : null;
                      })()}
                      {order.instagramId && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span dir="ltr">{order.instagramId}</span>
                        </>
                      )}
                    </div>
                    {order.frameOrderedAt && (
                      <p className="mt-1 text-xs font-medium text-[#027E8F]">
                        قاب سفارش شده
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-3.5 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs">
                  <div>
                    <span className="block text-slate-400">مبلغ فروش</span>
                    <span className="mt-0.5 block font-semibold tabular-nums text-slate-900">
                      {formatToman(order.salePrice)} تومان
                    </span>
                  </div>
                  <div>
                    <span className="block text-slate-400">بسته‌بندی</span>
                    <span className="mt-0.5 block font-medium tabular-nums text-slate-700">
                      {formatToman(order.packagingCost)} تومان
                    </span>
                  </div>
                </div>

                <div className="mt-3.5 flex items-center gap-2 border-t border-slate-100 pt-3">
                  <div className="relative min-w-0 flex-1">
                    <select
                      aria-label={`وضعیت سفارش ${order.artworkName}`}
                      value={order.status}
                      onChange={(e) => onStatusChange(order, e.target.value as OrderStatus)}
                      className={`h-10 w-full appearance-none rounded-lg border pr-3 pl-8 text-right text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40 ${STATUS_SELECT_STYLE[order.status]}`}
                    >
                      {ORDER_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value} className="bg-white text-slate-900">
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 opacity-60"
                      aria-hidden="true"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => onEditOrder(order)}
                    aria-label={`ویرایش سفارش ${order.artworkName}`}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-[#E9F7F9] hover:text-[#02A5BB]"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRequest(order)}
                    aria-label={`حذف سفارش ${order.artworkName}`}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
