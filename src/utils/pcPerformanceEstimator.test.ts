import { describe, expect, it } from 'vitest';
import { estimatePcPerformance } from './pcPerformanceEstimator';

const modernPc = {
  ramGb: 16,
  cpuTier: 'intel-i5-12-14-ryzen-5600-7600',
  gpuTier: 'rtx-3060-rx-6700-xt',
  resolution: '1080p' as const,
};

describe('estimatePcPerformance', () => {
  it('parses structured requirements and reports a capable system', () => {
    const result = estimatePcPerformance(modernPc, {
      minimum: { cpu: 'Core i5-8400', gpu: 'GTX 1050', ram: '8 GB RAM' },
      recommended: { cpu: 'Core i5-10400', gpu: 'GTX 1650', ram: '12 GB' },
    });

    expect(result.verdict).toBe('smooth');
    expect(result.components).toEqual({ cpu: 'good', gpu: 'good', ram: 'good' });
    expect(result.fps).toBe('~60–85 FPS');
  });

  it('parses raw minimum requirement text and scales demand for 1440p', () => {
    const result = estimatePcPerformance({
      ramGb: 8,
      cpuTier: 'intel-i3-ryzen-3',
      gpuTier: 'intel-hd-uhd',
      resolution: '1440p',
    }, { minimum: 'Core i5, GTX 1050, 8 GB RAM' });

    expect(result.verdict).toBe('below-minimum');
    expect(result.components.cpu).toBe('below');
    expect(result.components.gpu).toBe('below');
    expect(result.bottleneck).toBe('gpu');
  });

  it('uses the game weight preset when requirements are missing', () => {
    const result = estimatePcPerformance({
      ramGb: 4,
      cpuTier: 'office-dual-core',
      gpuTier: 'intel-hd-uhd',
      resolution: '720p',
    }, { performanceWeight: 'ultra' });

    expect(result.verdict).toBe('below-minimum');
    expect(result.quality).toBe('very-low');
    expect(result.performancePercent).toBeGreaterThan(0);
  });
});