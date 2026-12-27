import React, { useRef, useState } from 'react';
import { Loader2, Sparkles, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import { useDialogAccessibility } from '../hooks/useDialogAccessibility';
import { getFriendlyAuthError } from '../utils/authErrors';

export const AuthModal: React.FC = () => {
  const { authModalOpen, authModalReason, closeAuthModal, setUserProfile } = useAuth();
  const { lang, t } = useLanguage();
  const { showToast } = useToast();
  const isDemoMode =
    !import.meta.env.VITE_SUPABASE_URL ||
    (!import.meta.env.VITE_SUPABASE_ANON_KEY &&
      !import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY &&
      !import.meta.env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY);

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogAccessibility(authModalOpen, dialogRef, closeAuthModal);

  if (!authModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const { dataProvider } = await import('../services/dataProvider');
      if (mode === 'signin') {
        const profile = await dataProvider.signInWithEmail(email, password);
        setUserProfile(profile);
        showToast(t.auth.signedInToast, 'success');
        closeAuthModal();
      } else {
        const profile = await dataProvider.signUpWithEmail({ email, password, username, displayName });
        if (profile) {
          setUserProfile(profile);
          showToast(t.auth.signedInToast, 'success');
          closeAuthModal();
        } else {
          setPassword('');
          setSuccess(t.auth.authSignupConfirmation);
        }
      }
    } catch (err) {
      setError(getFriendlyAuthError(err, lang));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setGoogleLoading(true);
    try {
      const { dataProvider } = await import('../services/dataProvider');
      await dataProvider.signInWithGoogle();
    } catch (err) {
      const msg = getFriendlyAuthError(err, lang);
      setError(msg);
      showToast(msg, 'error');
      setGoogleLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setSubmitting(true);
    try {
      const { dataProvider } = await import('../services/dataProvider');
      const profile = await dataProvider.signInDemoQuick();
      setUserProfile(profile);
      showToast(t.auth.signedInToast, 'success');
      closeAuthModal();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={closeAuthModal}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        tabIndex={-1}
        className="w-full max-w-md rounded-[var(--radius-lg)] border border-[var(--border-hairline)] bg-[var(--surface-container)] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="auth-modal-title" className="font-display text-xl font-bold text-[var(--text-primary)]">
              {mode === 'signin' ? t.auth.signInTitle : t.auth.signUpTitle}
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {authModalReason === 'publish' ? t.auth.subtitlePublish : t.auth.subtitleDefault}
            </p>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-container-high)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isDemoMode && (
          <button
            type="button"
            onClick={handleDemoLogin}
            disabled={submitting}
            className="mb-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-hover)]"
          >
            <Sparkles className="h-4 w-4" />
            <span>{t.auth.demoQuickBtn}</span>
          </button>
        )}

        {!isDemoMode && (
          <>
            <button
              type="button"
              onClick={handleGoogle}
              disabled={googleLoading || submitting}
              className="mb-4 flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 disabled:opacity-60 dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
            >
              {googleLoading ? (
                <Loader2 className="h-4 w-4 animate-spin text-violet-500" />
              ) : (
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.1a6.96 6.96 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.26 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"
                  />
                </svg>
              )}
              <span>{t.auth.googleBtn}</span>
            </button>
            <div className="mb-4 flex items-center gap-3 text-xs text-slate-400">
              <div className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
              <span>{t.auth.or}</span>
              <div className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
            </div>
          </>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'signup' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t.auth.displayName}
                </label>
                <input
                  dir="auto"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-base text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/10 dark:bg-[#090D16] dark:text-white sm:text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t.auth.username}
                </label>
                <input
                  dir="auto"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-base text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/10 dark:bg-[#090D16] dark:text-white sm:text-sm"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t.auth.email}
            </label>
            <input
              dir="ltr"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-base text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/10 dark:bg-[#090D16] dark:text-white sm:text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t.auth.password}
            </label>
            <input
              dir="ltr"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-base text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/10 dark:bg-[#090D16] dark:text-white sm:text-sm"
            />
          </div>

          {error && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-300">
              {error}
            </p>
          )}
          {success && (
            <p role="status" className="rounded-xl border border-[var(--accent-soft)] bg-[var(--accent-soft)] px-3 py-2 text-xs font-medium text-[var(--accent)]">
              {success}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{mode === 'signin' ? t.auth.signInBtn : t.auth.signUpBtn}</span>
          </button>
        </form>

        <button
          type="button"
          onClick={() => {
            setMode((m) => (m === 'signin' ? 'signup' : 'signin'));
            setError('');
            setSuccess('');
          }}
          className="mt-4 w-full text-center text-xs font-semibold text-[var(--accent)] hover:underline"
        >
          {mode === 'signin' ? t.auth.switchToSignUp : t.auth.switchToSignIn}
        </button>
      </div>
    </div>
  );
};
