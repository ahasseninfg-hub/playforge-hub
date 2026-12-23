export function formatPlaytimeLabel(label: string | null | undefined, lang: 'ar' | 'en'): string {
  if (!label?.trim()) return '';
  if (lang !== 'ar') return label;

  const normalized = label.trim();
  if (/^endless$/i.test(normalized)) return 'لا نهائي';

  const range = normalized.match(/^(\d+)\s*-\s*(\d+)\s*min$/i);
  if (range) return `${range[1]}-${range[2]} دقيقة`;

  const plus = normalized.match(/^(\d+)\s*\+\s*min$/i);
  if (plus) return `+${plus[1]} دقيقة`;

  const hourRange = normalized.match(/^(\d+)\s*-\s*(\d+)\s*hours?$/i);
  if (hourRange) return `${hourRange[1]}-${hourRange[2]} ساعات`;

  const hourPlus = normalized.match(/^(\d+)\s*\+\s*hours?$/i);
  if (hourPlus) return `+${hourPlus[1]} ساعات`;

  const minutes = normalized.match(/^(\d+)\s*min$/i);
  if (minutes) return `${minutes[1]} دقيقة`;

  return label;
}