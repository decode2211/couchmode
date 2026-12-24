import { clampAngle } from '../core/angle';

export const SMALL_STEP_DEG = 1;
export const LARGE_STEP_DEG = 15;

/**
 * The angle a key press moves the slider to, or null if the key is not one the
 * slider handles. Keyboard steps never snap: the drag snap (within 5 degrees of
 * 0, 90, 180, 270 or 360) would pull 91 straight back to 90 and make it
 * impossible to step past a snap point with the arrow keys.
 */
export function keyboardAngle(key: string, current: number): number | null {
  const angle = Math.round(clampAngle(current));
  switch (key) {
    case 'ArrowRight':
    case 'ArrowUp':
      return clampAngle(angle + SMALL_STEP_DEG);
    case 'ArrowLeft':
    case 'ArrowDown':
      return clampAngle(angle - SMALL_STEP_DEG);
    case 'PageUp':
      return clampAngle(angle + LARGE_STEP_DEG);
    case 'PageDown':
      return clampAngle(angle - LARGE_STEP_DEG);
    case 'Home':
      return 0;
    case 'End':
      return 360;
    default:
      return null;
  }
}
