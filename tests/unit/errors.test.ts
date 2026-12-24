import { describe, expect, it } from 'vitest';
import { NO_RESPONSE, readableError } from '../../src/shared/errors';

describe('readableError', () => {
  it.each([
    ['Could not establish connection. Receiving end does not exist.', /background worker/],
    ['Receiving end does not exist', /background worker/],
    ['Extension context invalidated.', /reloaded/],
    [
      'The message port closed before a response was received.',
      /page closed before it could reply/,
    ],
    [
      'A listener indicated an asynchronous response by returning true, but the message channel closed before a response was received',
      /page closed before it could reply/,
    ],
    ['No tab with id: 42.', /tab was closed/],
  ])('explains %j', (message, expected) => {
    expect(readableError(new Error(message))).toMatch(expected);
  });

  it('never shows raw Chrome wording for the known cases', () => {
    expect(
      readableError(new Error('Could not establish connection. Receiving end does not exist.')),
    ).not.toMatch(/Receiving end/);
  });

  it('passes unknown errors through with a prefix', () => {
    expect(readableError(new Error('boom'))).toBe('Something went wrong: boom');
  });

  it('accepts a plain string', () => {
    expect(readableError('Extension context invalidated.')).toMatch(/reloaded/);
  });

  it('handles values that are not errors', () => {
    expect(readableError(undefined)).toBe('Something went wrong. Try again.');
    expect(readableError(null)).toBe('Something went wrong. Try again.');
    expect(readableError({ code: 1 })).toBe('Something went wrong. Try again.');
  });

  it('has a message for a missing reply', () => {
    expect(NO_RESPONSE).toMatch(/did not get a reply/);
  });
});
