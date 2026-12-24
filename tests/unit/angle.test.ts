import { describe, expect, it } from 'vitest';
import { clampAngle, normalizeAngle } from '../../src/core/angle';

describe('normalizeAngle', () => {
  it.each([
    [0, 0],
    [90, 90],
    [180, 180],
    [270, 270],
    [359.5, 359.5],
  ])('keeps %s in range as %s', (input, expected) => {
    expect(normalizeAngle(input)).toBe(expected);
  });

  it('wraps 360 to 0', () => {
    expect(normalizeAngle(360)).toBe(0);
  });

  it('wraps angles above 360', () => {
    expect(normalizeAngle(450)).toBe(90);
    expect(normalizeAngle(720)).toBe(0);
    expect(normalizeAngle(725)).toBe(5);
  });

  it('wraps negative angles clockwise-equivalent', () => {
    expect(normalizeAngle(-90)).toBe(270);
    expect(normalizeAngle(-360)).toBe(0);
    expect(normalizeAngle(-450)).toBe(270);
  });

  it('never returns -0', () => {
    expect(Object.is(normalizeAngle(-0), 0)).toBe(true);
    expect(Object.is(normalizeAngle(-360), 0)).toBe(true);
  });

  it('never returns 360 for tiny negative input', () => {
    expect(normalizeAngle(-1e-20)).toBe(0);
  });

  it('treats non-finite input as 0', () => {
    expect(normalizeAngle(NaN)).toBe(0);
    expect(normalizeAngle(Infinity)).toBe(0);
    expect(normalizeAngle(-Infinity)).toBe(0);
  });
});

describe('clampAngle', () => {
  it('keeps values inside 0..360, including 360', () => {
    expect(clampAngle(0)).toBe(0);
    expect(clampAngle(123.4)).toBe(123.4);
    expect(clampAngle(360)).toBe(360);
  });

  it('clamps out-of-range values', () => {
    expect(clampAngle(-10)).toBe(0);
    expect(clampAngle(361)).toBe(360);
    expect(clampAngle(1000)).toBe(360);
  });

  it('treats non-finite input as 0', () => {
    expect(clampAngle(NaN)).toBe(0);
    expect(clampAngle(Infinity)).toBe(0);
  });
});
