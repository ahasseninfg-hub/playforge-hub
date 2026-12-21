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

export function filterAdminActivityLogs(rows: AdminActivityLog[], filters: AdminAuditFilters): AdminActivityLog[] {
  const query = filters.query.trim().toLocaleLowerCase();
  const since = filters.range === '24h' ? 24 * 60 * 60 * 1000 : filters.range === '7d' ? 7 * 86400000 : filters.range === '30d' ? 30 * 86400000 : Infinity;
  const threshold = (filters.now ?? Date.now()) - since;
  return rows.filter((row) => {
    if (Date.parse(row.created_at) < threshold) return false;
    if (filters.actor !== 'all' && row.actor_email !== filters.actor) return false;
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