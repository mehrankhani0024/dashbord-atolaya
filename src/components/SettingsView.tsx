import { useState } from 'react';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { AppSettings, ArtworkCostItem } from '../types/order';
import {
  formatJalaliDisplay,
  formatNumberInput,
  formatToman,
  gregorianToJalali,
  formatJalaliString,
  parseNumberInput,
  toPersianDigits,
} from '../utils/jalali';
import { removeArtworkCost, upsertArtworkCost } from '../utils/settings';

interface SettingsViewProps {
  settings: AppSettings;
  onSaveSettings: (
    next: AppSettings | ((prev: AppSettings) => AppSettings),
    toastMessage?: string
  ) => Promise<void>;
}

function formatUpdatedDate(timestamp: number): string {
  const d = new Date(timestamp);
  const j = gregorianToJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
  return formatJalaliDisplay(formatJalaliString(j));
}

export function SettingsView({ settings, onSaveSettings }: SettingsViewProps) {
  // Add new artwork cost form
  const [newName, setNewName] = useState('');
  const [newCostRaw, setNewCostRaw] = useState('');
  const [newSaleRaw, setNewSaleRaw] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  // Inline edit row state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCostRaw, setEditCostRaw] = useState('');
  const [editSaleRaw, setEditSaleRaw] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  async function handleAddArtwork(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = newName.trim();
    const costPrice = parseNumberInput(newCostRaw);
    const salePrice = newSaleRaw.trim() ? parseNumberInput(newSaleRaw) : 0;
    if (!cleanName) {
      setAddError('نام تابلو یا مدل را وارد کنید.');
      return;
    }
    if (!newCostRaw.trim() || costPrice < 0) {
      setAddError('هزینه تمام‌شده تابلو را وارد کنید.');
      return;
    }
    setAddError(null);
    setNewName('');
    setNewCostRaw('');
    setNewSaleRaw('');
    await onSaveSettings(
      (prev) =>
        upsertArtworkCost(prev, {
          name: cleanName,
          costPrice,
          ...(salePrice > 0 ? { salePrice } : {}),
        }),
      'قیمت تابلو ذخیره شد.'
    );
  }

  function startEdit(item: ArtworkCostItem) {
    setEditingId(item.id);
    setEditName(item.name);
    setEditCostRaw(item.costPrice > 0 ? formatNumberInput(String(item.costPrice)) : '0');
    setEditSaleRaw(item.salePrice && item.salePrice > 0 ? formatNumberInput(String(item.salePrice)) : '');
    setEditError(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditName('');
    setEditCostRaw('');
    setEditSaleRaw('');
    setEditError(null);
  }

  async function handleConfirmEdit(id: string) {
    const cleanName = editName.trim();
    const costPrice = parseNumberInput(editCostRaw);
    const salePrice = editSaleRaw.trim() ? parseNumberInput(editSaleRaw) : 0;
    if (!cleanName) {
      setEditError('نام تابلو نمی‌تواند خالی باشد.');
      return;
    }
    if (!editCostRaw.trim()) {
      setEditError('مبلغ را وارد کنید.');
      return;
    }
    setEditError(null);
    cancelEdit();
    await onSaveSettings(
      (prev) => upsertArtworkCost(prev, { id, name: cleanName, costPrice, salePrice }),
      'قیمت جدید تابلو به‌روزرسانی شد.'
    );
  }

  async function handleDelete(item: ArtworkCostItem) {
    await onSaveSettings(
      (prev) => removeArtworkCost(prev, item.id),
      `«${item.name}» از لیست قیمت‌ها حذف شد.`
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">تنظیمات هزینه‌ها</h1>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          نوع یا پلن تابلوها (مثل A3 اقتصادی یا A3 پریمیوم)، هزینه تمام‌شده و قیمت فروش اختیاری هرکدام را ثبت کنید. اگر قیمت فروش را وارد کنید، با انتخاب چند قاب در فرم سفارش، مبلغ فروش کل به‌صورت خودکار جمع زده می‌شود.
        </p>
      </div>

      {/* Artwork cost catalog */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-100 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              انواع و پلن‌های تابلو
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {toPersianDigits(settings.artworkCosts.length)} مورد ثبت‌شده
            </span>
          </div>

          {/* Add new artwork cost row */}
          <form
            onSubmit={handleAddArtwork}
            className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_170px_170px_auto]"
            noValidate
          >
            <div>
              <label htmlFor="new-artwork-cost-name" className="sr-only">
                نام تابلو یا مدل
              </label>
              <input
                id="new-artwork-cost-name"
                type="text"
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  if (addError) setAddError(null);
                }}
                placeholder="مثال: A3 اقتصادی یا A3 پریمیوم"
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors hover:border-slate-300 focus:border-[#02A5BB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40"
              />
            </div>

            <div>
              <label htmlFor="new-artwork-cost-price" className="sr-only">
                هزینه تمام‌شده به تومان
              </label>
              <input
                id="new-artwork-cost-price"
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={newCostRaw}
                onChange={(e) => {
                  setNewCostRaw(formatNumberInput(e.target.value));
                  if (addError) setAddError(null);
                }}
                placeholder="هزینه تمام‌شده (تومان)"
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-left text-sm tabular-nums text-slate-900 placeholder:text-slate-400 transition-colors hover:border-slate-300 focus:border-[#02A5BB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40"
              />
            </div>

            <div>
              <label htmlFor="new-artwork-sale-price" className="sr-only">
                قیمت فروش واحد (اختیاری)
              </label>
              <input
                id="new-artwork-sale-price"
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={newSaleRaw}
                onChange={(e) => {
                  setNewSaleRaw(formatNumberInput(e.target.value));
                  if (addError) setAddError(null);
                }}
                placeholder="قیمت فروش (اختیاری)"
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-left text-sm tabular-nums text-slate-900 placeholder:text-slate-400 transition-colors hover:border-slate-300 focus:border-[#02A5BB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40"
              />
            </div>

            <button
              type="submit"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-[#02A5BB] px-4 text-sm font-medium text-white transition-colors hover:bg-[#028FA3] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              افزودن
            </button>
          </form>

          {addError && <p className="mt-2 text-xs text-red-600">{addError}</p>}
        </div>

        {/* Saved artwork cost list */}
        {settings.artworkCosts.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">هنوز نوع یا پلن تابلویی ثبت نشده است</p>
            <p className="mt-1 text-xs text-slate-500">
              مواردی مثل A3 اقتصادی و A3 پریمیوم را با هزینه تمام‌شده اضافه کنید تا در فرم ثبت سفارش نمایش داده شوند.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop & tablet table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full border-collapse text-right text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8FAFB] text-xs font-medium text-slate-500">
                    <th scope="col" className="px-5 py-3">
                      نام تابلو
                    </th>
                    <th scope="col" className="w-[180px] px-4 py-3 whitespace-nowrap">
                      هزینه تمام‌شده (تومان)
                    </th>
                    <th scope="col" className="w-[180px] px-4 py-3 whitespace-nowrap">
                      قیمت فروش (تومان)
                    </th>
                    <th scope="col" className="hidden md:table-cell w-[140px] px-4 py-3 whitespace-nowrap">
                      آخرین تغییر
                    </th>
                    <th scope="col" className="w-[112px] px-4 py-3 text-center">
                      عملیات
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {settings.artworkCosts.map((item) => {
                    const isEditing = editingId === item.id;
                    return (
                      <tr
                        key={item.id}
                        data-testid="artwork-cost-row"
                        className="hover:bg-[#F8FAFB]"
                      >
                        <td className="px-5 py-3">
                          {isEditing ? (
                            <div>
                              <input
                                type="text"
                                aria-label="ویرایش نام تابلو"
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                className="h-9 w-full rounded-lg border border-[#02A5BB] bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40"
                              />
                              {editError && (
                                <p className="mt-1 text-xs text-red-600">{editError}</p>
                              )}
                            </div>
                          ) : (
                            <span className="font-medium text-slate-900">{item.name}</span>
                          )}
                        </td>

                        <td className="px-4 py-3 tabular-nums">
                          {isEditing ? (
                            <input
                              type="text"
                              inputMode="numeric"
                              dir="ltr"
                              aria-label="ویرایش هزینه تمام‌شده"
                              value={editCostRaw}
                              onChange={(e) => setEditCostRaw(formatNumberInput(e.target.value))}
                              className="h-9 w-full rounded-lg border border-[#02A5BB] bg-white px-3 text-left text-sm tabular-nums text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40"
                            />
                          ) : (
                            <span className="font-semibold text-slate-900">
                              {formatToman(item.costPrice)}{' '}
                              <span className="text-xs font-normal text-slate-400">تومان</span>
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3 tabular-nums">
                          {isEditing ? (
                            <input
                              type="text"
                              inputMode="numeric"
                              dir="ltr"
                              aria-label="ویرایش قیمت فروش"
                              value={editSaleRaw}
                              onChange={(e) => setEditSaleRaw(formatNumberInput(e.target.value))}
                              placeholder="اختیاری"
                              className="h-9 w-full rounded-lg border border-[#02A5BB] bg-white px-3 text-left text-sm tabular-nums text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40"
                            />
                          ) : item.salePrice && item.salePrice > 0 ? (
                            <span className="font-semibold text-[#027E8F]">
                              {formatToman(item.salePrice)}{' '}
                              <span className="text-xs font-normal text-slate-400">تومان</span>
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>

                        <td className="hidden md:table-cell px-4 py-3 text-xs tabular-nums text-slate-500 whitespace-nowrap">
                          {formatUpdatedDate(item.updatedAt)}
                        </td>

                        <td className="px-4 py-3">
                          {isEditing ? (
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleConfirmEdit(item.id)}
                                aria-label={`ذخیره تغییر قیمت ${item.name}`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#02A5BB] text-white transition-colors hover:bg-[#028FA3]"
                              >
                                <Check className="h-4 w-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={cancelEdit}
                                aria-label="لغو ویرایش"
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100"
                              >
                                <X className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => startEdit(item)}
                                aria-label={`ویرایش قیمت ${item.name}`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-[#E9F7F9] hover:text-[#02A5BB]"
                              >
                                <Pencil className="h-4 w-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(item)}
                                aria-label={`حذف ${item.name}`}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked rows */}
            <div className="divide-y divide-slate-100 sm:hidden">
              {settings.artworkCosts.map((item) => {
                const isEditing = editingId === item.id;
                return (
                  <div key={item.id} className="p-4">
                    {isEditing ? (
                      <div className="space-y-3">
                        <input
                          type="text"
                          aria-label="ویرایش نام تابلو"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="h-10 w-full rounded-lg border border-[#02A5BB] bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40"
                        />
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          aria-label="ویرایش هزینه تمام‌شده"
                          value={editCostRaw}
                          onChange={(e) => setEditCostRaw(formatNumberInput(e.target.value))}
                          placeholder="هزینه تمام‌شده (تومان)"
                          className="h-10 w-full rounded-lg border border-[#02A5BB] bg-white px-3 text-left text-sm tabular-nums text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40"
                        />
                        <input
                          type="text"
                          inputMode="numeric"
                          dir="ltr"
                          aria-label="ویرایش قیمت فروش"
                          value={editSaleRaw}
                          onChange={(e) => setEditSaleRaw(formatNumberInput(e.target.value))}
                          placeholder="قیمت فروش واحد (اختیاری)"
                          className="h-10 w-full rounded-lg border border-[#02A5BB] bg-white px-3 text-left text-sm tabular-nums text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40"
                        />
                        {editError && <p className="text-xs text-red-600">{editError}</p>}
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={cancelEdit}
                            className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700"
                          >
                            لغو
                          </button>
                          <button
                            type="button"
                            onClick={() => handleConfirmEdit(item.id)}
                            className="h-9 rounded-lg bg-[#02A5BB] px-4 text-xs font-medium text-white"
                          >
                            ذخیره
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-900 truncate">{item.name}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 tabular-nums">
                            <span className="font-semibold text-slate-800">
                              هزینه: {formatToman(item.costPrice)} تومان
                            </span>
                            {item.salePrice && item.salePrice > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-[#027E8F]">
                                  فروش: {formatToman(item.salePrice)} تومان
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            aria-label={`ویرایش قیمت ${item.name}`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-[#E9F7F9] hover:text-[#02A5BB]"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            aria-label={`حذف ${item.name}`}
                            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
