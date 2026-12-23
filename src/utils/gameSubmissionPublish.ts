import type { GameSubmission, ManagedGame, OfficialStorePlatform } from '../types';
import { mobileGameToManagedGame } from './mobileGameAdmin';
import { optionalDetailsToMetadata, readOptionalGameDetails } from './gameDetails';

function safeSlug(value: string): string {
  return value.trim().toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || `developer-game-${Date.now()}`;
}

export function gameFromSubmission(submission: GameSubmission): ManagedGame {
  const meta = submission.platform_meta ?? {};
  const slug = safeSlug(submission.title);
  const titleAr = typeof meta.title_ar === 'string' && meta.title_ar.trim() ? meta.title_ar : submission.title;
  const summaryAr = typeof meta.summary_ar === 'string' && meta.summary_ar.trim() ? meta.summary_ar : submission.description;
  const details = readOptionalGameDetails(meta);
  const detailsMetadata = optionalDetailsToMetadata(details);
  const common = {
    slug,
    title_en: submission.title,
    title_ar: titleAr,
    summary_en: submission.description,
    summary_ar: summaryAr,
    genre: submission.genre,
    tags: submission.tags ?? [],
    screenshots: [],
    rating: 4.5,
    play_url: submission.game_url,
    cover_url: submission.cover_image_url,
    featured_hero: false,
    hidden: false,
    allow_iframe: false,
  };
  if (submission.platform === 'pc') {
    const store = String(meta.store ?? 'Official Site');
    const platform = (store === 'Epic' ? 'Epic Games' : store === 'Official Site' ? 'Official Site' : store) as OfficialStorePlatform;
    return {
      ...common,
      catalog: 'pc_official',
      payload: { officialStoreLinks: [{ platform, url: submission.game_url }], publisher: submission.developer_name, developer: submission.developer_name, pricing: String(meta.priceLabel ?? 'paid').toLowerCase().includes('free') ? 'free' : 'paid', ...detailsMetadata, developerSubmissionId: submission.id },
    };
  }
  if (submission.platform === 'mobile') {
    const mobileMeta = meta as Record<string, unknown>;
    const platforms = Array.isArray(mobileMeta.platforms) ? mobileMeta.platforms.filter((entry): entry is 'android' | 'ios' | 'mobile_web' => ['android', 'ios', 'mobile_web'].includes(String(entry))) : ['android'];
    const links = typeof mobileMeta.officialLinks === 'object' && mobileMeta.officialLinks !== null ? mobileMeta.officialLinks as Record<string, string> : {};
    const mobileGame = {
      id: `submission-${submission.id}`,
      slug,
      title: submission.title,
      developer: submission.developer_name,
      mode: mobileMeta.mode === 'mobile_web' || mobileMeta.mode === 'hybrid' ? mobileMeta.mode : 'store',
      platforms,
      genre: ['action', 'battle_royale', 'racing', 'puzzle', 'sports', 'strategy', 'rpg'].includes(submission.genre.toLowerCase().replace(/ /g, '_')) ? submission.genre.toLowerCase().replace(/ /g, '_') : 'arcade_io',
      orientation: 'both',
      pricing: String(mobileMeta.pricing) === 'free' || String(mobileMeta.pricing) === 'freemium' ? mobileMeta.pricing : 'paid',
      offlinePlayable: mobileMeta.offlinePlayable === true,
      multiplayer: mobileMeta.multiplayer === true,
      rating: 4.5,
      sizeLabel: typeof mobileMeta.sizeLabel === 'string' ? mobileMeta.sizeLabel : 'See official store',
      summary_ar: summaryAr,
      summary_en: submission.description,
      coverUrl: submission.cover_image_url,
      officialLinks: links,
      controls: details.controls,
      difficulty: details.difficulty ?? null,
      estimated_duration: details.estimated_duration ?? null,
    } as Parameters<typeof mobileGameToManagedGame>[0];
    const managed = mobileGameToManagedGame(mobileGame);
    managed.payload = { ...managed.payload, developerSubmissionId: submission.id };
    return managed;
  }
  return { ...common, catalog: 'web_arcade', payload: { platform: 'Web', mobileFriendly: meta.mobileFriendly === true, ...detailsMetadata, developerSubmissionId: submission.id } };
}