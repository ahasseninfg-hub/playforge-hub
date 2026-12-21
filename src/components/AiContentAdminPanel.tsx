import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Edit3, Eye, EyeOff, Newspaper, Search, Send, Star, Trash2 } from 'lucide-react';
import { dataProvider } from '../services/dataProvider';
import {
  deleteManagedAiNews,
  deleteManagedAiOffer,
  isSafeAiContentUrl,
  isAiContentMigrationError,
  listManagedAiNews,
  listManagedAiOffers,
  saveManagedAiNews,
  saveManagedAiOffer,
  type ManagedAiNews,
  type ManagedAiNewsDraft,
  type ManagedAiOffer,
  type ManagedAiOfferCategory,
  type ManagedAiOfferDraft,
  type ManagedAiOfferSection,
  type ManagedAiNewsTag,
} from '../services/aiContentService';
import { logAdminActivity } from '../services/adminAuditService';
import { AdminCoverImageField, type AdminCoverCompression } from './AdminCoverImageField';
import {
  getManualAiNewsBotStatuses,
  publishManualAiNews,
  RadarBroadcastRequestError,
  type ManualNewsBotSettings,
  type ManualNewsBotStatus,
} from '../services/radarBroadcastService';
import {
  autoFillRadarMessage,
  RADAR_POST_PRESETS,
  radarCaptionCharacterCount,
  radarTelegramLimit,
  type RadarPostPreset,
} from '../utils/radarBotFormatter';

type HubSection = 'offers' | 'news';
type Toast = (message: string, type: 'success' | 'error') => void;
type OfferFilter = 'all' | 'active' | 'expired' | 'hidden' | 'student_pack';
type NewsFilter = 'all' | 'published' | 'pinned' | 'hidden';

const OFFER_CATEGORIES: ManagedAiOfferCategory[] = ['free_tier', 'credits', 'discount', 'trial', 'open_source', 'student'];
const NEWS_TAGS: ManagedAiNewsTag[] = ['model_release', 'tools', 'gaming_ai', 'industry', 'tutorial', 'update'];
const PAGE_SIZE = 12;

const newOffer = (): ManagedAiOfferDraft => ({
  slug: '', target_section: 'offers', provider: '', title_ar: '', title_en: '', summary_ar: '', summary_en: '',
  category: 'free_tier', badge_ar: '', badge_en: '', promo_code: '', official_url: '', expires_at: null,
  is_featured: false, is_hidden: false,
});

const newNews = (): ManagedAiNewsDraft => ({
  slug: '', source_name: 'PlayForge Editorial', title_ar: '', title_en: '', summary_ar: '', summary_en: '',
  body_ar: '', body_en: '', tag: 'model_release', official_url: '', cover_url: null,
  published_at: new Date().toISOString(), is_pinned: false, is_hidden: false,
});

function slugify(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100);
}

function asLocalDateTime(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : '';
}

function asIsoDateTime(value: string): string | null {
  return value ? new Date(value).toISOString() : null;
}

