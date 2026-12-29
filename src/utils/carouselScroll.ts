export type RtlScrollModel = 'default' | 'negative' | 'reverse';

let cachedRtlScrollModel: RtlScrollModel | null = null;

export function detectRtlScrollModel(): RtlScrollModel {
  if (cachedRtlScrollModel) return cachedRtlScrollModel;
  if (typeof document === 'undefined' || !document.body) return 'negative';

  const outer = document.createElement('div');
  const inner = document.createElement('div');
  outer.dir = 'rtl';
  outer.style.cssText = 'position:absolute;left:-9999px;width:4px;height:1px;overflow:scroll;';
  inner.style.cssText = 'width:8px;height:1px;';
  outer.appendChild(inner);
  document.body.appendChild(outer);

  if (outer.scrollLeft > 0) {
    cachedRtlScrollModel = 'default';
  } else {
    outer.scrollLeft = 1;
    cachedRtlScrollModel = outer.scrollLeft === 0 ? 'negative' : 'reverse';
  }
  outer.remove();
  return cachedRtlScrollModel;
}

export function getLogicalScrollOffset(
  scrollLeft: number,
  maxOffset: number,
  rtl: boolean,
  rtlModel = detectRtlScrollModel(),
): number {
  if (!rtl) return Math.max(0, Math.min(maxOffset, scrollLeft));
  if (rtlModel === 'default') return Math.max(0, Math.min(maxOffset, maxOffset - scrollLeft));
  if (rtlModel === 'reverse') return Math.max(0, Math.min(maxOffset, scrollLeft));
  return Math.max(0, Math.min(maxOffset, -scrollLeft));
}

export function getPhysicalScrollLeft(
  logicalOffset: number,
  maxOffset: number,
  rtl: boolean,
  rtlModel = detectRtlScrollModel(),
): number {
  const offset = Math.max(0, Math.min(maxOffset, logicalOffset));
  if (!rtl) return offset;
  if (rtlModel === 'default') return maxOffset - offset;
  if (rtlModel === 'reverse') return offset;
  return offset === 0 ? 0 : -offset;
}

export function getCarouselScrollStep(visibleWidth: number): number {
  return Math.max(1, Math.round(visibleWidth * 0.82));
}

export function easeOutCubic(progress: number): number {
  const clampedProgress = Math.max(0, Math.min(1, progress));
  return 1 - ((1 - clampedProgress) ** 3);
}