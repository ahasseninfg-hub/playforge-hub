import type { GameSubmission, GameSubmissionPlatform, GameSubmissionStatus } from '../types';

export type SubmissionReviewPlatformFilter = 'all' | GameSubmissionPlatform;
export type SubmissionReviewStatusFilter = 'all' | GameSubmissionStatus;
type SubmissionReviewPlatform = 'all' | GameSubmissionPlatform;

function submissionSearchText(item: GameSubmission): string {
  return [
    item.title,
    item.developer_name,
    item.contact_email,
    item.genre,
    item.id,
    item.description,
    item.game_url,
    item.cover_image_url,
    ...(item.tags ?? []),
    JSON.stringify(item.platform_meta ?? {}),
  ].join(' ').toLocaleLowerCase();
}

export function filterGameSubmissions(
  rows: readonly GameSubmission[],
  platform: SubmissionReviewPlatformFilter,
  status: SubmissionReviewStatusFilter,
  search: string,
): GameSubmission[] {
  const query = search.trim().toLocaleLowerCase();
  return rows.filter((item) =>
    (platform === 'all' || item.platform === platform)
    && (status === 'all' || item.status === status)
    && (!query || submissionSearchText(item).includes(query)),
  );
}

export function getSubmissionFilterCounts(
  rows: readonly GameSubmission[],
  search: string,
): { platforms: Record<SubmissionReviewPlatform, number>; statuses: Record<SubmissionReviewStatusFilter, number> } {
  const query = search.trim().toLocaleLowerCase();
  const searchable = rows.filter((item) => !query || submissionSearchText(item).includes(query));
  const platforms: Record<SubmissionReviewPlatform, number> = { all: 0, pc: 0, mobile: 0, web: 0 };
  const statuses: Record<SubmissionReviewStatusFilter, number> = { all: 0, pending: 0, approved: 0, rejected: 0 };

  for (const item of searchable) {
    platforms.all += 1;
    platforms[item.platform] += 1;
    statuses.all += 1;
    statuses[item.status] += 1;
  }
  return { platforms, statuses };
}

export function createSubmissionDraftUpdates(item: GameSubmission): Pick<GameSubmission,
  'developer_name' | 'platform' | 'title' | 'description' | 'genre' | 'tags' | 'game_url' | 'cover_image_url' | 'platform_meta'> {
  return {
    developer_name: item.developer_name.trim(),
    platform: item.platform,
    title: item.title.trim(),
    description: item.description.trim(),
    genre: item.genre.trim(),
    tags: item.tags.map((tag) => tag.trim()).filter(Boolean).slice(0, 12),
    game_url: item.game_url.trim(),
    cover_image_url: item.cover_image_url.trim(),
    platform_meta: item.platform_meta,
  };
}

export function getSubmissionEmailStatus(status: string): 'sent' | 'failed' | 'skipped' | 'pending' {
  if (status === 'sent') return 'sent';
  if (status === 'failed' || status.startsWith('provider_http_')) return 'failed';
  if (status === 'skipped_not_configured' || status === 'skipped_by_admin') return 'skipped';
  return 'pending';
}

export function getSubmissionEmailErrorCode(statusCode: number): string {
  if (statusCode === 400 || statusCode === 422) return 'sender_or_message_rejected';
  if (statusCode === 401 || statusCode === 403) return 'sender_domain_or_address_not_verified';
  if (statusCode === 429) return 'provider_rate_limited';
  if (statusCode >= 500) return 'provider_temporarily_unavailable';
  return `provider_http_${statusCode}`;
}

export function getSubmissionEmailErrorMessage(code: string, isArabic: boolean): string {
  const reason = code.split(';')[0];
  const messages: Record<string, [string, string]> = {
    sender_or_message_rejected: ['رفض مزوّد البريد عنوان المرسل أو محتوى الرسالة.', 'The email provider rejected the sender address or message.'],
    sender_domain_or_address_not_verified: ['لم يتم توثيق نطاق أو عنوان الإرسال في Resend.', 'Verify the sending domain or address in Resend.'],
    provider_rate_limited: ['تم تجاوز حد الإرسال المؤقت؛ حاول لاحقاً.', 'The provider rate limit was reached; retry later.'],
    provider_temporarily_unavailable: ['خدمة البريد غير متاحة مؤقتاً.', 'The email provider is temporarily unavailable.'],
    provider_timeout: ['انتهت مهلة خدمة البريد؛ أعد المحاولة.', 'The email provider timed out; retry the notification.'],
    provider_network_error: ['تعذر الوصول إلى خدمة البريد؛ أعد المحاولة.', 'The email provider could not be reached; retry the notification.'],
    resend_not_configured: ['إعداد Resend غير مكتمل على الخادم.', 'Resend is not configured on the server.'],
    contact_email_invalid: ['عنوان البريد المسجل للمطوّر غير صالح.', 'The developer contact email is invalid.'],
    notification_status_update_failed: ['تعذر حفظ حالة الإشعار في قاعدة البيانات.', 'The notification status could not be saved to the database.'],
    auth_session_missing: ['انتهت جلسة المشرف؛ سجّل الدخول مجدداً.', 'The admin session is missing; sign in again.'],
    supabase_unavailable: ['تعذر الاتصال بخدمة قاعدة البيانات.', 'The database service is unavailable.'],
    notification_request_failed: ['تعذر إكمال طلب الإشعار؛ أعد المحاولة.', 'The notification request failed; retry it.'],
  };
  const localized = messages[reason];
  if (localized) return isArabic ? localized[0] : localized[1];
  if (reason.startsWith('provider_http_')) return isArabic ? `رفض مزوّد البريد الطلب (${reason.slice('provider_http_'.length)}).` : `The email provider rejected the request (${reason.slice('provider_http_'.length)}).`;
  return isArabic ? `تعذر إرسال البريد (${reason}).` : `Email could not be sent (${reason}).`;
}