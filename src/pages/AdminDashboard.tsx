import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  Gamepad2,
  Loader2,
  Mail,
  MessageSquare,
  Pencil,
  Save,
  Search,
  Settings,
  Shield,
  ShieldCheck,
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
  AdminAccess,
  AdminPermissionKey,
  AdminPermissions,
  AdminUser,
  ManagedGame,
  ManagedGameCatalog,
  PcVaultSystemRequirements,
  SiteSetting,
  SupportTicket,
  SupportTicketStatus,
  SupportTicketType,
} from '../types';

type AdminTab = 'games' | 'settings' | 'ownership' | 'tickets';
type CatalogFilter = 'all' | ManagedGameCatalog;
type GameStatusFilter = 'all' | 'featured' | 'hidden' | 'custom-db';
type CoverFilter = 'all' | 'missing';
type CompressionStats = { originalSize: number; compressedSize: number; savingsPercent: number };

const EMPTY_PERMISSIONS: AdminPermissions = {
  can_add_games: false,
  can_edit_games: false,
  can_delete_games: false,
  can_manage_settings: false,
  can_manage_tickets: false,
};

const PERMISSION_LABELS: Array<[AdminPermissionKey, string, string]> = [
  ['can_add_games', 'إضافة ألعاب جديدة', 'Add games'],
  ['can_edit_games', 'تعديل الألعاب والأغلفة', 'Edit games and covers'],
  ['can_delete_games', 'حذف الألعاب', 'Delete games'],
  ['can_manage_settings', 'تعديل إعدادات الموقع', 'Manage site settings'],
  ['can_manage_tickets', 'الاطلاع على الشكاوى والرد عليها', 'Manage complaints'],
];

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
  const [access, setAccess] = useState<AdminAccess | null>(null);
  const [gameSearch, setGameSearch] = useState('');
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>('all');
  const [statusFilter, setStatusFilter] = useState<GameStatusFilter>('all');
  const [coverFilter, setCoverFilter] = useState<CoverFilter>('all');
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [currentEmail, setCurrentEmail] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [moderatorPermissions, setModeratorPermissions] = useState<AdminPermissions>(EMPTY_PERMISSIONS);
  const [editingAdminEmail, setEditingAdminEmail] = useState<string | null>(null);
  const [buyerEmail, setBuyerEmail] = useState('');
  const [confirmTransfer, setConfirmTransfer] = useState(false);
  const [transferComplete, setTransferComplete] = useState(false);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [ticketLoading, setTicketLoading] = useState(false);
  const [settings, setSettings] = useState({
    hero_announcement: '',
    maintenance_banner: '',
    hero_autoplay_ms: '4000',
    pc_vault_enabled: 'true',
    support_email: '',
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
      setAccess(null);
      setTickets([]);
      setAdmins([]);
      setGames([]);
      setChecking(false);
      return;
    }
    dataProvider
      .getAdminAccess()
      .then((result) => {
        if (!active) return;
        setAccess(result);
        setAuthorized(result.authorized);
        if (!result.isOwner && !result.permissions.can_add_games && !result.permissions.can_edit_games && !result.permissions.can_delete_games) {
          setTab(result.isSupportInbox ? 'tickets' : result.permissions.can_manage_settings ? 'settings' : 'tickets');
        }
      })
      .catch(() => {
        if (active) {
          setAuthorized(false);
          setAccess(null);
          setTickets([]);
          setAdmins([]);
          setGames([]);
        }
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [authLoading, user]);

  useEffect(() => {
    if (!authorized || !access) return;
    let active = true;
    const canViewGames =
      access.isOwner ||
      access.permissions.can_add_games ||
      access.permissions.can_edit_games ||
      access.permissions.can_delete_games;
    const canViewTickets = access.isOwner || access.isSupportInbox;
    setTicketLoading(canViewTickets);
    Promise.all([
      canViewGames ? dataProvider.listCatalogGamesForAdmin() : Promise.resolve([]),
      access.isOwner ? dataProvider.listAdminUsers() : Promise.resolve([]),
      dataProvider.listSiteSettings(),
      dataProvider.getCurrentAdminEmail(),
      canViewTickets ? dataProvider.listSupportTickets() : Promise.resolve([]),
    ])
      .then(([managed, adminUsers, rows, email, supportTickets]) => {
        if (!active) return;
        setGames(managed);
        setAdmins(adminUsers);
        setCurrentEmail(email ?? '');
        setTickets(supportTickets);
        const editableSettings = rows.filter(({ key }) =>
          ['hero_announcement', 'maintenance_banner', 'hero_autoplay_ms', 'pc_vault_enabled', 'support_email'].includes(key)
        );
        setSettings((current) => ({
          ...current,
          ...Object.fromEntries(editableSettings.map((row) => [row.key, row.value])),
        }));
      })
      .catch((error: unknown) => {
        showToast(error instanceof Error ? error.message : 'Could not load admin data.', 'error');
      })
      .finally(() => {
        if (active) setTicketLoading(false);
      });
    return () => {
      active = false;
    };
  }, [access, authorized, showToast]);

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

  const isOwner = access?.isOwner ?? false;
  const canAddGames = isOwner || Boolean(access?.permissions.can_add_games);
  const canEditGames = isOwner || Boolean(access?.permissions.can_edit_games);
  const canDeleteGames = isOwner || Boolean(access?.permissions.can_delete_games);
  const canManageSettings = isOwner || Boolean(access?.permissions.can_manage_settings);
  const canViewTickets = isOwner || Boolean(access?.isSupportInbox);
  const canViewGames = canAddGames || canEditGames || canDeleteGames;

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
  const refreshTickets = async () => {
    setTickets(await dataProvider.listSupportTickets());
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
      await dataProvider.saveManagedGame(form, editingEntry ? 'edit' : 'add');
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
        await dataProvider.saveManagedGame({ ...game, hidden: !game.hidden }, 'edit');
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
      await dataProvider.saveManagedGame({ ...entry.game, hidden: !entry.game.hidden }, 'edit');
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
      }, 'edit');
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
    const supportEmail = settings.support_email.trim().toLowerCase();
    if (supportEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail)) {
      showToast(txt('أدخل بريدًا إلكترونيًا صالحًا للدعم.', 'Enter a valid support email.'), 'error');
      return;
    }
    const interval = Math.min(15000, Math.max(1000, Number(settings.hero_autoplay_ms) || 4000));
    const rows: SiteSetting[] = Object.entries({
      ...settings,
      support_email: supportEmail,
      hero_autoplay_ms: String(interval),
    }).map(([key, value]) => ({ key, value }));
    try {
      await dataProvider.saveSiteSettings(rows);
      updateGlobalSettings(rows);
      setSettings((current) => ({
        ...current,
        support_email: supportEmail,
        hero_autoplay_ms: String(interval),
      }));
      const currentAccess = await dataProvider.getAdminAccess();
      setAccess(currentAccess);
      if (!currentAccess.isOwner && !currentAccess.isSupportInbox) setTickets([]);
      showToast(txt('تم حفظ إعدادات الموقع.', 'Site settings saved.'), 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not save site settings.', 'error');
    }
  };

  const addAdmin = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      if (editingAdminEmail) {
        await dataProvider.updateAdminPermissions(editingAdminEmail, moderatorPermissions);
      } else {
        await dataProvider.addAdminUser(newAdminEmail, moderatorPermissions);
      }
      setAdmins(await dataProvider.listAdminUsers());
      setNewAdminEmail('');
      setModeratorPermissions(EMPTY_PERMISSIONS);
      setEditingAdminEmail(null);
      showToast(
        editingAdminEmail
          ? txt('تم تحديث صلاحيات المشرف.', 'Moderator permissions updated.')
          : txt('تمت إضافة مشرف.', 'Moderator added.'),
        'success'
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not save moderator.', 'error');
    }
  };

  const removeAdmin = async (email: string) => {
    if (!isOwner || email === access?.ownerEmail) return;
    if (!window.confirm(txt(`إزالة صلاحية ${email}؟`, `Remove admin access for ${email}?`))) return;
    try {
      await dataProvider.removeAdminUser(email);
      setAdmins(await dataProvider.listAdminUsers());
      showToast(txt('تم تحديث قائمة المسؤولين.', 'Administrator list updated.'), 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not remove administrator.', 'error');
    }
  };

  const startEditingAdmin = (admin: AdminUser) => {
    if (!isOwner || admin.role === 'owner' || admin.email === access?.ownerEmail) return;
    setNewAdminEmail(admin.email);
    setModeratorPermissions({ ...admin.permissions });
    setEditingAdminEmail(admin.email);
  };

  const transferOwnership = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isOwner || !confirmTransfer) return;
    if (!window.confirm(txt('هل أنت متأكد من نقل ملكية الموقع بالكامل؟ لا يمكن التراجع عن ذلك من هذه الشاشة.', 'Transfer full site ownership? This cannot be undone from this screen.'))) return;
    try {
      const ownerEmail = buyerEmail.trim().toLowerCase();
      await dataProvider.transferOwnership(ownerEmail);
      updateGlobalSettings([{ key: 'owner_email', value: ownerEmail }]);
      setTransferComplete(true);
      setBuyerEmail('');
      setConfirmTransfer(false);
      setAdmins([]);
      setGames([]);
      setTickets([]);
      setAccess(await dataProvider.getAdminAccess());
      showToast(txt('تم نقل الملكية. حدّث VITE_ADMIN_EMAIL في Vercel.', 'Ownership transferred. Update VITE_ADMIN_EMAIL in Vercel.'), 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not transfer ownership.', 'error');
    }
  };

  const toggleTicketStatus = async (ticket: SupportTicket) => {
    try {
      const status: SupportTicketStatus = ticket.status === 'new' ? 'processed' : 'new';
      await dataProvider.updateSupportTicketStatus(ticket.id, status);
      await refreshTickets();
      showToast(txt('تم تحديث حالة الرسالة.', 'Ticket status updated.'), 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not update ticket.', 'error');
    }
  };

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    ...(canViewGames ? [{ id: 'games' as const, label: txt('الألعاب', 'Games'), icon: <Gamepad2 className="h-4 w-4" /> }] : []),
    ...(canManageSettings ? [{ id: 'settings' as const, label: txt('إعدادات الموقع', 'Site settings'), icon: <Settings className="h-4 w-4" /> }] : []),
    ...(isOwner ? [{ id: 'ownership' as const, label: txt('الملكية والمسؤولون', 'Ownership & moderators'), icon: <Users className="h-4 w-4" /> }] : []),
    ...(canViewTickets ? [{ id: 'tickets' as const, label: txt('الشكاوى والصيانة', 'Complaints & maintenance'), icon: <MessageSquare className="h-4 w-4" /> }] : []),
  ];
  const displayedAdmins =
    access?.ownerEmail && !admins.some((admin) => admin.email === access.ownerEmail)
      ? [
          {
            email: access.ownerEmail,
            created_at: '',
            role: 'owner' as const,
            permissions: EMPTY_PERMISSIONS,
          },
          ...admins,
        ]
      : admins;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6" dir={isArabic ? 'rtl' : 'ltr'}>
      <header className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
          <Shield className="h-5 w-5" />
        </span>
        <div>
          <h1 className="font-display text-2xl font-bold">{pageTitle}</h1>
          <div className="flex flex-wrap items-center gap-2 text-sm text-[var(--text-secondary)]">
            <span>{currentEmail}</span>
            {isOwner && (
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-bold text-amber-500">
                {txt('المالك الرئيسي (Owner)', 'Primary Owner')}
              </span>
            )}
          </div>
        </div>
      </header>

      {transferComplete && (
        <p role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm">
          {txt(
            'اكتمل نقل الملكية. حدّث قيمة VITE_ADMIN_EMAIL في إعدادات Vercel إلى بريد المالك الجديد ثم أعد النشر.',
            'Ownership transfer is complete. Update VITE_ADMIN_EMAIL in Vercel to the new owner’s email and redeploy.'
          )}
        </p>
      )}

      {tabs.length === 0 && (
        <p className="rounded-xl border border-[var(--border-hairline)] p-4 text-sm text-[var(--text-secondary)]">
          {txt('لا توجد صلاحيات إدارية مفعّلة لهذا الحساب.', 'No administrative permissions are enabled for this account.')}
        </p>
      )}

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

      {tab === 'games' && canViewGames && (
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
                    {canEditGames && (
                      <>
                        <button type="button" onClick={() => editGame(entry)} className="rounded-md border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold">{txt('تعديل', 'Edit')}</button>
                        <button type="button" onClick={() => void toggleGameVisibility(entry)} aria-label={`${game.hidden ? txt('إظهار', 'Show') : txt('إخفاء', 'Hide')} ${game.title_en}`} className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold">
                          {game.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                          {game.hidden ? txt('إظهار', 'Show') : txt('إخفاء', 'Hide')}
                        </button>
                        <button type="button" onClick={() => void toggleGameFeatured(entry)} aria-label={`${game.featured_hero ? txt('إزالة تمييز Hero', 'Unfeature') : txt('تمييز Hero', 'Feature in Hero')} ${game.title_en}`} className={`inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold ${game.featured_hero ? 'text-amber-500' : ''}`}>
                          <Star className={`h-3.5 w-3.5 ${game.featured_hero ? 'fill-current' : ''}`} />
                          {game.featured_hero ? txt('إزالة Hero', 'Unfeature') : txt('تمييز Hero', 'Feature')}
                        </button>
                      </>
                    )}
                    {(entry.isBuiltin ? canEditGames : canDeleteGames) && (
                      <button type="button" onClick={() => void deleteGame(entry)} className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-rose-500 hover:bg-rose-500/10">
                        <Trash2 className="h-3.5 w-3.5" />
                        {entry.isBuiltin
                          ? game.hidden ? txt('استعادة', 'Restore') : txt('إزالة', 'Remove')
                          : txt('حذف', 'Delete')}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </section>

          {(canAddGames || (editingEntry && canEditGames)) && (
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
          )}
        </div>
      )}

      {tab === 'settings' && canManageSettings && (
        <form onSubmit={saveSettings} className="max-w-3xl space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5">
          <h2 className="font-display text-lg font-bold">{txt('إعلانات الموقع وسرعة العرض', 'Announcements and display settings')}</h2>
          <label className="block text-sm font-semibold">{txt('إعلان Hero', 'Hero announcement')}<textarea rows={2} value={settings.hero_announcement} onChange={(event) => setSettings({ ...settings, hero_announcement: event.target.value })} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3" /></label>
          <label className="block text-sm font-semibold">{txt('شريط الصيانة', 'Maintenance banner')}<textarea rows={2} value={settings.maintenance_banner} onChange={(event) => setSettings({ ...settings, maintenance_banner: event.target.value })} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3" /></label>
          <label className="block max-w-xs text-sm font-semibold">{txt('سرعة تبديل Hero بالمللي ثانية', 'Hero autoplay interval (ms)')}<input type="number" min="1000" max="15000" step="500" value={settings.hero_autoplay_ms} onChange={(event) => setSettings({ ...settings, hero_autoplay_ms: event.target.value })} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3" /></label>
          <label className="block text-sm font-semibold">
            {txt('البريد الإلكتروني لاستقبال الشكاوى وطلبات الصيانة', 'Email for complaints and maintenance requests')}
            <input
              type="email"
              value={settings.support_email}
              onChange={(event) => setSettings({ ...settings, support_email: event.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3"
            />
          </label>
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

      {tab === 'ownership' && isOwner && (
        <section className="max-w-3xl space-y-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5">
          <div>
            <h2 className="font-display text-lg font-bold">{txt('نقل الملكية وصلاحيات المسؤولين', 'Ownership transfer & moderator access')}</h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">{txt('المالك الرئيسي وحده يستطيع إضافة المشرفين أو تعديل صلاحياتهم أو إزالتهم.', 'Only the primary owner can add, edit, or remove moderators.')}</p>
          </div>
          <div className="space-y-2">
            {displayedAdmins.map((admin) => {
              const isProtectedOwner = admin.role === 'owner' || admin.email === access?.ownerEmail;
              return (
                <article key={admin.email} className="space-y-3 rounded-lg border border-[var(--border-hairline)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="break-all text-sm font-medium">
                      {admin.email}{admin.email === currentEmail ? ` (${txt('أنت', 'you')})` : ''}
                    </span>
                    {isProtectedOwner ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-500">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {txt('المالك الرئيسي (Owner)', 'Primary Owner')}
                      </span>
                    ) : (
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => startEditingAdmin(admin)}
                          aria-label={`${txt('تعديل الصلاحيات', 'Edit permissions')} ${admin.email}`}
                          className="rounded-md p-2 text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void removeAdmin(admin.email)}
                          aria-label={`${txt('إزالة مشرف', 'Remove moderator')} ${admin.email}`}
                          className="rounded-md p-2 text-rose-500 hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                  {!isProtectedOwner && (
                    <p className="text-xs text-[var(--text-secondary)]">
                      {PERMISSION_LABELS.filter(([key]) => admin.permissions[key]).map(([, ar, en]) => txt(ar, en)).join(' · ') || txt('بدون صلاحيات', 'No permissions')}
                    </p>
                  )}
                </article>
              );
            })}
          </div>

          <form onSubmit={addAdmin} className="space-y-4 rounded-xl border border-[var(--border-hairline)] p-4">
            <h3 className="font-semibold">{editingAdminEmail ? txt('تعديل صلاحيات المشرف', 'Edit moderator permissions') : txt('إضافة مشرف', 'Add moderator')}</h3>
            <input
              type="email"
              required
              disabled={Boolean(editingAdminEmail)}
              value={newAdminEmail}
              onChange={(event) => setNewAdminEmail(event.target.value)}
              placeholder={txt('البريد الإلكتروني للمشرف', 'Moderator email')}
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm disabled:opacity-60"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setModeratorPermissions({
                  can_add_games: true,
                  can_edit_games: true,
                  can_delete_games: true,
                  can_manage_settings: true,
                  can_manage_tickets: true,
                })}
                className="rounded-full border border-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent)]"
              >
                {txt('تحكم كامل كمشرف', 'Full Moderator Control')}
              </button>
              <button
                type="button"
                onClick={() => setModeratorPermissions(EMPTY_PERMISSIONS)}
                className="rounded-full border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold"
              >
                {txt('إلغاء كل الصلاحيات', 'Clear permissions')}
              </button>
            </div>
            <fieldset className="grid gap-3 sm:grid-cols-2">
              <legend className="sr-only">{txt('صلاحيات المشرف', 'Moderator permissions')}</legend>
              {PERMISSION_LABELS.map(([key, ar, en]) => (
                <label key={key} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={moderatorPermissions[key]}
                    onChange={(event) => setModeratorPermissions((current) => ({ ...current, [key]: event.target.checked }))}
                    className="h-4 w-4 accent-[var(--accent)]"
                  />
                  {txt(ar, en)}
                </label>
              ))}
            </fieldset>
            <p className="text-xs text-[var(--text-secondary)]">
              {txt('الوصول إلى صندوق الشكاوى مقصور دائمًا على المالك وبريد الدعم المحدد، حتى للمشرف ذي التحكم الكامل.', 'The complaints inbox remains restricted to the owner and configured support email, even for full-control moderators.')}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)]">
                {editingAdminEmail ? txt('حفظ الصلاحيات', 'Save permissions') : txt('إضافة مشرف', 'Add moderator')}
              </button>
              {editingAdminEmail && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingAdminEmail(null);
                    setNewAdminEmail('');
                    setModeratorPermissions(EMPTY_PERMISSIONS);
                  }}
                  className="rounded-lg border border-[var(--border-hairline)] px-4 py-2.5 text-sm font-semibold"
                >
                  {txt('إلغاء', 'Cancel')}
                </button>
              )}
            </div>
          </form>

          <form onSubmit={transferOwnership} className="space-y-3 rounded-xl border border-rose-500/30 p-4">
            <h3 className="font-semibold text-rose-500">{txt('نقل ملكية الموقع بالكامل', 'Transfer Full Site Ownership')}</h3>
            <p className="text-sm text-[var(--text-secondary)]">{txt('سيصبح البريد الجديد المالك الوحيد، وستُزال صلاحيات حسابك الحالي.', 'The new email becomes the owner; your current account will lose owner permissions.')}</p>
            <input
              type="email"
              required
              value={buyerEmail}
              onChange={(event) => setBuyerEmail(event.target.value)}
              placeholder={txt('البريد الإلكتروني للمشتري', 'Buyer email')}
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm"
            />
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={confirmTransfer} onChange={(event) => setConfirmTransfer(event.target.checked)} className="mt-0.5 h-4 w-4 accent-rose-500" />
              {txt('أؤكد نقل الملكية بالكامل إلى البريد المحدد.', 'I confirm the full ownership transfer to this email.')}
            </label>
            <button type="submit" disabled={!confirmTransfer} className="rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
              {txt('تأكيد نقل الملكية', 'Confirm ownership transfer')}
            </button>
          </form>
        </section>
      )}

      {tab === 'tickets' && canViewTickets && (
        <section className="max-w-4xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold">{txt('الشكاوى والصيانة', 'Complaints & maintenance')}</h2>
            {access?.isSupportInbox && !isOwner && (
              <span className="text-xs text-[var(--text-secondary)]">{txt('وصول صندوق الدعم فقط', 'Support inbox access only')}</span>
            )}
          </div>
          {ticketLoading ? (
            <div className="flex items-center gap-2 text-sm" role="status"><Loader2 className="h-4 w-4 animate-spin" />{txt('جارٍ تحميل الرسائل...', 'Loading tickets...')}</div>
          ) : tickets.length === 0 ? (
            <p className="rounded-xl border border-[var(--border-hairline)] p-5 text-sm text-[var(--text-secondary)]">{txt('لا توجد شكاوى أو طلبات بعد.', 'No complaints or requests yet.')}</p>
          ) : (
            tickets.map((ticket) => {
              const typeLabel: Record<SupportTicketType, [string, string]> = {
                complaint: ['شكوى', 'Complaint'],
                game_issue: ['مشكلة في لعبة', 'Game issue'],
                maintenance: ['طلب صيانة أو اقتراح', 'Maintenance or suggestion'],
              };
              const subject = txt(`رسالة PlayForge: ${typeLabel[ticket.type][0]}`, `PlayForge: ${typeLabel[ticket.type][1]}`);
              const body = `${ticket.name ?? ''}\n${ticket.details}`;
              const replyHref = `mailto:${encodeURIComponent(ticket.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
              return (
                <article key={ticket.id} className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{txt(...typeLabel[ticket.type])}</p>
                      <p className="mt-1 break-all text-xs text-[var(--text-secondary)]">
                        {ticket.name || txt('بدون اسم', 'No name')} · {ticket.email} · {new Date(ticket.created_at).toLocaleString(isArabic ? 'ar' : 'en')}
                      </p>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${ticket.status === 'new' ? 'bg-amber-500/15 text-amber-500' : 'bg-emerald-500/15 text-emerald-500'}`}>
                      {ticket.status === 'new' ? txt('جديد', 'New') : txt('تمت المعالجة', 'Processed')}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{ticket.details}</p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => void toggleTicketStatus(ticket)} className="rounded-md border border-[var(--border-hairline)] px-3 py-2 text-xs font-semibold">
                      {ticket.status === 'new' ? txt('تمت المعالجة', 'Mark processed') : txt('إعادة فتح', 'Reopen')}
                    </button>
                    <a href={replyHref} className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--on-accent)]">
                      <Mail className="h-3.5 w-3.5" />
                      {txt('رد عبر البريد', 'Reply by email')}
                    </a>
                  </div>
                </article>
              );
            })
          )}
        </section>
      )}
    </div>
  );
};
