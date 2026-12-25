import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { BadgeCheck, ImageUp, Loader2, Send, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import { submitDeveloperRightsRequest, uploadDeveloperRightsProof } from '../services/developerRightsService';
import {
  readDeveloperRightsPrefill,
  toDeveloperRightsRpcPayload,
  validateDeveloperRightsRequest,
  validateDeveloperRightsProofFile,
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
  const [proofImage, setProofImage] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const proofInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (user?.username) {
      setValues((current) => current.username.trim()
        ? current
        : { ...current, username: `@${user.username.replace(/^@/, '')}` });
    }
  }, [user?.username]);

  useEffect(() => {
    if (!proofImage) {
      setProofPreview(null);
      return;
    }
    const previewUrl = URL.createObjectURL(proofImage);
    setProofPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [proofImage]);

  const update = <K extends keyof DeveloperRightsFormValues>(key: K, value: DeveloperRightsFormValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const fieldError = (key: keyof DeveloperRightsValidationErrors) => {
    const message = errors[key];
    if (!message || key === 'honeypot') return null;
    const labels: Record<string, [string, string]> = {
      gameNameOrUrl: ['أدخل اسم اللعبة أو رابطها (بحد أقصى 500 حرف).', 'Enter the game name or URL (up to 500 characters).'],
      gamePageUrl: ['رابط صفحة PlayForge Hub غير صالح.', 'The PlayForge Hub page URL is invalid.'],
      submissionId: ['معرّف الإرسال غير صالح.', 'The submission ID is invalid.'],
      action: ['اختر الإجراء المطلوب.', 'Choose a requested action.'],
      username: ['يجب ألا يتجاوز اسم المستخدم 80 حرفاً.', 'Username must be 80 characters or fewer.'],
      contactEmail: ['أدخل بريداً إلكترونياً صالحاً.', 'Enter a valid email address.'],
      ownershipProof: ['يجب ألا يتجاوز الرابط أو الملاحظة الإضافية 500 حرف.', 'The extra link or note must be 500 characters or fewer.'],
      proofImage: ['ارفع صورة PNG أو JPEG أو WebP لا يتجاوز حجمها 5 ميجابايت.', 'Upload a PNG, JPEG, or WebP image no larger than 5 MB.'],
      additionalNotes: ['يجب ألا تتجاوز الملاحظات 500 حرف.', 'Additional notes must be 500 characters or fewer.'],
    };
    if (key === 'proofImage' && message === 'type') {
      return <p className="mt-1 text-xs text-rose-300" role="alert">{txt('نوع الملف غير مدعوم. اختر PNG أو JPEG أو WebP.', 'Unsupported file type. Choose PNG, JPEG, or WebP.')}</p>;
    }
    if (key === 'proofImage' && message === 'size') {
      return <p className="mt-1 text-xs text-rose-300" role="alert">{txt('يجب ألا يتجاوز حجم الصورة 5 ميجابايت.', 'The screenshot must be no larger than 5 MB.')}</p>;
    }
    return <p className="mt-1 text-xs text-rose-300" role="alert">{txt(...labels[key])}</p>;
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validateDeveloperRightsRequest(values, proofImage);
    setErrors(nextErrors);
    if (values.honeypot.trim() || Object.keys(nextErrors).length > 0) return;
    setSending(true);
    try {
      const proofImagePath = await uploadDeveloperRightsProof(proofImage!);
      await submitDeveloperRightsRequest(toDeveloperRightsRpcPayload(values, lang, proofImagePath));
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
    'Google Play: لقطة مقصوصة تُظهر اسم لعبتك داخل لوحة Google Play Console (من قائمة All apps أو الشريط العلوي).',
    'Apple App Store: لقطة مقصوصة تُظهر اسم اللعبة داخل App Store Connect.',
    'itch.io: لقطة تُظهر سطر لعبتك داخل Dashboard وبجانبه زر Edit.',
    'Steam: لقطة مقصوصة تُظهر اسم اللعبة داخل الشريط العلوي في Steamworks.',
    'موقع خاص (.com أو غيره): لقطة تُظهر اسم المشروع أو النطاق داخل لوحة الاستضافة أو لوحة الموقع (مثل Vercel أو GitHub أو Cloudflare أو cPanel).',
  ] : [
    'Google Play: A cropped screenshot showing your game title inside Google Play Console (All apps list or top bar).',
    'Apple App Store: A cropped screenshot showing your game inside App Store Connect.',
    'itch.io: A screenshot showing your game row in your Dashboard with the Edit button visible.',
    'Steam: A cropped screenshot showing your game title in the Steamworks top bar.',
    'Custom Website (.com, etc.): A screenshot showing your project or domain inside your hosting/site dashboard (e.g., Vercel, GitHub, Cloudflare, or cPanel).',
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
              {txt('اسم اللعبة أو رابط صفحة PlayForge Hub', 'Game name or PlayForge Hub game URL')} <span className="text-rose-300" aria-hidden="true">*</span>
              <input required maxLength={500} value={values.gameNameOrUrl} onChange={(event) => update('gameNameOrUrl', event.target.value)} className={inputClass} />
              {fieldError('gameNameOrUrl')}
            </label>

            {values.gamePageUrl && <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs">
              <p className="font-semibold text-[var(--text-secondary)]">{txt('رابط صفحة اللعبة على PlayForge Hub', 'PlayForge Hub game page URL')}</p>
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
              {txt('اسم مستخدم حساب PlayForge Hub (اختياري)', 'PlayForge Hub account username (optional)')}
              <input dir="ltr" maxLength={80} value={values.username} onChange={(event) => update('username', event.target.value)} placeholder="@username" className={`${inputClass} text-left`} />
              {fieldError('username')}
            </label>}

            <label className="block min-w-0 text-sm font-semibold">
              {txt('البريد الإلكتروني الرسمي للتواصل', 'Official contact email')} <span className="text-rose-300" aria-hidden="true">*</span>
              <input dir="ltr" type="email" required maxLength={320} value={values.contactEmail} onChange={(event) => update('contactEmail', event.target.value)} className={`${inputClass} text-left`} />
              <span className="mt-1.5 block text-xs font-normal leading-5 text-[var(--text-tertiary)]">{txt('يفضّل استخدام البريد الرسمي للمطوّر أو الاستوديو (مثل بريد دعم التطبيق في المتجر).', 'Prefer your official studio/developer email (e.g., the App support email on the store).')}</span>
              {fieldError('contactEmail')}
            </label>

            <section aria-labelledby="ownership-proof-heading" className="min-w-0 space-y-3">
              <div>
                <h2 id="ownership-proof-heading" className="text-sm font-bold">{txt('صورة إثبات الملكية', 'Ownership proof screenshot')} <span className="text-rose-300" aria-hidden="true">*</span></h2>
                <p className="mt-1 text-xs leading-5 text-[var(--text-tertiary)]">{txt('ارفع لقطة شاشة مقصوصة تثبت وصولك إلى لوحة التحكم الرسمية للعبة.', 'Upload a cropped screenshot proving access to the game’s official dashboard.')}</p>
              </div>
              <label htmlFor="developer-rights-proof-image" className="block rounded-xl border border-dashed border-[var(--accent-soft)] bg-white/[0.02] p-3 text-sm">
                <span className="mb-2 flex items-center gap-2 font-semibold"><ImageUp aria-hidden="true" className="h-4 w-4 text-[var(--accent)]" />{txt('اختر صورة الإثبات', 'Choose proof screenshot')}</span>
                <input
                  ref={proofInputRef}
                  id="developer-rights-proof-image"
                  aria-label={txt('صورة إثبات الملكية', 'Ownership proof screenshot')}
                  type="file"
                  required
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(event) => {
                    const selected = event.target.files?.[0] ?? null;
                    const fileError = validateDeveloperRightsProofFile(selected);
                    if (fileError) {
                      setProofImage(null);
                      setErrors((current) => ({ ...current, proofImage: fileError }));
                      event.currentTarget.value = '';
                      return;
                    }
                    setProofImage(selected);
                    setErrors((current) => ({ ...current, proofImage: undefined }));
                  }}
                  className="block w-full min-w-0 text-xs text-[var(--text-secondary)] file:me-3 file:min-h-10 file:rounded-lg file:border-0 file:bg-[var(--accent-soft)] file:px-3 file:font-semibold file:text-[var(--accent)]"
                />
                <span className="mt-2 block text-xs font-normal text-[var(--text-tertiary)]">{txt('PNG أو JPEG أو WebP · الحد الأقصى 5 ميجابايت', 'PNG, JPEG, or WebP · 5 MB maximum')}</span>
              </label>
              {proofImage && proofPreview && <div className="min-w-0 rounded-xl border border-white/10 bg-black/20 p-3">
                <img src={proofPreview} alt={txt('معاينة صورة إثبات الملكية', 'Ownership proof screenshot preview')} className="max-h-56 w-full rounded-lg object-contain" />
                <p className="mt-2 break-all text-xs text-[var(--text-secondary)]">{proofImage.name} · {(proofImage.size / 1024 / 1024).toFixed(2)} MB</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" onClick={() => proofInputRef.current?.click()} className="min-h-10 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-semibold">{txt('استبدال الصورة', 'Replace screenshot')}</button>
                  <button type="button" onClick={() => {
                    setProofImage(null);
                    if (proofInputRef.current) proofInputRef.current.value = '';
                    setErrors((current) => ({ ...current, proofImage: 'required' }));
                  }} className="min-h-10 rounded-lg border border-rose-500/30 px-3 text-xs font-semibold text-rose-300">{txt('إزالة الصورة', 'Remove screenshot')}</button>
                </div>
              </div>}
              {fieldError('proofImage')}

              <div className="rounded-xl border border-white/10 bg-gradient-to-br from-violet-500/[0.08] to-white/[0.02] p-3.5 text-xs leading-6 text-[var(--text-secondary)]">
                <h3 className="font-bold text-[var(--text-primary)]">{txt('كيف تلتقط صورة إثبات الملكية بأمان؟', 'How to take a safe ownership screenshot')}</h3>
                <ul className="mt-1 list-disc space-y-0.5 ps-5">
                  {proofGuidance.map((line) => <li key={line}>{line}</li>)}
                </ul>
                <p className="mt-3 rounded-lg border border-[var(--accent-soft)] bg-[var(--accent-soft)]/50 p-3 font-medium text-[var(--text-primary)]">
                  {txt(
                    'يمكنك قصّ أو طمس أي بيانات حساسة (الأرباح، الإحصائيات، البريد، المفاتيح). هذه الصورة سرّية تماماً لمراجعة الإدارة فقط، ولا تُنشر على الموقع، وتُحذف بعد انتهاء المراجعة.',
                    'Feel free to crop or blur any sensitive info (revenue, stats, email, or keys). This image is strictly private for admin review only, never shown publicly, and deleted after review.',
                  )}
                </p>
              </div>
            </section>

            <label className="block min-w-0 text-sm font-semibold">
              {txt('رابط أو ملاحظة إضافية قصيرة (اختياري)', 'Extra link or short note (optional)')}
              <input maxLength={500} value={values.ownershipProof} onChange={(event) => update('ownershipProof', event.target.value)} placeholder={txt('رابط صفحة المطوّر الرسمية أو توضيح مختصر', 'Official developer page link or a short note')} className={inputClass} />
              <span className="mt-1 block text-end text-[11px] font-normal tabular-nums text-[var(--text-tertiary)]">{values.ownershipProof.length}/500</span>
              {fieldError('ownershipProof')}
            </label>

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