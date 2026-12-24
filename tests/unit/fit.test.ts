import { describe, expect, it } from 'vitest';
import { containedSize, fitScale, rotatedBounds } from '../../src/core/fit';

const HD = { width: 1920, height: 1080 };

describe('rotatedBounds', () => {
  it('is unchanged at 0 and 360', () => {
    for (const angle of [0, 360]) {
      const b = rotatedBounds(200, 100, angle);
      expect(b.width).toBeCloseTo(200, 9);
      expect(b.height).toBeCloseTo(100, 9);
    }
  });

  it('swaps width and height at 90 and 270', () => {
    for (const angle of [90, 270]) {
      const b = rotatedBounds(200, 100, angle);
      expect(b.width).toBeCloseTo(100, 9);
      expect(b.height).toBeCloseTo(200, 9);
    }
  });

  it('is unchanged at 180', () => {
    const b = rotatedBounds(200, 100, 180);
    expect(b.width).toBeCloseTo(200, 9);
    expect(b.height).toBeCloseTo(100, 9);
  });

  it('matches the formula at 30 degrees', () => {
    const b = rotatedBounds(200, 100, 30);
    expect(b.width).toBeCloseTo(200 * Math.cos(Math.PI / 6) + 100 * 0.5, 9);
    expect(b.height).toBeCloseTo(200 * 0.5 + 100 * Math.cos(Math.PI / 6), 9);
  });

  it('is the diagonal of a square at 45 degrees', () => {
    const b = rotatedBounds(100, 100, 45);
    expect(b.width).toBeCloseTo(Math.hypot(100, 100), 9);
    expect(b.height).toBeCloseTo(Math.hypot(100, 100), 9);
  });

  it('is symmetric for negative angles', () => {
    const a = rotatedBounds(200, 100, -30);
    const b = rotatedBounds(200, 100, 30);
    expect(a.width).toBeCloseTo(b.width, 9);
    expect(a.height).toBeCloseTo(b.height, 9);
  });

  it('returns zero for a zero-sized picture', () => {
    expect(rotatedBounds(0, 0, 37)).toEqual({ width: 0, height: 0 });
  });
});

