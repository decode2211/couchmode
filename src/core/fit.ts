/** Sizes are in CSS pixels, angles in degrees (clockwise). */

export interface Size {
  width: number;
  height: number;
}

const isPositive = (n: number): boolean => Number.isFinite(n) && n > 0;

/**
 * Axis-aligned bounding box of a width x height rectangle rotated by `angleDeg`:
 *   w' = |w cos t| + |h sin t|,  h' = |w sin t| + |h cos t|
 */
export function rotatedBounds(width: number, height: number, angleDeg: number): Size {
  const t = (angleDeg * Math.PI) / 180;
  const cos = Math.abs(Math.cos(t));
  const sin = Math.abs(Math.sin(t));
  return {
    width: Math.abs(width) * cos + Math.abs(height) * sin,
    height: Math.abs(width) * sin + Math.abs(height) * cos,
  };
}

/**
 * Scale factor that makes a picture of `picture` size, rotated by `angleDeg`
 * about its centre, just fit inside `box`. May be greater than 1 (the picture is
 * enlarged to fill the box); callers cap it if they do not want that.
 *
 * Pass the real picture size (see containedSize), not the element size, so
 * letterbox bars do not shrink the result.
 *
 * Degenerate input (zero, negative or non-finite sizes, e.g. a video whose
 * metadata has not loaded yet) returns 1, meaning "leave the size alone".
 */
export function fitScale(picture: Size, angleDeg: number, box: Size): number {
  if (
    !isPositive(picture.width) ||
    !isPositive(picture.height) ||
    !isPositive(box.width) ||
    !isPositive(box.height) ||
    !Number.isFinite(angleDeg)
  ) {
    return 1;
  }
  const bounds = rotatedBounds(picture.width, picture.height, angleDeg);
  return Math.min(box.width / bounds.width, box.height / bounds.height);
}

/**
 * The size of the actual picture inside an element showing it with
 * `object-fit: contain`: the element box minus the letterbox or pillarbox bars.
 * If the video size is unknown (metadata not loaded) the whole element box is
 * returned.
 */
export function containedSize(video: Size, element: Size): Size {
  if (!isPositive(element.width) || !isPositive(element.height)) {
    return { width: 0, height: 0 };
  }
  if (!isPositive(video.width) || !isPositive(video.height)) {
    return { width: element.width, height: element.height };
  }
  const scale = Math.min(element.width / video.width, element.height / video.height);
  return { width: video.width * scale, height: video.height * scale };
}
