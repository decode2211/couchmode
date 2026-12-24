import { describe, expect, it } from 'vitest';
import { pickContainerIndex, sizesMatch } from '../../src/content/container-finder';

const video = { width: 1280, height: 720 };
const same = { width: 1280, height: 720, stop: false };
const page = { width: 1920, height: 4000, stop: false };

describe('sizesMatch', () => {
  it('matches equal sizes and small differences', () => {
    expect(sizesMatch(1280, 1280)).toBe(true);
    expect(sizesMatch(1280, 1290)).toBe(true);
  });

  it('uses an 8px floor for small elements', () => {
    expect(sizesMatch(40, 47)).toBe(true);
    expect(sizesMatch(40, 49)).toBe(false);
  });

  it('rejects clearly different sizes', () => {
    expect(sizesMatch(1280, 1920)).toBe(false);
  });
});

describe('pickContainerIndex', () => {
  it('returns -1 when the video has no matching ancestor', () => {
    expect(pickContainerIndex(video, [page])).toBe(-1);
    expect(pickContainerIndex(video, [])).toBe(-1);
  });

  it('picks the outermost ancestor that still matches the video size', () => {
    expect(pickContainerIndex(video, [same, same, same, page, same])).toBe(2);
  });

  it('stops at the first ancestor of a different size', () => {
    expect(pickContainerIndex(video, [same, page, same])).toBe(0);
  });

  it('stops at an ancestor flagged stop, even if the size matches', () => {
    expect(pickContainerIndex(video, [same, { ...same, stop: true }, same])).toBe(0);
    expect(pickContainerIndex(video, [{ ...same, stop: true }])).toBe(-1);
  });

  it('tolerates slightly larger wrappers', () => {
    expect(pickContainerIndex(video, [{ width: 1284, height: 724, stop: false }])).toBe(0);
  });

  it('never climbs more than 10 levels', () => {
    expect(
      pickContainerIndex(
        video,
        Array.from({ length: 15 }, () => same),
      ),
    ).toBe(9);
  });

  describe('collapsed wrappers (video is position: absolute inside a zero-height box)', () => {
    const collapsed = { width: 1280, height: 0, stop: false };

    it('climbs past a zero-height wrapper to the player around it', () => {
      // YouTube: video > .html5-video-container (835x0) > #movie_player (835x626)
      expect(pickContainerIndex(video, [collapsed, same])).toBe(1);
    });

    it('climbs past a zero-width wrapper too', () => {
      expect(pickContainerIndex(video, [{ width: 0, height: 720, stop: false }, same])).toBe(1);
    });

    it('never picks the collapsed wrapper itself', () => {
      expect(pickContainerIndex(video, [collapsed])).toBe(-1);
      expect(pickContainerIndex(video, [collapsed, page])).toBe(-1);
    });

    it('keeps climbing through matching ancestors above the player', () => {
      expect(pickContainerIndex(video, [collapsed, same, same, page])).toBe(2);
    });

    it('still stops at an ancestor flagged stop, even past a collapsed one', () => {
      expect(pickContainerIndex(video, [collapsed, { ...same, stop: true }, same])).toBe(-1);
    });

    it('counts collapsed levels toward the 10 level limit', () => {
      const chain = [...Array.from({ length: 9 }, () => collapsed), same, same];
      expect(pickContainerIndex(video, chain)).toBe(9);
    });
  });

  it('handles a zero-sized video by only matching zero-sized ancestors', () => {
    const zero = { width: 0, height: 0 };
    expect(pickContainerIndex(zero, [{ ...zero, stop: false }])).toBe(0);
    expect(pickContainerIndex(zero, [same])).toBe(-1);
  });
});
