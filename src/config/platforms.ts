export interface PlatformConfig {
  id: string;
  labelEn: string;
  labelAr: string;
  badgeClass?: string;
}

/**
 * Central registry of free instant-play browser game platforms.
 */
export const GAME_PLATFORMS: PlatformConfig[] = [
  { id: 'Web', labelEn: 'Web (Browser)', labelAr: 'الويب (المتصفح)' },
  { id: 'Itch.io', labelEn: 'Itch.io (Free Web)', labelAr: 'Itch.io (مجاني بالمتصفح)' },
];

export function getPlatformLabel(platformId: string, lang: 'en' | 'ar'): string {
  const found = GAME_PLATFORMS.find((p) => p.id.toLowerCase() === platformId.toLowerCase());
  if (!found) return platformId;
  return lang === 'ar' ? found.labelAr : found.labelEn;
}