export const AiContentAdminPanel: React.FC<{ isArabic: boolean; showToast: Toast; canManageContent: boolean; canManageRadar: boolean }> = ({ isArabic, showToast, canManageContent, canManageRadar }) => {
  const text = (ar: string, en: string) => isArabic ? ar : en;
  const [section, setSection] = useState<HubSection>(canManageContent ? 'offers' : 'news');
  const [offerRows, setOfferRows] = useState<ManagedAiOffer[]>([]);
  const [newsRows, setNewsRows] = useState<ManagedAiNews[]>([]);
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [offerFilter, setOfferFilter] = useState<OfferFilter>('all');
  const [newsFilter, setNewsFilter] = useState<NewsFilter>('all');
  const [page, setPage] = useState(1);
  const [editingOfferId, setEditingOfferId] = useState<string | null>(null);
  const [editingNewsId, setEditingNewsId] = useState<string | null>(null);
  const [offerDraft, setOfferDraft] = useState<ManagedAiOfferDraft>(newOffer);
  const [newsDraft, setNewsDraft] = useState<ManagedAiNewsDraft>(newNews);
  const [newsDate, setNewsDate] = useState(asLocalDateTime(new Date().toISOString()));
  const [coverUploading, setCoverUploading] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [coverCompression, setCoverCompression] = useState<AdminCoverCompression | null>(null);
  const [newsBotStatuses, setNewsBotStatuses] = useState<Record<string, ManualNewsBotStatus>>({});
  const [postingSlug, setPostingSlug] = useState<string | null>(null);
  const [postOnSave, setPostOnSave] = useState(false);
  const [postChannels, setPostChannels] = useState({ telegram: true, discord: true });
  const [postPreset, setPostPreset] = useState<RadarPostPreset>('radar');
  const [postHeader, setPostHeader] = useState(RADAR_POST_PRESETS[0].headerTitle);
  const [postEmoji, setPostEmoji] = useState(RADAR_POST_PRESETS[0].emoji);
  const [postButtonLabel, setPostButtonLabel] = useState('اقرأ التفاصيل كاملة');
  const [postMessage, setPostMessage] = useState('');
  const [attachPostImage, setAttachPostImage] = useState(false);

  const refresh = async () => {
    setLoading(true);
    try {
      const [offers, news] = await Promise.all([
        canManageContent ? listManagedAiOffers() : Promise.resolve({ rows: [], migrationMissing: false }),
        listManagedAiNews(),
      ]);
      setOfferRows(offers.rows as ManagedAiOffer[]);
      setNewsRows(news.rows);
      setMigrationMissing(offers.migrationMissing || news.migrationMissing);
    } catch (error) {
      if (isAiContentMigrationError(error)) setMigrationMissing(true);
      else showToast(error instanceof Error ? error.message : text('تعذر تحميل محتوى AI.', 'Could not load AI content.'), 'error');
    } finally { setLoading(false); }
  };

  useEffect(() => { void refresh(); }, [canManageContent]);
  useEffect(() => { setPage(1); }, [section, search, offerFilter, newsFilter]);

  const filteredOffers = useMemo(() => offerRows.filter((row) => {
    const matchesSearch = `${row.title_ar} ${row.title_en} ${row.provider} ${row.slug}`.toLowerCase().includes(search.trim().toLowerCase());
    const expired = Boolean(row.expires_at && Date.parse(row.expires_at) <= Date.now());
    return matchesSearch && (offerFilter === 'all' || (offerFilter === 'hidden' ? row.is_hidden : offerFilter === 'expired' ? expired : offerFilter === 'active' ? !row.is_hidden && !expired : row.target_section === 'student_pack'));
  }), [offerRows, offerFilter, search]);
  const filteredNews = useMemo(() => newsRows.filter((row) => {
    const matchesSearch = `${row.title_ar} ${row.title_en} ${row.source_name} ${row.slug}`.toLowerCase().includes(search.trim().toLowerCase());
    return matchesSearch && (newsFilter === 'all' || (newsFilter === 'hidden' ? row.is_hidden : newsFilter === 'pinned' ? row.is_pinned : !row.is_hidden));
  }), [newsRows, newsFilter, search]);
  const visibleOffers = filteredOffers.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const visibleNews = filteredNews.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const totalCount = section === 'offers' ? filteredOffers.length : filteredNews.length;
  const pageCount = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const visibleNewsSlugs = visibleNews.map((row) => row.slug).join('|');

  useEffect(() => {
    if (section !== 'news' || !visibleNewsSlugs) return;
    let active = true;
    void getManualAiNewsBotStatuses(visibleNewsSlugs.split('|')).then((statuses) => {
      if (!active) return;
      setNewsBotStatuses(Object.fromEntries(statuses.map((status) => [status.item_key.replace(/^manual_ai_news:/, ''), status])));
    }).catch(() => undefined);
    return () => { active = false; };
  }, [section, visibleNewsSlugs, newsRows]);

  const resetOffer = () => { setEditingOfferId(null); setOfferDraft(newOffer()); };
  const resetNews = () => {
    setEditingNewsId(null); setNewsDraft(newNews()); setNewsDate(asLocalDateTime(new Date().toISOString()));
    setCoverError(null); setCoverCompression(null); setPostOnSave(false); setPostChannels({ telegram: true, discord: true });
    setPostPreset('radar'); setPostHeader(RADAR_POST_PRESETS[0].headerTitle); setPostEmoji(RADAR_POST_PRESETS[0].emoji);
    setPostButtonLabel('اقرأ التفاصيل كاملة'); setPostMessage(''); setAttachPostImage(false);
  };

  const sendNewsToBot = async (row: Pick<ManagedAiNews, 'slug'>, settings: Omit<ManualNewsBotSettings, 'slug' | 'confirmResend'>) => {
    setPostingSlug(row.slug);
    try {
      let result;
      try {
        result = await publishManualAiNews({ ...settings, slug: row.slug });
      } catch (error) {
        if (!(error instanceof RadarBroadcastRequestError) || error.code !== 'duplicate_send') throw error;
        const sentAt = typeof error.details?.sent_at === 'string' ? new Date(error.details.sent_at).toLocaleString(isArabic ? 'ar' : 'en-US') : '';
        const approved = window.confirm(text(
          `تم نشر هذا الخبر سابقاً${sentAt ? ` في ${sentAt}` : ''}. هل تريد إعادة إرساله؟`,
          `This article was already sent${sentAt ? ` at ${sentAt}` : ''}. Send it again?`,
        ));
        if (!approved) return;
        result = await publishManualAiNews({ ...settings, slug: row.slug, confirmResend: true });
      }
      if (result.logged) {
        const status: ManualNewsBotStatus = {
          item_key: result.item_key,
          sent_at: new Date().toISOString(),
          telegram_sent: result.telegramSent,
          discord_sent: result.discordSent,
        };
        setNewsBotStatuses((current) => ({ ...current, [row.slug]: status }));
      }
      const sentLabels = [result.telegramSent && 'Telegram', result.discordSent && 'Discord'].filter(Boolean).join(' + ');
      const note = result.telegramSent
        ? result.photoSent ? text('تم الإرسال مع الصورة.', 'Sent with image.') : text('تم الإرسال كنص دون صورة.', 'Sent as text without an image.')
        : '';
      showToast(result.broadcastCount > 0
        ? `${text('تم النشر إلى', 'Published to')} ${sentLabels}. ${note}`.trim()
        : text('لم يُرسل أي منشور؛ تحقق من إعداد القنوات أو صلاحيتها.', 'Nothing was sent; check channel configuration and permissions.'), result.broadcastCount > 0 ? 'success' : 'error');
      if (result.warningCode) showToast(`${text('تعذر حفظ سجل البث.', 'Broadcast sent, but its log could not be saved.')} (${result.warningCode})`, 'error');
    } catch (error) {
      if (error instanceof RadarBroadcastRequestError) {
        showToast(`${error.code === 'invalid_source'
          ? text('تعذر التحقق من رابط الخبر أو أنه مخفي.', 'The article link could not be validated or the article is hidden.')
          : text('تعذر النشر إلى البوت.', 'Could not publish to the bot.')} (${error.code ?? 'request_failed'})`, 'error');
      } else {
        showToast(error instanceof Error ? error.message : text('تعذر النشر إلى البوت.', 'Could not publish to the bot.'), 'error');
      }
    } finally { setPostingSlug(null); }
  };

  const saveOffer = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isSafeAiContentUrl(offerDraft.official_url)) {
      showToast(text('استخدم رابطاً رسمياً صالحاً يبدأ بـ HTTPS.', 'Enter a valid official HTTPS URL.'), 'error'); return;
    }
    const slug = slugify(offerDraft.slug || offerDraft.title_en);
    if (!slug || !offerDraft.title_en.trim() || !offerDraft.title_ar.trim() || !offerDraft.provider.trim() || !offerDraft.summary_ar.trim() || !offerDraft.summary_en.trim()) {
      showToast(text('أكمل البيانات المطلوبة باللغتين.', 'Complete the required bilingual fields.'), 'error'); return;
    }
    if (offerRows.some((row) => row.slug === slug && row.id !== editingOfferId)) {
      showToast(text('هذا الرابط المختصر مستخدم.', 'That slug is already in use.'), 'error'); return;
    }
    setSaving(true);
    try {
      const saved = await saveManagedAiOffer({ ...offerDraft, slug, provider: offerDraft.provider.trim(), title_ar: offerDraft.title_ar.trim(), title_en: offerDraft.title_en.trim(), official_url: offerDraft.official_url.trim(), expires_at: asIsoDateTime(offerDraft.expires_at ?? '') }, editingOfferId ?? undefined);
      void logAdminActivity({ section: 'ai_offers', action: editingOfferId ? 'update' : 'create', targetId: saved.id, targetTitle: saved.title_en, details: { section: saved.target_section, expires_at: saved.expires_at, promo_code: Boolean(saved.promo_code) } });
      await refresh(); resetOffer(); showToast(text('تم حفظ العرض.', 'Offer saved.'), 'success');
    } catch (error) { showToast(error instanceof Error ? error.message : text('تعذر حفظ العرض.', 'Could not save offer.'), 'error'); }
    finally { setSaving(false); }
  };

  const saveNews = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isSafeAiContentUrl(newsDraft.official_url) || (newsDraft.cover_url && !isSafeAiContentUrl(newsDraft.cover_url))) {
      showToast(text('الرابط الرسمي وصورة الغلاف يجب أن يستخدما HTTPS آمناً.', 'The official link and cover image must use safe HTTPS URLs.'), 'error'); return;
    }
    const slug = slugify(newsDraft.slug || newsDraft.title_en);
    if (!slug || !newsDraft.title_en.trim() || !newsDraft.title_ar.trim() || !newsDraft.source_name.trim() || !newsDraft.summary_ar.trim() || !newsDraft.summary_en.trim()) {
      showToast(text('أكمل العنوان والمصدر والملخصين.', 'Complete both titles, source, and summaries.'), 'error'); return;
    }
    if (canManageContent && newsRows.some((row) => row.slug === slug && row.id !== editingNewsId)) {
      showToast(text('هذا الرابط المختصر مستخدم.', 'That slug is already in use.'), 'error'); return;
    }
    setSaving(true);
    try {
      const articlePayload = {
        id: editingNewsId ?? undefined,
        slug,
        sourceName: newsDraft.source_name.trim(),
        titleAr: newsDraft.title_ar.trim(),
        titleEn: newsDraft.title_en.trim(),
        summaryAr: newsDraft.summary_ar.trim(),
        officialUrl: newsDraft.official_url.trim(),
        imageUrl: newsDraft.cover_url?.trim() || null,
      };
      if (!canManageContent) {
        if (!canManageRadar || !postOnSave) {
          showToast(text('فعّل خيار النشر على البوت لإرسال الخبر.', 'Enable “Publish to Bot” to send this post.'), 'error');
          return;
        }
        const preset = RADAR_POST_PRESETS.find((item) => item.id === postPreset)!;
        await sendNewsToBot({ slug }, {
          preset: postPreset,
          headerTitle: postHeader.trim() || preset.headerTitle || text('رادار الذكاء الاصطناعي', 'AI Radar'),
          emoji: postEmoji.trim() || preset.emoji,
          buttonLabel: postButtonLabel.trim() || text('اقرأ التفاصيل كاملة', 'Read full details'),
          message: postMessage.trim() || autoFillRadarMessage(newsDraft.title_ar, newsDraft.summary_ar),
          attachImage: attachPostImage && Boolean(newsDraft.cover_url),
          channels: postChannels,
          article: articlePayload,
        });
        resetNews();
        return;
      }
      const saved = await saveManagedAiNews({ ...newsDraft, slug, source_name: newsDraft.source_name.trim(), title_ar: newsDraft.title_ar.trim(), title_en: newsDraft.title_en.trim(), official_url: newsDraft.official_url.trim(), cover_url: newsDraft.cover_url?.trim() || null, published_at: asIsoDateTime(newsDate) ?? new Date().toISOString() }, editingNewsId ?? undefined);
      void logAdminActivity({ section: 'ai_news', action: editingNewsId ? 'update' : 'create', targetId: saved.id, targetTitle: saved.title_en, details: { pinned: saved.is_pinned, hidden: saved.is_hidden } });
      if (postOnSave) {
        const preset = RADAR_POST_PRESETS.find((item) => item.id === postPreset)!;
        await sendNewsToBot(saved, {
          preset: postPreset,
          headerTitle: postHeader.trim() || preset.headerTitle || text('رادار الذكاء الاصطناعي', 'AI Radar'),
          emoji: postEmoji.trim() || preset.emoji,
          buttonLabel: postButtonLabel.trim() || text('اقرأ التفاصيل كاملة', 'Read full details'),
          message: postMessage.trim() || autoFillRadarMessage(saved.title_ar, saved.summary_ar),
          attachImage: attachPostImage && Boolean(saved.cover_url),
          channels: postChannels,
          article: {
            id: saved.id,
            slug: saved.slug,
            sourceName: saved.source_name,
            titleAr: saved.title_ar,
            titleEn: saved.title_en,
            summaryAr: saved.summary_ar,
            officialUrl: saved.official_url,
            imageUrl: saved.cover_url,
          },
        });
      }
      await refresh(); resetNews(); showToast(text('تم حفظ الخبر.', 'News article saved.'), 'success');
    } catch (error) { showToast(error instanceof Error ? error.message : text('تعذر حفظ الخبر.', 'Could not save news.'), 'error'); }
    finally { setSaving(false); }
  };

  const uploadCover = async (file: File) => {
    setCoverUploading(true); setCoverError(null);
    try {
      const uploadScope = canManageContent ? 'manage_ai_content' : 'manage_radar_bot';
      const result = await dataProvider.uploadAdminGameAsset(file, 'cover', uploadScope);
      setNewsDraft((current) => ({ ...current, cover_url: result.url })); setAttachPostImage(true); setCoverCompression(result.compression);
      void logAdminActivity({ section: 'ai_news', action: 'update', targetId: editingNewsId, targetTitle: newsDraft.title_en || 'AI news cover', details: { cover: true } });
    } catch (error) { setCoverError(error instanceof Error ? error.message : text('تعذر رفع الصورة.', 'Could not upload image.')); }
    finally { setCoverUploading(false); }
  };

  const editOffer = (row: ManagedAiOffer) => {
    setEditingOfferId(row.id);
    setOfferDraft({ slug: row.slug, target_section: row.target_section, provider: row.provider, title_ar: row.title_ar, title_en: row.title_en, summary_ar: row.summary_ar, summary_en: row.summary_en, category: row.category, badge_ar: row.badge_ar, badge_en: row.badge_en, promo_code: row.promo_code, official_url: row.official_url, expires_at: row.expires_at, is_featured: row.is_featured, is_hidden: row.is_hidden });
  };
  const editNews = (row: ManagedAiNews) => {
    setEditingNewsId(row.id);
    setNewsDraft({ slug: row.slug, source_name: row.source_name, title_ar: row.title_ar, title_en: row.title_en, summary_ar: row.summary_ar, summary_en: row.summary_en, body_ar: row.body_ar, body_en: row.body_en, tag: row.tag, official_url: row.official_url, cover_url: row.cover_url, published_at: row.published_at, is_pinned: row.is_pinned, is_hidden: row.is_hidden });
    setNewsDate(asLocalDateTime(row.published_at)); setCoverCompression(null); setCoverError(null);
    setPostOnSave(false); setPostChannels({ telegram: true, discord: true }); setPostPreset('radar');
    setPostHeader(RADAR_POST_PRESETS[0].headerTitle); setPostEmoji(RADAR_POST_PRESETS[0].emoji);
    setPostButtonLabel('اقرأ التفاصيل كاملة'); setPostMessage(autoFillRadarMessage(row.title_ar, row.summary_ar));
    setAttachPostImage(Boolean(row.cover_url));
  };

  const choosePostPreset = (presetId: RadarPostPreset) => {
    setPostPreset(presetId);
    const preset = RADAR_POST_PRESETS.find((item) => item.id === presetId);
    if (preset && presetId !== 'custom') { setPostHeader(preset.headerTitle); setPostEmoji(preset.emoji); }
  };

  const sendSavedNewsNow = (row: ManagedAiNews) => sendNewsToBot(row, {
    preset: 'radar',
    headerTitle: RADAR_POST_PRESETS[0].headerTitle,
    emoji: RADAR_POST_PRESETS[0].emoji,
    buttonLabel: 'اقرأ التفاصيل كاملة',
    message: autoFillRadarMessage(row.title_ar, row.summary_ar),
    attachImage: Boolean(row.cover_url),
    channels: { telegram: true, discord: true },
    article: {
      id: row.id,
      slug: row.slug,
      sourceName: row.source_name,
      titleAr: row.title_ar,
      titleEn: row.title_en,
      summaryAr: row.summary_ar,
      officialUrl: row.official_url,
      imageUrl: row.cover_url,
    },
  });

  const mutateOffer = async (row: ManagedAiOffer, change: Partial<ManagedAiOfferDraft>, action: 'hide' | 'unhide' | 'feature' | 'unfeature') => {
    try {
      const saved = await saveManagedAiOffer({ slug: row.slug, target_section: row.target_section, provider: row.provider, title_ar: row.title_ar, title_en: row.title_en, summary_ar: row.summary_ar, summary_en: row.summary_en, category: row.category, badge_ar: row.badge_ar, badge_en: row.badge_en, promo_code: row.promo_code, official_url: row.official_url, expires_at: row.expires_at, is_featured: row.is_featured, is_hidden: row.is_hidden, ...change }, row.id);
      void logAdminActivity({ section: 'ai_offers', action, targetId: row.id, targetTitle: saved.title_en });
      await refresh();
    } catch (error) { showToast(error instanceof Error ? error.message : text('تعذر تحديث العرض.', 'Could not update offer.'), 'error'); }
  };
  const mutateNews = async (row: ManagedAiNews, change: Partial<ManagedAiNewsDraft>, action: 'hide' | 'unhide' | 'pin' | 'unpin') => {
    try {
      const saved = await saveManagedAiNews({ slug: row.slug, source_name: row.source_name, title_ar: row.title_ar, title_en: row.title_en, summary_ar: row.summary_ar, summary_en: row.summary_en, body_ar: row.body_ar, body_en: row.body_en, tag: row.tag, official_url: row.official_url, cover_url: row.cover_url, published_at: row.published_at, is_pinned: row.is_pinned, is_hidden: row.is_hidden, ...change }, row.id);
      void logAdminActivity({ section: 'ai_news', action, targetId: row.id, targetTitle: saved.title_en });
      await refresh();
    } catch (error) { showToast(error instanceof Error ? error.message : text('تعذر تحديث الخبر.', 'Could not update article.'), 'error'); }
  };
  const removeOffer = async (row: ManagedAiOffer) => {
    if (!window.confirm(text(`حذف العرض «${row.title_ar}»؟`, `Delete offer “${row.title_en}”?`))) return;
    try { await deleteManagedAiOffer(row.id); void logAdminActivity({ section: 'ai_offers', action: 'delete', targetId: row.id, targetTitle: row.title_en }); await refresh(); if (editingOfferId === row.id) resetOffer(); }
    catch (error) { showToast(error instanceof Error ? error.message : text('تعذر حذف العرض.', 'Could not delete offer.'), 'error'); }
  };
  const removeNews = async (row: ManagedAiNews) => {
    if (!window.confirm(text(`حذف الخبر «${row.title_ar}»؟`, `Delete article “${row.title_en}”?`))) return;
    try { await deleteManagedAiNews(row.id); void logAdminActivity({ section: 'ai_news', action: 'delete', targetId: row.id, targetTitle: row.title_en }); await refresh(); if (editingNewsId === row.id) resetNews(); }
    catch (error) { showToast(error instanceof Error ? error.message : text('تعذر حذف الخبر.', 'Could not delete article.'), 'error'); }
  };

  const inputClass = 'mt-1 min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-base text-[var(--text-primary)] sm:text-sm';
  const formField = (label: string, value: string, onChange: (value: string) => void, required = false, type = 'text') => <label className="block min-w-0 text-xs font-semibold">{label}<input type={type} required={required} value={value} onChange={(event) => onChange(event.target.value)} className={inputClass} /></label>;
  const subTabs: Array<[HubSection, string, string]> = [['offers', 'عروض AI وحزمة الطلاب', 'AI Offers & Student Pack'], ['news', 'أخبار AI اليدوية', 'Manual AI News']];

  return <section className="space-y-5" dir={isArabic ? 'rtl' : 'ltr'}>
    {migrationMissing && <div role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200"><strong>{text('ترحيل قاعدة البيانات مطلوب:', 'Database migration required:')}</strong> {text('شغّل supabase/migrations/add_enterprise_admin_ai_hub_and_audit.sql في Supabase SQL Editor لتفعيل الإدارة والمزامنة.', 'Run supabase/migrations/add_enterprise_admin_ai_hub_and_audit.sql in the Supabase SQL Editor to enable management and public sync.')}</div>}
    <div className="scrollbar-none flex gap-2 overflow-x-auto border-b border-[var(--border-hairline)] pb-2" role="tablist" aria-label={text('أقسام AI Hub', 'AI Hub sections')}>
      {subTabs.filter(([id]) => canManageContent || id === 'news').map(([id, ar, en]) => <button key={id} type="button" role="tab" aria-selected={section === id} onClick={() => setSection(id)} className={`min-h-11 shrink-0 rounded-xl px-4 text-sm font-semibold ${section === id ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:bg-[var(--surface-container-high)]'}`}>{text(ar, en)}</button>)}
    </div>
    <label className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] px-3"><Search className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={text('ابحث بالعنوان أو المصدر أو الرابط...', 'Search title, provider, or slug...')} className="min-w-0 flex-1 bg-transparent text-base outline-none sm:text-sm" /></label>

    {section === 'offers' ? <>
      <form onSubmit={saveOffer} className="grid min-w-0 gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 sm:grid-cols-2 sm:p-5">
        <h3 className="sm:col-span-2 font-display text-lg font-bold">{editingOfferId ? text('تعديل العرض', 'Edit offer') : text('إضافة عرض أو ميزة طلابية', 'Add offer or student perk')}</h3>
        {formField(text('العنوان بالعربية', 'Title Arabic'), offerDraft.title_ar, (value) => setOfferDraft((d) => ({ ...d, title_ar: value })), true)}
        {formField(text('العنوان بالإنجليزية', 'Title English'), offerDraft.title_en, (value) => setOfferDraft((d) => ({ ...d, title_en: value })), true)}
        {formField(text('المزوّد', 'Provider'), offerDraft.provider, (value) => setOfferDraft((d) => ({ ...d, provider: value })), true)}
        {formField('Slug', offerDraft.slug, (value) => setOfferDraft((d) => ({ ...d, slug: value })))}
        <label className="text-xs font-semibold">{text('القسم', 'Section')}<select value={offerDraft.target_section} onChange={(event) => setOfferDraft((d) => ({ ...d, target_section: event.target.value as ManagedAiOfferSection }))} className={inputClass}><option value="offers">Offers</option><option value="student_pack">Student Pack</option></select></label>
        <label className="text-xs font-semibold">{text('الفئة', 'Category')}<select value={offerDraft.category} onChange={(event) => setOfferDraft((d) => ({ ...d, category: event.target.value as ManagedAiOfferCategory }))} className={inputClass}>{OFFER_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}</select></label>
        {formField(text('شارة بالعربية (اختياري)', 'Arabic badge (optional)'), offerDraft.badge_ar, (value) => setOfferDraft((d) => ({ ...d, badge_ar: value })))}
        {formField(text('شارة بالإنجليزية (اختياري)', 'English badge (optional)'), offerDraft.badge_en, (value) => setOfferDraft((d) => ({ ...d, badge_en: value })))}
        <div className="sm:col-span-2">{formField(text('الرابط الرسمي (HTTPS)', 'Official URL (HTTPS)'), offerDraft.official_url, (value) => setOfferDraft((d) => ({ ...d, official_url: value })), true, 'url')}</div>
        {formField(text('رمز ترويجي (اختياري)', 'Promo code (optional)'), offerDraft.promo_code ?? '', (value) => setOfferDraft((d) => ({ ...d, promo_code: value || null })))}
        <label className="text-xs font-semibold">{text('تاريخ الانتهاء (اختياري)', 'Expiration (optional)')}<input type="datetime-local" value={asLocalDateTime(offerDraft.expires_at)} onChange={(event) => setOfferDraft((d) => ({ ...d, expires_at: asIsoDateTime(event.target.value) }))} className={inputClass} /></label>
        <div className="flex flex-wrap gap-2 sm:col-span-2">{[[7, '+7 أيام', '+7 days'], [30, '+30 يوماً', '+30 days']].map(([days, ar, en]) => <button key={days} type="button" onClick={() => setOfferDraft((d) => ({ ...d, expires_at: new Date(Date.now() + Number(days) * 86400000).toISOString() }))} className="min-h-11 rounded-full border border-[var(--border-hairline)] px-3 text-xs font-semibold">{text(String(ar), String(en))}</button>)}<button type="button" onClick={() => setOfferDraft((d) => ({ ...d, expires_at: null }))} className="min-h-11 rounded-full border border-[var(--border-hairline)] px-3 text-xs font-semibold">{text('بدون انتهاء', 'No expiry')}</button></div>
        <label className="text-xs font-semibold">{text('الملخص بالعربية', 'Arabic summary')}<textarea required rows={3} value={offerDraft.summary_ar} onChange={(event) => setOfferDraft((d) => ({ ...d, summary_ar: event.target.value }))} className={inputClass} /></label>
        <label className="text-xs font-semibold">{text('الملخص بالإنجليزية', 'English summary')}<textarea required rows={3} value={offerDraft.summary_en} onChange={(event) => setOfferDraft((d) => ({ ...d, summary_en: event.target.value }))} className={inputClass} /></label>
        <div className="flex flex-wrap gap-4 sm:col-span-2"><label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={offerDraft.is_featured} onChange={(event) => setOfferDraft((d) => ({ ...d, is_featured: event.target.checked }))} />{text('مميز', 'Featured')}</label><label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={offerDraft.is_hidden} onChange={(event) => setOfferDraft((d) => ({ ...d, is_hidden: event.target.checked }))} />{text('مخفي', 'Hidden')}</label></div>
        <div className="flex flex-wrap gap-2 sm:col-span-2"><button disabled={saving || migrationMissing} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"><Check className="h-4 w-4" />{saving ? '…' : text('حفظ', 'Save')}</button>{editingOfferId && <button type="button" onClick={resetOffer} className="min-h-11 rounded-lg border border-[var(--border-hairline)] px-4 text-sm">{text('إلغاء', 'Cancel')}</button>}</div>
      </form>
      <div className="flex flex-wrap gap-2">{(['all', 'active', 'expired', 'hidden', 'student_pack'] as OfferFilter[]).map((filter) => <button key={filter} type="button" aria-pressed={offerFilter === filter} onClick={() => setOfferFilter(filter)} className={`min-h-11 rounded-full border px-3 text-xs font-semibold ${offerFilter === filter ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)]'}`}>{({ all: text('الكل', 'All'), active: text('نشطة', 'Active'), expired: text('منتهية', 'Expired'), hidden: text('مخفية', 'Hidden'), student_pack: text('حزمة الطلاب', 'Student Pack') })[filter]}</button>)}</div>
      {loading ? <div role="status" className="pf-skeleton h-32 rounded-xl" /> : <div className="grid gap-3 md:grid-cols-2">{visibleOffers.map((row) => <article key={row.id} className="min-w-0 space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4"><div className="flex min-w-0 items-start justify-between gap-2"><div className="min-w-0"><h4 className="break-words font-bold">{isArabic ? row.title_ar : row.title_en}</h4><p className="text-xs text-[var(--text-secondary)]">{row.provider} · {row.target_section}</p></div><div className="flex shrink-0 gap-1"><button type="button" onClick={() => editOffer(row)} aria-label={text('تعديل', 'Edit')} className="min-h-11 min-w-11 rounded-lg text-[var(--accent)]"><Edit3 className="mx-auto h-4 w-4" /></button><button type="button" onClick={() => void mutateOffer(row, { is_hidden: !row.is_hidden }, row.is_hidden ? 'unhide' : 'hide')} aria-label={row.is_hidden ? text('إظهار', 'Show') : text('إخفاء', 'Hide')} className="min-h-11 min-w-11 rounded-lg"><Eye className="mx-auto h-4 w-4" /></button><button type="button" onClick={() => void mutateOffer(row, { is_featured: !row.is_featured }, row.is_featured ? 'unfeature' : 'feature')} aria-label={text('تمييز', 'Feature')} className="min-h-11 min-w-11 rounded-lg"><Star className="mx-auto h-4 w-4" /></button><button type="button" onClick={() => void removeOffer(row)} aria-label={text('حذف', 'Delete')} className="min-h-11 min-w-11 rounded-lg text-rose-500"><Trash2 className="mx-auto h-4 w-4" /></button></div></div><p className="line-clamp-2 text-sm text-[var(--text-secondary)]">{isArabic ? row.summary_ar : row.summary_en}</p><p className="break-all text-xs text-[var(--text-tertiary)]">{row.official_url}{row.expires_at ? ` · ${text('ينتهي', 'Expires')} ${new Date(row.expires_at).toLocaleDateString(isArabic ? 'ar' : 'en')}` : ''}</p>{row.promo_code && <button type="button" onClick={() => { void navigator.clipboard.writeText(row.promo_code ?? '').then(() => showToast(text('تم نسخ الرمز.', 'Promo code copied.'), 'success')).catch(() => showToast(text('تعذر النسخ.', 'Could not copy.'), 'error')); }} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent)]"><Copy className="h-4 w-4" />{text('نسخ الرمز', 'Copy code')} · {row.promo_code}</button>}</article>)}</div>}
    </> : <>
      <form onSubmit={saveNews} className="grid min-w-0 gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 sm:grid-cols-2 sm:p-5">
        <h3 className="sm:col-span-2 font-display text-lg font-bold">{!canManageContent ? text('إنشاء منشور AI للبوت', 'Compose AI bot post') : editingNewsId ? text('تعديل خبر AI', 'Edit AI news') : text('إضافة خبر AI يدوي', 'Add manual AI news')}</h3>
        {formField(text('العنوان بالعربية', 'Title Arabic'), newsDraft.title_ar, (value) => setNewsDraft((d) => ({ ...d, title_ar: value })), true)}
        {formField(text('العنوان بالإنجليزية', 'Title English'), newsDraft.title_en, (value) => setNewsDraft((d) => ({ ...d, title_en: value })), true)}
        {formField(text('المصدر', 'Source'), newsDraft.source_name, (value) => setNewsDraft((d) => ({ ...d, source_name: value })), true)}
        {formField('Slug', newsDraft.slug, (value) => setNewsDraft((d) => ({ ...d, slug: value })))}
        <label className="text-xs font-semibold">{text('التصنيف', 'Tag')}<select value={newsDraft.tag} onChange={(event) => setNewsDraft((d) => ({ ...d, tag: event.target.value as ManagedAiNewsTag }))} className={inputClass}>{NEWS_TAGS.map((tag) => <option key={tag} value={tag}>{tag}</option>)}</select></label>
        {formField(text('الرابط الرسمي (HTTPS)', 'Official URL (HTTPS)'), newsDraft.official_url, (value) => setNewsDraft((d) => ({ ...d, official_url: value })), true, 'url')}
        {formField(text('تاريخ النشر', 'Publish date'), newsDate, setNewsDate, true, 'datetime-local')}
        <label className="text-xs font-semibold">{text('الملخص بالعربية', 'Arabic summary')}<textarea required rows={3} value={newsDraft.summary_ar} onChange={(event) => setNewsDraft((d) => ({ ...d, summary_ar: event.target.value }))} className={inputClass} /></label>
        <label className="text-xs font-semibold">{text('الملخص بالإنجليزية', 'English summary')}<textarea required rows={3} value={newsDraft.summary_en} onChange={(event) => setNewsDraft((d) => ({ ...d, summary_en: event.target.value }))} className={inputClass} /></label>
        <label className="text-xs font-semibold">{text('تفاصيل عربية إضافية', 'Extended Arabic note')}<textarea rows={3} value={newsDraft.body_ar ?? ''} onChange={(event) => setNewsDraft((d) => ({ ...d, body_ar: event.target.value }))} className={inputClass} /></label>
        <label className="text-xs font-semibold">{text('تفاصيل إنجليزية إضافية', 'Extended English note')}<textarea rows={3} value={newsDraft.body_en ?? ''} onChange={(event) => setNewsDraft((d) => ({ ...d, body_en: event.target.value }))} className={inputClass} /></label>
        <div className="sm:col-span-2">{canManageContent || canManageRadar
          ? <AdminCoverImageField value={newsDraft.cover_url ?? ''} onChange={(value) => { setNewsDraft((d) => ({ ...d, cover_url: value || null })); setAttachPostImage(Boolean(value)); setCoverCompression(null); }} onUpload={uploadCover} isArabic={isArabic} uploading={coverUploading} error={coverError} compression={coverCompression} />
          : <>{formField(text('رابط صورة المنشور (HTTPS)', 'Bot image URL (HTTPS)'), newsDraft.cover_url ?? '', (value) => { setNewsDraft((d) => ({ ...d, cover_url: value || null })); setAttachPostImage(Boolean(value)); }, false, 'url')}{newsDraft.cover_url && <button type="button" onClick={() => { setNewsDraft((d) => ({ ...d, cover_url: null })); setAttachPostImage(false); }} className="mt-2 min-h-11 rounded-lg border border-[var(--border-hairline)] px-3 text-xs">{text('إزالة الصورة', 'Remove image')}</button>}</>}
        </div>

        <details className="sm:col-span-2 rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] p-3" open>
          <summary className="cursor-pointer list-none font-semibold text-[var(--accent)]">{text('النشر على البوت (تيليجرام / ديسكورد)', 'Publish to Bot (Telegram / Discord)')}</summary>
          <div className="mt-3 grid min-w-0 gap-3">
            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={postOnSave} onChange={(event) => setPostOnSave(event.target.checked)} />{text('نشر هذا الخبر على البوت عند الحفظ', 'Publish this news to the bot when saving')}</label>
            <div className="flex flex-wrap gap-4">
              <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={postChannels.telegram} onChange={(event) => setPostChannels((current) => ({ ...current, telegram: event.target.checked }))} />Telegram</label>
              <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={postChannels.discord} onChange={(event) => setPostChannels((current) => ({ ...current, discord: event.target.checked }))} />Discord</label>
            </div>
            <div className="grid min-w-0 gap-3 sm:grid-cols-3">
              <label className="text-xs font-semibold">{text('تهيئة شكل المنشور', 'Post template')}<select value={postPreset} onChange={(event) => choosePostPreset(event.target.value as RadarPostPreset)} className={inputClass}>{RADAR_POST_PRESETS.map((preset) => <option key={preset.id} value={preset.id}>{text(preset.labelAr, preset.labelEn)}</option>)}</select></label>
              <label className="text-xs font-semibold">{text('العنوان العلوي', 'Header title')}<input value={postHeader} onChange={(event) => setPostHeader(event.target.value)} maxLength={100} className={inputClass} /></label>
              <label className="text-xs font-semibold">{text('الرمز التعبيري', 'Emoji')}<input value={postEmoji} onChange={(event) => setPostEmoji(event.target.value)} maxLength={12} className={inputClass} /></label>
              {formField(text('نص الزر', 'Action button label'), postButtonLabel, setPostButtonLabel, true)}
            </div>
            <label className="block min-w-0 text-xs font-semibold">{text('نص الخبر الذي سيُنشر على البوت', 'Bot post message')}<textarea value={postMessage} onChange={(event) => setPostMessage(event.target.value)} maxLength={4096} rows={5} className={`${inputClass} min-h-[120px]`} /></label>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button type="button" onClick={() => setPostMessage(autoFillRadarMessage(newsDraft.title_ar, newsDraft.summary_ar))} className="min-h-11 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-semibold">{text('تعبئة تلقائية من بيانات الخبر', 'Auto-fill from news')}</button>
              <span className={`text-xs font-semibold ${radarCaptionCharacterCount(postHeader, postEmoji, newsDraft.title_ar, postMessage) > radarTelegramLimit(attachPostImage, Boolean(newsDraft.cover_url)) ? 'text-amber-700 dark:text-amber-300' : 'text-[var(--text-secondary)]'}`}>
                {radarCaptionCharacterCount(postHeader, postEmoji, newsDraft.title_ar, postMessage)} / {radarTelegramLimit(attachPostImage, Boolean(newsDraft.cover_url))} {attachPostImage && newsDraft.cover_url ? text('حرفاً (تعليق صورة)', 'chars (photo caption)') : text('حرفاً (رسالة)', 'chars (message)')}
              </span>
            </div>
            {newsDraft.cover_url && <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={attachPostImage} onChange={(event) => setAttachPostImage(event.target.checked)} />{text('إرفاق الصورة مع منشور البوت', 'Attach cover image to bot post')}</label>}
            <div className="overflow-hidden rounded-xl border border-[var(--accent)]/30 bg-[var(--bg-canvas)] shadow-lg">
              {attachPostImage && newsDraft.cover_url && isSafeAiContentUrl(newsDraft.cover_url) && <img src={newsDraft.cover_url} alt="" className="aspect-video w-full object-cover" loading="lazy" decoding="async" referrerPolicy="no-referrer" />}
              <div className="space-y-2 p-4" dir="rtl">
                <p className="font-bold">{postEmoji} {postHeader}</p>
                <p className="font-bold">{newsDraft.title_ar || text('عنوان الخبر سيظهر هنا', 'News title preview')}</p>
                <p className="whitespace-pre-wrap break-words text-sm">{postMessage || text('اكتب نص الخبر أو استخدم التعبئة التلقائية.', 'Write the post text or use auto-fill.')}</p>
                {isSafeAiContentUrl(newsDraft.official_url)
                  ? <a href={newsDraft.official_url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-lg bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)]">{postButtonLabel || text('اقرأ التفاصيل كاملة', 'Read full details')}</a>
                  : <span className="inline-flex min-h-11 items-center rounded-lg bg-[var(--surface-container-high)] px-4 text-sm text-[var(--text-secondary)]">{postButtonLabel || text('اقرأ التفاصيل كاملة', 'Read full details')}</span>}
              </div>
            </div>
          </div>
        </details>

        {canManageContent && <div className="flex flex-wrap gap-4 sm:col-span-2"><label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={newsDraft.is_pinned} onChange={(event) => setNewsDraft((d) => ({ ...d, is_pinned: event.target.checked }))} />{text('مثبّت', 'Pinned')}</label><label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={newsDraft.is_hidden} onChange={(event) => setNewsDraft((d) => ({ ...d, is_hidden: event.target.checked }))} />{text('مخفي', 'Hidden')}</label></div>}
        <div className="flex flex-wrap gap-2 sm:col-span-2"><button disabled={saving || coverUploading || (canManageContent && migrationMissing) || (!canManageContent && (!postOnSave || !canManageRadar)) || (postOnSave && !postChannels.telegram && !postChannels.discord)} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50">{canManageContent ? <Check className="h-4 w-4" /> : <Send className="h-4 w-4" />}{saving ? '…' : canManageContent ? text('حفظ', 'Save') : text('إرسال إلى البوت', 'Send to Bot')}</button>{editingNewsId && <button type="button" onClick={resetNews} className="min-h-11 rounded-lg border border-[var(--border-hairline)] px-4 text-sm">{text('إلغاء', 'Cancel')}</button>}</div>
      </form>
      <div className="flex flex-wrap gap-2">{(canManageContent ? ['all', 'published', 'pinned', 'hidden'] as NewsFilter[] : ['all', 'published'] as NewsFilter[]).map((filter) => <button key={filter} type="button" aria-pressed={newsFilter === filter} onClick={() => setNewsFilter(filter)} className={`min-h-11 rounded-full border px-3 text-xs font-semibold ${newsFilter === filter ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-hairline)]'}`}>{({ all: text('الكل', 'All'), published: text('منشورة', 'Published'), pinned: text('مثبّتة', 'Pinned'), hidden: text('مخفية', 'Hidden') })[filter]}</button>)}</div>
      {loading ? <div role="status" className="pf-skeleton h-32 rounded-xl" /> : <div className="grid gap-3 md:grid-cols-2">{visibleNews.map((row) => {
        const botStatus = newsBotStatuses[row.slug];
        return <article key={row.id} className="min-w-0 space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4">
          <div className="flex min-w-0 items-start justify-between gap-2"><div className="min-w-0"><h4 className="break-words font-bold">{isArabic ? row.title_ar : row.title_en}</h4><p className="text-xs text-[var(--text-secondary)]">{row.source_name} · {row.tag}</p></div><div className="flex shrink-0 gap-1"><button type="button" onClick={() => editNews(row)} aria-label={canManageContent ? text('تعديل', 'Edit') : text('تهيئة منشور البوت', 'Compose bot post')} className="min-h-11 min-w-11 rounded-lg text-[var(--accent)]"><Edit3 className="mx-auto h-4 w-4" /></button>{canManageContent && <><button type="button" onClick={() => void mutateNews(row, { is_hidden: !row.is_hidden }, row.is_hidden ? 'unhide' : 'hide')} aria-label={text('إخفاء أو إظهار', 'Hide or show')} className="min-h-11 min-w-11 rounded-lg">{row.is_hidden ? <Eye className="mx-auto h-4 w-4" /> : <EyeOff className="mx-auto h-4 w-4" />}</button><button type="button" onClick={() => void mutateNews(row, { is_pinned: !row.is_pinned }, row.is_pinned ? 'unpin' : 'pin')} aria-label={text('تثبيت أو إلغاء', 'Pin or unpin')} className="min-h-11 min-w-11 rounded-lg"><Star className="mx-auto h-4 w-4" /></button><button type="button" onClick={() => void removeNews(row)} aria-label={text('حذف', 'Delete')} className="min-h-11 min-w-11 rounded-lg text-rose-500"><Trash2 className="mx-auto h-4 w-4" /></button></>}</div></div>
          <p className="line-clamp-2 text-sm text-[var(--text-secondary)]">{isArabic ? row.summary_ar : row.summary_en}</p>
          <p className="break-all text-xs text-[var(--text-tertiary)]">{new Date(row.published_at).toLocaleString(isArabic ? 'ar' : 'en')} · {row.official_url}</p>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2">
            {botStatus
              ? <span className="rounded-full border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-2 py-1 text-[11px] text-[var(--accent)]">{text('تم النشر على البوت سابقاً', 'Previously sent to bot')} · {new Date(botStatus.sent_at).toLocaleString(isArabic ? 'ar' : 'en')}</span>
              : <span className="text-xs text-[var(--text-tertiary)]">{text('لم يُنشر على البوت بعد', 'Not sent to bot yet')}</span>}
            <button type="button" disabled={postingSlug === row.slug} onClick={() => void sendSavedNewsNow(row)} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--accent)]/40 px-3 text-xs font-semibold text-[var(--accent)] disabled:opacity-50"><Send className="h-4 w-4" />{postingSlug === row.slug ? '…' : text('إرسال للبوت الآن', 'Send to Bot Now')}</button>
          </div>
        </article>;
      })}</div>}
    </>}
    {!loading && totalCount > PAGE_SIZE && <div className="flex items-center justify-between gap-2"><button type="button" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className="min-h-11 rounded-lg border border-[var(--border-hairline)] px-3 disabled:opacity-50">{text('السابق', 'Previous')}</button><span className="text-xs text-[var(--text-secondary)]">{text(`صفحة ${page} من ${pageCount}`, `Page ${page} of ${pageCount}`)}</span><button type="button" disabled={page >= pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))} className="min-h-11 rounded-lg border border-[var(--border-hairline)] px-3 disabled:opacity-50">{text('التالي', 'Next')}</button></div>}
    {!loading && totalCount === 0 && <p className="rounded-xl border border-[var(--border-hairline)] p-5 text-sm text-[var(--text-secondary)]">{text('لا توجد عناصر مطابقة.', 'No matching items.')}</p>}
    <button type="button" onClick={() => void refresh()} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--border-hairline)] px-4 text-sm"><Newspaper className="h-4 w-4" />{text('تحديث المحتوى', 'Refresh content')}</button>
  </section>;
};