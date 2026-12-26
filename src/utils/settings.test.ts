import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_APP_SETTINGS } from '../types/order';
import {
  findArtworkCostByName,
  normalizeArtworkNameKey,
  removeArtworkCost,
  upsertArtworkCost,
} from './settings';

test('normalizeArtworkNameKey trims and collapses whitespace', () => {
  assert.equal(normalizeArtworkNameKey('  تابلو   موج  '), 'تابلو موج');
});

test('upsertArtworkCost adds, updates by id, and avoids duplicate names', () => {
  const s1 = upsertArtworkCost(DEFAULT_APP_SETTINGS, {
    name: 'تابلو موج فیروزه‌ای',
    costPrice: 850_000,
    now: 1000,
  });
  assert.equal(s1.artworkCosts.length, 1);
  assert.equal(s1.artworkCosts[0].costPrice, 850_000);

  // Adding same name updates cost instead of duplicating
  const s2 = upsertArtworkCost(s1, {
    name: '  تابلو   موج فیروزه‌ای ',
    costPrice: 950_000,
    now: 2000,
  });
  assert.equal(s2.artworkCosts.length, 1);
  assert.equal(s2.artworkCosts[0].costPrice, 950_000);
  assert.equal(s2.artworkCosts[0].updatedAt, 2000);

  // Updating by id allows renaming and changing cost
  const id = s2.artworkCosts[0].id;
  const s3 = upsertArtworkCost(s2, {
    id,
    name: 'تابلو موج سایز بزرگ',
    costPrice: 1_200_000,
    now: 3000,
  });
  assert.equal(s3.artworkCosts.length, 1);
  assert.equal(s3.artworkCosts[0].name, 'تابلو موج سایز بزرگ');
  assert.equal(s3.artworkCosts[0].costPrice, 1_200_000);

  assert.equal(findArtworkCostByName(s3.artworkCosts, 'تابلو موج سایز بزرگ')?.costPrice, 1_200_000);
  assert.equal(findArtworkCostByName(s3.artworkCosts, 'ناموجود'), undefined);

  const s4 = removeArtworkCost(s3, id);
  assert.equal(s4.artworkCosts.length, 0);

  // Supports optional unit salePrice and clearing it
  const s5 = upsertArtworkCost(DEFAULT_APP_SETTINGS, {
    name: 'A3 اقتصادی',
    costPrice: 375,
    salePrice: 1180,
    now: 4000,
  });
  assert.equal(s5.artworkCosts[0].salePrice, 1180);

  const s6 = upsertArtworkCost(s5, {
    id: s5.artworkCosts[0].id,
    name: 'A3 اقتصادی',
    costPrice: 375,
    salePrice: 0,
    now: 5000,
  });
  assert.equal(s6.artworkCosts[0].salePrice, undefined);
});
