import { supabase } from './supabaseClient';

export type SeoRebuildReason =
  | 'submission-approved'
  | 'developer-game-saved'
  | 'developer-game-visibility'
  | 'web-game-saved'
  | 'web-game-visibility'
  | 'web-game-deleted'
  | 'manual';

export type SeoRebuildResult = {
  triggered: boolean;
  reason?: string;
  retryAfterSec?: number;
  jobId?: string;
  httpStatus?: number;
};

const SAFE_REASONS = new Set([
  'DEPLOY_HOOK_NOT_CONFIGURED',
  'COOLDOWN_ACTIVE',
  'DEPLOY_HOOK_URL_INVALID',
  'VERCEL_DEPLOY_HOOK_FAILED',
  'DEPLOY_HOOK_TIMEOUT',
  'DEPLOY_HOOK_REQUEST_FAILED',
  'AUTH_SESSION_UNAVAILABLE',
  'ADMIN_AUTHORIZATION_UNAVAILABLE',
  'ADMIN_SCOPE_REQUIRED',
  'REBUILD_REQUEST_FAILED',
]);

export async function triggerSeoRebuild(input: {
  reason: SeoRebuildReason;
  force?: boolean;
}): Promise<SeoRebuildResult> {
  try {
    if (!supabase) return { triggered: false, reason: 'AUTH_SESSION_UNAVAILABLE' };
    const { data, error } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (error || !token) return { triggered: false, reason: 'AUTH_SESSION_UNAVAILABLE' };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    let response: Response;
    try {
      response = await fetch('/api/game-submission-notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ mode: 'seo_rebuild_trigger', reason: input.reason, force: input.force === true }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }
    let payload: Record<string, unknown> = {};
    try {
      const body: unknown = await response.json();
      if (typeof body === 'object' && body !== null && !Array.isArray(body)) payload = body as Record<string, unknown>;
    } catch {
      // An unreadable response is reported safely below.
    }
    if (!response.ok) {
      const reason = typeof payload.error === 'string' && SAFE_REASONS.has(payload.error)
        ? payload.error
        : 'REBUILD_REQUEST_FAILED';
      return { triggered: false, reason, httpStatus: response.status };
    }
    const reason = typeof payload.reason === 'string' && SAFE_REASONS.has(payload.reason) ? payload.reason : undefined;
    const retryAfterSec = Number.isInteger(payload.retryAfterSec) && Number(payload.retryAfterSec) > 0
      ? Number(payload.retryAfterSec)
      : undefined;
    const jobId = typeof payload.jobId === 'string' && /^[A-Za-z0-9._-]{1,200}$/.test(payload.jobId)
      ? payload.jobId
      : undefined;
    return { triggered: payload.triggered === true, ...(reason ? { reason } : {}), ...(retryAfterSec ? { retryAfterSec } : {}), ...(jobId ? { jobId } : {}) };
  } catch {
    return { triggered: false, reason: 'REBUILD_REQUEST_FAILED' };
  }
}