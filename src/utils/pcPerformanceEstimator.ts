import type { PcSystemRequirements } from '../types';

export type PcResolution = '720p' | '1080p' | '1440p';
export type PcVerdict = 'smooth' | 'playable' | 'low' | 'below-minimum';
export type PcComponentState = 'good' | 'tight' | 'below';

export interface PcHardwareProfile {
  ramGb: number;
  cpuTier: string;
  gpuTier: string;
  resolution: PcResolution;
}

export interface PcRequirementProfile {
  minimum?: PcSystemRequirements | string | null;
  recommended?: PcSystemRequirements | string | null;
  performanceWeight?: 'light' | 'medium' | 'heavy' | 'ultra';
}

export interface PcEstimate {
  verdict: PcVerdict;
  quality: 'ultra' | 'high' | 'medium' | 'low' | 'very-low';
  fps: string;
  performancePercent: number;
  components: {
    cpu: PcComponentState;
    gpu: PcComponentState;
    ram: PcComponentState;
  };
  bottleneck: 'cpu' | 'gpu' | 'ram' | 'none';
}

export interface PcHardwarePreset {
  value: string;
  label: string;
  group: string;
  score: number;
}

export const CPU_PRESETS: PcHardwarePreset[] = [
  { value: 'office-dual-core', label: 'Office Dual-Core / Older Pentium', group: 'Office / Basic', score: 1 },
  { value: 'intel-i3-ryzen-3', label: 'Intel Core i3 / AMD Ryzen 3', group: 'Entry', score: 2 },
  { value: 'intel-i5-8-10-ryzen-2600-3600', label: 'Intel i5 8th–10th / Ryzen 5 2600–3600', group: 'Mid-range', score: 3 },
  { value: 'intel-i5-12-14-ryzen-5600-7600', label: 'Intel i5 12th–14th / Ryzen 5 5600–7600', group: 'Modern', score: 4 },
  { value: 'intel-i7-i9-ryzen-7-9', label: 'Intel i7/i9 / Ryzen 7/9', group: 'High-end', score: 5 },
];

export const GPU_PRESETS: PcHardwarePreset[] = [
  { value: 'intel-hd-uhd', label: 'Intel HD / UHD integrated', group: 'Integrated', score: 1 },
  { value: 'intel-iris-vega-8', label: 'Intel Iris Xe / AMD Vega 8', group: 'Integrated+', score: 1.5 },
  { value: 'gt-1030-750-ti', label: 'NVIDIA GT 1030 / GTX 750 Ti', group: 'Entry', score: 1.8 },
  { value: 'gtx-1050-ti', label: 'NVIDIA GTX 1050 Ti', group: 'Entry+', score: 2.4 },
  { value: 'gtx-1060-rx-580', label: 'NVIDIA GTX 1060 / AMD RX 580', group: 'Mainstream', score: 3 },
  { value: 'gtx-1650', label: 'NVIDIA GTX 1650', group: 'Mainstream+', score: 3.2 },
  { value: 'gtx-1660-super', label: 'NVIDIA GTX 1660 Super', group: 'Upper mainstream', score: 3.6 },
  { value: 'rtx-2060-rx-6600', label: 'NVIDIA RTX 2060 / AMD RX 6600', group: 'Performance', score: 4 },
  { value: 'rtx-3060-rx-6700-xt', label: 'NVIDIA RTX 3060 / AMD RX 6700 XT', group: 'Performance+', score: 4.5 },
  { value: 'rtx-4060-rx-7600', label: 'NVIDIA RTX 4060 / AMD RX 7600', group: 'Modern', score: 5 },
  { value: 'rtx-4070-rx-7800-xt', label: 'NVIDIA RTX 4070 / AMD RX 7800 XT', group: 'High-end', score: 5.7 },
  { value: 'rtx-4080-4090-5080', label: 'NVIDIA RTX 4080/4090 / RTX 5080+', group: 'Flagship', score: 6.5 },
];

const WEIGHT_REQUIREMENTS = {
  light: { cpu: 1.5, gpu: 1.5, ram: 4 },
  medium: { cpu: 2.5, gpu: 2.5, ram: 8 },
  heavy: { cpu: 3.5, gpu: 3.8, ram: 12 },
  ultra: { cpu: 4.5, gpu: 4.8, ram: 16 },
} as const;

