import { clampAngle } from './angle';

/** Angles the slider snaps to. 360 is kept so the slider can reach its end. */
export const CARDINAL_ANGLES = [0, 90, 180, 270, 360] as const;

/** Snap distance in degrees. */
export const SNAP_THRESHOLD_DEG = 5;

/**
 * Snaps an angle to the nearest of 0, 90, 180, 270 or 360 when it is within
 * `threshold` degrees of one. The boundary is inclusive: exactly 5 degrees away
 * still snaps. Input is first clamped to [0, 360].
 */
export function snapAngle(deg: number, threshold: number = SNAP_THRESHOLD_DEG): number {
  const angle = clampAngle(deg);
  let best = angle;
  let bestDistance = Infinity;
  for (const target of CARDINAL_ANGLES) {
    const distance = Math.abs(angle - target);
    if (distance <= threshold && distance < bestDistance) {
      best = target;
      bestDistance = distance;
    }
  }
  return best;
}
