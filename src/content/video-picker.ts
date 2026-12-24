/** Finding the video the user most likely wants to rotate. */

export interface Candidate {
  /** Area of the video that is inside the viewport, in CSS px squared. */
  visibleArea: number;
  playing: boolean;
}

/**
 * Orders candidates best first: playing videos before paused ones, then the
 * largest visible area. Candidates that are not visible at all are dropped.
 * The sort is stable, so ties keep document order.
 */
export function rankCandidates<T extends Candidate>(items: readonly T[]): T[] {
  return items
    .filter((c) => c.visibleArea > 0)
    .map((c, order) => ({ c, order }))
    .sort((a, b) => {
      if (a.c.playing !== b.c.playing) return a.c.playing ? -1 : 1;
      if (a.c.visibleArea !== b.c.visibleArea) return b.c.visibleArea - a.c.visibleArea;
      return a.order - b.order;
    })
    .map(({ c }) => c);
}

export interface VideoEntry extends Candidate {
  el: HTMLVideoElement;
}

export function isPlaying(video: HTMLVideoElement): boolean {
  return !video.paused && !video.ended && video.readyState > 2;
}

function visibleArea(video: HTMLVideoElement): number {
  const style = getComputedStyle(video);
  if (style.display === 'none' || style.visibility === 'hidden') return 0;
  const rect = video.getBoundingClientRect();
  const w = Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0);
  const h = Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0);
  return w > 0 && h > 0 ? w * h : 0;
}

/** Every video in the document, in document order. */
export function collectVideos(root: ParentNode = document): HTMLVideoElement[] {
  return Array.from(root.querySelectorAll('video'));
}

export function describeVideo(el: HTMLVideoElement): VideoEntry {
  return { el, visibleArea: visibleArea(el), playing: isPlaying(el) };
}

/** The best video on the page, or null if none is visible. */
export function pickBestVideo(root: ParentNode = document): HTMLVideoElement | null {
  const ranked = rankCandidates(collectVideos(root).map(describeVideo));
  return ranked[0]?.el ?? null;
}
