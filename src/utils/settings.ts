import type { AppSettings, ArtworkCostItem } from '../types/order';

export function normalizeArtworkNameKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function findArtworkCostByName(
  artworkCosts: ReadonlyArray<ArtworkCostItem>,
  name: string
): ArtworkCostItem | undefined {
  const key = normalizeArtworkNameKey(name);
  if (!key) return undefined;
  return artworkCosts.find((item) => normalizeArtworkNameKey(item.name) === key);
}

export function findArtworkCostById(
  artworkCosts: ReadonlyArray<ArtworkCostItem>,
  id: string
): ArtworkCostItem | undefined {
  if (!id) return undefined;
  return artworkCosts.find((item) => item.id === id);
}

export function createArtworkCostId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `cost-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function upsertArtworkCost(
  settings: AppSettings,
  input: { id?: string; name: string; costPrice: number; salePrice?: number; now?: number }
): AppSettings {
  const cleanName = input.name.trim().replace(/\s+/g, ' ');
  const cleanPrice = Math.max(0, Math.round(input.costPrice));
  const hasSalePrice = input.salePrice !== undefined && Number.isFinite(input.salePrice) && input.salePrice >= 0;
  const cleanSalePrice = hasSalePrice ? Math.round(input.salePrice!) : undefined;
  const timestamp = input.now ?? Date.now();

  function buildRecord(base: ArtworkCostItem): ArtworkCostItem {
    const next: ArtworkCostItem = {
      id: base.id,
      name: cleanName,
      costPrice: cleanPrice,
      updatedAt: timestamp,
    };
    if (cleanSalePrice !== undefined && cleanSalePrice > 0) {
      next.salePrice = cleanSalePrice;
    }
    return next;
  }

  if (input.id) {
    const updated = settings.artworkCosts.map((item) =>
      item.id === input.id ? buildRecord(item) : item
    );
    return { ...settings, artworkCosts: updated };
  }

  // If an artwork with the same name already exists, update its prices instead of duplicating
  const existing = findArtworkCostByName(settings.artworkCosts, cleanName);
  if (existing) {
    const updated = settings.artworkCosts.map((item) =>
      item.id === existing.id ? buildRecord(item) : item
    );
    return { ...settings, artworkCosts: updated };
  }

  const nextItem: ArtworkCostItem = {
    id: createArtworkCostId(),
    name: cleanName,
    costPrice: cleanPrice,
    updatedAt: timestamp,
  };
  if (cleanSalePrice !== undefined && cleanSalePrice > 0) {
    nextItem.salePrice = cleanSalePrice;
  }

  return {
    ...settings,
    artworkCosts: [nextItem, ...settings.artworkCosts],
  };
}

export function removeArtworkCost(settings: AppSettings, id: string): AppSettings {
  return {
    ...settings,
    artworkCosts: settings.artworkCosts.filter((item) => item.id !== id),
  };
}