function normalized(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function presetScore(value: string, presets: PcHardwarePreset[], parser: (raw: string) => number): number {
  const preset = presets.find((item) => item.value === value);
  return preset?.score ?? parser(value);
}

function parseCpuScore(raw: string): number {
  const value = normalized(raw);
  const intelModel = value.match(/\bi[3579][ -]?(\d{4,5})\b/i);
  if (intelModel) {
    const model = Number(intelModel[1]);
    if (/\bi[79]/i.test(value)) return model >= 12000 ? 5 : model >= 8000 ? 4.5 : 4;
    if (model >= 12000) return 4;
    if (model >= 8000) return 3;
    if (model >= 6000) return 2.7;
    return 2.4;
  }
  if (/ryzen\s*9|ryzen\s*7|\bi[79]\b/.test(value)) return 4.8;
  if (/ryzen\s*5\s*(?:5[6-9]\d{2}|7\d{3})/.test(value)) return 4;
  if (/ryzen\s*5\s*(?:2\d{3}|3\d{3})/.test(value)) return 3;
  if (/ryzen\s*5|\bi5\b/.test(value)) return 3;
  if (/ryzen\s*3|\bi3\b/.test(value)) return 2;
  if (/dual.?core|pentium|celeron|athlon|core\s*2/.test(value)) return 1;
  return 2.5;
}

function parseGpuScore(raw: string): number {
  const value = normalized(raw);
  if (/rtx\s*(?:5080|5090|4090|4080)|rx\s*9[07]\d{2}/.test(value)) return 6.5;
  if (/rtx\s*4070|rx\s*7800/.test(value)) return 5.7;
  if (/rtx\s*4060|rx\s*7600/.test(value)) return 5;
  if (/rtx\s*3060|rx\s*6700/.test(value)) return 4.5;
  if (/rtx\s*20\d{2}|rx\s*6600/.test(value)) return 4;
  if (/gtx\s*1660/.test(value)) return 3.6;
  if (/gtx\s*1650/.test(value)) return 3.2;
  if (/gtx\s*1060|rx\s*580/.test(value)) return 3;
  if (/gtx\s*1050/.test(value)) return 2.4;
  if (/gtx\s*750|gt\s*1030/.test(value)) return 1.8;
  if (/iris|vega\s*8/.test(value)) return 1.5;
  if (/intel\s*(?:hd|uhd)|integrated|onboard/.test(value)) return 1;
  return 2.5;
}

function parseRamGb(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const match = raw.match(/(\d+(?:\.\d+)?)\s*(?:gb|gib)?/i);
  return match ? Number(match[1]) : fallback;
}

function requirementField(
  requirements: PcSystemRequirements | string | null | undefined,
  key: 'cpu' | 'gpu' | 'ram'
): string {
  if (typeof requirements === 'string') {
    if (key === 'ram') return requirements.match(/\d+(?:\.\d+)?\s*(?:gb|gib)\s*(?:of\s*)?(?:ram|memory)?/i)?.[0] ?? '';
    return requirements;
  }
  return requirements?.[key] ?? '';
}

function requirementScores(profile: PcRequirementProfile) {
  const fallback = WEIGHT_REQUIREMENTS[profile.performanceWeight ?? 'medium'];
  const minimum = profile.minimum;
  const recommended = profile.recommended;
  const score = (requirements: PcSystemRequirements | string | null | undefined) => ({
    cpu: requirements ? parseCpuScore(requirementField(requirements, 'cpu')) : fallback.cpu,
    gpu: requirements ? parseGpuScore(requirementField(requirements, 'gpu')) : fallback.gpu,
    ram: requirements ? parseRamGb(requirementField(requirements, 'ram'), fallback.ram) : fallback.ram,
  });
  const min = score(minimum);
  const rec = recommended ? score(recommended) : {
    cpu: Math.min(5, min.cpu + 0.8),
    gpu: Math.min(6.5, min.gpu + 0.9),
    ram: Math.max(min.ram, Math.min(32, min.ram * 1.5)),
  };
  return { min, rec };
}

function componentState(actual: number, minimum: number, recommended: number): PcComponentState {
  if (actual < minimum) return 'below';
  if (actual < recommended) return 'tight';
  return 'good';
}

export function estimatePcPerformance(
  hardware: PcHardwareProfile,
  requirements: PcRequirementProfile = {}
): PcEstimate {
  const demand = requirementScores(requirements);
  const cpu = presetScore(hardware.cpuTier, CPU_PRESETS, parseCpuScore);
  const gpu = presetScore(hardware.gpuTier, GPU_PRESETS, parseGpuScore);
  const resolutionFactor = hardware.resolution === '720p' ? 0.78 : hardware.resolution === '1440p' ? 1.32 : 1;
  const gpuScore = gpu / resolutionFactor;
  const components = {
    cpu: componentState(cpu, demand.min.cpu, demand.rec.cpu),
    gpu: componentState(gpuScore, demand.min.gpu, demand.rec.gpu),
    ram: componentState(hardware.ramGb, demand.min.ram, demand.rec.ram),
  };
  const belowCount = Object.values(components).filter((value) => value === 'below').length;
  const ratios = [cpu / demand.rec.cpu, gpuScore / demand.rec.gpu, hardware.ramGb / demand.rec.ram];
  const weakest = ratios.indexOf(Math.min(...ratios));
  const performance = Math.min(1.7, Math.min(...ratios));

  let verdict: PcVerdict;
  if (belowCount > 0) verdict = 'below-minimum';
  else if (performance >= 1.25) verdict = 'smooth';
  else if (performance >= 0.9) verdict = 'playable';
  else verdict = 'low';

  const quality = verdict === 'below-minimum'
    ? 'very-low'
    : performance >= 1.55
      ? 'ultra'
      : performance >= 1.25
        ? 'high'
        : performance >= 0.95
          ? 'medium'
          : 'low';
  const fps = verdict === 'below-minimum'
    ? '< 25 FPS'
    : performance >= 1.55
      ? '~75–110 FPS'
      : performance >= 1.25
        ? '~60–85 FPS'
        : performance >= 0.95
          ? '~40–60 FPS'
          : performance >= 0.7
            ? '~25–40 FPS'
            : '< 25 FPS';
  const bottleneck = verdict === 'below-minimum' || performance < 0.9
    ? (['cpu', 'gpu', 'ram'] as const)[weakest]
    : 'none';

  return {
    verdict,
    quality,
    fps,
    performancePercent: Math.round(Math.max(8, Math.min(100, (performance / 1.55) * 100))),
    components,
    bottleneck,
  };
}