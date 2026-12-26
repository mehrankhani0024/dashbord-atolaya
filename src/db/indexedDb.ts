import { DEFAULT_APP_SETTINGS, type AppSettings, type FrameOrderBatch, type Order } from '../types/order';

const DB_NAME = 'atolaya_orders_db';
const DB_VERSION = 3;
const STORE_NAME = 'orders';
const SETTINGS_STORE = 'settings';
const FRAME_BATCHES_STORE = 'frameBatches';
const SETTINGS_KEY = 'app_settings';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('مرورگر شما از IndexedDB پشتیبانی نمی‌کند.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('orderDate', 'orderDate', { unique: false });
        store.createIndex('status', 'status', { unique: false });
      }
      if (!db.objectStoreNames.contains(SETTINGS_STORE)) {
        db.createObjectStore(SETTINGS_STORE);
      }
      if (!db.objectStoreNames.contains(FRAME_BATCHES_STORE)) {
        db.createObjectStore(FRAME_BATCHES_STORE, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('خطا در باز کردن پایگاه داده محلی.'));
  });
}

function txPromise<T>(tx: IDBTransaction, resultPromise?: Promise<T>): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    let resolvedValue: T | undefined;
    let settled = false;

    if (resultPromise) {
      resultPromise
        .then((val) => {
          resolvedValue = val;
        })
        .catch((err) => {
          if (!settled) {
            settled = true;
            reject(err);
          }
        });
    }

    tx.oncomplete = () => {
      if (!settled) {
        settled = true;
        resolve(resolvedValue);
      }
    };

    tx.onerror = () => {
      if (!settled) {
        settled = true;
        reject(tx.error ?? new Error('خطا در ذخیره‌سازی محلی.'));
      }
    };

    tx.onabort = () => {
      if (!settled) {
        settled = true;
        reject(tx.error ?? new Error('عملیات ذخیره‌سازی لغو شد.'));
      }
    };
  });
}

export async function getAllOrders(): Promise<Order[]> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    const result = await new Promise<Order[]>((resolve, reject) => {
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error ?? new Error('خطا در خواندن سفارش‌ها.'));
    });
    return result;
  } finally {
    db.close();
  }
}

export async function saveOrder(order: Order): Promise<void> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(order);
    await txPromise(tx);
  } finally {
    db.close();
  }
}

export async function deleteOrderById(id: string): Promise<void> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    await txPromise(tx);
  } finally {
    db.close();
  }
}

export async function replaceAllOrders(orders: ReadonlyArray<Order>): Promise<void> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.clear();
    for (const order of orders) {
      store.put(order);
    }
    await txPromise(tx);
  } finally {
    db.close();
  }
}

export async function mergeOrders(orders: ReadonlyArray<Order>): Promise<void> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const order of orders) {
      store.put(order);
    }
    await txPromise(tx);
  } finally {
    db.close();
  }
}

export async function getSettings(): Promise<AppSettings> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(SETTINGS_STORE, 'readonly');
    const req = tx.objectStore(SETTINGS_STORE).get(SETTINGS_KEY);
    const result = await new Promise<AppSettings | undefined>((resolve, reject) => {
      req.onsuccess = () => resolve(req.result as AppSettings | undefined);
      req.onerror = () => reject(req.error ?? new Error('خطا در خواندن تنظیمات.'));
    });
    if (!result || typeof result !== 'object') {
      return { ...DEFAULT_APP_SETTINGS, artworkCosts: [] };
    }
    return {
      defaultPackagingCost:
        Number.isFinite(result.defaultPackagingCost) && result.defaultPackagingCost >= 0
          ? Math.round(result.defaultPackagingCost)
          : 0,
      artworkCosts: Array.isArray(result.artworkCosts) ? result.artworkCosts : [],
    };
  } finally {
    db.close();
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(SETTINGS_STORE, 'readwrite');
    tx.objectStore(SETTINGS_STORE).put(settings, SETTINGS_KEY);
    await txPromise(tx);
  } finally {
    db.close();
  }
}

export async function getAllFrameBatches(): Promise<FrameOrderBatch[]> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(FRAME_BATCHES_STORE, 'readonly');
    const req = tx.objectStore(FRAME_BATCHES_STORE).getAll();
    const result = await new Promise<FrameOrderBatch[]>((resolve, reject) => {
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error ?? new Error('خطا در خواندن تاریخچه سفارش قاب.'));
    });
    return result.sort((a, b) => b.orderedAt - a.orderedAt);
  } finally {
    db.close();
  }
}

export async function saveFrameOrderBatchWithOrders(
  batch: FrameOrderBatch,
  updatedOrders: ReadonlyArray<Order>
): Promise<void> {
  const db = await openDatabase();
  try {
    const tx = db.transaction([FRAME_BATCHES_STORE, STORE_NAME], 'readwrite');
    tx.objectStore(FRAME_BATCHES_STORE).put(batch);
    const orderStore = tx.objectStore(STORE_NAME);
    for (const order of updatedOrders) {
      orderStore.put(order);
    }
    await txPromise(tx);
  } finally {
    db.close();
  }
}

export async function deleteFrameOrderBatchWithUndo(
  batchId: string,
  restoredOrders: ReadonlyArray<Order>
): Promise<void> {
  const db = await openDatabase();
  try {
    const tx = db.transaction([FRAME_BATCHES_STORE, STORE_NAME], 'readwrite');
    tx.objectStore(FRAME_BATCHES_STORE).delete(batchId);
    const orderStore = tx.objectStore(STORE_NAME);
    for (const order of restoredOrders) {
      orderStore.put(order);
    }
    await txPromise(tx);
  } finally {
    db.close();
  }
}

export async function replaceAllFrameBatches(batches: ReadonlyArray<FrameOrderBatch>): Promise<void> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(FRAME_BATCHES_STORE, 'readwrite');
    const store = tx.objectStore(FRAME_BATCHES_STORE);
    store.clear();
    for (const batch of batches) {
      store.put(batch);
    }
    await txPromise(tx);
  } finally {
    db.close();
  }
}

export async function mergeFrameBatches(batches: ReadonlyArray<FrameOrderBatch>): Promise<void> {
  const db = await openDatabase();
  try {
    const tx = db.transaction(FRAME_BATCHES_STORE, 'readwrite');
    const store = tx.objectStore(FRAME_BATCHES_STORE);
    for (const batch of batches) {
      store.put(batch);
    }
    await txPromise(tx);
  } finally {
    db.close();
  }
}
