import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Database, Plus } from 'lucide-react';
import {
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  type FrameOrderBatch,
  type Order,
  type OrderDraft,
  type OrderStatus,
} from './types/order';
import {
  deleteFrameOrderBatchWithUndo,
  deleteOrderById,
  getAllFrameBatches,
  getAllOrders,
  getSettings,
  mergeFrameBatches,
  mergeOrders,
  replaceAllFrameBatches,
  replaceAllOrders,
  saveFrameOrderBatchWithOrders,
  saveOrder,
  saveSettings,
} from './db/indexedDb';
import {
  createFrameOrderBatch,
  createOrderId,
  sortOrdersForDisplay,
  undoFrameOrderBatch,
} from './utils/orders';
import { toPersianDigits } from './utils/jalali';
import { OrdersView } from './components/OrdersView';
import { AccountingView } from './components/AccountingView';
import { SettingsView } from './components/SettingsView';
import { OrderFormModal } from './components/OrderFormModal';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { BackupModal } from './components/BackupModal';

type AppPage = 'orders' | 'accounting' | 'settings';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error';
}

export default function App() {
  const [activePage, setActivePage] = useState<AppPage>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [frameBatches, setFrameBatches] = useState<FrameOrderBatch[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [storageError, setStorageError] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [deletingOrder, setDeletingOrder] = useState<Order | null>(null);
  const [isBackupOpen, setIsBackupOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    const id = Date.now();
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev && prev.id === id ? null : prev));
    }, 2800);
  }, []);

  const loadData = useCallback(async () => {
    try {
      setStorageError(null);
      const [ordersData, settingsData, batchesData] = await Promise.all([
        getAllOrders(),
        getSettings(),
        getAllFrameBatches(),
      ]);
      setOrders(sortOrdersForDisplay(ordersData));
      setSettings(settingsData);
      setFrameBatches(batchesData);
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'خطا در خواندن اطلاعات از حافظه محلی مرورگر.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const sortedOrders = useMemo(() => sortOrdersForDisplay(orders), [orders]);

  const handleOpenCreate = useCallback(() => {
    setEditingOrder(null);
    setIsFormOpen(true);
  }, []);

  const handleOpenEdit = useCallback((order: Order) => {
    setEditingOrder(order);
    setIsFormOpen(true);
  }, []);

  const handleSaveOrder = useCallback(
    async (draft: OrderDraft, editingId?: string) => {
      const now = Date.now();
      const existing = editingId ? orders.find((o) => o.id === editingId) : undefined;
      const nextOrder: Order = {
        id: existing?.id ?? createOrderId(),
        ...draft,
        ...(existing?.frameOrderedAt ? { frameOrderedAt: existing.frameOrderedAt } : {}),
        ...(existing?.frameOrderBatchId ? { frameOrderBatchId: existing.frameOrderBatchId } : {}),
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };

      await saveOrder(nextOrder);
      setOrders((prev) => {
        const filtered = prev.filter((o) => o.id !== nextOrder.id);
        return sortOrdersForDisplay([nextOrder, ...filtered]);
      });

      showToast(existing ? 'تغییرات سفارش ذخیره شد.' : 'سفارش جدید ثبت شد.');
    },
    [orders, showToast]
  );

  const handleStatusChange = useCallback(
    async (order: Order, nextStatus: OrderStatus) => {
      if (order.status === nextStatus) return;
      const updated: Order = {
        ...order,
        status: nextStatus,
        updatedAt: Date.now(),
      };

      try {
        await saveOrder(updated);
        setOrders((prev) =>
          sortOrdersForDisplay(prev.map((o) => (o.id === order.id ? updated : o)))
        );
        if (nextStatus === 'shipped') {
          showToast('سفارش به تاریخچه ارسال‌شده منتقل شد.');
        } else if (order.status === 'shipped') {
          showToast('سفارش به لیست سفارش‌های فعال بازگردانده شد.');
        }
      } catch {
        showToast('تغییر وضعیت سفارش ذخیره نشد.', 'error');
      }
    },
    [showToast]
  );

  const handleConfirmDelete = useCallback(
    async (order: Order) => {
      try {
        await deleteOrderById(order.id);
        setOrders((prev) => prev.filter((o) => o.id !== order.id));
        setDeletingOrder(null);
        showToast('سفارش حذف شد.');
      } catch {
        showToast('حذف سفارش ناموفق بود.', 'error');
      }
    },
    [showToast]
  );

  const settingsRef = useRef<AppSettings>(DEFAULT_APP_SETTINGS);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const handleSaveSettings = useCallback(
    async (
      updater: AppSettings | ((prev: AppSettings) => AppSettings),
      toastMessage = 'تنظیمات ذخیره شد.'
    ) => {
      const previous = settingsRef.current;
      const nextSettings = typeof updater === 'function' ? updater(previous) : updater;
      settingsRef.current = nextSettings;
      setSettings(nextSettings);
      try {
        await saveSettings(nextSettings);
        showToast(toastMessage);
      } catch {
        settingsRef.current = previous;
        setSettings(previous);
        showToast('ذخیره تنظیمات ناموفق بود.', 'error');
      }
    },
    [showToast]
  );

  const handleMarkFramesOrdered = useCallback(
    async (scopedOrders: Order[], onlyUnshipped: boolean) => {
      const created = createFrameOrderBatch(scopedOrders, { onlyUnshipped });
      if (!created) return;
      const { batch, updatedOrders } = created;
      const updatedMap = new Map(updatedOrders.map((o) => [o.id, o]));
      try {
        await saveFrameOrderBatchWithOrders(batch, updatedOrders);
        setOrders((prev) =>
          sortOrdersForDisplay(prev.map((o) => updatedMap.get(o.id) ?? o))
        );
        setFrameBatches((prev) => [batch, ...prev]);
        showToast(`سفارش قاب (${toPersianDigits(batch.totalFrames)} قاب) ثبت شد.`);
      } catch {
        showToast('ثبت سفارش قاب ناموفق بود.', 'error');
      }
    },
    [showToast]
  );

  const handleUndoFrameBatch = useCallback(
    async (batchId: string) => {
      const restoredOrders = undoFrameOrderBatch(orders, batchId);
      const restoredMap = new Map(restoredOrders.map((o) => [o.id, o]));
      try {
        await deleteFrameOrderBatchWithUndo(batchId, restoredOrders);
        setOrders((prev) =>
          sortOrdersForDisplay(prev.map((o) => restoredMap.get(o.id) ?? o))
        );
        setFrameBatches((prev) => prev.filter((b) => b.id !== batchId));
        showToast('سفارش قاب به لیست سفارش‌داده‌نشده برگردانده شد.');
      } catch {
        showToast('برگرداندن سفارش قاب ناموفق بود.', 'error');
      }
    },
    [orders, showToast]
  );

  const handleRestoreBackup = useCallback(
    async (
      incomingOrders: Order[],
      mode: 'replace' | 'merge',
      incomingSettings?: AppSettings,
      incomingBatches?: FrameOrderBatch[]
    ) => {
      if (mode === 'replace') {
        await replaceAllOrders(incomingOrders);
        if (incomingBatches) {
          await replaceAllFrameBatches(incomingBatches);
        }
      } else {
        await mergeOrders(incomingOrders);
        if (incomingBatches) {
          await mergeFrameBatches(incomingBatches);
        }
      }
      if (incomingSettings) {
        await saveSettings(incomingSettings);
        setSettings(incomingSettings);
      }
      const [reloadedOrders, reloadedBatches] = await Promise.all([
        getAllOrders(),
        getAllFrameBatches(),
      ]);
      setOrders(sortOrdersForDisplay(reloadedOrders));
      setFrameBatches(reloadedBatches);
      showToast(
        `${toPersianDigits(incomingOrders.length)} سفارش با موفقیت بازیابی شد.`
      );
    },
    [showToast]
  );

  return (
    <div className="min-h-dvh bg-[#F6F8F9] text-slate-900">
      {/* Clean single-row Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6">
          {/* Zone 1: Brand wordmark only */}
          <button
            type="button"
            onClick={() => setActivePage('orders')}
            className="font-brand text-lg font-bold tracking-[0.14em] text-[#02A5BB] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40 rounded"
            dir="ltr"
          >
            ATOLAYA
          </button>

          {/* Zone 2: Clean single-line text nav links */}
          <nav aria-label="ناوبری اصلی" className="hidden sm:flex items-center gap-6">
            <button
              type="button"
              onClick={() => setActivePage('orders')}
              aria-current={activePage === 'orders' ? 'page' : undefined}
              className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                activePage === 'orders'
                  ? 'text-slate-900'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              سفارش‌ها
              {activePage === 'orders' && (
                <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#02A5BB]" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setActivePage('accounting')}
              aria-current={activePage === 'accounting' ? 'page' : undefined}
              className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                activePage === 'accounting'
                  ? 'text-slate-900'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              حسابداری و سود
              {activePage === 'accounting' && (
                <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#02A5BB]" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setActivePage('settings')}
              aria-current={activePage === 'settings' ? 'page' : undefined}
              className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                activePage === 'settings'
                  ? 'text-slate-900'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              تنظیمات
              {activePage === 'settings' && (
                <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#02A5BB]" aria-hidden="true" />
              )}
            </button>
          </nav>

          {/* Zone 3: Backup & Primary CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsBackupOpen(true)}
              aria-label="پشتیبان‌گیری و بازیابی"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Database className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <span className="hidden sm:inline">بکاپ</span>
            </button>

            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#02A5BB] px-3.5 sm:px-4 text-xs sm:text-sm font-medium text-white transition-colors hover:bg-[#028FA3] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>ثبت سفارش</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile navigation strip (below header, non-sticky so sticky height stays well under 15%) */}
      <div className="border-b border-slate-200 bg-white sm:hidden">
        <nav aria-label="ناوبری موبایل" className="mx-auto flex max-w-6xl px-2">
          <button
            type="button"
            onClick={() => setActivePage('orders')}
            aria-current={activePage === 'orders' ? 'page' : undefined}
            className={`relative flex-1 py-3 text-center text-sm font-medium transition-colors whitespace-nowrap ${
              activePage === 'orders' ? 'text-slate-900' : 'text-slate-500'
            }`}
          >
            سفارش‌ها
            {activePage === 'orders' && (
              <span className="absolute inset-x-3 bottom-0 h-0.5 bg-[#02A5BB]" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActivePage('accounting')}
            aria-current={activePage === 'accounting' ? 'page' : undefined}
            className={`relative flex-1 py-3 text-center text-sm font-medium transition-colors whitespace-nowrap ${
              activePage === 'accounting' ? 'text-slate-900' : 'text-slate-500'
            }`}
          >
            حسابداری و سود
            {activePage === 'accounting' && (
              <span className="absolute inset-x-3 bottom-0 h-0.5 bg-[#02A5BB]" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActivePage('settings')}
            aria-current={activePage === 'settings' ? 'page' : undefined}
            className={`relative flex-1 py-3 text-center text-sm font-medium transition-colors whitespace-nowrap ${
              activePage === 'settings' ? 'text-slate-900' : 'text-slate-500'
            }`}
          >
            تنظیمات
            {activePage === 'settings' && (
              <span className="absolute inset-x-3 bottom-0 h-0.5 bg-[#02A5BB]" aria-hidden="true" />
            )}
          </button>
        </nav>
      </div>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {storageError && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {storageError}
          </div>
        )}

        {activePage === 'orders' && (
          <OrdersView
            orders={sortedOrders}
            frameBatches={frameBatches}
            isLoading={isLoading}
            onCreateClick={handleOpenCreate}
            onEditOrder={handleOpenEdit}
            onDeleteRequest={setDeletingOrder}
            onStatusChange={handleStatusChange}
            onMarkFramesOrdered={handleMarkFramesOrdered}
            onUndoFrameBatch={handleUndoFrameBatch}
            onNotify={(message) => showToast(message)}
          />
        )}

        {activePage === 'accounting' && (
          <AccountingView orders={sortedOrders} />
        )}

        {activePage === 'settings' && (
          <SettingsView
            settings={settings}
            onSaveSettings={handleSaveSettings}
          />
        )}
      </main>

      {/* Modals */}
      <OrderFormModal
        isOpen={isFormOpen}
        editingOrder={editingOrder}
        settings={settings}
        onClose={() => setIsFormOpen(false)}
        onGoToSettings={() => setActivePage('settings')}
        onSubmit={handleSaveOrder}
      />

      <ConfirmDeleteModal
        order={deletingOrder}
        onCancel={() => setDeletingOrder(null)}
        onConfirm={handleConfirmDelete}
      />

      <BackupModal
        isOpen={isBackupOpen}
        orders={sortedOrders}
        settings={settings}
        frameBatches={frameBatches}
        onClose={() => setIsBackupOpen(false)}
        onRestore={handleRestoreBackup}
      />

      {/* Quiet Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-lg px-4 py-2.5 text-sm font-medium text-white shadow-lg animate-modal-in whitespace-nowrap ${
            toast.tone === 'error' ? 'bg-red-600' : 'bg-slate-900'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
