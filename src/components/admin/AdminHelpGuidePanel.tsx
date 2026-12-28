import React from 'react';
import { ArrowUpRight, BookOpen, CheckCircle2 } from 'lucide-react';
import type { AdminScopeKey, AdminScopes } from '../../types';

interface GuideSection {
  id: string;
  scope?: AdminScopeKey;
  scopeAny?: AdminScopeKey[];
  ownerOnly?: boolean;
  ar: { title: string; inside: string; actions: string; tip: string };
  en: { title: string; inside: string; actions: string; tip: string };
}

const GUIDE_SECTIONS: GuideSection[] = [
  { id: 'games', scope: 'manage_web_games', ar: { title: 'صالة المتصفح', inside: 'ألعاب Web Arcade وبياناتها العامة.', actions: 'إضافة وتعديل وإخفاء الألعاب، وإدارة الأغلفة ولقطات الشاشة.', tip: 'استخدم مرشح «بدون غلاف» للعثور سريعاً على الألعاب التي تحتاج صورة.' }, en: { title: 'Web Arcade', inside: 'Public Web Arcade games and their catalog metadata.', actions: 'Add, edit, hide games, and manage covers/screenshots.', tip: 'Use Missing Cover to locate games that need artwork.' } },
  { id: 'pc-games', scope: 'manage_pc_games', ar: { title: 'ألعاب PC الرسمية', inside: 'كتالوج ألعاب PC الرسمية وروابط المتاجر والمتطلبات.', actions: 'إضافة وتعديل وإخفاء وإدارة روابط المتاجر والأغلفة.', tip: 'تحقق من روابط المتاجر الرسمية قبل النشر.' }, en: { title: 'Official PC Games', inside: 'The official PC catalog, storefront links, and requirements.', actions: 'Create, edit, hide games, and manage storefronts and covers.', tip: 'Verify official storefront URLs before publishing.' } },
  { id: 'mobile-games', scope: 'manage_mobile_games', ar: { title: 'ألعاب الهاتف', inside: 'ألعاب المتاجر الرسمية وألعاب الهاتف عبر المتصفح.', actions: 'إدارة الروابط الرسمية والتغطية والوصف والمنصة.', tip: 'روابط Google Play وApp Store يجب أن تبقى رسمية وآمنة.' }, en: { title: 'Mobile Games', inside: 'Official mobile-store games and touch browser games.', actions: 'Manage official links, covers, descriptions, and platforms.', tip: 'Keep Google Play and App Store URLs official and secure.' } },
  { id: 'submissions', scopeAny: ['manage_game_submissions', 'manage_web_games', 'manage_pc_games', 'manage_mobile_games'], ar: { title: 'طلبات إضافة الألعاب', inside: 'طلبات الألعاب المرسلة من المطورين لمنصات الويب والهاتف وPC.', actions: 'راجع الطلبات ضمن صلاحيات منصتك، عدّل البيانات، ثم اعتمد اللعبة وانشرها أو ارفضها مع ملاحظة.', tip: 'تأكد من الرابط الرسمي HTTPS قبل النشر؛ إشعار البريد اختياري.' }, en: { title: 'Game Submissions', inside: 'Developer submissions for Web, Mobile, and PC catalogs.', actions: 'Review submissions within your platform scopes, edit details, then approve and publish or reject with a note.', tip: 'Verify the official HTTPS link before publishing; email notices are optional.' } },
  { id: 'featured-games', scope: 'manage_featured_games', ar: { title: 'أفضل ألعاب المطورين', inside: 'خمس خانات اختيارية لعرض ألعاب المطورين المقبولة في الصفحة الرئيسية.', actions: 'ابحث عن لعبة مقبولة، عيّن مدة ظهورها، وغيّرها أو أفرغ خانتها عند الحاجة.', tip: 'يمكن ترك الخانة دائمة أو تحديد مدة انتهاء لكل لعبة.' }, en: { title: 'Featured Developer Games', inside: 'Five optional homepage slots for approved developer games.', actions: 'Search approved games, choose a display duration, and change or clear a slot when needed.', tip: 'Each slot can be permanent or have its own expiry.' } },
  { id: 'hero-placements', scopeAny: ['manage_featured_games', 'manage_web_games', 'manage_pc_games', 'manage_mobile_games'], ar: { title: 'مواضع Hero', inside: 'إعداد مستقل لهيرو الصفحة الرئيسية وهيرو صالة المتصفح وPC والهاتف.', actions: 'اختر الألعاب ورتّبها أو أزلها؛ يتحكم نطاق الصفحة الرئيسية بموضعها، ونطاق القسم بموضع ذلك القسم فقط.', tip: 'عند عدم وجود اختيار صريح يظهر احتياط بحد أقصى خمس ألعاب ظاهرة؛ الإخفاء يوقف الظهور في Hero.' }, en: { title: 'Hero Placements', inside: 'Independent placement for the Homepage, Browser Arcade, PC, and Mobile Heroes.', actions: 'Select, order, or remove games. Homepage scope controls homepage placement; each catalog scope controls only its own section.', tip: 'With no explicit picks, a fallback of at most five visible games is used; hidden games never appear.' } },
  { id: 'developer-email', scope: 'send_developer_emails', ar: { title: 'مراسلة المطورين', inside: 'إرسال رسائل منفردة باسم المنصة ومراجعة سجل البريد الصادر.', actions: 'اختر مستلماً أو أدخل بريداً يدوياً، راجع المسودة، ثم أكّد الإرسال.', tip: 'تصل الردود إلى playforgehub@playforgehub.me، ولا توجد لوحة وارد أو صلاحية لحذف سجل الصادر.' }, en: { title: 'Developer Email', inside: 'Send individual platform emails and review the sent-email log.', actions: 'Choose a recipient or enter one manually, review the draft, and confirm sending.', tip: 'Replies go to playforgehub@playforgehub.me; there is no reply inbox or sent-log deletion.' } },
  { id: 'tickets', scope: 'manage_complaints', ar: { title: 'الشكاوى والصيانة', inside: 'رسائل الزوار وبلاغات المجتمع.', actions: 'راجع البلاغ وحدّث حالته بعد معالجته.', tip: 'لا تضف بيانات شخصية للزوار في الملاحظات.' }, en: { title: 'Complaints & Maintenance', inside: 'Visitor feedback and community reports.', actions: 'Review reports and update their status after handling.', tip: 'Avoid copying visitor personal data into notes.' } },
  { id: 'settings', scope: 'manage_settings', ar: { title: 'إعدادات الموقع', inside: 'إعدادات العرض والبريد وإعلانات الموقع.', actions: 'حدّث القيم المصرّح بها ثم احفظ.', tip: 'تغييرات الإعدادات العامة تظهر للزوار مباشرة.' }, en: { title: 'Site Settings', inside: 'Display settings, support email, and site announcements.', actions: 'Edit only the fields assigned to your scope and save.', tip: 'General setting changes are visible to visitors.' } },
  { id: 'ownership', ownerOnly: true, ar: { title: 'الملكية والمسؤولون', inside: 'إدارة فريق المشرفين ونقل ملكية الموقع.', actions: 'أضف مشرفاً، حدّد صلاحياته، أو راجع سجل نشاطه.', tip: 'إجراءات الملكية محمية ولا يمكن للمشرفين الوصول إليها.' }, en: { title: 'Ownership & Team', inside: 'Moderator access management and ownership transfer.', actions: 'Add a moderator, assign scopes, or review activity.', tip: 'Ownership actions remain protected from moderators.' } },
  { id: 'audit', ownerOnly: true, ar: { title: 'سجل النشاط', inside: 'سجل ملحق فقط لإجراءات الإدارة والمشرفين.', actions: 'صفِّ السجل وابحث ثم صدّره بصيغة JSON أو CSV.', tip: 'السجل مرئي للمالك الرئيسي فقط.' }, en: { title: 'Activity Audit Log', inside: 'Append-only record of moderator and admin actions.', actions: 'Filter, search, and export JSON or CSV.', tip: 'Only the primary owner can access this log.' } },
];

