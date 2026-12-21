export type RadarPreviewDirection = 'rtl' | 'ltr';

export function getRadarPreviewDirection(value: string): RadarPreviewDirection {
  return /[\u0600-\u06FF]/.test(value) ? 'rtl' : 'ltr';
}