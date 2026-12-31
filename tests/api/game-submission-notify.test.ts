import { beforeEach, describe, expect, it, vi } from 'vitest';
import handler from '../../api/game-submission-notify';

function responseWriter() {
  let statusCode = 200;
  const headers: Record<string, string> = {};
  let payload: unknown;
  const response = {
    setHeader: (name: string, value: string) => { headers[name] = value; },
    status: (code: number) => { statusCode = code; return response; },
    json: (body: unknown) => { payload = body; },
  };
  return { response, getStatus: () => statusCode, getBody: () => payload, headers };
}

const approvedSubmission = {
  id: '123e4567-e89b-12d3-a456-426614174000',
  user_id: 'developer-id',
  contact_email: 'dev@example.com',
  platform: 'web',
  title: '<script>alert("x")</script> Game',
  review_note: null,
  status: 'approved',
  reviewed_by: 'moderator-id',
  game_url: 'https://games.example.com/launch',
};

const developerRightsTicket = {
  id: '123e4567-e89b-12d3-a456-426614174001',
  email: 'official@studio.example',
  details: '[Developer Rights - Claim]\nGame Name/URL: Neon Sprint',
  status: 'resolved',
  resolution_action: 'claim',
  resolution_game_title: 'Neon Sprint',
  resolution_game_url: 'https://www.playforgehub.me/game/neon-sprint',
  resolution_target_username: 'neondev',
  resolution_note: null,
  resolution_language: 'en',
  resolution_email_status: 'pending',
};

function configureFetch(options: {
  scope?: boolean;
  featuredScope?: boolean;
  developerEmailScope?: boolean;
  owner?: boolean;
  duplicateEmail?: boolean;
  outreachLogs?: Array<{ created_at: string }>;
  polishResult?: { subject: string; bodyText: string };
  supportAccess?: boolean;
  supportLookupStatus?: number;
  supportLookupErrorCode?: string;
  supportLookupErrorMessage?: string;
  reviewedBy?: string;
  resendStatus?: number;
  resendThrow?: boolean;
  supportTicket?: Record<string, unknown>;
  featuredSubmission?: Record<string, unknown>;
  featuredSlot?: Record<string, unknown>;
  featuredSlotStatus?: number;
  featuredSlotErrorCode?: string;
  featuredSlotErrorMessage?: string;
  geminiNote?: string;
  submissionEmailRecord?: Record<string, unknown>;
  promotionRequest?: Record<string, unknown>;
  deployHookStatus?: number;
  deployHookThrow?: boolean;
} = {}) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const rows = [{
    ...approvedSubmission,
    developer_name: 'Indie House',
    published_route: '/game/star-trail',
    ...options.submissionEmailRecord,
    reviewed_by: options.reviewedBy ?? 'moderator-id',
  }];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.endsWith('/auth/v1/user')) return Response.json({ id: 'moderator-id', email: 'mod@example.com' });
    if (url.includes('/rest/v1/game_submissions?') && init?.method === 'PATCH') return Response.json({});
    if (url.includes('&select=id,contact_email,title,developer_name,published_route,status')) {
      return Response.json([options.featuredSubmission ?? {
        ...approvedSubmission,
        developer_name: 'Indie House',
        published_route: '/game/star-trail',
      }]);
    }
    if (url.includes('/rest/v1/game_submissions?')) return Response.json(rows);
    if (url.endsWith('/rest/v1/rpc/has_admin_scope')) {
      const body = JSON.parse(String(init?.body ?? '{}')) as { required_scope?: string };
      if (body.required_scope === 'manage_featured_games') return Response.json(options.featuredScope ?? true);
      if (body.required_scope === 'send_developer_emails') return Response.json(options.developerEmailScope ?? options.scope ?? true);
      return Response.json(options.scope ?? true);
    }
    if (url.endsWith('/rest/v1/rpc/is_platform_owner')) return Response.json(options.owner ?? false);
    if (url.endsWith('/rest/v1/rpc/consume_developer_email_polish_rate_limit')) return Response.json(true);
    if (url.includes('/rest/v1/developer_email_logs?')) {
      const requestUrl = new URL(url);
      if (requestUrl.searchParams.has('status')) return Response.json(options.duplicateEmail ? [{ id: 'existing-log' }] : []);
      return Response.json(options.outreachLogs ?? []);
    }
    if (url.endsWith('/rest/v1/developer_email_logs') && init?.method === 'POST') return Response.json({});
    if (url.includes('/rest/v1/featured_developer_games?')) {
      if (options.featuredSlotStatus) return Response.json({
        code: options.featuredSlotErrorCode ?? '42501',
        message: options.featuredSlotErrorMessage ?? 'permission denied',
      }, { status: options.featuredSlotStatus });
      return Response.json([options.featuredSlot ?? {
        starts_at: '2026-12-26T12:00:00.000Z',
        expires_at: '2027-01-02T12:00:00.000Z',
      }]);
    }
    if (url.includes('generativelanguage.googleapis.com')) {
      if (options.polishResult) return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(options.polishResult) }] } }] });
      return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ note: options.geminiNote ?? 'We appreciate your work and are glad to feature your game.' }) }] } }] });
    }
    if (url.endsWith('/rest/v1/rpc/can_access_support_tickets')) return Response.json(options.supportAccess ?? true);
    if (url.includes('/rest/v1/support_tickets?') && init?.method === 'PATCH') {
      const headers = init.headers as Record<string, string> | undefined;
      return headers?.Prefer === 'return=representation' ? Response.json([{ id: developerRightsTicket.id }]) : Response.json({});
    }
    if (url.includes('/rest/v1/support_tickets?')) {
      if (options.supportLookupStatus) return Response.json({
        code: options.supportLookupErrorCode ?? '42501',
        message: options.supportLookupErrorMessage ?? 'permission denied for table support_tickets',
      }, { status: options.supportLookupStatus });
      return Response.json([options.supportTicket ?? developerRightsTicket]);
    }
    if (url.includes('/rest/v1/featured_promotion_requests?')) {
      if (init?.method === 'PATCH') return Response.json({});
      return Response.json([options.promotionRequest ?? {
        id: '123e4567-e89b-12d3-a456-426614174002',
        submission_id: approvedSubmission.id,
        game_title: 'Star Trail <script>',
        contact_channel: 'email',
        contact_value: 'developer@example.com',
        status: 'accepted',
      }]);
    }
    if (url === 'https://api.resend.com/emails') {
      if (options.resendThrow) throw new Error('simulated provider network failure');
      return Response.json({ id: 'email-id' }, { status: options.resendStatus ?? 200 });
    }
    if (url.startsWith('https://api.vercel.com/v1/integrations/deploy/')) {
      if (options.deployHookThrow) throw new DOMException('Aborted', 'AbortError');
      return Response.json({ job: { id: 'deployment-job-123', state: 'PENDING' } }, { status: options.deployHookStatus ?? 200 });
    }
    return Response.json({});
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls, fetchMock };
}

const request = {
  method: 'POST',
  headers: { authorization: 'Bearer user-session-token' },
  body: { submissionId: approvedSubmission.id },
};

const developerRightsRequest = (decision: 'claim' | 'remove' | 'reject') => ({
  method: 'POST',
  headers: { authorization: 'Bearer user-session-token' },
  body: { supportTicketId: developerRightsTicket.id, decision },
});

