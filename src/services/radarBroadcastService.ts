import { supabase } from './supabaseClient';

export interface RadarBroadcastLog {
  id: string;
  item_key: string;
  category: 'free_game' | 'ai_deal' | 'ai_news';
  title: string;
  target_url: string;
  telegram_sent: boolean;
  discord_sent: boolean;
  sent_at: string;
}

export interface RadarBroadcastItem {
  item_key: string;
  category: RadarBroadcastLog['category'];
  title: string;
  target_url: string;
  summary: string;
  image: string;
  translated?: boolean;
}

export interface RadarBroadcastResult {
  dryRun: boolean;
  seedOnly: boolean;
  telegramConfigured: boolean;
  discordConfigured: boolean;
  candidatesFound: number;
  broadcastCount: number;
  translationWarningCode?: string;
  items: Array<RadarBroadcastItem & { seeded?: boolean; telegramSent?: boolean; discordSent?: boolean; logged?: boolean }>;
  sourceStatus?: { freeGames: 'fulfilled' | 'rejected'; ai: 'fulfilled' | 'rejected' };
}

export class RadarBroadcastRequestError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
    this.name = 'RadarBroadcastRequestError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeLogs(value: unknown): RadarBroadcastLog[] {
  const rows = Array.isArray(value) ? value : [];
  return rows.flatMap((row) => {
    if (!isRecord(row) || typeof row.id !== 'string' || typeof row.item_key !== 'string'
      || typeof row.title !== 'string' || typeof row.target_url !== 'string' || typeof row.sent_at !== 'string') return [];
    if (row.category !== 'free_game' && row.category !== 'ai_deal' && row.category !== 'ai_news') return [];
    return [{
      id: row.id,
      item_key: row.item_key,
      category: row.category,
      title: row.title,
      target_url: row.target_url,
      telegram_sent: row.telegram_sent === true,
      discord_sent: row.discord_sent === true,
      sent_at: row.sent_at,
    }];
  });
}

export async function getRecentRadarBroadcasts(limit = 10): Promise<RadarBroadcastLog[]> {
  if (!supabase) throw new Error('RADAR_SERVICE_UNAVAILABLE');
  const { data, error } = await supabase.rpc('get_recent_radar_broadcasts', { p_limit: Math.max(1, Math.min(50, Math.trunc(limit))) });
  if (error) throw new Error('RADAR_LOGS_UNAVAILABLE');
  return normalizeLogs(data);
}

export async function runRadarBroadcast(input: { dryRun?: boolean; seedOnly?: boolean }): Promise<RadarBroadcastResult> {
  if (!supabase) throw new Error('RADAR_SERVICE_UNAVAILABLE');
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (sessionError || !accessToken) throw new Error('RADAR_AUTH_REQUIRED');

  const response = await fetch('/api/broadcast-radar', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(input),
  });
  let payload: unknown;
  try { payload = await response.json(); } catch { payload = null; }
  if (!response.ok || !isRecord(payload)) {
    const error = isRecord(payload) && typeof payload.error === 'string' ? payload.error : 'RADAR_REQUEST_FAILED';
    const code = isRecord(payload) && typeof payload.code === 'string' && /^[a-z0-9_]{1,60}$/i.test(payload.code)
      ? payload.code
      : undefined;
    throw new RadarBroadcastRequestError(error, code);
  }
  return {
    dryRun: payload.dryRun === true,
    seedOnly: payload.seedOnly === true,
    telegramConfigured: payload.telegramConfigured === true,
    discordConfigured: payload.discordConfigured === true,
    candidatesFound: typeof payload.candidatesFound === 'number' ? payload.candidatesFound : 0,
    broadcastCount: typeof payload.broadcastCount === 'number' ? payload.broadcastCount : 0,
    ...(typeof payload.translationWarningCode === 'string' && /^[a-z0-9_]{1,60}$/i.test(payload.translationWarningCode)
      ? { translationWarningCode: payload.translationWarningCode }
      : {}),
    items: Array.isArray(payload.items) ? payload.items.filter(isRecord).map((item) => ({
      item_key: typeof item.item_key === 'string' ? item.item_key : '',
      category: item.category === 'ai_deal' || item.category === 'ai_news' ? item.category : 'free_game',
      title: typeof item.title === 'string' ? item.title : '',
      target_url: typeof item.target_url === 'string' ? item.target_url : '',
      summary: typeof item.summary === 'string' ? item.summary : '',
      image: typeof item.image === 'string' ? item.image : '',
      ...(typeof item.translated === 'boolean' ? { translated: item.translated } : {}),
      ...(typeof item.seeded === 'boolean' ? { seeded: item.seeded } : {}),
      ...(typeof item.telegramSent === 'boolean' ? { telegramSent: item.telegramSent } : {}),
      ...(typeof item.discordSent === 'boolean' ? { discordSent: item.discordSent } : {}),
      ...(typeof item.logged === 'boolean' ? { logged: item.logged } : {}),
    })) : [],
    ...(isRecord(payload.sourceStatus) ? {
      sourceStatus: {
        freeGames: payload.sourceStatus.freeGames === 'fulfilled' ? 'fulfilled' as const : 'rejected' as const,
        ai: payload.sourceStatus.ai === 'fulfilled' ? 'fulfilled' as const : 'rejected' as const,
      },
    } : {}),
  };
}