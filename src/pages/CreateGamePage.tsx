import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Copy,
  Cpu,
  Crosshair,
  Download,
  ExternalLink,
  Flame,
  Gamepad2,
  Grid2x2,
  Hexagon,
  ImagePlus,
  Lightbulb,
  Loader2,
  Palette,
  Puzzle,
  RefreshCw,
  Rocket,
  ShieldAlert,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { SandboxedGamePlayer } from '../components/SandboxedGamePlayer';
import { BRAND_CONFIG } from '../config/brand';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import { dataProvider } from '../services/dataProvider';
import {
  generateGameWithAI,
  getUserStudioQuota,
  StudioServiceError,
  type StudioQuota,
  type StudioServiceErrorCode,
} from '../services/studioService';
import { supabase } from '../services/supabaseClient';
import type { GameBlueprint, StudioBridgePrefill } from '../types';
import { COVER_PRESETS } from '../utils/coverPresets';
import {
  BLUEPRINT_CONTROLS,
  BLUEPRINT_DIFFICULTIES,
  BLUEPRINT_GENRES,
  BLUEPRINT_STYLES,
  TROUBLESHOOT_PROMPTS,
  buildMasterPrompt,
} from '../utils/promptBuilder';
import { sanitizeGameHtml } from '../utils/sanitizeGameHtml';
import { generateSmartGameCover } from '../utils/smartGameCoverGenerator';
import { compressImageToWebP, type ImageCompressionResult } from '../utils/imageCompressor';

const DRAFT_STORAGE_KEY = 'playforge_studio_draft_v1';
const ALLOWED_COVER_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_COVER_BYTES = 20 * 1024 * 1024;

interface StudioDraft {
  step: 1 | 2 | 3;
  blueprint: GameBlueprint;
  rawHtml: string;
  title: string;
  description: string;
  tags: string[];
  coverImage: string;
  hasCustomCover?: boolean;
}

const DEFAULT_BLUEPRINT: GameBlueprint = {
  genre: 'Space Shooter',
  visualStyle: 'Neon Cyberpunk',
  difficulty: 'Balanced Arcade',
  controls: 'Hybrid (Desktop + Mobile Touch Buttons)',
  inGameLanguage: 'en',
  customConcept: '',
};

const GENRE_VISUALS: Record<
  string,
  { icon: React.ComponentType<{ className?: string }>; tint: string }
> = {
  Platformer: {
    icon: Gamepad2,
    tint: 'from-violet-500/15 to-fuchsia-500/10 text-violet-600 dark:text-violet-300',
  },
  'Space Shooter': {
    icon: Rocket,
    tint: 'from-cyan-500/15 to-violet-500/10 text-cyan-600 dark:text-cyan-300',
  },
  Puzzle: {
    icon: Puzzle,
    tint: 'from-emerald-500/15 to-teal-500/10 text-emerald-600 dark:text-emerald-300',
  },
  'Endless Runner': {
    icon: Zap,
    tint: 'from-amber-500/15 to-orange-500/10 text-amber-600 dark:text-amber-300',
  },
  'Retro Arcade': {
    icon: Cpu,
    tint: 'from-pink-500/15 to-purple-500/10 text-pink-600 dark:text-pink-300',
  },
  'Top-Down Survival': {
    icon: Crosshair,
    tint: 'from-rose-500/15 to-red-500/10 text-rose-600 dark:text-rose-300',
  },
};

const STYLE_VISUALS: Record<
  string,
  {
    icon: React.ComponentType<{ className?: string }>;
    swatches: [string, string, string, string];
    gradientBar: string;
    blocky?: boolean;
  }
> = {
  'Neon Cyberpunk': {
    icon: Zap,
    swatches: ['#090D16', '#7C3AED', '#EC4899', '#22D3EE'],
    gradientBar: 'linear-gradient(90deg, #090D16 0%, #7C3AED 35%, #EC4899 70%, #22D3EE 100%)',
  },
  'Retro Pixel Art': {
    icon: Grid2x2,
    swatches: ['#EF4444', '#F59E0B', '#10B981', '#8B5CF6'],
    gradientBar:
      'linear-gradient(90deg, #EF4444 0% 25%, #F59E0B 25% 50%, #10B981 50% 75%, #8B5CF6 75% 100%)',
    blocky: true,
  },
  'Minimalist Geometric': {
    icon: Hexagon,
    swatches: ['#0F172A', '#64748B', '#E2E8F0', '#06B6D4'],
    gradientBar: 'linear-gradient(90deg, #0F172A 0%, #64748B 40%, #E2E8F0 75%, #06B6D4 100%)',
  },
  'Vibrant Cartoon': {
    icon: Palette,
    swatches: ['#F97316', '#FACC15', '#22C55E', '#38BDF8'],
    gradientBar: 'linear-gradient(90deg, #F97316 0%, #FACC15 35%, #22C55E 68%, #38BDF8 100%)',
  },
  'Dark Fantasy': {
    icon: Flame,
    swatches: ['#1E1B4B', '#581C87', '#991B1B', '#F59E0B'],
    gradientBar: 'linear-gradient(90deg, #1E1B4B 0%, #581C87 38%, #991B1B 72%, #F59E0B 100%)',
  },
};

