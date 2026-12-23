import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import type { Language } from '../types';

const PRIVACY_EMAIL = 'playforgehub@playforgehub.me';

export function resolvePrivacyLanguage(search: string, savedLanguage?: string | null, browserLocale?: string): Language {
  const requestedLanguage = new URLSearchParams(search).get('lang');
  if (requestedLanguage === 'ar' || requestedLanguage === 'en') return requestedLanguage;
  if (savedLanguage === 'ar' || savedLanguage === 'en') return savedLanguage;
  return browserLocale?.toLowerCase().startsWith('en') ? 'en' : 'ar';
}

function getInitialPrivacyLanguage(search: string): Language {
  let savedLanguage: string | null = null;
  if (typeof window !== 'undefined') {
    try {
      savedLanguage = window.localStorage.getItem('playforge_lang');
    } catch {
      // Ignore storage failures.
    }
  }
  const browserLocale = typeof navigator === 'undefined'
    ? undefined
    : navigator.languages?.[0] || navigator.language;
  return resolvePrivacyLanguage(search, savedLanguage, browserLocale);
}

export const PrivacyPolicyContent: React.FC<{ lang: Language }> = ({ lang }) => {
  const isArabic = lang === 'ar';
  const txt = (ar: string, en: string) => (isArabic ? ar : en);
  const emailLink = (
    <a href={`mailto:${PRIVACY_EMAIL}`} dir="ltr" className="font-semibold text-[var(--accent)] underline decoration-[var(--accent)]/50 underline-offset-4 hover:text-[var(--text-primary)]">
      {PRIVACY_EMAIL}
    </a>
  );

  return (
    <div className="space-y-5 text-sm leading-7 text-[var(--text-secondary)] sm:text-base">
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5 sm:p-6">
        <h2 className="mb-2 font-display text-lg font-bold text-[var(--text-primary)]">
          {txt('التخزين وملفات تعريف الارتباط', 'Storage and Cookies')}
        </h2>
        <p>{txt(
          'يستخدم الموقع التخزين المحلي لحفظ تفضيلات مثل اللغة والمظهر والمفضلة وبعض بيانات الجلسة. قد يستخدم Supabase التخزين المحلي لإدارة جلسة تسجيل الدخول. لا نستخدم ملفات تعريف ارتباط إعلانية في PlayForge Hub.',
          'The site uses local browser storage for preferences such as language, theme, favorites, and some session data. Supabase may use local storage to maintain sign-in sessions. PlayForge Hub does not use advertising cookies.',
        )}</p>
      </section>

      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5 sm:p-6">
        <h2 className="mb-2 font-display text-lg font-bold text-[var(--text-primary)]">
          {txt('الألعاب المضمنة', 'Embedded Games')}
        </h2>
        <p>{txt(
          'تعمل الألعاب القابلة للعب داخل PlayForge في بيئة معزولة، بينما تفتح ألعاب المتصفح والكمبيوتر والهاتف الخارجية على مواقعها الرسمية في علامة تبويب جديدة. قد يجمع مضيف اللعبة بياناته الخاصة؛ راجع سياسة ذلك المضيف عند فتح اللعبة.',
          'Games playable inside PlayForge use an isolated environment, while external Web, PC, and mobile games open on official websites in a new tab. Game hosts may collect their own data; review their policies when opening a game.',
        )}</p>
      </section>

      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5 sm:p-6">
        <h2 className="mb-2 font-display text-lg font-bold text-[var(--text-primary)]">
          {txt('التحليلات', 'Analytics')}
        </h2>
        <p>{txt(
          'لا تتضمن نسخة PlayForge الحالية أدوات تحليلات إعلانية تابعة لجهات خارجية. قد تُسجل خدمة الاستضافة معلومات تشغيلية أساسية لتقديم الموقع وحمايته.',
          'The current PlayForge build does not include third-party advertising analytics. The hosting provider may record basic operational information to deliver and protect the site.',
        )}</p>
      </section>

      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5 sm:p-6">
        <h2 className="mb-2 font-display text-lg font-bold text-[var(--text-primary)]">
          {txt('رسائل الدعم', 'Support Messages')}
        </h2>
        <p>{txt(
          'عند إرسال شكوى، نحفظ الاسم الاختياري والبريد الإلكتروني ونوع الرسالة وتفاصيلها في Supabase. لا تُعرض الرسائل إلا للمالك الرئيسي وبريد الدعم المحدد في إعدادات الموقع. لا تُرسل الرسائل تلقائيًا إلى خدمات بريد خارجية؛ يمكنك استخدام رابط البريد المباشر إذا رغبت.',
          'When you submit a request, its optional name, email, type, and details are stored in Supabase. Tickets are restricted to the primary owner and the support email configured in site settings. Submissions are not automatically forwarded to external email services; use the direct email link if you choose.',
        )}</p>
      </section>

      <section className="rounded-2xl border border-[var(--accent)]/30 bg-[var(--surface-container)] p-5 sm:p-6">
        <h2 className="mb-2 font-display text-lg font-bold text-[var(--text-primary)]">
          {txt('تسجيل الدخول عبر Google وبيانات المستخدم', 'Google Sign-In and User Data')}
        </h2>
        <p>{txt(
          'عند تسجيل الدخول عبر Google، يصل PlayForge Hub عبر Supabase Auth إلى بيانات الملف الشخصي الأساسية فقط: عنوان البريد الإلكتروني والاسم المعروض وصورة الملف الشخصي. نستخدم هذه البيانات حصريًا لإنشاء الحسابات والمصادقة عليها، وعرض ملفات المستخدمين، وإدارة الألعاب المقدمة. نحن لا نبيع بيانات مستخدمي Google ولا نؤجرها ولا نشاركها مع المعلنين أو وسطاء البيانات من الجهات الخارجية.',
          'When users sign in with Google, PlayForge Hub accesses only basic profile data (email address, display name, and profile picture) through Supabase Auth. We use it solely to create and authenticate accounts, display user profiles, and manage submitted games. We do not sell, rent, or share Google user data with advertisers or third-party data brokers.',
        )}</p>
      </section>

      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5 sm:p-6">
        <h2 className="mb-2 font-display text-lg font-bold text-[var(--text-primary)]">
          {txt('الاحتفاظ بالبيانات وحذف الحساب', 'Data Retention and Account Deletion')}
        </h2>
        <p className="mb-2">{txt(
          'يمكنك طلب حذف حسابك والبيانات المرتبطة به عبر مراسلتنا على',
          'You can request deletion of your account and associated data by emailing',
        )} {emailLink}. {txt(
          'يمكنك إلغاء وصول PlayForge Hub في أي وقت من إعدادات حساب Google.',
          'You can revoke PlayForge Hub access at any time from your Google Account settings.',
        )}</p>
      </section>

      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5 sm:p-6">
        <h2 className="mb-2 font-display text-lg font-bold text-[var(--text-primary)]">
          {txt('التواصل وآخر تحديث', 'Contact and Last Updated')}
        </h2>
        <p>{txt('للاستفسارات المتعلقة بالخصوصية، تواصل معنا عبر', 'For privacy questions, contact us at')} {emailLink}.</p>
        <p className="mt-3 text-xs font-medium text-[var(--text-muted)]">
          {txt('آخر تحديث: ديسمبر 2026', 'Last updated: December 2026')}
        </p>
      </section>
    </div>
  );
};

