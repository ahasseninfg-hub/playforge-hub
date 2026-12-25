import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { BadgeCheck, Loader2, Send, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import { submitDeveloperRightsRequest } from '../services/developerRightsService';
import {
  readDeveloperRightsPrefill,
  toDeveloperRightsRpcPayload,
  validateDeveloperRightsRequest,
  type DeveloperRightsAction,
  type DeveloperRightsFormValues,
  type DeveloperRightsValidationErrors,
} from '../utils/developerRights';

const inputClass = 'mt-1.5 min-h-11 w-full min-w-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-base text-[var(--text-primary)] outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 sm:text-sm';

export const DeveloperRightsPage: React.FC = () => {
  const { search } = useLocation();
  const { lang } = useLanguage();
  const { user } = useAuth();
  const { showToast } = useToast();
  const isArabic = lang === 'ar';
  const txt = (ar: string, en: string) => isArabic ? ar : en;
  const [values, setValues] = useState<DeveloperRightsFormValues>(() => ({
    ...readDeveloperRightsPrefill(search),
    action: 'claim',
    username: '',
    contactEmail: '',
    ownershipProof: '',
    additionalNotes: '',
    honeypot: '',
  }));
  const [errors, setErrors] = useState<DeveloperRightsValidationErrors>({});
  const [sending, setSending] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (user?.username) {
      setValues((current) => current.username.trim()
        ? current
        : { ...current, username: `@${user.username.replace(/^@/, '')}` });
    }
  }, [user?.username]);

  const update = <K extends keyof DeveloperRightsFormValues>(key: K, value: DeveloperRightsFormValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const fieldError = (key: keyof DeveloperRightsValidationErrors) => {
    const message = errors[key];
    if (!message || key === 'honeypot') return null;
    const labels: Record<string, [string, string]> = {
      gameNameOrUrl: ['أدخل اسم اللعبة أو رابطها (بحد أقصى 500 حرف).', 'Enter the game name or URL (up to 500 characters).'],
      gamePageUrl: ['رابط صفحة PlayForge غير صالح.', 'The PlayForge page URL is invalid.'],
      submissionId: ['معرّف الإرسال غير صالح.', 'The submission ID is invalid.'],
      action: ['اختر الإجراء المطلوب.', 'Choose a requested action.'],
      username: ['يجب ألا يتجاوز اسم المستخدم 80 حرفاً.', 'Username must be 80 characters or fewer.'],
      contactEmail: ['أدخل بريداً إلكترونياً صالحاً.', 'Enter a valid email address.'],
      ownershipProof: ['أدخل إثباتاً موجزاً من 5 إلى 1000 حرف.', 'Enter proof between 5 and 1,000 characters.'],
      additionalNotes: ['يجب ألا تتجاوز الملاحظات 500 حرف.', 'Additional notes must be 500 characters or fewer.'],
    };
    return <p className="mt-1 text-xs text-rose-300" role="alert">{txt(...labels[key])}</p>;
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validateDeveloperRightsRequest(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    setSending(true);
    try {
      await submitDeveloperRightsRequest(toDeveloperRightsRpcPayload(values, lang));
      setSubmitted(true);
      showToast(txt('تم استلام طلب حقوق المطوّر للمراجعة.', 'Your Developer Rights request has been received.'), 'success');
    } catch (error) {
      showToast(error instanceof Error
        ? error.message
        : txt('تعذر إرسال الطلب الآن. يرجى المحاولة لاحقاً.', 'Your request could not be sent. Please try again later.'), 'error');
    } finally {
      setSending(false);
    }
  };

  const proofGuidance = isArabic ? [
    'للتأكد من أن الطلب صادر عن المطوّر الحقيقي ومنع البلاغات الكيدية، يكفي أحد الخيارات التالية:',
    'Google Play / App Store: استخدم البريد الرسمي الموجود في خانة «دعم التطبيق (App support)» أو أضف رابط موقع الاستوديو المدرج في المتجر.',
    'itch.io / Steam / موقع خاص: أضف رابط صفحتك الرسمية كمطوّر أو حساب الاستوديو الرسمي المرتبط باللعبة.',
    'لا تشارك أبداً كلمات مرور أو أرقام مبيعات أو أي بيانات حساسة.',
  ] : [
    'To verify the request comes from the real developer and prevent false takedowns, any of the following is enough:',
    'Google Play / App Store: Use the official email listed under "App support" or include the studio website linked on your store page.',
    'itch.io / Steam / Custom Site: Share your official developer page, store profile, or official studio social link.',
    'Never share passwords, revenue figures, or sensitive data.',
  ];

  return (
    <main dir={isArabic ? 'rtl' : 'ltr'} className="mx-auto min-h-[65vh] w-full max-w-4xl min-w-0 px-4 py-8 sm:px-6 sm:py-12">
      <header className="mb-6 max-w-2xl">
        <span className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-soft)] bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--accent)]">
          <ShieldCheck aria-hidden="true" className="h-4 w-4" />
          {txt('حقوق المطوّرين', 'Developer Rights')}
        </span>
        <h1 className="mt-4 font-display text-2xl font-extrabold sm:text-3xl">
          {txt('المطالبة بملكية صفحة لعبة أو طلب إزالتها', 'Claim game page ownership or request removal')}
        </h1>
        <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">
          {txt('نراجع طلبات المطوّرين بهدوء ونتواصل عبر البريد الرسمي للتحقق من ملكية الصفحة.', 'We review developer requests carefully and use the official contact email to verify page ownership.')}
        </p>
      </header>

      <section className="relative rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 shadow-xl shadow-black/10 sm:p-6">
        {submitted ? (
          <div role="status" className="rounded-xl border border-[var(--accent-soft)] bg-[var(--accent-soft)] p-5 text-sm leading-7 text-[var(--text-primary)]">
            <p className="flex items-center gap-2 font-bold text-[var(--accent)]"><BadgeCheck aria-hidden="true" className="h-5 w-5" />{txt('تم استلام طلبك بنجاح.', 'Your request has been received.')}</p>
            <p className="mt-2">{txt('تستغرق المراجعة عادةً من 24 إلى 48 ساعة. سنتواصل معك عبر البريد الرسمي الذي أدخلته.', 'Review typically takes 24–48 hours. We’ll contact you using the official email you provided.')}</p>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="relative space-y-5">
            <label className="block min-w-0 text-sm font-semibold">
              {txt('اسم اللعبة أو رابط صفحة PlayForge', 'Game name or PlayForge game URL')} <span className="text-rose-300" aria-hidden="true">*</span>
              <input required maxLength={500} value={values.gameNameOrUrl} onChange={(event) => update('gameNameOrUrl', event.target.value)} className={inputClass} />
              {fieldError('gameNameOrUrl')}
            </label>

            {values.gamePageUrl && <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs">
              <p className="font-semibold text-[var(--text-secondary)]">{txt('رابط صفحة اللعبة على PlayForge', 'PlayForge game page URL')}</p>
              <bdi dir="ltr" className="mt-1 block break-all text-start text-[var(--accent)]">{values.gamePageUrl}</bdi>
              {fieldError('gamePageUrl')}
            </div>}
            {values.submissionId && <div className="break-all text-xs text-[var(--text-tertiary)]"><span className="font-semibold">{txt('معرّف الإرسال:', 'Submission ID:')}</span> <bdi dir="ltr">{values.submissionId}</bdi>{fieldError('submissionId')}</div>}

            <fieldset className="min-w-0">
              <legend className="mb-2 text-sm font-semibold">{txt('الإجراء المطلوب', 'Requested action')} <span className="text-rose-300" aria-hidden="true">*</span></legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {([
                  ['claim', 'نقل ملكية الصفحة إلى حسابي', 'Claim page ownership (transfer to my account)'],
                  ['remove', 'حذف اللعبة من الموقع', 'Request game removal'],
                ] as Array<[DeveloperRightsAction, string, string]>).map(([action, ar, en]) => (
                  <label key={action} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition ${values.action === action ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]' : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'}`}>
                    <input type="radio" name="requested-action" required checked={values.action === action} onChange={() => update('action', action)} className="h-4 w-4 accent-[var(--accent)]" />
                    <span>{txt(ar, en)}</span>
                  </label>
                ))}
              </div>
              {fieldError('action')}
            </fieldset>

            {values.action === 'claim' && <label className="block min-w-0 text-sm font-semibold">
              {txt('اسم مستخدم حساب PlayForge (اختياري)', 'PlayForge account username (optional)')}
              <input dir="ltr" maxLength={80} value={values.username} onChange={(event) => update('username', event.target.value)} placeholder="@username" className={`${inputClass} text-left`} />
              {fieldError('username')}
            </label>}

            <label className="block min-w-0 text-sm font-semibold">
              {txt('البريد الإلكتروني الرسمي للتواصل', 'Official contact email')} <span className="text-rose-300" aria-hidden="true">*</span>
              <input dir="ltr" type="email" required maxLength={320} value={values.contactEmail} onChange={(event) => update('contactEmail', event.target.value)} className={`${inputClass} text-left`} />
              <span className="mt-1.5 block text-xs font-normal leading-5 text-[var(--text-tertiary)]">{txt('يفضّل استخدام البريد الرسمي للمطوّر أو الاستوديو (مثل بريد دعم التطبيق في المتجر).', 'Prefer your official studio/developer email (e.g., the App support email on the store).')}</span>
              {fieldError('contactEmail')}
            </label>

            <label className="block min-w-0 text-sm font-semibold">
              {txt('إثبات ملكية سريع (رابط أو ملاحظة قصيرة)', 'Quick ownership proof (link or short note)')} <span className="text-rose-300" aria-hidden="true">*</span>
              <textarea required minLength={5} maxLength={1000} rows={3} value={values.ownershipProof} onChange={(event) => update('ownershipProof', event.target.value)} className={`${inputClass} min-h-24 resize-y`} />
              <span className="mt-1 block text-end text-[11px] font-normal tabular-nums text-[var(--text-tertiary)]">{values.ownershipProof.length}/1000</span>
              {fieldError('ownershipProof')}
            </label>

            <div className="rounded-xl border border-[var(--accent-soft)] bg-[var(--accent-soft)]/40 p-3.5 text-xs leading-6 text-[var(--text-secondary)]">
              <p className="font-semibold text-[var(--text-primary)]">{proofGuidance[0]}</p>
              <ul className="mt-1 list-disc space-y-0.5 ps-5">
                {proofGuidance.slice(1).map((line) => <li key={line}>{line}</li>)}
              </ul>
            </div>

            <label className="block min-w-0 text-sm font-semibold">
              {txt('ملاحظات إضافية (اختياري)', 'Additional notes (optional)')}
              <textarea maxLength={500} rows={2} value={values.additionalNotes} onChange={(event) => update('additionalNotes', event.target.value)} className={`${inputClass} min-h-20 resize-y`} />
              <span className="mt-1 block text-end text-[11px] font-normal tabular-nums text-[var(--text-tertiary)]">{values.additionalNotes.length}/500</span>
              {fieldError('additionalNotes')}
            </label>

            <div aria-hidden="true" className="pointer-events-none absolute start-0 top-0 -z-10 h-px w-px overflow-hidden opacity-0">
              <label>Leave this field empty<input tabIndex={-1} autoComplete="off" value={values.honeypot} onChange={(event) => update('honeypot', event.target.value)} /></label>
            </div>

            <button type="submit" disabled={sending} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-purple-500 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-violet-950/30 transition hover:-translate-y-0.5 hover:shadow-violet-900/30 disabled:cursor-wait disabled:opacity-60 sm:w-auto">
              {sending ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Send aria-hidden="true" className="h-4 w-4" />}
              {sending ? txt('جارٍ إرسال الطلب...', 'Submitting request...') : txt('إرسال الطلب للمراجعة', 'Submit for review')}
            </button>
          </form>
        )}
      </section>
    </main>
  );
};