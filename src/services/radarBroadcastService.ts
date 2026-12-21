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
  translationStatus?: string;
  translationErrorCode?: string;
}

export interface RadarBroadcastItem {
  item_key: string;
  category: RadarBroadcastLog['category'];
  title: string;
  target_url: string;
  summary: string;
  image: string;
  translated?: boolean;
  translationStatus?: string;
  translationErrorCode?: string;
  providerUsed?: string;
}

export interface RadarTranslationAttempt {
  provider: 'gemini' | 'groq' | 'openrouter';
  status: 'translated_ok' | 'failed' | 'skipped';
  errorCode?: string;
  latencyMs: number;
  model?: string;
  endpointPath?: string;
  upstreamMessage?: string;
}

export interface RadarTranslationTestResult {
  ok: boolean;
  providerUsed: string | null;
  modelUsed: string | null;
  translatedTitle: string;
  translatedSummary: string;
  attempts: RadarTranslationAttempt[];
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

export interface ManualNewsBotSettings {
  slug: string;
  preset: string;
  headerTitle: string;
  emoji: string;
  buttonLabel: string;
  message: string;
  attachImage: boolean;
  channels: { telegram: boolean; discord: boolean };
  confirmResend?: boolean;
  article?: {
    id?: string;
    slug: string;
    sourceName: string;
    titleAr: string;
    titleEn: string;
    summaryAr: string;
    officialUrl: string;
    imageUrl?: string | null;
  };
}

export interface ManualNewsBotResult {
  item_key: string;
  title: string;
  telegramConfigured: boolean;
  discordConfigured: boolean;
  telegramSent: boolean;
  discordSent: boolean;
  photoSent: boolean;
  logged: boolean;
  broadcastCount: number;
  translationStatus: string;
  warningCode?: string;
  existing?: { sent_at?: string; telegram_sent?: boolean; discord_sent?: boolean };
}

export interface ManualNewsBotStatus {
  item_key: string;
  sent_at: string;
  telegram_sent: boolean;
  discord_sent: boolean;
}

export class RadarBroadcastRequestError extends Error {
  constructor(message: string, readonly code?: string, readonly details?: Record<string, unknown>) {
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
      ...(isRecord(row.metadata) && typeof row.metadata.translationStatus === 'string'
        ? { translationStatus: row.metadata.translationStatus }
        : {}),
      ...(isRecord(row.metadata) && typeof row.metadata.translationErrorCode === 'string'
        ? { translationErrorCode: row.metadata.translationErrorCode }
        : {}),
      ...(isRecord(row.metadata) && typeof row.metadata.providerUsed === 'string'
        ? { providerUsed: row.metadata.providerUsed }
        : {}),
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
    throw new RadarBroadcastRequestError(error, code, isRecord(payload) && isRecord(payload.existing) ? payload.existing : undefined);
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
      ...(typeof item.translationStatus === 'string' ? { translationStatus: item.translationStatus } : {}),
      ...(typeof item.translationErrorCode === 'string' ? { translationErrorCode: item.translationErrorCode } : {}),
      ...(typeof item.providerUsed === 'string' ? { providerUsed: item.providerUsed } : {}),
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

export async function testRadarTranslation(): Promise<RadarTranslationTestResult> {
  if (!supabase) throw new Error('RADAR_SERVICE_UNAVAILABLE');
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (sessionError || !accessToken) throw new Error('RADAR_AUTH_REQUIRED');
  let response: Response;
  try {
    response = await fetch('/api/broadcast-radar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ action: 'test_translation' }),
    });
  } catch {
    throw new Error('RADAR_REQUEST_FAILED');
  }
  let payload: unknown;
  try { payload = await response.json(); } catch { payload = null; }
  if (!response.ok || !isRecord(payload)) {
    const message = isRecord(payload) && typeof payload.error === 'string' ? payload.error : 'RADAR_REQUEST_FAILED';
    const code = isRecord(payload) && typeof payload.code === 'string' && /^[a-z0-9_]{1,60}$/i.test(payload.code) ? payload.code : undefined;
    throw new RadarBroadcastRequestError(message, code);
  }
  const attempts = Array.isArray(payload.attempts) ? payload.attempts.flatMap((attempt) => {
    if (!isRecord(attempt) || (attempt.provider !== 'gemini' && attempt.provider !== 'groq' && attempt.provider !== 'openrouter')
      || (attempt.status !== 'translated_ok' && attempt.status !== 'failed' && attempt.status !== 'skipped')
      || typeof attempt.latencyMs !== 'number') return [];
    return [{
      provider: attempt.provider,
      status: attempt.status,
      latencyMs: attempt.latencyMs,
      ...(typeof attempt.errorCode === 'string' ? { errorCode: attempt.errorCode } : {}),
      ...(typeof attempt.model === 'string' ? { model: attempt.model } : {}),
      ...(typeof attempt.endpointPath === 'string' && /^\/[a-zA-Z0-9._:/-]{1,120}$/.test(attempt.endpointPath) ? { endpointPath: attempt.endpointPath } : {}),
      ...(typeof attempt.upstreamMessage === 'string' ? { upstreamMessage: attempt.upstreamMessage.slice(0, 140) } : {}),
    } satisfies RadarTranslationAttempt];
  }) : [];
  return {
    ok: payload.ok === true,
    providerUsed: typeof payload.providerUsed === 'string' ? payload.providerUsed : null,
    modelUsed: typeof payload.modelUsed === 'string' ? payload.modelUsed : null,
    translatedTitle: typeof payload.translatedTitle === 'string' ? payload.translatedTitle : '',
    translatedSummary: typeof payload.translatedSummary === 'string' ? payload.translatedSummary : '',
    attempts,
  };
}

async function postManualNewsAction(input: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (!supabase) throw new Error('RADAR_SERVICE_UNAVAILABLE');
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (sessionError || !accessToken) throw new Error('RADAR_AUTH_REQUIRED');
  const response = await fetch('/api/broadcast-radar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify(input),
  });
  let payload: unknown;
  try { payload = await response.json(); } catch { payload = null; }
  if (!response.ok || !isRecord(payload)) {
    const message = isRecord(payload) && typeof payload.error === 'string' ? payload.error : 'RADAR_REQUEST_FAILED';
    const code = isRecord(payload) && typeof payload.code === 'string' && /^[a-z0-9_]{1,60}$/i.test(payload.code) ? payload.code : undefined;
    throw new RadarBroadcastRequestError(message, code, isRecord(payload) && isRecord(payload.existing) ? payload.existing : undefined);
  }
  return payload;
}

export async function publishManualAiNews(input: ManualNewsBotSettings): Promise<ManualNewsBotResult> {
  const payload = await postManualNewsAction({ action: 'publish_custom_news', ...input });
  return {
    item_key: typeof payload.item_key === 'string' ? payload.item_key : `manual_ai_news:${input.slug}`,
    title: typeof payload.title === 'string' ? payload.title : '',
    telegramConfigured: payload.telegramConfigured === true,
    discordConfigured: payload.discordConfigured === true,
    telegramSent: payload.telegramSent === true,
    discordSent: payload.discordSent === true,
    photoSent: payload.photoSent === true,
    logged: payload.logged === true,
    broadcastCount: typeof payload.broadcastCount === 'number' ? payload.broadcastCount : 0,
    translationStatus: typeof payload.translationStatus === 'string' ? payload.translationStatus : 'manual_arabic',
    ...(typeof payload.warningCode === 'string' ? { warningCode: payload.warningCode } : {}),
  };
}

export async function getManualAiNewsBotStatuses(slugs: string[]): Promise<ManualNewsBotStatus[]> {
  const payload = await postManualNewsAction({ action: 'check_custom_news', slugs });
  return Array.isArray(payload.statuses) ? payload.statuses.flatMap((status) => {
    if (!isRecord(status) || typeof status.item_key !== 'string' || typeof status.sent_at !== 'string') return [];
    return [{
      item_key: status.item_key,
      sent_at: status.sent_at,
      telegram_sent: status.telegram_sent === true,
      discord_sent: status.discord_sent === true,
    }];
  }) : [];
}