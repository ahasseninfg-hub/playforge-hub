export type MobilePresentationLanguage = 'ar' | 'en';

export interface MobileDeveloperPresentationInput {
  developer?: unknown;
  developerName?: unknown;
  developer_name?: unknown;
  studio?: unknown;
  publisher?: unknown;
  profileDisplayName?: unknown;
  profile_display_name?: unknown;
  profileUsername?: unknown;
  profile_username?: unknown;
  handle?: unknown;
}

export interface MobileDeveloperAttribution {
  name: string;
  handle: string | null;
  prefix: string;
}

function textValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizedText(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase().replace(/[\s\u200e\u200f]+/g, ' ').trim();
}

export function formatMobileGameSize(rawSize: unknown, locale: MobilePresentationLanguage): string {
  const size = textValue(rawSize);
  const placeholder = !size || /^(?:see\s+official\s+store|varies\s+with\s+device|check\s+store|tbd|n\/?a|not\s+available|unknown)[.!\s]*$/i.test(size);
  if (placeholder) return locale === 'ar' ? 'حسب المتجر' : 'Per store';
  return size;
}

const STORE_URL_PATTERN = /https?:\/\/(?:play\.google\.com|apps\.apple\.com)(?:\/[^\s<>]*)?/gi;
const STORE_LABEL_PATTERN = /\b(?:android|google\s+play(?:\s+store)?|iphone|ipad|ios|app\s+store)\s*:\s*/gi;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function cleanMobileGameDescription(rawDescription: unknown, storeUrls: readonly string[] = []): string {
  if (typeof rawDescription !== 'string' || !rawDescription.trim()) return '';

  return rawDescription
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => {
      let cleaned = line;
      let hadStoreUrl = false;
      cleaned = cleaned.replace(STORE_URL_PATTERN, () => {
        hadStoreUrl = true;
        return '';
      });
      for (const value of storeUrls) {
        const url = textValue(value);
        if (!url) continue;
        cleaned = cleaned.replace(new RegExp(escapeRegExp(url), 'gi'), () => {
          hadStoreUrl = true;
          return '';
        });
      }
      if (hadStoreUrl) {
        cleaned = cleaned.replace(STORE_LABEL_PATTERN, ' ').replace(/\s*[|·;,]\s*/g, ' ');
      }
      return cleaned.replace(/[\t ]+/g, ' ').trim();
    })
    .filter((line) => line && !/^(?:[|·;,\s]|android|google\s+play(?:\s+store)?|iphone|ipad|ios|app\s+store)+$/i.test(line))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function cleanDeveloperName(value: string): string {
  return value
    .replace(/^(?:by|بواسطة)\s+/i, '')
    .replace(/\s+[@＠][\w.-]+\s*$/u, '')
    .replace(/[\s|·,;]+$/g, '')
    .trim();
}

export function getDeduplicatedMobileDeveloper(
  game: MobileDeveloperPresentationInput,
  locale: MobilePresentationLanguage,
): MobileDeveloperAttribution {
  const candidates = [
    game.developer,
    game.developerName,
    game.developer_name,
    game.studio,
    game.publisher,
    game.profileDisplayName,
    game.profile_display_name,
  ].map(textValue).map(cleanDeveloperName).filter(Boolean);
  const name = candidates.find((candidate, index) => candidates.findIndex((other) => normalizedText(other) === normalizedText(candidate)) === index) ?? '';
  const rawHandle = textValue(game.profileUsername ?? game.profile_username ?? game.handle).replace(/^[@＠]/, '');
  const handle = rawHandle && normalizedText(name) !== normalizedText(rawHandle) ? rawHandle : null;
  return { name, handle, prefix: locale === 'ar' ? 'بواسطة' : 'By' };
}

export function getMobileGameOriginLabel(
  game: { developerSubmitted?: unknown; isDeveloperGame?: unknown; origin?: unknown },
  locale: MobilePresentationLanguage,
): string {
  const developerGame = game.developerSubmitted === true || game.isDeveloperGame === true || game.origin === 'developer';
  if (locale === 'ar') return developerGame ? 'لعبة مطوّر' : 'متجر رسمي';
  return developerGame ? 'Developer Game' : 'Official Store';
}

export function getLocalizedMobileOrientation(rawOrientation: unknown, locale: MobilePresentationLanguage): string {
  const orientation = typeof rawOrientation === 'string' ? rawOrientation.trim().toLocaleLowerCase() : '';
  if (orientation === 'portrait') return locale === 'ar' ? 'عمودي' : 'Portrait';
  if (orientation === 'landscape') return locale === 'ar' ? 'أفقي' : 'Landscape';
  return locale === 'ar' ? 'عمودي أو أفقي' : 'Portrait or landscape';
}