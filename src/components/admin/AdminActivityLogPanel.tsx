import React, { useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { listAdminActivityLogs, type AdminActivityLog, type AdminAuditAction, type AdminAuditSection } from '../../services/adminAuditService';
import { dataProvider } from '../../services/dataProvider';
import { filterAdminActivityLogs, formatAdminActivityDetails, getAdminActivityActors, serializeAdminActivityCsv, serializeAdminActivityJson, summarizeAdminActivity, type AdminAuditRange } from '../../utils/adminAudit';

const PAGE_SIZE = 20;
const SECTIONS: AdminAuditSection[] = ['web_games', 'pc_games', 'mobile_games', 'ai_offers', 'ai_news', 'radar_bot', 'complaints', 'announcements', 'team', 'settings'];
const ACTIONS: AdminAuditAction[] = ['create', 'update', 'delete', 'hide', 'unhide', 'feature', 'unfeature', 'pin', 'unpin', 'resolve', 'broadcast', 'permissions_update'];

const SECTION_LABEL: Record<AdminAuditSection, [string, string]> = {
  web_games: ['ألعاب المتصفح', 'Web'], pc_games: ['ألعاب PC', 'PC'], mobile_games: ['ألعاب الهاتف', 'Mobile'],
  ai_offers: ['عروض AI', 'AI Offers'], ai_news: ['أخبار AI', 'AI News'], radar_bot: ['رادار البوت', 'Radar Bot'],
  complaints: ['الشكاوى', 'Complaints'], announcements: ['الإعلانات', 'Announcements'], team: ['الفريق', 'Team'], settings: ['الإعدادات', 'Settings'],
};
const ACTION_LABEL: Record<AdminAuditAction, [string, string]> = {
  create: ['إضافة', 'Created'], update: ['تعديل', 'Updated'], delete: ['حذف', 'Deleted'], hide: ['إخفاء', 'Hidden'],
  unhide: ['إظهار', 'Unhidden'], feature: ['تمييز', 'Featured'], unfeature: ['إلغاء التمييز', 'Unfeatured'],
  pin: ['تثبيت', 'Pinned'], unpin: ['إلغاء التثبيت', 'Unpinned'], resolve: ['معالجة', 'Resolved'],
  broadcast: ['بث', 'Broadcast'], permissions_update: ['صلاحيات', 'Permissions'],
};

function downloadFile(filename: string, contents: string, type: string) {
  const blob = new Blob([contents], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function relativeDate(value: string, isArabic: boolean): string {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return value;
  const delta = Math.round((timestamp - Date.now()) / 60_000);
  const format = new Intl.RelativeTimeFormat(isArabic ? 'ar' : 'en', { numeric: 'auto' });
  if (Math.abs(delta) < 60) return format.format(delta, 'minute');
  if (Math.abs(delta) < 1440) return format.format(Math.round(delta / 60), 'hour');
  return format.format(Math.round(delta / 1440), 'day');
}

export const AdminActivityLogPanel: React.FC<{ isArabic: boolean }> = ({ isArabic }) => {
  const text = (ar: string, en: string) => isArabic ? ar : en;
  const [rows, setRows] = useState<AdminActivityLog[]>([]);
  const [activeAdminEmails, setActiveAdminEmails] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [actor, setActor] = useState('all');
  const [section, setSection] = useState<AdminAuditSection | 'all'>('all');
  const [action, setAction] = useState<AdminAuditAction | 'all'>('all');
  const [range, setRange] = useState<AdminAuditRange>('7d');
  const [page, setPage] = useState(1);

  const refresh = async () => {
    setLoading(true); setError('');
    try {
      const [activityResult, adminsResult, currentEmailResult] = await Promise.allSettled([
        listAdminActivityLogs(),
        dataProvider.listAdminUsers(),
        dataProvider.getCurrentAdminEmail(),
      ]);
      if (adminsResult.status === 'fulfilled') {
        const emails = adminsResult.value.map((admin) => admin.email);
        if (currentEmailResult.status === 'fulfilled' && currentEmailResult.value) emails.push(currentEmailResult.value);
        setActiveAdminEmails(emails);
      }
      if (activityResult.status === 'rejected') throw activityResult.reason;
      setRows(activityResult.value.rows); setMigrationMissing(activityResult.value.migrationMissing);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : text('تعذر تحميل سجل النشاط.', 'Could not load the activity log.'));
    } finally { setLoading(false); }
  };
  useEffect(() => { void refresh(); }, []);
  useEffect(() => { setPage(1); }, [query, actor, section, action, range]);

  const filtered = useMemo(() => filterAdminActivityLogs(rows, { query, actor, section, action, range }), [rows, query, actor, section, action, range]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const kpis = useMemo(() => summarizeAdminActivity(rows), [rows]);
  const actors = useMemo(() => getAdminActivityActors(rows, activeAdminEmails), [rows, activeAdminEmails]);
  const selectClass = 'min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm';

  return <section className="space-y-5" dir={isArabic ? 'rtl' : 'ltr'}>
    <header className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-amber-500" /><div><h2 className="font-display text-xl font-bold">{text('سجل نشاط الإدارة', 'Admin Activity Audit Log')}</h2><p className="text-xs text-[var(--text-secondary)]">{text('خاص بالمالك الرئيسي فقط · السجل ملحق فقط', 'Primary-owner only · append-only activity record')}</p></div></div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => void refresh()} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-sm"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />{text('تحديث', 'Refresh')}</button><button type="button" disabled={!filtered.length} onClick={() => downloadFile('playforge-admin-activity.json', serializeAdminActivityJson(filtered), 'application/json')} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-sm disabled:opacity-50"><Download className="h-4 w-4" />JSON</button><button type="button" disabled={!filtered.length} onClick={() => downloadFile('playforge-admin-activity.csv', serializeAdminActivityCsv(filtered), 'text/csv;charset=utf-8')} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-sm disabled:opacity-50"><Download className="h-4 w-4" />CSV</button></div></header>
    {migrationMissing && <p role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">{text('شغّل ترحيل قاعدة البيانات supabase/migrations/add_enterprise_admin_ai_hub_and_audit.sql.', 'Apply supabase/migrations/add_enterprise_admin_ai_hub_and_audit.sql to enable this log.')}</p>}
    {error && <p role="alert" className="rounded-xl border border-rose-500/30 p-4 text-sm text-rose-500">{error}</p>}
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[
      [text('إجراءات آخر 24 ساعة', 'Actions · 24h'), kpis.total24h], [text('إجراءات آخر 7 أيام', 'Actions · 7d'), kpis.total7d],
      [text('مشرفون نشطون · 7 أيام', 'Active moderators · 7d'), kpis.activeModerators7d],
      [text('أكثر مشرف نشاطاً', 'Most active moderator'), kpis.topActor ? `${kpis.topActor.name || kpis.topActor.email} · ${kpis.topActor.count}` : '—'],
    ].map(([label, value]) => <article key={String(label)} className="min-w-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-3"><p className="text-xs text-[var(--text-secondary)]">{label}</p><p className="mt-2 truncate font-display text-lg font-bold text-[var(--accent)]">{value}</p></article>)}</div>
    <p className="text-xs text-[var(--text-secondary)]">{text('أكثر قسم تحديثاً خلال 7 أيام:', 'Top section in the last 7 days:')} <strong>{kpis.topSection ? text(...SECTION_LABEL[kpis.topSection as AdminAuditSection]) : '—'}</strong></p>
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5"><label className="relative"><Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={text('بحث بالعنوان أو الرابط أو البريد', 'Search title, slug, or email')} className={`${selectClass} ps-10`} /></label><select value={actor} onChange={(event) => setActor(event.target.value)} className={selectClass}><option value="all">{text('كل المسؤولين', 'All actors')}</option>{actors.map((email) => <option key={email} value={email}>{email}</option>)}</select><select value={section} onChange={(event) => setSection(event.target.value as typeof section)} className={selectClass}><option value="all">{text('كل الأقسام', 'All sections')}</option>{SECTIONS.map((value) => <option key={value} value={value}>{text(...SECTION_LABEL[value])}</option>)}</select><select value={action} onChange={(event) => setAction(event.target.value as typeof action)} className={selectClass}><option value="all">{text('كل الإجراءات', 'All actions')}</option>{ACTIONS.map((value) => <option key={value} value={value}>{text(...ACTION_LABEL[value])}</option>)}</select><select value={range} onChange={(event) => setRange(event.target.value as AdminAuditRange)} className={selectClass}><option value="24h">{text('24 ساعة', '24 hours')}</option><option value="7d">{text('7 أيام', '7 days')}</option><option value="30d">{text('30 يوماً', '30 days')}</option><option value="all">{text('الكل', 'All time')}</option></select></div>
    {loading ? <div role="status" className="pf-skeleton h-40 rounded-xl" /> : <>
      <div className="hidden overflow-x-auto rounded-xl border border-[var(--border-hairline)] md:block"><table className="w-full min-w-[760px] text-start text-sm"><thead className="bg-[var(--surface-container-high)] text-xs text-[var(--text-secondary)]"><tr>{[text('التاريخ', 'When'), text('المشرف', 'Actor'), text('القسم', 'Section'), text('الإجراء', 'Action'), text('العنصر', 'Target'), text('التفاصيل', 'Details')].map((heading) => <th key={heading} className="p-3 text-start">{heading}</th>)}</tr></thead><tbody>{visible.map((row) => <tr key={row.id} className="border-t border-[var(--border-hairline)]"><td className="p-3"><time dateTime={row.created_at} title={new Date(row.created_at).toLocaleString()}>{relativeDate(row.created_at, isArabic)}</time></td><td className="p-3"><span className="block">{row.actor_name || row.actor_email}</span><span className="text-xs text-[var(--text-tertiary)]">{row.actor_email}</span></td><td className="p-3">{text(...SECTION_LABEL[row.section])}</td><td className="p-3"><span className="rounded-full bg-[var(--accent-soft)] px-2 py-1 text-xs text-[var(--accent)]">{text(...ACTION_LABEL[row.action])}</span></td><td className="p-3"><span className="break-words font-semibold">{row.target_title}</span>{row.target_id && <span className="ms-1 text-xs text-[var(--text-tertiary)]">{row.target_id}</span>}</td><td className="p-3"><details><summary className="min-h-11 cursor-pointer py-2 text-xs text-[var(--accent)]">{text('عرض', 'View')}</summary><div className="max-w-xs space-y-1 overflow-auto break-words text-xs">{formatAdminActivityDetails(row.details, isArabic).map((line) => <p key={line}>{line}</p>)}</div></details></td></tr>)}</tbody></table></div>
      <div className="space-y-3 md:hidden">{visible.map((row) => <article key={row.id} className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4"><div className="flex justify-between gap-2"><strong dir="auto" className="break-all text-sm">{row.actor_name || row.actor_email}</strong><time dir="auto" className="shrink-0 text-xs tabular-nums text-[var(--text-tertiary)]" dateTime={row.created_at}>{relativeDate(row.created_at, isArabic)}</time></div><p className="text-xs text-[var(--text-secondary)]">{text(...SECTION_LABEL[row.section])} · {text(...ACTION_LABEL[row.action])}</p><p className="break-words text-sm font-semibold">{row.target_title}</p><details><summary className="min-h-11 cursor-pointer py-2 text-xs text-[var(--accent)]">{text('التفاصيل', 'Details')}</summary><div className="space-y-1 break-words text-sm">{formatAdminActivityDetails(row.details, isArabic).map((line) => <p key={line}>{line}</p>)}</div></details></article>)}</div>
      {!visible.length && <p className="rounded-xl border border-[var(--border-hairline)] p-5 text-center text-sm text-[var(--text-secondary)]">{text('لا توجد سجلات مطابقة للفلاتر.', 'No activity matches these filters.')}</p>}
      <div className="flex items-center justify-between gap-2"><button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="min-h-11 rounded-lg border border-[var(--border-hairline)] px-3 disabled:opacity-50">{text('السابق', 'Previous')}</button><span className="text-xs text-[var(--text-secondary)]">{text(`صفحة ${page} من ${pageCount}`, `Page ${page} of ${pageCount}`)} · {filtered.length}</span><button type="button" disabled={page >= pageCount} onClick={() => setPage((value) => value + 1)} className="min-h-11 rounded-lg border border-[var(--border-hairline)] px-3 disabled:opacity-50">{text('التالي', 'Next')}</button></div>
    </>}
  </section>;
};