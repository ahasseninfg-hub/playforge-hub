import React from 'react';
import { ArrowUpRight, Gamepad2, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';

export const FreeGamesPage: React.FC = () => {
  const { lang } = useLanguage();
  const isArabic = lang === 'ar';
  const text = isArabic
    ? {
        eyebrow: 'ملعبك القادم قيد التجهيز',
        title: 'ألعاب مجانية، قريبًا',
        description: 'نعمل على إعداد مجموعة ألعاب مجانية وآمنة لتستمتع بها. في هذه الأثناء، اكتشف ألعاب المتصفح والابتكارات التي صنعها مجتمعنا.',
        status: 'المجموعة الجديدة قيد الإنشاء',
        link: 'تصفح صالة المتصفح',
      }
    : {
        eyebrow: 'Your next play session is taking shape',
        title: 'Free Games, Coming Soon',
        description: 'We’re preparing a fresh collection of free games for you to enjoy. In the meantime, explore browser games and creations from our community.',
        status: 'A new collection is in the works',
        link: 'Explore the Web Arcade',
      };

  return (
    <main
      dir={isArabic ? 'rtl' : 'ltr'}
      className="relative isolate mx-auto flex min-h-[65vh] w-full max-w-7xl items-center justify-center overflow-hidden px-4 py-16 sm:px-6 lg:px-8"
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-500/10 blur-[100px]" />
        <div className="absolute -right-20 top-8 h-56 w-56 rounded-full bg-violet-500/10 blur-[90px]" />
      </div>

      <section className="relative w-full max-w-3xl overflow-hidden rounded-3xl border border-cyan-400/20 bg-[#090d18]/90 p-8 text-center shadow-[0_0_70px_rgba(34,211,238,0.08)] backdrop-blur-xl sm:p-12">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-cyan-300/70 to-transparent" />
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl border border-cyan-300/25 bg-cyan-400/10 text-cyan-200 shadow-[0_0_30px_rgba(34,211,238,0.12)]">
          <Gamepad2 className="h-8 w-8" aria-hidden="true" />
        </div>
        <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-violet-300/20 bg-violet-400/10 px-3 py-1 text-xs font-semibold tracking-wide text-violet-200">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          {text.eyebrow}
        </p>
        <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-5xl">
          {text.title}
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-sm leading-7 text-slate-300 sm:text-base">
          {text.description}
        </p>
        <div className="mx-auto mt-8 inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-400/[0.06] px-4 py-2 text-xs font-medium text-cyan-100">
          <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-300 shadow-[0_0_12px_rgba(103,232,249,0.8)]" />
          {text.status}
        </div>
        <div className="mt-9">
          <Link
            to="/web-arcade"
            className="inline-flex items-center gap-2 rounded-xl bg-cyan-300 px-5 py-3 text-sm font-bold text-slate-950 transition hover:bg-cyan-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-200"
          >
            {text.link}
            <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </main>
  );
};