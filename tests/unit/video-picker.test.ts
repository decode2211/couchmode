import { describe, expect, it } from 'vitest';
import { rankCandidates } from '../../src/content/video-picker';

const v = (name: string, visibleArea: number, playing: boolean) => ({ name, visibleArea, playing });

describe('rankCandidates', () => {
  it('prefers a playing video over a larger paused one', () => {
    const ranked = rankCandidates([v('big-paused', 1000, false), v('small-playing', 100, true)]);
    expect(ranked.map((c) => c.name)).toEqual(['small-playing', 'big-paused']);
  });

  it('prefers the larger visible area among playing videos', () => {
    const ranked = rankCandidates([v('a', 100, true), v('b', 500, true), v('c', 300, true)]);
    expect(ranked.map((c) => c.name)).toEqual(['b', 'c', 'a']);
  });

  it('falls back to the largest paused video when none are playing', () => {
    const ranked = rankCandidates([v('a', 100, false), v('b', 500, false)]);
    expect(ranked[0]?.name).toBe('b');
  });

  it('drops videos that are not visible', () => {
    const ranked = rankCandidates([v('hidden', 0, true), v('shown', 10, false)]);
    expect(ranked.map((c) => c.name)).toEqual(['shown']);
  });

  it('returns an empty list when nothing is visible or there are no videos', () => {
    expect(rankCandidates([])).toEqual([]);
    expect(rankCandidates([v('hidden', 0, true)])).toEqual([]);
  });

  it('keeps document order for exact ties', () => {
    const ranked = rankCandidates([v('first', 200, true), v('second', 200, true)]);
    expect(ranked.map((c) => c.name)).toEqual(['first', 'second']);
  });

  it('does not mutate its input', () => {
    const input = [v('a', 1, false), v('b', 2, true)];
    rankCandidates(input);
    expect(input.map((c) => c.name)).toEqual(['a', 'b']);
  });
});
