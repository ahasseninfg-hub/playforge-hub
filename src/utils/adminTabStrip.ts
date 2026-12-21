export type AdminTabStripSide = 'left' | 'right';
export type AdminTabStripDirection = 'rtl' | 'ltr';

export interface AdminTabStripDragState {
  pointerId: number | null;
  startX: number;
  lastX: number;
  dragged: boolean;
  suppressClick: boolean;
  suppressionToken: number;
}

export function createAdminTabStripDragState(): AdminTabStripDragState {
  return { pointerId: null, startX: 0, lastX: 0, dragged: false, suppressClick: false, suppressionToken: 0 };
}

export function hasAdminTabDragExceeded(startX: number, currentX: number, threshold = 8): boolean {
  return Math.abs(currentX - startX) >= threshold;
}

export function beginAdminTabStripDrag(
  strip: Pick<HTMLElement, 'scrollBy'>,
  downEvent: Pick<PointerEvent, 'pointerType' | 'button' | 'pointerId' | 'clientX'>,
  state: AdminTabStripDragState,
  eventTarget: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>,
  onDraggingChange: (dragging: boolean) => void,
  onScroll: () => void,
  scheduleFrame: (callback: () => void) => void,
): () => void {
  state.suppressClick = false;
  state.suppressionToken += 1;
  if (downEvent.pointerType !== 'mouse' || downEvent.button !== 0) return () => undefined;

  state.pointerId = downEvent.pointerId;
  state.startX = downEvent.clientX;
  state.lastX = downEvent.clientX;
  state.dragged = false;

  let listening = true;
  const removeListeners = () => {
    if (!listening) return;
    listening = false;
    eventTarget.removeEventListener('pointermove', handlePointerMove);
    eventTarget.removeEventListener('pointerup', finishPointer);
    eventTarget.removeEventListener('pointercancel', finishPointer);
  };

  function handlePointerMove(rawEvent: Event) {
    const event = rawEvent as PointerEvent;
    if (event.pointerId !== state.pointerId) return;
    if (!state.dragged && !hasAdminTabDragExceeded(state.startX, event.clientX)) return;
    state.dragged = true;
    onDraggingChange(true);
    strip.scrollBy({ left: state.lastX - event.clientX, behavior: 'auto' });
    state.lastX = event.clientX;
    event.preventDefault();
    onScroll();
  }

  function finishPointer(rawEvent: Event) {
    const event = rawEvent as PointerEvent;
    if (event.pointerId !== state.pointerId) return;
    if (state.dragged) {
      state.suppressClick = true;
      const suppressionToken = ++state.suppressionToken;
      scheduleFrame(() => {
        if (state.suppressionToken === suppressionToken) state.suppressClick = false;
      });
    }
    state.pointerId = null;
    state.dragged = false;
    removeListeners();
    onDraggingChange(false);
  }

  eventTarget.addEventListener('pointermove', handlePointerMove);
  eventTarget.addEventListener('pointerup', finishPointer);
  eventTarget.addEventListener('pointercancel', finishPointer);

  return () => {
    if (state.pointerId !== downEvent.pointerId) return;
    state.pointerId = null;
    state.dragged = false;
    removeListeners();
    onDraggingChange(false);
  };
}

export function consumeAdminTabClickSuppression(state: AdminTabStripDragState): boolean {
  if (!state.suppressClick) return false;
  state.suppressClick = false;
  state.suppressionToken += 1;
  return true;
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