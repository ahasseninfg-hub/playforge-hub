import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, Loader2, Plus, RefreshCw, Save, Search, Trash2, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import type { AdminDeveloperGame, GameSubmissionPlatform, ManagedGame, OfficialStoreLink, OfficialStorePlatform } from '../../types';
import type { MobileGame, MobileGameMode, MobileOrientation, MobilePlatform, MobilePricing } from '../../types/mobileGame';
import { AdminCoverImageField } from '../AdminCoverImageField';
import { AdminCatalogIdentity } from './AdminCatalogIdentity';
import { HeroPlacementBadges } from './HeroPlacementBadges';
import { OptionalGameDetailsFields } from './OptionalGameDetailsFields';
import { ResponsivePagination } from '../ResponsivePagination';
import { UnifiedCategorySelect } from '../UnifiedCategorySelect';
import { useAuth } from '../../contexts/AuthContext';
import { dataProvider } from '../../services/dataProvider';
import { supabase } from '../../services/supabaseClient';
import { CATALOG_UPDATED_EVENT } from '../../services/catalogInvalidation';
import { listActiveFeaturedDeveloperGames } from '../../services/featuredDeveloperGamesService';
import { useGameHeroPlacements } from '../../hooks/useGameHeroPlacements';
import { isSafeAdminCoverUrl } from '../../utils/adminCoverUpload';
import { gameFromSubmission } from '../../utils/gameSubmissionPublish';
import { validateGameSubmission } from '../../utils/gameSubmission';
import { readOptionalGameDetails, optionalDetailsToMetadata, type OptionalGameDetails } from '../../utils/gameDetails';
import { getUnifiedCategoryLabel, normalizeUnifiedCategory, preserveLegacyGenreAsTag, toMobileLegacyGenre } from '../../utils/unifiedCategories';
import { validateMobileGameLinks } from '../../utils/mobileGameAdmin';
import { managedMobileGameToMetadata } from '../../utils/mobileGameAdmin';
import { OFFICIAL_STORE_PLATFORMS, normalizeOfficialStoreLinks, validateOfficialStoreLinks } from '../../utils/pcGameCatalog';
import { getSubmissionContactEmail, getSubmissionRoute, submitGameSubmission, updateGameSubmission } from '../../services/gameSubmissionService';
import { triggerSeoRebuild } from '../../services/seoRebuildService';

type DeveloperPlatform = GameSubmissionPlatform;
type PlatformFilter = 'all' | DeveloperPlatform | 'hidden';
type CoverFilter = 'all' | 'missing';
type PlatformAccess = Record<DeveloperPlatform, { canAdd: boolean; canEdit: boolean }>;

interface MobileEditor {
  mode: MobileGameMode;
  platforms: MobilePlatform[];
  orientation: MobileOrientation;
  pricing: MobilePricing;
  offlinePlayable: boolean;
  multiplayer: boolean;
  sizeLabel: string;
  googlePlay: string;
  appStore: string;
  webPlay: string;
  officialSite: string;
}

const PAGE_SIZE = 24;
const PLATFORM_CATALOG: Record<DeveloperPlatform, ManagedGame['catalog']> = {
  web: 'web_arcade',
  pc: 'pc_official',
  mobile: 'mobile_official',
};
const PLATFORM_LABELS: Record<DeveloperPlatform, [string, string]> = {
  web: ['ألعاب الويب', 'Web'],
  mobile: ['ألعاب الهاتف', 'Mobile'],
  pc: ['ألعاب PC', 'PC'],
};

function emptyGame(catalog: ManagedGame['catalog'] = 'web_arcade'): ManagedGame {
  return {
    catalog,
    slug: '',
    title_en: '',
    title_ar: '',
    summary_en: '',
    summary_ar: '',
    genre: 'arcade_casual',
    tags: [],
    screenshots: [],
    rating: 4.5,
    play_url: '',
    cover_url: '',
    featured_hero: false,
    hidden: false,
    allow_iframe: false,
    payload: {},
  };
}

function emptyMobileEditor(): MobileEditor {
  return {
    mode: 'store',
    platforms: ['android'],
    orientation: 'both',
    pricing: 'free',
    offlinePlayable: false,
    multiplayer: false,
    sizeLabel: 'See official store',
    googlePlay: '',
    appStore: '',
    webPlay: '',
    officialSite: '',
  };
}

function platformForGame(game: ManagedGame): DeveloperPlatform {
  return game.catalog === 'pc_official' ? 'pc' : game.catalog === 'mobile_official' ? 'mobile' : 'web';
}

function readMobileEditor(game: ManagedGame): MobileEditor {
  const mobile = managedMobileGameToMetadata(game);
  if (!mobile) return emptyMobileEditor();
  return {
    mode: mobile.mode,
    platforms: [...mobile.platforms],
    orientation: mobile.orientation,
    pricing: mobile.pricing,
    offlinePlayable: mobile.offlinePlayable,
    multiplayer: mobile.multiplayer,
    sizeLabel: mobile.sizeLabel,
    googlePlay: mobile.officialLinks.googlePlay ?? '',
    appStore: mobile.officialLinks.appStore ?? '',
    webPlay: mobile.officialLinks.webPlay ?? '',
    officialSite: mobile.officialLinks.officialSite ?? '',
  };
}

function developerNameFor(entry: AdminDeveloperGame): string {
  const payload = entry.game.payload ?? {};
  const mobile = payload.mobileGame;
  const mobileDeveloper = typeof mobile === 'object' && mobile !== null && !Array.isArray(mobile)
    ? (mobile as Record<string, unknown>).developer
    : null;
  return (typeof payload.developer === 'string' && payload.developer.trim())
    || (typeof payload.publisher === 'string' && payload.publisher.trim())
    || (typeof mobileDeveloper === 'string' && mobileDeveloper.trim())
    || entry.submission.developer_name;
}

