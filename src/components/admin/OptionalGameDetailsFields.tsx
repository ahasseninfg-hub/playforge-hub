import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { DifficultyLevel } from '../../types';
import type { OptionalGameDetails } from '../../utils/gameDetails';

const DIFFICULTIES: DifficultyLevel[] = ['Easy', 'Medium', 'Hard', 'Variable'];
const DURATIONS = ['5-10 min', '10-20 min', '30-60 min', '1-3 hours', '5+ hours'];
const DURATION_LABELS: Record<string, [string, string]> = {
  '5-10 min': ['5-10 دقائق', '5-10 min'],
  '10-20 min': ['10-20 دقيقة', '10-20 min'],
  '30-60 min': ['30-60 دقيقة', '30-60 min'],
  '1-3 hours': ['1-3 ساعات', '1-3 hours'],
  '5+ hours': ['5+ ساعات', '5+ hours'],
};
const CONTROL_PRESETS = [
  { key: 'WASD / Arrows', action: 'Move', actionAr: 'الحركة' },
  { key: 'Mouse / Touch', action: 'Aim / interact', actionAr: 'التصويب والتفاعل' },
  { key: 'Space', action: 'Jump / confirm', actionAr: 'قفز / تأكيد' },
  { key: 'Esc', action: 'Pause / close menu', actionAr: 'إيقاف / إغلاق القائمة' },
];

export const OptionalGameDetailsFields: React.FC<{
  value: OptionalGameDetails;
  onChange: (value: OptionalGameDetails) => void;
  isArabic: boolean;
}> = ({ value, onChange, isArabic }) => {
  const [customDurationSelected, setCustomDurationSelected] = useState(false);
  const text = (ar: string, en: string) => isArabic ? ar : en;
  const difficulty = value.difficulty ?? '';
  const duration = value.estimated_duration ?? '';
  const durationChoice = !duration ? customDurationSelected ? 'custom' : '' : DURATIONS.includes(duration) ? duration : 'custom';
  useEffect(() => { if (!duration) setCustomDurationSelected(false); }, [duration]);
  const inputClass = 'min-h-11 w-full min-w-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-base sm:text-sm';
  const addPreset = (preset: typeof CONTROL_PRESETS[number]) => {
    if (value.controls.some((control) => control.key.toLocaleLowerCase() === preset.key.toLocaleLowerCase())) return;
    onChange({ ...value, controls: [...value.controls, preset].slice(0, 12) });
  };

  return <details className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
    <summary className="min-h-11 cursor-pointer py-2 text-sm font-bold text-[var(--text-primary)]">{text('معلومات اختيارية عن اللعب', 'Optional gameplay details')}</summary>
    <div className="mt-3 space-y-4">
      <fieldset className="space-y-2">
        <legend className="mb-2 text-xs font-semibold">{text('أزرار التحكم', 'Controls')}</legend>
        <div className="flex flex-wrap gap-2">
          {CONTROL_PRESETS.map((preset) => <button key={preset.key} type="button" onClick={() => addPreset(preset)} className="min-h-10 rounded-full border border-[var(--border-hairline)] px-3 text-xs font-semibold hover:border-[var(--accent)]">{preset.key}</button>)}
        </div>
        {value.controls.map((control, index) => <div key={`${index}-${control.key}`} className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,.7fr)_minmax(0,1.3fr)_auto]">
          <label className="min-w-0 text-[11px] font-semibold">{text('المفتاح', 'Key')}<input maxLength={40} value={control.key} aria-label={text(`مفتاح التحكم ${index + 1}`, `Control key ${index + 1}`)} onChange={(event) => onChange({ ...value, controls: value.controls.map((item, itemIndex) => itemIndex === index ? { ...item, key: event.target.value } : item) })} className={`${inputClass} mt-1`} /></label>
          <label className="min-w-0 text-[11px] font-semibold">{text('الإجراء بالإنجليزية', 'Action')}<input maxLength={120} value={control.action} aria-label={text(`إجراء التحكم ${index + 1}`, `Control action ${index + 1}`)} onChange={(event) => onChange({ ...value, controls: value.controls.map((item, itemIndex) => itemIndex === index ? { ...item, action: event.target.value } : item) })} className={`${inputClass} mt-1`} /></label>
          <button type="button" onClick={() => onChange({ ...value, controls: value.controls.filter((_, itemIndex) => itemIndex !== index) })} aria-label={text('إزالة التحكم', 'Remove control')} className="inline-flex min-h-11 min-w-11 items-center justify-center self-end rounded-lg border border-[var(--border-hairline)] text-rose-500"><Trash2 aria-hidden="true" className="h-4 w-4" /></button>
          <label className="min-w-0 text-[11px] font-semibold sm:col-span-2">{text('الإجراء بالعربية (اختياري)', 'Arabic action (optional)')}<input maxLength={120} value={control.actionAr ?? ''} aria-label={text(`الإجراء العربي ${index + 1}`, `Arabic action ${index + 1}`)} onChange={(event) => onChange({ ...value, controls: value.controls.map((item, itemIndex) => itemIndex === index ? { ...item, actionAr: event.target.value } : item) })} className={`${inputClass} mt-1`} /></label>
        </div>)}
        <button type="button" disabled={value.controls.length >= 12} onClick={() => onChange({ ...value, controls: [...value.controls, { key: '', action: '' }].slice(0, 12) })} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent)] disabled:opacity-50"><Plus aria-hidden="true" className="h-3.5 w-3.5" />{text('إضافة زر تحكم', 'Add Control')}</button>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block min-w-0 text-xs font-semibold">{text('الصعوبة', 'Difficulty')}<select value={difficulty} onChange={(event) => onChange({ ...value, difficulty: (event.target.value || undefined) as DifficultyLevel | undefined })} className={`${inputClass} mt-1`}>
          <option value="">{text('غير محددة', 'Not specified')}</option>
          {DIFFICULTIES.map((item) => <option key={item} value={item}>{item === 'Easy' ? text('سهل', 'Easy') : item === 'Medium' ? text('متوسط', 'Medium') : item === 'Hard' ? text('صعب', 'Hard') : text('متغيرة', 'Variable')}</option>)}
        </select></label>
        <label className="block min-w-0 text-xs font-semibold">{text('المدة التقديرية', 'Estimated duration')}<select value={durationChoice} onChange={(event) => { const selected = event.target.value; setCustomDurationSelected(selected === 'custom'); onChange({ ...value, estimated_duration: selected === 'custom' ? duration || undefined : selected || undefined }); }} className={`${inputClass} mt-1`}>
          <option value="">{text('غير محددة', 'Not specified')}</option>
          {DURATIONS.map((item) => <option key={item} value={item}>{text(...DURATION_LABELS[item])}</option>)}
          <option value="custom">{text('مدة مخصصة', 'Custom duration')}</option>
        </select>
        {durationChoice === 'custom' && <input maxLength={100} value={duration} onChange={(event) => onChange({ ...value, estimated_duration: event.target.value || undefined })} aria-label={text('مدة مخصصة', 'Custom duration')} placeholder={text('مثال: 45 دقيقة', 'e.g. 45 minutes')} className={`${inputClass} mt-2`} />}</label>
      </div>
    </div>
  </details>;
};