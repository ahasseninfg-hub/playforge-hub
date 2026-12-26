import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Clock3, ImagePlus, Search, Sparkles, Star, Trash2, X } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import {
  listApprovedFeaturedDeveloperGameCandidates,
  listFeaturedDeveloperGameSlotsForAdmin,
  removeFeaturedDeveloperGameSlot,
  saveFeaturedDeveloperGameSlot,
} from '../../services/featuredDeveloperGamesService';
import {
  calculateFeaturedExpiry,
  filterFeaturedGameCandidates,
  getFeaturedDurationLabel,
  isFeaturedSlotActive,
  type FeaturedDeveloperGameAdminSlot,
  type FeaturedDeveloperGameCandidate,
  type FeaturedDurationChoice,
} from '../../utils/featuredDeveloperGames';

const SLOT_NUMBERS = [1, 2, 3, 4, 5];

type SlotModalState = { slotNumber: number; mode: 'pick' | 'duration' };

function emptySlot(slotNumber: number): FeaturedDeveloperGameAdminSlot {
  return {
    slot_number: slotNumber,
    submission_id: null,
    title: null,
    description: null,
    developer_name: null,
    genre: null,
    platform: null,
    cover_image_url: null,
    published_route: null,
    starts_at: null,
    expires_at: null,
  };
}

function allFiveSlots(rows: FeaturedDeveloperGameAdminSlot[]): FeaturedDeveloperGameAdminSlot[] {
  return SLOT_NUMBERS.map((slotNumber) => rows.find((row) => row.slot_number === slotNumber) ?? emptySlot(slotNumber));
}

