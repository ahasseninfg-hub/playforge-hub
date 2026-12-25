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

function safePlayForgeHubUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && ['playforgehub.me', 'www.playforgehub.me'].includes(url.hostname.toLowerCase())
      && !url.username && !url.password;
  } catch { return false; }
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
  if (!isRecord(body)) {
    respond(response, 400, { error: 'INVALID_REQUEST' });
    return;
  }
  const supportTicketId = typeof body.supportTicketId === 'string' ? body.supportTicketId : '';
  const submissionId = typeof body.submissionId === 'string' ? body.submissionId : '';
  const decision = body.decision;
  const isDeveloperRightsDecision = Boolean(supportTicketId);
  if (isDeveloperRightsDecision
    ? !/^[0-9a-f-]{36}$/i.test(supportTicketId) || !['claim', 'remove', 'reject'].includes(String(decision))
    : !/^[0-9a-f-]{36}$/i.test(submissionId)) {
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

    if (isDeveloperRightsDecision) {
      await sendDeveloperRightsDecisionEmail(
        supabase,
        serviceKey,
        publicKey,
        tokenMatch[1],
        supportTicketId,
        decision as 'claim' | 'remove' | 'reject',
        response,
      );
      return;
    }

    const submissionResponse = await fetchWithTimeout(`${supabase}/rest/v1/game_submissions?id=eq.${encodeURIComponent(submissionId)}&select=id,user_id,contact_email,platform,title,review_note,status,reviewed_by,game_url`, {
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
      const saved = await updateNotificationStatus(supabase, serviceKey, submissionId, 'skipped_not_configured');
      respond(response, 200, { ok: true, emailSent: false, emailStatus: 'skipped_not_configured', emailError: saved ? 'resend_not_configured' : 'notification_status_update_failed' });
      return;
    }
    if (typeof submission.contact_email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(submission.contact_email)) {
      const saved = await updateNotificationStatus(supabase, serviceKey, submissionId, 'failed');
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
      const saved = await updateNotificationStatus(supabase, serviceKey, submissionId, 'failed').catch(() => false);
      respond(response, 200, { ok: true, emailSent: false, emailStatus: 'failed', emailError: saved ? providerError : `${providerError};notification_status_update_failed` });
      return;
    }
    if (!emailResponse.ok) {
      const providerError = getResendErrorCode(emailResponse.status);
      const saved = await updateNotificationStatus(supabase, serviceKey, submissionId, 'failed');
      const emailError = saved ? providerError : `${providerError};notification_status_update_failed`;
      respond(response, 200, { ok: true, emailSent: false, emailStatus: 'failed', providerStatus: emailResponse.status, emailError });
      return;
    }
    const saved = await updateNotificationStatus(supabase, serviceKey, submissionId, 'sent');
    respond(response, 200, { ok: true, emailSent: true, emailStatus: 'sent', emailError: saved ? null : 'notification_status_update_failed' });
  } catch (error) {
    console.error('[game-submission-notify] request failed', { code: error instanceof Error && error.name === 'AbortError' ? 'upstream_timeout' : 'upstream_failure' });
    respond(response, 503, { error: 'NOTIFICATION_TEMPORARILY_UNAVAILABLE' });
  }
}