function officialLinksFor(game: ManagedGame): OfficialStoreLink[] {
  const payloadLinks = normalizeOfficialStoreLinks(game.payload?.officialStoreLinks);
  if (payloadLinks.length) return payloadLinks;
  return game.play_url ? [{ platform: 'Official Site', url: game.play_url }] : [{ platform: 'Official Site', url: '' }];
}

function slugify(value: string): string {
  return value.trim().toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
}

function platformMetaForSubmission(game: ManagedGame, developerName: string, mobile: MobileEditor, storeLinks: OfficialStoreLink[], details: OptionalGameDetails): Record<string, unknown> {
  const payload = game.payload ?? {};
  const detailsMeta = optionalDetailsToMetadata(details);
  const common = {
    title_ar: game.title_ar,
    summary_ar: game.summary_ar,
    summary_en: game.summary_en,
    developer: developerName,
    rating: game.rating,
    ...detailsMeta,
  };
  if (game.catalog === 'pc_official') {
    const firstPlatform = storeLinks.find((link) => link.url.trim())?.platform ?? 'Official Site';
    const submissionStore = firstPlatform === 'Epic Games' ? 'Epic'
      : ['Steam', 'GOG', 'itch.io', 'Official Site'].includes(firstPlatform) ? firstPlatform
        : 'Official Site';
    return { ...common, store: submissionStore, priceLabel: payload.pricing === 'free' ? 'Free' : 'Paid' };
  }
  if (game.catalog === 'mobile_official') {
    const platforms = mobile.platforms;
    const mobileOs = platforms.includes('mobile_web') && !platforms.some((value) => value === 'android' || value === 'ios')
      ? 'Mobile Web'
      : platforms.includes('android') && platforms.includes('ios')
        ? 'Android & iOS'
        : platforms.includes('ios') ? 'iOS' : 'Android';
    return {
      ...common,
      mode: mobile.mode,
      platforms,
      mobileOs,
      pricing: mobile.pricing,
      sizeLabel: mobile.sizeLabel,
      offlinePlayable: mobile.offlinePlayable,
      multiplayer: mobile.multiplayer,
      officialLinks: {
        ...(mobile.googlePlay ? { googlePlay: mobile.googlePlay } : {}),
        ...(mobile.appStore ? { appStore: mobile.appStore } : {}),
        ...(mobile.webPlay ? { webPlay: mobile.webPlay } : {}),
        ...(mobile.officialSite ? { officialSite: mobile.officialSite } : {}),
      },
      secondaryUrl: mobile.googlePlay && mobile.appStore ? mobile.appStore : '',
    };
  }
  return { ...common, mobileFriendly: payload.mobileFriendly === true };
}

