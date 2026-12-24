import type { Size } from './fit';

/** CSS transform for in-place mode: rotate about the centre, then scale. */
export function inPlaceTransform(angleDeg: number, scale: number): string {
  return `rotate(${angleDeg}deg) scale(${scale})`;
}

/**
 * CSS transform for fill-window mode. The player is `position: fixed` with its
 * top-left corner at the window centre, so it is first pulled back by half its own
 * size, then rotated and scaled about its centre.
 */
export function fillTransform(angleDeg: number, scale: number): string {
  return `translate(-50%, -50%) rotate(${angleDeg}deg) scale(${scale})`;
}

/**
 * Spread, in the player's own (pre-transform) pixels, of the black box-shadow that
 * blacks out the page around a fill-window player. The shadow is scaled with the
 * player, so the spread is divided by the scale. The player is centred in the
 * window, so the farthest point it has to cover is a window corner, at most half the
 * window diagonal away; the full diagonal leaves a 2x margin.
 */
export function shadowSpread(viewport: Size, scale: number): number {
  const s = Number.isFinite(scale) && scale > 0.05 ? scale : 0.05;
  return Math.ceil(Math.hypot(viewport.width, viewport.height) / s);
}
