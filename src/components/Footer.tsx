import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, MessageSquare, Send, ShieldCheck, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useSiteSettings } from '../contexts/SiteSettingsContext';
import { useToast } from '../contexts/ToastContext';
import type { SupportTicketType } from '../types';

export const Footer: React.FC = () => {
  const { t, lang } = useLanguage();
  const { settings } = useSiteSettings();
  const { showToast } = useToast();
  const isArabic = lang === 'ar';
  const txt = (ar: string, en: string) => (isArabic ? ar : en);
  const [dialog, setDialog] = useState<'privacy' | 'support' | null>(null);
  const [sending, setSending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [ticket, setTicket] = useState({
    name: '',
    email: '',
    type: 'complaint' as SupportTicketType,
    details: '',
  });
  const supportEmail =
    settings.support_email?.trim() ||
    settings.owner_email?.trim() ||
    import.meta.env.VITE_ADMIN_EMAIL?.trim() ||
    '';
  const mailto = `mailto:${encodeURIComponent(supportEmail)}?subject=${encodeURIComponent(txt('شكوى أو طلب صيانة', 'Complaint or maintenance request'))}`;

  const submitTicket = async (event: React.FormEvent) => {
    event.preventDefault();
    setSending(true);
    try {
      const { dataProvider } = await import('../services/dataProvider');
      await dataProvider.submitSupportTicket(ticket);
      setSubmitted(true);
      setTicket({ name: '', email: '', type: 'complaint', details: '' });
      showToast(txt('تم استلام رسالتك.', 'Your message has been received.'), 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : txt('تعذر إرسال الرسالة.', 'Could not submit your message.');
      showToast(message, 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <footer className="theme-surface border-t border-[var(--border-hairline)] bg-[var(--surface-glass)] pb-[calc(4.5rem_+_env(safe-area-inset-bottom))] backdrop-blur-md md:pb-0">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-6 text-xs text-[var(--text-secondary)] sm:flex-row sm:items-center md:px-8">
        <div className="flex items-center gap-2.5">
          <img
            src="/logo.png?v=20261210"
            alt=""
            aria-hidden="true"
            className="h-8 w-8 shrink-0 rounded-md object-contain"
          />
          <span className="font-medium text-[var(--text-primary)]">{t.brand.name}</span>
          <span aria-hidden="true">·</span>
          <span>{t.brand.footerNote}</span>
        </div>

        <div className="flex flex-wrap items-center gap-5 font-medium">
          <Link to="/web-arcade" className="transition-colors hover:text-[var(--accent)]">
            {t.nav.explore}
          </Link>
          <Link to="/free-games" className="transition-colors hover:text-[var(--accent)]">
            {txt('ألعاب مجانية', 'Free Games')}
          </Link>
          <a href="https://t.me/PlayForgeHub" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 transition-colors hover:text-[var(--accent)]">
            <Send className="h-3.5 w-3.5" aria-hidden="true" />{txt('قناة تيليجرام الرسمية', 'Official Telegram channel')}
          </a>
          <Link to="/weekly-jam" className="transition-colors hover:text-[var(--accent)]">
            {t.nav.weeklyJam}
          </Link>
          <Link to="/community" className="transition-colors hover:text-[var(--accent)]">
            {t.nav.community}
          </Link>
          <Link to="/create" className="transition-colors hover:text-[var(--accent)]">
            {t.nav.create}
          </Link>
          <button type="button" onClick={() => { setSubmitted(false); setDialog('privacy'); }} className="min-h-11 transition-colors hover:text-[var(--accent)]">
            {txt('سياسة الخصوصية', 'Privacy Policy')}
          </button>
          <button type="button" onClick={() => { setSubmitted(false); setDialog('support'); }} className="min-h-11 transition-colors hover:text-[var(--accent)]">
            {txt('التواصل مع فريق الصيانة / إرسال شكوى', 'Contact Maintenance / Submit a Complaint')}
          </button>
          <span className="inline-flex items-center gap-1 text-[var(--verified)]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.player.sandboxBadge}</span>
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={() => { setSubmitted(false); setDialog('support'); }}
        className="fixed end-3 bottom-[calc(5.25rem_+_env(safe-area-inset-bottom))] z-40 inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--accent)] bg-[var(--surface-container)] px-4 text-xs font-bold text-[var(--accent)] shadow-xl shadow-violet-950/25 transition hover:bg-[var(--accent-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] md:bottom-6 md:end-6"
      >
        <MessageSquare className="h-4 w-4" aria-hidden="true" />
        <span>{txt('شكاوى وملاحظات', 'Feedback')}</span>
      </button>

      {dialog && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4"
          onKeyDown={(event) => {
            if (event.key === 'Escape') setDialog(null);
          }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDialog(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="footer-dialog-title"
            dir={isArabic ? 'rtl' : 'ltr'}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-5 shadow-2xl"
          >
            <header className="mb-4 flex items-start justify-between gap-4">
              <h2 id="footer-dialog-title" className="font-display text-xl font-bold">
                {dialog === 'privacy'
                  ? txt('سياسة الخصوصية', 'Privacy Policy')
                  : txt('التواصل مع فريق الصيانة / إرسال شكوى', 'Contact Maintenance / Submit a Complaint')}
              </h2>
              <button type="button" onClick={() => setDialog(null)} aria-label={txt('إغلاق', 'Close')} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md p-1 hover:bg-[var(--surface-container-high)]">
                <X className="h-5 w-5" />
              </button>
            </header>

            {dialog === 'privacy' ? (
              <div className="space-y-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                <section>
                  <h3 className="font-semibold text-[var(--text-primary)]">{txt('التخزين وملفات تعريف الارتباط', 'Browser storage and cookies')}</h3>
                  <p>{txt('يستخدم الموقع التخزين المحلي لحفظ تفضيلات مثل اللغة والمظهر والمفضلة وبعض بيانات الجلسة. قد يستخدم Supabase التخزين المحلي لإدارة جلسة تسجيل الدخول. لا نستخدم ملفات تعريف ارتباط إعلانية في PlayForge Hub.', 'The site uses local browser storage for preferences such as language, theme, favorites, and some session data. Supabase may use local storage to maintain sign-in sessions. PlayForge Hub does not use advertising cookies.')}</p>
                </section>
                <section>
                  <h3 className="font-semibold text-[var(--text-primary)]">{txt('الألعاب المضمنة', 'Embedded games')}</h3>
                  <p>{txt('تعمل ألعاب Studio والمجتمع في إطار sandbox معزول، بينما تفتح ألعاب المتصفح والكمبيوتر والهاتف الخارجية على مواقعها الرسمية في علامة تبويب جديدة. قد يجمع مضيف اللعبة بياناته الخاصة؛ راجع سياسة ذلك المضيف عند فتح اللعبة.', 'Studio and community games run in an isolated sandbox, while external Web, PC, and mobile games open on their official websites in a new tab. Game hosts may collect their own data; review their policies when opening a game.')}</p>
                </section>
                <section>
                  <h3 className="font-semibold text-[var(--text-primary)]">{txt('التحليلات', 'Analytics')}</h3>
                  <p>{txt('لا تتضمن نسخة PlayForge الحالية أدوات تحليلات إعلانية تابعة لجهات خارجية. قد تُسجل خدمة الاستضافة معلومات تشغيلية أساسية لتقديم الموقع وحمايته.', 'The current PlayForge build does not include third-party advertising analytics. The hosting provider may record basic operational information to deliver and protect the site.')}</p>
                </section>
                <section>
                  <h3 className="font-semibold text-[var(--text-primary)]">{txt('رسائل الدعم', 'Support submissions')}</h3>
                  <p>{txt('عند إرسال شكوى، نحفظ الاسم الاختياري والبريد الإلكتروني ونوع الرسالة وتفاصيلها في Supabase. لا تُعرض الرسائل إلا للمالك الرئيسي وبريد الدعم المحدد في إعدادات الموقع. لا تُرسل الرسائل تلقائيًا إلى خدمات بريد خارجية؛ يمكنك استخدام رابط البريد المباشر إذا رغبت.', 'When you submit a request, its optional name, email, type, and details are stored in Supabase. Tickets are restricted to the primary owner and the support email configured in site settings. Submissions are not automatically forwarded to external email services; use the direct email link if you choose.')}</p>
                </section>
              </div>
            ) : submitted ? (
              <div className="space-y-4">
                <p role="status" className="rounded-xl border border-[var(--accent-soft)] bg-[var(--accent-soft)] p-4 text-sm text-[var(--accent)]">
                  {txt('تم حفظ رسالتك بنجاح. شكرًا لتواصلك معنا.', 'Your message was saved successfully. Thank you for contacting us.')}
                </p>
                {supportEmail ? (
                  <a href={mailto} className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)]">
                    <Mail className="h-4 w-4" />
                    {txt('فتح البريد لإرسال رسالة مباشرة', 'Open email to contact us directly')}
                  </a>
                ) : (
                  <p className="text-sm text-[var(--text-secondary)]">{txt('لا يوجد بريد دعم مضبوط حاليًا.', 'No support email is configured yet.')}</p>
                )}
              </div>
            ) : (
              <form onSubmit={submitTicket} className="space-y-4">
                <label className="block text-sm font-medium">
                  {txt('الاسم (اختياري)', 'Name (optional)')}
                  <input value={ticket.name} onChange={(event) => setTicket({ ...ticket, name: event.target.value })} maxLength={120} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-base sm:text-sm" />
                </label>
                <label className="block text-sm font-medium">
                  {txt('البريد الإلكتروني', 'Email')}
                  <input type="email" required value={ticket.email} onChange={(event) => setTicket({ ...ticket, email: event.target.value })} maxLength={320} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-base sm:text-sm" />
                </label>
                <label className="block text-sm font-medium">
                  {txt('نوع الرسالة', 'Message type')}
                  <select value={ticket.type} onChange={(event) => setTicket({ ...ticket, type: event.target.value as SupportTicketType })} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-base sm:text-sm">
                    <option value="complaint">{txt('شكوى', 'Complaint')}</option>
                    <option value="game_issue">{txt('مشكلة في لعبة', 'Game issue')}</option>
                    <option value="maintenance">{txt('طلب صيانة أو اقتراح', 'Maintenance request or suggestion')}</option>
                  </select>
                </label>
                <label className="block text-sm font-medium">
                  {txt('تفاصيل الشكوى أو الطلب', 'Complaint or request details')}
                  <textarea required minLength={1} maxLength={5000} rows={5} value={ticket.details} onChange={(event) => setTicket({ ...ticket, details: event.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-base sm:text-sm" />
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <button type="submit" disabled={sending} className="min-h-11 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
                    {sending ? txt('جارٍ الإرسال...', 'Submitting...') : txt('إرسال', 'Submit')}
                  </button>
                  {supportEmail && (
                    <a href={mailto} className="inline-flex items-center gap-2 text-sm font-medium text-[var(--accent)]">
                      <Mail className="h-4 w-4" />
                      {txt('أو راسلنا مباشرة', 'Or email us directly')}
                    </a>
                  )}
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </footer>
  );
};