export const FeaturedDeveloperGamesAdminPanel: React.FC<{ userId: string | null }> = ({ userId }) => {
  const { lang, t } = useLanguage();
  const { showToast } = useToast();
  const isArabic = lang === 'ar';
  const copy = t.adminFeaturedGames;
  const [slots, setSlots] = useState<FeaturedDeveloperGameAdminSlot[]>(() => allFiveSlots([]));
  const [candidates, setCandidates] = useState<FeaturedDeveloperGameCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingSlot, setSavingSlot] = useState<number | null>(null);
  const [modal, setModal] = useState<SlotModalState | null>(null);
  const [search, setSearch] = useState('');
  const [selectedSubmissionId, setSelectedSubmissionId] = useState('');
  const [durationChoice, setDurationChoice] = useState<FeaturedDurationChoice>('7-days');
  const [customDays, setCustomDays] = useState('7');
  const [customDate, setCustomDate] = useState('');

  const refresh = async () => {
    const [slotRows, gameRows] = await Promise.all([
      listFeaturedDeveloperGameSlotsForAdmin(),
      listApprovedFeaturedDeveloperGameCandidates(),
    ]);
    setSlots(allFiveSlots(slotRows));
    setCandidates(gameRows);
  };

  useEffect(() => {
    let active = true;
    Promise.all([listFeaturedDeveloperGameSlotsForAdmin(), listApprovedFeaturedDeveloperGameCandidates()])
      .then(([slotRows, gameRows]) => {
        if (!active) return;
        setSlots(allFiveSlots(slotRows));
        setCandidates(gameRows);
      })
      .catch(() => {
        if (active) showToast(copy.saveFailed, 'error');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [copy.saveFailed, showToast]);

  const filteredCandidates = useMemo(() => filterFeaturedGameCandidates(candidates, search), [candidates, search]);
  const activeCount = slots.filter((slot) => slot.submission_id && slot.title && slot.starts_at && isFeaturedSlotActive(slot as { starts_at: string; expires_at: string | null })).length;
  const expiry = calculateFeaturedExpiry(durationChoice, new Date(), customDays, customDate);
  const currentSlot = modal ? slots.find((slot) => slot.slot_number === modal.slotNumber) ?? emptySlot(modal.slotNumber) : null;
  const selectedCandidate = candidates.find((candidate) => candidate.submission_id === selectedSubmissionId) ?? null;
  const previewDate = expiry.expiresAt
    ? new Intl.DateTimeFormat(isArabic ? 'ar' : 'en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(expiry.expiresAt))
    : null;

  const interpolateSlot = (message: string, slotNumber: number) => message.replace('{slot}', new Intl.NumberFormat(isArabic ? 'ar' : 'en-US').format(slotNumber));

  const openModal = (slot: FeaturedDeveloperGameAdminSlot, mode: SlotModalState['mode']) => {
    setSearch('');
    setSelectedSubmissionId(slot.submission_id ?? '');
    if (mode === 'duration' && slot.expires_at) {
      setDurationChoice('custom-date');
      setCustomDate(slot.expires_at.slice(0, 10));
    } else if (mode === 'duration' && slot.submission_id) {
      setDurationChoice('never');
      setCustomDate('');
    } else {
      setDurationChoice('7-days');
      setCustomDate('');
    }
    setCustomDays('7');
    setModal({ slotNumber: slot.slot_number, mode });
  };

  const handleSave = async () => {
    if (!modal || !userId || !expiry.valid) return;
    const submissionId = modal.mode === 'duration' ? currentSlot?.submission_id : selectedSubmissionId;
    if (!submissionId) return;
    setSavingSlot(modal.slotNumber);
    try {
      await saveFeaturedDeveloperGameSlot({
        slotNumber: modal.slotNumber,
        submissionId,
        expiresAt: expiry.expiresAt,
        userId,
      });
      await refresh();
      showToast(copy.saveSuccess, 'success');
      setModal(null);
    } catch (error) {
      showToast(`${copy.saveFailed}${error instanceof Error ? ` ${error.message}` : ''}`, 'error');
    } finally {
      setSavingSlot(null);
    }
  };

  const handleRemove = async (slot: FeaturedDeveloperGameAdminSlot) => {
    setSavingSlot(slot.slot_number);
    try {
      await removeFeaturedDeveloperGameSlot(slot.slot_number);
      setSlots((current) => current.map((entry) => entry.slot_number === slot.slot_number ? emptySlot(slot.slot_number) : entry));
      showToast(copy.removeSuccess, 'success');
    } catch (error) {
      showToast(`${copy.removeFailed}${error instanceof Error ? ` ${error.message}` : ''}`, 'error');
    } finally {
      setSavingSlot(null);
    }
  };

  const openModalTitle = modal && currentSlot
    ? modal.mode === 'duration'
      ? interpolateSlot(copy.durationTitle, modal.slotNumber)
      : interpolateSlot(currentSlot.submission_id ? copy.changeTitle : copy.addTitle, modal.slotNumber)
    : '';

  return (
    <section className="min-w-0 space-y-5">
      <header className="flex min-w-0 flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-xl font-extrabold text-[var(--text-primary)]">{copy.title}</h2>
          <p className="mt-1 max-w-2xl text-sm text-[var(--text-secondary)]">{copy.subtitle}</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-300">
          <Sparkles className="h-3.5 w-3.5" />
          <span dir="ltr" className="tabular-nums">{new Intl.NumberFormat(isArabic ? 'ar' : 'en-US').format(activeCount)} / 5</span>
          {copy.activeCount}
        </span>
      </header>

      {loading && <p role="status" className="text-sm text-[var(--text-secondary)]">{isArabic ? 'جارٍ تحميل الخانات والألعاب…' : 'Loading slots and games…'}</p>}
      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {slots.map((slot) => {
          const filled = Boolean(slot.submission_id);
          const isActive = Boolean(filled && slot.title && slot.starts_at && isFeaturedSlotActive(slot as { starts_at: string; expires_at: string | null }));
          const slotLabel = `${copy.slot} ${new Intl.NumberFormat(isArabic ? 'ar' : 'en-US').format(slot.slot_number)}`;
          return (
            <article key={slot.slot_number} className={`min-w-0 rounded-2xl border p-3 ${filled ? 'border-white/10 bg-white/[0.03]' : 'border-dashed border-violet-400/25 bg-violet-500/[0.03]'}`}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">{slotLabel}</h3>
                {filled && <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${isActive ? 'bg-emerald-500/10 text-emerald-300' : 'bg-amber-500/10 text-amber-200'}`}>{isActive ? copy.active : copy.expired}</span>}
              </div>
              {filled ? (
                <>
                  <div className="mt-3 flex min-w-0 items-center gap-2">
                    <div className="flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br from-violet-950 to-slate-900 text-violet-300">
                      {slot.cover_image_url ? <img src={slot.cover_image_url} alt="" onError={(event) => { event.currentTarget.style.display = 'none'; }} className="h-full w-full object-cover" /> : <ImagePlus className="h-5 w-5" />}
                    </div>
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-sm font-bold text-[var(--text-primary)]">{slot.title || copy.unavailable}</p>
                      {slot.developer_name && <p className="mt-1 line-clamp-1 text-xs text-[var(--text-secondary)]">{slot.developer_name}</p>}
                    </div>
                  </div>
                  <div className="mt-3 flex min-w-0 flex-wrap items-center gap-1.5 text-[10px]">
                    <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 font-bold text-[var(--text-secondary)]">{copy.platform[(slot.platform ?? 'web') as keyof typeof copy.platform] ?? slot.platform}</span>
                    {slot.genre && <span className="max-w-full truncate rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 text-[var(--text-secondary)]">{slot.genre}</span>}
                  </div>
                  <p className="mt-3 flex min-w-0 items-start gap-1.5 text-xs leading-5 text-[var(--text-secondary)]">
                    {slot.expires_at ? <Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                    <span>{slot.starts_at ? getFeaturedDurationLabel({ starts_at: slot.starts_at, expires_at: slot.expires_at }, lang) : copy.expired}</span>
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <button type="button" onClick={() => openModal(slot, 'pick')} className="min-h-11 rounded-lg border border-white/10 px-2.5 text-xs font-bold text-[var(--text-primary)] hover:border-violet-400/40">{copy.changeGame}</button>
                    <button type="button" onClick={() => openModal(slot, 'duration')} className="min-h-11 rounded-lg border border-violet-400/20 bg-violet-500/10 px-2.5 text-xs font-bold text-violet-200 hover:bg-violet-500/20">{copy.duration}</button>
                    <button type="button" disabled={savingSlot === slot.slot_number} onClick={() => void handleRemove(slot)} className="ms-auto inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-bold text-rose-300 hover:bg-rose-500/10 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" />{copy.remove}</button>
                  </div>
                </>
              ) : (
                <div className="flex min-h-40 flex-col items-center justify-center gap-3 text-center">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/10 text-violet-300"><Star className="h-5 w-5" /></span>
                  <button type="button" onClick={() => openModal(slot, 'pick')} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-bold text-white transition hover:bg-violet-500"><ImagePlus className="h-4 w-4" />+ {copy.addGame}</button>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {modal && currentSlot && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/75 p-3 backdrop-blur-sm sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget && savingSlot === null) setModal(null); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="featured-games-modal-title" className="my-auto max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-[#11101b] p-4 shadow-2xl sm:p-6">
            <header className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 id="featured-games-modal-title" className="font-display text-lg font-extrabold text-white">{openModalTitle}</h3>
                <p className="mt-1 text-xs text-slate-400">{copy.subtitle}</p>
              </div>
              <button type="button" disabled={savingSlot !== null} aria-label={isArabic ? 'إغلاق' : 'Close'} onClick={() => setModal(null)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 disabled:opacity-50"><X className="h-5 w-5" /></button>
            </header>

            {modal.mode === 'pick' ? (
              <div className="mt-4 space-y-3">
                <label className="relative block">
                  <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input autoFocus type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={copy.search} className="min-h-11 w-full rounded-xl border border-white/10 bg-black/20 ps-10 pe-3 text-base text-white placeholder:text-slate-500 sm:text-sm" />
                </label>
                <div className="max-h-56 space-y-2 overflow-y-auto overscroll-contain">
                  {filteredCandidates.map((candidate) => {
                    const assignedSlot = slots.find((slot) => slot.submission_id === candidate.submission_id && slot.slot_number !== modal.slotNumber);
                    const disabled = Boolean(assignedSlot);
                    const selected = selectedSubmissionId === candidate.submission_id;
                    return (
                      <button key={candidate.submission_id} type="button" disabled={disabled} onClick={() => setSelectedSubmissionId(candidate.submission_id)} className={`flex min-h-16 w-full min-w-0 items-center gap-3 rounded-xl border p-2.5 text-start transition ${disabled ? 'cursor-not-allowed border-white/5 bg-white/[0.02] opacity-60' : selected ? 'border-violet-400/50 bg-violet-500/10' : 'border-white/10 bg-white/[0.025] hover:border-violet-400/30'}`}>
                        <div className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-900 text-violet-300">
                          {candidate.cover_image_url ? <img src={candidate.cover_image_url} alt="" onError={(event) => { event.currentTarget.style.display = 'none'; }} className="h-full w-full object-cover" /> : <ImagePlus className="h-4 w-4" />}
                        </div>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold text-white">{candidate.title}</span>
                          <span className="mt-1 block truncate text-xs text-slate-400">{candidate.developer_name} · {candidate.genre} · {copy.platform[candidate.platform as keyof typeof copy.platform] ?? candidate.platform}</span>
                        </span>
                        <span className="shrink-0 text-[10px] font-semibold text-violet-200">{disabled ? interpolateSlot(copy.alreadyAssigned, assignedSlot!.slot_number) : selected ? '✓' : ''}</span>
                      </button>
                    );
                  })}
                  {filteredCandidates.length === 0 && <p className="rounded-xl border border-dashed border-white/10 px-3 py-5 text-center text-sm text-slate-400">{copy.noResults}</p>}
                </div>
                {selectedCandidate && <p className="text-xs font-semibold text-violet-200">{selectedCandidate.title} · {copy.selectGame}</p>}
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm text-slate-200">
                {currentSlot.title || copy.unavailable}
                {currentSlot.developer_name ? <span className="ms-2 text-xs text-slate-400">{currentSlot.developer_name}</span> : null}
              </div>
            )}

            <fieldset className="mt-5 space-y-3">
              <legend className="mb-2 text-sm font-bold text-white">{copy.duration}</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {([
                  ['3-days', copy.presets.threeDays],
                  ['7-days', copy.presets.oneWeek],
                  ['14-days', copy.presets.twoWeeks],
                  ['30-days', copy.presets.oneMonth],
                  ['never', copy.presets.noExpiry],
                ] as Array<[FeaturedDurationChoice, string]>).map(([choice, label]) => (
                  <button key={choice} type="button" aria-pressed={durationChoice === choice} onClick={() => setDurationChoice(choice)} className={`min-h-11 rounded-lg border px-2 text-xs font-bold transition ${durationChoice === choice ? 'border-violet-400/50 bg-violet-500/15 text-violet-100' : 'border-white/10 bg-white/[0.02] text-slate-300 hover:border-violet-400/30'}`}>{label}</button>
                ))}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <label className={`flex min-h-11 items-center gap-2 rounded-lg border px-3 text-xs font-semibold ${durationChoice === 'custom-days' ? 'border-violet-400/40 bg-violet-500/10 text-white' : 'border-white/10 text-slate-300'}`}>
                  <input type="radio" name="featured-duration" checked={durationChoice === 'custom-days'} onChange={() => setDurationChoice('custom-days')} />{copy.customDays}
                  <input type="number" min="1" max="365" value={customDays} onChange={(event) => { setCustomDays(event.target.value); setDurationChoice('custom-days'); }} className="ms-auto w-20 rounded-md border border-white/10 bg-black/20 px-2 py-1 text-center text-base text-white sm:text-sm" aria-label={copy.customDaysHint} />
                </label>
                <label className={`flex min-h-11 items-center gap-2 rounded-lg border px-3 text-xs font-semibold ${durationChoice === 'custom-date' ? 'border-violet-400/40 bg-violet-500/10 text-white' : 'border-white/10 text-slate-300'}`}>
                  <input type="radio" name="featured-duration" checked={durationChoice === 'custom-date'} onChange={() => setDurationChoice('custom-date')} />{copy.customDate}
                  <input type="date" min={new Date().toISOString().slice(0, 10)} value={customDate} onChange={(event) => { setCustomDate(event.target.value); setDurationChoice('custom-date'); }} className="ms-auto min-w-0 max-w-[9rem] rounded-md border border-white/10 bg-black/20 px-2 py-1 text-base text-white sm:text-sm" aria-label={copy.customDate} />
                </label>
              </div>
              <p aria-live="polite" className={`text-xs ${expiry.valid ? 'text-slate-300' : 'text-amber-200'}`}>
                {expiry.valid && previewDate ? <>{copy.previewUntil}: <time dir="ltr" className="ms-1 inline-block tabular-nums">{previewDate}</time></> : expiry.valid ? copy.previewPermanent : copy.invalidDuration}
              </p>
            </fieldset>

            <footer className="mt-5 flex flex-wrap justify-end gap-2 border-t border-white/10 pt-4">
              <button type="button" disabled={savingSlot !== null} onClick={() => setModal(null)} className="min-h-11 rounded-lg border border-white/10 px-4 text-sm font-bold text-slate-300 hover:bg-white/5 disabled:opacity-50">{copy.cancel}</button>
              <button type="button" disabled={savingSlot !== null || !expiry.valid || !userId || (modal.mode === 'pick' && !selectedSubmissionId)} onClick={() => void handleSave()} className="min-h-11 rounded-lg bg-violet-600 px-5 text-sm font-bold text-white hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50">{savingSlot === modal.slotNumber ? copy.saving : copy.save}</button>
            </footer>
          </div>
        </div>
      )}
    </section>
  );
};