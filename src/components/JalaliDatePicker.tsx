import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  JALALI_MONTH_NAMES,
  JALALI_WEEKDAY_SHORT,
  formatJalaliDisplay,
  formatJalaliString,
  getIranianDayOfWeek,
  getJalaliMonthLength,
  getTodayJalali,
  parseJalaliString,
  toPersianDigits,
} from '../utils/jalali';

interface JalaliDatePickerProps {
  id?: string;
  label: string;
  value: string;
  onChange: (nextDate: string) => void;
  required?: boolean;
  error?: string;
  placeholder?: string;
  align?: 'start' | 'end';
}

export function JalaliDatePicker({
  id,
  label,
  value,
  onChange,
  required = false,
  error,
  placeholder = 'انتخاب تاریخ',
  align = 'start',
}: JalaliDatePickerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  const today = useMemo(() => getTodayJalali(), []);
  const selected = useMemo(() => parseJalaliString(value), [value]);

  const [viewYear, setViewYear] = useState<number>(() => selected?.jy ?? today.jy);
  const [viewMonth, setViewMonth] = useState<number>(() => selected?.jm ?? today.jm);

  useEffect(() => {
    if (!isOpen) return;
    const base = selected ?? today;
    setViewYear(base.jy);
    setViewMonth(base.jm);
  }, [isOpen, selected, today]);

  useEffect(() => {
    if (!isOpen) return;
    function handleOutsideClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const daysInMonth = getJalaliMonthLength(viewYear, viewMonth);
  const firstDayOffset = getIranianDayOfWeek(viewYear, viewMonth, 1);

  const calendarCells = useMemo(() => {
    const cells: Array<{ day: number | null; key: string }> = [];
    for (let i = 0; i < firstDayOffset; i += 1) {
      cells.push({ day: null, key: `empty-${i}` });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push({ day: d, key: `day-${d}` });
    }
    return cells;
  }, [firstDayOffset, daysInMonth]);

  function handlePrevMonth() {
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function handleNextMonth() {
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function handleSelectDay(day: number) {
    onChange(formatJalaliString({ jy: viewYear, jm: viewMonth, jd: day }));
    setIsOpen(false);
  }

  function handleSelectToday() {
    onChange(formatJalaliString(today));
    setIsOpen(false);
  }

  const todayStr = formatJalaliString(today);

  return (
    <div ref={containerRef} className="relative">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
        {required && <span className="mr-1 text-[#02A5BB]">*</span>}
      </label>

      <button
        id={id}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className={`flex w-full items-center justify-between rounded-lg border bg-white px-3.5 py-2.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40 ${
          error
            ? 'border-red-400 text-slate-900'
            : isOpen
              ? 'border-[#02A5BB] text-slate-900'
              : 'border-slate-200 text-slate-900 hover:border-slate-300'
        }`}
      >
        <span className={`tabular-nums ${selected ? 'text-slate-900' : 'text-slate-400'}`}>
          {selected ? formatJalaliDisplay(value) : placeholder}
        </span>
        <Calendar className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
      </button>

      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}

      {isOpen && (
        <div
          role="dialog"
          aria-label={`تقویم شمسی برای ${label}`}
          className={`absolute top-full z-50 mt-1.5 w-[280px] rounded-xl border border-slate-200 bg-white p-3.5 shadow-lg animate-modal-in ${
            align === 'end' ? 'left-0' : 'right-0'
          }`}
        >
          {/* Month & year header */}
          <div className="mb-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="ماه قبل"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-1">
              <div className="relative">
                <select
                  aria-label="انتخاب ماه"
                  value={viewMonth}
                  onChange={(e) => setViewMonth(Number(e.target.value))}
                  className="appearance-none rounded-md bg-transparent py-1 pr-2 pl-5 text-sm font-semibold text-slate-900 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40 cursor-pointer"
                >
                  {JALALI_MONTH_NAMES.map((name, idx) => (
                    <option key={name} value={idx + 1}>
                      {name}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute left-1 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
              </div>
              <div className="relative">
                <select
                  aria-label="انتخاب سال"
                  value={viewYear}
                  onChange={(e) => setViewYear(Number(e.target.value))}
                  className="appearance-none rounded-md bg-transparent py-1 pr-2 pl-5 text-sm font-semibold tabular-nums text-slate-900 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40 cursor-pointer"
                >
                  {Array.from({ length: 16 }, (_, i) => today.jy - 8 + i).map((yr) => (
                    <option key={yr} value={yr}>
                      {toPersianDigits(yr)}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute left-1 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="ماه بعد"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/40"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Weekday headings */}
          <div className="mb-1 grid grid-cols-7 gap-1 text-center">
            {JALALI_WEEKDAY_SHORT.map((wd) => (
              <span key={wd} className="py-1 text-xs font-medium text-slate-400">
                {wd}
              </span>
            ))}
          </div>

          {/* Days grid */}
          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((cell) => {
              if (cell.day === null) {
                return <div key={cell.key} className="h-8" aria-hidden="true" />;
              }
              const cellStr = formatJalaliString({ jy: viewYear, jm: viewMonth, jd: cell.day });
              const isSelected = selected && formatJalaliString(selected) === cellStr;
              const isToday = cellStr === todayStr;
              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => handleSelectDay(cell.day!)}
                  aria-label={`${toPersianDigits(cell.day)} ${JALALI_MONTH_NAMES[viewMonth - 1]} ${toPersianDigits(viewYear)}`}
                  aria-pressed={Boolean(isSelected)}
                  className={`flex h-8 w-full items-center justify-center rounded-lg text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#02A5BB]/50 ${
                    isSelected
                      ? 'bg-[#02A5BB] text-white'
                      : isToday
                        ? 'bg-[#E9F7F9] text-[#028FA3] font-semibold hover:bg-[#02A5BB]/20'
                        : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {toPersianDigits(cell.day)}
                </button>
              );
            })}
          </div>

          {/* Quick today button */}
          <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2.5">
            <span className="text-xs text-slate-400 tabular-nums">
              امروز: {formatJalaliDisplay(todayStr)}
            </span>
            <button
              type="button"
              onClick={handleSelectToday}
              className="rounded-md px-2.5 py-1 text-xs font-medium text-[#02A5BB] transition-colors hover:bg-[#E9F7F9] whitespace-nowrap shrink-0"
            >
              انتخاب امروز
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
