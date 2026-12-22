interface NotifyRequest {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface NotifyResponse {
  setHeader(name: string, value: string): void;
  status(code: number): NotifyResponse;
  json(body: unknown): void;
}

type JsonRecord = Record<string, unknown>;

interface RuntimeEnvironment {
  process?: { env?: Record<string, string | undefined> };
}

const MAX_BODY_BYTES = 16_000;

function env(name: string): string {
  const raw = (globalThis as typeof globalThis & RuntimeEnvironment).process?.env?.[name];
  if (typeof raw !== 'string') return '';
  let value = raw.trim();
  if (value.length >= 2 && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))) value = value.slice(1, -1).trim();
  return value;
}

function baseUrl(): string {
  return (env('SUPABASE_URL') || env('VITE_SUPABASE_URL')).replace(/\/+$/, '').replace(/(?:\/rest\/v1)+$/i, '').replace(/\/+$/, '');
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getHeader(request: NotifyRequest, name: string): string {
  const headers = request.headers ?? {};
  const value = headers[name] ?? headers[name.toLowerCase()] ?? headers[name.toUpperCase()];
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function safeHttps(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2048 || /javascript:|data:|iframe|embed/i.test(value)) return false;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    const ipv4 = host.split('.').map(Number);
    const privateIpv4 = ipv4.length === 4 && ipv4.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)
      && (ipv4[0] === 0 || ipv4[0] === 10 || ipv4[0] === 127 || (ipv4[0] === 169 && ipv4[1] === 254)
        || (ipv4[0] === 172 && ipv4[1] >= 16 && ipv4[1] <= 31) || (ipv4[0] === 192 && ipv4[1] === 168));
    return url.protocol === 'https:' && !url.username && !url.password && (!url.port || url.port === '443')
      && !privateIpv4 && host !== 'localhost' && !host.endsWith('.localhost') && !host.endsWith('.local')
      && !host.endsWith('.internal') && !host.endsWith('.test') && host !== '::1'
      && !host.startsWith('fc') && !host.startsWith('fd') && !host.startsWith('fe80:');
  } catch { return false; }
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 5000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try { return await fetch(url, { ...init, signal: controller.signal }); }
  finally { clearTimeout(timer); }
}

function respond(response: NotifyResponse, status: number, body: unknown): void {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.status(status).json(body);
}

function getRequiredScope(platform: string): string | null {
  if (platform === 'pc') return 'manage_pc_games';
  if (platform === 'mobile') return 'manage_mobile_games';
  if (platform === 'web') return 'manage_web_games';
  return null;
}

function getResendErrorCode(status: number): string {
  if (status === 400 || status === 422) return 'sender_or_message_rejected';
  if (status === 401 || status === 403) return 'sender_domain_or_address_not_verified';
  if (status === 429) return 'provider_rate_limited';
  if (status >= 500) return 'provider_temporarily_unavailable';
  return `provider_http_${status}`;
}

