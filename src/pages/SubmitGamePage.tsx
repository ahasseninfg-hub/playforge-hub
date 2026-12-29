import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, ExternalLink, Gamepad2, Loader2, Send } from 'lucide-react';
import { AdminCoverImageField } from '../components/AdminCoverImageField';
import { OptionalGameDetailsFields } from '../components/admin/OptionalGameDetailsFields';
import { SubmitGameGuide } from '../components/SubmitGameGuide';
import { useFormImagePaste } from '../hooks/useFormImagePaste';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import type { GameSubmission, GameSubmissionPlatform } from '../types';
import { isSafeAdminCoverUrl } from '../utils/adminCoverUpload';
import { parseSafeSubmissionUrl, submissionPlatformFromQuery, validateGameSubmission } from '../utils/gameSubmission';
import { formatGameSubmissionError } from '../utils/gameSubmissionErrors';
import { emptyOptionalGameDetails, optionalDetailsToMetadata, type OptionalGameDetails } from '../utils/gameDetails';
import { getSubmissionContactEmail, listMyGameSubmissions, submitGameSubmission, uploadGameSubmissionCover } from '../services/gameSubmissionService';
import { getUnifiedCategoryLabel } from '../utils/unifiedCategories';
import { UnifiedCategorySelect } from '../components/UnifiedCategorySelect';
import { sanitizeReferralSourceOther, type SubmissionReferralSource } from '../utils/submissionReferralSource';

