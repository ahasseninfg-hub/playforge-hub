import { createClient } from '@supabase/supabase-js';
import { supabase } from './supabaseClient';

export interface StudioQuota {
  used: number;
  max: number;
  remaining: number;
  baseLimit: number;
  bonusCreditsEarned: number;
  monthlyBonusUsed: number;
  monthlyBonusCap: number;
  nextMilestoneHint: string;
  newlyAwarded: string[];
}

export interface StudioGenerationPayload {
  prompt: string;
  titleHint: string;
  genre: string;
  language: 'ar' | 'en';
  mode?: 'generate' | 'remix';
  sourceSlug?: string;
  playerMode?: 'single' | 'local_2p';
  jamTheme?: string;
}

export interface StudioGenerationResult {
  html: string;
  quota: StudioQuota;
  model: string;
  draftId: string;
  polishesRemaining: number;
}

export type StudioPolishPreset =
  | 'mobile_controls'
  | 'speed_balance'
  | 'visual_juice'
  | 'arabic_rtl'
  | 'score_bridge';

export interface StudioPolishPayload {
  draftId: string;
  html: string;
  language: 'ar' | 'en';
  preset?: StudioPolishPreset;
  customFix?: string;
  playerMode?: 'single' | 'local_2p';
}

export type StudioServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'INVALID_PROMPT'
  | 'QUOTA_EXCEEDED'
  | 'QUOTA_UNAVAILABLE'
  | 'INVALID_HTML'
  | 'INVALID_SOURCE'
  | 'POLISH_LIMIT_REACHED'
  | 'POLISH_FAILED'
  | 'GENERATION_FAILED'
  | 'SERVICE_UNAVAILABLE';

export class StudioServiceError extends Error {
  constructor(public readonly code: StudioServiceErrorCode) {
    super(code);
    this.name = 'StudioServiceError';
  }
}

export const DEFAULT_STUDIO_QUOTA: StudioQuota = {
  used: 0,
  max: 2,
  remaining: 2,
  baseLimit: 2,
  bonusCreditsEarned: 0,
  monthlyBonusUsed: 0,
  monthlyBonusCap: 5,
  nextMilestoneHint: 'publish_a_game',
  newlyAwarded: [],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeCreditSnapshot(value: unknown): StudioQuota | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (!isRecord(candidate)) return null;
  const baseLimit = candidate.base_limit;
  const used = candidate.used_generations;
  const bonus = candidate.bonus_credits_earned;
  const remaining = candidate.remaining_credits;
  const monthlyUsed = candidate.monthly_bonus_used;
  const monthlyCap = candidate.monthly_bonus_cap;
  if ([baseLimit, used, bonus, remaining, monthlyUsed, monthlyCap].some((item) => typeof item !== 'number')) {
    return null;
  }
  return {
    used: used as number,
    max: (baseLimit as number) + (bonus as number),
    remaining: remaining as number,
    baseLimit: baseLimit as number,
    bonusCreditsEarned: bonus as number,
    monthlyBonusUsed: monthlyUsed as number,
    monthlyBonusCap: monthlyCap as number,
    nextMilestoneHint: typeof candidate.next_milestone_hint === 'string'
      ? candidate.next_milestone_hint
      : 'publish_a_game',
    newlyAwarded: Array.isArray(candidate.newly_awarded)
      ? candidate.newly_awarded.filter((item): item is string => typeof item === 'string')
      : [],
  };
}

export async function getUserStudioQuota(userId: string): Promise<StudioQuota> {
  if (!supabase) throw new StudioServiceError('SERVICE_UNAVAILABLE');
  if (!userId.trim()) throw new StudioServiceError('AUTH_REQUIRED');
  let sessionResult: Awaited<ReturnType<typeof supabase.auth.getSession>>;
  try {
    sessionResult = await supabase.auth.getSession();
    if (sessionResult.error) throw sessionResult.error;
    let session = sessionResult.data.session;
    if (!session || session.user.id !== userId) throw new StudioServiceError('AUTH_REQUIRED');
    if (session.expires_at && session.expires_at * 1000 < Date.now() + 60_000) {
      const refreshed = await supabase.auth.refreshSession();
      if (refreshed.error || !refreshed.data.session || refreshed.data.session.user.id !== userId) {
        throw new StudioServiceError('AUTH_REQUIRED');
      }
      session = refreshed.data.session;
    }
    const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/+$/, '');
    const key = (
      import.meta.env.VITE_SUPABASE_ANON_KEY ||
      import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      import.meta.env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY
    ) as string | undefined;
    if (!url || !key || !session.access_token) throw new StudioServiceError('SERVICE_UNAVAILABLE');
    const quotaClient = createClient(url, key.trim(), {
      global: { headers: { Authorization: `Bearer ${session.access_token}` } },
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    });
    const { data, error } = await quotaClient.rpc('sync_and_get_studio_credits');
    if (error) {
      if (error.code === 'PGRST301' || error.code === '401') throw new StudioServiceError('AUTH_REQUIRED');
      throw new StudioServiceError('QUOTA_UNAVAILABLE');
    }
    const quota = normalizeCreditSnapshot(data);
    if (!quota) throw new StudioServiceError('QUOTA_UNAVAILABLE');
    return quota;
  } catch (error) {
    if (error instanceof StudioServiceError) throw error;
    throw new StudioServiceError('QUOTA_UNAVAILABLE');
  }
}

