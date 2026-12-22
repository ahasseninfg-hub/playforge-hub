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
                    fill="#EA4335"
                    d="M12 10.2v3.92h5.46c-.24 1.26-.96 2.33-2.04 3.04l3.3 2.56c1.92-1.77 3.03-4.38 3.03-7.48 0-.72-.06-1.41-.19-2.04H12z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 22c2.7 0 4.96-.89 6.62-2.42l-3.3-2.56c-.91.61-2.08.98-3.32.98-2.55 0-4.71-1.72-5.48-4.04H3.11v2.64C4.76 19.86 8.12 22 12 22z"
                  />
                  <path
                    fill="#4A90E2"
                    d="M6.52 13.96A5.99 5.99 0 0 1 6.2 12c0-.68.12-1.34.32-1.96V7.4H3.11A9.99 9.99 0 0 0 2 12c0 1.61.39 3.14 1.11 4.6l3.41-2.64z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M12 6c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.95 3 14.7 2 12 2 8.12 2 4.76 4.14 3.11 7.4l3.41 2.64C7.29 7.72 9.45 6 12 6z"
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
