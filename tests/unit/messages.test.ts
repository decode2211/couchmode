import { describe, expect, it } from 'vitest';
import {
  DEFAULT_VIEW_MODE,
  IDLE_STATE,
  isContentRequest,
  isForwardRequest,
  isViewMode,
  needsContentScript,
} from '../../src/shared/messages';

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

  it('is true for changing the view mode', () => {
    expect(needsContentScript({ type: 'cm/mode', mode: 'inplace' })).toBe(true);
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

describe('view mode', () => {
  it('knows the two modes and defaults to fill window', () => {
    expect(isViewMode('fill')).toBe(true);
    expect(isViewMode('inplace')).toBe(true);
    expect(isViewMode('window')).toBe(false);
    expect(isViewMode(undefined)).toBe(false);
    expect(DEFAULT_VIEW_MODE).toBe('fill');
    expect(IDLE_STATE.mode).toBe('fill');
  });

  it('accepts a mode request only with a valid mode', () => {
    expect(isContentRequest({ type: 'cm/mode', mode: 'fill' })).toBe(true);
    expect(isContentRequest({ type: 'cm/mode', mode: 'inplace' })).toBe(true);
    expect(isContentRequest({ type: 'cm/mode', mode: 'nope' })).toBe(false);
    expect(isContentRequest({ type: 'cm/mode' })).toBe(false);
  });
});
