import { dictionaries } from '../i18n';
import type { Language } from '../types';

export function getFriendlyAuthError(error: unknown, lang: Language): string {
  const message = error instanceof Error ? error.message : String(error ?? '');
  const normalized = message.toLowerCase();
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
  return auth.authGenericError;
}