function isStudioServiceErrorCode(value: unknown): value is StudioServiceErrorCode {
  return value === 'AUTH_REQUIRED' ||
    value === 'INVALID_PROMPT' ||
    value === 'QUOTA_EXCEEDED' ||
    value === 'QUOTA_UNAVAILABLE' ||
    value === 'INVALID_HTML' ||
    value === 'INVALID_SOURCE' ||
    value === 'POLISH_LIMIT_REACHED' ||
    value === 'POLISH_FAILED' ||
    value === 'GENERATION_FAILED' ||
    value === 'SERVICE_UNAVAILABLE';
}

export async function generateGameWithAI(
  payload: StudioGenerationPayload,
  accessToken: string
): Promise<StudioGenerationResult> {
  const result = await postStudioRequest(payload, accessToken, 'GENERATION_FAILED');
  if (
    !isRecord(result) ||
    typeof result.html !== 'string' ||
    typeof result.model !== 'string' ||
    typeof result.draftId !== 'string' ||
    typeof result.polishesRemaining !== 'number'
  ) {
    throw new StudioServiceError('GENERATION_FAILED');
  }
  const quota = normalizeGenerationQuota(result.quota);
  if (!quota) throw new StudioServiceError('GENERATION_FAILED');
  return { html: result.html, model: result.model, quota, draftId: result.draftId, polishesRemaining: result.polishesRemaining };
}

export async function polishGameWithAI(
  payload: StudioPolishPayload,
  accessToken: string
): Promise<{ html: string; polishesRemaining: number }> {
  const result = await postStudioRequest({ ...payload, mode: 'polish' }, accessToken, 'POLISH_FAILED');
  if (!isRecord(result) || typeof result.html !== 'string' || typeof result.polishesRemaining !== 'number') {
    throw new StudioServiceError('POLISH_FAILED');
  }
  return { html: result.html, polishesRemaining: result.polishesRemaining };
}

async function postStudioRequest(
  payload: object,
  accessToken: string,
  fallbackCode: StudioServiceErrorCode
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch('/api/studio-generate', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new StudioServiceError('SERVICE_UNAVAILABLE');
  }

  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new StudioServiceError(fallbackCode);
  }

  if (!response.ok) {
    const errorCode =
      typeof result === 'object' && result !== null && 'error' in result
        ? result.error
        : undefined;
    throw new StudioServiceError(isStudioServiceErrorCode(errorCode) ? errorCode : fallbackCode);
  }
  return result;
}

function normalizeGenerationQuota(value: unknown): StudioQuota | null {
  if (!isRecord(value) || typeof value.used !== 'number' || typeof value.max !== 'number' || typeof value.remaining !== 'number') {
    return null;
  }
  return {
    ...DEFAULT_STUDIO_QUOTA,
    used: value.used,
    max: value.max,
    remaining: value.remaining,
    baseLimit: typeof value.baseLimit === 'number' ? value.baseLimit : 2,
    bonusCreditsEarned: typeof value.bonusCreditsEarned === 'number' ? value.bonusCreditsEarned : 0,
    monthlyBonusUsed: typeof value.monthlyBonusUsed === 'number' ? value.monthlyBonusUsed : 0,
    monthlyBonusCap: typeof value.monthlyBonusCap === 'number' ? value.monthlyBonusCap : 5,
    nextMilestoneHint: typeof value.nextMilestoneHint === 'string' ? value.nextMilestoneHint : DEFAULT_STUDIO_QUOTA.nextMilestoneHint,
    newlyAwarded: Array.isArray(value.newlyAwarded)
      ? value.newlyAwarded.filter((item): item is string => typeof item === 'string')
      : [],
  };
}