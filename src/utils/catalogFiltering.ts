import { getUnifiedCategoryLabel, legacyGenreMatchesCategory } from './unifiedCategories';

export interface CatalogSearchFields {
  title: string;
  titleAr?: string;
  summary?: string;
  summaryAr?: string;
  developer?: string;
  publisher?: string;
  genre: string;
  tags?: readonly string[];
  platform?: string;
  pricing?: string;
  difficulty?: string;
  rating?: number;
  featured?: boolean;
  releaseDate?: string;
  createdAt?: string;
}

export interface CatalogFilterOptions {
  query?: string;
  genre?: string;
  platform?: string;
  pricing?: string;
  difficulty?: string;
  sort?: 'featured' | 'rating' | 'newest' | 'title' | 'difficulty' | 'none';
  locale?: string;
}

export function filterCatalogItems<T>(
  items: readonly T[],
  filters: CatalogFilterOptions,
  getFields: (item: T) => CatalogSearchFields,
): T[] {
  const query = filters.query?.trim().toLocaleLowerCase() ?? '';
  const matching = items.filter((item) => {
    const fields = getFields(item);
    if (filters.genre && filters.genre !== 'all' && filters.genre !== 'ALL'
      && !legacyGenreMatchesCategory(fields.genre, filters.genre)) return false;
    if (filters.platform && filters.platform !== 'all' && filters.platform !== 'ALL' && fields.platform !== filters.platform) return false;
    if (filters.pricing && filters.pricing !== 'all' && fields.pricing !== filters.pricing) return false;
    if (filters.difficulty && filters.difficulty !== 'ALL' && fields.difficulty !== filters.difficulty) return false;
    if (query) {
      const searchable = [fields.title, fields.titleAr, fields.summary, fields.summaryAr, fields.developer, fields.publisher, fields.genre,
        getUnifiedCategoryLabel(fields.genre, 'ar'), getUnifiedCategoryLabel(fields.genre, 'en'), ...(fields.tags ?? [])]
        .filter(Boolean).join(' ').toLocaleLowerCase();
      if (!searchable.includes(query)) return false;
    }
    return true;
  });
  if (filters.sort === 'none') return matching;
  const locale = filters.locale ?? 'en';
  return matching.sort((left, right) => {
    const a = getFields(left);
    const b = getFields(right);
    if (filters.sort === 'rating') return (b.rating ?? 0) - (a.rating ?? 0) || a.title.localeCompare(b.title, locale);
    if (filters.sort === 'newest') return (b.releaseDate ?? b.createdAt ?? '').localeCompare(a.releaseDate ?? a.createdAt ?? '') || a.title.localeCompare(b.title, locale);
    if (filters.sort === 'title') return a.title.localeCompare(b.title, locale);
    if (filters.sort === 'difficulty') {
      const ranks: Record<string, number> = { Easy: 1, Medium: 2, Hard: 3 };
      return (ranks[a.difficulty ?? ''] ?? 0) - (ranks[b.difficulty ?? ''] ?? 0);
    }
    return Number(Boolean(b.featured)) - Number(Boolean(a.featured))
      || (b.rating ?? 0) - (a.rating ?? 0)
      || a.title.localeCompare(b.title, locale);
  });
}

export function paginateCatalogItems<T>(items: readonly T[], requestedPage: number, pageSize = 24): {
  items: T[];
  page: number;
  pageCount: number;
  total: number;
} {
  const safePageSize = Number.isInteger(pageSize) && pageSize > 0 ? pageSize : 24;
  const pageCount = Math.ceil(items.length / safePageSize);
  const page = pageCount === 0 ? 1 : Math.max(1, Math.min(Math.floor(requestedPage) || 1, pageCount));
  const start = (page - 1) * safePageSize;
  return { items: items.slice(start, start + safePageSize), page, pageCount, total: items.length };
}