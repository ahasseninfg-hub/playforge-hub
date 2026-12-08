import React, { useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Gamepad2, Loader2, Save, Settings, Shield, Trash2, Upload, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import { dataProvider } from '../services/dataProvider';
import type { ManagedGame, ManagedGameCatalog, SiteSetting } from '../types';

type AdminTab = 'games' | 'settings' | 'ownership';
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
  const { lang } = useLanguage();
  const { showToast } = useToast();
  const isArabic = lang === 'ar';
  const txt = (ar: string, en: string) => (isArabic ? ar : en);
  const [authorized, setAuthorized] = useState(false);
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState<AdminTab>('games');
  const [games, setGames] = useState<ManagedGame[]>([]);
  const [admins, setAdmins] = useState<Array<{ email: string; created_at: string }>>([]);
  const [currentEmail, setCurrentEmail] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [settings, setSettings] = useState({
    hero_announcement: '',
    maintenance_banner: '',
    hero_autoplay_ms: '4000',
  });
  const [form, setForm] = useState<ManagedGame>(emptyGame());
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [compression, setCompression] = useState<CompressionStats | null>(null);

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
      dataProvider.listManagedGamesForAdmin(),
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

  const editGame = (game: ManagedGame) => {
    setForm({ ...game, tags: [...game.tags] });
    setEditing(true);
    setCompression(null);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const resetForm = () => {
    setForm(emptyGame());
    setEditing(false);
    setCompression(null);
  };

  const saveGame = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const saved = await dataProvider.saveManagedGame(form);
      setGames((current) => [
        saved,
        ...current.filter((game) => game.id !== saved.id && game.slug !== saved.slug),
      ]);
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
    try {
      const result = await dataProvider.uploadAdminGameAsset(file);
      updateForm('cover_url', result.url);
      setCompression(result.compression);
      showToast(txt('تم ضغط الغلاف ورفعه.', 'Cover compressed and uploaded.'), 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Cover upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const uploadScreenshots = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      const results = await Promise.all(
        Array.from(files).map((file) => dataProvider.uploadAdminGameAsset(file))
      );
      updateForm('screenshots', [...(form.screenshots ?? []), ...results.map((result) => result.url)]);
      setCompression(results[0].compression);
      showToast(txt('تم ضغط الصور ورفعها.', 'Screenshots compressed and uploaded.'), 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Screenshot upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const deleteGame = async (game: ManagedGame) => {
    if (!game.id || !window.confirm(txt('هل تريد حذف هذه اللعبة نهائياً؟', 'Permanently delete this game?'))) return;
    try {
      await dataProvider.deleteManagedGame(game.id);
      setGames((current) => current.filter((item) => item.id !== game.id));
      if (form.id === game.id) resetForm();
      showToast(txt('تم حذف اللعبة.', 'Game deleted.'), 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Delete failed.', 'error');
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
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(300px,.9fr)]">
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold">{txt('كتالوج الألعاب المُدارة', 'Managed game catalog')}</h2>
              <span className="text-xs text-[var(--text-secondary)]">{games.length} {txt('لعبة', 'games')}</span>
            </div>
            {games.map((game) => (
              <article key={game.id} className="flex items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-3">
                {game.cover_url && <img src={game.cover_url} alt="" className="h-14 w-20 rounded-md object-cover" loading="lazy" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold" dir="ltr">{game.title_en}</p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {game.catalog} · {game.hidden ? txt('مخفية', 'Hidden') : txt('منشورة', 'Published')}
                    {game.featured_hero ? ` · ${txt('مميزة في الواجهة', 'Hero featured')}` : ''}
                  </p>
                </div>
                <button type="button" onClick={() => editGame(game)} className="rounded-md border border-[var(--border-hairline)] px-3 py-1.5 text-xs font-semibold">{txt('تعديل', 'Edit')}</button>
                <button type="button" onClick={() => void deleteGame(game)} aria-label={txt('حذف اللعبة', 'Delete game')} className="rounded-md p-2 text-rose-500 hover:bg-rose-500/10"><Trash2 className="h-4 w-4" /></button>
              </article>
            ))}
          </section>

          <form onSubmit={saveGame} className="space-y-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">{editing ? txt('تعديل اللعبة', 'Edit game') : txt('إضافة لعبة', 'Add a game')}</h2>
              {editing && <button type="button" onClick={resetForm} className="text-xs text-[var(--accent)]">{txt('إلغاء التعديل', 'Cancel edit')}</button>}
            </div>
            <label className="block text-xs font-semibold">
              {txt('القسم', 'Catalog')}
              <select value={form.catalog} onChange={(event) => updateForm('catalog', event.target.value as ManagedGameCatalog)} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-sm">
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
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold">{txt('رابط اللعب', 'Play URL')}<input type="url" value={form.play_url} onChange={(event) => updateForm('play_url', event.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-sm" /></label>
              <label className="block text-xs font-semibold">{txt('رابط التحميل', 'Download URL')}<input type="url" value={form.download_url} onChange={(event) => updateForm('download_url', event.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-sm" /></label>
            </div>
            <label className="block text-xs font-semibold">{txt('الوسوم مفصولة بفواصل', 'Tags, separated by commas')}<input value={form.tags.join(', ')} onChange={(event) => updateForm('tags', event.target.value.split(',').map((tag) => tag.trim()).filter(Boolean))} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-sm" /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold">{txt('التقييم من 5', 'Rating out of 5')}<input type="number" min="0" max="5" step="0.1" value={form.rating} onChange={(event) => updateForm('rating', Number(event.target.value))} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-sm" /></label>
              <label className="block text-xs font-semibold">{txt('رابط صورة الغلاف', 'Cover image URL')}<input type="url" value={form.cover_url} onChange={(event) => updateForm('cover_url', event.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 text-sm" /></label>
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
            {compression && <p className="text-xs font-semibold text-emerald-500">Compressed: {readableSize(compression.originalSize)} → {readableSize(compression.compressedSize)} (-{compression.savingsPercent.toFixed(0)}%)</p>}
            <label className="block text-xs font-semibold">
              {txt('صور لقطات الشاشة (اختياري)', 'Screenshots (optional)')}
              <input type="file" multiple accept="image/png,image/jpeg,image/webp" disabled={uploading} onChange={(event) => void uploadScreenshots(event.target.files)} className="mt-1 block w-full text-xs" />
            </label>
            {(form.screenshots ?? []).length > 0 && (
              <div className="flex gap-2 overflow-x-auto">
                {(form.screenshots ?? []).map((url, index) => (
                  <img key={`${url}-${index}`} src={url} alt="" className="h-14 w-20 shrink-0 rounded-md object-cover" loading="lazy" />
                ))}
              </div>
            )}
            <div className="flex flex-wrap gap-4 text-xs">
              <label className="flex items-center gap-2"><input type="checkbox" checked={form.featured_hero} onChange={(event) => updateForm('featured_hero', event.target.checked)} />{txt('تمييز في Hero', 'Feature in Hero')}</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={form.hidden} onChange={(event) => updateForm('hidden', event.target.checked)} />{txt('إخفاء من الكتالوج', 'Hide from catalog')}</label>
            </div>
            <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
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
