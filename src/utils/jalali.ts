import type { JalaliDate } from '../types/order';

export const JALALI_MONTH_NAMES = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const;

export const JALALI_WEEKDAY_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'] as const;

export const JALALI_WEEKDAY_NAMES = [
  'شنبه',
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنج‌شنبه',
  'جمعه',
] as const;

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

const JALALI_BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097,
  2192, 2262, 2324, 2394, 2456, 3178,
];

function div(a: number, b: number): number {
  return Math.trunc(a / b);
}

function mod(a: number, b: number): number {
  return a - div(a, b) * b;
}

function jalCal(jy: number): { leap: number; gy: number; march: number } {
  const bl = JALALI_BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = JALALI_BREAKS[0];
  let jm = 0;
  let jump = 0;

  if (jy < jp || jy >= JALALI_BREAKS[bl - 1]) {
    throw new Error(`Invalid Jalali year: ${jy}`);
  }

  for (let i = 1; i < bl; i += 1) {
    jm = JALALI_BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }

  let n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) {
    leapJ += 1;
  }

  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;

  if (jump - n < 6) {
    n = n - jump + div(jump + 4, 33) * 33;
  }
  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) {
    leap = 4;
  }

  return { leap, gy, march };
}

function g2d(gy: number, gm: number, gd: number): number {
  let d =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
    div(153 * mod(gm + 9, 12) + 2, 5) +
    gd -
    34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn: number): { gy: number; gm: number; gd: number } {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

function j2d(jy: number, jm: number, jd: number): number {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}

function d2j(jdn: number): JalaliDate {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;

  if (k >= 0) {
    if (k <= 185) {
      const jm = 1 + div(k, 31);
      const jd = mod(k, 31) + 1;
      return { jy, jm, jd };
    }
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }

  const jm = 7 + div(k, 30);
  const jd = mod(k, 30) + 1;
  return { jy, jm, jd };
}

export function isLeapJalaliYear(jy: number): boolean {
  return jalCal(jy).leap === 0;
}

export function getJalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isLeapJalaliYear(jy) ? 30 : 29;
}

export function gregorianToJalali(gy: number, gm: number, gd: number): JalaliDate {
  return d2j(g2d(gy, gm, gd));
}

export function jalaliToGregorian(jy: number, jm: number, jd: number): { gy: number; gm: number; gd: number } {
  return d2g(j2d(jy, jm, jd));
}

export function toEnglishDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
}

export function toPersianDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

export function formatJalaliString(date: JalaliDate): string {
  const y = String(date.jy).padStart(4, '0');
  const m = String(date.jm).padStart(2, '0');
  const d = String(date.jd).padStart(2, '0');
  return `${y}/${m}/${d}`;
}

export function formatJalaliDisplay(dateStr: string): string {
  const parsed = parseJalaliString(dateStr);
  if (!parsed) return toPersianDigits(dateStr);
  return toPersianDigits(formatJalaliString(parsed));
}

export function formatJalaliLong(dateStr: string): string {
  const parsed = parseJalaliString(dateStr);
  if (!parsed) return toPersianDigits(dateStr);
  const monthName = JALALI_MONTH_NAMES[parsed.jm - 1] ?? '';
  return `${toPersianDigits(parsed.jd)} ${monthName} ${toPersianDigits(parsed.jy)}`;
}

export function parseJalaliString(dateStr: string): JalaliDate | null {
  const normalized = toEnglishDigits(dateStr.trim()).replace(/-/g, '/');
  const match = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(normalized);
  if (!match) return null;
  const jy = Number(match[1]);
  const jm = Number(match[2]);
  const jd = Number(match[3]);
  if (jy < 1200 || jy > 1600) return null;
  if (jm < 1 || jm > 12) return null;
  const maxDay = getJalaliMonthLength(jy, jm);
  if (jd < 1 || jd > maxDay) return null;
  return { jy, jm, jd };
}

export function isValidJalaliString(dateStr: string): boolean {
  return parseJalaliString(dateStr) !== null;
}

export function getTodayJalali(now: Date = new Date()): JalaliDate {
  return gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function getTodayJalaliString(now: Date = new Date()): string {
  return formatJalaliString(getTodayJalali(now));
}

/**
 * Iranian week day index: Saturday = 0, Sunday = 1, ..., Friday = 6
 */
export function getIranianDayOfWeek(jy: number, jm: number, jd: number): number {
  const g = jalaliToGregorian(jy, jm, jd);
  const jsDay = new Date(Date.UTC(g.gy, g.gm - 1, g.gd)).getUTCDay(); // Sun=0..Sat=6
  return (jsDay + 1) % 7;
}

export function addJalaliDays(date: JalaliDate, days: number): JalaliDate {
  return d2j(j2d(date.jy, date.jm, date.jd) + days);
}

export function getIranianWeekRange(reference: JalaliDate): { start: string; end: string } {
  const dow = getIranianDayOfWeek(reference.jy, reference.jm, reference.jd);
  const startDate = addJalaliDays(reference, -dow);
  const endDate = addJalaliDays(startDate, 6);
  return {
    start: formatJalaliString(startDate),
    end: formatJalaliString(endDate),
  };
}

export function getJalaliMonthRange(reference: JalaliDate): { start: string; end: string } {
  const lastDay = getJalaliMonthLength(reference.jy, reference.jm);
  return {
    start: formatJalaliString({ jy: reference.jy, jm: reference.jm, jd: 1 }),
    end: formatJalaliString({ jy: reference.jy, jm: reference.jm, jd: lastDay }),
  };
}

export function getJalaliYearRange(reference: JalaliDate): { start: string; end: string } {
  const lastDay = getJalaliMonthLength(reference.jy, 12);
  return {
    start: formatJalaliString({ jy: reference.jy, jm: 1, jd: 1 }),
    end: formatJalaliString({ jy: reference.jy, jm: 12, jd: lastDay }),
  };
}

/**
 * Compares two YYYY/MM/DD Jalali date strings lexicographically after normalization.
 * Returns <0 if a < b, 0 if equal, >0 if a > b.
 */
export function compareJalaliDates(a: string, b: string): number {
  const pa = parseJalaliString(a);
  const pb = parseJalaliString(b);
  const sa = pa ? formatJalaliString(pa) : a;
  const sb = pb ? formatJalaliString(pb) : b;
  if (sa < sb) return -1;
  if (sa > sb) return 1;
  return 0;
}

export function formatToman(amount: number): string {
  const isNeg = amount < 0;
  const abs = Math.round(Math.abs(amount));
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '،');
  return `${isNeg ? '−' : ''}${toPersianDigits(formatted)}`;
}

export function formatNumberInput(value: string): string {
  const digits = toEnglishDigits(value).replace(/[^\d]/g, '');
  if (!digits) return '';
  const clean = digits.replace(/^0+(?=\d)/, '');
  return clean.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function parseNumberInput(value: string): number {
  const digits = toEnglishDigits(value).replace(/[^\d]/g, '');
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}
