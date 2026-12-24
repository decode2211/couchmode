/**
 * Finds the player container to rotate: the outermost ancestor of the video
 * that is still "the player", meaning it has about the same size as the video
 * and holds no other videos. Rotating it carries subtitles and controls along.
 */

export interface Box {
  width: number;
  height: number;
}

export interface AncestorInfo extends Box {
  /** Never include this ancestor (e.g. <body>, or it contains other videos). */
  stop: boolean;
}

export const MAX_LEVELS = 10;

/** Two sizes match when they differ by at most 10%, with a floor of 8px. */
export function sizesMatch(a: number, b: number): boolean {
  return Math.abs(a - b) <= Math.max(8, 0.1 * Math.max(a, b));
}

/**
 * An ancestor with no width or no height although the video has some. That
 * happens when the video inside it is out of flow (position: absolute), as in
 * YouTube's `.html5-video-container`, which is 835x0 around an 835x626 video.
 * Its size says nothing about whether it is the player, so it is skipped over
 * rather than treated as the end of the player.
 */
function isCollapsed(ancestor: Box, video: Box): boolean {
  return (ancestor.width === 0 && video.width > 0) || (ancestor.height === 0 && video.height > 0);
}

/**
 * Given the video's layout box and its ancestors from nearest to farthest,
 * returns the index of the outermost ancestor to rotate, or -1 to rotate the
 * video element itself. Collapsed wrappers are climbed past (but never chosen).
 * Stops at the first other ancestor that is a different size or flagged `stop`.
 */
export function pickContainerIndex(video: Box, ancestors: readonly AncestorInfo[]): number {
  let best = -1;
  for (let i = 0; i < ancestors.length && i < MAX_LEVELS; i++) {
    const a = ancestors[i];
    if (!a || a.stop) break;
    if (isCollapsed(a, video)) continue;
    if (!sizesMatch(a.width, video.width) || !sizesMatch(a.height, video.height)) break;
    best = i;
  }
  return best;
}

/** The element to rotate for this video. */
export function findContainer(video: HTMLVideoElement): HTMLElement {
  const ancestors: HTMLElement[] = [];
  for (
    let el = video.parentElement;
    el && el !== document.body && el !== document.documentElement && ancestors.length < MAX_LEVELS;
    el = el.parentElement
  ) {
    ancestors.push(el);
  }
  const infos: AncestorInfo[] = ancestors.map((el) => ({
    width: el.offsetWidth,
    height: el.offsetHeight,
    stop: el.querySelectorAll('video').length > 1,
  }));
  const index = pickContainerIndex({ width: video.offsetWidth, height: video.offsetHeight }, infos);
  return ancestors[index] ?? video;
}
