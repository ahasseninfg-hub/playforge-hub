import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, CheckCircle2, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { listMyGameSubmissions } from '../services/gameSubmissionService';
import { submitFeaturedPromotionRequest } from '../services/featuredPromotionRequestService';
import type { GameSubmission } from '../types';
import {
  getFeaturedPromotionPrefill,
  validateFeaturedPromotionRequest,
  type FeaturedPromotionContactChannel,
  type FeaturedPromotionDuration,
  type FeaturedPromotionField,
  type FeaturedPromotionRequestInput,
  type FeaturedPromotionRequestType,
  type FeaturedPromotionValidationErrors,
} from '../utils/featuredPromotionRequests';
import { isSafeFeaturedGameRoute } from '../utils/featuredDeveloperGames';

const EMPTY_INPUT: FeaturedPromotionRequestInput = {
  gameTitle: '',
  gameUrl: '',
  requestType: 'cross_promo',
  durationDays: 7,
  budgetOffer: '',
  contactChannel: 'email',
  contactValue: '',
  notes: '',
  language: 'en',
  submissionId: null,
};

function fieldError(copy: ReturnType<typeof useLanguage>['t']['promote'], field: FeaturedPromotionField, code: string): string {
  if (field === 'gameTitle' && code === 'length') return copy.errors.titleLength;
  if (field === 'gameUrl' && code === 'url') return copy.errors.url;
  if (field === 'contactValue' && code === 'email') return copy.errors.email;
  if (field === 'contactValue' && code === 'length') return copy.errors.contactLength;
  if (field === 'budgetOffer' && code === 'length') return copy.errors.budgetLength;
  if (field === 'notes' && code === 'length') return copy.errors.notesLength;
  if (code === 'option') return copy.errors.option;
  return copy.errors.required;
}

