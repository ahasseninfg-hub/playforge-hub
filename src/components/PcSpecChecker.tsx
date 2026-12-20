import React, { useEffect, useMemo, useState } from 'react';
import { Cpu, Gauge, MemoryStick, Monitor } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  CPU_PRESETS,
  GPU_PRESETS,
  estimatePcPerformance,
  type PcHardwareProfile,
  type PcHardwarePreset,
  type PcRequirementProfile,
} from '../utils/pcPerformanceEstimator';

const STORAGE_KEY = 'playforge_user_pc_specs';
const RAM_OPTIONS = [4, 8, 12, 16, 32, 64];

function initialHardware(): PcHardwareProfile {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<PcHardwareProfile>;
        const validCpu = CPU_PRESETS.some(({ value }) => value === parsed.cpuTier);
        const validGpu = GPU_PRESETS.some(({ value }) => value === parsed.gpuTier);
        if (
          typeof parsed.ramGb === 'number' && RAM_OPTIONS.includes(parsed.ramGb) &&
          validCpu && validGpu &&
          (parsed.resolution === '720p' || parsed.resolution === '1080p' || parsed.resolution === '1440p')
        ) {
          return parsed as PcHardwareProfile;
        }
      }
    } catch {
      // Ignore stale or inaccessible local preferences.
    }
  }
  return {
    ramGb: 8,
    cpuTier: 'intel-i5-8-10-ryzen-2600-3600',
    gpuTier: 'gtx-1050-ti',
    resolution: '1080p',
  };
}

function PresetOptions({ presets, search, selected }: { presets: PcHardwarePreset[]; search: string; selected: string }) {
  const groups = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return [...new Set(presets.map(({ group }) => group))].map((group) => ({
      group,
      options: presets.filter((item) => item.group === group && (item.value === selected || !query || `${item.label} ${item.group}`.toLocaleLowerCase().includes(query))),
    })).filter(({ options }) => options.length > 0);
  }, [presets, search, selected]);

  return <>
    {groups.map(({ group, options }) => (
      <optgroup key={group} label={group}>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </optgroup>
    ))}
  </>;
}

