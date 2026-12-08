import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import { supabase } from '../services/supabaseClient';
import { getFriendlyAuthError } from '../utils/authErrors';

export const AuthCallback: React.FC = () => {
  const navigate = useNavigate();
  const { refreshProfile } = useAuth();
  const { lang, t } = useLanguage();
  const { showToast } = useToast();
  const [statusError, setStatusError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    let active = true;

    async function completeAuth() {
      if (!supabase) {
        navigate('/', { replace: true });
        return;
      }

      const params = new URLSearchParams(window.location.search);
      const oauthError = params.get('error_description') || params.get('error');
      if (oauthError) {
        if (active) setStatusError(getFriendlyAuthError(new Error(oauthError), lang));
        return;
      }

      try {
        const code = params.get('code');
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) {
            // If detectSessionInUrl already exchanged the code automatically, confirm session exists
            const { data: existing } = await supabase.auth.getSession();
            if (!existing.session) {
              if (active) setStatusError(getFriendlyAuthError(error, lang));
              return;
            }
          }
        } else {
          const { data: sessionData, error } = await supabase.auth.getSession();
          if (error) {
            if (active) setStatusError(getFriendlyAuthError(error, lang));
            return;
          }
          if (!sessionData.session) {
            await new Promise((res) => setTimeout(res, 600));
          }
        }

        const { data: confirmedSession, error: sessionError } =
          await supabase.auth.getSession();
        if (sessionError || !confirmedSession.session) {
          if (active) {
            setStatusError(
              getFriendlyAuthError(
                sessionError ?? new Error('Authentication session could not be confirmed.'),
                lang
              )
            );
          }
          return;
        }

        await refreshProfile();
        if (!active) return;
        setCompleted(true);
        showToast(t.auth.signedInToast, 'success');
        window.setTimeout(() => {
          navigate('/', { replace: true });
        }, 400);
      } catch (err) {
        if (active) {
          setStatusError(getFriendlyAuthError(err, lang));
        }
      }
    }

    completeAuth();
    return () => {
      active = false;
    };
  }, [navigate, refreshProfile, showToast, t.auth.signedInToast]);

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md items-center justify-center px-4 py-12">
      <div className="glass-surface w-full rounded-3xl border border-slate-200/90 p-8 text-center shadow-2xl dark:border-white/10">
        {statusError ? (
          <div className="space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-500">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'تعذر إكمال تسجيل الدخول' : 'Authentication Incomplete'}
            </h1>
            <p className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300">
              {statusError}
            </p>
            <Link
              to="/"
              className="btn-tactile inline-flex items-center justify-center rounded-lg bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--on-accent)] hover:bg-[var(--accent-hover)]"
            >
              {lang === 'ar' ? 'العودة للرئيسية' : 'Back to Home'}
            </Link>
          </div>
        ) : completed ? (
          <div className="space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--verified)]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h1 className="font-display text-lg font-bold text-[var(--text-primary)]">
              {t.auth.signedInToast}
            </h1>
          </div>
        ) : (
          <div className="space-y-3">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-[var(--accent)]" />
            <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'جارٍ إكمال تسجيل الدخول عبر Google...' : 'Completing Google sign-in...'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ar' ? 'سيتم تحويلك تلقائياً خلال لحظات.' : 'Redirecting you automatically in a moment.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
