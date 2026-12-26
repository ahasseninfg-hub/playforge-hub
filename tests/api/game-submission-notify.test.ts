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
  supportAccess?: boolean;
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
} = {}) {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const rows = [{ ...approvedSubmission, reviewed_by: options.reviewedBy ?? 'moderator-id' }];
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
      return Response.json(body.required_scope === 'manage_featured_games' ? options.featuredScope ?? true : options.scope ?? true);
    }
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
      return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ note: options.geminiNote ?? 'We appreciate your work and are glad to feature your game.' }) }] } }] });
    }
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
});