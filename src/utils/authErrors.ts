import { dictionaries } from '../i18n';
import type { Language } from '../types';

export function getFriendlyAuthError(error: unknown, lang: Language): string {
  const details =
    typeof error === 'object' && error !== null
      ? (error as { message?: unknown; code?: unknown })
      : undefined;
  const message =
    error instanceof Error
      ? error.message
      : typeof details?.message === 'string'
        ? details.message
        : String(error ?? '');
  const code = typeof details?.code === 'string' ? details.code.toLowerCase() : '';
  const normalized = `${code} ${message}`.toLowerCase();
  const auth = dictionaries[lang].auth;

  if (
    normalized.includes('unsupported provider') ||
    normalized.includes('provider is not enabled') ||
    normalized.includes('provider_disabled')
  ) {
    return auth.authProviderDisabled;
  }
  if (
    normalized.includes('invalid login credentials') ||
    normalized.includes('invalid_credentials') ||
    normalized.includes('email or password')
  ) {
    return auth.authInvalidCredentials;
  }
  if (
    normalized.includes('weak_password') ||
    normalized.includes('password_too_short') ||
    normalized.includes('password should be at least') ||
    normalized.includes('password must be at least')
  ) {
    return auth.authPasswordTooShort;
  }
  if (
    normalized.includes('user_already_exists') ||
    normalized.includes('email_exists') ||
    normalized.includes('already registered') ||
    normalized.includes('already been registered')
  ) {
    return auth.authEmailAlreadyRegistered;
  }
  if (
    normalized.includes('invalid email') ||
    normalized.includes('email_address_invalid') ||
    normalized.includes('email is invalid')
  ) {
    return auth.authInvalidEmail;
  }
  if (
    normalized.includes('rate limit') ||
    normalized.includes('too many requests') ||
    normalized.includes('over_email_send_rate_limit')
  ) {
    return auth.authRateLimited;
  }
  if (normalized.includes('email not confirmed') || normalized.includes('email_not_confirmed')) {
    return auth.authEmailNotConfirmed;
  }
  return auth.authGenericError;
}