export const PcSpecChecker: React.FC<{
  requirements?: PcRequirementProfile;
}> = ({ requirements = {} }) => {
  const { lang } = useLanguage();
  const isArabic = lang === 'ar';
  const [hardware, setHardware] = useState<PcHardwareProfile>(initialHardware);
  const [cpuSearch, setCpuSearch] = useState('');
  const [gpuSearch, setGpuSearch] = useState('');
  const estimate = useMemo(() => estimatePcPerformance(hardware, requirements), [hardware, requirements]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(hardware));
    } catch {
      // Estimation remains available when storage is disabled.
    }
  }, [hardware]);

  const labels = isArabic
    ? {
        title: 'هل يستطيع جهازك تشغيلها؟',
        subtitle: 'أدخل مواصفاتك مرة واحدة — تُحفظ محلياً على هذا الجهاز.',
        ram: 'الذاكرة (RAM)', cpu: 'المعالج (CPU)', gpu: 'بطاقة الرسومات (GPU)', resolution: 'الدقة',
        searchCpu: 'ابحث عن فئة المعالج...', searchGpu: 'ابحث عن بطاقة الرسومات...',
        verdict: { smooth: 'تعمل بسلاسة', playable: 'تعمل بشكل جيد', low: 'إعدادات منخفضة', 'below-minimum': 'قد لا تعمل' },
        quality: { ultra: 'فائقة', high: 'عالية', medium: 'متوسطة', low: 'منخفضة', 'very-low': 'منخفضة جداً (720p)' },
        recommended: 'جودة الرسومات المقترحة', fps: 'الإطارات المقدرة', performance: 'الأداء المتوقع',
        component: { cpu: 'المعالج', gpu: 'الرسومات', ram: 'الذاكرة' },
        status: { good: 'مناسب', tight: 'على الحد', below: 'أقل من المطلوب' },
        tip: { cpu: 'قد يحد المعالج من الأداء؛ أغلق التطبيقات الخلفية أو خفّض إعدادات المحاكاة.', gpu: 'بطاقة الرسومات هي عنق الزجاجة؛ خفّض الدقة أو جودة الظلال والمؤثرات.', ram: 'الذاكرة محدودة؛ أغلق التطبيقات الأخرى لتقليل التقطّع.', none: 'توازن المكونات مناسب لهذه المتطلبات.' },
        disclaimer: 'تقدير تقريبي حسب فئة العتاد؛ قد تختلف الإطارات بحسب التعريفات ومشهد اللعبة والإعدادات.',
      }
    : {
        title: 'Can My PC Run It?',
        subtitle: 'Enter your specs once — they stay saved locally on this device.',
        ram: 'Memory (RAM)', cpu: 'Processor (CPU)', gpu: 'Graphics card (GPU)', resolution: 'Resolution',
        searchCpu: 'Search CPU tier...', searchGpu: 'Search graphics card...',
        verdict: { smooth: 'Smooth', playable: 'Playable', low: 'Low Settings', 'below-minimum': 'Below Minimum' },
        quality: { ultra: 'Ultra', high: 'High', medium: 'Medium', low: 'Low', 'very-low': 'Very Low (720p)' },
        recommended: 'Recommended graphics quality', fps: 'Estimated frame rate', performance: 'Estimated performance',
        component: { cpu: 'CPU', gpu: 'GPU', ram: 'RAM' },
        status: { good: 'Meets class', tight: 'Near minimum', below: 'Below minimum' },
        tip: { cpu: 'The processor may limit performance; close background apps or reduce simulation settings.', gpu: 'The graphics card is the bottleneck; lower resolution, shadows, or effects.', ram: 'Memory is limited; close other apps to reduce stutter.', none: 'Your component balance looks suitable for these requirements.' },
        disclaimer: 'FPS is a hardware-class estimate and can vary with drivers, scenes, and game settings.',
      };

  const updateHardware = (update: Partial<PcHardwareProfile>) =>
    setHardware((current) => ({ ...current, ...update }));
  const stateClass = (state: 'good' | 'tight' | 'below') => state === 'below'
    ? 'border-rose-500/30 bg-rose-500/10 text-rose-500'
    : state === 'tight'
      ? 'border-[var(--border-strong)] bg-[var(--surface-container-high)] text-[var(--text-secondary)]'
      : 'border-[var(--accent-soft)] bg-[var(--accent-soft)] text-[var(--accent)]';
  const inputClass = 'mt-1 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm text-[var(--text-primary)]';

  return (
    <section className="space-y-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-4 sm:p-6" dir={isArabic ? 'rtl' : 'ltr'}>
      <header>
        <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">{labels.title}</h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">{labels.subtitle}</p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-xs font-semibold">
          <span className="inline-flex items-center gap-2"><MemoryStick className="h-4 w-4 text-[var(--accent)]" />{labels.ram}</span>
          <select value={hardware.ramGb} onChange={(event) => updateHardware({ ramGb: Number(event.target.value) })} className={inputClass}>
            {RAM_OPTIONS.map((ram) => <option key={ram} value={ram}>{ram === 64 ? '64 GB+' : `${ram} GB`}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold">
          <span className="inline-flex items-center gap-2"><Cpu className="h-4 w-4 text-[var(--accent)]" />{labels.cpu}</span>
          <input type="search" value={cpuSearch} onChange={(event) => setCpuSearch(event.target.value)} placeholder={labels.searchCpu} className={inputClass} />
          <select value={hardware.cpuTier} onChange={(event) => updateHardware({ cpuTier: event.target.value })} className={inputClass}>
            <PresetOptions presets={CPU_PRESETS} search={cpuSearch} selected={hardware.cpuTier} />
          </select>
        </label>
        <label className="text-xs font-semibold">
          <span className="inline-flex items-center gap-2"><Gauge className="h-4 w-4 text-[var(--accent)]" />{labels.gpu}</span>
          <input type="search" value={gpuSearch} onChange={(event) => setGpuSearch(event.target.value)} placeholder={labels.searchGpu} className={inputClass} />
          <select value={hardware.gpuTier} onChange={(event) => updateHardware({ gpuTier: event.target.value })} className={inputClass}>
            <PresetOptions presets={GPU_PRESETS} search={gpuSearch} selected={hardware.gpuTier} />
          </select>
        </label>
        <label className="text-xs font-semibold">
          <span className="inline-flex items-center gap-2"><Monitor className="h-4 w-4 text-[var(--accent)]" />{labels.resolution}</span>
          <select value={hardware.resolution} onChange={(event) => updateHardware({ resolution: event.target.value as PcHardwareProfile['resolution'] })} className={inputClass}>
            <option value="720p">720p</option><option value="1080p">1080p</option><option value="1440p">1440p</option>
          </select>
        </label>
      </div>

      <div className="rounded-xl border border-[var(--accent-soft)] bg-[var(--accent-soft)]/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="rounded-full border border-[var(--accent-soft)] bg-[var(--surface-container)] px-3 py-1.5 text-sm font-bold text-[var(--accent)]">
            {labels.verdict[estimate.verdict]}
          </span>
          <span className="font-mono-tabular text-lg font-bold text-[var(--text-primary)]">{estimate.fps}</span>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3 text-xs text-[var(--text-secondary)]">
          <span>{labels.recommended}</span><strong className="text-[var(--text-primary)]">{labels.quality[estimate.quality]}</strong>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--surface-container-high)]" aria-label={`${labels.performance}: ${estimate.performancePercent}%`}>
          <div className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-500" style={{ width: `${estimate.performancePercent}%` }} />
        </div>
        <p className="mt-2 text-[11px] text-[var(--text-tertiary)]">{labels.performance}: {estimate.performancePercent}%</p>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        {(['cpu', 'gpu', 'ram'] as const).map((component) => (
          <div key={component} className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${stateClass(estimate.components[component])}`}>
            <span className="font-semibold">{labels.component[component]}</span>
            <span>{labels.status[estimate.components[component]]}</span>
          </div>
        ))}
      </div>
      <p className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
        {labels.tip[estimate.bottleneck]}
      </p>
      <p className="text-[11px] leading-relaxed text-[var(--text-tertiary)]">{labels.disclaimer}</p>
    </section>
  );
};