import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Guards the dark theme's colour contrast (WCAG 2.1 AA: 4.5:1 for text). */

const css = readFileSync('src/popup/popup.css', 'utf8');

function variable(name: string): string {
  const match = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css);
  if (!match?.[1]) throw new Error(`--${name} not found as a #rrggbb colour in popup.css`);
  return match[1];
}

function luminance(hex: string): number {
  const channel = (i: number): number => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

describe('popup colour contrast', () => {
  const bg = variable('bg');
  const panel = variable('panel');

  it.each([
    ['fg', bg],
    ['fg', panel],
    ['muted', bg],
    ['muted', panel],
    ['accent', bg],
    ['accent', panel],
    ['danger', bg],
  ])('--%s on %s is at least 4.5:1', (name, background) => {
    expect(contrast(variable(name), background)).toBeGreaterThanOrEqual(4.5);
  });

  it('the focus ring (accent) is at least 3:1 against the background', () => {
    expect(contrast(variable('accent'), bg)).toBeGreaterThanOrEqual(3);
    expect(contrast(variable('accent'), panel)).toBeGreaterThanOrEqual(3);
  });

  it('computes known reference ratios correctly', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrast('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
  });
});
