import { useEffect, useRef, useState } from 'react';
import { Download, Upload, X, AlertCircle, CheckCircle2 } from 'lucide-react';
import type { AppSettings, FrameOrderBatch, Order } from '../types/order';
import { parseAndValidateBackup, serializeBackup } from '../utils/backup';
import { getTodayJalaliString, toPersianDigits } from '../utils/jalali';

interface BackupModalProps {
  isOpen: boolean;
  orders: Order[];
  settings: AppSettings;
  frameBatches: FrameOrderBatch[];
  onClose: () => void;
  onRestore: (
    orders: Order[],
    mode: 'replace' | 'merge',
    settings?: AppSettings,
    frameBatches?: FrameOrderBatch[]
  ) => Promise<void>;
}

export function BackupModal({
  isOpen,
  orders,
  settings,
  frameBatches,
  onClose,
  onRestore,
}: BackupModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingOrders, setPendingOrders] = useState<Order[] | null>(null);
  const [pendingSettings, setPendingSettings] = useState<AppSettings | undefined>(undefined);
  const [pendingBatches, setPendingBatches] = useState<FrameOrderBatch[] | undefined>(undefined);
  const [pendingFileName, setPendingFileName] = useState<string>('');
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [error, setError] = useState<string | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setPendingOrders(null);
      setPendingSettings(undefined);
      setPendingBatches(undefined);
      setPendingFileName('');
      setRestoreMode('merge');
      setError(null);
      setIsRestoring(false);
      return;
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  function handleExport() {
    const json = serializeBackup(orders, new Date(), settings, frameBatches);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const today = getTodayJalaliString().replace(/\//g, '-');
    const a = document.createElement('a');
    a.href = url;
    a.download = `atolaya-backup-${today}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    setPendingOrders(null);
    setPendingSettings(undefined);
    setPendingBatches(undefined);
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const result = parseAndValidateBackup(text);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setPendingOrders(result.orders);
      setPendingSettings(result.settings);
      setPendingBatches(result.frameBatches);
      setPendingFileName(file.name);
    } catch {
      setError('خواندن فایل بکاپ ناموفق بود.');
    }
  }

  async function handleConfirmRestore() {
    if (!pendingOrders) return;
    setIsRestoring(true);
    setError(null);
    try {
      await onRestore(pendingOrders, restoreMode, pendingSettings, pendingBatches);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در بازیابی اطلاعات.');
    } finally {
      setIsRestoring(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px] animate-overlay-in"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="backup-modal-title"
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl animate-modal-in"
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 id="backup-modal-title" className="text-base font-semibold text-slate-900">
              پشتیبان‌گیری و بازیابی اطلاعات
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              اطلاعات به صورت محلی در مرورگر (IndexedDB) ذخیره می‌شوند.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره بکاپ"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Export section */}
        <div className="py-5 border-b border-slate-100">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">دریافت فایل بکاپ</h3>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                شامل {toPersianDigits(orders.length)} سفارش، تصاویر و تنظیمات قیمت تابلوها
              </p>
            </div>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#02A5BB] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#028FA3] whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              دانلود بکاپ JSON
            </button>
          </div>
        </div>

        {/* Import / Restore section */}
        <div className="pt-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">بازیابی از فایل بکاپ</h3>
              <p className="mt-1 text-xs text-slate-500">
                فایل JSON خروجی‌گرفته‌شده قبلی را انتخاب کنید
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileSelect}
              className="sr-only"
              aria-label="انتخاب فایل بکاپ JSON"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              انتخاب فایل
            </button>
          </div>

          {error && (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {pendingOrders && (
            <div className="mt-4 rounded-lg border border-[#02A5BB]/25 bg-[#E9F7F9]/60 p-4">
              <div className="flex items-start gap-2.5 text-sm text-slate-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#02A5BB]" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-medium truncate" dir="auto">
                    {pendingFileName}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                    {toPersianDigits(pendingOrders.length)} سفارش معتبر یافت شد. روش بازیابی را انتخاب کنید:
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-col gap-2 text-xs text-slate-700">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="radio"
                    name="restoreMode"
                    value="merge"
                    checked={restoreMode === 'merge'}
                    onChange={() => setRestoreMode('merge')}
                    className="accent-[#02A5BB]"
                  />
                  <span>ترکیب با سفارش‌های فعلی (سفارش‌های هم‌شناسه به‌روز می‌شوند)</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="radio"
                    name="restoreMode"
                    value="replace"
                    checked={restoreMode === 'replace'}
                    onChange={() => setRestoreMode('replace')}
                    className="accent-[#02A5BB]"
                  />
                  <span>جایگزینی کامل (اطلاعات فعلی پاک و با فایل بکاپ جایگزین می‌شوند)</span>
                </label>
              </div>

              <div className="mt-4 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPendingOrders(null);
                    setPendingFileName('');
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  لغو
                </button>
                <button
                  type="button"
                  disabled={isRestoring}
                  onClick={handleConfirmRestore}
                  className="rounded-lg bg-[#02A5BB] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#028FA3] disabled:opacity-60"
                >
                  {isRestoring ? 'در حال بازیابی...' : 'تأیید و بازیابی'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