export const CreateGamePage: React.FC = () => {
  const { id: editGameId } = useParams<{ id?: string }>();
  const isEditMode = Boolean(editGameId);
  const location = useLocation();
  const navigate = useNavigate();
  const { lang, t } = useLanguage();
  const { user, openAuthModal } = useAuth();
  const { showToast } = useToast();

  const prefill = (location.state as { prefill?: StudioBridgePrefill } | null)?.prefill;

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [blueprint, setBlueprint] = useState<GameBlueprint>(() => ({
    ...DEFAULT_BLUEPRINT,
    inGameLanguage: lang,
  }));
  const [rawHtml, setRawHtml] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [hasCustomCover, setHasCustomCover] = useState(false);
  const [customCoverFile, setCustomCoverFile] = useState<File | null>(null);
  const [coverVariation, setCoverVariation] = useState(0);
  const [dragActive, setDragActive] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverCompression, setCoverCompression] = useState<Omit<ImageCompressionResult, 'file'> | null>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [inspireIndex, setInspireIndex] = useState(0);
  const [troubleshootOpen, setTroubleshootOpen] = useState(false);
  const [promptCopied, setPromptCopied] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [loadingEdit, setLoadingEdit] = useState(isEditMode);
  const [studioQuota, setStudioQuota] = useState<StudioQuota>({ used: 0, max: 2, remaining: 2 });
  const [quotaLoading, setQuotaLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generationStep, setGenerationStep] = useState(0);
  const [generationError, setGenerationError] = useState<StudioServiceErrorCode | null>(null);
  const [manualModeOpen, setManualModeOpen] = useState(false);

  // Load existing game in edit mode, or restore draft / prefill in create mode
  useEffect(() => {
    if (isEditMode && editGameId) {
      setLoadingEdit(true);
      dataProvider
        .getCommunityGameById(editGameId)
        .then((game) => {
          if (!game) {
            showToast(t.playPage.notFoundTitle, 'error');
            navigate('/community');
            return;
          }
          setBlueprint((prev) => ({
            ...prev,
            genre: game.genre,
            visualStyle: game.art_style,
            inGameLanguage: game.game_language,
          }));
          setRawHtml(game.html_code);
          setTitle(game.title);
          setDescription(game.description);
          setTags(game.tags || []);
          if (game.cover_image) {
            setCoverImage(game.cover_image);
            setHasCustomCover(true);
          }
          setStep(2);
        })
        .finally(() => setLoadingEdit(false));
      return;
    }

    if (prefill) {
      setBlueprint((prev) => ({ ...prev, ...prefill.blueprint }));
      if (prefill.suggestedTitle) setTitle(prefill.suggestedTitle);
      if (prefill.suggestedTags) setTags(prefill.suggestedTags);
      setStep(1);
      return;
    }

    try {
      const savedRaw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (savedRaw) {
        const draft = JSON.parse(savedRaw) as Partial<StudioDraft>;
        if (draft.blueprint) setBlueprint(draft.blueprint);
        if (typeof draft.rawHtml === 'string') setRawHtml(draft.rawHtml);
        if (typeof draft.title === 'string') setTitle(draft.title);
        if (typeof draft.description === 'string') setDescription(draft.description);
        if (Array.isArray(draft.tags)) setTags(draft.tags);
        if (draft.hasCustomCover && typeof draft.coverImage === 'string' && draft.coverImage) {
          setCoverImage(draft.coverImage);
          setHasCustomCover(true);
        }
        if (draft.step === 1 || draft.step === 2 || draft.step === 3) setStep(draft.step);
      }
    } catch {
      // ignore draft restore errors
    }
  }, [editGameId, isEditMode, prefill, navigate, showToast, t.playPage.notFoundTitle]);

  // Persist create draft to sessionStorage so full-page OAuth redirects never lose work
  useEffect(() => {
    if (isEditMode) return;
    try {
      const draft: StudioDraft = {
        step,
        blueprint,
        rawHtml,
        title,
        description,
        tags,
        coverImage: hasCustomCover ? coverImage : '',
        hasCustomCover,
      };
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // ignore storage quota errors
    }
  }, [isEditMode, step, blueprint, rawHtml, title, description, tags, coverImage, hasCustomCover]);

  useEffect(() => {
    let active = true;
    if (!user) {
      setStudioQuota({ used: 0, max: 2, remaining: 2 });
      setQuotaLoading(false);
      return () => { active = false; };
    }

    setQuotaLoading(true);
    getUserStudioQuota(user.id)
      .then((quota) => {
        if (active) setStudioQuota(quota);
      })
      .catch(() => {
        if (active) setGenerationError('QUOTA_UNAVAILABLE');
      })
      .finally(() => {
        if (active) setQuotaLoading(false);
      });

    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    if (user && !quotaLoading && studioQuota.remaining === 0) setManualModeOpen(true);
  }, [quotaLoading, studioQuota.remaining, user]);

  useEffect(() => {
    if (!generating) return;
    const timer = window.setInterval(() => {
      setGenerationStep((current) => Math.min(current + 1, 2));
    }, 3500);
    return () => window.clearInterval(timer);
  }, [generating]);

  const masterPrompt = useMemo(() => buildMasterPrompt(blueprint), [blueprint]);
  const sanitizeResult = useMemo(() => sanitizeGameHtml(rawHtml), [rawHtml]);

  const autoGuessedCover = useMemo(
    () =>
      generateSmartGameCover({
        title,
        description,
        genre: blueprint.genre,
        tags,
        htmlCode: rawHtml,
        variationSeed: coverVariation,
      }),
    [title, description, blueprint.genre, tags, rawHtml, coverVariation]
  );

  const effectiveCover = hasCustomCover && coverImage ? coverImage : autoGuessedCover;

  const sizeKb = (sanitizeResult.byteSize / 1024).toFixed(1);
  const sizePct = Math.min(100, (sanitizeResult.byteSize / BRAND_CONFIG.maxHtmlBytes) * 100);

  const meterGradient =
    sizePct > 90
      ? 'from-rose-500 to-red-600'
      : sizePct > 65
      ? 'from-amber-400 to-orange-500'
      : 'from-emerald-400 via-cyan-400 to-violet-500';

  const handleInspireMe = () => {
    const ideas = t.studio.inspireIdeas;
    const idea = ideas[inspireIndex % ideas.length];
    setBlueprint((prev) => ({ ...prev, customConcept: idea }));
    setInspireIndex((i) => (i + 1) % ideas.length);
  };

  const handleGenerateGame = async () => {
    if (!user) {
      openAuthModal();
      return;
    }
    if (generating || quotaLoading || studioQuota.remaining <= 0) return;
    if (masterPrompt.length > 6000) {
      setGenerationError('INVALID_PROMPT');
      return;
    }

    setGenerating(true);
    setGenerationStep(0);
    setGenerationError(null);
    try {
      if (!supabase) throw new StudioServiceError('SERVICE_UNAVAILABLE');
      const { data, error } = await supabase.auth.getSession();
      const session = data.session;
      if (error || !session?.access_token || session.user.id !== user.id) {
        throw new StudioServiceError('AUTH_REQUIRED');
      }

      const result = await generateGameWithAI(
        {
          prompt: masterPrompt,
          titleHint: title.trim().slice(0, 120),
          genre: blueprint.genre,
          language: blueprint.inGameLanguage,
        },
        session.access_token
      );
      const sanitized = sanitizeGameHtml(result.html);
      if (!sanitized.ok) throw new StudioServiceError('INVALID_HTML');

      setRawHtml(sanitized.sanitizedHtml);
      setTitle((current) => current.trim() ? current : title.trim() || `${blueprint.genre} Arcade`);
      setStudioQuota(result.quota);
      setGenerationError(null);
      setStep(2);
      showToast(t.studio.aiGeneration.successToast, 'success');
    } catch (error) {
      const code = error instanceof StudioServiceError ? error.code : 'GENERATION_FAILED';
      setGenerationError(code);
      if (code === 'AUTH_REQUIRED') openAuthModal();
      if (code === 'QUOTA_EXCEEDED') {
        setStudioQuota((current) => ({ ...current, remaining: 0, used: current.max }));
        setManualModeOpen(true);
      } else {
        getUserStudioQuota(user.id).then(setStudioQuota).catch(() => undefined);
      }
    } finally {
      setGenerating(false);
    }
  };

  const getGenerationErrorMessage = (code: StudioServiceErrorCode): string => {
    const errors = t.studio.aiGeneration.errors;
    switch (code) {
      case 'AUTH_REQUIRED': return errors.authRequired;
      case 'INVALID_PROMPT': return errors.invalidPrompt;
      case 'QUOTA_EXCEEDED': return errors.quotaExceeded;
      case 'QUOTA_UNAVAILABLE': return errors.quotaUnavailable;
      case 'INVALID_HTML': return errors.invalidHtml;
      case 'GENERATION_FAILED': return errors.generationFailed;
      case 'SERVICE_UNAVAILABLE': return errors.serviceUnavailable;
    }
  };

  const handleDownloadHtml = () => {
    if (!sanitizeResult.ok) return;
    const fileName = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'playforge-game';
    const file = new Blob([sanitizeResult.sanitizedHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(file);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${fileName}.html`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCopyPromptAndOpen = async (openStudio: boolean) => {
    try {
      await navigator.clipboard.writeText(masterPrompt);
      setPromptCopied(true);
      setTimeout(() => setPromptCopied(false), 2000);
      showToast(t.studio.prompt.copiedToast, 'success');
    } catch {
      showToast('Copy failed — select and copy the prompt manually.', 'error');
    }
    if (openStudio) {
      window.open(BRAND_CONFIG.aiStudioUrl, '_blank', 'noopener,noreferrer');
      setStep(2);
    }
  };

  const handleCopyFix = async (promptText: string) => {
    try {
      await navigator.clipboard.writeText(promptText);
      showToast(t.studio.troubleshoot.copiedFix, 'success');
    } catch {
      showToast('Clipboard copy failed.', 'error');
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setRawHtml(text);
        showToast(t.studio.sandbox.pasteSuccess, 'success');
      }
    } catch {
      showToast(t.studio.sandbox.pasteFailed, 'info');
    }
  };

  const addTag = (raw: string) => {
    const cleaned = raw.trim().toLowerCase().replace(/^#/, '');
    if (!cleaned || tags.includes(cleaned) || tags.length >= 6) return;
    setTags((prev) => [...prev, cleaned]);
  };

  const handleTagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(tagInput);
      setTagInput('');
    }
  };

  const handleCoverFileSelect = async (file: File | undefined | null) => {
    if (!file) return;
    if (!ALLOWED_COVER_TYPES.has(file.type)) {
      showToast(t.studio.sandbox.coverUploadInvalidType, 'error');
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      showToast(t.studio.sandbox.coverUploadTooLarge, 'error');
      return;
    }
    try {
      const compressed = await compressImageToWebP(file, 'cover');
      const preview = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not preview the compressed cover.'));
        reader.readAsDataURL(compressed.file);
      });
      setCustomCoverFile(compressed.file);
      setCoverCompression({
        originalSize: compressed.originalSize,
        compressedSize: compressed.compressedSize,
        savingsPercent: compressed.savingsPercent,
      });
      setCoverImage(preview);
      setHasCustomCover(true);
      showToast(t.studio.sandbox.coverUploadReady, 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t.studio.sandbox.coverUploadInvalidType,
        'error'
      );
    }
  };

  const clearCustomCover = () => {
    setHasCustomCover(false);
    setCustomCoverFile(null);
    setCoverCompression(null);
    setCoverImage('');
    if (coverInputRef.current) coverInputRef.current.value = '';
  };

  const handlePublishOrSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal('publish');
      return;
    }
    if (title.trim().length < 3) {
      showToast(t.studio.publish.validationTitleRequired, 'error');
      return;
    }
    if (!sanitizeResult.ok) {
      showToast(sanitizeResult.errors[0] || t.studio.sandbox.invalidBadge, 'error');
      setStep(2);
      return;
    }

    setPublishing(true);
    try {
      let finalCoverUrl = effectiveCover;
      if (hasCustomCover && customCoverFile) {
        setUploadingCover(true);
        try {
          const uploaded = await dataProvider.uploadCommunityCover(
            user.id,
            title.trim(),
            customCoverFile
          );
          finalCoverUrl = uploaded.url;
        } finally {
          setUploadingCover(false);
        }
      }

      if (isEditMode && editGameId) {
        const updated = await dataProvider.updateCommunityGame(editGameId, user.id, {
          title: title.trim(),
          description: description.trim(),
          genre: blueprint.genre,
          art_style: blueprint.visualStyle,
          game_language: blueprint.inGameLanguage,
          html_code: sanitizeResult.sanitizedHtml,
          cover_image: finalCoverUrl,
          tags,
        });
        showToast(t.studio.publish.updatedToast, 'success');
        navigate(`/play/${updated.slug}`);
      } else {
        const created = await dataProvider.createCommunityGame({
          creator_id: user.id,
          title: title.trim(),
          description: description.trim(),
          genre: blueprint.genre,
          art_style: blueprint.visualStyle,
          game_language: blueprint.inGameLanguage,
          html_code: sanitizeResult.sanitizedHtml,
          cover_image: finalCoverUrl,
          tags,
        });
        try {
          sessionStorage.removeItem(DRAFT_STORAGE_KEY);
        } catch {
          // ignore
        }
        showToast(t.studio.publish.publishedToast, 'success');
        navigate(`/play/${created.slug}?published=1`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Publish failed', 'error');
    } finally {
      setPublishing(false);
    }
  };

  if (loadingEdit) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12">
        <div className="h-96 animate-pulse rounded-3xl bg-slate-200 dark:bg-white/5" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/25 bg-violet-500/12 px-3 py-1 text-xs font-bold text-violet-700 dark:border-violet-400/30 dark:text-violet-300">
            <Sparkles className="h-3.5 w-3.5" />
            {t.studio.badge}
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900 dark:text-white sm:text-3xl">
            {isEditMode ? t.studio.editTitle : t.studio.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.studio.subtitle}</p>
        </div>
      </div>

      {/* Connected 3-Step Progress Stepper */}
      <div className="glass-surface relative rounded-2xl border border-slate-200/90 p-3 dark:border-white/10">
        {/* Background progress bar track (desktop) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 start-12 end-12 hidden h-0.5 -translate-y-1/2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10 sm:block"
        >
          <div
            className="h-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-all duration-300 ease-out"
            style={{ width: step === 1 ? '0%' : step === 2 ? '50%' : '100%' }}
          />
        </div>

        <div className="relative z-10 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {(
            [
              { num: 1 as const, label: t.studio.steps.step1 },
              { num: 2 as const, label: t.studio.steps.step2 },
              { num: 3 as const, label: t.studio.steps.step3 },
            ]
          ).map((item) => {
            const active = step === item.num;
            const completed = step > item.num;
            return (
              <button
                key={item.num}
                type="button"
                onClick={() => setStep(item.num)}
                aria-current={active ? 'step' : undefined}
                className={`btn-tactile flex items-center justify-between rounded-xl border p-3.5 text-start ${
                  active
                    ? 'border-violet-500 bg-white text-violet-700 ring-1 ring-violet-500/30  dark:bg-[var(--surface-container-high)] dark:text-white'
                    : completed
                    ? 'border-emerald-500/40 bg-emerald-50/90 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'border-slate-200/80 bg-white/80 text-slate-500 hover:border-slate-300 dark:border-white/10 dark:bg-[#0B111E]/90 dark:text-slate-400'
                }`}
              >
                <span className="text-sm font-bold">{item.label}</span>
                {completed ? (
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white shadow-sm">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                ) : (
                  <span
                    className={`tabular-nums flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                      active
                        ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                        : 'bg-slate-200 text-slate-600 dark:bg-white/10 dark:text-slate-300'
                    }`}
                  >
                    {item.num}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* STEP 1: VISUAL BLUEPRINT STUDIO & MASTER PROMPT */}
      {step === 1 && (
        <div className="space-y-6">
          <div className="glass-surface space-y-4 rounded-2xl border border-violet-500/25 bg-gradient-to-br from-violet-500/[0.08] via-cyan-500/[0.04] to-transparent p-5 dark:border-violet-400/20 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {t.studio.aiGeneration.heading}
                </h2>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {t.studio.aiGeneration.subtitle}
                </p>
              </div>
              {user && (
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  {quotaLoading ? '…' : `${studioQuota.remaining} / ${studioQuota.max} ${t.studio.aiGeneration.remaining}`}
                </span>
              )}
            </div>

            {!user && (
              <div className="flex flex-col gap-3 rounded-xl border border-cyan-500/25 bg-cyan-500/[0.07] p-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs font-medium text-cyan-800 dark:text-cyan-200">
                  {t.studio.aiGeneration.guestNotice}
                </p>
                <button
                  type="button"
                  onClick={() => openAuthModal()}
                  className="btn-tactile inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-cyan-400/30 bg-cyan-500/15 px-3 py-2 text-xs font-bold text-cyan-800 hover:bg-cyan-500/25 dark:text-cyan-200"
                >
                  {t.studio.aiGeneration.signIn}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleGenerateGame}
              disabled={generating || Boolean(user && (quotaLoading || studioQuota.remaining <= 0))}
              className="btn-tactile inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-bold text-[var(--on-accent)] shadow-lg shadow-violet-950/10 transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-55 sm:w-auto"
            >
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>{generating ? t.studio.aiGeneration.generating : t.studio.aiGeneration.generate}</span>
            </button>

            {user && studioQuota.remaining === 0 && (
              <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                {t.studio.aiGeneration.quotaUsed}
              </p>
            )}

            {generating && (
              <div className="grid gap-2 sm:grid-cols-3" role="status" aria-live="polite">
                {t.studio.aiGeneration.steps.map((label, index) => (
                  <div
                    key={label}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-all duration-500 ${
                      index <= generationStep
                        ? 'border-cyan-400/30 bg-cyan-400/10 text-cyan-800 dark:text-cyan-200'
                        : 'border-slate-200/70 bg-white/40 text-slate-500 dark:border-white/10 dark:bg-white/[0.02] dark:text-slate-500'
                    }`}
                  >
                    {index < generationStep ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                    ) : index === generationStep ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                    ) : (
                      <span className="h-4 w-4 shrink-0 rounded-full border border-current/40" />
                    )}
                    <span>{label}</span>
                  </div>
                ))}
              </div>
            )}

            {generationError && (
              <p role="alert" className="rounded-lg border border-rose-500/25 bg-rose-500/[0.07] px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                {getGenerationErrorMessage(generationError)}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Tactile Visual Selector Studio */}
          <div className="glass-surface space-y-6 rounded-2xl border border-slate-200/90 p-5 dark:border-white/10 sm:p-6 lg:col-span-7">
            {/* Genre Visual Selector Cards */}
            <div>
              <label className="mb-2.5 block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                {t.studio.blueprint.genre}
              </label>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {BLUEPRINT_GENRES.map((g) => {
                  const selected = blueprint.genre === g;
                  const meta = GENRE_VISUALS[g] ?? {
                    icon: Gamepad2,
                    tint: 'from-violet-500/15 to-cyan-500/10 text-violet-500',
                  };
                  const GenreIcon = meta.icon;
                  return (
                    <button
                      key={g}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setBlueprint((b) => ({ ...b, genre: g }))}
                      className={`btn-tactile group relative flex flex-col items-start gap-2 rounded-xl border p-3 text-start ${
                        selected
                          ? 'border-violet-500 bg-violet-600/10 ring-1 ring-violet-500/40  dark:bg-violet-500/15'
                          : 'border-slate-200/90 bg-slate-50/80 hover:border-violet-400/50 hover:bg-white dark:border-white/10 dark:bg-[var(--bg-canvas)] dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      {selected && (
                        <span className="absolute top-2 end-2 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)]">
                          <Check className="h-2.5 w-2.5" />
                        </span>
                      )}
                      <div
                        className={`flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br ${meta.tint}`}
                      >
                        <GenreIcon className="h-4 w-4" />
                      </div>
                      <span
                        className={`text-xs font-bold leading-snug ${
                          selected
                            ? 'text-violet-700 dark:text-white'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {t.genres[g] ?? g}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Visual Art Style Selector Cards with Miniature Live CSS Color-Palette Swatch Strips */}
            <div>
              <label className="mb-2.5 block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                {t.studio.blueprint.visualStyle}
              </label>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {BLUEPRINT_STYLES.map((s) => {
                  const selected = blueprint.visualStyle === s;
                  const styleMeta = STYLE_VISUALS[s] ?? STYLE_VISUALS['Neon Cyberpunk'];
                  const StyleIcon = styleMeta.icon;
                  return (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setBlueprint((b) => ({ ...b, visualStyle: s }))}
                      className={`btn-tactile relative flex flex-col gap-2.5 rounded-xl border p-3 text-start ${
                        selected
                          ? 'border-cyan-500 bg-cyan-500/10 ring-1 ring-cyan-500/40 ring-1 ring-[var(--accent)] dark:bg-cyan-500/15'
                          : 'border-slate-200/90 bg-slate-50/80 hover:border-cyan-400/50 hover:bg-white dark:border-white/10 dark:bg-[var(--bg-canvas)] dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      {selected && (
                        <span className="absolute top-2 end-2 flex h-4 w-4 items-center justify-center rounded-full bg-gradient-to-br from-cyan-500 to-violet-600 text-white">
                          <Check className="h-2.5 w-2.5" />
                        </span>
                      )}

                      {/* Live CSS Color Mood Strip */}
                      <div className="flex w-full items-center gap-1.5 pe-5">
                        <div
                          className={`h-2.5 flex-1 overflow-hidden rounded-full border border-black/10 dark:border-white/15 ${
                            styleMeta.blocky ? 'rounded-sm' : 'rounded-full'
                          }`}
                          style={{ background: styleMeta.gradientBar }}
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                          <StyleIcon className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                          <span>{t.styles[s] ?? s}</span>
                        </span>
                        <div className="flex items-center -space-x-1 rtl:space-x-reverse">
                          {styleMeta.swatches.map((hex) => (
                            <span
                              key={hex}
                              className="h-2.5 w-2.5 rounded-full border border-white/60 dark:border-slate-900"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pace & Control Scheme Selects */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  {t.studio.blueprint.difficulty}
                </label>
                <select
                  value={blueprint.difficulty}
                  onChange={(e) => setBlueprint((b) => ({ ...b, difficulty: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/90 px-3 py-2.5 text-sm text-slate-900 transition focus:border-violet-500 focus:outline-none dark:border-white/10 dark:bg-[var(--bg-canvas)] dark:text-white"
                >
                  {BLUEPRINT_DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>
                      {t.blueprintDifficulties[d] ?? d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  {t.studio.blueprint.controls}
                </label>
                <select
                  value={blueprint.controls}
                  onChange={(e) => setBlueprint((b) => ({ ...b, controls: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/90 px-3 py-2.5 text-sm text-slate-900 transition focus:border-violet-500 focus:outline-none dark:border-white/10 dark:bg-[var(--bg-canvas)] dark:text-white"
                >
                  {BLUEPRINT_CONTROLS.map((c) => (
                    <option key={c} value={c}>
                      {t.controlSchemes[c] ?? c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* In-Game Language Toggle */}
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                {t.studio.blueprint.inGameLanguage}
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {(['en', 'ar'] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={blueprint.inGameLanguage === code}
                    onClick={() => setBlueprint((b) => ({ ...b, inGameLanguage: code }))}
                    className={`btn-tactile rounded-xl border px-3 py-2.5 text-xs font-bold ${
                      blueprint.inGameLanguage === code
                        ? 'border-cyan-500 bg-cyan-500/15 text-cyan-700 ring-1 ring-cyan-500/30 dark:text-cyan-300'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 dark:border-white/10 dark:bg-[var(--bg-canvas)] dark:text-slate-300'
                    }`}
                  >
                    {code === 'en' ? t.studio.blueprint.langEn : t.studio.blueprint.langAr}
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Concept + Quick Starters */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  {t.studio.blueprint.customConcept}
                </label>
                <button
                  type="button"
                  onClick={handleInspireMe}
                  className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-violet-500/25 bg-violet-500/12 px-2.5 py-1 text-xs font-bold text-violet-700 hover:bg-violet-500/20 dark:text-violet-300"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  <span>{t.studio.blueprint.inspireMe}</span>
                </button>
              </div>
              <div className="mb-2">
                <p className="mb-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {t.studio.blueprint.quickStartersLabel}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {t.studio.blueprint.quickStarters.map((starter) => (
                    <button
                      key={starter.label}
                      type="button"
                      onClick={() =>
                        setBlueprint((b) => ({
                          ...b,
                          genre: starter.genre,
                          visualStyle: starter.style,
                          customConcept: starter.concept,
                        }))
                      }
                      className="btn-tactile rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-cyan-400 hover:bg-cyan-500/10 dark:border-white/10 dark:bg-[var(--bg-canvas)] dark:text-slate-300"
                    >
                      {starter.label}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={3}
                value={blueprint.customConcept}
                onChange={(e) => setBlueprint((b) => ({ ...b, customConcept: e.target.value }))}
                placeholder={t.studio.blueprint.customConceptPlaceholder}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/90 p-3 text-sm text-slate-900 transition focus:border-violet-500 focus:bg-white focus:outline-none dark:border-white/10 dark:bg-[var(--bg-canvas)] dark:text-white"
              />
            </div>

            {/* Collapsible Troubleshooting Helper */}
            <div className="rounded-xl border border-slate-200/90 bg-slate-50/80 dark:border-white/10 dark:bg-[var(--bg-canvas)]">
              <button
                type="button"
                onClick={() => setTroubleshootOpen((o) => !o)}
                className="flex w-full items-center justify-between px-4 py-3 text-start text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                <span className="inline-flex items-center gap-2">
                  <Lightbulb className="h-4 w-4 text-amber-400" />
                  {t.studio.troubleshoot.heading}
                </span>
                {troubleshootOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
              {troubleshootOpen && (
                <div className="space-y-2 border-t border-slate-200/80 p-4 dark:border-white/10">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.studio.troubleshoot.subtitle}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyFix(TROUBLESHOOT_PROMPTS.blankScreen)}
                      className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-violet-500 dark:border-white/10 dark:bg-[var(--surface-container)] dark:text-slate-200"
                    >
                      <Copy className="h-3 w-3" />
                      {t.studio.troubleshoot.fixBlank}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyFix(TROUBLESHOOT_PROMPTS.mobileControls)}
                      className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-violet-500 dark:border-white/10 dark:bg-[var(--surface-container)] dark:text-slate-200"
                    >
                      <Copy className="h-3 w-3" />
                      {t.studio.troubleshoot.fixMobile}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyFix(TROUBLESHOOT_PROMPTS.upgradeGraphics)}
                      className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-violet-500 dark:border-white/10 dark:bg-[var(--surface-container)] dark:text-slate-200"
                    >
                      <Copy className="h-3 w-3" />
                      {t.studio.troubleshoot.fixGraphics}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Developer-Console Live Master Prompt Output */}
          <details
            open={manualModeOpen}
            onToggle={(event) => setManualModeOpen(event.currentTarget.open)}
            className="lg:col-span-5"
          >
            <summary className="btn-tactile flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-white/80 p-4 text-start dark:border-white/10 dark:bg-[var(--surface-container)] [&::-webkit-details-marker]:hidden">
              <span>
                <span className="block text-sm font-bold text-slate-900 dark:text-white">
                  {t.studio.aiGeneration.manualMode}
                </span>
                <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                  {t.studio.aiGeneration.manualDescription}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                {user && studioQuota.remaining === 0 && (
                  <span className="hidden rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-1 text-[10px] font-bold text-amber-700 dark:text-amber-300 sm:inline">
                    {t.studio.aiGeneration.manualRecommended}
                  </span>
                )}
                {manualModeOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </span>
            </summary>
            <div className="glass-surface mt-3 flex flex-col justify-between space-y-5 rounded-2xl border border-slate-200/90 p-5 dark:border-white/10 sm:p-6">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {t.studio.prompt.heading}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-md border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-700 dark:text-cyan-300">
                  <Terminal className="h-3 w-3" />
                  SPEC v1
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {t.studio.prompt.subtext}
              </p>

              {/* Developer Console Terminal Frame */}
              <div className="mt-4 overflow-hidden rounded-xl border border-slate-300/80 bg-[#060A12] shadow-inner dark:border-white/15">
                <div className="flex items-center justify-between border-b border-white/10 bg-[#0B1220] px-3.5 py-2">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                    <span className="ms-2 font-mono text-[11px] font-semibold text-slate-400">
                      master-prompt.txt
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyPromptAndOpen(false)}
                    className={`btn-tactile inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[11px] font-bold ${
                      promptCopied
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {promptCopied ? (
                      <>
                        <Check className="h-3 w-3" />
                        <span>{t.studio.prompt.copiedBtn}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>{t.studio.prompt.copyOnly}</span>
                      </>
                    )}
                  </button>
                </div>

                <pre
                  dir="ltr"
                  className="studio-prompt-scrollbar max-h-[410px] overflow-y-auto whitespace-pre-wrap p-4 text-start font-mono text-xs leading-relaxed text-cyan-200/95"
                >
                  {masterPrompt}
                </pre>
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => handleCopyPromptAndOpen(true)}
                className="btn-tactile flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-semibold text-[var(--on-accent)] hover:bg-[var(--accent-hover)]"
              >
                <ExternalLink className="h-4 w-4" />
                <span>{t.studio.prompt.copyAndOpen}</span>
              </button>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => handleCopyPromptAndOpen(false)}
                  className={`btn-tactile inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold ${
                    promptCopied
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200'
                  }`}
                >
                  {promptCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{promptCopied ? t.studio.prompt.copiedBtn : t.studio.prompt.copyOnly}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="btn-tactile inline-flex items-center justify-center gap-2 rounded-xl border border-violet-500/40 bg-violet-500/10 px-4 py-2.5 text-xs font-bold text-violet-700 hover:bg-violet-500/20 dark:text-violet-300"
                >
                  <span>{t.studio.prompt.nextStep}</span>
                  <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                </button>
              </div>
            </div>
            </div>
          </details>
        </div>
        </div>
      )}

      {/* STEP 2: PASTE, SANITIZE & SANDBOX PREVIEW */}
      {step === 2 && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Code Paste & Validation */}
            <div className="glass-surface space-y-4 rounded-2xl border border-slate-200/90 p-5 dark:border-white/10 lg:col-span-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-sm font-bold text-slate-800 dark:text-white">
                  {t.studio.sandbox.pasteLabel}
                </label>
                <button
                  type="button"
                  onClick={handlePasteFromClipboard}
                  className="btn-tactile inline-flex items-center gap-1.5 rounded-xl bg-cyan-500/15 px-3 py-1.5 text-xs font-bold text-cyan-700 hover:bg-cyan-500/25 dark:text-cyan-300"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  <span>{t.studio.sandbox.pasteBtn}</span>
                </button>
              </div>

              <textarea
                dir="ltr"
                rows={14}
                value={rawHtml}
                onChange={(e) => setRawHtml(e.target.value)}
                placeholder={t.studio.sandbox.placeholder}
                className="w-full rounded-xl border border-slate-300/80 bg-[#060A12] p-3 font-mono text-xs text-slate-100 focus:border-cyan-500 focus:outline-none dark:border-white/15"
              />

              {/* Tabular-Nums Byte Meter & Color-Shifting Progress Bar */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="tabular-nums font-semibold text-slate-600 dark:text-slate-300">
                    {t.studio.sandbox.sizeLabel}: <strong className="text-slate-900 dark:text-white">{sizeKb} KB</strong> / 500 KB
                  </span>
                  {!rawHtml.trim() ? (
                    <span className="rounded-full bg-slate-200 px-2.5 py-0.5 font-bold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                      {t.studio.sandbox.emptyBadge}
                    </span>
                  ) : sanitizeResult.ok ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 font-bold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {t.studio.sandbox.validBadge}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-0.5 font-bold text-rose-600 dark:text-rose-300">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      {t.studio.sandbox.invalidBadge}
                    </span>
                  )}
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r transition-all duration-300 ease-out ${meterGradient}`}
                    style={{ width: `${sizePct}%` }}
                  />
                </div>
              </div>

              {rawHtml.trim() && sanitizeResult.errors.length > 0 && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
                  <p className="font-bold">{t.studio.sandbox.errorsHeading}</p>
                  <ul className="mt-1 list-disc space-y-0.5 ps-4">
                    {sanitizeResult.errors.map((err) => (
                      <li key={err}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {rawHtml.trim() && sanitizeResult.warnings.length > 0 && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
                  <p className="flex items-center gap-1 font-bold">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {t.studio.sandbox.warningsHeading}
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 ps-4">
                    {sanitizeResult.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Live Sandbox Preview */}
            <div className="space-y-4 lg:col-span-7">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {t.studio.sandbox.livePreview}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.studio.sandbox.previewHint}
                </p>
              </div>

              <SandboxedGamePlayer
                htmlCode={rawHtml}
                title={title || blueprint.genre}
                genre={blueprint.genre}
                onCaptureCover={(uri) => {
                  setCoverImage(uri);
                  setCustomCoverFile(null);
                  setCoverCompression(null);
                  setHasCustomCover(true);
                }}
                heightClass="h-[430px]"
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!sanitizeResult.ok}
                  onClick={handleDownloadHtml}
                  className="btn-tactile inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:border-cyan-400 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  {t.studio.aiGeneration.downloadHtml}
                </button>
                <button
                  type="button"
                  disabled={!sanitizeResult.ok}
                  onClick={() => setStep(3)}
                  className="btn-tactile inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-bold text-[var(--on-accent)] hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {t.studio.aiGeneration.publishCommunity}
                </button>
              </div>

              {/* Cover Upload, Auto-Cover & Presets */}
              <div className="glass-surface space-y-3 rounded-2xl border border-slate-200/90 p-4 dark:border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      {t.studio.sandbox.coverHeading}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t.studio.sandbox.coverHint}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => coverInputRef.current?.click()}
                      className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-violet-500/35 bg-violet-500/10 px-2.5 py-1.5 text-[11px] font-bold text-violet-700 hover:bg-violet-500/20 dark:text-violet-300"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>
                        {hasCustomCover
                          ? t.studio.sandbox.coverChangeBtn
                          : t.studio.sandbox.coverUploadTitle}
                      </span>
                    </button>
                    {!hasCustomCover ? (
                      <button
                        type="button"
                        onClick={() => setCoverVariation((v) => v + 1)}
                        className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 py-1.5 text-[11px] font-bold text-cyan-700 hover:bg-cyan-500/20 dark:text-cyan-300"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>{t.studio.sandbox.coverRegenerateBtn}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={clearCustomCover}
                        className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-500/20 dark:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t.studio.sandbox.coverRemoveBtn}</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
                  {COVER_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setCoverImage(preset.dataUri);
                        setCustomCoverFile(null);
                        setCoverCompression(null);
                        setHasCustomCover(true);
                      }}
                      className={`btn-tactile overflow-hidden rounded-xl border-2 ${
                        hasCustomCover && coverImage === preset.dataUri
                          ? 'border-cyan-400 ring-2 ring-cyan-400/30 ring-1 ring-[var(--accent)]'
                          : 'border-transparent opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img src={preset.dataUri} alt={preset.labelEn} className="aspect-video w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-[var(--surface-container)] dark:text-slate-200"
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
              <span>{t.studio.sandbox.backStep1}</span>
            </button>
            <button
              type="button"
              disabled={!sanitizeResult.ok}
              onClick={() => setStep(3)}
              className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--on-accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              <span>{t.studio.aiGeneration.publishCommunity}</span>
              <ArrowRight className="h-4 w-4 rtl:rotate-180" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: METADATA & PUBLISH */}
      {step === 3 && (
        <form
          onSubmit={handlePublishOrSave}
          className="glass-surface grid grid-cols-1 gap-6 rounded-2xl border border-slate-200/90 p-6 dark:border-white/10 lg:grid-cols-12"
        >
          <div className="space-y-4 lg:col-span-7">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                {t.studio.publish.gameTitle} *
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t.studio.publish.gameTitlePlaceholder}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/90 px-4 py-2.5 text-sm text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/10 dark:bg-[var(--bg-canvas)] dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                {t.studio.publish.description}
              </label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t.studio.publish.descriptionPlaceholder}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/90 p-3 text-sm text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/10 dark:bg-[var(--bg-canvas)] dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                {t.studio.publish.tags}
              </label>
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={handleTagKeyDown}
                onBlur={() => {
                  if (tagInput.trim()) {
                    addTag(tagInput);
                    setTagInput('');
                  }
                }}
                placeholder={t.studio.publish.tagsPlaceholder}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/90 px-4 py-2 text-sm text-slate-900 focus:border-violet-500 focus:outline-none dark:border-white/10 dark:bg-[var(--bg-canvas)] dark:text-white"
              />
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-semibold text-slate-400">
                  {t.studio.publish.suggestedTagsLabel}
                </span>
                {t.studio.publish.suggestedTags.map((sugTag) => (
                  <button
                    key={sugTag}
                    type="button"
                    onClick={() => addTag(sugTag)}
                    className="btn-tactile rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:border-violet-400 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300"
                  >
                    + {sugTag}
                  </button>
                ))}
              </div>
              {tags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-3 py-1 text-xs font-semibold text-violet-700 dark:text-violet-300"
                    >
                      #{tag}
                      <button
                        type="button"
                        onClick={() => setTags((prev) => prev.filter((item) => item !== tag))}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {!user && (
              <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/10 p-3 text-xs font-medium text-cyan-800 dark:text-cyan-200">
                {t.studio.publish.authNotice}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
              >
                <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
                <span>{t.studio.publish.backStep2}</span>
              </button>

              <button
                type="submit"
                disabled={publishing}
                className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-6 py-3 text-sm font-semibold text-[var(--on-accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60"
              >
                {publishing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>
                      {uploadingCover ? t.studio.publish.uploadingCover : t.studio.publish.publishing}
                    </span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>
                      {isEditMode ? t.studio.publish.updateBtn : t.studio.publish.publishBtn}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="space-y-3 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                {t.studio.publish.coverPreview}
              </p>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  hasCustomCover
                    ? 'border border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'border border-cyan-500/30 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300'
                }`}
              >
                {hasCustomCover ? t.studio.sandbox.coverCustomBadge : t.studio.sandbox.coverAutoBadge}
              </span>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 shadow-lg dark:border-white/10">
              <img src={effectiveCover} alt="Cover" className="aspect-video w-full object-cover" />
            </div>

            {/* Drag-and-Drop / Click Custom Cover Uploader */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => coverInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  coverInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                handleCoverFileSelect(e.dataTransfer.files?.[0]);
              }}
              className={`cursor-pointer rounded-xl border-2 border-dashed p-3.5 text-center transition ${
                dragActive
                  ? 'border-cyan-400 bg-cyan-500/10'
                  : 'border-slate-300/90 bg-slate-50/70 hover:border-violet-500/60 dark:border-white/15 dark:bg-white/[0.02] dark:hover:border-violet-400/50'
              }`}
            >
              <div className="mx-auto mb-1.5 flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/15 text-violet-600 dark:text-violet-300">
                <ImagePlus className="h-4 w-4" />
              </div>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                {hasCustomCover ? t.studio.sandbox.coverChangeBtn : t.studio.sandbox.coverUploadTitle}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {t.studio.sandbox.coverUploadSubtitle}
              </p>
              {coverCompression && (
                <p className="mt-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                  Compressed: {(coverCompression.originalSize / 1024 / 1024).toFixed(2)} MB →{' '}
                  {(coverCompression.compressedSize / 1024).toFixed(0)} KB (
                  -{coverCompression.savingsPercent.toFixed(0)}%)
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {hasCustomCover ? (
                <button
                  type="button"
                  onClick={clearCustomCover}
                  className="btn-tactile inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-500/20 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t.studio.sandbox.coverRemoveBtn}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setCoverVariation((v) => v + 1)}
                  className="btn-tactile inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs font-bold text-cyan-700 hover:bg-cyan-500/20 dark:text-cyan-300"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{t.studio.sandbox.coverRegenerateBtn}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setCoverImage(
                    generateSmartGameCover({
                      title: title || 'MY AI GAME',
                      description,
                      genre: blueprint.genre,
                      tags,
                      htmlCode: rawHtml,
                      variationSeed: coverVariation + 1,
                    })
                  );
                  setCustomCoverFile(null);
                  setCoverCompression(null);
                  setHasCustomCover(true);
                }}
                className="btn-tactile inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:border-violet-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
              >
                <Sparkles className="h-3.5 w-3.5 text-violet-500" />
                <span>{t.player.captureCover}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      <input
        ref={coverInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => handleCoverFileSelect(e.target.files?.[0])}
      />
    </div>
  );
};