async function sendDeveloperRightsDecisionEmail(
  base: string,
  serviceKey: string,
  publicKey: string,
  accessToken: string,
  ticketId: string,
  decision: 'claim' | 'remove' | 'reject',
  response: NotifyResponse,
): Promise<void> {
  const accessResponse = await fetchWithTimeout(`${base}/rest/v1/rpc/can_access_support_tickets`, {
    method: 'POST',
    headers: { apikey: publicKey, Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({}),
  });
  if (!accessResponse.ok || await accessResponse.json() !== true) {
    respond(response, 403, { error: 'SUPPORT_INBOX_ACCESS_REQUIRED' });
    return;
  }

  const ticketResponse = await fetchWithTimeout(`${base}/rest/v1/support_tickets?id=eq.${encodeURIComponent(ticketId)}&select=id,email,details,status,resolution_action,resolution_game_title,resolution_game_url,resolution_target_username,resolution_note,resolution_language,resolution_email_status`, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, Accept: 'application/json' },
  });
  if (!ticketResponse.ok) { respond(response, 503, { error: 'SUPPORT_TICKET_LOOKUP_FAILED' }); return; }
  const ticketRows = await ticketResponse.json() as unknown;
  const ticket = Array.isArray(ticketRows) && isRecord(ticketRows[0]) ? ticketRows[0] : null;
  const expectedStatus = decision === 'reject' ? 'rejected' : 'resolved';
  if (!ticket || ticket.status !== expectedStatus || ticket.resolution_action !== decision
    || typeof ticket.details !== 'string' || !/^\[(?:Developer Rights - (?:Claim|Removal)|حقوق المطورين - (?:نقل ملكية|طلب إزالة))\]/.test(ticket.details)) {
    respond(response, 409, { error: 'DEVELOPER_RIGHTS_DECISION_NOT_RECORDED' });
    return;
  }
  if (ticket.resolution_email_status === 'sent') {
    respond(response, 200, { ok: true, emailSent: true, emailStatus: 'sent', emailError: null });
    return;
  }
  if (ticket.resolution_email_status === 'sending') {
    respond(response, 409, { error: 'EMAIL_DELIVERY_ALREADY_IN_PROGRESS' });
    return;
  }
  if (typeof ticket.email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ticket.email)) {
    respond(response, 422, { error: 'CONTACT_EMAIL_INVALID' });
    return;
  }

  const resendKey = env('RESEND_API_KEY');
  const from = env('RESEND_FROM_EMAIL') || 'PlayForge Hub <onboarding@resend.dev>';
  if (!resendKey) {
    const saved = await updateDeveloperRightsEmailStatus(base, serviceKey, ticketId, 'skipped_not_configured');
    respond(response, 200, { ok: true, emailSent: false, emailStatus: 'skipped_not_configured', emailError: saved ? 'resend_not_configured' : 'notification_status_update_failed' });
    return;
  }

  const reserved = await reserveDeveloperRightsEmailSend(base, serviceKey, ticketId);
  if (!reserved) {
    respond(response, 409, { error: 'EMAIL_DELIVERY_ALREADY_IN_PROGRESS' });
    return;
  }

  const plainTitle = String(ticket.resolution_game_title ?? 'your game').replace(/[\r\n\t]+/g, ' ').slice(0, 120);
  const title = escapeHtml(plainTitle);
  const username = escapeHtml(String(ticket.resolution_target_username ?? '').replace(/^@/, '').slice(0, 80));
  const note = escapeHtml(String(ticket.resolution_note ?? '').slice(0, 500));
  const language = ticket.resolution_language === 'ar' || /^\[حقوق المطورين/.test(ticket.details) ? 'ar' : 'en';
  const gameUrl = safePlayForgeHubUrl(ticket.resolution_game_url) ? ticket.resolution_game_url : null;
  const gameLink = gameUrl
    ? `<p><a href="${escapeHtml(gameUrl)}">${language === 'ar' ? 'افتح صفحة اللعبة على PlayForge Hub' : 'Open the game page on PlayForge Hub'}</a></p>`
    : '';
  let subject: string;
  let html: string;
  if (decision === 'claim') {
    subject = language === 'ar' ? `PlayForge Hub: تمت الموافقة على نقل ملكية ${plainTitle}` : `PlayForge Hub: ownership transfer approved for ${plainTitle}`;
    html = language === 'ar'
      ? `<div dir="rtl" style="font-family:Arial,sans-serif"><h1>تمت الموافقة على نقل الملكية</h1><p>تمت الموافقة على طلبك ونقل ملكية <strong>${title}</strong> على PlayForge Hub إلى <bdi dir="ltr">@${username}</bdi>.</p>${gameLink}<p>شكراً لمساعدتك في الحفاظ على دقة صفحات الألعاب.</p></div>`
      : `<div dir="ltr" style="font-family:Arial,sans-serif"><h1>Ownership transfer approved</h1><p>Your request was approved, and ownership of <strong>${title}</strong> on PlayForge Hub has been transferred to <bdi>@${username}</bdi>.</p>${gameLink}<p>Thank you for helping us keep game listings accurate.</p></div>`;
  } else if (decision === 'remove') {
    subject = language === 'ar' ? `PlayForge Hub: تمت إزالة ${plainTitle}` : `PlayForge Hub: ${plainTitle} has been removed`;
    html = language === 'ar'
      ? `<div dir="rtl" style="font-family:Arial,sans-serif"><h1>تمت إزالة اللعبة</h1><p>تمت الموافقة على طلبك وإزالة <strong>${title}</strong> من PlayForge Hub.</p><p>شكراً لإبلاغنا ومساعدتنا في إدارة صفحات الألعاب.</p></div>`
      : `<div dir="ltr" style="font-family:Arial,sans-serif"><h1>Game removal completed</h1><p>Your request was approved, and <strong>${title}</strong> has been removed from PlayForge Hub.</p><p>Thank you for contacting us.</p></div>`;
  } else {
    subject = language === 'ar' ? `PlayForge Hub: تحديث بشأن طلب حقوق المطوّر للعبة ${plainTitle}` : `PlayForge Hub: update on your Developer Rights request for ${plainTitle}`;
    const reason = note
      ? `<p><strong>${language === 'ar' ? 'السبب:' : 'Reason:'}</strong> ${note}</p>`
      : `<p>${language === 'ar'
        ? 'لم نتمكن من اعتماد الطلب حالياً. يمكنك إعادة التقديم مع لقطة أوضح تُظهر لوحة تحكم المطوّر الرسمية.'
        : 'We could not approve the request at this time. You are welcome to resubmit with a clearer screenshot showing the official developer dashboard.'}</p>`;
    const resubmitLink = `<p><a href="https://www.playforgehub.me/developer-rights">${language === 'ar' ? 'إعادة إرسال طلب حقوق المطوّر' : 'Resubmit a Developer Rights request'}</a></p>`;
    html = language === 'ar'
      ? `<div dir="rtl" style="font-family:Arial,sans-serif"><h1>تحديث بشأن طلب حقوق المطوّر</h1><p>لم تتم الموافقة على طلب حقوق المطوّر للعبة <strong>${title}</strong> في الوقت الحالي.</p>${reason}${resubmitLink}<p>شكراً لتفهمك.</p></div>`
      : `<div dir="ltr" style="font-family:Arial,sans-serif"><h1>Developer Rights request update</h1><p>Your Developer Rights request for <strong>${title}</strong> was not approved at this time.</p>${reason}${resubmitLink}<p>Thank you for understanding.</p></div>`;
  }

  let emailResponse: Response;
  try {
    emailResponse = await fetchWithTimeout('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [ticket.email], subject: subject.slice(0, 250), html }),
    }, 8000);
  } catch (error) {
    const providerError = error instanceof Error && error.name === 'AbortError' ? 'provider_timeout' : 'provider_network_error';
    const saved = await updateDeveloperRightsEmailStatus(base, serviceKey, ticketId, 'failed').catch(() => false);
    respond(response, 200, { ok: true, emailSent: false, emailStatus: 'failed', emailError: saved ? providerError : `${providerError};notification_status_update_failed` });
    return;
  }
  if (!emailResponse.ok) {
    const providerError = getResendErrorCode(emailResponse.status);
    const saved = await updateDeveloperRightsEmailStatus(base, serviceKey, ticketId, 'failed');
    respond(response, 200, { ok: true, emailSent: false, emailStatus: 'failed', providerStatus: emailResponse.status, emailError: saved ? providerError : `${providerError};notification_status_update_failed` });
    return;
  }
  const saved = await updateDeveloperRightsEmailStatus(base, serviceKey, ticketId, 'sent');
  respond(response, 200, { ok: true, emailSent: true, emailStatus: 'sent', emailError: saved ? null : 'notification_status_update_failed' });
}

async function updateNotificationStatus(base: string, key: string, id: string, status: string): Promise<boolean> {
  const response = await fetchWithTimeout(`${base}/rest/v1/game_submissions?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ email_notification_status: status }),
  });
  return response.ok;
}

async function updateDeveloperRightsEmailStatus(base: string, key: string, id: string, status: string): Promise<boolean> {
  const result = await fetchWithTimeout(`${base}/rest/v1/support_tickets?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ resolution_email_status: status }),
  });
  return result.ok;
}

async function reserveDeveloperRightsEmailSend(base: string, key: string, id: string): Promise<boolean> {
  const result = await fetchWithTimeout(`${base}/rest/v1/support_tickets?id=eq.${encodeURIComponent(id)}&resolution_email_status=in.(pending,failed,skipped_not_configured)`, {
    method: 'PATCH',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: JSON.stringify({ resolution_email_status: 'sending' }),
  });
  if (!result.ok) return false;
  const updatedRows = await result.json() as unknown;
  return Array.isArray(updatedRows) && updatedRows.length > 0;
}