export const SubmitGamePage: React.FC = () => {
  const { lang, t } = useLanguage();
  const { user, openAuthModal } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const isArabic = lang === 'ar';
  const text = (ar: string, en: string) => isArabic ? ar : en;
  const [platform, setPlatform] = useState<GameSubmissionPlatform>(() => submissionPlatformFromQuery(searchParams.get('platform')));
  const [developerName, setDeveloperName] = useState(user?.display_name ?? '');
  const [contactEmail, setContactEmail] = useState('');
  const [title, setTitle] = useState('');
  const [titleAr, setTitleAr] = useState('');
  const [description, setDescription] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [genre, setGenre] = useState('arcade_casual');
  const [tags, setTags] = useState('');
  const [referralSource, setReferralSource] = useState<SubmissionReferralSource | null>(null);
  const [referralSourceOther, setReferralSourceOther] = useState('');
  const [gameUrl, setGameUrl] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [store, setStore] = useState('Steam');
  const [mobileOs, setMobileOs] = useState('Android');
  const [secondaryUrl, setSecondaryUrl] = useState('');
  const [priceLabel, setPriceLabel] = useState('Free');
  const [mobileFriendly, setMobileFriendly] = useState(true);
  const [gameDetails, setGameDetails] = useState<OptionalGameDetails>(emptyOptionalGameDetails);
  const [uploading, setUploading] = useState(false);
  const [compression, setCompression] = useState<{ originalSize: number; compressedSize: number; savingsPercent: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submissions, setSubmissions] = useState<GameSubmission[]>([]);

  useEffect(() => {
    setPlatform(submissionPlatformFromQuery(searchParams.get('platform')));
  }, [searchParams]);

  useEffect(() => {
    if (!user) return;
    setDeveloperName((current) => current || user.display_name);
    let active = true;
    setLoading(true);
    Promise.allSettled([getSubmissionContactEmail(), listMyGameSubmissions(user.id)])
      .then(([emailResult, submissionsResult]) => {
        if (!active) return;
        if (emailResult.status === 'fulfilled') setContactEmail((current) => current || emailResult.value);
        else setError(`${text('تعذر تحميل بريد الحساب. يمكنك إدخال بريد صالح يدوياً.', 'Could not load the account email. You can enter a valid email manually.')} (${formatGameSubmissionError(emailResult.reason)})`);
        if (submissionsResult.status === 'fulfilled') setSubmissions(submissionsResult.value);
        else setError(`${text('تعذر تحميل طلباتك. تحقق من صلاحيات قاعدة البيانات وحاول مجدداً.', 'Could not load your submissions. Check database access and retry.')} (${formatGameSubmissionError(submissionsResult.reason)})`);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user, isArabic]);

  const mobileMeta = useMemo(() => {
    if (platform !== 'mobile') return {};
    return {
      mobileOs,
      mode: mobileOs === 'Mobile Web' ? 'mobile_web' : secondaryUrl ? 'hybrid' : 'store',
      platforms: mobileOs === 'Android' ? ['android'] : mobileOs === 'iOS' ? ['ios'] : mobileOs === 'Android & iOS' ? ['android', 'ios'] : ['mobile_web'],
    };
  }, [mobileOs, platform, secondaryUrl]);

  const validationCode = validateGameSubmission({
    platform, title, developerName, contactEmail, description, genre, gameUrl, coverImageUrl: coverUrl,
    platformMeta: { store: store === 'Official Site' ? 'official site' : store.toLowerCase(), mobileOs, secondaryUrl },
  });

  const validationMessage = (code: string) => ({
    title_invalid: text('أدخل اسم اللعبة (حتى 120 حرفاً).', 'Enter a game title (up to 120 characters).'),
    developer_invalid: text('أدخل اسم المطوّر أو الاستوديو.', 'Enter a developer or studio name.'),
    email_invalid: text('أدخل بريداً إلكترونياً صالحاً للإشعارات.', 'Enter a valid email address for notifications.'),
    description_invalid: text('أدخل وصفاً (حتى 4000 حرف).', 'Enter a description (up to 4,000 characters).'),
    genre_invalid: text('أدخل تصنيف اللعبة.', 'Enter a game genre.'),
    https_required: text('يجب أن تكون روابط اللعبة والغلاف آمنة وتبدأ بـ HTTPS.', 'Game and cover links must be safe HTTPS URLs.'),
    unofficial_portal: text('استخدم رابط اللعبة الرسمي، وليس بوابة ألعاب أو مرآة تنزيل.', 'Use the official game link, not a game portal or download mirror.'),
    pc_store_mismatch: text('اختر المتجر المطابق للرابط أو استخدم الموقع الرسمي.', 'Choose the storefront matching the URL, or select Official Site.'),
    mobile_store_mismatch: text('رابط المتجر لا يطابق نظام الهاتف المختار.', 'The store URL does not match the selected mobile platform.'),
    mobile_secondary_store_mismatch: text('أدخل رابط المتجر الآخر المطابق للنظام المتبقي.', 'Enter the other official store URL for the remaining platform.'),
    mobile_platform_required: text('اختر نظام الهاتف.', 'Choose a mobile platform.'),
  } as Record<string, string>)[code] ?? text('راجع البيانات والرابط الرسمي.', 'Review the submission details and official link.');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) { openAuthModal(); return; }
    if (validationCode) { setError(validationMessage(validationCode)); return; }
    if (!isSafeAdminCoverUrl(coverUrl)) { setError(text('رابط الغلاف غير آمن.', 'The cover URL is not safe.')); return; }
    setSubmitting(true);
    setError('');
    try {
      const mobileLinks: Record<string, string> = {};
      if (platform === 'mobile') {
        if (mobileOs === 'Android') mobileLinks.googlePlay = gameUrl.trim();
        else if (mobileOs === 'iOS') mobileLinks.appStore = gameUrl.trim();
        else if (mobileOs === 'Android & iOS') {
          if (new URL(gameUrl).hostname === 'play.google.com') mobileLinks.googlePlay = gameUrl.trim();
          else mobileLinks.appStore = gameUrl.trim();
          if (secondaryUrl.trim()) {
            if (new URL(secondaryUrl).hostname === 'play.google.com') mobileLinks.googlePlay = secondaryUrl.trim();
            else mobileLinks.appStore = secondaryUrl.trim();
          }
        } else mobileLinks.webPlay = gameUrl.trim();
      }
      const platformMeta: Record<string, unknown> = {
        title_ar: titleAr.trim() || title.trim(),
        summary_ar: descriptionAr.trim() || description.trim(),
        summary_en: description.trim(),
        priceLabel,
        ...(platform === 'pc' ? { store } : {}),
        ...(platform === 'mobile' ? {
          ...mobileMeta,
          secondaryUrl: secondaryUrl.trim(),
          officialLinks: mobileLinks,
          developer: developerName.trim(),
          orientation: 'both',
          pricing: priceLabel.toLowerCase().includes('free') ? 'free' : 'paid',
          offlinePlayable: false,
          multiplayer: false,
          sizeLabel: 'See official store',
          rating: 4.5,
          mode: mobileOs === 'Mobile Web' ? 'mobile_web' : secondaryUrl.trim() ? 'hybrid' : 'store',
        } : {}),
        ...(platform === 'web' ? { mobileFriendly } : {}),
        ...optionalDetailsToMetadata(gameDetails),
      };
      const cleanReferralOther = sanitizeReferralSourceOther(referralSourceOther);
      const selectedReferralSource = referralSource === 'other' && !cleanReferralOther ? null : referralSource;
      const result = await submitGameSubmission({
        user_id: user.id,
        developer_name: developerName.trim(),
        contact_email: contactEmail.trim(),
        platform,
        title: title.trim(),
        description: description.trim(),
        genre: genre.trim(),
        tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean).slice(0, 12),
        game_url: gameUrl.trim(),
        cover_image_url: coverUrl.trim(),
        platform_meta: platformMeta,
        ...(selectedReferralSource ? {
          referral_source: selectedReferralSource,
          referral_source_other: selectedReferralSource === 'other' ? cleanReferralOther : null,
        } : {}),
      });
      setSubmissions((current) => [result.submission, ...current]);
      setTitle(''); setTitleAr(''); setDescription(''); setDescriptionAr(''); setTags(''); setGameUrl(''); setCoverUrl(''); setSecondaryUrl('');
      setReferralSource(null); setReferralSourceOther('');
      setGameDetails(emptyOptionalGameDetails());
      showToast(result.referralSourceSaved
        ? text('تم استلام طلبك للمراجعة.', 'Your submission was sent for review.')
        : text('تم استلام طلبك، لكن لم يُحفظ مصدر الإحالة لأن تحديث قاعدة البيانات لم يُطبّق بعد.', 'Your submission was received, but its referral source was not saved because the database update is not applied yet.'), result.referralSourceSaved ? 'success' : 'info');
    } catch (submitError) {
      const message = submitError instanceof Error ? submitError.message : '';
      setError(/five pending/i.test(message)
        ? text('لديك بالفعل خمسة طلبات قيد المراجعة. انتظر تحديث حالتها قبل الإرسال.', 'You already have five pending submissions. Wait for a status update before submitting again.')
        : `${text('تعذر حفظ الطلب في Supabase. تحقق من تسجيل الدخول والسياسات ثم أعد المحاولة.', 'Supabase did not persist the submission. Check sign-in and database policies, then retry.')} (${formatGameSubmissionError(submitError)})`);
    } finally { setSubmitting(false); }
  };

  const uploadCover = async (file: File) => {
    if (!user) throw new Error(text('سجّل الدخول أولاً لرفع الغلاف.', 'Sign in before uploading a cover.'));
    setUploading(true);
    try {
      const result = await uploadGameSubmissionCover(file, user.id);
      setCoverUrl(result.url);
      setCompression(result.compression);
    } catch (uploadError) {
      setError(`${text('تعذر رفع الصورة إلى التخزين.', 'Could not upload the image to storage.')} (${formatGameSubmissionError(uploadError)})`);
    } finally { setUploading(false); }
  };

  const formImagePaste = useFormImagePaste({
    coverIsSet: Boolean(coverUrl),
    onCover: (file) => { void uploadCover(file); },
  });

  const platformLabels: Record<GameSubmissionPlatform, [string, string]> = {
    web: ['ألعاب الويب', 'Web Games'], mobile: ['ألعاب الهاتف', 'Mobile Games'], pc: ['ألعاب PC', 'PC Games'],
  };

  if (!user) return <div className="mx-auto max-w-3xl px-4 py-12">
    <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-6 text-center sm:p-10">
      <Gamepad2 className="mx-auto h-10 w-10 text-[var(--accent)]" />
      <h1 className="mt-4 font-display text-2xl font-bold">{text('أضف لعبتك إلى ألعاب المطورين', 'List your game in Developer Games')}</h1>
      <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[var(--text-secondary)]">{text('سجّل الدخول لإرسال لعبة برابط رسمي مباشر. سيراجعها فريق PlayForge قبل ظهورها في الكتالوج.', 'Sign in to submit a game with its direct official link. The PlayForge team reviews submissions before publication.')}</p>
      <SubmitGameGuide guide={t.submitGameGuide} platform={platform} />
      <button type="button" onClick={() => openAuthModal()} className="mt-6 min-h-11 rounded-xl bg-[var(--accent)] px-5 font-bold text-[var(--on-accent)]">{text('تسجيل الدخول', 'Sign in')}</button>
    </section>
  </div>;

  return <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
    <header className="relative overflow-hidden rounded-3xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-6 sm:p-9">
      <div aria-hidden="true" className="pointer-events-none absolute -end-10 -top-20 h-56 w-56 rounded-full bg-violet-500/15 blur-3xl" />
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--accent)]">{text('بوابة المطورين', 'Developer Portal')}</p>
      <h1 className="mt-2 font-display text-3xl font-extrabold">{text('أضف لعبتك', 'Submit Your Game')}</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--text-secondary)]">{text('روابط رسمية فقط. لا نضمّن الألعاب في إطارات؛ يفتح اللاعب الموقع أو المتجر الرسمي مباشرة.', 'Official links only. Games are never embedded; players open the official site or store directly.')}</p>
    </header>

    <div className="grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,.8fr)]">
      <form onSubmit={submit} onPaste={formImagePaste.handleFormPaste} className="min-w-0 space-y-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 sm:p-6">
        <div className="flex flex-wrap gap-2" role="group" aria-label={text('نوع اللعبة', 'Game platform')}>
          {(Object.keys(platformLabels) as GameSubmissionPlatform[]).map((value) => <button key={value} type="button" aria-pressed={platform === value} onClick={() => setPlatform(value)} className={`min-h-11 rounded-xl border px-4 text-sm font-bold ${platform === value ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'}`}>{text(...platformLabels[value])}</button>)}
        </div>
        <SubmitGameGuide guide={t.submitGameGuide} platform={platform} />
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold">{text('اسم اللعبة', 'Game title')}<input dir="ltr" required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-left text-base sm:text-sm" /></label>
          <label className="text-sm font-semibold">{text('اسم المطور / الاستوديو', 'Developer / Studio')}<input dir="auto" required maxLength={80} value={developerName} onChange={(event) => setDeveloperName(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm" /></label>
          <label className="text-sm font-semibold">{text('البريد للإشعارات', 'Notification email')}<input dir="ltr" required type="email" value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-left text-base sm:text-sm" /></label>
          <label className="text-sm font-semibold">{text('التصنيف', 'Category')}<UnifiedCategorySelect className="mt-1" value={genre} language={lang} ariaLabel={text('التصنيف', 'Category')} onChange={(value) => { if (value !== 'all') setGenre(value); }} /></label>
          <label className="text-sm font-semibold">{text('العنوان بالعربية (اختياري)', 'Arabic title (optional)')}<input dir="rtl" value={titleAr} onChange={(event) => setTitleAr(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm" /></label>
          <label className="text-sm font-semibold">{text('وسوم، افصل بينها بفاصلة', 'Tags, comma separated')}<input dir="ltr" value={tags} onChange={(event) => setTags(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-left text-base sm:text-sm" /></label>
        </div>

        {platform === 'pc' && <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold">{text('المتجر الرسمي', 'Store')}<select value={store} onChange={(event) => setStore(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm">{['Steam', 'itch.io', 'Epic', 'GOG', 'Official Site'].map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="text-sm font-semibold">{text('السعر / مجاني', 'Price / Free label')}<input value={priceLabel} onChange={(event) => setPriceLabel(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm" /></label>
        </div>}
        {platform === 'mobile' && <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold">{text('النظام / المتجر', 'Platform / Store')}<select value={mobileOs} onChange={(event) => setMobileOs(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm">{['Android', 'iOS', 'Android & iOS', 'Mobile Web'].map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="text-sm font-semibold">{text('السعر / مجاني', 'Price / Free label')}<input value={priceLabel} onChange={(event) => setPriceLabel(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm" /></label>
          {mobileOs === 'Android & iOS' && <label className="text-sm font-semibold sm:col-span-2">{text('رابط المتجر الآخر (اختياري)', 'Other store URL (optional)')}<input dir="ltr" type="url" value={secondaryUrl} onChange={(event) => setSecondaryUrl(event.target.value)} placeholder="https://" className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-left text-base sm:text-sm" /></label>}
        </div>}
        {platform === 'web' && <label className="flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-sm"><input type="checkbox" checked={mobileFriendly} onChange={(event) => setMobileFriendly(event.target.checked)} className="accent-[var(--accent)]" />{text('متوافقة مع الهاتف', 'Mobile friendly')}</label>}

        <OptionalGameDetailsFields value={gameDetails} onChange={setGameDetails} isArabic={isArabic} />

        <label className="block text-sm font-semibold">{text('الوصف', 'Description')}<textarea dir="ltr" required maxLength={4000} rows={4} value={description} onChange={(event) => setDescription(event.target.value)} className="mt-1 min-h-28 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-left text-base sm:text-sm" /><span className="mt-1 block text-end text-xs text-[var(--text-secondary)]">{description.length}/4000</span></label>
        <label className="block text-sm font-semibold">{text('الوصف بالعربية (اختياري)', 'Arabic description (optional)')}<textarea dir="rtl" rows={3} value={descriptionAr} onChange={(event) => setDescriptionAr(event.target.value)} className="mt-1 min-h-24 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-base sm:text-sm" /></label>
        <label className="block text-sm font-semibold">{text('رابط اللعبة الرسمي HTTPS', 'Official game URL (HTTPS)')}<input dir="ltr" required type="url" inputMode="url" value={gameUrl} onChange={(event) => setGameUrl(event.target.value)} placeholder="https://" className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-left text-base sm:text-sm" /></label>
        <AdminCoverImageField value={coverUrl} onChange={setCoverUrl} onUpload={uploadCover} isArabic={isArabic} uploading={uploading} compression={compression} />
        <p className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs leading-5 text-[var(--text-secondary)]">{text('تُقبل خمسة طلبات قيد المراجعة كحد أقصى. لا نستخدم إطارات خارجية.', 'Up to five pending submissions are allowed per account. External game frames are not used.')}</p>
        {error && <p role="alert" className="break-words rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">{error}</p>}
        <div className="grid items-end gap-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/60 p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_auto]">
          <section className="min-w-0">
            <h2 className="text-sm font-bold">{text('من أين سمعت عنا؟ (اختياري)', 'Where did you hear about us? (Optional)')}</h2>
            <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">{text('اختيار المنصة التي عرفتنا منها يساعدنا على تطوير الموقع والوصول لمزيد من المطوّرين.', 'Picking where you found us helps us improve and reach more developers.')}</p>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={text('مصدر معرفة الموقع', 'How you heard about us')}>
              {([
                ['reddit', 'Reddit'],
                ['discord', 'Discord'],
                ['itch_io', 'itch.io'],
                ['other', text('منصة أخرى', 'Other')],
              ] as Array<[SubmissionReferralSource, string]>).map(([source, label]) => <button key={source} type="button" aria-pressed={referralSource === source} onClick={() => {
                const next = referralSource === source ? null : source;
                setReferralSource(next);
                if (next !== 'other') setReferralSourceOther('');
              }} className={`inline-flex min-h-11 items-center rounded-full border px-3 text-xs font-semibold transition ${referralSource === source ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)] bg-[var(--surface-container)] text-[var(--text-secondary)] hover:border-[var(--accent)]'}`}>{label}</button>)}
            </div>
            {referralSource === 'other' && <label className="mt-3 block max-w-md text-xs font-semibold">{text('اسم المنصة', 'Platform name')}
              <input type="text" maxLength={60} enterKeyHint="done" value={referralSourceOther} onChange={(event) => setReferralSourceOther(sanitizeReferralSourceOther(event.target.value))} placeholder={text('اكتب اسم المنصة (مثلاً: YouTube أو X)', 'Platform name (e.g., YouTube or X)')} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3 text-base sm:text-sm" />
              <span className="mt-1 block text-end font-normal text-[var(--text-tertiary)]"><bdi dir="ltr" className="tabular-nums">{referralSourceOther.length} / 60</bdi></span>
            </label>}
          </section>
          <button type="submit" disabled={submitting || uploading} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 font-bold text-[var(--on-accent)] disabled:opacity-60">{submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{text('إرسال للمراجعة', 'Submit for review')}</button>
        </div>
      </form>

      <aside className="space-y-5">
        <section className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)]">
          <div className="aspect-video bg-gradient-to-br from-violet-950 via-slate-950 to-indigo-950">
            {isSafeAdminCoverUrl(coverUrl) && coverUrl ? <img src={coverUrl} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={(event) => { event.currentTarget.style.display = 'none'; }} /> : <div className="flex h-full items-center justify-center text-violet-300"><Gamepad2 className="h-12 w-12" /></div>}
          </div>
          <div className="space-y-2 p-4"><span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-bold text-[var(--accent)]">{text(...platformLabels[platform])}</span><h2 className="font-display text-xl font-bold">{title || text('اسم لعبتك', 'Your game title')}</h2><p className="text-sm text-[var(--text-secondary)]">{developerName || text('اسم المطور', 'Developer name')} · {getUnifiedCategoryLabel(genre, lang)}</p><p className="line-clamp-4 text-sm leading-6 text-[var(--text-secondary)]">{description || text('سيظهر وصف اللعبة هنا.', 'Your game description appears here.')}</p>{parseSafeSubmissionUrl(gameUrl) && <a href={gameUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 font-semibold text-[var(--accent)]">{text('معاينة الرابط الرسمي', 'Preview official link')}<ExternalLink className="h-4 w-4" /></a>}</div>
        </section>
        <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4">
          <div className="flex items-center justify-between gap-2"><h2 className="font-display font-bold">{text('طلباتي', 'My submissions')}</h2><Link to="/profile" className="text-xs font-semibold text-[var(--accent)]">{text('الملف الشخصي', 'Profile')}</Link></div>
          {loading ? <p className="mt-3 text-sm text-[var(--text-secondary)]">{text('جارٍ التحميل…', 'Loading…')}</p> : submissions.length === 0 ? <p className="mt-3 text-sm text-[var(--text-secondary)]">{text('لا توجد طلبات بعد.', 'No submissions yet.')}</p> : <ul className="mt-3 space-y-2">{submissions.slice(0, 6).map((item) => <li key={item.id} className="rounded-xl border border-[var(--border-hairline)] p-3"><div className="flex items-start justify-between gap-2"><span className="font-semibold">{item.title}</span><span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${item.status === 'approved' ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : item.status === 'rejected' ? 'bg-rose-500/10 text-rose-600 dark:text-rose-300' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'}`}>{item.status === 'approved' ? text('مقبولة', 'Approved') : item.status === 'rejected' ? text('مرفوضة', 'Rejected') : text('قيد المراجعة', 'Pending')}</span></div>{item.review_note && <p className="mt-2 text-xs leading-5 text-[var(--text-secondary)]">{item.review_note}</p>}{item.published_route && <Link to={item.published_route} className="mt-2 inline-flex min-h-10 items-center text-xs font-bold text-[var(--accent)]">{text('عرض اللعبة المنشورة', 'View published game')}</Link>}</li>)}</ul>}
        </section>
        <div className="rounded-xl border border-[var(--border-hairline)] p-4 text-xs leading-5 text-[var(--text-secondary)]"><CheckCircle2 className="mb-2 h-5 w-5 text-[var(--accent)]" />{text('يراجع المشرف الروابط الرسمية والتصنيف قبل النشر. لا يتم إرسال بريد عند عدم إعداد خدمة الإشعارات.', 'Moderators verify official links and platform details before publishing. Email notices are optional and safely skipped when not configured.')}</div>
      </aside>
    </div>
  </div>;
};