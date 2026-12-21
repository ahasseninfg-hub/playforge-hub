import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarClock, RefreshCw, Save, Trophy } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import {
  fetchWeeklyJamSpotlight,
  finalizeWeeklyJam,
  listWeeklyJamsForAdmin,
  saveWeeklyJam,
  type WeeklyJamSpotlight,
} from '../services/weeklyJamService';
import type { WeeklyJam, WeeklyJamStatus } from '../types';
import { logAdminActivity } from '../services/adminAuditService';

interface JamEditor {
  id: string;
  slug: string;
  title_ar: string;
  title_en: string;
  theme_ar: string;
  theme_en: string;
  rules_ar: string;
  rules_en: string;
  starts_at: string;
  ends_at: string;
  status: WeeklyJamStatus;
  finalized_at: string | null;
}

const localDateTime = (iso: string) => {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

const blankEditor = (): JamEditor => {
  const starts = new Date();
  const ends = new Date(starts.getTime() + 7 * 24 * 60 * 60_000);
  return {
    id: '', slug: '', title_ar: '', title_en: '', theme_ar: '', theme_en: '', rules_ar: '', rules_en: '',
    starts_at: localDateTime(starts.toISOString()), ends_at: localDateTime(ends.toISOString()),
    status: 'upcoming', finalized_at: null,
  };
};

export const WeeklyJamAdminPanel: React.FC = () => {
  const { lang, t } = useLanguage();
  const { showToast } = useToast();
  const [jams, setJams] = useState<WeeklyJam[]>([]);
  const [spotlight, setSpotlight] = useState<WeeklyJamSpotlight | null>(null);
  const [editor, setEditor] = useState<JamEditor>(blankEditor);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const initializedSelection = useRef(false);

  const selectedJam = useMemo(() => jams.find((jam) => jam.id === editor.id) ?? null, [jams, editor.id]);
  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const items = await listWeeklyJamsForAdmin();
      setJams(items);
      if (!initializedSelection.current && items.length) {
        const active = items.find((jam) => jam.status === 'active') ?? items[0];
        setEditor({ ...active, starts_at: localDateTime(active.starts_at), ends_at: localDateTime(active.ends_at) });
      }
      initializedSelection.current = true;
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not load Weekly Jams.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (!selectedJam) {
      setSpotlight(null);
      return;
    }
    let active = true;
    fetchWeeklyJamSpotlight(selectedJam.slug)
      .then((result) => { if (active) setSpotlight(result); })
      .catch(() => { if (active) setSpotlight(null); });
    return () => { active = false; };
  }, [selectedJam?.slug]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editor.starts_at || !editor.ends_at || new Date(editor.ends_at) <= new Date(editor.starts_at)) {
      showToast('Jam end date must be later than its start date.', 'error');
      return;
    }
    setSaving(true);
    try {
      const saved = await saveWeeklyJam({
        ...editor,
        starts_at: new Date(editor.starts_at).toISOString(),
        ends_at: new Date(editor.ends_at).toISOString(),
      });
      void logAdminActivity({ section: 'web_games', action: editor.id ? 'update' : 'create', targetId: saved.id, targetTitle: saved.title_en, details: { status: saved.status, starts_at: saved.starts_at, ends_at: saved.ends_at } });
      await refresh();
      setEditor({ ...saved, starts_at: localDateTime(saved.starts_at), ends_at: localDateTime(saved.ends_at) });
      showToast(t.weeklyJam.saved, 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not save Weekly Jam.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const finalize = async () => {
    if (!selectedJam || !window.confirm(t.weeklyJam.confirmFinalize)) return;
    setFinalizing(true);
    try {
      const result = await finalizeWeeklyJam(selectedJam.id);
      void logAdminActivity({ section: 'web_games', action: 'update', targetId: selectedJam.id, targetTitle: selectedJam.title_en, details: { status: 'completed', awarded_creators: result.awarded_creators, winner_slugs: result.winner_slugs } });
      setEditor((current) => ({ ...current, status: 'completed', finalized_at: new Date().toISOString() }));
      showToast(`${t.weeklyJam.finalized} (${result.awarded_creators})`, 'success');
      await refresh();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not finalize Weekly Jam.', 'error');
    } finally {
      setFinalizing(false);
    }
  };

  const setField = <K extends keyof JamEditor>(key: K, value: JamEditor[K]) => setEditor((current) => ({ ...current, [key]: value }));
  const inputClass = 'mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none';
  const selectedIsFinalized = Boolean(selectedJam?.status === 'completed' && selectedJam.finalized_at);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-[var(--text-primary)]">{t.weeklyJam.adminTitle}</h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">{t.weeklyJam.submitHint}</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setEditor(blankEditor())} className="rounded-lg border border-[var(--border-strong)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]">{t.weeklyJam.newJam}</button>
          <button type="button" onClick={() => void refresh()} disabled={loading} aria-label={t.weeklyJam.loading} className="rounded-lg border border-[var(--border-strong)] p-2 text-[var(--text-secondary)]"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button>
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(300px,.9fr)]">
        <form onSubmit={save} className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold">{t.weeklyJam.titleAr}<input required maxLength={120} value={editor.title_ar} onChange={(event) => setField('title_ar', event.target.value)} className={inputClass} /></label>
            <label className="text-xs font-semibold">{t.weeklyJam.titleEn}<input required maxLength={120} value={editor.title_en} onChange={(event) => setField('title_en', event.target.value)} className={inputClass} /></label>
            <label className="text-xs font-semibold">Slug<input required minLength={3} maxLength={64} pattern="[a-z0-9][a-z0-9-]{2,63}" value={editor.slug} onChange={(event) => setField('slug', event.target.value)} className={inputClass} /></label>
            <label className="text-xs font-semibold">{t.weeklyJam.status}<select value={editor.status} disabled={editor.status === 'completed'} onChange={(event) => setField('status', event.target.value as WeeklyJamStatus)} className={inputClass}>
              <option value="upcoming">{t.weeklyJam.upcoming}</option><option value="active">{t.weeklyJam.active}</option><option value="completed">{t.weeklyJam.completed}</option>
            </select></label>
            <label className="text-xs font-semibold">{t.weeklyJam.themeAr}<textarea required maxLength={180} value={editor.theme_ar} onChange={(event) => setField('theme_ar', event.target.value)} rows={2} className={inputClass} /></label>
            <label className="text-xs font-semibold">{t.weeklyJam.themeEn}<textarea required maxLength={180} value={editor.theme_en} onChange={(event) => setField('theme_en', event.target.value)} rows={2} className={inputClass} /></label>
            <label className="text-xs font-semibold">{t.weeklyJam.rulesAr}<textarea maxLength={2000} value={editor.rules_ar} onChange={(event) => setField('rules_ar', event.target.value)} rows={3} className={inputClass} /></label>
            <label className="text-xs font-semibold">{t.weeklyJam.rulesEn}<textarea maxLength={2000} value={editor.rules_en} onChange={(event) => setField('rules_en', event.target.value)} rows={3} className={inputClass} /></label>
            <label className="text-xs font-semibold">{t.weeklyJam.startsAt}<input required type="datetime-local" value={editor.starts_at} onChange={(event) => setField('starts_at', event.target.value)} className={inputClass} /></label>
            <label className="text-xs font-semibold">{t.weeklyJam.endsAt}<input required type="datetime-local" value={editor.ends_at} onChange={(event) => setField('ends_at', event.target.value)} className={inputClass} /></label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={saving || selectedIsFinalized} className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-xs font-bold text-[var(--on-accent)] disabled:opacity-60"><Save className="h-4 w-4" />{saving ? '…' : t.weeklyJam.save}</button>
            {selectedJam?.status !== 'completed' && selectedJam && (
              <button type="button" disabled={finalizing} onClick={() => void finalize()} className="inline-flex items-center gap-2 rounded-lg border border-violet-500/30 bg-[var(--accent-soft)] px-4 py-2.5 text-xs font-bold text-violet-800 dark:text-violet-200"><Trophy className="h-4 w-4" />{finalizing ? '…' : t.weeklyJam.finalize}</button>
            )}
          </div>
        </form>

        <aside className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5">
          <label className="block text-xs font-semibold">{t.weeklyJam.editJam}
            <select value={editor.id} onChange={(event) => {
              const jam = jams.find((item) => item.id === event.target.value);
              setEditor(jam ? { ...jam, starts_at: localDateTime(jam.starts_at), ends_at: localDateTime(jam.ends_at) } : blankEditor());
            }} className={inputClass}>
              <option value="">{t.weeklyJam.newJam}</option>
              {jams.map((jam) => <option key={jam.id} value={jam.id}>{lang === 'ar' ? jam.title_ar : jam.title_en} · {jam.status}</option>)}
            </select>
          </label>
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]"><CalendarClock className="h-4 w-4 text-[var(--accent)]" />{t.weeklyJam.podium}</div>
          {spotlight?.top_three.length ? spotlight.top_three.map((entry, index) => (
            <div key={entry.slug} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container-high)] p-3 text-xs">
              <span className="min-w-0 truncate"><b className="text-[var(--accent)]">#{index + 1}</b> {entry.title} · {entry.creator_name}</span>
              <span className="shrink-0 font-mono-tabular font-bold">{entry.jam_score}</span>
            </div>
          )) : <p className="text-xs text-[var(--text-secondary)]">{t.weeklyJam.noEntries}</p>}
          {loading && <p className="text-xs text-[var(--text-tertiary)]">{t.weeklyJam.loading}</p>}
        </aside>
      </div>
    </div>
  );
};