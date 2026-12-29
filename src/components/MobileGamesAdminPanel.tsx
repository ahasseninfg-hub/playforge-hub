import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Edit3, Eye, EyeOff, Plus, Search, Star, Trash2, X } from 'lucide-react';
import { dataProvider } from '../services/dataProvider';
import { clearMobileGameCatalogCache, getBuiltInMobileGameCatalog } from '../services/mobileGameService';
import type { ManagedGame } from '../types';
import type { MobileGame, MobileGameGenre, MobileGameMode, MobileOrientation, MobilePlatform, MobilePricing } from '../types/mobileGame';
import { managedMobileGameToMetadata, mobileGameToManagedGame, mobileFormToMetadata, validateMobileGameLinks, type MobileAdminForm } from '../utils/mobileGameAdmin';
import { AdminCoverImageField, type AdminCoverCompression } from './AdminCoverImageField';
import { isSafeAdminCoverUrl } from '../utils/adminCoverUpload';
import { ResponsivePagination } from './ResponsivePagination';
import { getMobileScrollBehavior } from '../utils/mobileLayout';
import { logAdminActivity } from '../services/adminAuditService';
import { isMissingGameCover } from '../utils/gameCover';
import { appendScreenshotUrls, formatCompressionStats, MAX_GAME_SCREENSHOTS } from '../utils/clipboardImage';
import { useFormImagePaste } from '../hooks/useFormImagePaste';
import { ImagePasteTargetSwitcher, PasteImageZone } from './PasteImageZone';
import { OptionalGameDetailsFields } from './admin/OptionalGameDetailsFields';
import { emptyOptionalGameDetails, optionalDetailsToMetadata, readOptionalGameDetails, type OptionalGameDetails } from '../utils/gameDetails';
import { HeroPlacementControls } from './admin/HeroPlacementControls';
import { HeroPlacementBadges } from './admin/HeroPlacementBadges';
import { useGameHeroPlacements } from '../hooks/useGameHeroPlacements';
import { getGameHeroPlacement } from '../utils/gameHeroPlacements';
import { setGameHeroPlacement } from '../services/gameHeroPlacementService';
import { getUnifiedCategoryLabel, normalizeUnifiedCategory, preserveLegacyGenreAsTag, toMobileLegacyGenre, UNIFIED_CATEGORIES } from '../utils/unifiedCategories';
import { UnifiedCategorySelect } from './UnifiedCategorySelect';
import { MobileGameMedia } from './MobileGameMedia';
import { getDeduplicatedMobileDeveloper, getMobileGameOriginLabel } from '../utils/mobileGamePresentation';

const PAGE_SIZE = 24;
type ListingFilter = 'all' | 'store' | 'web' | 'database' | 'hidden' | 'featured';
type CoverFilter = 'all' | 'missing';
type Toast = (message: string, type: 'success' | 'error') => void;

interface MobileAdminEntry {
  game: MobileGame;
  managed: ManagedGame | null;
  source: 'builtin' | 'database';
}

const EMPTY_FORM: MobileAdminForm = {
  developer: '', mode: 'store', platforms: ['android', 'ios'], genre: 'action', orientation: 'both',
  pricing: 'free', offlinePlayable: false, multiplayer: false, sizeLabel: '', googlePlay: '',
  appStore: '', webPlay: '', officialSite: '',
};

const PLATFORMS: MobilePlatform[] = ['android', 'ios', 'mobile_web'];
const MODES: MobileGameMode[] = ['store', 'mobile_web', 'hybrid'];
const ORIENTATIONS: MobileOrientation[] = ['portrait', 'landscape', 'both'];
const PRICING: MobilePricing[] = ['free', 'freemium', 'paid'];

function slugify(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}

function linkValidationMessage(code: string | null, isArabic: boolean): string {
  if (!code) return '';
  if (code === 'link:required' || code === 'link:mode_mismatch') return isArabic ? 'أضف رابطاً رسمياً صالحاً ومتوافقاً مع الوضع والمنصات المحددة.' : 'Add a valid official link that matches the selected mode and platforms.';
  if (code === 'googlePlay:invalid_store') return isArabic ? 'رابط Google Play يجب أن يكون صفحة تطبيق رسمية ويشمل Android.' : 'Google Play must be a direct app listing and Android must be selected.';
  if (code === 'appStore:invalid_store') return isArabic ? 'رابط App Store يجب أن يكون صفحة تطبيق رسمية ويشمل iOS.' : 'App Store must be a direct app listing and iOS must be selected.';
  if (code === 'webPlay:unverified_domain') return isArabic ? 'استخدم موقع اللعبة الرسمي مباشرة، وليس بوابة ألعاب أو رابط تضمين.' : 'Use the game’s direct official site, not a game portal or embed URL.';
  return isArabic ? 'تُقبل روابط HTTPS الآمنة فقط، دون iframe أو embed.' : 'Only safe HTTPS links are accepted; iframe/embed URLs are blocked.';
}

