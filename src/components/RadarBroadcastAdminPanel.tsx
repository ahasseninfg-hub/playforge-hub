import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Radio, RefreshCw, Send, Sparkles } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import {
  getRecentRadarBroadcasts,
  runRadarBroadcast,
  testRadarTranslation,
  RadarBroadcastRequestError,
  type RadarBroadcastLog,
  type RadarBroadcastResult,
  type RadarTranslationTestResult,
} from '../services/radarBroadcastService';
import { logAdminActivity } from '../services/adminAuditService';
import { getRadarPreviewDirection } from '../utils/radarTranslationPreview';

type Action = 'dry-run' | 'seed' | 'broadcast' | 'test-translation' | 'refresh' | null;

export const RadarBroadcastAdminPanel: React.FC = () => {
  const { lang } = useLanguage();
  const { showToast } = useToast();
  const isArabic = lang === 'ar';
  const txt = (ar: string, en: string) => isArabic ? ar : en;
  const [logs, setLogs] = useState<RadarBroadcastLog[]>([]);
  const [result, setResult] = useState<RadarBroadcastResult | null>(null);
  const [translationTest, setTranslationTest] = useState<RadarTranslationTestResult | null>(null);
  const [action, setAction] = useState<Action>(null);
  const [logsError, setLogsError] = useState(false);
  const [logsLoading, setLogsLoading] = useState(false);

  const refreshLogs = useCallback(async () => {
    setLogsLoading(true);
    try {
      setLogs(await getRecentRadarBroadcasts(10));
      setLogsError(false);
    } catch {
      setLogsError(true);
    } finally {
      setLogsLoading(false);
    }
  }, []);

  useEffect(() => { void refreshLogs(); }, [refreshLogs]);

  const run = async (mode: Exclude<Action, 'refresh' | null>) => {
    if (mode === 'test-translation') {
      setAction(mode);
      setTranslationTest(null);
      try {
        setTranslationTest(await testRadarTranslation());
      } catch (error) {
        const code = error instanceof RadarBroadcastRequestError ? error.code : undefined;
        showToast(`${txt('تعذر اختبار الترجمة.', 'Translation test failed.')}${code ? ` (${code})` : ''}`, 'error');
      } finally {
        setAction(null);
      }
      return;
    }
    if (mode === 'seed' && !window.confirm(txt(
      'سيتم اعتبار العروض الحالية معروفة دون نشرها. هل تريد المتابعة؟',
      'Existing items will be marked as seen without posting. Continue?'
    ))) return;
    if (mode === 'broadcast' && !window.confirm(txt(
      'سيتم نشر العناصر الجديدة عبر القنوات المهيأة. هل تريد المتابعة؟',
      'New items will be sent to configured channels. Continue?'
    ))) return;

    setAction(mode);
    try {
      const response = await runRadarBroadcast({ dryRun: mode === 'dry-run', seedOnly: mode === 'seed' });
      setResult(response);
      void logAdminActivity({ section: 'radar_bot', action: 'broadcast', targetTitle: 'Radar Bot', details: { mode, candidates: response.candidatesFound, broadcasts: response.broadcastCount, seeded: response.items.filter((item) => item.seeded).length } });
      const message = mode === 'dry-run'
        ? txt(`تم العثور على ${response.candidatesFound} عنصر جديد.`, `${response.candidatesFound} new items found.`)
        : mode === 'seed'
          ? txt(`تم تهيئة ${response.items.filter((item) => item.seeded).length} عنصر.`, `${response.items.filter((item) => item.seeded).length} items added to the baseline.`)
          : txt(`تم نشر ${response.broadcastCount} عنصر.`, `${response.broadcastCount} items broadcast.`);
      showToast(message, 'success');
      if (mode !== 'dry-run') await refreshLogs();
    } catch (error) {
      if (error instanceof RadarBroadcastRequestError && error.code) {
        const messages: Record<string, [string, string]> = {
          missing_supabase_env: ['إعدادات Supabase للخادم غير مكتملة.', 'Server-side Supabase configuration is incomplete.'],
          supabase_auth_http_error: ['تعذر التحقق من جلسة Supabase.', 'Supabase could not verify the session.'],
          rpc_permission_error: ['تعذر التحقق من صلاحية الإدارة.', 'The admin permission check failed.'],
          auth_timeout: ['انتهت مهلة التحقق من الصلاحية.', 'The authorization check timed out.'],
          admin_permission_required: ['حسابك لا يملك صلاحية إدارة الرادار.', 'Your account does not have permission to manage Radar.'],
          invalid_session: ['انتهت جلستك؛ سجّل الدخول مجدداً.', 'Your session is invalid; please sign in again.'],
        };
        const message = messages[error.code];
        showToast(`${message ? txt(message[0], message[1]) : txt('تعذر تشغيل الرادار.', 'Could not run the radar.')} (${error.code})`, 'error');
      } else {
        showToast(error instanceof Error ? error.message : txt('تعذر تشغيل الرادار.', 'Could not run the radar.'), 'error');
      }
    } finally {
      setAction(null);
    }
  };

  const configBadge = (configured: boolean | undefined) => (
    <span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
      configured === undefined
        ? 'border-[var(--border-hairline)] bg-[var(--surface-container-high)] text-[var(--text-secondary)]'
        : configured
          ? 'border-[var(--accent)]/30 bg-[var(--accent-soft)] text-[var(--accent)]'
          : 'border-[var(--border-hairline)] bg-[var(--surface-container-high)] text-[var(--text-tertiary)]'
    }`}>
      {configured === undefined
        ? txt('شغّل المعاينة للتحقق', 'Run preview to check')
        : configured ? txt('مُفعّل', 'Configured') : txt('بانتظار المفاتيح', 'Awaiting setup')}
    </span>
  );

  const translationStatusText = (status?: string) => {
    const labels: Record<string, [string, string]> = {
      translated_ok: ['تمت الترجمة للعربية', 'Translated to Arabic'],
      already_arabic: ['النص عربي بالفعل', 'Already Arabic'],
      missing_gemini_key: ['مفتاح GEMINI_API_KEY غير مضبوط', 'GEMINI_API_KEY is missing'],
      gemini_timeout: ['انتهت مهلة ترجمة Gemini', 'Gemini translation timed out'],
      gemini_parse_error: ['تعذر تحليل استجابة ترجمة Gemini', 'Could not parse Gemini translation'],
      gemini_empty_output: ['أعاد Gemini ترجمة فارغة', 'Gemini returned empty translation'],
      gemini_unavailable: ['تعذر الاتصال بخدمة Gemini', 'Gemini service is unavailable'],
      gemini_http_400: ['رفض Gemini الطلب (400)', 'Gemini rejected request (400)'],
      gemini_http_403: ['رفض Gemini المفتاح أو الصلاحية (403)', 'Gemini key or permission denied (403)'],
      gemini_http_404: ['النموذج غير متاح (404)', 'Configured model unavailable (404)'],
      gemini_http_429: ['تجاوز حد Gemini (429)', 'Gemini quota/rate limit reached (429)'],
      gemini_http_404_fallback_succeeded_gemini: ['نجح نموذج Gemini المكتشف تلقائياً', 'Discovered Gemini model succeeded'],
      skipped_seed_only: ['تُخطى الذكاء الاصطناعي في تهيئة السجل', 'Gemini skipped during baseline seeding'],
      missing_groq_key: ['مفتاح Groq غير مضبوط', 'Groq key is not configured'],
      missing_openrouter_key: ['مفتاح OpenRouter غير مضبوط', 'OpenRouter key is not configured'],
      translation_providers_unconfigured: ['لم تُضبط مفاتيح مزودي الترجمة', 'No translation provider keys are configured'],
    };
    return status ? labels[status] : undefined;
  };

  return (
    <section className="space-y-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5 sm:p-6" dir={isArabic ? 'rtl' : 'ltr'}>
      <header className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]"><Radio className="h-5 w-5" /></span>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold">{txt('رادار البوت (تيليجرام / ديسكورد)', 'Radar Bot (Telegram / Discord)')}</h2>
            <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">{txt('عاين الألعاب المجانية وأخبار وأدوات الذكاء الاصطناعي الجديدة، أو جهّز خط الأساس، أو انشر ما لم يُرسل سابقاً.', 'Preview new free games, AI news, and creator tools; seed the baseline or broadcast unseen items.')}</p>
          </div>
        </div>
        <button type="button" onClick={() => void refreshLogs()} disabled={action !== null || logsLoading} aria-label={txt('تحديث السجل', 'Refresh logs')} className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] p-2 text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-50">
          {logsLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
        </button>
      </header>

      <div className="flex flex-wrap gap-2">
        <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-container-high)] px-3 py-1.5 text-xs">Telegram {configBadge(result?.telegramConfigured)}</span>
        <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-container-high)] px-3 py-1.5 text-xs">Discord {configBadge(result?.discordConfigured)}</span>
      </div>

      <div className="grid gap-2 sm:flex sm:flex-wrap">
        <button type="button" disabled={action !== null} onClick={() => void run('dry-run')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3 py-2 text-xs font-semibold text-[var(--accent)] disabled:opacity-50">
          {action === 'dry-run' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{txt('معاينة العناصر الجديدة (Dry Run)', 'Preview New Items (Dry Run)')}
        </button>
        <button type="button" disabled={action !== null} onClick={() => void run('seed')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[var(--border-strong)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-50">
          {action === 'seed' ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}{txt('تخطي القديم وتهيئة السجل', 'Seed Baseline')}
        </button>
        <button type="button" disabled={action !== null} onClick={() => void run('broadcast')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-bold text-[var(--on-accent)] disabled:opacity-50">
          {action === 'broadcast' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{txt('نشر الجديد الآن', 'Broadcast Now')}
        </button>
        <button type="button" disabled={action !== null} onClick={() => void run('test-translation')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-50">
          {action === 'test-translation' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{txt('اختبار الترجمة الآن', 'Test Translation Now')}
        </button>
      </div>

      {translationTest && <div className="space-y-3 rounded-xl border border-[var(--accent)]/25 bg-[var(--accent-soft)] p-3" role="status" aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-bold">{txt('نتيجة اختبار الترجمة', 'Translation Test Result')}</h3><span className={`rounded-full border px-2 py-1 text-[10px] font-semibold ${translationTest.ok ? 'border-[var(--accent)]/30 text-[var(--accent)]' : 'border-amber-500/30 text-amber-800 dark:text-amber-200'}`}>{translationTest.ok ? `${translationTest.providerUsed} · ${translationTest.modelUsed}` : txt('لم تنجح الترجمة', 'Translation unavailable')}</span></div>
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] p-3">
          {[[translationTest.translatedTitle, true], [translationTest.translatedSummary, false]].map(([line, isTitle]) => {
            const text = String(line);
            const direction = getRadarPreviewDirection(text);
            return <p key={String(isTitle)} dir={direction} className={`${isTitle ? 'font-bold' : 'mt-1 text-sm leading-6 text-[var(--text-secondary)]'} ${direction === 'rtl' ? 'text-right' : 'text-left'}`}>{text}</p>;
          })}
        </div>
        <ul className="grid gap-2 sm:grid-cols-3">{translationTest.attempts.map((attempt, index) => <li key={`${attempt.provider}-${attempt.model ?? ''}-${index}`} className="min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] p-2 text-xs"><p className="font-semibold">{attempt.provider}{attempt.model ? ` · ${attempt.model}` : ''}</p><p className="mt-1 text-[var(--text-secondary)]">{attempt.status} · {attempt.latencyMs} ms</p>{attempt.errorCode && <p className="mt-1 break-all text-amber-800 dark:text-amber-200">{attempt.errorCode}</p>}{attempt.endpointPath && <p dir="ltr" className="mt-1 break-all text-[10px] text-[var(--text-tertiary)]">{attempt.endpointPath}</p>}{attempt.upstreamMessage && <p dir="auto" className="mt-1 break-words text-[var(--text-secondary)]">{attempt.upstreamMessage}</p>}</li>)}</ul>
      </div>}

      {result && (
        <div className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container-high)] p-3" role="status" aria-live="polite">
          <p className="text-xs font-semibold">{txt(`العناصر الجديدة: ${result.candidatesFound} · المنشورة: ${result.broadcastCount}`, `New items: ${result.candidatesFound} · Broadcast: ${result.broadcastCount}`)}</p>
          {result.translationWarningCode && (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              {txt('تعذرت الترجمة العربية لبعض العناصر؛ عُرض النص الأصلي.', 'Arabic translation was unavailable for some items; original text is shown.')} ({result.translationWarningCode})
            </p>
          )}
          {result.items.length > 0 && (
            <ul className="space-y-2 text-xs text-[var(--text-secondary)]">
              {result.items.slice(0, 5).map((item) => (
                <li key={item.item_key} className="rounded-lg border border-[var(--border-hairline)] p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-[var(--text-primary)]">{item.title}</p>
                    {item.translationStatus && (() => {
                      const statusLabel = translationStatusText(item.translationStatus);
                      const isFailure = item.translationStatus !== 'translated_ok' && item.translationStatus !== 'already_arabic' && item.translationStatus !== 'skipped_seed_only';
                      return <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${isFailure ? 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200' : 'border-[var(--accent)]/25 bg-[var(--accent-soft)] text-[var(--accent)]'}`}>
                        {statusLabel ? txt(statusLabel[0], statusLabel[1]) : item.translationStatus}
                      </span>;
                    })()}
                  </div>
                  {item.summary && <p className="mt-1 line-clamp-2 leading-5">{item.summary}</p>}
                  {item.translationErrorCode && <p className="mt-1 break-all text-[10px] text-amber-800 dark:text-amber-200">{txt('رمز التشخيص:', 'Diagnostic code:')} {item.translationErrorCode}</p>}
                </li>
              ))}
            </ul>
          )}
          {result.items.length === 0 && <p className="text-xs text-[var(--text-secondary)]">{txt('لا توجد عناصر جديدة حالياً.', 'No new items right now.')}</p>}
          {result.dryRun && result.candidatesFound === 0 && <p className="rounded-lg border border-[var(--border-hairline)] p-3 text-xs text-[var(--text-secondary)]">{txt('لم توجد عناصر غير منشورة؛ لذلك لم تُستدعَ خدمة الترجمة. استخدم «اختبار الترجمة الآن» للتحقق من المزودين.', 'There were no unsent items, so translation was skipped. Use “Test Translation Now” to check the providers.')}</p>}
        </div>
      )}

      <div className="space-y-2 border-t border-[var(--border-hairline)] pt-4">
        <h3 className="text-sm font-bold">{txt('آخر 10 عمليات', 'Last 10 Broadcasts')}</h3>
        {logsError ? (
          <p className="flex items-center gap-2 text-xs text-[var(--text-secondary)]"><AlertCircle className="h-4 w-4" />{txt('تعذر تحميل السجل. تأكد من تشغيل ترحيل الرادار.', 'Could not load logs. Confirm the Radar migration has been applied.')}</p>
        ) : logs.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">{txt('لا توجد عمليات مسجلة بعد.', 'No broadcast entries yet.')}</p>
        ) : (
          <ul className="divide-y divide-[var(--border-hairline)]">
            {logs.slice(0, 10).map((log) => (
              <li key={log.id} className="grid min-w-0 gap-1.5 rounded-lg border border-[var(--border-hairline)] px-3 py-2.5 text-xs sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-4 sm:gap-y-1 sm:rounded-none sm:border-0 sm:border-b sm:px-0 sm:py-2">
                <span className="min-w-0 break-words font-medium">{log.title}</span>
                <span className="break-words text-[var(--text-tertiary)]">{new Date(log.sent_at).toLocaleString(isArabic ? 'ar' : 'en-US')}</span>
                <span className="text-[var(--text-secondary)]">{log.telegram_sent ? 'TG ✓' : 'TG —'} · {log.discord_sent ? 'DC ✓' : 'DC —'}</span>
                {log.translationStatus && <span className={`break-all text-[10px] ${log.translationErrorCode ? 'text-amber-800 dark:text-amber-200' : 'text-[var(--text-tertiary)]'}`}>
                  {txt('الترجمة:', 'Translation:')} {translationStatusText(log.translationStatus)?.[isArabic ? 0 : 1] ?? log.translationStatus}
                  {log.translationErrorCode ? ` · ${log.translationErrorCode}` : ''}
                </span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};