export const PrivacyPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { lang: globalLanguage, setLanguage } = useLanguage();
  const [privacyLanguage, setPrivacyLanguage] = useState(() => getInitialPrivacyLanguage(location.search));
  const previousGlobalLanguage = useRef(globalLanguage);
  const isArabic = privacyLanguage === 'ar';

  useEffect(() => {
    setLanguage(privacyLanguage);
  }, []);

  useEffect(() => {
    const requestedLanguage = new URLSearchParams(location.search).get('lang');
    if (requestedLanguage === 'ar' || requestedLanguage === 'en') {
      setPrivacyLanguage(requestedLanguage);
      setLanguage(requestedLanguage);
    }
  }, [location.search]);

  useEffect(() => {
    if (previousGlobalLanguage.current !== globalLanguage) {
      previousGlobalLanguage.current = globalLanguage;
      setPrivacyLanguage(globalLanguage);
    }
  }, [globalLanguage]);

  const changeLanguage = (nextLanguage: Language) => {
    setPrivacyLanguage(nextLanguage);
    setLanguage(nextLanguage);
    navigate(`/privacy?lang=${nextLanguage}`, { replace: true });
  };

  return (
    <article lang={privacyLanguage} dir={isArabic ? 'rtl' : 'ltr'} className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <header className="mb-8 rounded-3xl border border-violet-400/20 bg-gradient-to-br from-violet-950/70 via-[var(--surface-container)] to-[var(--bg-canvas)] p-5 shadow-xl shadow-violet-950/20 sm:mb-10 sm:p-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <Link to="/" className="font-display text-sm font-bold text-[var(--text-primary)] transition-colors hover:text-[var(--accent)]">
            PlayForge Hub
          </Link>
          <div role="group" aria-label={isArabic ? 'اختيار اللغة' : 'Choose language'} className="inline-flex rounded-xl border border-[var(--border-hairline)] bg-black/20 p-1">
            <button type="button" aria-pressed={privacyLanguage === 'ar'} onClick={() => changeLanguage('ar')} className={`min-h-10 rounded-lg px-4 text-sm font-semibold transition-colors ${privacyLanguage === 'ar' ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
              العربية
            </button>
            <button type="button" aria-pressed={privacyLanguage === 'en'} onClick={() => changeLanguage('en')} className={`min-h-10 rounded-lg px-4 text-sm font-semibold transition-colors ${privacyLanguage === 'en' ? 'bg-[var(--accent)] text-[var(--on-accent)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>
              English
            </button>
          </div>
        </div>
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-[var(--accent)]">PlayForge Hub</p>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-4xl">
          {isArabic ? 'سياسة الخصوصية' : 'Privacy Policy'}
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-[var(--text-secondary)] sm:text-base">
          {isArabic
            ? 'تعرّف على كيفية تعامل PlayForge Hub مع بياناتك وخياراتك عند استخدام الموقع وتسجيل الدخول.'
            : 'Learn how PlayForge Hub handles your data and the choices available when using the site and signing in.'}
        </p>
      </header>
      <PrivacyPolicyContent lang={privacyLanguage} />
      <div className="mt-8 text-center">
        <Link to="/" className="inline-flex min-h-11 items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] px-5 font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]">
          {isArabic ? 'العودة إلى الصفحة الرئيسية' : 'Back to homepage'}
        </Link>
      </div>
    </article>
  );
};