export const MobileGamesAdminPanel: React.FC<{ isArabic: boolean; canAdd: boolean; canEdit: boolean; canDelete: boolean; canManageHomepage: boolean; canManageSection: boolean; showToast: Toast }> = ({ isArabic, canAdd, canEdit, canDelete, canManageHomepage, canManageSection, showToast }) => {
  const [entries, setEntries] = useState<MobileAdminEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ListingFilter>('all');
  const [coverFilter, setCoverFilter] = useState<CoverFilter>('all');
  const [page, setPage] = useState(1);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [requestedEditSlug, setRequestedEditSlug] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [summaryAr, setSummaryAr] = useState('');
  const [summaryEn, setSummaryEn] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [rating, setRating] = useState(4.5);
  const [featured, setFeatured] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [homepageHeroEnabled, setHomepageHeroEnabled] = useState(false);
  const [sectionHeroEnabled, setSectionHeroEnabled] = useState(false);
  const { placements: heroPlacements } = useGameHeroPlacements();
  const [form, setForm] = useState<MobileAdminForm>(EMPTY_FORM);
  const [genreAliases, setGenreAliases] = useState<string[]>([]);
  const [gameDetails, setGameDetails] = useState<OptionalGameDetails>(emptyOptionalGameDetails);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [coverUploading, setCoverUploading] = useState(false);
  const [coverCompression, setCoverCompression] = useState<AdminCoverCompression | null>(null);
  const [coverUploadError, setCoverUploadError] = useState<string | null>(null);
  const [screenshots, setScreenshots] = useState<string[]>([]);
  const [screenshotsUploading, setScreenshotsUploading] = useState(false);
  const [screenshotCompression, setScreenshotCompression] = useState<AdminCoverCompression | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const text = (ar: string, en: string) => isArabic ? ar : en;
  const refresh = async () => {
    setLoading(true);
    try {
      const [builtIns, databaseRows] = await Promise.all([
        getBuiltInMobileGameCatalog(true),
        dataProvider.listMobileGamesForAdmin(),
      ]);
      const managedBySlug = new Map<string, { game: MobileGame; managed: ManagedGame }>();
      for (const row of databaseRows) {
        const mobile = managedMobileGameToMetadata(row.game);
        if (mobile) managedBySlug.set(row.game.slug, { game: mobile, managed: row.game });
      }
      const builtinSlugs = new Set(builtIns.map((game) => game.slug));
      const merged: MobileAdminEntry[] = [
        ...builtIns.map((game) => {
          const override = managedBySlug.get(game.slug);
          return { game: override ? { ...game, ...override.game, id: game.id, slug: game.slug } : game, managed: override?.managed ?? null, source: override ? 'database' as const : 'builtin' as const };
        }),
        ...[...managedBySlug.entries()].filter(([gameSlug]) => !builtinSlugs.has(gameSlug)).map(([, row]) => ({ ...row, source: 'database' as const })),
      ];
      setEntries(merged);
      clearMobileGameCatalogCache();
    } catch (error) {
      showToast(error instanceof Error ? error.message : text('تعذر تحميل كتالوج الهاتف.', 'Could not load the mobile catalog.'), 'error');
    } finally { setLoading(false); }
  };

  useEffect(() => {
    void refresh();
    const handleRefresh = () => { void refresh(); };
    window.addEventListener('playforge:catalog-updated', handleRefresh);
    window.addEventListener('focus', handleRefresh);
    return () => { window.removeEventListener('playforge:catalog-updated', handleRefresh); window.removeEventListener('focus', handleRefresh); };
  }, []);
  useEffect(() => {
    const handleEditRequest = (event: Event) => {
      const slugValue = (event as CustomEvent<{ slug?: string }>).detail?.slug;
      if (slugValue) setRequestedEditSlug(slugValue);
    };
    window.addEventListener('playforge:admin-edit-mobile-game', handleEditRequest);
    return () => window.removeEventListener('playforge:admin-edit-mobile-game', handleEditRequest);
  }, []);
  useEffect(() => { setPage(1); }, [search, filter, coverFilter]);

  const visibleEntries = useMemo(() => entries.filter(({ game, source }) => {
    const matchesSearch = `${game.title} ${game.slug} ${game.developer} ${game.genre} ${(game.genreAliases ?? []).join(' ')}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
    if (!matchesSearch) return false;
    if (filter === 'store' && !game.platforms.some((platform) => platform === 'android' || platform === 'ios')) return false;
    if (filter === 'web' && !game.platforms.includes('mobile_web')) return false;
    if (filter === 'database' && source !== 'database') return false;
    if (filter === 'hidden' && !game.hidden) return false;
    if (filter === 'featured' && !game.featured) return false;
    if (coverFilter === 'missing' && !isMissingGameCover(game.coverUrl)) return false;
    return true;
  }), [coverFilter, entries, filter, search]);
  const visibleCatalogCount = entries.filter(({ game }) => !game.hidden).length;
  const hiddenCatalogCount = entries.length - visibleCatalogCount;
  const pageCount = Math.max(1, Math.ceil(visibleEntries.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const currentEntries = visibleEntries.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const canModifyEntry = (entry: MobileAdminEntry) => entry.managed ? canEdit : canAdd;

  const resetForm = () => {
    setEditingSlug(null); setTitle(''); setSlug(''); setSlugTouched(false); setSummaryAr(''); setSummaryEn(''); setCoverUrl('');
    setRating(4.5); setFeatured(false); setHidden(false); setHomepageHeroEnabled(false); setSectionHeroEnabled(false); setForm(EMPTY_FORM); setFormError(''); setCoverCompression(null); setCoverUploadError(null); setScreenshots([]); setScreenshotCompression(null);
    setGameDetails(emptyOptionalGameDetails()); setGenreAliases([]);
  };
  const editEntry = ({ game }: MobileAdminEntry) => {
    setEditingSlug(game.slug); setTitle(game.title); setSlug(game.slug); setSlugTouched(true); setSummaryAr(game.summary_ar); setSummaryEn(game.summary_en);
    setCoverUrl(game.coverUrl); setRating(game.rating ?? 4.5); setFeatured(game.featured === true); setHidden(game.hidden === true);
    setHomepageHeroEnabled(Boolean(getGameHeroPlacement(heroPlacements, 'mobile_official', game.slug, 'homepage')));
    setSectionHeroEnabled(Boolean(getGameHeroPlacement(heroPlacements, 'mobile_official', game.slug, 'section')));
    setGameDetails(readOptionalGameDetails(game));
    setScreenshots([...(entries.find((entry) => entry.game.slug === game.slug)?.managed?.screenshots ?? [])]);
    setGenreAliases(preserveLegacyGenreAsTag(game.genre, game.genreAliases ?? []));
    setForm({ ...EMPTY_FORM, developer: game.developer, mode: game.mode, platforms: [...game.platforms], genre: toMobileLegacyGenre(normalizeUnifiedCategory(game.genre)) as MobileGameGenre, orientation: game.orientation, pricing: game.pricing, offlinePlayable: game.offlinePlayable, multiplayer: game.multiplayer, sizeLabel: game.sizeLabel, googlePlay: game.officialLinks.googlePlay ?? '', appStore: game.officialLinks.appStore ?? '', webPlay: game.officialLinks.webPlay ?? '', officialSite: game.officialLinks.officialSite ?? '' });
    setFormError(''); setCoverCompression(null); setCoverUploadError(null); setScreenshotCompression(null); formRef.current?.scrollIntoView({ behavior: getMobileScrollBehavior(window.matchMedia('(prefers-reduced-motion: reduce)').matches), block: 'start' });
  };

  useEffect(() => {
    if (!requestedEditSlug) return;
    const entry = entries.find((item) => item.game.slug === requestedEditSlug);
    if (!entry) return;
    editEntry(entry);
    setRequestedEditSlug(null);
  }, [entries, requestedEditSlug]);

  const uploadCover = async (file: File) => {
    setCoverUploading(true);
    setCoverUploadError(null);
    try {
      const result = await dataProvider.uploadAdminGameAsset(file, 'cover', 'manage_mobile_games');
      setCoverUrl(result.url);
      setCoverCompression(result.compression);
      void logAdminActivity({ section: 'mobile_games', action: 'update', targetId: editingSlug, targetTitle: title || 'Mobile game cover', details: { cover: true } });
      showToast(text('تم ضغط الغلاف ورفعه.', 'Cover compressed and uploaded.'), 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : text('تعذر رفع صورة الغلاف.', 'Could not upload the cover image.');
      setCoverUploadError(message);
      showToast(message, 'error');
    } finally {
      setCoverUploading(false);
    }
  };

  const uploadScreenshots = async (files: File[]) => {
    if (files.length === 0) return;
    const available = Math.max(0, MAX_GAME_SCREENSHOTS - screenshots.length);
    if (available === 0) {
      showToast(text(`الحد الأقصى ${MAX_GAME_SCREENSHOTS} لقطات شاشة.`, `The limit is ${MAX_GAME_SCREENSHOTS} screenshots.`), 'error');
      return;
    }
    const selected = files.slice(0, available);
    if (selected.length < files.length) {
      showToast(text(`يمكن إضافة ${available} لقطة فقط؛ الحد الأقصى ${MAX_GAME_SCREENSHOTS}.`, `Only ${available} more screenshot${available === 1 ? '' : 's'} can be added (maximum ${MAX_GAME_SCREENSHOTS}).`), 'error');
    }
    setScreenshotsUploading(true);
    try {
      const results = await Promise.allSettled(selected.map((file) => dataProvider.uploadAdminGameAsset(file, 'screenshot', 'manage_mobile_games')));
      const successful = results.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []);
      if (successful.length > 0) {
        setScreenshots((current) => appendScreenshotUrls(current, successful.map((result) => result.url)).screenshots);
        setScreenshotCompression(successful[0].compression);
      }
      const failedCount = results.length - successful.length;
      if (failedCount > 0) {
        const firstFailure = results.find((result) => result.status === 'rejected');
        const detail = firstFailure?.status === 'rejected' && firstFailure.reason instanceof Error ? ` ${firstFailure.reason.message}` : '';
        showToast(text(`فشل رفع ${failedCount} من لقطات الشاشة.${detail}`, `Failed to upload ${failedCount} screenshot${failedCount === 1 ? '' : 's'}.${detail}`), 'error');
      } else {
        showToast(text('تم ضغط لقطات الشاشة ورفعها.', 'Screenshots compressed and uploaded.'), 'success');
      }
    } finally {
      setScreenshotsUploading(false);
    }
  };

  const formImagePaste = useFormImagePaste({
    coverIsSet: Boolean(coverUrl),
    screenshotsAvailable: screenshots.length < MAX_GAME_SCREENSHOTS,
    onCover: (file) => { void uploadCover(file); },
    onScreenshots: uploadScreenshots,
  });

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleanSlug = slugify(slug);
    if (!title.trim() || !cleanSlug || !form.developer.trim() || !summaryAr.trim() || !summaryEn.trim() || !form.sizeLabel.trim()) {
      setFormError(text('أكمل الاسم والمطور والروابط والوصفين والحجم.', 'Complete title, developer, links, both summaries, and size.'));
      return;
    }
    if (!isSafeAdminCoverUrl(coverUrl)) { setFormError(text('رابط الغلاف يجب أن يكون HTTPS آمناً.', 'Cover artwork must be a safe HTTPS URL.')); return; }
    if (entries.some((entry) => entry.game.slug === cleanSlug && entry.game.slug !== editingSlug)) {
      setFormError(text('هذا الرابط المختصر مستخدم بالفعل.', 'That slug is already in use.'));
      return;
    }
    const linkError = validateMobileGameLinks({ googlePlay: form.googlePlay, appStore: form.appStore, webPlay: form.webPlay, officialSite: form.officialSite }, form.platforms, form.mode);
    if (linkError) { setFormError(linkValidationMessage(linkError, isArabic)); return; }
    const existing = entries.find((entry) => entry.game.slug === editingSlug)?.managed ?? undefined;
    const previousHomepage = Boolean(editingSlug && getGameHeroPlacement(heroPlacements, 'mobile_official', editingSlug, 'homepage'));
    const previousSection = Boolean(editingSlug && getGameHeroPlacement(heroPlacements, 'mobile_official', editingSlug, 'section'));
    const slugChanged = Boolean(editingSlug && editingSlug !== cleanSlug);
    if (slugChanged && previousHomepage && !canManageHomepage) {
      setFormError(text('يلزم مسؤول هيرو الصفحة الرئيسية لنقل التعيين قبل تغيير الرابط المختصر.', 'Homepage Hero access is required to move this assignment before changing the slug.'));
      return;
    }
    if (slugChanged && previousSection && !canManageSection) {
      setFormError(text('يلزم مسؤول ألعاب الهاتف لنقل تعيين هيرو القسم قبل تغيير الرابط المختصر.', 'Mobile-section access is required to move this assignment before changing the slug.'));
      return;
    }
    const metadata = mobileFormToMetadata({ ...form }, {
      id: existing?.id ?? `mobile-admin-${cleanSlug}`, slug: cleanSlug, title: title.trim(), rating,
      summary_ar: summaryAr.trim(), summary_en: summaryEn.trim(), coverUrl: coverUrl.trim(),
    });
    if (!metadata) { setFormError(text('تحقق من روابط المتاجر والمنصات المحددة.', 'Check store links against the selected platforms.')); return; }
    metadata.genreAliases = [...genreAliases];
    const savedDetails = readOptionalGameDetails(optionalDetailsToMetadata(gameDetails));
    const managed: ManagedGame = mobileGameToManagedGame({
      ...metadata,
      ...savedDetails,
      difficulty: savedDetails.difficulty ?? null,
      estimated_duration: savedDetails.estimated_duration ?? null,
      featured,
      hidden,
    }, existing, screenshots);
    setSaving(true); setFormError('');
    try {
      await dataProvider.saveManagedGame(managed, existing ? 'edit' : 'add');
      const placementsToSync = [
        { placement: 'homepage' as const, allowed: canManageHomepage, previous: previousHomepage, next: homepageHeroEnabled },
        { placement: 'section' as const, allowed: canManageSection, previous: previousSection, next: sectionHeroEnabled },
      ];
      for (const item of placementsToSync) {
        if (!item.allowed || (!slugChanged && item.previous === item.next)) continue;
        if (slugChanged && item.previous && editingSlug) {
          await setGameHeroPlacement({ catalog: 'mobile_official', slug: editingSlug, placement: item.placement, enabled: false });
        }
        if (item.next) {
          const previousPlacement = editingSlug ? getGameHeroPlacement(heroPlacements, 'mobile_official', editingSlug, item.placement) : undefined;
          await setGameHeroPlacement({ catalog: 'mobile_official', slug: cleanSlug, placement: item.placement, enabled: true, displayOrder: previousPlacement?.display_order });
        } else if (item.previous && !slugChanged) {
          await setGameHeroPlacement({ catalog: 'mobile_official', slug: cleanSlug, placement: item.placement, enabled: false });
        }
      }
      void logAdminActivity({ section: 'mobile_games', action: existing ? 'update' : 'create', targetId: existing?.id ?? managed.slug, targetTitle: managed.title_en, details: { cover: Boolean(coverUrl), mode: form.mode, platforms: form.platforms } });
      clearMobileGameCatalogCache();
      await refresh();
      resetForm();
      showToast(text('تم حفظ لعبة الهاتف.', 'Mobile game saved.'), 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (/catalog|mobile_official|check constraint|PGRST/i.test(message)) {
        setFormError(text('قاعدة البيانات غير مهيأة لألعاب الهاتف. شغّل supabase/migrations/add_mobile_games_admin_support.sql في Supabase SQL Editor.', 'Database mobile support is not applied. Run supabase/migrations/add_mobile_games_admin_support.sql in the Supabase SQL Editor.'));
      } else setFormError(message || text('تعذر حفظ اللعبة.', 'Could not save this game.'));
    } finally { setSaving(false); }
  };

  const persistFlags = async (entry: MobileAdminEntry, changes: Partial<Pick<MobileGame, 'hidden' | 'featured'>>) => {
    const next = { ...entry.game, ...changes };
    const record = mobileGameToManagedGame(next, entry.managed ?? undefined);
    try {
      await dataProvider.saveManagedGame(record, entry.managed ? 'edit' : 'add');
      const action = changes.hidden !== undefined ? (changes.hidden ? 'hide' : 'unhide') : changes.featured ? 'feature' : 'unfeature';
      void logAdminActivity({ section: 'mobile_games', action, targetId: entry.managed?.id ?? entry.game.slug, targetTitle: entry.game.title, details: changes });
      clearMobileGameCatalogCache(); await refresh();
      showToast(text('تم تحديث اللعبة.', 'Game updated.'), 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      showToast(/catalog|mobile_official|check constraint|PGRST/i.test(message)
        ? text('شغّل ترحيل دعم ألعاب الهاتف في Supabase SQL Editor أولاً.', 'Apply the mobile-game support migration in Supabase SQL Editor first.')
        : message || text('تعذر تحديث اللعبة.', 'Could not update game.'), 'error');
    }
  };

  const removeEntry = async (entry: MobileAdminEntry) => {
    if (!entry.managed || !window.confirm(text(`إزالة ${entry.game.title} من قاعدة البيانات؟`, `Delete ${entry.game.title} from the database?`))) return;
    try { await dataProvider.deleteManagedGame(entry.managed); void logAdminActivity({ section: 'mobile_games', action: 'delete', targetId: entry.managed.id, targetTitle: entry.game.title }); clearMobileGameCatalogCache(); await refresh(); showToast(text('تم حذف اللعبة من قاعدة البيانات.', 'Database game deleted.'), 'success'); }
    catch (error) { showToast(error instanceof Error ? error.message : text('تعذر حذف اللعبة.', 'Could not delete game.'), 'error'); }
  };

  const filters: Array<[ListingFilter, string, string]> = [
    ['all', 'الكل', 'All'], ['store', 'المتاجر', 'Stores'], ['web', 'متصفح الهاتف', 'Mobile web'],
    ['database', 'قاعدة البيانات', 'Database'], ['hidden', 'مخفية', 'Hidden'], ['featured', 'مميزة', 'Featured'],
  ];
  const formToggles = [
    { key: 'offlinePlayable' as const, checked: form.offlinePlayable, label: text('بدون إنترنت', 'Offline playable') },
    { key: 'multiplayer' as const, checked: form.multiplayer, label: text('جماعية', 'Multiplayer') },
    { key: 'featured' as const, checked: featured, label: text('مميزة في ترتيب الكتالوج', 'Featured in catalog order') },
    { key: 'hidden' as const, checked: hidden, label: text('مخفية', 'Hidden') },
  ];

  return <section dir={isArabic ? 'rtl' : 'ltr'} className="grid min-w-0 items-start gap-5 text-[var(--text-primary)] lg:grid-cols-[minmax(0,1.1fr)_minmax(300px,.9fr)]">
    <header className="flex min-w-0 flex-col justify-between gap-3 sm:flex-row sm:items-center lg:col-start-1 lg:row-start-1">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold">{text('ألعاب الهاتف', 'Mobile Games')}</h2>
          <span className="shrink-0 text-xs tabular-nums text-[var(--text-secondary)]">{visibleEntries.length} / {entries.length}</span>
        </div>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          {text(`${visibleCatalogCount} ظاهرة · ${hiddenCatalogCount} مخفية · الإجمالي ${entries.length}`, `${visibleCatalogCount} visible · ${hiddenCatalogCount} hidden · total ${entries.length}`)}
        </p>
      </div>
      <button type="button" onClick={() => { resetForm(); formRef.current?.scrollIntoView({ behavior: getMobileScrollBehavior(window.matchMedia('(prefers-reduced-motion: reduce)').matches), block: 'start' }); formRef.current?.querySelector<HTMLInputElement>('input')?.focus(); }} disabled={!canAdd} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-xs font-bold text-[var(--on-accent)] disabled:opacity-40">
        <Plus aria-hidden="true" className="h-4 w-4" />{text('إضافة لعبة هاتف', 'Add Mobile Game')}
      </button>
    </header>

    {(canAdd || (editingSlug && canEdit)) && <form ref={formRef} onSubmit={(event) => void save(event)} onPaste={formImagePaste.handleFormPaste} className="mobile-admin-form min-h-0 min-w-0 scroll-mt-[calc(5rem+env(safe-area-inset-top))] space-y-4 self-start rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 sm:p-5 lg:sticky lg:top-[calc(5rem+env(safe-area-inset-top))] lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:max-h-[calc(100dvh-6.5rem-env(safe-area-inset-top))] lg:overflow-y-auto lg:overscroll-contain lg:pe-5 lg:pb-6 admin-form-scrollbar">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-display text-base font-bold">{editingSlug ? text('تعديل لعبة الهاتف', 'Edit Mobile Game') : text('إضافة لعبة هاتف', 'Add Mobile Game')}</h3>
        {editingSlug && <button type="button" onClick={resetForm} className="inline-flex min-h-11 shrink-0 items-center gap-1 text-xs font-semibold text-[var(--text-secondary)]"><X aria-hidden="true" className="h-4 w-4" />{text('إلغاء التعديل', 'Cancel edit')}</button>}
      </div>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="block min-w-0 text-xs font-semibold">{text('الاسم الرسمي بالإنجليزية', 'Official English title')}<input dir="ltr" value={title} onChange={(event) => { setTitle(event.target.value); if (!slugTouched) setSlug(slugify(event.target.value)); }} className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-left text-base sm:text-sm" required /></label>
        <label className="block min-w-0 text-xs font-semibold">Slug<input dir="ltr" value={slug} onChange={(event) => { setSlug(event.target.value); setSlugTouched(true); }} className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-left text-base sm:text-sm" required /></label>
      </div>
      {slug && entries.some((entry) => entry.game.slug === slugify(slug) && entry.game.slug !== editingSlug) && <p className="text-xs font-semibold text-amber-500">{text('الرابط المختصر مستخدم؛ اختر اسماً آخر أو عدّل الموجود.', 'This slug already exists; choose another or edit the existing game.')}</p>}
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="block min-w-0 text-xs font-semibold">{text('المطور / الاستوديو', 'Developer / Studio')}<input dir="auto" value={form.developer} onChange={(event) => setForm((value) => ({ ...value, developer: event.target.value }))} className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-base sm:text-sm" required /></label>
        <label className="block min-w-0 text-xs font-semibold">{text('وضع اللعبة', 'Game mode')}<select value={form.mode} onChange={(event) => setForm((value) => ({ ...value, mode: event.target.value as MobileGameMode }))} className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-base sm:text-sm">{MODES.map((value) => <option key={value} value={value}>{value === 'store' ? text('متجر رسمي', 'Official store') : value === 'mobile_web' ? text('متصفح الهاتف', 'Mobile web') : text('مزيج', 'Hybrid')}</option>)}</select></label>
      </div>
      <fieldset className="min-w-0"><legend className="mb-2 text-xs font-semibold">{text('المنصات', 'Platforms')}</legend><div className="grid gap-2 sm:grid-cols-2">{PLATFORMS.map((platform) => <label key={platform} className="inline-flex min-h-11 min-w-0 items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs"><input type="checkbox" checked={form.platforms.includes(platform)} onChange={(event) => setForm((value) => ({ ...value, platforms: event.target.checked ? [...new Set([...value.platforms, platform])] : value.platforms.filter((item) => item !== platform) }))} />{platform === 'mobile_web' ? text('متصفح الهاتف', 'Mobile web') : platform === 'ios' ? 'iOS (iPhone/iPad)' : 'Android'}</label>)}</div></fieldset>
      <div className="grid min-w-0 gap-3">
        <label className="block min-w-0 text-xs font-semibold">Google Play URL<input dir="ltr" value={form.googlePlay} onChange={(event) => setForm((value) => ({ ...value, googlePlay: event.target.value }))} placeholder="https://play.google.com/store/apps/details?id=..." className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-left text-base sm:text-sm" /></label>
        <label className="block min-w-0 text-xs font-semibold">App Store URL<input dir="ltr" value={form.appStore} onChange={(event) => setForm((value) => ({ ...value, appStore: event.target.value }))} placeholder="https://apps.apple.com/.../id..." className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-left text-base sm:text-sm" /></label>
        <label className="block min-w-0 text-xs font-semibold">{text('رابط اللعب المباشر من الهاتف', 'Mobile web play URL')}<input dir="ltr" value={form.webPlay} onChange={(event) => setForm((value) => ({ ...value, webPlay: event.target.value }))} placeholder="https://official-game-domain.example" className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-left text-base sm:text-sm" /></label>
        <label className="block min-w-0 text-xs font-semibold">{text('الموقع الرسمي (اختياري)', 'Official website (optional)')}<input dir="ltr" value={form.officialSite} onChange={(event) => setForm((value) => ({ ...value, officialSite: event.target.value }))} placeholder="https://official-publisher.example" className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-left text-base sm:text-sm" /></label>
      </div>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="block min-w-0 text-xs font-semibold">{text('التصنيف', 'Category')}<UnifiedCategorySelect className="mt-1" value={form.genre} language={isArabic ? 'ar' : 'en'} ariaLabel={text('التصنيف', 'Category')} onChange={(category) => { if (category !== 'all') setForm((value) => ({ ...value, genre: toMobileLegacyGenre(category) as MobileGameGenre })); }} /></label>
        <label className="block min-w-0 text-xs font-semibold">{text('الاتجاه', 'Orientation')}<select value={form.orientation} onChange={(event) => setForm((value) => ({ ...value, orientation: event.target.value as MobileOrientation }))} className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2 text-base sm:text-sm">{ORIENTATIONS.map((value) => <option key={value} value={value}>{value === 'portrait' ? text('عمودي', 'Portrait') : value === 'landscape' ? text('أفقي', 'Landscape') : text('كلاهما', 'Both')}</option>)}</select></label>
        <label className="block min-w-0 text-xs font-semibold">{text('السعر', 'Pricing')}<select value={form.pricing} onChange={(event) => setForm((value) => ({ ...value, pricing: event.target.value as MobilePricing }))} className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2 text-base sm:text-sm">{PRICING.map((value) => <option key={value} value={value}>{value === 'free' ? text('مجانية', 'Free') : value === 'freemium' ? text('مجانية مع مشتريات', 'Freemium') : text('مدفوعة', 'Paid')}</option>)}</select></label>
        <label className="block min-w-0 text-xs font-semibold">{text('الحجم', 'Size label')}<input dir="ltr" value={form.sizeLabel} onChange={(event) => setForm((value) => ({ ...value, sizeLabel: event.target.value }))} placeholder="~1.8 GB / Instant Web" className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2 text-left text-base sm:text-sm" required /></label>
      </div>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="block min-w-0 text-xs font-semibold">{text('الوصف بالعربية', 'Arabic summary')}<textarea dir="rtl" value={summaryAr} onChange={(event) => setSummaryAr(event.target.value)} rows={3} className="mt-1 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-base sm:text-sm" required /></label>
        <label className="block min-w-0 text-xs font-semibold">{text('الوصف بالإنجليزية', 'English summary')}<textarea dir="ltr" value={summaryEn} onChange={(event) => setSummaryEn(event.target.value)} rows={3} className="mt-1 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-left text-base sm:text-sm" required /></label>
      </div>
      <OptionalGameDetailsFields value={gameDetails} onChange={setGameDetails} isArabic={isArabic} />
      <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_100px]"><AdminCoverImageField value={coverUrl} onChange={(value) => { setCoverUrl(value); setCoverCompression(null); setCoverUploadError(null); }} onUpload={uploadCover} isArabic={isArabic} uploading={coverUploading} error={coverUploadError} compression={coverCompression} onFocusTarget={() => formImagePaste.selectTarget('cover')} /><label className="block min-w-0 text-xs font-semibold">{text('التقييم من 5', 'Rating / 5')}<input type="number" min="1" max="5" step="0.1" value={rating} onChange={(event) => setRating(Number(event.target.value))} className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm" /></label></div>
      <ImagePasteTargetSwitcher target={formImagePaste.target} isArabic={isArabic} onChange={formImagePaste.selectTarget} />
      <PasteImageZone purpose="screenshot" isArabic={isArabic} multiple count={screenshots.length} maxFiles={MAX_GAME_SCREENSHOTS} uploading={screenshotsUploading} onFiles={uploadScreenshots} onFocusTarget={() => formImagePaste.selectTarget('screenshot')} onLimitExceeded={(overflow) => showToast(text(`تجاوزت الحد الأقصى؛ لم تُضف ${overflow} صورة.`, `The screenshot limit was exceeded; ${overflow} image${overflow === 1 ? '' : 's'} were not added.`), 'error')} />
      {screenshotCompression && <p className="text-xs font-semibold text-[var(--accent)]">{text('الحجم بعد الضغط', 'Compressed')}: <bdi dir="ltr" className="inline-block text-left tabular-nums">{formatCompressionStats(screenshotCompression.originalSize, screenshotCompression.compressedSize)}</bdi></p>}
      {screenshots.length > 0 && <div className="flex gap-2 overflow-x-auto py-1" aria-label={text('معاينة لقطات الشاشة', 'Screenshot previews')}>
        {screenshots.map((url, index) => <div key={`${url}-${index}`} className="group relative h-14 w-20 shrink-0">
          {isSafeAdminCoverUrl(url) ? <img src={url} alt={text(`لقطة شاشة ${index + 1}`, `Screenshot ${index + 1}`)} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-full w-full rounded-md object-cover" /> : <div className="h-full w-full rounded-md bg-[var(--surface-container-high)]" />}
          <button type="button" aria-label={text('إزالة لقطة الشاشة', 'Remove screenshot')} title={text('إزالة لقطة الشاشة', 'Remove screenshot')} onClick={() => setScreenshots((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="absolute right-1 top-1 z-10 flex min-h-11 min-w-11 items-center justify-center rounded-full border border-white/80 bg-rose-600 text-xl font-bold leading-none text-white shadow-lg ring-2 ring-black/50 transition-colors hover:bg-rose-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">×</button>
        </div>)}
      </div>}
      <HeroPlacementControls isArabic={isArabic} catalog="mobile_official" homepageEnabled={homepageHeroEnabled} sectionEnabled={sectionHeroEnabled} canManageHomepage={canManageHomepage} canManageSection={canManageSection} hidden={hidden} hasBanner={Boolean(coverUrl)} onHomepageChange={setHomepageHeroEnabled} onSectionChange={setSectionHeroEnabled} />
      <div className="grid gap-2 sm:grid-cols-2">{formToggles.map(({ key, checked, label }) => <label key={key} className="inline-flex min-h-11 min-w-0 items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs"><input type="checkbox" checked={checked} onChange={(event) => { const value = event.target.checked; if (key === 'featured') setFeatured(value); else if (key === 'hidden') setHidden(value); else setForm((current) => ({ ...current, [key]: value })); }} />{label}</label>)}</div>
      {formError && <p role="alert" className="rounded-lg border border-rose-500/25 bg-rose-500/5 p-3 text-xs text-rose-500">{formError}</p>}
      <div className="grid gap-2 sm:flex sm:flex-wrap"><button type="submit" disabled={saving || coverUploading || screenshotsUploading || (editingSlug ? !canModifyEntry(entries.find((entry) => entry.game.slug === editingSlug) ?? { game: {} as MobileGame, managed: null, source: 'builtin' }) : !canAdd)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-xs font-bold text-[var(--on-accent)] disabled:opacity-50"><Check aria-hidden="true" className="h-4 w-4" />{saving ? text('جارٍ الحفظ...', 'Saving...') : text('حفظ', 'Save')}</button>{editingSlug && <button type="button" onClick={resetForm} className="min-h-11 rounded-lg border border-[var(--border-hairline)] px-4 py-2.5 text-xs font-semibold">{text('إلغاء التعديل', 'Cancel edit')}</button>}</div>
    </form>}

    <section className="min-w-0 space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 lg:col-start-1 lg:row-start-2">
      <label className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3"><Search aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={text('ابحث بالاسم أو الرابط أو المطور...', 'Search title, slug, or developer...')} className="min-w-0 w-full bg-transparent text-base outline-none sm:text-sm" /></label>
      <div className="scrollbar-none flex snap-x gap-2 overflow-x-auto" aria-label={text('تصفية الألعاب', 'Filter games')}>
        {filters.map(([id, ar, en]) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} className={`min-h-11 min-w-max shrink-0 snap-start rounded-full px-3 py-1.5 text-xs font-semibold ${filter === id ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'bg-[var(--surface-container-high)] text-[var(--text-secondary)]'}`}>{text(ar, en)}</button>)}
      </div>
      <div className="scrollbar-none flex snap-x gap-2 overflow-x-auto" aria-label={text('تصفية حسب صورة الغلاف', 'Filter by cover image')}>
        {([['all', text('كل الأغلفة', 'All covers')], ['missing', text('بدون غلاف', 'Missing Cover')]] as Array<[CoverFilter, string]>).map(([value, label]) => <button key={value} type="button" aria-pressed={coverFilter === value} onClick={() => setCoverFilter(value)} className={`min-h-11 min-w-max shrink-0 snap-start rounded-full px-3 py-1.5 text-xs font-semibold ${coverFilter === value ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'bg-[var(--surface-container-high)] text-[var(--text-secondary)]'}`}>{label}</button>)}
      </div>
      <p className="text-xs text-[var(--text-secondary)]">{text(`${visibleEntries.length.toLocaleString('ar')} لعبة · صفحة ${currentPage} من ${pageCount}`, `${visibleEntries.length.toLocaleString()} games · page ${currentPage} of ${pageCount}`)}</p>
    </section>

    {loading ? <div className="min-w-0 space-y-3 lg:col-start-1 lg:row-start-3">{Array.from({ length: 6 }, (_, index) => <div key={index} className="pf-skeleton h-28 rounded-xl" />)}</div> : <div className="min-w-0 space-y-3 lg:col-start-1 lg:row-start-3">
      {currentEntries.map((entry) => {
        const { game } = entry;
        const developer = getDeduplicatedMobileDeveloper({ developer: game.developer }, isArabic ? 'ar' : 'en');
        const modeLabel = game.mode === 'store' ? text('متجر', 'Store') : game.mode === 'mobile_web' ? text('متصفح الهاتف', 'Mobile web') : text('مزيج', 'Hybrid');
        const platformsLabel = game.platforms.map((platform) => platform === 'mobile_web' ? text('متصفح الهاتف', 'Mobile web') : platform).join(' · ');
        return <article key={game.slug} dir={isArabic ? 'rtl' : 'ltr'} className="min-w-0 space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-3">
          <div className="flex min-w-0 flex-col items-start gap-3 sm:flex-row sm:items-center">
            <MobileGameMedia src={game.coverUrl && isSafeAdminCoverUrl(game.coverUrl) ? game.coverUrl : null} title={game.title} alt={game.title} frameClassName="relative h-36 w-full shrink-0 overflow-hidden rounded-lg bg-[var(--surface-container-high)] sm:h-24 sm:w-40" />
            <div className="flex min-w-0 flex-1 flex-col justify-center gap-2">
              <div className="min-w-0">
                <h3 dir={isArabic ? 'rtl' : 'ltr'} className={`truncate text-sm font-bold sm:text-base ${isArabic ? 'text-right' : 'text-left'}`}>{game.title}</h3>
                <p className="mt-1 flex min-w-0 flex-wrap gap-x-1 text-xs text-[var(--text-secondary)]"><span dir={isArabic ? 'rtl' : 'ltr'} className="truncate">{developer.prefix} <bdi dir="auto">{developer.name}</bdi>{developer.handle && <bdi dir="ltr" className="ms-1">@{developer.handle}</bdi>}</span><span>·</span><bdi dir="ltr" className="truncate">{game.slug}</bdi><span>· {modeLabel} / {platformsLabel}</span></p>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
                <span className={`rounded-full px-2 py-1 ${entry.source === 'database' ? 'bg-violet-500/15 text-violet-500' : 'bg-slate-500/15 text-[var(--text-secondary)]'}`}>{entry.source === 'database' ? text('قاعدة البيانات', 'Database') : text('مدمجة', 'Built-in')}</span>
                <span className="rounded-full bg-[var(--surface-container-high)] px-2 py-1">{getUnifiedCategoryLabel(game.genre, isArabic ? 'ar' : 'en')}</span>
                {game.developerSubmitted && <span className="rounded-full bg-violet-500/15 px-2 py-1 text-violet-300">{getMobileGameOriginLabel(game, isArabic ? 'ar' : 'en')}</span>}
                <span className="rounded-full bg-[var(--surface-container-high)] px-2 py-1">{platformsLabel}</span>
                {game.featured && <span className="rounded-full bg-amber-500/15 px-2 py-1 text-amber-500">{text('مميزة في الكتالوج', 'Catalog featured')}</span>}
                {game.hidden && <span className="rounded-full bg-rose-500/15 px-2 py-1 text-rose-500">{text('مخفية', 'Hidden')}</span>}
              </div>
              <HeroPlacementBadges isArabic={isArabic} catalog="mobile_official" slug={game.slug} hidden={game.hidden === true} placements={heroPlacements} />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {canModifyEntry(entry) && <>
                <button type="button" onClick={() => editEntry(entry)} className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold"><Edit3 aria-hidden="true" className="h-3.5 w-3.5" />{text('تعديل', 'Edit')}</button>
                <button type="button" onClick={() => void persistFlags(entry, { hidden: !game.hidden })} aria-label={`${game.hidden ? text('إظهار', 'Show') : text('إخفاء', 'Hide')} ${game.title}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold">{game.hidden ? <Eye aria-hidden="true" className="h-3.5 w-3.5" /> : <EyeOff aria-hidden="true" className="h-3.5 w-3.5" />}{game.hidden ? text('إظهار', 'Show') : text('إخفاء', 'Hide')}</button>
                <button type="button" onClick={() => void persistFlags(entry, { featured: !game.featured })} aria-label={`${game.featured ? text('إزالة التمييز', 'Unfeature') : text('تمييز', 'Feature')} ${game.title}`} className={`inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold ${game.featured ? 'border-amber-500/30 bg-amber-500/10 text-amber-500' : ''}`}><Star aria-hidden="true" className={`h-3.5 w-3.5 ${game.featured ? 'fill-current' : ''}`} />{game.featured ? text('إزالة التمييز', 'Unfeature') : text('تمييز', 'Feature')}</button>
              </>}
            </div>
            {entry.managed && canDelete && <button type="button" onClick={() => void removeEntry(entry)} className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-rose-500 hover:bg-rose-500/10"><Trash2 aria-hidden="true" className="h-3.5 w-3.5" />{text('إزالة', 'Delete')}</button>}
          </div>
        </article>;
      })}
    </div>}
    {!loading && visibleEntries.length === 0 && <p className="rounded-xl border border-[var(--border-hairline)] p-5 text-sm text-[var(--text-secondary)] lg:col-start-1 lg:row-start-3">{text('لا توجد ألعاب تطابق البحث أو عوامل التصفية.', 'No games match this search or filters.')}</p>}
    {!loading && pageCount > 1 && <div className="lg:col-start-1 lg:row-start-4"><ResponsivePagination page={currentPage} pageCount={pageCount} isArabic={isArabic} label={text('صفحات إدارة الهاتف', 'Mobile admin pages')} onPageChange={setPage} /></div>}
    <div hidden aria-hidden="true">
    <header className="flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center"><div className="min-w-0"><h2 className="font-display text-xl font-bold">{text('إدارة ألعاب الهاتف', 'Mobile Games Manager')}</h2><p className="mt-1 break-words text-xs text-[var(--text-secondary)]">{text('تُحفظ إضافات الهاتف في managed_games مع فصلها عن الويب وPC.', 'Mobile records use managed_games and remain isolated from Web and PC catalogs.')}</p></div><button type="button" onClick={() => { resetForm(); window.scrollTo({ top: 0, behavior: getMobileScrollBehavior(window.matchMedia('(prefers-reduced-motion: reduce)').matches) }); }} disabled={!canAdd} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-xs font-bold text-[var(--on-accent)] disabled:opacity-40"><Plus aria-hidden="true" className="h-4 w-4" />{text('إضافة لعبة هاتف', 'Add Mobile Game')}</button></header>
    <form onSubmit={(event) => void save(event)} onPaste={formImagePaste.handleFormPaste} className="mobile-admin-form space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3"><h3 className="font-display text-base font-bold">{editingSlug ? text('تعديل لعبة الهاتف', 'Edit Mobile Game') : text('إضافة لعبة هاتف', 'Add Mobile Game')}</h3>{editingSlug && <button type="button" onClick={resetForm} className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-[var(--text-secondary)]"><X className="h-4 w-4" />{text('إلغاء التعديل', 'Cancel edit')}</button>}</div>
      <div className="grid gap-3 sm:grid-cols-2"><label className="block text-xs font-semibold">{text('الاسم الرسمي بالإنجليزية', 'Official English title')}<input dir="ltr" value={title} onChange={(event) => { setTitle(event.target.value); if (!slugTouched) setSlug(slugify(event.target.value)); }} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-left text-base sm:text-sm" required /></label><label className="block text-xs font-semibold">Slug<input dir="ltr" value={slug} onChange={(event) => { setSlug(event.target.value); setSlugTouched(true); }} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-left text-base sm:text-sm" required /></label></div>
      {slug && entries.some((entry) => entry.game.slug === slugify(slug) && entry.game.slug !== editingSlug) && <p className="text-xs font-semibold text-amber-500">{text('الرابط المختصر مستخدم؛ اختر اسماً آخر أو عدّل الموجود.', 'This slug already exists; choose another or edit the existing game.')}</p>}
      <div className="grid gap-3 sm:grid-cols-2"><label className="block text-xs font-semibold">{text('المطور / الاستوديو', 'Developer / Studio')}<input dir="auto" value={form.developer} onChange={(event) => setForm((value) => ({ ...value, developer: event.target.value }))} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-base sm:text-sm" required /></label><label className="block text-xs font-semibold">{text('وضع اللعبة', 'Game mode')}<select value={form.mode} onChange={(event) => setForm((value) => ({ ...value, mode: event.target.value as MobileGameMode }))} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-base sm:text-sm">{MODES.map((value) => <option key={value} value={value}>{value === 'store' ? text('متجر رسمي', 'Official store') : value === 'mobile_web' ? text('متصفح الهاتف', 'Mobile web') : text('مزيج', 'Hybrid')}</option>)}</select></label></div>
      <fieldset><legend className="mb-2 text-xs font-semibold">{text('المنصات', 'Platforms')}</legend><div className="grid gap-2 sm:grid-cols-2">{PLATFORMS.map((platform) => <label key={platform} className="inline-flex min-h-11 items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs"><input type="checkbox" checked={form.platforms.includes(platform)} onChange={(event) => setForm((value) => ({ ...value, platforms: event.target.checked ? [...new Set([...value.platforms, platform])] : value.platforms.filter((item) => item !== platform) }))} />{platform === 'mobile_web' ? text('متصفح الهاتف', 'Mobile web') : platform === 'ios' ? 'iOS (iPhone/iPad)' : 'Android'}</label>)}</div></fieldset>
      <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold">Google Play URL<input dir="ltr" value={form.googlePlay} onChange={(event) => setForm((value) => ({ ...value, googlePlay: event.target.value }))} placeholder="https://play.google.com/store/apps/details?id=..." className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-left text-base sm:text-sm" /></label><label className="text-xs font-semibold">App Store URL<input dir="ltr" value={form.appStore} onChange={(event) => setForm((value) => ({ ...value, appStore: event.target.value }))} placeholder="https://apps.apple.com/.../id..." className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-left text-base sm:text-sm" /></label><label className="text-xs font-semibold">{text('رابط اللعب المباشر من الهاتف', 'Mobile web play URL')}<input dir="ltr" value={form.webPlay} onChange={(event) => setForm((value) => ({ ...value, webPlay: event.target.value }))} placeholder="https://official-game-domain.example" className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-left text-base sm:text-sm" /></label><label className="text-xs font-semibold">{text('الموقع الرسمي (اختياري)', 'Official website (optional)')}<input dir="ltr" value={form.officialSite} onChange={(event) => setForm((value) => ({ ...value, officialSite: event.target.value }))} placeholder="https://official-publisher.example" className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-left text-base sm:text-sm" /></label></div>
      <div className="grid gap-3 sm:grid-cols-4"><label className="text-xs font-semibold">{text('التصنيف', 'Category')}<select value={normalizeUnifiedCategory(form.genre)} onChange={(event) => setForm((value) => ({ ...value, genre: toMobileLegacyGenre(event.target.value as ReturnType<typeof normalizeUnifiedCategory>) as MobileGameGenre }))} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2 text-base sm:text-sm">{UNIFIED_CATEGORIES.map(({ key }) => <option key={key} value={key}>{getUnifiedCategoryLabel(key, isArabic ? 'ar' : 'en')}</option>)}</select></label><label className="text-xs font-semibold">{text('الاتجاه', 'Orientation')}<select value={form.orientation} onChange={(event) => setForm((value) => ({ ...value, orientation: event.target.value as MobileOrientation }))} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2 text-base sm:text-sm">{ORIENTATIONS.map((value) => <option key={value} value={value}>{value === 'portrait' ? text('عمودي', 'Portrait') : value === 'landscape' ? text('أفقي', 'Landscape') : text('كلاهما', 'Both')}</option>)}</select></label><label className="text-xs font-semibold">{text('السعر', 'Pricing')}<select value={form.pricing} onChange={(event) => setForm((value) => ({ ...value, pricing: event.target.value as MobilePricing }))} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2 text-base sm:text-sm">{PRICING.map((value) => <option key={value} value={value}>{value === 'free' ? text('مجانية', 'Free') : value === 'freemium' ? text('مجانية مع مشتريات', 'Freemium') : text('مدفوعة', 'Paid')}</option>)}</select></label><label className="text-xs font-semibold">{text('الحجم', 'Size label')}<input dir="ltr" value={form.sizeLabel} onChange={(event) => setForm((value) => ({ ...value, sizeLabel: event.target.value }))} placeholder="~1.8 GB / Instant Web" className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2 text-left text-base sm:text-sm" required /></label></div>
      <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold">{text('الوصف بالعربية', 'Arabic summary')}<textarea dir="rtl" value={summaryAr} onChange={(event) => setSummaryAr(event.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-base sm:text-sm" required /></label><label className="text-xs font-semibold">{text('الوصف بالإنجليزية', 'English summary')}<textarea dir="ltr" value={summaryEn} onChange={(event) => setSummaryEn(event.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-left text-base sm:text-sm" required /></label></div>
      <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_150px]"><AdminCoverImageField value={coverUrl} onChange={(value) => { setCoverUrl(value); setCoverCompression(null); setCoverUploadError(null); }} onUpload={uploadCover} isArabic={isArabic} uploading={coverUploading} error={coverUploadError} compression={coverCompression} onFocusTarget={() => formImagePaste.selectTarget('cover')} /><label className="text-xs font-semibold">{text('التقييم من 5', 'Rating / 5')}<input type="number" min="1" max="5" step="0.1" value={rating} onChange={(event) => setRating(Number(event.target.value))} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm" /></label></div>
      <ImagePasteTargetSwitcher target={formImagePaste.target} isArabic={isArabic} onChange={formImagePaste.selectTarget} />
      <PasteImageZone
        purpose="screenshot"
        isArabic={isArabic}
        multiple
        count={screenshots.length}
        maxFiles={MAX_GAME_SCREENSHOTS}
        uploading={screenshotsUploading}
        onFiles={uploadScreenshots}
        onFocusTarget={() => formImagePaste.selectTarget('screenshot')}
        onLimitExceeded={(overflow) => showToast(text(`تجاوزت الحد الأقصى؛ لم تُضف ${overflow} صورة.`, `The screenshot limit was exceeded; ${overflow} image${overflow === 1 ? '' : 's'} were not added.`), 'error')}
      />
      {screenshotCompression && <p className="text-xs font-semibold text-[var(--accent)]">{text('الحجم بعد الضغط', 'Compressed')}: <bdi dir="ltr" className="inline-block text-left tabular-nums">{formatCompressionStats(screenshotCompression.originalSize, screenshotCompression.compressedSize)}</bdi></p>}
      {screenshots.length > 0 && <div className="flex gap-2 overflow-x-auto py-1" aria-label={text('معاينة لقطات الشاشة', 'Screenshot previews')}>
        {screenshots.map((url, index) => <div key={`${url}-${index}`} className="group relative h-14 w-20 shrink-0">
          {isSafeAdminCoverUrl(url) ? <img src={url} alt={text(`لقطة شاشة ${index + 1}`, `Screenshot ${index + 1}`)} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-full w-full rounded-md object-cover" /> : <div className="h-full w-full rounded-md bg-[var(--surface-container-high)]" />}
          <button type="button" aria-label={text('إزالة لقطة الشاشة', 'Remove screenshot')} title={text('إزالة لقطة الشاشة', 'Remove screenshot')} onClick={() => setScreenshots((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="absolute -right-2 -top-2 flex min-h-11 min-w-11 items-center justify-center rounded-full bg-black/85 text-lg leading-none text-white shadow-sm">×</button>
        </div>)}
      </div>}
      <div className="grid gap-2 sm:grid-cols-2">{formToggles.map(({ key, checked, label }) => <label key={key} className="inline-flex min-h-11 items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-xs"><input type="checkbox" checked={checked} onChange={(event) => { const value = event.target.checked; if (key === 'featured') setFeatured(value); else if (key === 'hidden') setHidden(value); else setForm((current) => ({ ...current, [key]: value })); }} />{label}</label>)}</div>
      {formError && <p role="alert" className="rounded-lg border border-rose-500/25 bg-rose-500/5 p-3 text-xs text-rose-500">{formError}</p>}
      <div className="grid gap-2 sm:flex sm:flex-wrap"><button type="submit" disabled={saving || coverUploading || screenshotsUploading || (editingSlug ? !canModifyEntry(entries.find((entry) => entry.game.slug === editingSlug) ?? { game: {} as MobileGame, managed: null, source: 'builtin' }) : !canAdd)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-xs font-bold text-[var(--on-accent)] disabled:opacity-50"><Check className="h-4 w-4" />{saving ? text('جارٍ الحفظ...', 'Saving...') : text('حفظ', 'Save')}</button>{editingSlug && <button type="button" onClick={resetForm} className="min-h-11 rounded-lg border border-[var(--border-hairline)] px-4 py-2.5 text-xs font-semibold">{text('إلغاء التعديل', 'Cancel edit')}</button>}</div>
    </form>
    <section className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4"><label className="flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3"><Search className="h-4 w-4 text-[var(--text-secondary)]" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={text('ابحث بالاسم أو الرابط أو المطور...', 'Search title, slug, or developer...')} className="min-w-0 w-full bg-transparent text-base outline-none sm:text-sm" /></label><div className="scrollbar-none flex snap-x gap-2 overflow-x-auto">{filters.map(([id, ar, en]) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} className={`min-h-11 min-w-max shrink-0 snap-start rounded-full border px-3 py-1.5 text-xs font-semibold ${filter === id ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'}`}>{text(ar, en)}</button>)}</div><p className="text-xs text-[var(--text-secondary)]">{text(`${visibleEntries.length.toLocaleString('ar')} لعبة · صفحة ${currentPage} من ${pageCount}`, `${visibleEntries.length.toLocaleString()} games · page ${currentPage} of ${pageCount}`)}</p></section>
    {loading ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }, (_, index) => <div key={index} className="pf-skeleton h-32 rounded-xl" />)}</div> : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{currentEntries.map((entry) => <article key={entry.game.slug} className="flex gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-3"><img src={entry.game.coverUrl} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-20 w-28 rounded-lg bg-[var(--surface-container-high)] object-cover" /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-1"><span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[9px] font-bold text-[var(--accent)]">{entry.source === 'database' ? text('قاعدة البيانات', 'DB') : text('مدمجة', 'Built-in')}</span><span className="rounded-full border border-[var(--border-hairline)] px-2 py-0.5 text-[9px]">{entry.game.platforms.map((platform) => platform === 'mobile_web' ? 'Web' : platform).join(' · ')}</span></div><h3 className="mt-1 truncate text-sm font-bold">{entry.game.title}</h3><p className="truncate text-[10px] text-[var(--text-secondary)]">{entry.game.developer} · /{entry.game.slug}</p><div className="mt-2 flex flex-wrap gap-1">{canModifyEntry(entry) && <><button type="button" onClick={() => editEntry(entry)} title={text('تعديل', 'Edit')} className="rounded-md border border-[var(--border-hairline)] p-1.5 text-[var(--accent)]"><Edit3 className="h-3.5 w-3.5" /></button><button type="button" onClick={() => void persistFlags(entry, { hidden: !entry.game.hidden })} title={entry.game.hidden ? text('إظهار', 'Unhide') : text('إخفاء', 'Hide')} className="rounded-md border border-[var(--border-hairline)] p-1.5">{entry.game.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}</button><button type="button" onClick={() => void persistFlags(entry, { featured: !entry.game.featured })} title={entry.game.featured ? text('إزالة التمييز', 'Unfeature') : text('تمييز', 'Feature')} className={`rounded-md border border-[var(--border-hairline)] p-1.5 ${entry.game.featured ? 'text-amber-500' : ''}`}><Star className="h-3.5 w-3.5" /></button></>}{canDelete && entry.managed && <button type="button" onClick={() => void removeEntry(entry)} title={text('حذف من قاعدة البيانات', 'Delete DB record')} className="rounded-md border border-[var(--border-hairline)] p-1.5 text-rose-500"><Trash2 className="h-3.5 w-3.5" /></button>}</div></div></article>)}</div>}
    {!loading && pageCount > 1 && <ResponsivePagination page={currentPage} pageCount={pageCount} isArabic={isArabic} label={text('صفحات إدارة الهاتف', 'Mobile admin pages')} onPageChange={setPage} />}
    </div>
  </section>;
};