export function getVisibleAdminGuideSectionIds(isOwner: boolean): string[] {
  return GUIDE_SECTIONS.filter((section) => !section.ownerOnly || isOwner).map((section) => section.id);
}

const SCOPE_LABELS: Record<AdminScopeKey, [string, string]> = {
  manage_web_games: ['ألعاب المتصفح', 'Web Arcade'], manage_pc_games: ['ألعاب PC', 'PC Games'],
  manage_mobile_games: ['ألعاب الهاتف', 'Mobile Games'], manage_game_submissions: ['طلبات إضافة الألعاب', 'Game Submissions'],
  manage_featured_games: ['أفضل ألعاب المطورين', 'Featured Games'],
  manage_hero_placements: ['تخصيص مواضع Hero', 'Customize Hero placements'],
  send_developer_emails: ['مراسلة المطورين', 'Developer Email'],
  manage_complaints: ['الشكاوى', 'Complaints'],
  manage_announcements: ['الإعلانات', 'Announcements'], manage_settings: ['الإعدادات', 'Settings'],
};

export const AdminHelpGuidePanel: React.FC<{
  isArabic: boolean;
  isOwner: boolean;
  scopes: AdminScopes;
  onNavigate: (tab: string) => void;
}> = ({ isArabic, isOwner, scopes, onNavigate }) => {
  const text = (ar: string, en: string) => isArabic ? ar : en;
  const assignedScopes = Object.entries(scopes).filter(([, enabled]) => enabled).map(([scope]) => scope as AdminScopeKey);
  const sections = GUIDE_SECTIONS.filter((section) => !section.ownerOnly || isOwner);
  return <section className="space-y-5" dir={isArabic ? 'rtl' : 'ltr'}>
    <header className="rounded-2xl border border-[var(--accent-soft)] bg-[var(--surface-container)] p-5">
      <div className="flex items-center gap-3"><BookOpen className="h-6 w-6 text-[var(--accent)]" /><div><h2 className="font-display text-xl font-bold">{text('دليل المشرفين', 'Admin Guide')}</h2><p className="mt-1 text-sm text-[var(--text-secondary)]">{isOwner ? text('أنت المالك الرئيسي وتملك جميع الأقسام.', 'You are the primary owner with access to all sections.') : text('أهلاً بك. هذه الأقسام المخصصة لحسابك:', 'Welcome. These are the scopes assigned to your account:')}</p></div></div>
      <div className="mt-4 flex flex-wrap gap-2">{isOwner ? <span className="rounded-full bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-600">{text('المالك الرئيسي', 'Primary Owner')}</span> : assignedScopes.length ? assignedScopes.map((scope) => <span key={scope} className="rounded-full border border-[var(--accent-soft)] bg-[var(--accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--accent)]">{text(...SCOPE_LABELS[scope])}</span>) : <span className="text-xs text-[var(--text-secondary)]">{text('لا توجد صلاحيات أقسام حالياً.', 'No section scopes are currently assigned.')}</span>}</div>
    </header>
    <div className="grid gap-3 lg:grid-cols-2">{sections.map((section) => {
      const allowed = isOwner || (!section.ownerOnly && Boolean(
        (section.scope && scopes[section.scope])
        || section.scopeAny?.some((scope) => scopes[scope])
        || (section.id === 'settings' && scopes.manage_announcements)
      ));
      const copy = isArabic ? section.ar : section.en;
      return <article key={section.id} className="min-w-0 space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4">
        <div className="flex items-center justify-between gap-2"><h3 className="font-display font-bold">{copy.title}</h3>{allowed && <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" />}</div>
        <p className="text-sm leading-6 text-[var(--text-secondary)]">{text('يحتوي على: ', 'Inside: ')}{copy.inside}</p>
        <p className="text-sm leading-6 text-[var(--text-secondary)]">{text('ما يمكنك فعله: ', 'What you can do: ')}{copy.actions}</p>
        <p className="rounded-lg bg-[var(--accent-soft)] p-3 text-xs leading-5 text-[var(--accent)]">{text('نصيحة: ', 'Pro tip: ')}{copy.tip}</p>
        <button type="button" disabled={!allowed} onClick={() => onNavigate(section.id)} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-3 text-sm font-semibold text-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50">{allowed ? text('انتقل إلى القسم', 'Open section') : text('لا تملك صلاحية هذا القسم', 'Scope not assigned')}<ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" /></button>
      </article>;
    })}</div>
    <section className="rounded-2xl border border-[var(--border-hairline)] p-4"><h3 className="font-bold">{text('5 قواعد ذهبية للمشرفين', '5 Golden Rules for Moderators')}</h3><ol className="mt-3 list-inside list-decimal space-y-2 text-sm leading-6 text-[var(--text-secondary)]">{(isArabic ? ['استخدم الروابط الرسمية الآمنة فقط.', 'تحقق من المحتوى العربي والإنجليزي قبل النشر.', 'اخفِ المحتوى بدلاً من حذفه عندما تريد إيقاف عرضه مؤقتاً.', 'لا تشارك كلمات المرور أو مفاتيح API.', 'استخدم سجل النشاط لمراجعة التغييرات؛ صلاحيات المالك محفوظة.'] : ['Use verified official HTTPS links only.', 'Review Arabic and English content before publishing.', 'Hide content instead of deleting it when temporary removal is enough.', 'Never share passwords or API keys.', 'Use the activity log to review changes; owner protections remain in force.']).map((item) => <li key={item}>{item}</li>)}</ol><details className="mt-4 rounded-lg border border-[var(--border-hairline)] p-3"><summary className="min-h-11 cursor-pointer py-2 font-semibold">{text('الأسئلة الشائعة', 'Frequently asked questions')}</summary><div className="space-y-3 text-sm text-[var(--text-secondary)]"><p>{text('لماذا لا أرى قسماً؟ يظهر القسم فقط عند منحه للمالك.', 'Why is a section missing? It appears only when the owner assigns its scope.')}</p><p>{text('ماذا يحدث إن لم يعمل الحفظ؟ تظهر رسالة الخطأ؛ أعد المحاولة بعد التحقق من الاتصال.', 'What if saving fails? Review the error and retry after checking connectivity.')}</p><p>{text('هل يمكن للمشرف حذف سجلات التدقيق؟ لا، السجل ملحق فقط والقراءة للمالك.', 'Can moderators delete audit records? No; logs are append-only and owner-readable only.')}</p></div></details></section>
  </section>;
};