export default async function handler(request: NotifyRequest, response: NotifyResponse): Promise<void> {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    respond(response, 405, { error: 'METHOD_NOT_ALLOWED' });
    return;
  }
  const rawBody = typeof request.body === 'string' ? request.body : JSON.stringify(request.body ?? {});
  if (new TextEncoder().encode(rawBody).length > MAX_BODY_BYTES) { respond(response, 413, { error: 'PAYLOAD_TOO_LARGE' }); return; }
  let body: unknown = request.body;
  try { if (typeof body === 'string') body = JSON.parse(body); } catch { respond(response, 400, { error: 'INVALID_JSON' }); return; }
  if (!isRecord(body) || typeof body.submissionId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.submissionId)) {
    respond(response, 400, { error: 'INVALID_REQUEST' });
    return;
  }

  const authorization = getHeader(request, 'authorization');
  const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i);
  if (!tokenMatch) { respond(response, 401, { error: 'AUTH_REQUIRED' }); return; }
  const supabase = baseUrl();
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
  const publicKey = env('SUPABASE_ANON_KEY') || env('VITE_SUPABASE_ANON_KEY') || env('VITE_SUPABASE_PUBLISHABLE_KEY') || serviceKey;
  if (!supabase || !serviceKey || !publicKey) { respond(response, 503, { error: 'SUPABASE_NOT_CONFIGURED' }); return; }

  try {
    const authResponse = await fetchWithTimeout(`${supabase}/auth/v1/user`, {
      headers: { apikey: publicKey, Authorization: `Bearer ${tokenMatch[1]}`, Accept: 'application/json' },
    });
    if (!authResponse.ok) { respond(response, 401, { error: 'AUTH_INVALID' }); return; }
    const user = await authResponse.json() as JsonRecord;
    if (typeof user.id !== 'string' || typeof user.email !== 'string') { respond(response, 401, { error: 'AUTH_INVALID' }); return; }

    const submissionResponse = await fetchWithTimeout(`${supabase}/rest/v1/game_submissions?id=eq.${encodeURIComponent(body.submissionId)}&select=id,user_id,contact_email,platform,title,review_note,status,reviewed_by,game_url`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, Accept: 'application/json' },
    });
    if (!submissionResponse.ok) { respond(response, 503, { error: 'SUBMISSION_LOOKUP_FAILED' }); return; }
    const submissionRows = await submissionResponse.json() as unknown;
    const submission = Array.isArray(submissionRows) && isRecord(submissionRows[0]) ? submissionRows[0] : null;
    if (!submission || !['approved', 'rejected'].includes(String(submission.status))) {
      respond(response, 404, { error: 'REVIEW_NOT_FOUND' });
      return;
    }
    const scope = getRequiredScope(String(submission.platform));
    if (!scope) { respond(response, 400, { error: 'INVALID_PLATFORM' }); return; }
    const scopeResponse = await fetchWithTimeout(`${supabase}/rest/v1/rpc/has_admin_scope`, {
      method: 'POST',
      headers: { apikey: publicKey, Authorization: `Bearer ${tokenMatch[1]}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ required_scope: scope }),
    });
    if (!scopeResponse.ok) { respond(response, 403, { error: 'ADMIN_SCOPE_REQUIRED' }); return; }
    const allowed = await scopeResponse.json() as unknown;
    if (allowed !== true) { respond(response, 403, { error: 'ADMIN_SCOPE_REQUIRED' }); return; }

    const resendKey = env('RESEND_API_KEY');
    const from = env('RESEND_FROM_EMAIL') || 'PlayForge Hub <onboarding@resend.dev>';
    if (!resendKey) {
      const saved = await updateNotificationStatus(supabase, serviceKey, body.submissionId, 'skipped_not_configured');
      respond(response, 200, { ok: true, emailSent: false, emailStatus: 'skipped_not_configured', emailError: saved ? 'resend_not_configured' : 'notification_status_update_failed' });
      return;
    }
    if (typeof submission.contact_email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(submission.contact_email)) {
      const saved = await updateNotificationStatus(supabase, serviceKey, body.submissionId, 'failed');
      respond(response, 422, { error: 'CONTACT_EMAIL_INVALID', emailError: saved ? 'contact_email_invalid' : 'notification_status_update_failed' });
      return;
    }

    const title = escapeHtml(String(submission.title ?? 'your game').slice(0, 120));
    const approved = submission.status === 'approved';
    const note = escapeHtml(String(submission.review_note ?? '').slice(0, 2000));
    const gameUrl = safeHttps(submission.game_url) ? submission.game_url : 'https://www.playforgehub.me/developer-games';
    const html = approved
      ? `<div dir="rtl" style="font-family:Arial,sans-serif"><h1>تمت الموافقة على لعبتك</h1><p>تهانينا! تمت مراجعة <strong>${title}</strong> ونشرها على PlayForge Hub.</p><p><a href="${escapeHtml(gameUrl)}">افتح صفحة لعبتك</a></p><hr><p dir="ltr">Your game has been approved and published on PlayForge Hub.</p></div>`
      : `<div dir="rtl" style="font-family:Arial,sans-serif"><h1>تحديث بشأن طلب لعبتك</h1><p>لم تتم الموافقة على <strong>${title}</strong> حالياً.</p>${note ? `<p><strong>ملاحظة المراجعة:</strong> ${note}</p>` : ''}<p><a href="https://www.playforgehub.me/submit-game">راجع بيانات لعبتك وأرسلها مجدداً</a></p><hr><p dir="ltr">Your game submission was not approved at this time. Please review the notes and resubmit if appropriate.</p></div>`;
    let emailResponse: Response;
    try {
      emailResponse = await fetchWithTimeout('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: [submission.contact_email], subject: approved ? `PlayForge Hub: ${String(submission.title)} approved` : `PlayForge Hub: submission update for ${String(submission.title)}`, html }),
      }, 8000);
    } catch (error) {
      const providerError = error instanceof Error && error.name === 'AbortError' ? 'provider_timeout' : 'provider_network_error';
      const saved = await updateNotificationStatus(supabase, serviceKey, body.submissionId, 'failed').catch(() => false);
      respond(response, 200, { ok: true, emailSent: false, emailStatus: 'failed', emailError: saved ? providerError : `${providerError};notification_status_update_failed` });
      return;
    }
    if (!emailResponse.ok) {
      const providerError = getResendErrorCode(emailResponse.status);
      const saved = await updateNotificationStatus(supabase, serviceKey, body.submissionId, 'failed');
      const emailError = saved ? providerError : `${providerError};notification_status_update_failed`;
      respond(response, 200, { ok: true, emailSent: false, emailStatus: 'failed', providerStatus: emailResponse.status, emailError });
      return;
    }
    const saved = await updateNotificationStatus(supabase, serviceKey, body.submissionId, 'sent');
    respond(response, 200, { ok: true, emailSent: true, emailStatus: 'sent', emailError: saved ? null : 'notification_status_update_failed' });
  } catch (error) {
    console.error('[game-submission-notify] request failed', { code: error instanceof Error && error.name === 'AbortError' ? 'upstream_timeout' : 'upstream_failure' });
    respond(response, 503, { error: 'NOTIFICATION_TEMPORARILY_UNAVAILABLE' });
  }
}

async function updateNotificationStatus(base: string, key: string, id: string, status: string): Promise<boolean> {
  const response = await fetchWithTimeout(`${base}/rest/v1/game_submissions?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ email_notification_status: status }),
  });
  return response.ok;
}