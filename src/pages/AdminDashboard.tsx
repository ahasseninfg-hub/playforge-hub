import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  Gamepad2,
  Loader2,
  Save,
  Search,
  Settings,
  Shield,
  Star,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import { useSiteSettings } from '../contexts/SiteSettingsContext';
import { dataProvider } from '../services/dataProvider';
import { isMissingGameCover } from '../utils/gameCover';
import type {
  AdminCatalogGame,
  ManagedGame,
  ManagedGameCatalog,
  PcVaultSystemRequirements,
  SiteSetting,
} from '../types';

type AdminTab = 'games' | 'settings' | 'ownership';
type CatalogFilter = 'all' | ManagedGameCatalog;
type GameStatusFilter = 'all' | 'featured' | 'hidden' | 'custom-db';
type CoverFilter = 'all' | 'missing';
type CompressionStats = { originalSize: number; compressedSize: number; savingsPercent: number };

function emptyGame(): ManagedGame {
  return {
    catalog: 'web_arcade',
    slug: '',
    title_en: '',
    title_ar: '',
    summary_en: '',
    summary_ar: '',
    genre: 'Arcade',
    tags: [],
    screenshots: [],
    rating: 4.5,
    play_url: '',
    download_url: '',
    cover_url: '',
    featured_hero: false,
    hidden: false,
    allow_iframe: false,
    primary_url: '',
    secondary_url: '',
    minimum_requirements: { os: '', cpu: '', ram: '', gpu: '', storage: '' },
    payload: {},
  };
}

