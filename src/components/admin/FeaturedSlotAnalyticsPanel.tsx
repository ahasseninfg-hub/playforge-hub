import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, Clipboard, Download, RefreshCw } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import {
  buildFeaturedSlotDailyTrend,
  buildFeaturedSlotPitchReport,
  formatFeaturedSlotPercent,
  getFeaturedSlotDateRange,
  getFeaturedSlotRangeLabel,
  summarizeFeaturedSlotStats,
  type FeaturedGameAnalyticsSort,
  type FeaturedSlotDailyStat,
  type FeaturedSlotStatsRange,
} from '../../utils/featuredSlotAnalytics';
import { isFeaturedSlotAnalyticsMigrationMissing, listFeaturedSlotAnalytics } from '../../services/featuredSlotAnalyticsService';

const MIGRATION_PATH = 'supabase/migrations/add_featured_slot_analytics.sql';

function quoteCsv(value: string | number): string {
  const text = String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export const FeaturedSlotAnalyticsPanel: React.FC = () => {
  const { lang, t } = useLanguage();
  const copy = t.adminFeaturedGames.analytics;
  const [range, setRange] = useState<FeaturedSlotStatsRange>('7d');
  const [rows, setRows] = useState<FeaturedSlotDailyStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [gameSearch, setGameSearch] = useState('');
  const [gameSort, setGameSort] = useState<FeaturedGameAnalyticsSort>('clicks');
  const [reportLanguage, setReportLanguage] = useState(lang);
  const [copied, setCopied] = useState(false);

  const dateRange = useMemo(() => getFeaturedSlotDateRange(range), [range, refreshVersion]);
  const refresh = useCallback(() => setRefreshVersion((value) => value + 1), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    void listFeaturedSlotAnalytics(dateRange)
      .then((result) => { if (active) setRows(result); })
      .catch((error: unknown) => { if (active) { setRows([]); setLoadError(error); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [dateRange]);

  const summary = useMemo(() => summarizeFeaturedSlotStats(rows), [rows]);
  const filteredGames = useMemo(() => {
    const query = gameSearch.trim().toLocaleLowerCase();
    return summary.games
      .filter((game) => !query || [game.title, game.gameSlug, game.platform].some((value) => value.toLocaleLowerCase().includes(query)))
      .sort((left, right) => gameSort === 'ctr'
        ? right.ctr - left.ctr || right.clicks - left.clicks || left.title.localeCompare(right.title)
        : right.clicks - left.clicks || left.title.localeCompare(right.title));
  }, [gameSearch, gameSort, summary.games]);

  const missingMigration = isFeaturedSlotAnalyticsMigrationMissing(loadError);

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(buildFeaturedSlotPitchReport({
        language: reportLanguage,
        rangeLabel: getFeaturedSlotRangeLabel(range, reportLanguage),
        summary,
      }));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleExportCsv = () => {
    const header = ['date', 'slot', 'submission_id', 'game_slug', 'game_title', 'platform', 'device_type', 'locale', 'clicks', 'impressions', 'ctr_percent'];
    const body = rows.map((row) => [
      row.stat_date, row.slot_index, row.submission_id, row.game_slug, row.game_title, row.platform,
      row.device_type, row.locale, row.clicks, row.impressions,
      formatFeaturedSlotPercent(row.impressions > 0 ? (row.clicks / row.impressions) * 100 : 0),
    ].map(quoteCsv).join(','));
    const blob = new Blob([[header.map(quoteCsv).join(','), ...body].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `featured-slot-analytics-${range}.csv`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (missingMigration) {
    return <section aria-label={copy.title} className="space-y-3 rounded-2xl border border-amber-400/20 bg-amber-500/[0.04] p-4">
      <h3 className="font-display text-base font-extrabold text-amber-100">{copy.setupTitle}</h3>
      <p className="text-sm leading-6 text-slate-300">{copy.setupDescription}</p>
      <code dir="ltr" className="block overflow-x-auto rounded-lg border border-white/10 bg-black/25 p-3 text-xs text-violet-200">{MIGRATION_PATH}</code>
    </section>;
  }

  if (loadError) {
    return <section role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-400/15 bg-rose-500/[0.04] p-4 text-sm text-rose-100">
      <span>{copy.loadFailed}</span>
      <button type="button" onClick={refresh} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/10 px-3 font-bold hover:bg-white/5"><RefreshCw className="h-4 w-4" />{copy.refresh}</button>
    </section>;
  }

  const chartDays = buildFeaturedSlotDailyTrend(summary.daily, range, dateRange.to);
  const maxDailyClicks = Math.max(1, ...chartDays.map((day) => day.clicks));
  const deviceTotal = summary.devices.mobile + summary.devices.desktop;
  const localeTotal = summary.locales.ar + summary.locales.en;

  return <section aria-label={copy.title} className="min-w-0 space-y-5">
    <h3 className="font-display text-lg font-extrabold text-white">{copy.title}</h3>
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label={copy.rangeLabel}>
        {(['today', '7d', '30d', 'all'] as const).map((value) => <button key={value} type="button" aria-pressed={range === value} onClick={() => setRange(value)} className={`min-h-11 rounded-full border px-3 text-xs font-bold transition ${range === value ? 'border-violet-400/40 bg-violet-600 text-white' : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-violet-400/25 hover:text-white'}`}>{copy.ranges[value]}</button>)}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={refresh} disabled={loading} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/10 px-3 text-xs font-bold text-slate-200 hover:border-violet-400/30 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />{copy.refresh}</button>
        <div role="group" aria-label={copy.reportLanguage} className="flex items-center gap-1 rounded-lg border border-white/10 p-1">
          {(['en', 'ar'] as const).map((value) => <button key={value} type="button" aria-pressed={reportLanguage === value} onClick={() => setReportLanguage(value)} className={`min-h-9 rounded-md px-2 text-[10px] font-bold ${reportLanguage === value ? 'bg-violet-600 text-white' : 'text-slate-400 hover:bg-white/5'}`}>{value === 'ar' ? 'العربية (AR)' : 'English (EN)'}</button>)}
        </div>
        <button type="button" onClick={() => void handleCopyReport()} disabled={loading} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-violet-400/20 bg-violet-500/10 px-3 text-xs font-bold text-violet-100 hover:bg-violet-500/15 disabled:opacity-50"><Clipboard className="h-4 w-4" />{copied ? copy.copied : copy.copyReport}</button>
        <button type="button" onClick={handleExportCsv} disabled={loading} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/10 px-3 text-xs font-bold text-slate-200 hover:border-violet-400/30 disabled:opacity-50"><Download className="h-4 w-4" />{copy.exportCsv}</button>
      </div>
    </div>

    {loading ? <div role="status" className="rounded-xl border border-white/10 bg-white/[0.02] px-4 py-8 text-center text-sm text-slate-400">{copy.loading}</div> : rows.length === 0 ? (
      <div className="rounded-2xl border border-dashed border-violet-400/20 bg-violet-500/[0.03] px-4 py-8 text-center">
        <BarChart3 className="mx-auto h-8 w-8 text-violet-300" />
        <h3 className="mt-3 font-bold text-white">{copy.emptyTitle}</h3>
        <p className="mt-1 text-sm leading-6 text-slate-400">{copy.emptyDescription}</p>
      </div>
    ) : <>
      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: copy.totalClicks, value: summary.totalClicks.toLocaleString(lang) },
          { label: copy.totalImpressions, value: summary.totalImpressions.toLocaleString(lang) },
          { label: copy.ctr, value: formatFeaturedSlotPercent(summary.ctr) },
          { label: copy.topSlot, value: summary.topSlot ? `${copy.slot} #${summary.topSlot.slotIndex} · ${summary.topSlot.clicks.toLocaleString(lang)}` : copy.noTopSlot },
        ].map((item) => <article key={item.label} className="min-w-0 rounded-2xl border border-white/10 bg-gradient-to-br from-violet-500/[0.07] to-white/[0.02] p-4">
          <p className="text-xs font-semibold text-slate-400">{item.label}</p>
          <p dir="auto" className="mt-2 break-words font-display text-2xl font-extrabold tabular-nums text-white">{item.value}</p>
        </article>)}
      </div>

      <section className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
        <h3 className="font-display text-base font-extrabold text-white">{copy.slotBreakdown}</h3>
        <div className="grid min-w-0 gap-3 lg:grid-cols-2">
          {summary.slots.map((slot) => <article key={slot.slotIndex} className="min-w-0 rounded-xl border border-white/5 bg-black/15 p-3">
            <div className="flex min-w-0 items-center justify-between gap-2 text-xs">
              <span className="shrink-0 font-bold text-violet-200">{copy.slot} <bdi dir="ltr">#{slot.slotIndex}</bdi></span>
              <span className="min-w-0 truncate text-slate-300">{slot.title ?? copy.noSlotData}</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-400" style={{ width: `${Math.min(100, slot.share)}%` }} /></div>
            <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400">
              <span>{copy.clicks}: <bdi dir="ltr" className="tabular-nums text-slate-200">{slot.clicks.toLocaleString(lang)}</bdi></span>
              <span>{copy.impressions}: <bdi dir="ltr" className="tabular-nums text-slate-200">{slot.impressions.toLocaleString(lang)}</bdi></span>
              <span>{copy.ctr}: <bdi dir="ltr" className="tabular-nums text-slate-200">{formatFeaturedSlotPercent(slot.ctr)}</bdi></span>
              <span>{copy.clickShare}: <bdi dir="ltr" className="tabular-nums text-slate-200">{formatFeaturedSlotPercent(slot.share)}</bdi></span>
            </p>
          </article>)}
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-extrabold text-white">{copy.dailyTrend}</h3>
          {range === 'all' && <span className="text-[10px] text-slate-500">{copy.latestDays}</span>}
        </div>
        <div role="img" aria-label={copy.dailyTrend} className="flex min-h-40 items-end gap-1 overflow-x-auto border-b border-white/10 px-1 pt-3">
          {chartDays.map((day) => <div key={day.date} title={`${day.date} · ${copy.clicks}: ${day.clicks} · ${copy.impressions}: ${day.impressions} · ${copy.ctr}: ${formatFeaturedSlotPercent(day.ctr)}`} className="flex h-32 min-w-3 flex-1 flex-col items-center justify-end gap-1">
            <div className="w-full max-w-8 rounded-t bg-gradient-to-t from-violet-700 to-fuchsia-400" style={{ height: `${Math.max(day.clicks > 0 ? 5 : 0, (day.clicks / maxDailyClicks) * 100)}%` }} />
            <span dir="ltr" className="max-w-12 truncate text-[9px] tabular-nums text-slate-500">{day.date.slice(5)}</span>
          </div>)}
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-base font-extrabold text-white">{copy.gameLeaderboard}</h3>
          <div className="flex min-w-0 flex-wrap gap-2">
            <input type="search" value={gameSearch} onChange={(event) => setGameSearch(event.target.value)} aria-label={copy.searchGames} placeholder={copy.searchGames} className="min-h-11 min-w-0 rounded-lg border border-white/10 bg-black/20 px-3 text-base text-white placeholder:text-slate-500 sm:text-xs" />
            <div role="group" aria-label={copy.sortGames} className="flex gap-1 rounded-lg border border-white/10 p-1">
              {(['clicks', 'ctr'] as const).map((sort) => <button key={sort} type="button" aria-pressed={gameSort === sort} onClick={() => setGameSort(sort)} className={`min-h-9 rounded-md px-2 text-[10px] font-bold ${gameSort === sort ? 'bg-violet-600 text-white' : 'text-slate-400 hover:bg-white/5'}`}>{copy.sort[sort]}</button>)}
            </div>
          </div>
        </div>
        {filteredGames.length === 0 ? <p className="py-5 text-center text-sm text-slate-500">{copy.noGames}</p> : <div className="grid min-w-0 gap-2 lg:grid-cols-2">
          {filteredGames.map((game) => <article key={game.submissionId} className="min-w-0 rounded-xl border border-white/5 bg-black/15 p-3">
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
              <h4 className="min-w-0 break-words text-start font-bold text-white">{game.title}</h4>
              <span className="shrink-0 rounded-full border border-violet-400/15 bg-violet-500/10 px-2 py-1 text-[10px] font-bold text-violet-200">{copy.platform[game.platform as keyof typeof copy.platform] ?? game.platform}</span>
            </div>
            <p className="mt-1 text-[10px] text-slate-500"><bdi dir="ltr">{game.slots.map((slot) => `#${slot}`).join(', ')}</bdi> · <bdi dir="ltr">{game.gameSlug}</bdi></p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-violet-500" style={{ width: `${Math.min(100, game.share)}%` }} /></div>
            <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400">
              <span>{copy.clicks}: <bdi dir="ltr" className="tabular-nums text-slate-200">{game.clicks.toLocaleString(lang)}</bdi></span>
              <span>{copy.impressions}: <bdi dir="ltr" className="tabular-nums text-slate-200">{game.impressions.toLocaleString(lang)}</bdi></span>
              <span>{copy.ctr}: <bdi dir="ltr" className="tabular-nums text-slate-200">{formatFeaturedSlotPercent(game.ctr)}</bdi></span>
              <span>{copy.clickShare}: <bdi dir="ltr" className="tabular-nums text-slate-200">{formatFeaturedSlotPercent(game.share)}</bdi></span>
            </p>
          </article>)}
        </div>}
      </section>

      <section className="flex min-w-0 flex-wrap gap-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
        <article className="min-w-0 flex-1 rounded-xl border border-white/5 bg-black/15 p-3">
          <h3 className="text-sm font-bold text-white">{copy.devices}</h3>
          <p className="mt-2 text-xs text-slate-400">{copy.mobile}: <bdi dir="ltr" className="tabular-nums text-slate-200">{formatFeaturedSlotPercent(deviceTotal ? (summary.devices.mobile / deviceTotal) * 100 : 0)}</bdi> · {copy.desktop}: <bdi dir="ltr" className="tabular-nums text-slate-200">{formatFeaturedSlotPercent(deviceTotal ? (summary.devices.desktop / deviceTotal) * 100 : 0)}</bdi></p>
        </article>
        <article className="min-w-0 flex-1 rounded-xl border border-white/5 bg-black/15 p-3">
          <h3 className="text-sm font-bold text-white">{copy.languages}</h3>
          <p className="mt-2 text-xs text-slate-400">{copy.arabic}: <bdi dir="ltr" className="tabular-nums text-slate-200">{formatFeaturedSlotPercent(localeTotal ? (summary.locales.ar / localeTotal) * 100 : 0)}</bdi> · {copy.english}: <bdi dir="ltr" className="tabular-nums text-slate-200">{formatFeaturedSlotPercent(localeTotal ? (summary.locales.en / localeTotal) * 100 : 0)}</bdi></p>
        </article>
      </section>
    </>}
  </section>;
};