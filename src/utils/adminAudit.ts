import type { AdminActivityLog, AdminAuditAction, AdminAuditSection } from '../services/adminAuditService';

export type AdminAuditRange = '24h' | '7d' | '30d' | 'all';

export interface AdminAuditFilters {
  query: string;
  actor: string;
  section: AdminAuditSection | 'all';
  action: AdminAuditAction | 'all';
  range: AdminAuditRange;
  now?: number;
}

const DETAIL_LABELS: Record<string, [string, string]> = {
  catalog: ['الكتالوج', 'Catalog'], cover: ['الغلاف', 'Cover'], screenshots: ['لقطات الشاشة', 'Screenshots'],
  mode: ['الوضع', 'Mode'], platforms: ['المنصات', 'Platforms'], hidden: ['الظهور', 'Visibility'],
  featured: ['التمييز', 'Featured'], status: ['الحالة', 'Status'], scopes: ['الصلاحيات', 'Permissions'],
  expires_at: ['موعد الانتهاء', 'Expiration'], promo_code: ['رمز ترويجي', 'Promo code'], pinned: ['التثبيت', 'Pinned'],
  section: ['القسم', 'Section'], candidates: ['العناصر المرشحة', 'Candidates'], broadcasts: ['عمليات البث', 'Broadcasts'],
  seeded: ['عناصر أُضيفت', 'Items seeded'], keys: ['المفاتيح', 'Keys'], changed_fields: ['الحقول المتغيرة', 'Changed fields'],
  weekly_jam_id: ['معرّف الفعالية', 'Event ID'], winner_slugs: ['الفائزون', 'Winners'],
  awarded_creators: ['المطورون المكرّمون', 'Awarded creators'], submission: ['الطلب', 'Submission'],
  emailStatus: ['حالة البريد', 'Email status'], submissionEdit: ['تعديل الطلب', 'Submission edit'],
};

const SCOPE_LABELS: Record<string, [string, string]> = {
  manage_web_games: ['ألعاب المتصفح', 'Web games'], manage_pc_games: ['ألعاب PC', 'PC games'],
  manage_mobile_games: ['ألعاب الهاتف', 'Mobile games'], manage_game_submissions: ['طلبات الألعاب', 'Game submissions'],
  manage_ai_content: ['محتوى AI', 'AI content'], manage_radar_bot: ['رادار البوت', 'Radar bot'],
  manage_complaints: ['الشكاوى', 'Complaints'], manage_announcements: ['الإعلانات', 'Announcements'],
  manage_settings: ['الإعدادات', 'Settings'],
};

function localized(isArabic: boolean, ar: string, en: string): string {
  return isArabic ? ar : en;
}

function detailLabel(key: string, isArabic: boolean): string {
  const known = DETAIL_LABELS[key];
  if (known) return localized(isArabic, ...known);
  const readable = key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ');
  return readable.charAt(0).toLocaleUpperCase() + readable.slice(1);
}

function detailValue(key: string, value: unknown, isArabic: boolean): string {
  if (value === null || value === undefined || value === '') return localized(isArabic, 'غير محدد', 'Not set');
  if (typeof value === 'boolean') {
    if (key === 'hidden') return localized(isArabic, value ? 'مخفية' : 'ظاهرة', value ? 'Hidden' : 'Visible');
    if (key === 'featured') return localized(isArabic, value ? 'مميزة' : 'غير مميزة', value ? 'Featured' : 'Not featured');
    if (key === 'pinned') return localized(isArabic, value ? 'مثبت' : 'غير مثبت', value ? 'Pinned' : 'Not pinned');
    if (key === 'cover') return localized(isArabic, value ? 'متوفر' : 'غير موجود', value ? 'Present' : 'Not present');
    if (key === 'submissionEdit') return localized(isArabic, value ? 'تم تعديل التفاصيل' : 'لم يتم تعديل التفاصيل', value ? 'Details edited' : 'Not edited');
    return localized(isArabic, value ? 'نعم' : 'لا', value ? 'Yes' : 'No');
  }
  if (key === 'catalog' && typeof value === 'string') {
    if (value === 'web_arcade') return localized(isArabic, 'ألعاب المتصفح', 'Web Arcade');
    if (value === 'pc_official') return localized(isArabic, 'ألعاب PC الرسمية', 'Official PC games');
  }
  if (key === 'submission' && typeof value === 'string') {
    if (value === 'approved') return localized(isArabic, 'تمت الموافقة', 'Approved');
    if (value === 'rejected') return localized(isArabic, 'مرفوض', 'Rejected');
    if (value === 'pending') return localized(isArabic, 'قيد المراجعة', 'Pending');
  }
  if (key === 'scopes' && typeof value === 'object' && !Array.isArray(value)) {
    const scopes = Object.entries(value as Record<string, unknown>).map(([scope, enabled]) => {
      const label = SCOPE_LABELS[scope] ? localized(isArabic, ...SCOPE_LABELS[scope]) : detailLabel(scope, isArabic);
      return `${label}: ${localized(isArabic, enabled ? 'ممنوحة' : 'مسحوبة', enabled ? 'Granted' : 'Revoked')}`;
    });
    return scopes.length ? scopes.join('، ') : localized(isArabic, 'لا توجد صلاحيات', 'No permissions');
  }
  if (Array.isArray(value)) {
    if (!value.length) return localized(isArabic, 'لا يوجد', 'None');
    return value.map((item) => typeof item === 'string' ? item.replace(/[_-]+/g, ' ') : String(item)).join('، ');
  }
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .map(([keyName, nested]) => `${detailLabel(keyName, isArabic)}: ${detailValue(keyName, nested, isArabic)}`)
      .join('، ');
  }
  if (typeof value === 'string') {
    if (key === 'section') {
      const sectionLabels: Record<string, [string, string]> = {
        web_games: ['ألعاب المتصفح', 'Web games'], pc_games: ['ألعاب PC', 'PC games'],
        mobile_games: ['ألعاب الهاتف', 'Mobile games'], ai_offers: ['عروض AI', 'AI Offers'],
        ai_news: ['أخبار AI', 'AI News'], radar_bot: ['رادار البوت', 'Radar bot'],
        complaints: ['الشكاوى', 'Complaints'], announcements: ['الإعلانات', 'Announcements'],
        team: ['الفريق', 'Team'], settings: ['الإعدادات', 'Settings'],
      };
      if (sectionLabels[value]) return localized(isArabic, ...sectionLabels[value]);
    }
    return value.replace(/[_-]+/g, ' ');
  }
  return String(value);
}