function readableSize(bytes: number): string {
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(2)} MB`
    : `${Math.round(bytes / 1024)} KB`;
}

export const AdminDashboard: React.FC = () => {
  const { user, loading: authLoading } = useAuth();
  const { updateSettings: updateGlobalSettings } = useSiteSettings();
  const { lang } = useLanguage();
  const { showToast } = useToast();
  const isArabic = lang === 'ar';
  const txt = (ar: string, en: string) => (isArabic ? ar : en);
  const [authorized, setAuthorized] = useState(false);
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState<AdminTab>('games');
  const [games, setGames] = useState<AdminCatalogGame[]>([]);
  const [gameSearch, setGameSearch] = useState('');
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>('all');
  const [statusFilter, setStatusFilter] = useState<GameStatusFilter>('all');
  const [coverFilter, setCoverFilter] = useState<CoverFilter>('all');
  const [admins, setAdmins] = useState<Array<{ email: string; created_at: string }>>([]);
  const [currentEmail, setCurrentEmail] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [settings, setSettings] = useState({
    hero_announcement: '',
    maintenance_banner: '',
    hero_autoplay_ms: '4000',
    pc_vault_enabled: 'true',
  });
  const [form, setForm] = useState<ManagedGame>(emptyGame());
  const [editingEntry, setEditingEntry] = useState<AdminCatalogGame | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingScreenshots, setUploadingScreenshots] = useState(false);
  const [compression, setCompression] = useState<CompressionStats | null>(null);
  const [coverUploadError, setCoverUploadError] = useState<string | null>(null);
  const [iframePreviewOpen, setIframePreviewOpen] = useState(false);
  const editorRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    setChecking(true);
    if (!user) {
      setAuthorized(false);
      setChecking(false);
      return;
    }
    dataProvider
      .isAdmin()
      .then((result) => {
        if (active) setAuthorized(result);
      })
      .catch(() => {
        if (active) setAuthorized(false);
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [authLoading, user]);

  useEffect(() => {
    if (!authorized) return;
    let active = true;
    Promise.all([
      dataProvider.listCatalogGamesForAdmin(),
      dataProvider.listAdminUsers(),
      dataProvider.listSiteSettings(),
      dataProvider.getCurrentAdminEmail(),
    ])
      .then(([managed, adminUsers, rows, email]) => {
        if (!active) return;
        setGames(managed);
        setAdmins(adminUsers);
        setCurrentEmail(email ?? '');
        setSettings((current) => ({
          ...current,
          ...Object.fromEntries(rows.map((row) => [row.key, row.value])),
        }));
      })
      .catch((error: unknown) => {
        showToast(error instanceof Error ? error.message : 'Could not load admin data.', 'error');
      });
    return () => {
      active = false;
    };
  }, [authorized, showToast]);

  const pageTitle = useMemo(
    () => txt('لوحة إدارة PlayForge', 'PlayForge Administration'),
    [isArabic]
  );

  const filteredGames = useMemo(() => {
    const query = gameSearch.trim().toLocaleLowerCase();
    return games.filter(({ game, source, isBuiltin }) => {
      if (catalogFilter !== 'all' && game.catalog !== catalogFilter) return false;
      if (statusFilter === 'featured' && !game.featured_hero) return false;
      if (statusFilter === 'hidden' && !game.hidden) return false;
      if (statusFilter === 'custom-db' && (source !== 'db' || isBuiltin)) return false;
      if (coverFilter === 'missing' && !isMissingGameCover(game.cover_url)) return false;
      if (!query) return true;
      return [game.title_en, game.title_ar, game.slug, game.genre]
        .some((value) => value.toLocaleLowerCase().includes(query));
    });
  }, [catalogFilter, coverFilter, gameSearch, games, statusFilter]);

  const missingCoverCount = useMemo(
    () =>
      games.filter(
        ({ game }) =>
          (catalogFilter === 'all' || game.catalog === catalogFilter) &&
          isMissingGameCover(game.cover_url)
      ).length,
    [catalogFilter, games]
  );

  const iframeTestUrl = useMemo(() => {
    try {
      const url = new URL(form.play_url);
      return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : '';
    } catch {
      return '';
    }
  }, [form.play_url]);

  if (authLoading || checking) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center" role="status">
        <Loader2 className="h-7 w-7 animate-spin text-[var(--accent)]" />
      </div>
    );
  }
  if (!authorized) return <Navigate to="/" replace />;

  const updateForm = <K extends keyof ManagedGame>(key: K, value: ManagedGame[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const updateMinimumRequirement = (key: keyof PcVaultSystemRequirements, value: string) =>
    setForm((current) => ({
      ...current,
      minimum_requirements: { ...current.minimum_requirements, [key]: value },
    }));

  const refreshGames = async () => {
    setGames(await dataProvider.listCatalogGamesForAdmin());
  };

  const editGame = (entry: AdminCatalogGame) => {
    setForm({
      ...entry.game,
      tags: [...entry.game.tags],
      minimum_requirements: {
        os: entry.game.minimum_requirements?.os ?? '',
        cpu: entry.game.minimum_requirements?.cpu ?? '',
        ram: entry.game.minimum_requirements?.ram ?? '',
        gpu: entry.game.minimum_requirements?.gpu ?? '',
        storage: entry.game.minimum_requirements?.storage ?? '',
      },
    });
    setEditingEntry(entry);
    setCompression(null);
    setCoverUploadError(null);
    setIframePreviewOpen(false);
    window.setTimeout(
      () => editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
      0
    );
  };

  const resetForm = () => {
    setForm(emptyGame());
    setEditingEntry(null);
    setCompression(null);
    setCoverUploadError(null);
    setIframePreviewOpen(false);
  };

  const saveGame = async (event: React.FormEvent) => {
    event.preventDefault();
    if (uploading || uploadingScreenshots) return;
    setSaving(true);
    try {
      await dataProvider.saveManagedGame(form);
      await refreshGames();
      resetForm();
      showToast(txt('تم حفظ اللعبة.', 'Game saved.'), 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not save this game.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const uploadCover = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    setCoverUploadError(null);
    try {
      const result = await dataProvider.uploadAdminGameAsset(file);
      updateForm('cover_url', result.url);
      setCompression(result.compression);
      showToast(txt('تم ضغط الغلاف ورفعه.', 'Cover compressed and uploaded.'), 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Cover upload failed.';
      setCoverUploadError(message);
      showToast(message, 'error');
    } finally {
      setUploading(false);
    }
  };

  const uploadScreenshots = async (files: FileList | null) => {
    if (!files?.length) return;
    const selectedFiles = Array.from(files);
    setUploadingScreenshots(true);
    try {
      const results = await Promise.allSettled(
        selectedFiles.map((file) => dataProvider.uploadAdminGameAsset(file))
      );
      const uploaded: Array<Awaited<ReturnType<typeof dataProvider.uploadAdminGameAsset>>> = [];
      let firstError: string | null = null;
      for (const result of results) {
        if (result.status === 'fulfilled') {
          uploaded.push(result.value);
        } else if (firstError === null) {
          firstError =
            result.reason instanceof Error ? result.reason.message : String(result.reason);
        }
      }

      if (uploaded.length > 0) {
        setForm((current) => ({
          ...current,
          screenshots: [...(current.screenshots ?? []), ...uploaded.map((result) => result.url)],
        }));
        setCompression(uploaded[0].compression);
      }

      const failedCount = results.length - uploaded.length;
      if (failedCount > 0) {
        showToast(
          txt(
            `فشل رفع ${failedCount} من لقطات الشاشة.${firstError ? ` ${firstError}` : ''}`,
            `Failed to upload ${failedCount} screenshot${failedCount === 1 ? '' : 's'}.${firstError ? ` ${firstError}` : ''}`
          ),
          'error'
        );
      } else {
        showToast(txt('تم ضغط الصور ورفعها.', 'Screenshots compressed and uploaded.'), 'success');
      }
    } catch (error) {
      showToast(
        txt(
          `فشل رفع لقطات الشاشة: ${error instanceof Error ? error.message : 'خطأ غير معروف.'}`,
          `Screenshot upload failed: ${error instanceof Error ? error.message : 'Unknown error.'}`
        ),
        'error'
      );
    } finally {
      setUploadingScreenshots(false);
    }
  };

  const deleteGame = async (entry: AdminCatalogGame) => {
    const { game, isBuiltin } = entry;
    const message = isBuiltin
      ? game.hidden
        ? txt(`استعادة اللعبة ${game.title_en} إلى الكتالوج؟`, `Restore ${game.title_en} to the catalog?`)
        : txt(`إخفاء اللعبة ${game.title_en} عن الزوار؟`, `Hide ${game.title_en} from visitors?`)
      : txt(`حذف اللعبة ${game.title_en} نهائياً؟`, `Permanently delete ${game.title_en}?`);
    if (!window.confirm(message)) return;
    try {
      if (isBuiltin) {
        await dataProvider.saveManagedGame({ ...game, hidden: !game.hidden });
        await refreshGames();
        showToast(
          game.hidden ? txt('تمت استعادة اللعبة.', 'Game restored.') : txt('تم إخفاء اللعبة.', 'Game hidden.'),
          'success'
        );
      } else {
        const result = await dataProvider.deleteManagedGame(game);
        await refreshGames();
        if (editingEntry?.game.id === game.id) resetForm();
        showToast(
          result.cleanupError
            ? txt(`حُذفت اللعبة لكن تعذر تنظيف صورة: ${result.cleanupError}`, `Game deleted, but image cleanup failed: ${result.cleanupError}`)
            : txt('تم حذف اللعبة وصورها غير المستخدمة.', 'Game and unused uploaded images deleted.'),
          result.cleanupError ? 'error' : 'success'
        );
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Delete failed.', 'error');
    }
  };

  const toggleGameVisibility = async (entry: AdminCatalogGame) => {
    try {
      await dataProvider.saveManagedGame({ ...entry.game, hidden: !entry.game.hidden });
      await refreshGames();
      showToast(
        entry.game.hidden ? txt('تم إظهار اللعبة.', 'Game is visible.') : txt('تم إخفاء اللعبة.', 'Game hidden.'),
        'success'
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not change game visibility.', 'error');
    }
  };

  const toggleGameFeatured = async (entry: AdminCatalogGame) => {
    try {
      await dataProvider.saveManagedGame({
        ...entry.game,
        featured_hero: !entry.game.featured_hero,
      });
      await refreshGames();
      showToast(
        entry.game.featured_hero
          ? txt('أزيل تمييز Hero.', 'Hero feature removed.')
          : txt('تم تمييز اللعبة في Hero.', 'Game featured in Hero.'),
        'success'
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not update Hero status.', 'error');
    }
  };

  const saveSettings = async (event: React.FormEvent) => {
    event.preventDefault();
    const interval = Math.min(15000, Math.max(1000, Number(settings.hero_autoplay_ms) || 4000));
    const rows: SiteSetting[] = Object.entries({
      ...settings,
      hero_autoplay_ms: String(interval),
    }).map(([key, value]) => ({ key, value }));
    try {
      await dataProvider.saveSiteSettings(rows);
      updateGlobalSettings(rows);
      setSettings((current) => ({ ...current, hero_autoplay_ms: String(interval) }));
      showToast(txt('تم حفظ إعدادات الموقع.', 'Site settings saved.'), 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not save site settings.', 'error');
    }
  };

  const addAdmin = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      await dataProvider.addAdminUser(newAdminEmail);
      setAdmins(await dataProvider.listAdminUsers());
      setNewAdminEmail('');
      showToast(txt('تمت إضافة مسؤول.', 'Administrator added.'), 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not add administrator.', 'error');
    }
  };

  const removeAdmin = async (email: string) => {
    if (!window.confirm(txt(`إزالة صلاحية ${email}؟`, `Remove admin access for ${email}?`))) return;
    try {
      await dataProvider.removeAdminUser(email);
      setAdmins(await dataProvider.listAdminUsers());
      showToast(txt('تم تحديث قائمة المسؤولين.', 'Administrator list updated.'), 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not remove administrator.', 'error');
    }
  };

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'games', label: txt('الألعاب', 'Games'), icon: <Gamepad2 className="h-4 w-4" /> },
    { id: 'settings', label: txt('إعدادات الموقع', 'Site settings'), icon: <Settings className="h-4 w-4" /> },
    { id: 'ownership', label: txt('الملكية والمسؤولون', 'Ownership & admins'), icon: <Users className="h-4 w-4" /> },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6" dir={isArabic ? 'rtl' : 'ltr'}>
      <header className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
          <Shield className="h-5 w-5" />
        </span>
        <div>
          <h1 className="font-display text-2xl font-bold">{pageTitle}</h1>
          <p className="text-sm text-[var(--text-secondary)]">{currentEmail}</p>
        </div>
      </header>

      <nav className="flex flex-wrap gap-2 border-b border-[var(--border-hairline)] pb-3" aria-label={pageTitle}>
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold ${
              tab === item.id
                ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                : 'bg-[var(--surface-container)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {item.icon}{item.label}
          </button>
        ))}
      </nav>

      {tab === 'games' && (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(300px,.9fr)]">
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold">{txt('كتالوج الألعاب الكامل', 'Unified game catalog')}</h2>
              <span className="text-xs text-[var(--text-secondary)]">{filteredGames.length} / {games.length}</span>
            </div>
            <label className="relative block">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                type="search"
                value={gameSearch}
                onChange={(event) => setGameSearch(event.target.value)}
                placeholder={txt('ابحث بالاسم أو الرابط أو النوع...', 'Search title, slug, or genre...')}
                aria-label={txt('البحث في جميع الألعاب', 'Search all games')}
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] py-2.5 pe-3 ps-10 text-sm"
              />
            </label>
            <div className="flex flex-wrap gap-2" aria-label={txt('تصفية حسب القسم', 'Filter by catalog')}>
              {([
                ['all', txt('الكل', 'All')],
                ['web_arcade', 'Web Arcade'],
                ['pc_vault', 'PC Vault'],
              ] as Array<[CatalogFilter, string]>).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={catalogFilter === value}
                  onClick={() => setCatalogFilter(value)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${catalogFilter === value ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'bg-[var(--surface-container-high)] text-[var(--text-secondary)]'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2" aria-label={txt('تصفية حسب الحالة', 'Filter by status')}>
              {([
                ['all', txt('الكل', 'All')],
                ['featured', txt('مميزة في Hero', 'Featured Hero')],
                ['hidden', txt('مخفية', 'Hidden')],
                ['custom-db', txt('ألعاب قاعدة البيانات', 'Custom DB')],
              ] as Array<[GameStatusFilter, string]>).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={statusFilter === value}
                  onClick={() => setStatusFilter(value)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${statusFilter === value ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'bg-[var(--surface-container-high)] text-[var(--text-secondary)]'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div
              className="flex flex-wrap gap-2"
              aria-label={txt('تصفية حسب صورة الغلاف', 'Filter by cover image')}
            >
              {([
                ['all', txt('كل الأغلفة', 'All covers')],
                ['missing', `${txt('بدون صورة', 'Missing Cover Image')} (${missingCoverCount})`],
              ] as Array<[CoverFilter, string]>).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={coverFilter === value}
                  onClick={() => setCoverFilter(value)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${coverFilter === value ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'bg-[var(--surface-container-high)] text-[var(--text-secondary)]'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {filteredGames.length === 0 && (
              <p className="rounded-xl border border-[var(--border-hairline)] p-5 text-sm text-[var(--text-secondary)]">
                {txt('لا توجد ألعاب تطابق البحث أو عوامل التصفية.', 'No games match this search or filters.')}
              </p>
            )}
            {filteredGames.map((entry) => {
              const { game } = entry;
              return (
                <article key={`${game.catalog}:${game.slug}`} className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-3">
                  <div className="flex min-w-0 items-center gap-3">
                    {game.cover_url ? (
                      <img src={game.cover_url} alt="" className="h-14 w-20 shrink-0 rounded-md bg-[var(--surface-container-high)] object-cover" loading="lazy" referrerPolicy="no-referrer" />
                    ) : (
                      <div className="flex h-14 w-20 shrink-0 items-center justify-center rounded-md bg-[var(--surface-container-high)] text-[var(--text-secondary)]"><Gamepad2 className="h-5 w-5" /></div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold" dir="ltr">{game.title_en}</p>
                      <p className="truncate text-xs text-[var(--text-secondary)]">{game.title_ar} · {game.slug}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
                    <span className="rounded-full bg-[var(--surface-container-high)] px-2 py-1">{game.catalog === 'web_arcade' ? 'Web Arcade' : 'PC Vault'}</span>
                    <span className={`rounded-full px-2 py-1 ${entry.source === 'db' ? 'bg-violet-500/15 text-violet-500' : 'bg-slate-500/15 text-[var(--text-secondary)]'}`}>
                      {entry.source === 'db' ? 'DB' : txt('مدمجة', 'Built-in')}
                    </span>
                    {game.featured_hero && <span className="rounded-full bg-amber-500/15 px-2 py-1 text-amber-500">{txt('Hero', 'Hero')}</span>}
                    {game.hidden && <span className="rounded-full bg-rose-500/15 px-2 py-1 text-rose-500">{txt('مخفية', 'Hidden')}</span>}
                    {!entry.isBuiltin && <span className="rounded-full bg-sky-500/15 px-2 py-1 text-sky-500">{txt('مخصصة', 'Custom')}</span>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => editGame(entry)} className="rounded-md border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold">{txt('تعديل', 'Edit')}</button>
                    <button type="button" onClick={() => void toggleGameVisibility(entry)} aria-label={`${game.hidden ? txt('إظهار', 'Show') : txt('إخفاء', 'Hide')} ${game.title_en}`} className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold">
                      {game.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      {game.hidden ? txt('إظهار', 'Show') : txt('إخفاء', 'Hide')}
                    </button>
                    <button type="button" onClick={() => void toggleGameFeatured(entry)} aria-label={`${game.featured_hero ? txt('إزالة تمييز Hero', 'Unfeature') : txt('تمييز Hero', 'Feature in Hero')} ${game.title_en}`} className={`inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold ${game.featured_hero ? 'text-amber-500' : ''}`}>
                      <Star className={`h-3.5 w-3.5 ${game.featured_hero ? 'fill-current' : ''}`} />
                      {game.featured_hero ? txt('إزالة Hero', 'Unfeature') : txt('تمييز Hero', 'Feature')}
                    </button>
                    <button type="button" onClick={() => void deleteGame(entry)} className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-rose-500 hover:bg-rose-500/10">
                      <Trash2 className="h-3.5 w-3.5" />
                      {entry.isBuiltin
                        ? game.hidden ? txt('استعادة', 'Restore') : txt('إزالة', 'Remove')
                        : txt('حذف', 'Delete')}
                    </button>
                  </div>
                </article>
              );
            })}
          </section>

          <form ref={editorRef} onSubmit={saveGame} className="scroll-mt-6 self-start space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">
                {editingEntry ? txt('تعديل اللعبة', 'Edit game') : txt('إضافة لعبة', 'Add a game')}
              </h2>
              {editingEntry && <button type="button" onClick={resetForm} className="text-xs text-[var(--accent)]">{txt('إلغاء التعديل', 'Cancel edit')}</button>}
            </div>
            {editingEntry && (
              <p className="rounded-lg border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-3 py-2 text-sm font-semibold">
                {txt('تعديل اللعبة:', 'Editing:')} <bdi dir="ltr">{editingEntry.game.title_en}</bdi>
              </p>
            )}
            <label className="block text-xs font-semibold">
              {txt('القسم', 'Catalog')}
              <select value={form.catalog} disabled={editingEntry?.isBuiltin} onChange={(event) => updateForm('catalog', event.target.value as ManagedGameCatalog)} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-sm disabled:opacity-60">
                <option value="web_arcade">Web Arcade</option><option value="pc_vault">PC Vault</option>
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold">Title (English)<input required value={form.title_en} onChange={(event) => updateForm('title_en', event.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-sm" /></label>
              <label className="block text-xs font-semibold">العنوان بالعربية<input required value={form.title_ar} onChange={(event) => updateForm('title_ar', event.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-sm" /></label>
              <label className="block text-xs font-semibold">Slug<input required value={form.slug} onChange={(event) => updateForm('slug', event.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-sm" /></label>
              <label className="block text-xs font-semibold">{txt('التصنيف', 'Genre')}<input value={form.genre} onChange={(event) => updateForm('genre', event.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-sm" /></label>
            </div>
            <label className="block text-xs font-semibold">Description (English)<textarea rows={2} value={form.summary_en} onChange={(event) => updateForm('summary_en', event.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-sm" /></label>
            <label className="block text-xs font-semibold">الوصف بالعربية<textarea rows={2} value={form.summary_ar} onChange={(event) => updateForm('summary_ar', event.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-sm" /></label>
            {form.catalog === 'web_arcade' ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold">{txt('رابط اللعب', 'Play URL')}<input type="url" value={form.play_url} onChange={(event) => {
                  setIframePreviewOpen(false);
                  updateForm('play_url', event.target.value);
                }} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-sm" /></label>
                <label className="block text-xs font-semibold">{txt('رابط التحميل', 'Download URL')}<input type="url" value={form.download_url} onChange={(event) => updateForm('download_url', event.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-sm" /></label>
              </div>
            ) : (
              <section className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
                <h3 className="text-sm font-bold">{txt('روابط المتجر أو التنزيل الرسمي', 'Authorized store or official download links')}</h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  {txt('استخدم روابط المتاجر المعتمدة أو صفحات المطور الرسمية. الرابطان اختياريان.', 'Use authorized stores or official developer pages. Both links are optional.')}
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-xs font-semibold">{txt('الرابط الأساسي', 'Primary Link')}<input type="url" value={form.primary_url} onChange={(event) => updateForm('primary_url', event.target.value)} placeholder="https://store.steampowered.com/..." className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] p-2.5 text-sm" /></label>
                  <label className="block text-xs font-semibold">{txt('الرابط الثانوي', 'Secondary Link')}<input type="url" value={form.secondary_url} onChange={(event) => updateForm('secondary_url', event.target.value)} placeholder="https://www.gog.com/..." className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] p-2.5 text-sm" /></label>
                </div>
                <fieldset className="space-y-3">
                  <legend className="text-sm font-bold">{txt('متطلبات التشغيل الدنيا', 'Minimum System Requirements')}</legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {([
                      ['os', txt('نظام التشغيل', 'OS')],
                      ['cpu', 'CPU'],
                      ['ram', 'RAM'],
                      ['gpu', 'GPU'],
                      ['storage', txt('التخزين', 'Storage')],
                    ] as Array<[keyof PcVaultSystemRequirements, string]>).map(([key, label]) => (
                      <label key={key} className="block text-xs font-semibold">
                        {label}
                        <input
                          value={form.minimum_requirements[key]}
                          onChange={(event) => updateMinimumRequirement(key, event.target.value)}
                          className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] p-2.5 text-sm"
                        />
                      </label>
                    ))}
                  </div>
                </fieldset>
              </section>
            )}
            {form.catalog === 'web_arcade' && iframeTestUrl && (
              <div className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-sm font-semibold">
                    <input
                      type="checkbox"
                      role="switch"
                      checked={form.allow_iframe}
                      onChange={(event) => updateForm('allow_iframe', event.target.checked)}
                      className="h-4 w-4 accent-[var(--accent)]"
                    />
                    <span>{txt('تفعيل اللعب داخل إطار الموقع', 'Play Inside Browser Frame')}</span>
                  </label>
                  {!iframePreviewOpen ? (
                    <button
                      type="button"
                      onClick={() => setIframePreviewOpen(true)}
                      className="rounded-lg border border-[var(--border-hairline)] px-3 py-2 text-xs font-semibold hover:border-[var(--accent)]"
                    >
                      {txt('اختبار اللعب داخل الإطار الآن', 'Test Frame Compatibility')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIframePreviewOpen(false)}
                      className="rounded-lg border border-[var(--border-hairline)] px-3 py-2 text-xs font-semibold hover:border-[var(--accent)]"
                    >
                      {txt('إغلاق الاختبار', 'Close test')}
                    </button>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {txt(
                    'إذا ظهرت اللعبة وعملت داخل هذا المربع، فعّل خيار اللعب داخل الإطار. أما إذا ظهرت شاشة فارغة أو رسالة رفض الاتصال، فأوقفه ليعمل بالنافذة المستقلة فقط.',
                    'If the game appears and works in this box, enable Play Inside Browser Frame. If the box is blank or reports that the connection was refused, turn it off so the game opens in its own tab.'
                  )}
                </p>
                {iframePreviewOpen && (
                  <iframe
                    src={iframeTestUrl}
                    title={`${form.title_en || form.slug} compatibility test`}
                    sandbox="allow-scripts allow-pointer-lock allow-forms"
                    allow="fullscreen; autoplay; gamepad; pointer-lock"
                    referrerPolicy="no-referrer"
                    className="h-64 w-full rounded-lg border border-[var(--border-hairline)] bg-black"
                  />
                )}
              </div>
            )}
            <label className="block text-xs font-semibold">{txt('الوسوم مفصولة بفواصل', 'Tags, separated by commas')}<input value={form.tags.join(', ')} onChange={(event) => updateForm('tags', event.target.value.split(',').map((tag) => tag.trim()).filter(Boolean))} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-sm" /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold">{txt('التقييم من 5', 'Rating out of 5')}<input type="number" min="0" max="5" step="0.1" value={form.rating} onChange={(event) => updateForm('rating', Number(event.target.value))} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-sm" /></label>
              <label className="block text-xs font-semibold">
                {txt('رابط صورة الغلاف', 'Cover image URL')}
                <input
                  type="url"
                  value={form.cover_url}
                  onChange={(event) => {
                    updateForm('cover_url', event.target.value);
                    setCoverUploadError(null);
                  }}
                  className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-sm"
                />
              </label>
            </div>
            <label
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                void uploadCover(event.dataTransfer.files?.[0]);
              }}
              className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[var(--border-strong)] p-3 text-xs font-semibold"
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {txt('ارفع أو اسحب غلافاً (WebP تلقائي)', 'Upload or drop a cover (auto WebP)')}
              <input type="file" accept="image/png,image/jpeg,image/webp" disabled={uploading} onChange={(event) => void uploadCover(event.target.files?.[0])} className="sr-only" />
            </label>
            {coverUploadError && (
              <p role="alert" className="text-sm font-medium text-red-500">
                {coverUploadError}
              </p>
            )}
            {form.cover_url && (
              <img
                src={form.cover_url}
                alt={txt('معاينة غلاف اللعبة', 'Game cover preview')}
                className="max-h-48 w-full rounded-lg bg-[var(--surface-container-high)] object-contain"
                referrerPolicy="no-referrer"
              />
            )}
            {compression && <p className="text-xs font-semibold text-emerald-500">Compressed: {readableSize(compression.originalSize)} → {readableSize(compression.compressedSize)} (-{compression.savingsPercent.toFixed(0)}%)</p>}
            <label className="block text-xs font-semibold">
              {txt('صور لقطات الشاشة (اختياري)', 'Screenshots (optional)')}
              <input
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp"
                disabled={uploadingScreenshots}
                onChange={(event) => {
                  void uploadScreenshots(event.currentTarget.files);
                  event.currentTarget.value = '';
                }}
                className="mt-1 block w-full text-xs"
              />
            </label>
            {uploadingScreenshots && (
              <p className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]" role="status" aria-live="polite">
                <Loader2 className="h-4 w-4 animate-spin" />
                {txt('جارٍ رفع لقطات الشاشة إلى التخزين...', 'Uploading screenshots to storage...')}
              </p>
            )}
            {(form.screenshots ?? []).length > 0 && (
              <div className="flex gap-2 overflow-x-auto">
                {(form.screenshots ?? []).map((url, index) => (
                  <div key={`${url}-${index}`} className="group relative h-14 w-20 shrink-0">
                    <img src={url} alt="" className="h-full w-full rounded-md object-cover" loading="lazy" />
                    <button
                      type="button"
                      aria-label={txt('إزالة لقطة الشاشة', 'Remove screenshot')}
                      title={txt('إزالة لقطة الشاشة', 'Remove screenshot')}
                      onClick={() =>
                        setForm((current) => ({
                          ...current,
                          screenshots: (current.screenshots ?? []).filter((_, itemIndex) => itemIndex !== index),
                        }))
                      }
                      className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/80 text-sm leading-none text-white opacity-100 shadow-sm sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex flex-wrap gap-4 text-xs">
              <label className="flex items-center gap-2"><input type="checkbox" checked={form.featured_hero} onChange={(event) => updateForm('featured_hero', event.target.checked)} />{txt('تمييز في Hero', 'Feature in Hero')}</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={form.hidden} onChange={(event) => updateForm('hidden', event.target.checked)} />{txt('إخفاء من الكتالوج', 'Hide from catalog')}</label>
            </div>
            <button type="submit" disabled={saving || uploading || uploadingScreenshots} className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{txt('حفظ اللعبة', 'Save game')}
            </button>
          </form>
        </div>
      )}

      {tab === 'settings' && (
        <form onSubmit={saveSettings} className="max-w-3xl space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5">
          <h2 className="font-display text-lg font-bold">{txt('إعلانات الموقع وسرعة العرض', 'Announcements and display settings')}</h2>
          <label className="block text-sm font-semibold">{txt('إعلان Hero', 'Hero announcement')}<textarea rows={2} value={settings.hero_announcement} onChange={(event) => setSettings({ ...settings, hero_announcement: event.target.value })} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3" /></label>
          <label className="block text-sm font-semibold">{txt('شريط الصيانة', 'Maintenance banner')}<textarea rows={2} value={settings.maintenance_banner} onChange={(event) => setSettings({ ...settings, maintenance_banner: event.target.value })} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3" /></label>
          <label className="block max-w-xs text-sm font-semibold">{txt('سرعة تبديل Hero بالمللي ثانية', 'Hero autoplay interval (ms)')}<input type="number" min="1000" max="15000" step="500" value={settings.hero_autoplay_ms} onChange={(event) => setSettings({ ...settings, hero_autoplay_ms: event.target.value })} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3" /></label>
          <label className="flex items-center gap-3 rounded-xl border border-[var(--border-hairline)] p-4 text-sm font-semibold">
            <input
              type="checkbox"
              role="switch"
              checked={settings.pc_vault_enabled !== 'false'}
              onChange={(event) =>
                setSettings({
                  ...settings,
                  pc_vault_enabled: String(event.target.checked),
                })
              }
              className="h-4 w-4 accent-[var(--accent)]"
            />
            <span>
              {txt('إظهار قسم PC Vault للزوار', 'Show PC Vault section to visitors')}
              <span className="mt-1 block text-xs font-normal text-[var(--text-secondary)]">
                {txt('عند إيقافه، سيختفي القسم وروابطه من الموقع العام.', 'When off, the section and its public links are hidden.')}
              </span>
            </span>
          </label>
          <button type="submit" className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)]"><Save className="h-4 w-4" />{txt('حفظ الإعدادات', 'Save settings')}</button>
        </form>
      )}

      {tab === 'ownership' && (
        <section className="max-w-3xl space-y-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5">
          <div>
            <h2 className="font-display text-lg font-bold">{txt('نقل الملكية وصلاحيات المسؤولين', 'Ownership transfer & admin access')}</h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{txt('أضف حساب المشتري أولاً، ثم حدّث VITE_ADMIN_EMAIL في إعدادات Vercel إلى بريده، أعد النشر، وبعدها يمكنه إزالة حسابك.', 'Add the buyer first, update VITE_ADMIN_EMAIL in Vercel to their email, redeploy, then they can remove your account.')}</p>
          </div>
          <form onSubmit={addAdmin} className="flex flex-wrap gap-2">
            <input type="email" required value={newAdminEmail} onChange={(event) => setNewAdminEmail(event.target.value)} placeholder={txt('البريد الإلكتروني للمسؤول الجديد', 'New admin email')} className="min-w-60 flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm" />
            <button type="submit" className="rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)]">{txt('إضافة مسؤول', 'Add admin')}</button>
          </form>
          <div className="space-y-2">
            {admins.map((admin) => (
              <div key={admin.email} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-hairline)] p-3">
                <span className="break-all text-sm">{admin.email}{admin.email === currentEmail ? ` (${txt('أنت', 'you')})` : ''}</span>
                <button type="button" onClick={() => void removeAdmin(admin.email)} aria-label={`${txt('إزالة المسؤول', 'Remove admin')} ${admin.email}`} className="rounded-md p-2 text-rose-500 hover:bg-rose-500/10"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
