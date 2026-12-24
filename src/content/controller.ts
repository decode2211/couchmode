import { normalizeAngle } from '../core/angle';
import { containedSize, fitScale, type Size } from '../core/fit';
import { fillTransform, inPlaceTransform, shadowSpread } from '../core/view';
import {
  DEFAULT_VIEW_MODE,
  type ContentState,
  type VideoInfo,
  type ViewMode,
} from '../shared/messages';
import { ancestorsOf, neutralizers, readAncestorStyle } from './ancestors';
import { findContainer } from './container-finder';
import { blockOutside } from './outside-blocker';
import { StyleRecorder } from './style-recorder';
import { collectVideos, describeVideo, pickBestVideo } from './video-picker';

/** The largest z-index a browser accepts. */
const MAX_Z_INDEX = '2147483647';

/** How long the window must stop resizing before fill mode re-measures the player. */
const RESIZE_SETTLE_MS = 150;

/**
 * Rotates the player container of one video, in one of two ways:
 *
 *  - in place: the container keeps its place and box on the page; the rotated
 *    picture is scaled to fit inside that box.
 *  - fill window: the container becomes `position: fixed`, centred, pinned to the size
 *    it had on the page, and rotated and scaled to fit the window. A black box-shadow
 *    blacks out the rest of the page, and clicks outside the player are swallowed.
 *    Ancestors that would break `position: fixed` or trap the player in a lower
 *    stacking layer are neutralised (see ancestors.ts). The video element is never
 *    moved in the DOM.
 *
 * Everything is written through the StyleRecorder, so reset() restores it exactly.
 */
export class RotationController {
  private readonly recorder = new StyleRecorder();
  private angle = 0;
  private mode: ViewMode = DEFAULT_VIEW_MODE;
  private video: HTMLVideoElement | null = null;
  private container: HTMLElement | null = null;
  /** The video the user chose explicitly; wins over automatic picking. */
  private chosen: HTMLVideoElement | null = null;
  /** Fill mode: the container's layout size before it was taken out of the page flow. */
  private natural: Size | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private stopBlocking: (() => void) | null = null;
  private settleTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly onVideoEvent = (): void => this.layout();
  private readonly onWindowResize = (): void => {
    this.layout();
    if (this.mode === 'fill') this.scheduleRebuild();
  };

  get active(): boolean {
    return this.angle !== 0;
  }

  /** Rotates to `angleDeg`. 0 (or 360) restores the page. Throws if there is no video. */
  apply(angleDeg: number): void {
    const angle = normalizeAngle(angleDeg);
    if (angle === 0) {
      this.reset();
      return;
    }

    const video = this.chooseVideo();
    if (!video) throw new Error('No visible video found on this page.');

    try {
      if (video !== this.video) {
        this.reset();
        this.video = video;
        this.container = findContainer(video);
        this.angle = angle;
        this.watch(video);
        this.engage();
      }
      this.angle = angle;
      this.layout();
    } catch (error) {
      // Never leave the page half-changed.
      this.reset();
      throw error;
    }
  }

  /** Restores every style we changed and stops watching. */
  reset(): void {
    this.unwatch();
    this.disengage();
    this.angle = 0;
    this.video = null;
    this.container = null;
  }

  /** Chooses how the video is shown. Switches immediately if a video is rotated. */
  setMode(mode: ViewMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    if (this.active) this.rebuild();
  }

  /** Picks which video to rotate by its index in `getState().videos`. */
  selectVideo(index: number): void {
    const video = collectVideos()[index];
    if (!video) throw new Error('That video is no longer on the page.');
    this.chosen = video;
    if (this.active) this.apply(this.angle);
  }

  getState(): ContentState {
    const current = this.chooseVideo();
    const videos: VideoInfo[] = collectVideos().map((el, index) => {
      const entry = describeVideo(el);
      return {
        index,
        width: el.videoWidth,
        height: el.videoHeight,
        shownWidth: el.offsetWidth,
        shownHeight: el.offsetHeight,
        playing: entry.playing,
        selected: el === current,
      };
    });
    return { angle: this.angle, active: this.active, mode: this.mode, videos };
  }

  dispose(): void {
    this.reset();
    this.chosen = null;
  }

  private chooseVideo(): HTMLVideoElement | null {
    if (this.chosen?.isConnected) return this.chosen;
    this.chosen = null;
    // Stay on the video we are already rotating even if ranking would change.
    if (this.video?.isConnected) return this.video;
    return pickBestVideo();
  }

