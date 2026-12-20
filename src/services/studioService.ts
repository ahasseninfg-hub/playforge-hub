import { supabase } from './supabaseClient';

export interface StudioQuota {
  used: number;
  max: number;
  remaining: number;
}

export interface StudioGenerationPayload {
  prompt: string;
  titleHint: string;
  genre: string;
  language: 'ar' | 'en';
}

export interface StudioGenerationResult {
  html: string;
  quota: StudioQuota;
  model: string;
}

export type StudioServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'INVALID_PROMPT'
  | 'QUOTA_EXCEEDED'
  | 'QUOTA_UNAVAILABLE'
  | 'INVALID_HTML'
  | 'GENERATION_FAILED'
  | 'SERVICE_UNAVAILABLE';

export class StudioServiceError extends Error {
  constructor(public readonly code: StudioServiceErrorCode) {
    super(code);
    this.name = 'StudioServiceError';
  }
}

const DEFAULT_QUOTA: StudioQuota = { used: 0, max: 2, remaining: 2 };

export async function getUserStudioQuota(userId: string): Promise<StudioQuota> {
  if (!supabase) throw new StudioServiceError('SERVICE_UNAVAILABLE');

  const { data, error } = await supabase
    .from('user_studio_quotas')
    .select('used, max_generations')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new StudioServiceError('QUOTA_UNAVAILABLE');
  if (!data) return { ...DEFAULT_QUOTA };

  const max = typeof data.max_generations === 'number' ? data.max_generations : 2;
  const used = typeof data.used === 'number' ? data.used : 0;
  return { used, max, remaining: Math.max(0, max - used) };
}

function isStudioServiceErrorCode(value: unknown): value is StudioServiceErrorCode {
  return value === 'AUTH_REQUIRED' ||
    value === 'INVALID_PROMPT' ||
    value === 'QUOTA_EXCEEDED' ||
    value === 'QUOTA_UNAVAILABLE' ||
    value === 'INVALID_HTML' ||
    value === 'GENERATION_FAILED' ||
    value === 'SERVICE_UNAVAILABLE';
}

export async function generateGameWithAI(
  payload: StudioGenerationPayload,
  accessToken: string
): Promise<StudioGenerationResult> {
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
    throw new StudioServiceError('GENERATION_FAILED');
  }

  if (!response.ok) {
    const errorCode =
      typeof result === 'object' && result !== null && 'error' in result
        ? result.error
        : undefined;
    throw new StudioServiceError(
      isStudioServiceErrorCode(errorCode) ? errorCode : 'GENERATION_FAILED'
    );
  }

  if (
    typeof result !== 'object' ||
    result === null ||
    !('html' in result) ||
    typeof result.html !== 'string' ||
    !('model' in result) ||
    typeof result.model !== 'string' ||
    !('quota' in result) ||
    typeof result.quota !== 'object' ||
    result.quota === null ||
    !('used' in result.quota) ||
    typeof result.quota.used !== 'number' ||
    !('max' in result.quota) ||
    typeof result.quota.max !== 'number' ||
    !('remaining' in result.quota) ||
    typeof result.quota.remaining !== 'number'
  ) {
    throw new StudioServiceError('GENERATION_FAILED');
  }

  return {
    html: result.html,
    model: result.model,
    quota: {
      used: result.quota.used,
      max: result.quota.max,
      remaining: result.quota.remaining,
    },
  };
}