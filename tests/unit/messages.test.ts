import { describe, expect, it } from 'vitest';
import { isContentRequest, isForwardRequest, needsContentScript } from '../../src/shared/messages';

describe('needsContentScript', () => {
  it('is false for reset, which is harmless on a page with no script', () => {
    expect(needsContentScript({ type: 'cm/reset' })).toBe(false);
  });

  it('is false for rotating to 0 or 360 degrees, which is a reset', () => {
    expect(needsContentScript({ type: 'cm/apply', angle: 0 })).toBe(false);
    expect(needsContentScript({ type: 'cm/apply', angle: 360 })).toBe(false);
    expect(needsContentScript({ type: 'cm/apply', angle: -360 })).toBe(false);
    expect(needsContentScript({ type: 'cm/apply', angle: NaN })).toBe(false);
  });

  it('is true for any real rotation', () => {
    for (const angle of [90, 180, 270, 45, 359.9, -90]) {
      expect(needsContentScript({ type: 'cm/apply', angle })).toBe(true);
    }
  });

  it('is true for choosing a video', () => {
    expect(needsContentScript({ type: 'cm/select', index: 0 })).toBe(true);
  });

  it('is true for state, which the popup asks for on open to list the videos', () => {
    expect(needsContentScript({ type: 'cm/state' })).toBe(true);
  });
});

describe('message guards', () => {
  it('accepts every valid content request', () => {
    expect(isContentRequest({ type: 'cm/apply', angle: 90 })).toBe(true);
    expect(isContentRequest({ type: 'cm/reset' })).toBe(true);
    expect(isContentRequest({ type: 'cm/state' })).toBe(true);
    expect(isContentRequest({ type: 'cm/select', index: 2 })).toBe(true);
  });

  it('rejects malformed content requests', () => {
    expect(isContentRequest(null)).toBe(false);
    expect(isContentRequest('cm/reset')).toBe(false);
    expect(isContentRequest({ type: 'cm/apply' })).toBe(false);
    expect(isContentRequest({ type: 'cm/apply', angle: '90' })).toBe(false);
    expect(isContentRequest({ type: 'cm/select' })).toBe(false);
    expect(isContentRequest({ type: 'other' })).toBe(false);
  });

  it('accepts a forward request only with a numeric tab id and a valid request', () => {
    expect(isForwardRequest({ type: 'cm/forward', tabId: 1, request: { type: 'cm/reset' } })).toBe(
      true,
    );
    expect(
      isForwardRequest({ type: 'cm/forward', tabId: '1', request: { type: 'cm/reset' } }),
    ).toBe(false);
    expect(isForwardRequest({ type: 'cm/forward', tabId: 1, request: { type: 'nope' } })).toBe(
      false,
    );
    expect(isForwardRequest({ type: 'cm/reset' })).toBe(false);
  });
});
