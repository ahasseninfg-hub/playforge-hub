export const BRAND_FALLBACK_IMAGE = 'https://www.playforgehub.me/og-playforge.png?v=2';

export function versionBrandFallbackImage(value) {
  if (typeof value !== 'string') return value;
  try {
    const url = new URL(value);
    if (url.hostname === 'www.playforgehub.me' && url.pathname === '/og-playforge.png') {
      url.searchParams.set('v', '2');
      return url.href;
    }
  } catch {
    return value;
  }
  return value;
}