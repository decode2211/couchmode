/**
 * In fill-window mode the rest of the page is blacked out, but a box-shadow only
 * paints: clicks still land on the hidden page underneath. This swallows pointer and
 * wheel events that do not belong to the player, so the black area is inert and the
 * hidden page does not scroll or react.
 */

const EVENTS = [
  'pointerdown',
  'pointerup',
  'mousedown',
  'mouseup',
  'click',
  'dblclick',
  'auxclick',
  'contextmenu',
  'touchstart',
  'touchend',
  'wheel',
] as const;

/** Starts blocking. Returns a function that stops. */
export function blockOutside(allowed: Element): () => void {
  const handler = (event: Event): void => {
    // composedPath also covers events from inside shadow trees and our own UI.
    if (event.composedPath().includes(allowed)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  for (const type of EVENTS)
    window.addEventListener(type, handler, { capture: true, passive: false });
  return () => {
    for (const type of EVENTS) window.removeEventListener(type, handler, { capture: true });
  };
}
