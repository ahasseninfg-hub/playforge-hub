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
  supportAccess?: boolean;
  reviewedBy?: string;
  resendStatus?: number;
  resendThrow?: boolean;
  supportTicket?: Record<string, unknown>;
} = {}) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const rows = [{ ...approvedSubmission, reviewed_by: options.reviewedBy ?? 'moderator-id' }];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.endsWith('/auth/v1/user')) return Response.json({ id: 'moderator-id', email: 'mod@example.com' });
    if (url.includes('/rest/v1/game_submissions?') && init?.method === 'PATCH') return Response.json({});
    if (url.includes('/rest/v1/game_submissions?')) return Response.json(rows);
    if (url.endsWith('/rest/v1/rpc/has_admin_scope')) return Response.json(options.scope ?? true);
    if (url.endsWith('/rest/v1/rpc/can_access_support_tickets')) return Response.json(options.supportAccess ?? true);
    if (url.includes('/rest/v1/support_tickets?') && init?.method === 'PATCH') {
      const headers = init.headers as Record<string, string> | undefined;
      return headers?.Prefer === 'return=representation' ? Response.json([{ id: developerRightsTicket.id }]) : Response.json({});
    }
    if (url.includes('/rest/v1/support_tickets?')) return Response.json([options.supportTicket ?? developerRightsTicket]);
    if (url === 'https://api.resend.com/emails') {
      if (options.resendThrow) throw new Error('simulated provider network failure');
      return Response.json({ id: 'email-id' }, { status: options.resendStatus ?? 200 });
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
});