export const DeveloperGamesAdminPanel: React.FC<{
  isArabic: boolean;
  platformAccess: PlatformAccess;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}> = ({ isArabic, platformAccess, showToast }) => {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const { placements } = useGameHeroPlacements();
  const text = useCallback((ar: string, en: string) => isArabic ? ar : en, [isArabic]);
  const queueSeoRebuild = (reason: 'developer-game-saved' | 'developer-game-visibility') => {
    void triggerSeoRebuild({ reason }).then((result) => {
      if (result.triggered) showToast(text('تمت جدولة تحديث صفحات SEO وخريطة الموقع تلقائياً (خلال دقيقة).', 'Static SEO pages & sitemap rebuild queued (~1 min).'), 'info');
    });
  };
  const defaultAddPlatform = (['web', 'mobile', 'pc'] as const).find((platform) => platformAccess[platform].canAdd)
    ?? (['web', 'mobile', 'pc'] as const).find((platform) => platformAccess[platform].canEdit)
    ?? 'web';
  const canAddAnyPlatform = (['web', 'mobile', 'pc'] as const).some((platform) => platformAccess[platform].canAdd);
  const [entries, setEntries] = useState<AdminDeveloperGame[]>([]);
  const [featuredIds, setFeaturedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>('all');
  const [coverFilter, setCoverFilter] = useState<CoverFilter>('all');
  const [page, setPage] = useState(1);
  const [form, setForm] = useState<ManagedGame>(() => emptyGame(PLATFORM_CATALOG[defaultAddPlatform]));
  const [developerName, setDeveloperName] = useState('');
  const [mobile, setMobile] = useState<MobileEditor>(emptyMobileEditor());
  const [storeLinks, setStoreLinks] = useState<OfficialStoreLink[]>([{ platform: 'Steam', url: '' }]);
  const [details, setDetails] = useState<OptionalGameDetails>(() => readOptionalGameDetails({}));
  const [tagsText, setTagsText] = useState('');
  const [screenshotsText, setScreenshotsText] = useState('');
  const [editing, setEditing] = useState<AdminDeveloperGame | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const handledDeepLink = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [games, activeSlots] = await Promise.all([
        dataProvider.listDeveloperGamesForAdmin(),
        listActiveFeaturedDeveloperGames().catch(() => []),
      ]);
      setEntries(games);
      setFeaturedIds(new Set(activeSlots.map((slot) => slot.submission_id)));
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : text('تعذر تحميل ألعاب المطورين.', 'Could not load Developer Games.'));
    } finally {
      setLoading(false);
    }
  }, [text]);

  useEffect(() => {
    void refresh();
    const channel = supabase?.channel(`admin-developer-games-${user?.id ?? 'session'}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'game_submissions' }, () => { void refresh(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'managed_games' }, () => { void refresh(); })
      .subscribe();
    window.addEventListener('focus', refresh);
    window.addEventListener(CATALOG_UPDATED_EVENT, refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener(CATALOG_UPDATED_EVENT, refresh);
      if (channel) void supabase?.removeChannel(channel);
    };
  }, [refresh, user?.id]);

  const resetForm = (catalog: ManagedGame['catalog'] = form.catalog) => {
    setForm(emptyGame(catalog));
    setDeveloperName('');
    setMobile(emptyMobileEditor());
    setStoreLinks([{ platform: 'Steam', url: '' }]);
    setDetails(readOptionalGameDetails({}));
    setTagsText('');
    setScreenshotsText('');
    setEditing(null);
    setFormError('');
    setSlugTouched(false);
  };

  const startEditing = (entry: AdminDeveloperGame) => {
    setEditing(entry);
    setForm({
      ...entry.game,
      genre: normalizeUnifiedCategory(entry.game.genre),
      tags: preserveLegacyGenreAsTag(entry.game.genre, entry.game.tags ?? []),
      payload: { ...(entry.game.payload ?? {}) },
    });
    setDeveloperName(developerNameFor(entry));
    setMobile(readMobileEditor(entry.game));
    setStoreLinks(officialLinksFor(entry.game));
    setDetails(readOptionalGameDetails(entry.game.payload));
    setTagsText(preserveLegacyGenreAsTag(entry.game.genre, entry.game.tags ?? []).join(', '));
    setScreenshotsText((entry.game.screenshots ?? []).join('\n'));
    setFormError('');
    setSlugTouched(true);
    window.setTimeout(() => formRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }), 0);
  };

  useEffect(() => {
    const requestedId = searchParams.get('edit');
    if (!requestedId || loading || handledDeepLink.current === requestedId) return;
    const entry = entries.find((item) => item.submission.id === requestedId);
    handledDeepLink.current = requestedId;
    if (entry) startEditing(entry);
    else showToast(text('لم تعد اللعبة المنشورة متاحة للتعديل.', 'That published game is no longer available to edit.'), 'error');
    const next = new URLSearchParams(searchParams);
    next.delete('edit');
    setSearchParams(next, { replace: true });
  }, [entries, loading, searchParams, setSearchParams, showToast, text]);

  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return entries.filter(({ submission, game }) => {
      if (platformFilter === 'hidden' && !game.hidden) return false;
      if (platformFilter !== 'all' && platformFilter !== 'hidden' && platformForGame(game) !== platformFilter) return false;
      if (coverFilter === 'missing' && String(game.cover_url ?? '').trim()) return false;
      if (!query) return true;
      const payload = game.payload ?? {};
      const official = Array.isArray(payload.officialStoreLinks)
        ? (payload.officialStoreLinks as Array<{ url?: unknown }>).map((item) => typeof item.url === 'string' ? item.url : '').join(' ')
        : '';
      const mobileLinks = typeof payload.mobileGame === 'object' && payload.mobileGame !== null
        ? Object.values((payload.mobileGame as Record<string, unknown>).officialLinks as Record<string, unknown> ?? {}).filter((value): value is string => typeof value === 'string').join(' ')
        : '';
      const developerHandle = typeof payload.developerHandle === 'string' ? payload.developerHandle : typeof payload.handle === 'string' ? payload.handle : '';
      const searchable = [
        submission.title,
        submission.platform_meta?.title_ar,
        submission.description,
        submission.developer_name,
        submission.profile_username,
        submission.published_route,
        game.title_en,
        game.title_ar,
        game.summary_en,
        game.summary_ar,
        game.slug,
        game.genre,
        getUnifiedCategoryLabel(game.genre, 'ar'),
        getUnifiedCategoryLabel(game.genre, 'en'),
        game.play_url,
        developerNameFor({ submission, game }),
        developerHandle,
        ...(game.tags ?? []),
        official,
        mobileLinks,
      ];
      return searchable.some((value) => typeof value === 'string' && value.toLocaleLowerCase().includes(query));
    });
  }, [coverFilter, entries, platformFilter, search]);

  useEffect(() => { setPage(1); }, [coverFilter, platformFilter, search]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const hiddenCount = entries.filter(({ game }) => game.hidden).length;
  const visibleCount = entries.length - hiddenCount;
  const missingCoverCount = entries.filter(({ game }) => !String(game.cover_url ?? '').trim()).length;
  const currentPlatform = platformForGame(form);
  const canAddCurrent = platformAccess[currentPlatform].canAdd;
  const canEditCurrent = platformAccess[currentPlatform].canEdit;
  const inputClass = 'mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base text-[var(--text-primary)] sm:text-sm';

  const updateForm = <K extends keyof ManagedGame>(key: K, value: ManagedGame[K]) => setForm((current) => ({ ...current, [key]: value }));
  const changePlatform = (platform: DeveloperPlatform) => {
    if (editing || !platformAccess[platform].canAdd) return;
    resetForm(PLATFORM_CATALOG[platform]);
  };

  const getPreparedGame = (submissionId?: string, slugOverride?: string): ManagedGame => {
    const catalog = form.catalog;
    const slug = slugOverride ?? form.slug;
    const category = normalizeUnifiedCategory(form.genre);
    const tags = [...new Set(tagsText.split(',').map((tag) => tag.trim()).filter(Boolean))].slice(0, 12);
    const screenshots = screenshotsText.split(/\r?\n/).map((url) => url.trim()).filter(Boolean).slice(0, 12);
    const payload: Record<string, unknown> = {
      ...(form.payload ?? {}),
      ...optionalDetailsToMetadata(details),
      developer: developerName.trim(),
      developerSubmissionId: submissionId ?? (typeof form.payload?.developerSubmissionId === 'string' ? form.payload.developerSubmissionId : undefined),
      allow_iframe: false,
      embeddable: false,
    };
    let playUrl = form.play_url.trim();
    if (catalog === 'pc_official') {
      const cleanLinks = validateOfficialStoreLinks(storeLinks.filter((entry) => entry.url.trim()));
      payload.officialStoreLinks = cleanLinks;
      payload.developer = developerName.trim();
      payload.publisher = developerName.trim();
      playUrl = cleanLinks[0]?.url ?? '';
    } else if (catalog === 'mobile_official') {
      const common = managedMobileGameToMetadata(form);
      const priorMobile = typeof payload.mobileGame === 'object' && payload.mobileGame !== null && !Array.isArray(payload.mobileGame)
        ? payload.mobileGame as Record<string, unknown>
        : {};
      const links: MobileGame['officialLinks'] = {
        ...(mobile.googlePlay.trim() ? { googlePlay: mobile.googlePlay.trim() } : {}),
        ...(mobile.appStore.trim() ? { appStore: mobile.appStore.trim() } : {}),
        ...(mobile.webPlay.trim() ? { webPlay: mobile.webPlay.trim() } : {}),
        ...(mobile.officialSite.trim() ? { officialSite: mobile.officialSite.trim() } : {}),
      };
      const gameMeta: MobileGame = {
        ...(common ?? {} as MobileGame),
        ...priorMobile,
        id: submissionId ? `submission-${submissionId}` : typeof priorMobile.id === 'string' ? priorMobile.id : `submission-${slug}`,
        slug,
        title: form.title_en,
        developer: developerName.trim(),
        mode: mobile.mode,
        platforms: [...new Set(mobile.platforms)],
        genre: toMobileLegacyGenre(category),
        orientation: mobile.orientation,
        pricing: mobile.pricing,
        offlinePlayable: mobile.offlinePlayable,
        multiplayer: mobile.multiplayer,
        rating: Math.max(0, Math.min(5, Number(form.rating) || 0)),
        sizeLabel: mobile.sizeLabel.trim() || 'See official store',
        summary_ar: form.summary_ar.trim(),
        summary_en: form.summary_en.trim(),
        coverUrl: form.cover_url.trim(),
        officialLinks: links,
        controls: details.controls,
        difficulty: details.difficulty ?? null,
        estimated_duration: details.estimated_duration ?? null,
      } as MobileGame;
      payload.mobileGame = gameMeta;
      playUrl = mobile.mode === 'mobile_web'
        ? links.webPlay || links.officialSite || ''
        : links.googlePlay || links.appStore || links.webPlay || links.officialSite || '';
      if (validateMobileGameLinks(links, mobile.platforms, mobile.mode)) {
        throw new Error(text('تحقق من روابط الهاتف والمنصات المحددة.', 'Check the mobile links and selected platforms.'));
      }
    }
    const record: ManagedGame = {
      ...form,
      catalog,
      slug: slug.trim(),
      title_en: form.title_en.trim(),
      title_ar: form.title_ar.trim(),
      summary_en: form.summary_en.trim(),
      summary_ar: form.summary_ar.trim(),
      genre: category,
      tags,
      screenshots,
      rating: Math.max(0, Math.min(5, Number(form.rating) || 0)),
      play_url: playUrl,
      cover_url: form.cover_url.trim(),
      allow_iframe: false,
      payload,
    };
    return record;
  };

  const createSubmission = async (record: ManagedGame): Promise<void> => {
    if (!user?.id) throw new Error(text('يجب تسجيل الدخول بحساب إداري لإنشاء اللعبة.', 'Sign in with an admin account to create a game.'));
    const platform = platformForGame(record);
    const contactEmail = await getSubmissionContactEmail();
    const meta = platformMetaForSubmission(record, developerName, mobile, storeLinks, details);
    const gameUrl = record.catalog === 'pc_official' ? storeLinks.find((link) => link.url.trim())?.url ?? '' : record.play_url;
    const validation = validateGameSubmission({
      platform,
      title: record.title_en,
      developerName,
      contactEmail,
      description: record.summary_en,
      genre: record.genre,
      gameUrl,
      coverImageUrl: record.cover_url,
      platformMeta: meta,
    });
    if (validation) throw new Error(text(`تحقق من بيانات اللعبة ورابطها (${validation}).`, `Check the game details and link (${validation}).`));
    if (!isSafeAdminCoverUrl(record.cover_url)) throw new Error(text('رابط الغلاف يجب أن يكون HTTPS آمناً.', 'The cover must be a safe HTTPS URL.'));

    const { submission } = await submitGameSubmission({
      user_id: user.id,
      developer_name: developerName.trim(),
      contact_email: contactEmail,
      platform,
      title: record.title_en,
      description: record.summary_en,
      genre: record.genre,
      tags: record.tags,
      game_url: gameUrl,
      cover_image_url: record.cover_url,
      platform_meta: meta,
    });
    const publishedRoute = getSubmissionRoute(platform, record.slug);
    await updateGameSubmission(submission.id, {
      status: 'approved',
      review_note: null,
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
      published_game_id: null,
      published_route: publishedRoute,
    });
    const submissionGame = gameFromSubmission(submission);
    const tagged = getPreparedGame(submission.id, record.slug);
    await dataProvider.saveManagedGame({
      ...submissionGame,
      ...tagged,
      payload: { ...(submissionGame.payload ?? {}), ...(tagged.payload ?? {}), developerSubmissionId: submission.id },
      id: undefined,
    }, 'add');
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || uploading) return;
    const cleanSlug = editing ? form.slug : slugify(form.slug || form.title_en);
    if (!form.title_en.trim() || !form.title_ar.trim() || !cleanSlug || !developerName.trim() || !form.summary_en.trim() || !form.summary_ar.trim()) {
      setFormError(text('أكمل العناوين والمطور والوصفين والرابط المختصر.', 'Complete both titles, developer, descriptions, and slug.'));
      return;
    }
    if (!isSafeAdminCoverUrl(form.cover_url)) {
      setFormError(text('أضف صورة غلاف صالحة عبر HTTPS.', 'Add a valid HTTPS cover image.'));
      return;
    }
    if (editing && !canEditCurrent || !editing && !canAddCurrent) {
      setFormError(text('لا تملك صلاحية تعديل هذه المنصة.', 'You do not have permission to manage this platform.'));
      return;
    }
    if (!editing && entries.some((entry) => entry.game.catalog === form.catalog && entry.game.slug === cleanSlug)) {
      setFormError(text('هذا الرابط المختصر مستخدم في ألعاب المطورين.', 'That slug is already used by a developer game.'));
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const record = getPreparedGame(editing?.submission.id);
      if (editing) {
        await dataProvider.saveManagedGame(record, record.id ? 'edit' : 'add');
        queueSeoRebuild('developer-game-saved');
        showToast(text('تم تحديث لعبة المطور.', 'Developer game updated.'), 'success');
      } else {
        await createSubmission({ ...record, slug: cleanSlug });
        queueSeoRebuild('developer-game-saved');
        showToast(text('تم إنشاء اللعبة ونشرها في ألعاب المطورين.', 'Developer game created and published.'), 'success');
      }
      await refresh();
      resetForm(form.catalog);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      setFormError(message || text('تعذر حفظ لعبة المطور.', 'Could not save the developer game.'));
      showToast(message || text('تعذر حفظ لعبة المطور.', 'Could not save the developer game.'), 'error');
      if (!editing) void refresh();
    } finally {
      setSaving(false);
    }
  };

  const updateVisibility = async (entry: AdminDeveloperGame, hidden: boolean) => {
    if (!platformAccess[platformForGame(entry.game)].canEdit) return;
    try {
      const record = { ...entry.game, hidden };
      await dataProvider.saveManagedGame(record, record.id ? 'edit' : 'add');
      queueSeoRebuild('developer-game-visibility');
      showToast(hidden
        ? text('تم إخفاء لعبة المطور دون حذف بياناتها.', 'Developer game hidden; its data was preserved.')
        : text('تم إظهار لعبة المطور.', 'Developer game is visible again.'), 'success');
      await refresh();
    } catch (error) {
      showToast(error instanceof Error ? error.message : text('تعذر تحديث ظهور اللعبة.', 'Could not update game visibility.'), 'error');
    }
  };

  const archive = async (entry: AdminDeveloperGame) => {
    if (!platformAccess[platformForGame(entry.game)].canEdit) return;
    const title = entry.game.title_en;
    const confirm = window.confirm(text(
      `سيتم أرشفة «${title}» بإخفائها عن الزوار مع الحفاظ على طلب المطور والإعجابات والمحفوظات. هل تريد المتابعة؟`,
      `Archive “${title}” by hiding it from visitors? The submission, likes, and saved-game records will be preserved.`
    ));
    if (!confirm) return;
    await updateVisibility(entry, true);
  };

  const scopeForPlatform = (platform: DeveloperPlatform) => platform === 'web' ? 'manage_web_games' : platform === 'pc' ? 'manage_pc_games' : 'manage_mobile_games';
  const uploadCover = async (file: File) => {
    setUploading(true);
    try {
      const uploaded = await dataProvider.uploadAdminGameAsset(file, 'cover', scopeForPlatform(currentPlatform));
      updateForm('cover_url', uploaded.url);
    } catch (error) {
      showToast(error instanceof Error ? error.message : text('تعذر رفع الغلاف.', 'Could not upload the cover.'), 'error');
    } finally {
      setUploading(false);
    }
  };

  return <section dir={isArabic ? 'rtl' : 'ltr'} className="grid min-w-0 items-start gap-5 text-[var(--text-primary)] lg:grid-cols-[minmax(0,1.1fr)_minmax(300px,.9fr)]">
    <div className="min-w-0 space-y-4 lg:col-start-1 lg:row-start-1">
      <header className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-bold">{text('كتالوج ألعاب المطورين', 'Developer Games Catalog')}</h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">{text(`ألعاب مطوّرين: ${visibleCount} ظاهرة · ${hiddenCount} مخفية · الإجمالي ${entries.length}`, `Developer catalog: ${visibleCount} visible · ${hiddenCount} hidden · ${entries.length} total`)}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span dir="ltr" className="text-xs tabular-nums text-[var(--text-secondary)]">{filtered.length} / {entries.length}</span>
          <button type="button" onClick={() => void refresh()} disabled={loading} aria-label={text('تحديث ألعاب المطورين', 'Refresh Developer Games')} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-semibold"><RefreshCw aria-hidden="true" className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />{text('تحديث', 'Refresh')}</button>
        </div>
      </header>

      <label className="relative block min-w-0">
        <Search aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={text('ابحث بالاسم أو المطوّر أو الرابط أو النوع...', 'Search title, developer, URL, or category...')} aria-label={text('البحث في ألعاب المطورين', 'Search Developer Games')} className="min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] py-2.5 pe-3 ps-10 text-base sm:text-sm" />
      </label>

      <div className="flex flex-wrap gap-2" role="group" aria-label={text('تصفية المنصة', 'Filter by platform')}>
        {(['all', 'web', 'mobile', 'pc', 'hidden'] as const).map((value) => {
          const label = value === 'all' ? text('الكل', 'All') : value === 'hidden' ? text('مخفية', 'Hidden') : text(...PLATFORM_LABELS[value]);
          return <button key={value} type="button" aria-pressed={platformFilter === value} onClick={() => setPlatformFilter(value)} className={`min-h-11 shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${platformFilter === value ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'bg-[var(--surface-container-high)] text-[var(--text-secondary)]'}`}>{label}</button>;
        })}
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label={text('تصفية حسب صورة الغلاف', 'Filter by cover image')}>
        {([
          ['all', text('كل الأغلفة', 'All covers')],
          ['missing', `${text('بدون صورة', 'No cover')} (${missingCoverCount})`],
        ] as Array<[CoverFilter, string]>).map(([value, label]) => <button key={value} type="button" aria-pressed={coverFilter === value} onClick={() => setCoverFilter(value)} className={`min-h-11 shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${coverFilter === value ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'bg-[var(--surface-container-high)] text-[var(--text-secondary)]'}`}>{label}</button>)}
      </div>

      {loadError
        ? <div className="rounded-xl border border-rose-400/20 bg-rose-400/5 p-4 text-sm"><p role="alert" className="break-words">{loadError}</p><button type="button" onClick={() => void refresh()} className="mt-3 min-h-11 rounded-lg border border-current px-3 text-xs font-semibold">{text('إعادة المحاولة', 'Retry')}</button></div>
        : loading
          ? <div role="status" className="space-y-3">{[1, 2, 3].map((item) => <div key={item} className="pf-skeleton h-32 rounded-xl" />)}</div>
          : filtered.length === 0
            ? <p className="rounded-xl border border-[var(--border-hairline)] p-5 text-sm text-[var(--text-secondary)]">{entries.length ? text('لا توجد ألعاب تطابق البحث أو عوامل التصفية.', 'No games match the search or filters.') : text('لا توجد ألعاب مطورين منشورة بعد.', 'No published developer games yet.')}</p>
            : <div className="space-y-3">{visible.map((entry) => {
              const { game, submission } = entry;
              const platform = platformForGame(game);
              const canEdit = platformAccess[platform].canEdit;
              const domain = (() => { try { return new URL(game.play_url).hostname.replace(/^www\./, ''); } catch { return ''; } })();
              return <article key={submission.id} className="min-w-0 space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-3">
                <AdminCatalogIdentity game={game} language={isArabic ? 'ar' : 'en'} />
                <p className="min-w-0 break-words text-xs text-[var(--text-secondary)]">
                  {typeof submission.platform_meta?.title_ar === 'string' && submission.platform_meta.title_ar !== game.title_ar && <bdi dir="auto">{submission.platform_meta.title_ar} · </bdi>}
                  <bdi dir="ltr">{game.slug}</bdi> · {text(...PLATFORM_LABELS[platform])} · {getDeveloperCardCategory(game, isArabic)} · <bdi dir="ltr">{domain || game.play_url}</bdi> · <bdi dir="auto">{developerNameFor(entry)}</bdi>
                  {submission.profile_username && <> · <bdi dir="ltr">@{submission.profile_username}</bdi></>}
                </p>
                <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
                  <span className="rounded-full bg-violet-500/15 px-2 py-1 text-violet-300">{text('لعبة مطوّر', 'Developer Game')}</span>
                  <span className="rounded-full bg-[var(--surface-container-high)] px-2 py-1">{text(...PLATFORM_LABELS[platform])}</span>
                  {game.hidden && <span className="rounded-full bg-rose-500/15 px-2 py-1 text-rose-300">{text('مخفية', 'Hidden')}</span>}
                  {featuredIds.has(submission.id) && <span className="rounded-full bg-amber-500/15 px-2 py-1 text-amber-300">{text('أفضل 5', 'Featured 5')}</span>}
                </div>
                <HeroPlacementBadges isArabic={isArabic} catalog={game.catalog} slug={game.slug} hidden={game.hidden} placements={placements} />
                <div className="flex min-w-0 flex-wrap gap-2 border-t border-[var(--border-hairline)] pt-3">
                  <button type="button" disabled={!canEdit} onClick={() => startEditing(entry)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-semibold disabled:opacity-40">{text('تعديل', 'Edit')}</button>
                  <button type="button" disabled={!canEdit} onClick={() => void updateVisibility(entry, !game.hidden)} aria-label={`${game.hidden ? text('إظهار', 'Show') : text('إخفاء', 'Hide')} ${game.title_en}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-semibold disabled:opacity-40">
                    {game.hidden ? <Eye aria-hidden="true" className="h-4 w-4" /> : <EyeOff aria-hidden="true" className="h-4 w-4" />}{game.hidden ? text('إظهار', 'Show') : text('إخفاء', 'Hide')}
                  </button>
                  <button type="button" disabled={!canEdit || game.hidden} onClick={() => void archive(entry)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-rose-500/30 px-3 text-xs font-semibold text-rose-300 disabled:opacity-40"><Trash2 aria-hidden="true" className="h-4 w-4" />{text('إزالة / أرشفة', 'Remove / Archive')}</button>
                </div>
              </article>;
            })}</div>}
      {!loading && !loadError && pageCount > 1 && <ResponsivePagination page={page} pageCount={pageCount} isArabic={isArabic} label={text('صفحات ألعاب المطورين', 'Developer game pages')} onPageChange={setPage} />}
    </div>

    <form ref={formRef} onSubmit={(event) => void save(event)} className="min-w-0 scroll-mt-24 space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 lg:sticky lg:top-[calc(env(safe-area-inset-top)+5.5rem)] lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain lg:pb-6">
      <header className="flex items-start justify-between gap-3">
        <div><h2 className="font-display text-lg font-bold">{editing ? text('تعديل لعبة مطوّر', 'Edit Developer Game') : text('إضافة لعبة مطوّر', 'Add Developer Game')}</h2><p className="mt-1 text-xs text-[var(--text-secondary)]">{editing ? text(`المعرّف الثابت: ${editing.submission.id}`, `Stable submission ID: ${editing.submission.id}`) : text('تُنشأ اللعبة عبر سجل المطور الحالي ثم تُنشر في هذا الكتالوج.', 'The game is created under the signed-in admin account and published into this catalog.')}</p></div>
        {editing && <button type="button" onClick={() => resetForm(form.catalog)} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg border border-[var(--border-hairline)] px-2 text-[11px] font-semibold"><X aria-hidden="true" className="h-4 w-4" />{text('إلغاء التعديل', 'Cancel edit')}</button>}
      </header>

      {!editing && canAddAnyPlatform && <label className="block text-xs font-semibold">{text('المنصة', 'Platform')}
        <select value={currentPlatform} onChange={(event) => changePlatform(event.target.value as DeveloperPlatform)} className={inputClass}>
          {(['web', 'mobile', 'pc'] as const).filter((platform) => platformAccess[platform].canAdd).map((platform) => <option key={platform} value={platform}>{text(...PLATFORM_LABELS[platform])}</option>)}
        </select>
      </label>}
      {!editing && <p className="rounded-lg border border-violet-400/15 bg-violet-500/5 p-3 text-xs leading-5 text-[var(--text-secondary)]">{text('سيُسجّل مالك الإرسال بحساب المسؤول الحالي وفق سياسات Supabase؛ اسم المطور/الاستوديو أدناه هو الاسم الظاهر للزوار.', 'The submission owner is the signed-in admin account under existing Supabase policies; the developer/studio field below is the public display name.')}</p>}

      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="block min-w-0 text-xs font-semibold">Title (English)<input required maxLength={120} value={form.title_en} onChange={(event) => { updateForm('title_en', event.target.value); if (!editing && !slugTouched) updateForm('slug', slugify(event.target.value)); }} className={inputClass} /></label>
        <label className="block min-w-0 text-xs font-semibold">{text('العنوان بالعربية', 'Title (Arabic)')}<input required maxLength={120} value={form.title_ar} onChange={(event) => updateForm('title_ar', event.target.value)} className={inputClass} /></label>
        <label className="block min-w-0 text-xs font-semibold">{text('Slug', 'Slug')}<input required maxLength={80} readOnly={Boolean(editing)} value={form.slug} onChange={(event) => { setSlugTouched(true); updateForm('slug', event.target.value); }} className={`${inputClass} ${editing ? 'cursor-not-allowed opacity-70' : ''}`} /></label>
        <label className="block min-w-0 text-xs font-semibold">{text('المطور / الاستوديو', 'Developer / studio')}<input required maxLength={80} value={developerName} onChange={(event) => setDeveloperName(event.target.value)} className={inputClass} /></label>
        <label className="block min-w-0 text-xs font-semibold sm:col-span-2">{text('التصنيف', 'Category')}<UnifiedCategorySelect value={form.genre} language={isArabic ? 'ar' : 'en'} ariaLabel={text('تصنيف لعبة المطور', 'Developer game category')} onChange={(value) => updateForm('genre', value)} className="mt-1" /></label>
        <label className="block min-w-0 text-xs font-semibold">Description (English)<textarea required maxLength={4000} rows={4} value={form.summary_en} onChange={(event) => updateForm('summary_en', event.target.value)} className={`${inputClass} py-2`} /></label>
        <label className="block min-w-0 text-xs font-semibold">{text('الوصف بالعربية', 'Description (Arabic)')}<textarea required maxLength={4000} rows={4} value={form.summary_ar} onChange={(event) => updateForm('summary_ar', event.target.value)} className={`${inputClass} py-2`} /></label>
      </div>

      {currentPlatform === 'web' && <label className="block text-xs font-semibold">{text('رابط اللعب (HTTPS)', 'Play URL (HTTPS)')}<input required type="url" dir="ltr" value={form.play_url} onChange={(event) => updateForm('play_url', event.target.value)} placeholder="https://" className={`${inputClass} text-left`} /></label>}

      {currentPlatform === 'pc' && <fieldset className="space-y-3 rounded-xl border border-[var(--border-hairline)] p-3">
        <legend className="px-1 text-xs font-semibold">{text('روابط المتجر الرسمي', 'Official store links')}</legend>
        {storeLinks.map((link, index) => <div key={index} className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)_auto]">
          <select aria-label={text(`منصة الرابط ${index + 1}`, `Link platform ${index + 1}`)} value={link.platform} onChange={(event) => setStoreLinks((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, platform: event.target.value as OfficialStorePlatform } : item))} className={inputClass}>{OFFICIAL_STORE_PLATFORMS.map((platform) => <option key={platform} value={platform}>{platform}</option>)}</select>
          <input required={index === 0} type="url" dir="ltr" aria-label={text(`رابط المتجر ${index + 1}`, `Store URL ${index + 1}`)} value={link.url} onChange={(event) => setStoreLinks((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, url: event.target.value } : item))} placeholder="https://" className={`${inputClass} text-left`} />
          {storeLinks.length > 1 && <button type="button" onClick={() => setStoreLinks((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={text('إزالة رابط المتجر', 'Remove store link')} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[var(--border-hairline)] text-rose-300"><X aria-hidden="true" className="h-4 w-4" /></button>}
        </div>)}
        <button type="button" onClick={() => setStoreLinks((current) => [...current, { platform: 'Official Site', url: '' }])} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-semibold"><Plus aria-hidden="true" className="h-4 w-4" />{text('إضافة رابط', 'Add link')}</button>
      </fieldset>}

      {currentPlatform === 'mobile' && <fieldset className="space-y-3 rounded-xl border border-[var(--border-hairline)] p-3">
        <legend className="px-1 text-xs font-semibold">{text('روابط الهاتف والمنصة', 'Mobile links and platform')}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold">{text('وضع اللعبة', 'Game mode')}<select value={mobile.mode} onChange={(event) => setMobile((current) => ({ ...current, mode: event.target.value as MobileGameMode }))} className={inputClass}><option value="store">{text('متاجر', 'Stores')}</option><option value="mobile_web">{text('متصفح الهاتف', 'Mobile web')}</option><option value="hybrid">{text('متاجر ومتصفح', 'Hybrid')}</option></select></label>
          <label className="text-xs font-semibold">{text('الاتجاه', 'Orientation')}<select value={mobile.orientation} onChange={(event) => setMobile((current) => ({ ...current, orientation: event.target.value as MobileOrientation }))} className={inputClass}><option value="both">{text('كلاهما', 'Both')}</option><option value="portrait">{text('عمودي', 'Portrait')}</option><option value="landscape">{text('أفقي', 'Landscape')}</option></select></label>
          <label className="text-xs font-semibold">{text('السعر', 'Pricing')}<select value={mobile.pricing} onChange={(event) => setMobile((current) => ({ ...current, pricing: event.target.value as MobilePricing }))} className={inputClass}><option value="free">{text('مجانية', 'Free')}</option><option value="freemium">Freemium</option><option value="paid">{text('مدفوعة', 'Paid')}</option></select></label>
          <label className="text-xs font-semibold">{text('الحجم', 'Size')}<input maxLength={80} value={mobile.sizeLabel} onChange={(event) => setMobile((current) => ({ ...current, sizeLabel: event.target.value }))} className={inputClass} /></label>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">
          {(['android', 'ios', 'mobile_web'] as const).map((platform) => <label key={platform} className="inline-flex min-h-11 items-center gap-2"><input type="checkbox" checked={mobile.platforms.includes(platform)} onChange={(event) => setMobile((current) => ({ ...current, platforms: event.target.checked ? [...new Set([...current.platforms, platform])] : current.platforms.filter((item) => item !== platform) }))} />{platform === 'android' ? 'Android' : platform === 'ios' ? 'iOS' : text('متصفح الهاتف', 'Mobile web')}</label>)}
          <label className="inline-flex min-h-11 items-center gap-2"><input type="checkbox" checked={mobile.offlinePlayable} onChange={(event) => setMobile((current) => ({ ...current, offlinePlayable: event.target.checked }))} />{text('تعمل دون إنترنت', 'Offline playable')}</label>
          <label className="inline-flex min-h-11 items-center gap-2"><input type="checkbox" checked={mobile.multiplayer} onChange={(event) => setMobile((current) => ({ ...current, multiplayer: event.target.checked }))} />{text('لعب جماعي', 'Multiplayer')}</label>
        </div>
        {([
          ['googlePlay', 'Google Play', 'googlePlay'],
          ['appStore', 'App Store', 'appStore'],
          ['webPlay', text('رابط اللعب من الهاتف', 'Mobile web URL'), 'webPlay'],
          ['officialSite', text('الموقع الرسمي', 'Official website'), 'officialSite'],
        ] as Array<[keyof MobileEditor, string, string]>).map(([key, label]) => <label key={key} className="block text-xs font-semibold">{label}<input type="url" dir="ltr" value={mobile[key] as string} onChange={(event) => setMobile((current) => ({ ...current, [key]: event.target.value }))} placeholder="https://" className={`${inputClass} text-left`} /></label>)}
      </fieldset>}

      <AdminCoverImageField value={form.cover_url} onChange={(value) => updateForm('cover_url', value)} onUpload={uploadCover} isArabic={isArabic} uploading={uploading} />

      <details className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-bold">{text('معلومات اختيارية عن اللعبة', 'Optional game information')}</summary>
        <div className="mt-3 space-y-3">
          <label className="block text-xs font-semibold">{text('الوسوم (افصل بينها بفواصل)', 'Tags (comma-separated)')}<input value={tagsText} onChange={(event) => setTagsText(event.target.value)} className={inputClass} /></label>
          <label className="block max-w-xs text-xs font-semibold">{text('التقييم من 0 إلى 5', 'Rating (0–5)')}<input type="number" min="0" max="5" step="0.1" value={form.rating} onChange={(event) => updateForm('rating', Number(event.target.value))} className={inputClass} /></label>
          <label className="block text-xs font-semibold">{text('روابط لقطات الشاشة (رابط في كل سطر)', 'Screenshot URLs (one per line)')}<textarea rows={3} value={screenshotsText} onChange={(event) => setScreenshotsText(event.target.value)} className={`${inputClass} py-2`} /></label>
          <OptionalGameDetailsFields value={details} onChange={setDetails} isArabic={isArabic} />
        </div>
      </details>

      {form.hidden && <p className="rounded-lg border border-amber-400/20 bg-amber-400/5 p-3 text-xs text-amber-200">{text('اللعبة مخفية ولن تظهر في قوائم الزوار أو نتائج البحث.', 'This game is hidden from public listings and search results.')}</p>}
      {formError && <p role="alert" className="break-words rounded-lg border border-rose-400/20 bg-rose-400/5 p-3 text-sm text-rose-300">{formError}</p>}
      <button type="submit" disabled={saving || uploading || (editing ? !canEditCurrent : !canAddCurrent)} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
        {saving ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Save aria-hidden="true" className="h-4 w-4" />}{editing ? text('حفظ التعديل', 'Save changes') : text('إضافة لعبة مطوّر', 'Add Developer Game')}
      </button>
    </form>
  </section>;
};

function getDeveloperCardCategory(game: ManagedGame, isArabic: boolean): string {
  return getUnifiedCategoryLabel(game.genre, isArabic ? 'ar' : 'en');
}