export const PromoteGameForm: React.FC<{ onClose?: () => void }> = ({ onClose }) => {
  const { lang, t } = useLanguage();
  const { user, openAuthModal } = useAuth();
  const location = useLocation();
  const copy = t.promote;
  const dialogRef = useRef<HTMLDivElement>(null);
  const honeypotRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);
  const lastSubmittedAt = useRef(0);
  const [values, setValues] = useState<FeaturedPromotionRequestInput>(() => ({
    ...EMPTY_INPUT,
    language: lang,
    ...getFeaturedPromotionPrefill(location.search),
  }));
  const [myGames, setMyGames] = useState<GameSubmission[]>([]);
  const [hasPendingGame, setHasPendingGame] = useState(false);
  const [loadingGames, setLoadingGames] = useState(false);
  const [errors, setErrors] = useState<FeaturedPromotionValidationErrors>({});
  const [formMessage, setFormMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    const prefill = getFeaturedPromotionPrefill(location.search);
    setValues((current) => ({ ...current, ...prefill }));
  }, [location.search]);

  useEffect(() => {
    setValues((current) => ({ ...current, language: lang }));
  }, [lang]);

  useEffect(() => {
    if (!user) {
      setMyGames([]);
      setHasPendingGame(false);
      return;
    }
    let active = true;
    setLoadingGames(true);
    void listMyGameSubmissions(user.id)
      .then((games) => {
        if (active) {
          const eligible = games.filter((game) => game.status === 'approved' && isSafeFeaturedGameRoute(game.published_route));
          setMyGames(eligible);
          setHasPendingGame(games.some((game) => game.status === 'pending'));
          setValues((current) => {
            if (!current.submissionId) return current;
            const selected = eligible.find((game) => game.id === current.submissionId);
            return selected && isSafeFeaturedGameRoute(selected.published_route)
              ? { ...current, submissionId: selected.id, gameTitle: selected.title, gameUrl: new URL(selected.published_route, 'https://www.playforgehub.me').href }
              : { ...current, submissionId: null };
          });
        }
      })
      .catch(() => { if (active) { setMyGames([]); setHasPendingGame(false); } })
      .finally(() => { if (active) setLoadingGames(false); });
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    if (!onClose) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose, submitting]);

  const setField = <K extends keyof FeaturedPromotionRequestInput>(key: K, value: FeaturedPromotionRequestInput[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setFormMessage('');
  };

  const selectGame = (submissionId: string) => {
    if (!submissionId) {
      setValues((current) => ({ ...current, submissionId: null }));
      return;
    }
    const game = myGames.find((entry) => entry.id === submissionId);
    if (!game || !isSafeFeaturedGameRoute(game.published_route)) return;
    setValues((current) => ({
      ...current,
      submissionId: game.id,
      gameTitle: game.title,
      gameUrl: new URL(game.published_route!, 'https://www.playforgehub.me').href,
    }));
    setErrors((current) => ({ ...current, gameTitle: undefined, gameUrl: undefined, submissionId: undefined }));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormMessage('');
    if (submittingRef.current) return;
    if (Date.now() - lastSubmittedAt.current < 10_000) {
      setFormMessage(copy.cooldown);
      return;
    }
    if (honeypotRef.current?.value) {
      setSubmitted(true);
      return;
    }
    if (!user) {
      setFormMessage(copy.guestGateMessage);
      return;
    }
    if (loadingGames) {
      setFormMessage(copy.loadingGames);
      return;
    }
    if (myGames.length === 0) {
      setFormMessage(hasPendingGame ? copy.pendingGameMessage : copy.noEligibleGameMessage);
      return;
    }
    if (!values.submissionId || !myGames.some((game) => game.id === values.submissionId)) {
      setFormMessage(copy.eligibleGameRequired);
      return;
    }
    const nextErrors = validateFeaturedPromotionRequest(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setFormMessage(copy.validationTitle);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      await submitFeaturedPromotionRequest(values);
      lastSubmittedAt.current = Date.now();
      setSubmitted(true);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message.includes('DUPLICATE_REQUEST')) setFormMessage(copy.duplicate);
      else if (message.includes('SUBMISSION_NOT_OWNED_OR_APPROVED') || message.includes('SUBMISSION_GAME_DETAILS_MISMATCH')) setFormMessage(copy.submissionOwnership);
      else setFormMessage(copy.submitFailed);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const inputClass = (field: FeaturedPromotionField) => `min-h-11 w-full rounded-xl border bg-black/20 px-3 text-base text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none sm:text-sm ${errors[field] ? 'border-rose-400/70' : 'border-white/10'}`;
  const errorFor = (field: FeaturedPromotionField) => errors[field] ? (
    <span role="alert" className="mt-1 block text-xs text-rose-300">{fieldError(copy, field, errors[field]!)}</span>
  ) : null;
  const gateMessage = !user
    ? copy.guestGateMessage
    : loadingGames
      ? null
      : myGames.length === 0
        ? hasPendingGame ? copy.pendingGameMessage : copy.noEligibleGameMessage
        : !values.submissionId || !myGames.some((game) => game.id === values.submissionId)
          ? copy.eligibleGameRequired
          : null;

  const form = submitted ? (
    <div className="space-y-3 rounded-2xl border border-emerald-400/20 bg-emerald-500/[0.06] p-5 text-center" role="status" aria-live="polite">
      <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-300" />
      <h3 className="font-display text-lg font-extrabold text-white">{copy.successTitle}</h3>
      <p className="text-sm leading-6 text-slate-300">{copy.successMessage}</p>
      {onClose && <button type="button" onClick={onClose} className="mt-2 min-h-11 rounded-xl bg-violet-600 px-5 text-sm font-bold text-white hover:bg-violet-500">{copy.cancel}</button>}
    </div>
  ) : (
    <form onSubmit={(event) => void handleSubmit(event)} noValidate className="space-y-4">
      <p className="rounded-xl border border-violet-400/15 bg-violet-500/[0.06] p-3 text-xs leading-5 text-slate-300">{copy.valueSummary}</p>

      {gateMessage && <div role="status" className="space-y-2 rounded-xl border border-amber-400/20 bg-amber-500/[0.06] p-3 text-xs leading-5 text-amber-100">
        <p>{gateMessage}</p>
        <div className="flex flex-wrap items-center gap-3">
          {!user && <button type="button" onClick={() => openAuthModal()} className="min-h-11 rounded-lg border border-amber-300/20 px-3 font-bold hover:bg-amber-400/10">{copy.signIn}</button>}
          <Link to="/submit-game" className="inline-flex min-h-11 items-center rounded-lg px-2 font-bold text-violet-200 underline decoration-violet-400/40 underline-offset-2 hover:text-violet-100">{copy.submitGameLink}</Link>
        </div>
      </div>}

      {user && <label className="block space-y-1.5 text-xs font-bold text-slate-300">
        <span>{copy.signedInGames}</span>
        <select value={values.submissionId ?? ''} disabled={loadingGames} onChange={(event) => selectGame(event.target.value)} className={inputClass('submissionId')}>
          <option value="">{loadingGames ? copy.loadingGames : copy.chooseGame}</option>
          {myGames.map((game) => <option key={game.id} value={game.id}>{game.title}</option>)}
        </select>
      </label>}

      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <label className="block min-w-0 text-xs font-bold text-slate-300">
          <span>{copy.gameTitle}</span>
          <input required readOnly={Boolean(values.submissionId)} maxLength={120} value={values.gameTitle} onChange={(event) => setField('gameTitle', event.target.value)} className={`mt-1.5 ${inputClass('gameTitle')}`} aria-invalid={Boolean(errors.gameTitle)} />
          {errorFor('gameTitle')}
        </label>
        <label className="block min-w-0 text-xs font-bold text-slate-300">
          <span>{copy.gameUrl}</span>
          <input required readOnly={Boolean(values.submissionId)} type="url" maxLength={500} dir="ltr" value={values.gameUrl} placeholder={copy.gameUrlPlaceholder} onChange={(event) => setField('gameUrl', event.target.value)} className={`mt-1.5 text-start ${inputClass('gameUrl')}`} aria-invalid={Boolean(errors.gameUrl)} />
          {errorFor('gameUrl')}
        </label>
      </div>

      <fieldset aria-describedby="promote-request-type-description" className="space-y-2">
        <legend className="text-xs font-bold text-slate-300">{copy.requestType}</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(['sponsored', 'cross_promo', 'community_feature'] as FeaturedPromotionRequestType[]).map((type) => (
            <button key={type} type="button" aria-pressed={values.requestType === type} onClick={() => setField('requestType', type)} className={`min-h-11 rounded-xl border px-3 text-xs font-bold transition ${values.requestType === type ? 'border-violet-400/50 bg-violet-500/15 text-violet-100' : 'border-white/10 bg-white/[0.02] text-slate-300 hover:border-violet-400/30'}`}>{copy.requestTypes[type]}</button>
          ))}
        </div>
        <p id="promote-request-type-description" className="min-h-[2.25rem] text-xs leading-relaxed text-slate-400">{copy.requestTypeDescriptions[values.requestType]}</p>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-xs font-bold text-slate-300">{copy.duration}</legend>
        <div className="grid grid-cols-3 gap-2">
          {([7, 14, 30] as FeaturedPromotionDuration[]).map((days) => (
            <button key={days} type="button" aria-pressed={values.durationDays === days} onClick={() => setField('durationDays', days)} className={`min-h-11 rounded-xl border text-sm font-bold tabular-nums transition ${values.durationDays === days ? 'border-violet-400/50 bg-violet-500/15 text-violet-100' : 'border-white/10 bg-white/[0.02] text-slate-300 hover:border-violet-400/30'}`}>{days === 7 ? copy.sevenDays : copy.days.replace('{days}', String(days))}</button>
          ))}
        </div>
      </fieldset>

      <label className="block text-xs font-bold text-slate-300">
        <span>{copy.budgetOffer}</span>
        <input maxLength={120} value={values.budgetOffer} onChange={(event) => setField('budgetOffer', event.target.value)} placeholder={copy.budgetPlaceholder} className={`mt-1.5 ${inputClass('budgetOffer')}`} aria-invalid={Boolean(errors.budgetOffer)} />
        {errorFor('budgetOffer')}
      </label>

      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <label className="block min-w-0 text-xs font-bold text-slate-300">
          <span>{copy.contactChannel}</span>
          <select value={values.contactChannel} onChange={(event) => {
            const channel = event.target.value as FeaturedPromotionContactChannel;
            setField('contactChannel', channel);
          }} className={`mt-1.5 ${inputClass('contactChannel')}`}>
            {(['email', 'discord', 'telegram'] as FeaturedPromotionContactChannel[]).map((channel) => <option key={channel} value={channel}>{copy.contactChannels[channel]}</option>)}
          </select>
        </label>
        <label className="block min-w-0 text-xs font-bold text-slate-300">
          <span>{copy.contactValue}</span>
          <input required maxLength={160} dir={values.contactChannel === 'email' ? 'ltr' : 'auto'} value={values.contactValue} onChange={(event) => setField('contactValue', event.target.value)} placeholder={copy.contactPlaceholders[values.contactChannel]} className={`mt-1.5 ${inputClass('contactValue')}`} aria-invalid={Boolean(errors.contactValue)} />
          {errorFor('contactValue')}
        </label>
      </div>

      <label className="block text-xs font-bold text-slate-300">
        <span>{copy.notes}</span>
        <textarea maxLength={500} rows={3} value={values.notes} onChange={(event) => setField('notes', event.target.value)} placeholder={copy.notesPlaceholder} className={`mt-1.5 min-h-24 w-full resize-y rounded-xl border bg-black/20 px-3 py-2.5 text-base text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none sm:text-sm ${errors.notes ? 'border-rose-400/70' : 'border-white/10'}`} aria-invalid={Boolean(errors.notes)} />
        <span className="mt-1 block text-end text-[10px] text-slate-500">{copy.characterCount.replace('{count}', String(values.notes.length))}</span>
        {errorFor('notes')}
      </label>

      <div aria-hidden="true" className="absolute h-px w-px overflow-hidden opacity-0">
        <label>{copy.honeypot}<input ref={honeypotRef} type="text" name="website" autoComplete="off" tabIndex={-1} /></label>
      </div>
      {formMessage && formMessage !== gateMessage && <p role="alert" className="rounded-lg border border-amber-400/20 bg-amber-500/[0.06] px-3 py-2 text-sm text-amber-200">{formMessage}</p>}
      <div className="flex flex-wrap justify-end gap-2 border-t border-white/10 pt-3">
        {onClose && <button type="button" disabled={submitting} onClick={onClose} className="min-h-11 rounded-xl border border-white/10 px-4 text-sm font-bold text-slate-300 hover:bg-white/5 disabled:opacity-50">{copy.cancel}</button>}
        <button type="submit" disabled={submitting} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-purple-600 px-5 text-sm font-bold text-white shadow-lg shadow-violet-950/30 transition hover:-translate-y-0.5 hover:from-violet-500 hover:to-purple-500 disabled:cursor-wait disabled:opacity-60">
          {submitting ? copy.submitting : copy.submit}<ArrowUpRight className="h-4 w-4" />
        </button>
      </div>
    </form>
  );

  if (onClose) {
    return (
      <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget && !submitting) onClose(); }}>
        <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="promote-game-title" tabIndex={-1} className="flex max-h-[92dvh] w-full min-w-0 max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#11101b] shadow-2xl">
          <header className="flex shrink-0 items-start justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <h2 id="promote-game-title" className="font-display text-lg font-extrabold text-white">{copy.title}</h2>
              <p className="mt-1 text-xs leading-5 text-slate-400">{copy.subtitle}</p>
            </div>
            <button type="button" aria-label={copy.cancel} onClick={onClose} disabled={submitting} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 disabled:opacity-50"><X className="h-5 w-5" /></button>
          </header>
          <div className="min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">{form}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-w-0 rounded-2xl border border-white/10 bg-gradient-to-br from-slate-950 via-[#100d20] to-slate-950 p-4 shadow-xl sm:p-6">
      <header className="mb-5">
        <h1 className="font-display text-2xl font-extrabold text-white">{copy.title}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-300">{copy.subtitle}</p>
      </header>
      {form}
    </div>
  );
};