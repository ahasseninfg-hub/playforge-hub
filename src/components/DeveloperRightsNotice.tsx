import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { createDeveloperRightsHref } from '../utils/developerRights';

export const DeveloperRightsNotice: React.FC<{
  title: string;
  submissionId?: string | null;
}> = ({ title, submissionId }) => {
  const { lang } = useLanguage();
  const { pathname } = useLocation();
  const gamePageUrl = `${window.location.origin}${pathname}`;
  const href = createDeveloperRightsHref({ title, gamePageUrl, submissionId });
  const isArabic = lang === 'ar';

  return (
    <aside dir={isArabic ? 'rtl' : 'ltr'} className="mt-10 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-[var(--border-hairline)] pt-4 text-xs leading-6 text-[var(--text-tertiary)]">
      <ShieldCheck aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--accent)]" />
      <span>{isArabic ? 'هل أنت المطوّر الرسمي لهذه اللعبة؟' : 'Are you the official developer of this game?'}</span>
      <Link to={href} rel="nofollow" className="font-semibold text-[var(--accent)] underline decoration-[var(--accent)]/30 underline-offset-4 transition hover:decoration-[var(--accent)]">
        {isArabic ? 'طالب بملكية الصفحة أو اطلب إزالتها' : 'Claim this page or request removal'}
      </Link>
    </aside>
  );
};