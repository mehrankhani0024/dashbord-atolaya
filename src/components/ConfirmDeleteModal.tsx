import { useEffect } from 'react';
import { Trash2, X } from 'lucide-react';
import type { Order } from '../types/order';
import { formatJalaliDisplay, formatToman } from '../utils/jalali';

interface ConfirmDeleteModalProps {
  order: Order | null;
  onCancel: () => void;
  onConfirm: (order: Order) => void;
}

export function ConfirmDeleteModal({ order, onCancel, onConfirm }: ConfirmDeleteModalProps) {
  useEffect(() => {
    if (!order) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onCancel();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [order, onCancel]);

  if (!order) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px] animate-overlay-in"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-modal-title"
        aria-describedby="delete-modal-desc"
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl animate-modal-in"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
              <Trash2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="delete-modal-title" className="text-base font-semibold text-slate-900">
                حذف سفارش
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">این عملیات قابل بازگشت نیست</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="بستن پنجره حذف"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p id="delete-modal-desc" className="mt-4 text-sm leading-relaxed text-slate-600">
          آیا از حذف سفارش{' '}
          <span className="font-semibold text-slate-900">«{order.artworkName}»</span>{' '}
          مطمئن هستید؟
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
          <span>{formatJalaliDisplay(order.orderDate)}</span>
          <span aria-hidden="true">·</span>
          <span>{formatToman(order.salePrice)} تومان</span>
          {order.instagramId && (
            <>
              <span aria-hidden="true">·</span>
              <span dir="ltr">{order.instagramId}</span>
            </>
          )}
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            انصراف
          </button>
          <button
            type="button"
            onClick={() => onConfirm(order)}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700 whitespace-nowrap shrink-0"
          >
            حذف سفارش
          </button>
        </div>
      </div>
    </div>
  );
}
