import { describe, expect, it } from 'vitest';
import type { AdminActivityLog } from '../services/adminAuditService';
import { filterAdminActivityLogs, serializeAdminActivityCsv, serializeAdminActivityJson, summarizeAdminActivity } from './adminAudit';

const now = Date.parse('2026-12-21T12:00:00.000Z');
const rows: AdminActivityLog[] = [
  { id: '1', actor_user_id: 'u1', actor_email: 'pc@example.test', actor_name: 'PC Mod', actor_role: 'moderator', section: 'pc_games', action: 'update', target_id: 'slug-1', target_title: 'Space "Quest"', details: { catalog: 'pc_official' }, created_at: '2026-12-21T10:00:00.000Z' },
  { id: '2', actor_user_id: 'u2', actor_email: 'owner@example.test', actor_name: 'Owner', actor_role: 'owner', section: 'ai_news', action: 'pin', target_id: 'news-1', target_title: '=HYPERLINK("bad")', details: { pinned: true }, created_at: '2026-12-18T10:00:00.000Z' },
  { id: '3', actor_user_id: 'u1', actor_email: 'pc@example.test', actor_name: 'PC Mod', actor_role: 'moderator', section: 'mobile_games', action: 'hide', target_id: 'mobile-1', target_title: 'Mobile World', details: {}, created_at: '2026-11-01T10:00:00.000Z' },
];

describe('admin audit log presentation helpers', () => {
  it('filters by timeframe, actor, section, action, and free-text search', () => {
    expect(filterAdminActivityLogs(rows, { query: 'space', actor: 'all', section: 'all', action: 'all', range: '24h', now })).toHaveLength(1);
    expect(filterAdminActivityLogs(rows, { query: '', actor: 'pc@example.test', section: 'pc_games', action: 'update', range: 'all', now })).toEqual([rows[0]]);
    expect(filterAdminActivityLogs(rows, { query: '', actor: 'all', section: 'all', action: 'all', range: '7d', now })).toEqual([rows[0], rows[1]]);
  });

  it('computes 24-hour and weekly KPIs without counting owner as moderator', () => {
    expect(summarizeAdminActivity(rows, now)).toEqual({
      total24h: 1,
      total7d: 2,
      activeModerators7d: 1,
      topSection: 'pc_games',
      topActor: { email: 'pc@example.test', name: 'PC Mod', count: 1 },
    });
  });

  it('serializes valid JSON and quotes CSV cells while neutralizing formulas', () => {
    expect(JSON.parse(serializeAdminActivityJson(rows))).toHaveLength(3);
    const csv = serializeAdminActivityCsv(rows);
    expect(csv).toContain('"Space ""Quest"""');
    expect(csv).toContain("'=HYPERLINK");
  });
});