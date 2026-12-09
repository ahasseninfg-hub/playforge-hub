import { describe, expect, it } from 'vitest';
import { getFriendlyAuthError } from './authErrors';

describe('getFriendlyAuthError', () => {
  it('maps common Supabase sign-up errors to localized messages', () => {
    expect(getFriendlyAuthError({ message: 'Password should be at least 8 characters' }, 'en')).toBe(
      'Your password is too short. Choose a longer password and try again.'
    );
    expect(getFriendlyAuthError({ code: 'user_already_exists' }, 'ar')).toBe(
      'يوجد حساب مسجل بهذا البريد الإلكتروني. سجّل الدخول بدلاً من ذلك.'
    );
    expect(getFriendlyAuthError({ message: 'Email rate limit exceeded' }, 'en')).toBe(
      'Too many attempts. Please wait a few minutes before trying again.'
    );
  });

  it('keeps invalid credentials distinct from generic errors', () => {
    expect(getFriendlyAuthError(new Error('Invalid login credentials'), 'en')).toBe(
      'Email or password is incorrect. Check your details and try again.'
    );
    expect(getFriendlyAuthError(new Error('unexpected'), 'en')).toBe(
      'We could not complete authentication. Please try again.'
    );
  });
});