describe('fitScale', () => {
  describe('cardinal angles, 16:9 picture in a 16:9 box', () => {
    it('is 1 at 0, 180 and 360', () => {
      for (const angle of [0, 180, 360]) {
        expect(fitScale(HD, angle, HD)).toBeCloseTo(1, 9);
      }
    });

    it('is 9/16 at 90 and 270', () => {
      for (const angle of [90, 270]) {
        expect(fitScale(HD, angle, HD)).toBeCloseTo(1080 / 1920, 9);
      }
    });
  });

  it('scales a rotated picture up to fill a portrait box', () => {
    // 1080x1920 portrait box: a 90 degree turn makes the picture fill it exactly.
    expect(fitScale(HD, 90, { width: 1080, height: 1920 })).toBeCloseTo(1, 9);
    expect(fitScale(HD, 270, { width: 1080, height: 1920 })).toBeCloseTo(1, 9);
  });

  it('scales down into a smaller box and up into a larger one', () => {
    expect(fitScale(HD, 0, { width: 960, height: 540 })).toBeCloseTo(0.5, 9);
    expect(fitScale(HD, 0, { width: 3840, height: 2160 })).toBeCloseTo(2, 9);
  });

  it('is limited by the tighter dimension', () => {
    // 100x100 in a wide box: height is the constraint.
    expect(fitScale({ width: 100, height: 100 }, 0, { width: 1000, height: 200 })).toBeCloseTo(
      2,
      9,
    );
    expect(fitScale({ width: 100, height: 100 }, 0, { width: 200, height: 1000 })).toBeCloseTo(
      2,
      9,
    );
  });

  it('handles in-between angles', () => {
    expect(fitScale({ width: 100, height: 100 }, 45, { width: 100, height: 100 })).toBeCloseTo(
      Math.SQRT1_2,
      9,
    );
    // 200x100 at 30 degrees in 400x300: bounds 223.2 x 186.6, height is tighter.
    expect(fitScale({ width: 200, height: 100 }, 30, { width: 400, height: 300 })).toBeCloseTo(
      1.6077,
      3,
    );
  });

  it('is the same for an angle and its mirror or full-turn equivalents', () => {
    const box = { width: 800, height: 600 };
    const pic = { width: 640, height: 360 };
    expect(fitScale(pic, -30, box)).toBeCloseTo(fitScale(pic, 30, box), 9);
    expect(fitScale(pic, 390, box)).toBeCloseTo(fitScale(pic, 30, box), 9);
    expect(fitScale(pic, 150, box)).toBeCloseTo(fitScale(pic, 30, box), 9);
  });

  it('always fits the rotated picture inside the box and touches at least one edge', () => {
    const box = { width: 1366, height: 768 };
    const pic = { width: 1280, height: 720 };
    for (let angle = 0; angle <= 360; angle += 7.5) {
      const s = fitScale(pic, angle, box);
      const b = rotatedBounds(pic.width * s, pic.height * s, angle);
      expect(b.width).toBeLessThanOrEqual(box.width + 1e-6);
      expect(b.height).toBeLessThanOrEqual(box.height + 1e-6);
      const touches =
        Math.abs(b.width - box.width) < 1e-6 || Math.abs(b.height - box.height) < 1e-6;
      expect(touches).toBe(true);
    }
  });

  describe('zero-sized and invalid input returns 1', () => {
    const box = { width: 800, height: 600 };

    it('zero-sized picture (metadata not loaded)', () => {
      expect(fitScale({ width: 0, height: 0 }, 90, box)).toBe(1);
      expect(fitScale({ width: 0, height: 1080 }, 90, box)).toBe(1);
      expect(fitScale({ width: 1920, height: 0 }, 90, box)).toBe(1);
    });

    it('zero-sized box', () => {
      expect(fitScale(HD, 90, { width: 0, height: 0 })).toBe(1);
      expect(fitScale(HD, 90, { width: 800, height: 0 })).toBe(1);
    });

    it('negative, NaN or infinite sizes and angles', () => {
      expect(fitScale({ width: -1, height: 10 }, 0, box)).toBe(1);
      expect(fitScale({ width: NaN, height: 10 }, 0, box)).toBe(1);
      expect(fitScale(HD, 0, { width: Infinity, height: 600 })).toBe(1);
      expect(fitScale(HD, NaN, box)).toBe(1);
      expect(fitScale(HD, Infinity, box)).toBe(1);
    });
  });
});

describe('containedSize', () => {
  it('pillarboxes a narrow video in a wide element', () => {
    // 4:3 video in a 16:9 element: height-limited.
    const s = containedSize({ width: 640, height: 480 }, { width: 1920, height: 1080 });
    expect(s.width).toBeCloseTo(1440, 9);
    expect(s.height).toBeCloseTo(1080, 9);
  });

  it('letterboxes a wide video in a tall element', () => {
    // 16:9 video in a 4:3 element: width-limited.
    const s = containedSize({ width: 1920, height: 1080 }, { width: 800, height: 600 });
    expect(s.width).toBeCloseTo(800, 9);
    expect(s.height).toBeCloseTo(450, 9);
  });

  it('fills the element when the aspect ratios match', () => {
    const s = containedSize({ width: 1280, height: 720 }, { width: 1920, height: 1080 });
    expect(s.width).toBeCloseTo(1920, 9);
    expect(s.height).toBeCloseTo(1080, 9);
  });

  it('falls back to the element size when the video size is unknown', () => {
    expect(containedSize({ width: 0, height: 0 }, { width: 800, height: 600 })).toEqual({
      width: 800,
      height: 600,
    });
  });

  it('returns zero for a zero-sized element', () => {
    expect(containedSize({ width: 1920, height: 1080 }, { width: 0, height: 0 })).toEqual({
      width: 0,
      height: 0,
    });
  });

  it('feeds fitScale so letterbox bars do not shrink the rotated picture', () => {
    // A 4:3 video in a 16:9 window is really 1440x1080; rotated 90 degrees it is
    // 1080 wide x 1440 tall, which needs 1080/1440 to fit the 1080 high window.
    // Using the element size (1920x1080) would give 1080/1920 and waste space.
    const win = { width: 1920, height: 1080 };
    const picture = containedSize({ width: 640, height: 480 }, win);
    expect(fitScale(picture, 90, win)).toBeCloseTo(1080 / 1440, 9);
    expect(fitScale(win, 90, win)).toBeCloseTo(1080 / 1920, 9);
  });
});
