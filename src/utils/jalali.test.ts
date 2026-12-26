import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addJalaliDays,
  compareJalaliDates,
  formatJalaliDisplay,
  formatJalaliString,
  formatNumberInput,
  formatToman,
  getIranianDayOfWeek,
  getIranianWeekRange,
  getJalaliMonthLength,
  getJalaliMonthRange,
  getJalaliYearRange,
  gregorianToJalali,
  isLeapJalaliYear,
  jalaliToGregorian,
  parseJalaliString,
  parseNumberInput,
  toEnglishDigits,
} from './jalali';

test('gregorianToJalali and jalaliToGregorian round-trip key dates', () => {
  const pairs = [
    { g: [2024, 3, 20], j: [1403, 1, 1] }, // Nowruz 1403 (leap year)
    { g: [2025, 3, 20], j: [1403, 12, 30] }, // Esfand 30 in leap year 1403
    { g: [2025, 3, 21], j: [1404, 1, 1] }, // Nowruz 1404
    { g: [2026, 3, 20], j: [1404, 12, 29] }, // Esfand 29 in non-leap year 1404
    { g: [2026, 3, 21], j: [1405, 1, 1] }, // Nowruz 1405
    { g: [2026, 12, 25], j: [1405, 10, 4] }, // Current date reference
  ];

  for (const { g, j } of pairs) {
    const jRes = gregorianToJalali(g[0], g[1], g[2]);
    assert.deepEqual(jRes, { jy: j[0], jm: j[1], jd: j[2] });
    const gRes = jalaliToGregorian(j[0], j[1], j[2]);
    assert.deepEqual(gRes, { gy: g[0], gm: g[1], gd: g[2] });
  }
});

test('leap year and month length rules', () => {
  assert.equal(isLeapJalaliYear(1403), true);
  assert.equal(getJalaliMonthLength(1403, 12), 30);
  assert.equal(isLeapJalaliYear(1404), false);
  assert.equal(getJalaliMonthLength(1404, 12), 29);
  assert.equal(getJalaliMonthLength(1405, 1), 31);
  assert.equal(getJalaliMonthLength(1405, 6), 31);
  assert.equal(getJalaliMonthLength(1405, 7), 30);
  assert.equal(getJalaliMonthLength(1405, 11), 30);
});

test('Iranian week starts on Saturday and ends on Friday', () => {
  // 2026-12-25 is Friday = 1405/10/04
  assert.equal(getIranianDayOfWeek(1405, 10, 4), 6);
  const week = getIranianWeekRange({ jy: 1405, jm: 10, jd: 4 });
  assert.equal(week.start, '1405/09/28'); // Saturday 2026-12-19
  assert.equal(week.end, '1405/10/04'); // Friday 2026-12-25

  // Saturday start of its own week
  assert.equal(getIranianDayOfWeek(1405, 9, 28), 0);
  const satWeek = getIranianWeekRange({ jy: 1405, jm: 9, jd: 28 });
  assert.deepEqual(satWeek, { start: '1405/09/28', end: '1405/10/04' });
});

test('month and year ranges work across boundaries', () => {
  assert.deepEqual(getJalaliMonthRange({ jy: 1405, jm: 10, jd: 4 }), {
    start: '1405/10/01',
    end: '1405/10/30',
  });
  assert.deepEqual(getJalaliYearRange({ jy: 1403, jm: 5, jd: 12 }), {
    start: '1403/01/01',
    end: '1403/12/30',
  });
  assert.deepEqual(addJalaliDays({ jy: 1404, jm: 12, jd: 29 }, 1), {
    jy: 1405,
    jm: 1,
    jd: 1,
  });
});

test('parsing and formatting Persian digits and Toman amounts', () => {
  assert.equal(toEnglishDigits('۱۴۰۵/۱۰/۰۴'), '1405/10/04');
  assert.deepEqual(parseJalaliString('۱۴۰۵/۱۰/۰۴'), { jy: 1405, jm: 10, jd: 4 });
  assert.equal(parseJalaliString('1404/12/30'), null);
  assert.equal(formatJalaliString({ jy: 1405, jm: 2, jd: 5 }), '1405/02/05');
  assert.equal(formatJalaliDisplay('1405/10/04'), '۱۴۰۵/۱۰/۰۴');
  assert.equal(compareJalaliDates('1405/09/29', '1405/10/01'), -1);

  assert.equal(formatToman(1250000), '۱،۲۵۰،۰۰۰');
  assert.equal(formatToman(-35000), '−۳۵،۰۰۰');
  assert.equal(formatNumberInput('۱۲۵۰۰۰۰'), '1,250,000');
  assert.equal(parseNumberInput('۱,۲۵۰,۰۰۰'), 1250000);
});
