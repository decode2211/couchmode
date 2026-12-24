import { describe, expect, it } from 'vitest';
import { keyboardAngle } from '../../src/popup/slider-keys';

describe('keyboardAngle', () => {
  it('steps one degree with the arrow keys', () => {
    expect(keyboardAngle('ArrowRight', 50)).toBe(51);
    expect(keyboardAngle('ArrowUp', 50)).toBe(51);
    expect(keyboardAngle('ArrowLeft', 50)).toBe(49);
    expect(keyboardAngle('ArrowDown', 50)).toBe(49);
  });

  it('steps fifteen degrees with Page Up and Page Down', () => {
    expect(keyboardAngle('PageUp', 50)).toBe(65);
    expect(keyboardAngle('PageDown', 50)).toBe(35);
  });

  it('jumps to the ends with Home and End', () => {
    expect(keyboardAngle('Home', 200)).toBe(0);
    expect(keyboardAngle('End', 200)).toBe(360);
  });

  it('can step past a snap point instead of being pulled back to it', () => {
    expect(keyboardAngle('ArrowRight', 90)).toBe(91);
    expect(keyboardAngle('ArrowLeft', 90)).toBe(89);
    expect(keyboardAngle('ArrowRight', 0)).toBe(1);
    expect(keyboardAngle('ArrowLeft', 360)).toBe(359);
  });

  it('stops at 0 and 360', () => {
    expect(keyboardAngle('ArrowLeft', 0)).toBe(0);
    expect(keyboardAngle('PageDown', 10)).toBe(0);
    expect(keyboardAngle('ArrowRight', 360)).toBe(360);
    expect(keyboardAngle('PageUp', 355)).toBe(360);
  });

  it('rounds a fractional current value before stepping', () => {
    expect(keyboardAngle('ArrowRight', 50.4)).toBe(51);
    expect(keyboardAngle('ArrowLeft', 50.6)).toBe(50);
  });

  it('ignores other keys', () => {
    expect(keyboardAngle('a', 50)).toBeNull();
    expect(keyboardAngle('Tab', 50)).toBeNull();
    expect(keyboardAngle('Enter', 50)).toBeNull();
  });
});
