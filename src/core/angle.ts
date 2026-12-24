/** Angles are in degrees, clockwise. */

/**
 * Wraps any angle into [0, 360). Non-finite input becomes 0.
 * Used by the rotation engine, where 360 and 0 mean the same thing.
 */
export function normalizeAngle(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  const wrapped = ((deg % 360) + 360) % 360;
  // Tiny negative inputs can round up to exactly 360; -0 must not leak out.
  return wrapped >= 360 || wrapped === 0 ? 0 : wrapped;
}

/**
 * Clamps an angle into the slider range [0, 360]. Non-finite input becomes 0.
 * Unlike normalizeAngle this keeps 360 as 360.
 */
export function clampAngle(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  return Math.min(Math.max(deg, 0), 360);
}
