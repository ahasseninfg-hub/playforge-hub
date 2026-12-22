import type { GameSubmissionPlatform } from '../types';

const BLOCKED_HOSTS = [
  'crazygames.com', 'poki.com', 'gamepix.com', 'y8.com', 'kizi.com', 'miniclip.com',
  'now.gg', 'apkpure.com', 'apkmirror.com', 'uptodown.com', 'freetogame.com',
];

export function parseSafeSubmissionUrl(value: string): URL | null {
  if (!value || value.length > 2048 || /javascript:|data:|iframe|embed/i.test(value)) return null;
  try {
    const url = new URL(value.trim());
    const host = url.hostname.toLowerCase();
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return null;
    if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || /^127\./.test(host)
      || /^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host)
      || host === '::1' || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80:')) return null;
    return url;
  } catch {
    return null;
  }
}

export function validateGameSubmission(input: {
  platform: GameSubmissionPlatform;
  title: string;
  developerName: string;
  contactEmail: string;
  description: string;
  genre: string;
  gameUrl: string;
  coverImageUrl: string;
  platformMeta: Record<string, unknown>;
}): string | null {
  if (!input.title.trim() || input.title.trim().length > 120) return 'title_invalid';
  if (!input.developerName.trim() || input.developerName.trim().length > 80) return 'developer_invalid';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.contactEmail.trim()) || input.contactEmail.length > 254) return 'email_invalid';
  if (!input.description.trim() || input.description.trim().length > 4000) return 'description_invalid';
  if (!input.genre.trim() || input.genre.trim().length > 60) return 'genre_invalid';

  const gameUrl = parseSafeSubmissionUrl(input.gameUrl);
  const coverUrl = parseSafeSubmissionUrl(input.coverImageUrl);
  if (!gameUrl || !coverUrl) return 'https_required';
  if (BLOCKED_HOSTS.some((host) => gameUrl.hostname === host || gameUrl.hostname.endsWith(`.${host}`))) return 'unofficial_portal';

  if (input.platform === 'pc') {
    const store = String(input.platformMeta.store ?? '').toLowerCase();
    const allowedHosts: Record<string, string[]> = {
      steam: ['store.steampowered.com'],
      'itch.io': ['itch.io'],
      epic: ['store.epicgames.com'],
      gog: ['gog.com'],
      'official site': [],
    };
    const expected = allowedHosts[store];
    if (!expected || (expected.length > 0 && !expected.some((host) => gameUrl.hostname === host || gameUrl.hostname.endsWith(`.${host}`)))) return 'pc_store_mismatch';
  }
  if (input.platform === 'mobile') {
    const mobileOs = String(input.platformMeta.mobileOs ?? '');
    const validPlayStore = (url: URL) => url.hostname === 'play.google.com' && url.pathname === '/store/apps/details' && Boolean(url.searchParams.get('id'));
    const validAppStore = (url: URL) => url.hostname === 'apps.apple.com' && /\/[a-z]{2}\/app\/[^/]+\/id\d+\/?$/i.test(url.pathname);
    if (mobileOs === 'Android' && !validPlayStore(gameUrl)) return 'mobile_store_mismatch';
    if (mobileOs === 'iOS' && !validAppStore(gameUrl)) return 'mobile_store_mismatch';
    if (mobileOs === 'Android & iOS' && !validPlayStore(gameUrl) && !validAppStore(gameUrl)) return 'mobile_store_mismatch';
    const secondary = typeof input.platformMeta.secondaryUrl === 'string' && input.platformMeta.secondaryUrl.trim()
      ? parseSafeSubmissionUrl(input.platformMeta.secondaryUrl)
      : null;
    if (input.platformMeta.secondaryUrl && (!secondary || (validPlayStore(gameUrl) ? !validAppStore(secondary) : !validPlayStore(secondary)))) return 'mobile_secondary_store_mismatch';
    if (!['Android', 'iOS', 'Android & iOS', 'Mobile Web'].includes(mobileOs)) return 'mobile_platform_required';
  }
  return null;
}

export function submissionPlatformFromQuery(value: string | null): GameSubmissionPlatform {
  return value === 'pc' || value === 'mobile' || value === 'web' ? value : 'web';
}