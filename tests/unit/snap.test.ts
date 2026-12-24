import { describe, expect, it } from 'vitest';
import { CARDINAL_ANGLES, SNAP_THRESHOLD_DEG, snapAngle } from '../../src/core/snap';

describe('snapAngle', () => {
  it('uses a 5 degree threshold by default', () => {
    expect(SNAP_THRESHOLD_DEG).toBe(5);
    expect(CARDINAL_ANGLES).toEqual([0, 90, 180, 270, 360]);
  });

  it.each(CARDINAL_ANGLES)('leaves %s unchanged', (angle) => {
    expect(snapAngle(angle)).toBe(angle);
  });

  it.each([
    [3, 0],
    [87, 90],
    [93, 90],
    [177, 180],
    [184, 180],
    [266, 270],
    [274, 270],
    [358, 360],
  ])('snaps %s to %s', (input, expected) => {
    expect(snapAngle(input)).toBe(expected);
  });

  describe('boundary at exactly 5 degrees (inclusive)', () => {
    it.each([
      [5, 0],
      [85, 90],
      [95, 90],
      [175, 180],
      [185, 180],
      [265, 270],
      [275, 270],
      [355, 360],
    ])('snaps %s to %s', (input, expected) => {
      expect(snapAngle(input)).toBe(expected);
    });

    it.each([5.01, 84.99, 95.01, 174.99, 185.01, 264.99, 275.01, 354.99])(
      'does not snap %s',
      (input) => {
        expect(snapAngle(input)).toBe(input);
      },
    );
  });

  it('leaves in-between angles alone', () => {
    expect(snapAngle(45)).toBe(45);
    expect(snapAngle(135.5)).toBe(135.5);
    expect(snapAngle(225)).toBe(225);
    expect(snapAngle(300)).toBe(300);
  });

  it('clamps out-of-range input before snapping', () => {
    expect(snapAngle(-3)).toBe(0);
    expect(snapAngle(363)).toBe(360);
    expect(snapAngle(500)).toBe(360);
    expect(snapAngle(-50)).toBe(0);
  });

  it('treats non-finite input as 0', () => {
    expect(snapAngle(NaN)).toBe(0);
  });

  it('honours a custom threshold', () => {
    expect(snapAngle(80, 10)).toBe(90);
    expect(snapAngle(80, 9)).toBe(80);
    expect(snapAngle(3, 0)).toBe(3);
    expect(snapAngle(90, 0)).toBe(90);
  });

  it('picks the nearest target when thresholds overlap', () => {
    expect(snapAngle(100, 60)).toBe(90);
    expect(snapAngle(140, 60)).toBe(180);
  });
});
