import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Newspaper } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { getPcPulseData, type SteamUpdate } from '../services/pcPulseService';

function pulseDate(value: string | null, lang: 'ar' | 'en'): string {
  if (!value) return lang === 'ar' ? 'التاريخ غير متاح' : 'Date unavailable';
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return lang === 'ar' ? 'التاريخ غير متاح' : 'Date unavailable';
  const delta = timestamp - Date.now();
  const minutes = Math.round(delta / 60000);
  const formatter = new Intl.RelativeTimeFormat(lang === 'ar' ? 'ar' : 'en', { numeric: 'auto' });
  if (Math.abs(minutes) < 60) return formatter.format(minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return formatter.format(hours, 'hour');
  return formatter.format(Math.round(hours / 24), 'day');
}


export const SteamUpdatesWidget: React.FC<{ appId: string; gameTitle: string }> = ({ appId, gameTitle }) => {
  const { lang } = useLanguage();
  const isArabic = lang === 'ar';
  const sectionRef = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const [updates, setUpdates] = useState<SteamUpdate[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const element = sectionRef.current;
    if (!element || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: '240px' });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || !/^\d{1,12}$/.test(appId)) return;
    let active = true;
    setLoaded(false);
    setUpdates([]);
    void getPcPulseData({ mode: 'news', appId, gameTitle }).then((data) => {
      if (active) setUpdates(data.news?.items ?? []);
    }).catch(() => undefined).finally(() => {
      if (active) setLoaded(true);
    });
    return () => { active = false; };
  }, [appId, gameTitle, visible]);

  if (!/^\d{1,12}$/.test(appId) || (loaded && updates.length === 0)) return null;
  return <section ref={sectionRef} aria-label={isArabic ? 'أحدث تحديثات Steam الرسمية' : 'Latest official Steam updates'} className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 sm:p-5">
    <div className="mb-4 flex items-center gap-2"><Newspaper aria-hidden="true" className="h-4 w-4 text-[var(--accent)]" /><h2 className="font-display text-lg font-bold">{isArabic ? 'أحدث تحديثات Steam الرسمية' : 'Latest Official Steam Updates'}</h2></div>
    {!visible || !loaded ? <div className="pf-skeleton h-24 rounded-xl" aria-hidden="true" /> : <div className="space-y-3">{updates.slice(0, 3).map((update) => <div key={update.id} className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
      <h3 className="line-clamp-2 text-sm font-semibold"><bdi dir="ltr">{update.title}</bdi></h3>
      <p className="mt-1 text-[11px] text-[var(--text-tertiary)]">{pulseDate(update.publishedAt, lang)}</p>
      <a href={update.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center gap-1 text-xs font-bold text-[var(--accent)]">{isArabic ? 'اقرأ على Steam' : 'Read on Steam'}<ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5 rtl:-scale-x-100" /></a>
    </div>)}</div>}
  </section>;
};