const supportTicketReplyRequest = (mode: 'support_ticket_reply_preview' | 'support_ticket_reply_send', overrides: Record<string, unknown> = {}) => ({
  method: 'POST',
  headers: { authorization: 'Bearer user-session-token' },
  body: {
    mode,
    supportTicketId: developerRightsTicket.id,
    language: 'en',
    replyKind: 'review',
    ...(mode === 'support_ticket_reply_preview' ? { draft: 'We will review your request.' } : {
      subject: 'Re: Support / Suggestion Request',
      bodyText: 'Thank you for contacting PlayForge Hub.',
    }),
    ...overrides,
  },
});

const featuredGameRequest = (action: 'featured_game_added' | 'featured_game_preview', overrides: Record<string, unknown> = {}) => ({
  method: 'POST',
  headers: { authorization: 'Bearer user-session-token' },
  body: {
    action,
    ...(action === 'featured_game_preview' ? { send: false } : { send: true }),
    submissionId: approvedSubmission.id,
    slotNumber: 1,
    language: 'en',
    expiresAt: '2027-01-02T12:00:00.000Z',
    ...overrides,
  },
});

const submissionEmailRequest = (
  action: 'submission_email_send' | 'submission_email_preview',
  decision: 'approved' | 'rejected',
  overrides: Record<string, unknown> = {},
) => ({
  method: 'POST',
  headers: { authorization: 'Bearer user-session-token' },
  body: {
    action,
    send: action === 'submission_email_send',
    submissionId: approvedSubmission.id,
    platform: 'web',
    decision,
    language: 'en',
    ...(action === 'submission_email_preview' && decision === 'approved' ? { publishedRoute: '/game/star-trail' } : {}),
    ...overrides,
  },
});

const developerOutreachRequest = (overrides: Record<string, unknown> = {}) => ({
  method: 'POST',
  headers: { authorization: 'Bearer user-session-token' },
  body: {
    mode: 'admin_outreach',
    sourceType: 'manual',
    templateKey: 'custom',
    language: 'en',
    recipientEmail: 'dev@example.com',
    recipientName: '<Developer>',
    gameTitle: 'Star Trail',
    subject: 'An update for Star Trail',
    bodyText: 'Hello <script>alert(1)</script>',
    ...overrides,
  },
});

const promotionDecisionRequest = (action: 'preview' | 'send', decision: 'accepted' | 'declined' = 'accepted', overrides: Record<string, unknown> = {}) => ({
  method: 'POST',
  headers: { authorization: 'Bearer user-session-token' },
  body: {
    mode: 'promotion_decision_notify',
    action,
    send: action === 'send',
    requestId: '123e4567-e89b-12d3-a456-426614174002',
    decision,
    language: 'en',
    customNote: '',
    ...overrides,
  },
});

