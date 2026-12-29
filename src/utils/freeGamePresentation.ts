import type { FreeGameOffer, FreeGameStore } from './freeGameNormalization';

export function formatFreeGameDate(value: unknown, lang: 'ar' | 'en'): string | null {
  if (typeof value !== 'string' || !value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  if (lang === 'ar') {
    const parts = new Intl.DateTimeFormat('ar', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      numberingSystem: 'latn',
      timeZone: 'UTC',
    }).formatToParts(date);
    const valueFor = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';
    return `${valueFor('day')} ${valueFor('month')} ${valueFor('year')}`;
  }
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(date);
}

export function formatFreeGameCountdown(value: unknown, lang: 'ar' | 'en', now: number): string {
  const timestamp = typeof value === 'string' ? Date.parse(value) : Number.NaN;
  if (!Number.isFinite(timestamp)) return lang === 'ar' ? 'لفترة محدودة' : 'Limited time';
  const minutes = Math.max(0, Math.floor((timestamp - now) / 60_000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const remainingMinutes = minutes % 60;
  if (lang === 'ar') {
    if (days > 0) {
      const dayLabel = days === 1 ? 'يوم' : days === 2 ? 'يومان' : days <= 10 ? `${days} أيام` : `${days} يوماً`;
      return `متبقي ${dayLabel}${hours > 0 ? ` و${hours} س` : ''}`;
    }
    if (hours === 0 && remainingMinutes === 0) return 'متبقي أقل من دقيقة';
    if (hours === 0) return `متبقي ${remainingMinutes} د`;
    return `متبقي ${hours} س${remainingMinutes > 0 ? ` و${remainingMinutes} د` : ''}`;
  }
  if (days > 0) return `${days}d${hours > 0 ? ` ${hours}h` : ''} left`;
  return `${hours}h${remainingMinutes > 0 ? ` ${remainingMinutes}m` : ''} left`;
}

function normalizedCopy(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.normalize('NFKD').toLocaleLowerCase('en-US').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function getFreeGameDescription(
  game: Pick<FreeGameOffer, 'title' | 'rawTitle' | 'description' | 'store'> | null | undefined,
  lang: 'ar' | 'en',
): string {
  const description = typeof game?.description === 'string' ? game.description.trim() : '';
  const title = typeof game?.title === 'string' ? game.title : '';
  const rawTitle = typeof game?.rawTitle === 'string' ? game.rawTitle : '';
  if (description && normalizedCopy(description) !== normalizedCopy(title) && normalizedCopy(description) !== normalizedCopy(rawTitle)) {
    return description;
  }
  const store = typeof game?.store === 'string' ? game.store as FreeGameStore : null;
  if (lang === 'ar') return store ? `عرض مجاني لفترة محدودة على ${store}.` : 'عرض مجاني لفترة محدودة.';
  return store ? `Limited-time free offer on ${store}.` : 'Limited-time free offer.';
}