  /** Puts the page into the current mode's static setup (everything but the angle). */
  private engage(): void {
    const { container } = this;
    if (!container || this.mode !== 'fill') return;

    // Measure before anything changes: this is the size the player has on the page.
    this.natural = { width: container.offsetWidth, height: container.offsetHeight };

    // Read every ancestor first, then write, so one change cannot skew the next read.
    const plans = ancestorsOf(container).map(
      (ancestor) => [ancestor, neutralizers(readAncestorStyle(ancestor))] as const,
    );
    for (const [ancestor, declarations] of plans) {
      if (declarations.length === 0) continue;
      for (const [property, value] of declarations) this.recorder.set(ancestor, property, value);
      // Last, so it is restored last: no fade while the other properties come back.
      this.recorder.set(ancestor, 'transition', 'none');
    }

    const set = (property: string, value: string): void =>
      this.recorder.set(container, property, value);
    set('box-sizing', 'border-box');
    set('position', 'fixed');
    set('top', '50%');
    set('left', '50%');
    set('right', 'auto');
    set('bottom', 'auto');
    // Longhands only: removing a shorthand on restore would also drop inline longhands.
    for (const side of ['top', 'right', 'bottom', 'left']) set(`margin-${side}`, '0');
    set('width', `${this.natural.width}px`);
    set('height', `${this.natural.height}px`);
    set('max-width', 'none');
    set('max-height', 'none');
    set('min-width', '0');
    set('min-height', '0');
    set('z-index', MAX_Z_INDEX);
    set('translate', 'none');
    set('rotate', 'none');
    set('scale', 'none');
    set('transform-origin', '50% 50%');

    this.stopBlocking = blockOutside(container);
  }

  /** Undoes engage() and everything layout() wrote. */
  private disengage(): void {
    this.stopBlocking?.();
    this.stopBlocking = null;
    clearTimeout(this.settleTimer);
    this.natural = null;
    this.recorder.restoreAll();
  }

  /** Restores the page and sets it up again, re-measuring the player. */
  private rebuild(): void {
    if (!this.active || !this.container) return;
    try {
      this.disengage();
      this.engage();
      this.layout();
    } catch (error) {
      this.reset();
      throw error;
    }
  }

  private scheduleRebuild(): void {
    clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => this.rebuild(), RESIZE_SETTLE_MS);
  }

  private viewportSize(): Size {
    const root = document.documentElement;
    return {
      width: root.clientWidth || window.innerWidth,
      height: root.clientHeight || window.innerHeight,
    };
  }

  /** (Re)computes and writes the transform from current layout sizes. */
  private layout(): void {
    const { video, container } = this;
    if (!video || !container || this.angle === 0) return;
    if (!video.isConnected || !container.isConnected) {
      this.reset();
      return;
    }
    // offsetWidth/Height are layout sizes, so they ignore our own transform.
    const picture = containedSize(
      { width: video.videoWidth, height: video.videoHeight },
      { width: video.offsetWidth, height: video.offsetHeight },
    );

    if (this.mode === 'fill') {
      const viewport = this.viewportSize();
      const scale = fitScale(picture, this.angle, viewport);
      this.recorder.set(container, 'transform', fillTransform(this.angle, scale));
      this.recorder.set(container, 'box-shadow', `0 0 0 ${shadowSpread(viewport, scale)}px #000`);
    } else {
      const box = { width: container.offsetWidth, height: container.offsetHeight };
      const scale = fitScale(picture, this.angle, box);
      this.recorder.set(container, 'transform-origin', '50% 50%');
      this.recorder.set(container, 'transform', inPlaceTransform(this.angle, scale));
    }
    // Written last, so it is restored last: our changes never animate in or out.
    this.recorder.set(container, 'transition', 'none');
  }

  private watch(video: HTMLVideoElement): void {
    const { container } = this;
    this.resizeObserver = new ResizeObserver(() => this.layout());
    if (container) this.resizeObserver.observe(container);
    this.resizeObserver.observe(video);
    video.addEventListener('loadedmetadata', this.onVideoEvent);
    video.addEventListener('resize', this.onVideoEvent);
    window.addEventListener('resize', this.onWindowResize);
  }

  private unwatch(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.video?.removeEventListener('loadedmetadata', this.onVideoEvent);
    this.video?.removeEventListener('resize', this.onVideoEvent);
    window.removeEventListener('resize', this.onWindowResize);
  }
}