describe('game-submission-notify handler', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.stubEnv('SUPABASE_URL', ' "https://project.supabase.co/rest/v1/" ');
    vi.stubEnv('SUPABASE_ANON_KEY', 'public-key');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key');
  });

  it('rejects unauthenticated requests without looking up a submission', async () => {
    const { fetchMock } = configureFetch();
    const writer = responseWriter();
    await handler({ ...request, headers: {} }, writer.response);
    expect(writer.getStatus()).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('safely skips the SEO deploy trigger when VERCEL_DEPLOY_HOOK_URL is not configured', async () => {
    configureFetch();
    const writer = responseWriter();
    await handler({ ...request, body: { mode: 'seo_rebuild_trigger', reason: 'web-game-saved', force: false } }, writer.response);
    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toEqual({ ok: true, triggered: false, reason: 'DEPLOY_HOOK_NOT_CONFIGURED' });
  });

  it('accepts deploy-trigger requests only through POST', async () => {
    configureFetch();
    const writer = responseWriter();
    await handler({ ...request, method: 'GET', body: { mode: 'seo_rebuild_trigger', reason: 'web-game-saved' } }, writer.response);
    expect(writer.getStatus()).toBe(405);
    expect(writer.getBody()).toEqual({ error: 'METHOD_NOT_ALLOWED' });
  });

  it('requires an authenticated admin scope for an SEO deploy trigger', async () => {
    configureFetch({ scope: false });
    const writer = responseWriter();
    await handler({ ...request, headers: {}, body: { mode: 'seo_rebuild_trigger', reason: 'web-game-saved' } }, writer.response);
    expect(writer.getStatus()).toBe(401);

    const denied = responseWriter();
    await handler({ ...request, body: { mode: 'seo_rebuild_trigger', reason: 'web-game-saved' } }, denied.response);
    expect(denied.getStatus()).toBe(403);
    expect(denied.getBody()).toMatchObject({ error: 'ADMIN_SCOPE_REQUIRED' });
  });

  it('rejects a non-Vercel deploy hook URL without echoing its secret value', async () => {
    const secretUrl = 'https://attacker.example/v1/integrations/deploy/private-token';
    vi.stubEnv('VERCEL_DEPLOY_HOOK_URL', secretUrl);
    const { calls } = configureFetch();
    const writer = responseWriter();
    await handler({ ...request, body: { mode: 'seo_rebuild_trigger', reason: 'web-game-saved' } }, writer.response);
    expect(writer.getStatus()).toBe(500);
    expect(writer.getBody()).toEqual({ ok: false, error: 'DEPLOY_HOOK_URL_INVALID' });
    expect(JSON.stringify(writer.getBody())).not.toContain(secretUrl);
    expect(calls.some((call) => call.url === secretUrl)).toBe(false);
  });

  it('returns sanitized deploy-hook failure and timeout responses', async () => {
    const hookUrl = 'https://api.vercel.com/v1/integrations/deploy/project-id/private-hook-token';
    vi.stubEnv('VERCEL_DEPLOY_HOOK_URL', hookUrl);
    configureFetch({ deployHookStatus: 503 });
    const failed = responseWriter();
    await handler({ ...request, body: { mode: 'seo_rebuild_trigger', reason: 'web-game-saved' } }, failed.response);
    expect(failed.getStatus()).toBe(502);
    expect(failed.getBody()).toEqual({ ok: false, triggered: false, error: 'VERCEL_DEPLOY_HOOK_FAILED', upstreamStatus: 503 });
    expect(JSON.stringify(failed.getBody())).not.toContain(hookUrl);

    configureFetch({ deployHookThrow: true });
    const timedOut = responseWriter();
    await handler({ ...request, body: { mode: 'seo_rebuild_trigger', reason: 'web-game-saved' } }, timedOut.response);
    expect(timedOut.getStatus()).toBe(504);
    expect(timedOut.getBody()).toEqual({ ok: false, triggered: false, error: 'DEPLOY_HOOK_TIMEOUT' });
  });

  it('triggers an allowlisted Vercel hook, cools down automatic repeats, and permits an authorized forced manual rebuild', async () => {
    const hookUrl = 'https://api.vercel.com/v1/integrations/deploy/project-id/private-hook-token';
    vi.stubEnv('VERCEL_DEPLOY_HOOK_URL', hookUrl);
    const { calls } = configureFetch();
    const autoRequest = { ...request, body: { mode: 'seo_rebuild_trigger', reason: 'web-game-saved', force: false } };
    const first = responseWriter();
    await handler(autoRequest, first.response);
    expect(first.getStatus()).toBe(200);
    expect(first.getBody()).toEqual({ ok: true, triggered: true, jobId: 'deployment-job-123' });
    const hookCall = calls.find((call) => call.url === hookUrl);
    expect(hookCall?.init?.method).toBe('POST');
    expect(hookCall?.init?.redirect).toBe('error');
    expect((hookCall?.init?.headers as Record<string, string>).Authorization).toBeUndefined();
    expect(JSON.stringify(first.getBody())).not.toContain(hookUrl);

    const repeated = responseWriter();
    await handler(autoRequest, repeated.response);
    expect(repeated.getBody()).toMatchObject({ ok: true, triggered: false, reason: 'COOLDOWN_ACTIVE', retryAfterSec: 120 });
    expect(calls.filter((call) => call.url === hookUrl)).toHaveLength(1);

    const forced = responseWriter();
    await handler({ ...request, body: { mode: 'seo_rebuild_trigger', reason: 'manual', force: true } }, forced.response);
    expect(forced.getBody()).toMatchObject({ ok: true, triggered: true, jobId: 'deployment-job-123' });
    expect(calls.filter((call) => call.url === hookUrl)).toHaveLength(2);
  });

  it('safely skips email when optional Resend credentials are absent', async () => {
    const { calls } = configureFetch();
    const writer = responseWriter();
    await handler(request, writer.response);
    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toEqual({ ok: true, emailSent: false, emailStatus: 'skipped_not_configured', emailError: 'resend_not_configured' });
    expect(calls.map((call) => call.url)).toContain('https://project.supabase.co/auth/v1/user');
    expect(calls.some((call) => call.url === 'https://api.resend.com/emails')).toBe(false);
    expect(calls.some((call) => call.url.includes('/rest/v1/game_submissions?') && call.init?.method === 'PATCH')).toBe(true);
  });

  it('requires the moderator scope tied to the submitted platform', async () => {
    const { calls } = configureFetch({ scope: false });
    const writer = responseWriter();
    await handler(request, writer.response);
    expect(writer.getStatus()).toBe(403);
    const permissionRequest = calls.find((call) => call.url.endsWith('/rest/v1/rpc/has_admin_scope'));
    expect(permissionRequest?.init?.body).toBe(JSON.stringify({ required_scope: 'manage_web_games' }));
  });

  it('previews bilingual approval defaults without sending or exposing the private contact email', async () => {
    const { calls } = configureFetch({ submissionEmailRecord: { status: 'pending', published_route: null } });
    const writer = responseWriter();
    await handler(submissionEmailRequest('submission_email_preview', 'approved', { language: 'en' }), writer.response);

    expect(writer.getStatus()).toBe(200);
    const payload = writer.getBody() as Record<string, unknown>;
    expect(payload.preview).toBe(true);
    expect(payload.body).toContain('approved and published on PlayForge Hub');
    expect(payload.body).toContain('https://www.playforgehub.me/game/star-trail');
    expect(JSON.stringify(payload)).not.toContain('dev@example.com');
    expect(calls.some((call) => call.url === 'https://api.resend.com/emails')).toBe(false);

    const arabic = responseWriter();
    await handler(submissionEmailRequest('submission_email_preview', 'approved', { language: 'ar' }), arabic.response);
    expect((arabic.getBody() as Record<string, unknown>).body).toContain('تمت الموافقة');
  });

  it('sends an escaped rejection email with the factual saved reason and no AI dependency', async () => {
    vi.stubEnv('RESEND_API_KEY', 'resend-secret');
    const { calls } = configureFetch({
      submissionEmailRecord: {
        status: 'rejected',
        title: '<script>Star Trail</script>',
        review_note: '<img src=x onerror=alert(1)> Please use the official link.',
      },
    });
    const writer = responseWriter();
    await handler(submissionEmailRequest('submission_email_send', 'rejected'), writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toMatchObject({ emailSent: true, emailStatus: 'sent', aiPolished: false });
    const email = calls.find((call) => call.url === 'https://api.resend.com/emails');
    const payload = JSON.parse(String(email?.init?.body)) as { subject: string; html: string; text: string; to: string[] };
    expect(payload.to).toEqual(['dev@example.com']);
    expect(payload.html).toContain('&lt;script&gt;Star Trail&lt;/script&gt;');
    expect(payload.html).toContain('&lt;img src=x onerror=alert(1)&gt; Please use the official link.');
    expect(payload.html).not.toContain('<img src=x onerror=alert(1)>');
    expect(payload.html).toContain('unable to approve the game right now');
    expect(payload.html).toContain('resubmit it for review');
    expect(payload.html).not.toContain('/promote');
    expect(payload.text).toContain('Please use the official link.');
    expect(payload.text).not.toContain('/promote');

    const arabicCalls = configureFetch({ submissionEmailRecord: {
      status: 'rejected', title: 'مغامرة النجوم', review_note: 'أضف رابطاً رسمياً مباشراً.',
    } }).calls;
    const arabicWriter = responseWriter();
    await handler(submissionEmailRequest('submission_email_send', 'rejected', { language: 'ar' }), arabicWriter.response);
    expect(arabicWriter.getBody()).toMatchObject({ emailSent: true, emailStatus: 'sent' });
    const arabicPayload = JSON.parse(String(arabicCalls.find((call) => call.url === 'https://api.resend.com/emails')?.init?.body)) as { html: string; text: string };
    expect(arabicPayload.html).toContain('تعذر اعتماد اللعبة حالياً');
    expect(arabicPayload.html).not.toContain('/promote');
    expect(arabicPayload.html).toContain('أضف رابطاً رسمياً مباشراً');
    expect(arabicPayload.text).toContain('إعادة إرسالها للمراجعة');
  });

  it('sends the approved default with its clickable published route and falls back when Gemini is unavailable', async () => {
    vi.stubEnv('RESEND_API_KEY', 'resend-secret');
    vi.stubEnv('GEMINI_API_KEY', '');
    const { calls } = configureFetch({ submissionEmailRecord: { status: 'approved', title: 'Star Trail' } });
    const writer = responseWriter();
    await handler(submissionEmailRequest('submission_email_send', 'approved', { customNote: 'Please share this release.' }), writer.response);

    expect(writer.getBody()).toMatchObject({ emailSent: true, emailStatus: 'sent', aiPolished: false });
    const email = calls.find((call) => call.url === 'https://api.resend.com/emails');
    const payload = JSON.parse(String(email?.init?.body)) as { html: string; text: string; subject: string };
    expect(payload.subject).toContain('Star Trail');
    expect(payload.html).toContain('approved and published on PlayForge Hub');
    expect(payload.html).toContain('<a href="https://www.playforgehub.me/game/star-trail">');
    expect(payload.html).toContain('We’d be delighted if you shared it');
    expect(payload.html).toContain('<a href="https://www.playforgehub.me/promote">Homepage Spotlight</a>');
    expect(payload.text).toContain('https://www.playforgehub.me/game/star-trail');
    expect(payload.text).toContain('request a Homepage Spotlight: https://www.playforgehub.me/promote');
    expect(payload.text).not.toContain('Please share this release.');
    expect(calls.some((call) => call.url.includes('generativelanguage.googleapis.com'))).toBe(false);

    const arabicCalls = configureFetch({ submissionEmailRecord: { status: 'approved', title: 'مغامرة النجوم' } }).calls;
    const arabicWriter = responseWriter();
    await handler(submissionEmailRequest('submission_email_send', 'approved', { language: 'ar' }), arabicWriter.response);
    expect(arabicWriter.getBody()).toMatchObject({ emailSent: true, emailStatus: 'sent' });
    const arabicPayload = JSON.parse(String(arabicCalls.find((call) => call.url === 'https://api.resend.com/emails')?.init?.body)) as { html: string; text: string };
    expect(arabicPayload.html).toContain('تمت الموافقة على');
    expect(arabicPayload.html).toContain('https://www.playforgehub.me/game/star-trail');
    expect(arabicPayload.html).toContain('href="https://www.playforgehub.me/promote"');
    expect(arabicPayload.text).toContain('يسعدنا أن تشارك اللعبة');
    expect(arabicPayload.text).toContain('https://www.playforgehub.me/promote');
  });

  it('AI-polishes a rejection preview in the selected language and safely falls back without the key', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'gemini-key');
    const { calls } = configureFetch({
      submissionEmailRecord: { status: 'pending' },
      geminiNote: 'يرجى إضافة رابط رسمي مباشر للعبة.',
    });
    const writer = responseWriter();
    await handler(submissionEmailRequest('submission_email_preview', 'rejected', {
      language: 'ar',
      reviewNote: 'أضف رابطاً رسمياً.',
      customNote: 'شكراً على العمل.',
    }), writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toMatchObject({ aiPolished: true, fallbackUsed: false });
    expect((writer.getBody() as Record<string, unknown>).body).toContain('يرجى إضافة رابط رسمي مباشر');
    expect(calls.some((call) => call.url.includes('generativelanguage.googleapis.com'))).toBe(true);
    expect(calls.some((call) => call.url === 'https://api.resend.com/emails')).toBe(false);

    vi.stubEnv('GEMINI_API_KEY', '');
    const fallbackWriter = responseWriter();
    await handler(submissionEmailRequest('submission_email_preview', 'rejected', {
      language: 'en', reviewNote: 'Use the official link.', customNote: 'Thank you for reviewing.',
    }), fallbackWriter.response);
    expect(fallbackWriter.getBody()).toMatchObject({ aiPolished: false, fallbackUsed: true });
    expect((fallbackWriter.getBody() as Record<string, unknown>).editableNote).toBe('Use the official link.');
  });

  it('records an admin email skip without calling Resend and checks scope before private fields', async () => {
    const { calls } = configureFetch({ submissionEmailRecord: { status: 'approved' } });
    const writer = responseWriter();
    await handler(submissionEmailRequest('submission_email_send', 'approved', { skipEmail: true }), writer.response);

    expect(writer.getBody()).toMatchObject({ emailSent: false, emailStatus: 'skipped_by_admin' });
    expect(calls.some((call) => call.url === 'https://api.resend.com/emails')).toBe(false);
    const privateLookupIndex = calls.findIndex((call) => call.url.includes('select=id,contact_email,platform,title,developer_name,published_route,review_note,status'));
    const scopeCheckIndex = calls.findIndex((call) => call.url.endsWith('/rest/v1/rpc/has_admin_scope'));
    expect(scopeCheckIndex).toBeGreaterThan(-1);
    expect(privateLookupIndex).toBeGreaterThan(scopeCheckIndex);
  });

  it('rejects unauthorized composer actions before retrieving private contact data', async () => {
    const { calls } = configureFetch({ scope: false, submissionEmailRecord: { status: 'pending' } });
    const writer = responseWriter();
    await handler(submissionEmailRequest('submission_email_preview', 'approved'), writer.response);

    expect(writer.getStatus()).toBe(403);
    expect(calls.some((call) => call.url.includes('select=id,contact_email,platform,title,developer_name,published_route,review_note,status'))).toBe(false);
  });

  it('requires featured-game scope before looking up the private game record', async () => {
    const { calls } = configureFetch({ featuredScope: false });
    const writer = responseWriter();
    await handler(featuredGameRequest('featured_game_preview'), writer.response);

    expect(writer.getStatus()).toBe(403);
    expect(writer.getBody()).toEqual({ error: 'FEATURED_GAMES_SCOPE_REQUIRED' });
    const scopeCall = calls.find((call) => call.url.endsWith('/rest/v1/rpc/has_admin_scope'));
    expect(scopeCall?.init?.body).toBe(JSON.stringify({ required_scope: 'manage_featured_games' }));
    expect(calls.some((call) => call.url.includes('/rest/v1/game_submissions?'))).toBe(false);
  });

  it('sends an English timed featured-game email with exact duration, date, and safe links', async () => {
    vi.stubEnv('RESEND_API_KEY', 'resend-secret');
    const { calls } = configureFetch({
      featuredSubmission: { ...approvedSubmission, title: '<script>Star Trail</script>', developer_name: 'Indie House', published_route: '/game/star-trail' },
    });
    const writer = responseWriter();
    await handler(featuredGameRequest('featured_game_added'), writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toEqual({ ok: true, emailSent: true, emailStatus: 'sent', emailError: null, aiPolished: false });
    expect(JSON.stringify(writer.getBody())).not.toContain('dev@example.com');
    expect(calls.some((call) => call.url.includes('/rest/v1/featured_developer_games?slot_number=eq.1'))).toBe(true);
    const email = calls.find((call) => call.url === 'https://api.resend.com/emails');
    const payload = JSON.parse(String(email?.init?.body)) as { to: string[]; subject: string; html: string; text: string };
    expect(payload.to).toEqual(['dev@example.com']);
    expect(payload.subject).toContain('Star Trail');
    expect(payload.html).toContain('one week (7 days) (until January 2, 2027)');
    expect(payload.html).toContain('https://www.playforgehub.me/game/star-trail');
    expect(payload.html).toContain('https://www.playforgehub.me');
    expect(payload.html).toContain('&lt;script&gt;Star Trail&lt;/script&gt;');
    expect(payload.html).not.toContain('<script>Star Trail');
    expect(payload.text).toContain('one week (7 days)');
  });

  it('returns sanitized upstream status and database code when saved-slot verification fails', async () => {
    const { calls } = configureFetch({
      featuredSlotStatus: 403,
      featuredSlotErrorCode: '42501',
      featuredSlotErrorMessage: 'permission denied; private diagnostic text',
    });
    const writer = responseWriter();
    await handler(featuredGameRequest('featured_game_added'), writer.response);

    expect(writer.getStatus()).toBe(503);
    expect(writer.getBody()).toEqual({
      error: 'FEATURED_SLOT_LOOKUP_FAILED',
      upstreamStatus: 403,
      upstreamCode: '42501',
    });
    const slotCall = calls.find((call) => call.url.includes('/rest/v1/featured_developer_games?'));
    expect(slotCall?.url).toBe(`https://project.supabase.co/rest/v1/featured_developer_games?slot_number=eq.1&submission_id=eq.${approvedSubmission.id}&select=starts_at,expires_at`);
    expect(slotCall?.init?.headers).toEqual({ apikey: 'service-key', Authorization: 'Bearer service-key', Accept: 'application/json' });
    expect(JSON.stringify(writer.getBody())).not.toContain('private diagnostic text');
    expect(calls.some((call) => call.url === 'https://api.resend.com/emails')).toBe(false);
  });

  it('reports missing Resend configuration as an actionable featured-email status', async () => {
    const { calls } = configureFetch();
    const writer = responseWriter();
    await handler(featuredGameRequest('featured_game_added'), writer.response);

    expect(writer.getBody()).toEqual({
      ok: true, emailSent: false, emailStatus: 'skipped_not_configured', emailError: 'resend_not_configured', aiPolished: false,
    });
    expect(calls.some((call) => call.url === 'https://api.resend.com/emails')).toBe(false);
  });

  it('returns an explicit safe code when the developer contact email is invalid', async () => {
    vi.stubEnv('RESEND_API_KEY', 'resend-secret');
    configureFetch({ featuredSubmission: {
      ...approvedSubmission,
      contact_email: 'not-an-email',
      developer_name: 'Indie House',
      published_route: '/game/star-trail',
    } });
    const writer = responseWriter();
    await handler(featuredGameRequest('featured_game_added'), writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toEqual({
      ok: true, emailSent: false, emailStatus: 'failed', emailError: 'contact_email_invalid', aiPolished: false,
    });
  });

  it('includes the provider HTTP status with a featured-email delivery failure', async () => {
    vi.stubEnv('RESEND_API_KEY', 'resend-secret');
    configureFetch({ resendStatus: 403 });
    const writer = responseWriter();
    await handler(featuredGameRequest('featured_game_added'), writer.response);

    expect(writer.getBody()).toMatchObject({
      emailSent: false,
      emailStatus: 'failed',
      emailError: 'sender_domain_or_address_not_verified',
      providerStatus: 403,
    });
  });

  it('describes a custom-date slot by its chosen calendar duration and exact expiry date', async () => {
    vi.stubEnv('RESEND_API_KEY', 'resend-secret');
    const { calls } = configureFetch({ featuredSlot: {
      starts_at: '2026-12-26T12:00:00.000Z',
      expires_at: '2027-01-25T23:59:59.999Z',
    } });
    const writer = responseWriter();
    await handler(featuredGameRequest('featured_game_added'), writer.response);

    const payload = JSON.parse(String(calls.find((call) => call.url === 'https://api.resend.com/emails')?.init?.body)) as { text: string };
    expect(payload.text).toContain('for 30 days (until January 25, 2027)');
    expect(payload.text).not.toContain('for 31 days');
  });

  it('previews the Arabic permanent template without exposing the recipient or calling AI for an empty note', async () => {
    const { calls } = configureFetch();
    const writer = responseWriter();
    await handler(featuredGameRequest('featured_game_preview', { language: 'ar', expiresAt: null, customNote: '' }), writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toMatchObject({ ok: true, preview: true, aiPolished: false, fallbackUsed: false });
    const preview = writer.getBody() as Record<string, unknown>;
    expect(preview.body).toContain('دون تاريخ انتهاء محدد');
    expect(preview.body).toContain('https://www.playforgehub.me/game/star-trail');
    expect(JSON.stringify(preview)).not.toContain('dev@example.com');
    expect(calls.some((call) => call.url.includes('generativelanguage.googleapis.com'))).toBe(false);
    expect(calls.some((call) => call.url === 'https://api.resend.com/emails')).toBe(false);
  });

  it('uses the connected Gemini model for custom-note previews and escapes its output in HTML on send', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'gemini-secret');
    vi.stubEnv('RESEND_API_KEY', 'resend-secret');
    const { calls } = configureFetch({ geminiNote: '<b>Thank you</b> for building this game.' });
    const previewWriter = responseWriter();
    await handler(featuredGameRequest('featured_game_preview', { customNote: 'thank the developer' }), previewWriter.response);

    expect(previewWriter.getBody()).toMatchObject({ aiPolished: true, editableNote: '<b>Thank you</b> for building this game.' });
    expect(JSON.stringify(previewWriter.getBody())).not.toContain('dev@example.com');
    expect(calls.some((call) => call.url.includes('generativelanguage.googleapis.com'))).toBe(true);

    const sendWriter = responseWriter();
    await handler(featuredGameRequest('featured_game_added', {
      preparedNote: '<b>Thank you</b> for building this game.',
      noteAiPolished: true,
      customNote: '',
    }), sendWriter.response);
    expect(sendWriter.getBody()).toMatchObject({ emailSent: true, aiPolished: true });
    const email = JSON.parse(String(calls.find((call) => call.url === 'https://api.resend.com/emails')?.init?.body)) as { html: string; text: string };
    expect(email.html).toContain('&lt;b&gt;Thank you&lt;/b&gt;');
    expect(email.html).not.toContain('<b>Thank you</b>');
    expect(email.text).toContain('<b>Thank you</b>');
  });

  it('falls back to the default email when Gemini is unavailable and still completes delivery', async () => {
    vi.stubEnv('RESEND_API_KEY', 'resend-secret');
    const { calls } = configureFetch();
    const writer = responseWriter();
    await handler(featuredGameRequest('featured_game_added', { customNote: 'a rough private note' }), writer.response);

    expect(writer.getBody()).toMatchObject({ emailSent: true, aiPolished: false });
    expect(calls.some((call) => call.url.includes('generativelanguage.googleapis.com'))).toBe(false);
    const email = JSON.parse(String(calls.find((call) => call.url === 'https://api.resend.com/emails')?.init?.body)) as { html: string };
    expect(email.html).toContain('Featured Developer Games spotlight');
    expect(email.html).not.toContain('a rough private note');
  });

  it('sends an escaped approval email and reports provider status without exposing secrets', async () => {
    vi.stubEnv('RESEND_API_KEY', 'resend-secret');
    const { calls } = configureFetch();
    const writer = responseWriter();
    await handler(request, writer.response);
    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toEqual({ ok: true, emailSent: true, emailStatus: 'sent', emailError: null });
    const email = calls.find((call) => call.url === 'https://api.resend.com/emails');
    const emailPayload = JSON.parse(String(email?.init?.body)) as { html: string };
    expect(emailPayload.html).toContain('&lt;script&gt;');
    expect(emailPayload.html).not.toContain('<script>');
    expect(email?.init?.headers).toMatchObject({ Authorization: 'Bearer resend-secret' });
    expect(JSON.stringify(writer.getBody())).not.toContain('resend-secret');
  });

  it('distinguishes a Resend sender-domain rejection from the admin authorization 403', async () => {
    vi.stubEnv('RESEND_API_KEY', 'resend-secret');
    const { calls } = configureFetch({ resendStatus: 403, reviewedBy: 'a-different-authorized-moderator' });
    const writer = responseWriter();
    await handler(request, writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toEqual({
      ok: true,
      emailSent: false,
      emailStatus: 'failed',
      providerStatus: 403,
      emailError: 'sender_domain_or_address_not_verified',
    });
    expect(calls.some((call) => call.url.endsWith('/rest/v1/rpc/has_admin_scope'))).toBe(true);
    expect(calls.some((call) => call.url.includes('/rest/v1/game_submissions?') && call.init?.method === 'PATCH'
      && String(call.init.body).includes('"email_notification_status":"failed"'))).toBe(true);
    expect(JSON.stringify(writer.getBody())).not.toContain('resend-secret');
  });

  it('records a retryable failure and safe diagnostic when Resend cannot be reached', async () => {
    vi.stubEnv('RESEND_API_KEY', 'resend-secret');
    const { calls } = configureFetch({ resendThrow: true });
    const writer = responseWriter();
    await handler(request, writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toEqual({ ok: true, emailSent: false, emailStatus: 'failed', emailError: 'provider_network_error' });
    expect(calls.some((call) => call.url.includes('/rest/v1/game_submissions?') && call.init?.method === 'PATCH'
      && String(call.init.body).includes('"email_notification_status":"failed"'))).toBe(true);
  });

  it('sends an English claim approval to the ticket email with the stored username and direct game link', async () => {
    vi.stubEnv('RESEND_API_KEY', 'resend-secret');
    const { calls } = configureFetch();
    const writer = responseWriter();
    await handler(developerRightsRequest('claim'), writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toMatchObject({ ok: true, emailSent: true, emailStatus: 'sent' });
    expect(calls.some((call) => call.url.endsWith('/rest/v1/rpc/can_access_support_tickets'))).toBe(true);
    const email = calls.find((call) => call.url === 'https://api.resend.com/emails');
    const payload = JSON.parse(String(email?.init?.body)) as { to: string[]; subject: string; html: string };
    expect(payload.to).toEqual(['official@studio.example']);
    expect(payload.subject).toContain('ownership transfer approved');
    expect(payload.html).toContain('ownership of <strong>Neon Sprint</strong>');
    expect(payload.html).toContain('@neondev');
    expect(payload.html).toContain('https://www.playforgehub.me/game/neon-sprint');
  });

  it('sends Arabic removal and rejection messages in the ticket language, including the rejection reason', async () => {
    vi.stubEnv('RESEND_API_KEY', 'resend-secret');
    const removalTicket = {
      ...developerRightsTicket,
      details: '[حقوق المطورين - طلب إزالة]\nاسم اللعبة أو رابطها: سباق المدار',
      resolution_action: 'remove', resolution_game_title: 'سباق المدار', resolution_language: 'ar',
    };
    const { calls } = configureFetch({ supportTicket: removalTicket });
    const removalWriter = responseWriter();
    await handler(developerRightsRequest('remove'), removalWriter.response);
    expect(removalWriter.getStatus()).toBe(200);
    const removalEmail = JSON.parse(String(calls.find((call) => call.url === 'https://api.resend.com/emails')?.init?.body)) as { to: string[]; subject: string; html: string };
    expect(removalEmail.to).toEqual(['official@studio.example']);
    expect(removalEmail.subject).toContain('تمت إزالة');
    expect(removalEmail.html).toContain('تمت إزالة اللعبة');
    expect(removalEmail.html).toContain('سباق المدار');

    const rejectedTicket = {
      ...developerRightsTicket,
      details: '[Developer Rights - Claim]\nGame Name/URL: Neon Sprint',
      status: 'rejected', resolution_action: 'reject', resolution_note: 'The screenshot is unclear.',
      resolution_game_title: 'Neon Sprint', resolution_language: 'en', resolution_email_status: 'pending',
    };
    const rejectionCalls = configureFetch({ supportTicket: rejectedTicket }).calls;
    const rejectionWriter = responseWriter();
    await handler(developerRightsRequest('reject'), rejectionWriter.response);
    expect(rejectionWriter.getStatus()).toBe(200);
    const rejectionEmail = JSON.parse(String(rejectionCalls.find((call) => call.url === 'https://api.resend.com/emails')?.init?.body)) as { to: string[]; subject: string; html: string };
    expect(rejectionEmail.to).toEqual(['official@studio.example']);
    expect(rejectionEmail.subject).toContain('Developer Rights request');
    expect(rejectionEmail.html).toContain('was not approved');
    expect(rejectionEmail.html).toContain('The screenshot is unclear.');
  });

  it('requires support inbox access before looking up or emailing a resolved ticket', async () => {
    vi.stubEnv('RESEND_API_KEY', 'resend-secret');
    const { calls } = configureFetch({ supportAccess: false });
    const writer = responseWriter();
    await handler(developerRightsRequest('claim'), writer.response);

    expect(writer.getStatus()).toBe(403);
    expect(writer.getBody()).toEqual({ error: 'SUPPORT_INBOX_ACCESS_REQUIRED' });
    expect(calls.some((call) => call.url.includes('/rest/v1/support_tickets?'))).toBe(false);
    expect(calls.some((call) => call.url === 'https://api.resend.com/emails')).toBe(false);
  });

  it('requires the dedicated developer-email scope before any outreach lookup or delivery', async () => {
    const { calls } = configureFetch({ developerEmailScope: false });
    const writer = responseWriter();
    await handler(developerOutreachRequest(), writer.response);

    expect(writer.getStatus()).toBe(403);
    expect(writer.getBody()).toEqual({ error: 'ADMIN_SCOPE_REQUIRED' });
    expect(calls.some((call) => call.url.includes('/rest/v1/developer_email_logs'))).toBe(false);
    expect(calls.some((call) => call.url === 'https://api.resend.com/emails')).toBe(false);
  });

  it.each([
    ['multiple recipients', { recipientEmail: 'one@example.com,two@example.com' }],
    ['CRLF header injection', { recipientEmail: 'one@example.com\r\nBcc: two@example.com' }],
  ])('rejects %s in outreach addresses', async (_label, overrides) => {
    configureFetch();
    const writer = responseWriter();
    await handler(developerOutreachRequest(overrides), writer.response);
    expect(writer.getStatus()).toBe(400);
    expect(writer.getBody()).toEqual({ error: 'INVALID_DEVELOPER_EMAIL' });
  });

  it('sends one escaped bilingual-ready message with fixed platform Reply-To and writes the audit record', async () => {
    vi.stubEnv('RESEND_API_KEY', 'resend-secret');
    const { calls } = configureFetch();
    const writer = responseWriter();
    await handler(developerOutreachRequest({ language: 'ar', sourceType: 'submission', submissionId: approvedSubmission.id }), writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toMatchObject({ ok: true, emailSent: true, emailStatus: 'sent', logged: true });
    const emailCall = calls.find((call) => call.url === 'https://api.resend.com/emails');
    const email = JSON.parse(String(emailCall?.init?.body)) as { to: string[]; reply_to: string; html: string; text: string };
    expect(email.to).toEqual(['dev@example.com']);
    expect(email.reply_to).toBe('playforgehub@playforgehub.me');
    expect(email.html).toContain('dir="rtl"');
    expect(email.html).toContain('&lt;script&gt;');
    expect(email.html).not.toContain('<script>');
    expect(email.text).toContain('<script>alert(1)</script>');
    const logCall = calls.find((call) => call.url.endsWith('/rest/v1/developer_email_logs') && call.init?.method === 'POST');
    const log = JSON.parse(String(logCall?.init?.body)) as Record<string, unknown>;
    expect(log).toMatchObject({ source_type: 'submission', submission_id: approvedSubmission.id, recipient_email: 'dev@example.com', status: 'sent', provider_message_id: 'email-id' });
    expect(JSON.stringify(writer.getBody())).not.toContain('resend-secret');
  });

  it('blocks identical recently sent messages and applies the delegated hourly limit', async () => {
    const duplicateWriter = responseWriter();
    configureFetch({ duplicateEmail: true });
    await handler(developerOutreachRequest(), duplicateWriter.response);
    expect(duplicateWriter.getStatus()).toBe(409);
    expect(duplicateWriter.getBody()).toEqual({ error: 'DUPLICATE_EMAIL_BLOCKED' });

    const limitedWriter = responseWriter();
    configureFetch({ outreachLogs: Array.from({ length: 20 }, () => ({ created_at: new Date().toISOString() })) });
    await handler(developerOutreachRequest(), limitedWriter.response);
    expect(limitedWriter.getStatus()).toBe(429);
    expect(limitedWriter.getBody()).toMatchObject({ error: 'EMAIL_RATE_LIMITED', limit: 'hourly' });
  });

  it('records safe provider failure codes without exposing raw provider errors', async () => {
    vi.stubEnv('RESEND_API_KEY', 'resend-secret');
    const { calls } = configureFetch({ resendStatus: 500 });
    const writer = responseWriter();
    await handler(developerOutreachRequest(), writer.response);
    expect(writer.getBody()).toMatchObject({ emailSent: false, emailStatus: 'failed', error: 'provider_temporarily_unavailable', logged: true });
    const logCall = calls.find((call) => call.url.endsWith('/rest/v1/developer_email_logs') && call.init?.method === 'POST');
    expect(JSON.parse(String(logCall?.init?.body))).toMatchObject({ status: 'failed', error_summary: 'provider_temporarily_unavailable' });
    expect(JSON.stringify(writer.getBody())).not.toContain('resend-secret');
  });

  it('polishes subject and body for review without sending an email', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'gemini-secret');
    const { calls } = configureFetch({ polishResult: { subject: 'A polished Star Trail update', bodyText: 'We would like to discuss Star Trail with you.' } });
    const writer = responseWriter();
    await handler({
      method: 'POST',
      headers: { authorization: 'Bearer user-session-token' },
      body: { mode: 'polish_email_draft', language: 'en', tone: 'collaboration_pitch', gameTitle: 'Star Trail', subject: 'update', bodyText: 'Please discuss Star Trail with us.' },
    }, writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toMatchObject({ subject: 'A polished Star Trail update', aiPolished: true, sent: false });
    expect(calls.some((call) => call.url.includes('generativelanguage.googleapis.com'))).toBe(true);
    expect(calls.some((call) => call.url === 'https://api.resend.com/emails')).toBe(false);
    expect(JSON.stringify(writer.getBody())).not.toContain('gemini-secret');
  });

  it('requires manage_featured_games for promotion decision previews and sends', async () => {
    const { calls } = configureFetch({ featuredScope: false });
    const writer = responseWriter();
    await handler(promotionDecisionRequest('preview'), writer.response);

    expect(writer.getStatus()).toBe(403);
    expect(writer.getBody()).toEqual({ error: 'FEATURED_GAMES_SCOPE_REQUIRED' });
    expect(calls.some((call) => call.url.includes('/rest/v1/featured_promotion_requests?'))).toBe(false);
    expect(calls.some((call) => call.url === 'https://api.resend.com/emails')).toBe(false);
  });

  it('previews bilingual promotion decisions with the shared AI helper and never sends', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'gemini-secret');
    const { calls } = configureFetch({ polishResult: { subject: 'An ignored subject', bodyText: 'A polite, polished note.' } });
    const writer = responseWriter();
    await handler(promotionDecisionRequest('preview', 'declined', {
      language: 'ar',
      customNote: 'Please submit the published game first.',
    }), writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toMatchObject({
      preview: true,
      sent: false,
      recipientEmail: 'developer@example.com',
      replyTo: 'playforgehub@playforgehub.me',
      aiPolished: true,
      editableNote: 'A polite, polished note.',
    });
    expect((writer.getBody() as { body: string }).body).toContain('PlayForge Hub');
    expect(calls.some((call) => call.url.includes('generativelanguage.googleapis.com'))).toBe(true);
    expect(calls.some((call) => call.url === 'https://api.resend.com/emails')).toBe(false);
    expect(JSON.stringify(writer.getBody())).not.toContain('gemini-secret');
  });

  it('sends an escaped promotion decision, records an outbox entry, and tracks sent status', async () => {
    vi.stubEnv('RESEND_API_KEY', 'resend-secret');
    const { calls } = configureFetch({});
    const writer = responseWriter();
    await handler(promotionDecisionRequest('send', 'accepted', {
      customNote: 'We are happy to feature this game.',
      preparedNote: 'We are happy to feature this game.',
      noteAiPolished: false,
    }), writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toMatchObject({ ok: true, emailSent: true, emailStatus: 'sent', logged: true, notificationStatusSaved: true });
    const emailCall = calls.find((call) => call.url === 'https://api.resend.com/emails');
    const email = JSON.parse(String(emailCall?.init?.body)) as { to: string[]; reply_to: string; subject: string; html: string; text: string };
    expect(email.to).toEqual(['developer@example.com']);
    expect(email.reply_to).toBe('playforgehub@playforgehub.me');
    expect(email.html).toContain('dir="ltr"');
    expect(email.html).toContain('&lt;script&gt;');
    expect(email.html).not.toContain('<script>');
    const logCall = calls.find((call) => call.url.endsWith('/rest/v1/developer_email_logs') && call.init?.method === 'POST');
    expect(JSON.parse(String(logCall?.init?.body))).toMatchObject({
      source_type: 'promotion_request',
      promotion_request_id: '123e4567-e89b-12d3-a456-426614174002',
      template_key: 'promotion_followup',
      status: 'sent',
    });
    const requestPatch = calls.find((call) => call.url.includes('/rest/v1/featured_promotion_requests?') && call.init?.method === 'PATCH');
    expect(JSON.parse(String(requestPatch?.init?.body))).toMatchObject({ last_notification_status: 'sent', last_notification_decision: 'accepted' });
    expect(JSON.stringify(writer.getBody())).not.toContain('resend-secret');
  });

  it('does not send to Discord/Telegram contacts and reports delivery failure without leaking provider details', async () => {
    vi.stubEnv('RESEND_API_KEY', 'resend-secret');
    const { calls } = configureFetch({ resendStatus: 500, promotionRequest: {
      id: '123e4567-e89b-12d3-a456-426614174002', submission_id: null, game_title: 'Old game',
      contact_channel: 'discord', contact_value: 'developer#1234', status: 'declined',
    } });
    const writer = responseWriter();
    await handler(promotionDecisionRequest('send', 'declined'), writer.response);
    expect(writer.getStatus()).toBe(422);
    expect(writer.getBody()).toMatchObject({ error: 'PROMOTION_CONTACT_NOT_EMAIL', contactChannel: 'discord' });
    expect(calls.some((call) => call.url === 'https://api.resend.com/emails')).toBe(false);

    const failedCalls = configureFetch({ resendStatus: 500 }).calls;
    const failedWriter = responseWriter();
    await handler(promotionDecisionRequest('send'), failedWriter.response);
    expect(failedWriter.getBody()).toMatchObject({ emailSent: false, emailStatus: 'failed', logged: true, notificationStatusSaved: true });
    expect(JSON.stringify(failedWriter.getBody())).not.toContain('resend-secret');
    const failedLog = failedCalls.find((call) => call.url.endsWith('/rest/v1/developer_email_logs') && call.init?.method === 'POST');
    expect(JSON.parse(String(failedLog?.init?.body))).toMatchObject({ status: 'failed', source_type: 'promotion_request' });
  });

  it('requires support inbox access before loading a ticket for reply preview or send', async () => {
    const { calls } = configureFetch({ supportAccess: false });
    const writer = responseWriter();
    await handler(supportTicketReplyRequest('support_ticket_reply_preview'), writer.response);

    expect(writer.getStatus()).toBe(403);
    expect(writer.getBody()).toEqual({ error: 'SUPPORT_INBOX_ACCESS_REQUIRED' });
    expect(calls.some((call) => call.url.includes('/rest/v1/support_tickets?'))).toBe(false);
    expect(calls.some((call) => call.url === 'https://api.resend.com/emails')).toBe(false);
  });

  it('previews an AI reply using the stored complaint context without sending or returning its private recipient', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'gemini-secret');
    const ticket = {
      id: developerRightsTicket.id,
      name: 'Lantern Dynasty team',
      email: 'private-contact@example.com',
      ticket_type: 'maintenance',
      details: 'Lantern Dynasty team needs help with a maintenance issue.',
      status: 'new',
    };
    const { calls } = configureFetch({ supportTicket: ticket, polishResult: { subject: 'Model subject', bodyText: 'A polite reply about the maintenance request.' } });
    const writer = responseWriter();
    await handler(supportTicketReplyRequest('support_ticket_reply_preview', { draft: 'Please respond soon.' }), writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toMatchObject({
      ok: true,
      preview: true,
      sent: false,
      subject: 'Re: Model subject',
      bodyText: 'A polite reply about the maintenance request.',
    });
    expect(JSON.stringify(writer.getBody())).not.toContain('private-contact@example.com');
    const geminiCall = calls.find((call) => call.url.includes('generativelanguage.googleapis.com'));
    const geminiRequest = JSON.parse(String(geminiCall?.init?.body)) as { contents: Array<{ parts: Array<{ text: string }> }> };
    expect(geminiRequest.contents[0].parts[0].text).toContain(ticket.details);
    expect(calls.some((call) => call.url === 'https://api.resend.com/emails')).toBe(false);
    expect(JSON.stringify(writer.getBody())).not.toContain('gemini-secret');
    const ticketLookup = calls.find((call) => call.url.includes('/rest/v1/support_tickets?'));
    expect(new URL(ticketLookup!.url).searchParams.get('select')).toBe('id,name,email,ticket_type,details,status');
    expect((ticketLookup?.init?.headers as Record<string, string>).Authorization).toBe('Bearer user-session-token');
  });

  it('sends an escaped support reply only to the stored ticket email with fixed platform Reply-To', async () => {
    vi.stubEnv('RESEND_API_KEY', 'resend-secret');
    const ticket = {
      id: developerRightsTicket.id,
      name: 'Lantern Dynasty team',
      email: 'stored-contact@example.com',
      ticket_type: 'maintenance',
      details: 'Please help with our account.',
      status: 'new',
    };
    const { calls } = configureFetch({ supportTicket: ticket });
    const writer = responseWriter();
    await handler(supportTicketReplyRequest('support_ticket_reply_send', {
      recipientEmail: 'attacker@example.net',
      subject: 'Re: <script>Help</script>',
      bodyText: 'Thanks <script>alert(1)</script> for reaching out.',
    }), writer.response);

    expect(writer.getStatus()).toBe(200);
    expect(writer.getBody()).toEqual({ ok: true, emailSent: true, recipientEmail: 'stored-contact@example.com' });
    const resendCall = calls.find((call) => call.url === 'https://api.resend.com/emails');
    const message = JSON.parse(String(resendCall?.init?.body)) as { to: string[]; reply_to: string; subject: string; html: string; text: string };
    expect(message.to).toEqual(['stored-contact@example.com']);
    expect(message.reply_to).toBe('playforgehub@playforgehub.me');
    expect(message.subject).toBe('Re: <script>Help</script>');
    expect(message.html).toContain('dir="ltr"');
    expect(message.html).toContain('PLAYFORGE HUB · SUPPORT');
    expect(message.html).toContain('Hello Lantern Dynasty team,');
    expect(message.html).toContain('Ticket reference:');
    expect(message.html).toContain('Reply from the PlayForge Hub team');
    expect(message.html).toContain('Kind regards,');
    expect(message.html).toContain('Your original message');
    expect(message.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(message.html).not.toContain('<script>');
    expect(message.text).toContain('<script>alert(1)</script>');
    expect(message.text).toContain('PlayForge Hub · Support');
    expect(message.text).toContain('Kind regards,');
    const ticketLookup = calls.find((call) => call.url.includes('/rest/v1/support_tickets?'));
    expect(new URL(ticketLookup!.url).searchParams.get('select')).toBe('id,name,email,ticket_type,details,status');
    expect((ticketLookup?.init?.headers as Record<string, string>).Authorization).toBe('Bearer user-session-token');
    expect(JSON.stringify(writer.getBody())).not.toContain('resend-secret');
  });

  it('sends the branded Arabic resolved template when the admin leaves the reply note empty', async () => {
    vi.stubEnv('RESEND_API_KEY', 'resend-secret');
    const ticket = {
      id: developerRightsTicket.id,
      name: 'فريق الدعم',
      email: 'stored-contact@example.com',
      ticket_type: 'complaint',
      details: 'أرجو المساعدة في الطلب.',
      status: 'resolved',
    };
    const { calls } = configureFetch({ supportTicket: ticket });
    const writer = responseWriter();
    await handler(supportTicketReplyRequest('support_ticket_reply_send', {
      language: 'ar',
      replyKind: 'resolved',
      subject: 'رد: شكوى أو طلب',
      bodyText: '',
    }), writer.response);

    expect(writer.getStatus()).toBe(200);
    const resendCall = calls.find((call) => call.url === 'https://api.resend.com/emails');
    const message = JSON.parse(String(resendCall?.init?.body)) as { html: string; text: string };
    expect(message.html).toContain('dir="rtl"');
    expect(message.html).toContain('فريق PlayForge Hub');
    expect(message.html).toContain('نود إبلاغك بأنه تمت مراجعة طلبك ومعالجته بنجاح.');
    expect(message.text).toContain('نود إبلاغك بأنه تمت مراجعة طلبك ومعالجته بنجاح.');
  });

  it('sends the AI-polished preview inside the same branded template after admin review', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'gemini-secret');
    vi.stubEnv('RESEND_API_KEY', 'resend-secret');
    const { calls } = configureFetch({
      polishResult: { subject: 'Support update', bodyText: 'Your request has been reviewed and resolved.' },
      supportTicket: {
        id: developerRightsTicket.id,
        name: 'Lantern Dynasty team',
        email: 'stored-contact@example.com',
        ticket_type: 'maintenance',
        details: 'Please help us with our issue.',
        status: 'resolved',
      },
    });
    const previewWriter = responseWriter();
    await handler(supportTicketReplyRequest('support_ticket_reply_preview', {
      replyKind: 'resolved',
      draft: 'We fixed it.',
    }), previewWriter.response);
    expect(previewWriter.getBody()).toMatchObject({
      subject: 'Re: Support update',
      bodyText: 'Your request has been reviewed and resolved.',
      sent: false,
    });

    const sendWriter = responseWriter();
    await handler(supportTicketReplyRequest('support_ticket_reply_send', {
      replyKind: 'resolved',
      subject: 'Re: Support update',
      bodyText: 'Your request has been reviewed and resolved.',
    }), sendWriter.response);
    expect(sendWriter.getBody()).toMatchObject({ emailSent: true, recipientEmail: 'stored-contact@example.com' });
    const resendCall = calls.find((call) => call.url === 'https://api.resend.com/emails');
    const message = JSON.parse(String(resendCall?.init?.body)) as { html: string; text: string };
    expect(message.html).toContain('PLAYFORGE HUB · SUPPORT');
    expect(message.html).toContain('Your request has been reviewed and resolved.');
    expect(message.html).toContain('Ticket reference:');
    expect(message.text).toContain('Kind regards,');
  });

  it('reports the safe upstream database status/code when the authorized ticket read fails', async () => {
    const { calls } = configureFetch({ supportLookupStatus: 503, supportLookupErrorCode: 'PGRST205', supportLookupErrorMessage: 'Could not find table support_tickets in schema cache' });
    const writer = responseWriter();
    await handler(supportTicketReplyRequest('support_ticket_reply_preview'), writer.response);

    expect(writer.getStatus()).toBe(503);
    expect(writer.getBody()).toEqual({ error: 'SUPPORT_TICKET_LOOKUP_FAILED_PGRST205' });
    expect(calls.some((call) => call.url === 'https://api.resend.com/emails')).toBe(false);
  });

  it('returns a safe delivery failure code when Resend rejects the support reply', async () => {
    vi.stubEnv('RESEND_API_KEY', 'resend-secret');
    configureFetch({ resendStatus: 500, supportTicket: {
      id: developerRightsTicket.id,
      name: 'Support visitor',
      email: 'visitor@example.com',
      ticket_type: 'complaint',
      details: 'A support question.',
    } });
    const writer = responseWriter();
    await handler(supportTicketReplyRequest('support_ticket_reply_send'), writer.response);

    expect(writer.getStatus()).toBe(502);
    expect(writer.getBody()).toEqual({ error: 'SUPPORT_REPLY_PROVIDER_TEMPORARILY_UNAVAILABLE' });
    expect(JSON.stringify(writer.getBody())).not.toContain('resend-secret');
  });
});