export function formatAdminActivityDetails(details: Record<string, unknown>, isArabic: boolean): string[] {
  const lines = Object.entries(details ?? {}).map(([key, value]) => `${detailLabel(key, isArabic)}: ${detailValue(key, value, isArabic)}`);
  return lines.length ? lines : [localized(isArabic, 'لا توجد تفاصيل إضافية.', 'No additional details.')];
}

export function getAdminActivityActors(rows: AdminActivityLog[], activeAdminEmails: string[] = []): string[] {
  return [...new Set([...activeAdminEmails, ...rows.map((row) => row.actor_email)]
    .map((email) => email.trim().toLocaleLowerCase())
    .filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
}

export function filterAdminActivityLogs(rows: AdminActivityLog[], filters: AdminAuditFilters): AdminActivityLog[] {
  const query = filters.query.trim().toLocaleLowerCase();
  const since = filters.range === '24h' ? 24 * 60 * 60 * 1000 : filters.range === '7d' ? 7 * 86400000 : filters.range === '30d' ? 30 * 86400000 : Infinity;
  const threshold = (filters.now ?? Date.now()) - since;
  return rows.filter((row) => {
    if (Date.parse(row.created_at) < threshold) return false;
    if (filters.actor !== 'all' && row.actor_email.toLocaleLowerCase() !== filters.actor.toLocaleLowerCase()) return false;
    if (filters.section !== 'all' && row.section !== filters.section) return false;
    if (filters.action !== 'all' && row.action !== filters.action) return false;
    return !query || `${row.target_title} ${row.target_id ?? ''} ${row.actor_email} ${row.actor_name ?? ''} ${JSON.stringify(row.details)}`.toLocaleLowerCase().includes(query);
  });
}

export function summarizeAdminActivity(rows: AdminActivityLog[], now = Date.now()) {
  const dayAgo = now - 86400000;
  const weekAgo = now - 7 * 86400000;
  const lastDay = rows.filter((row) => Date.parse(row.created_at) >= dayAgo);
  const lastWeek = rows.filter((row) => Date.parse(row.created_at) >= weekAgo);
  const sections = new Map<string, number>();
  const actors = new Map<string, { name: string | null; count: number }>();
  lastWeek.forEach((row) => {
    sections.set(row.section, (sections.get(row.section) ?? 0) + 1);
    const current = actors.get(row.actor_email) ?? { name: row.actor_name, count: 0 };
    current.count++;
    actors.set(row.actor_email, current);
  });
  const top = <T,>(entries: Map<string, T>, count: (value: T) => number) => [...entries.entries()].sort((a, b) => count(b[1]) - count(a[1]))[0];
  const topSection = top(sections, (value) => value);
  const moderatorActors = new Map([...actors.entries()].filter(([email]) =>
    lastWeek.some((row) => row.actor_email === email && row.actor_role === 'moderator')));
  const topActor = top(moderatorActors, (value) => value.count);
  return {
    total24h: lastDay.length,
    total7d: lastWeek.length,
    activeModerators7d: new Set(lastWeek.filter((row) => row.actor_role === 'moderator').map((row) => row.actor_email)).size,
    topSection: topSection?.[0] ?? null,
    topActor: topActor ? { email: topActor[0], ...topActor[1] } : null,
  };
}

function csvCell(value: unknown): string {
  const raw = typeof value === 'string' ? value : JSON.stringify(value ?? '');
  const text = /^[\s]*[=+@\-]/.test(raw) ? `'${raw}` : raw;
  return `"${text.replace(/"/g, '""')}"`;
}

export function serializeAdminActivityCsv(rows: AdminActivityLog[]): string {
  const columns: Array<keyof AdminActivityLog> = ['created_at', 'actor_email', 'actor_name', 'actor_role', 'section', 'action', 'target_id', 'target_title', 'details'];
  return [columns.join(','), ...rows.map((row) => columns.map((key) => csvCell(row[key])).join(','))].join('\r\n');
}

export function serializeAdminActivityJson(rows: AdminActivityLog[]): string {
  return JSON.stringify(rows, null, 2);
}