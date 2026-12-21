export type AdminTabStripSide = 'left' | 'right';
export type AdminTabStripDirection = 'rtl' | 'ltr';

export function hasAdminTabDragExceeded(startX: number, currentX: number, threshold = 6): boolean {
  return Math.abs(currentX - startX) >= threshold;
}

export function getAdminTabScrollDelta(side: AdminTabStripSide, distance = 220): number {
  return side === 'left' ? -Math.abs(distance) : Math.abs(distance);
}

export function getAdminTabLogicalAction(side: AdminTabStripSide, direction: AdminTabStripDirection): 'previous' | 'next' {
  return (side === 'left') === (direction === 'rtl') ? 'next' : 'previous';
}

export function stripUnauthorizedAuditTab(search: string, isOwner: boolean): string {
  if (isOwner) return search;
  const parameters = new URLSearchParams(search);
  if (parameters.get('tab') !== 'audit') return search;
  parameters.delete('tab');
  const remaining = parameters.toString();
  return remaining ? `?${remaining}` : '';
}