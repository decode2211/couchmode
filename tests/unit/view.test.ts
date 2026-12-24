import { describe, expect, it } from 'vitest';
import { fillTransform, inPlaceTransform, shadowSpread } from '../../src/core/view';

describe('transforms', () => {
  it('builds the in-place transform', () => {
    expect(inPlaceTransform(90, 0.5625)).toBe('rotate(90deg) scale(0.5625)');
  });

  it('centres the player before rotating in fill mode', () => {
    expect(fillTransform(270, 1.125)).toBe('translate(-50%, -50%) rotate(270deg) scale(1.125)');
  });
});

describe('shadowSpread', () => {
  const viewport = { width: 1280, height: 720 };
  const diagonal = Math.hypot(1280, 720);

  it('is the window diagonal when the player is not scaled', () => {
    expect(shadowSpread(viewport, 1)).toBe(Math.ceil(diagonal));
  });

  it('grows as the player shrinks, so the scaled shadow still covers the window', () => {
    for (const scale of [0.25, 0.5, 0.5625, 1, 2]) {
      // After scaling, the spread must still reach at least half the diagonal.
      expect(shadowSpread(viewport, scale) * scale).toBeGreaterThanOrEqual(diagonal / 2);
    }
    expect(shadowSpread(viewport, 0.5)).toBeGreaterThan(shadowSpread(viewport, 1));
  });

  it('stays finite for a degenerate scale', () => {
    for (const scale of [0, -1, NaN, Infinity]) {
      const spread = shadowSpread(viewport, scale);
      expect(Number.isFinite(spread)).toBe(true);
      expect(spread).toBeGreaterThan(0);
    }
  });

  it('handles a zero-sized window', () => {
    expect(shadowSpread({ width: 0, height: 0 }, 1)).toBe(0);
  });
});
