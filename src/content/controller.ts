import { normalizeAngle } from '../core/angle';
import { containedSize, fitScale } from '../core/fit';
import {
  DEFAULT_VIEW_MODE,
  type ContentState,
  type VideoInfo,
  type ViewMode,
} from '../shared/messages';
import { findContainer } from './container-finder';
import { StyleRecorder } from './style-recorder';
import { collectVideos, describeVideo, pickBestVideo } from './video-picker';

/**
 * Rotates the player container of one video. For now the rotation happens in
 * place: the container keeps its box, and the rotated picture is scaled to fit
 * it. Fill-window mode arrives in a later phase.
 */
export class RotationController {
  private readonly recorder = new StyleRecorder();
  private angle = 0;
  private mode: ViewMode = DEFAULT_VIEW_MODE;
  private video: HTMLVideoElement | null = null;
  private container: HTMLElement | null = null;
  /** The video the user chose explicitly; wins over automatic picking. */
  private chosen: HTMLVideoElement | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private readonly onVideoEvent = (): void => this.layout();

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

    if (video !== this.video) {
      this.reset();
      this.video = video;
      this.container = findContainer(video);
      this.watch(video, this.container);
    }
    this.angle = angle;
    this.layout();
  }

  /** Restores every style we changed and stops watching. */
  reset(): void {
    this.unwatch();
    this.recorder.restoreAll();
    this.angle = 0;
    this.video = null;
    this.container = null;
  }

  /** Chooses how the video is shown. Takes effect on the next layout. */
  setMode(mode: ViewMode): void {
    this.mode = mode;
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

  /** (Re)computes and writes the transform from current layout sizes. */
  private layout(): void {
    const { video, container } = this;
    if (!video || !container || this.angle === 0) return;
    if (!video.isConnected || !container.isConnected) {
      this.reset();
      return;
    }
    // offsetWidth/Height are layout sizes, so they ignore our own transform.
    const box = { width: container.offsetWidth, height: container.offsetHeight };
    const picture = containedSize(
      { width: video.videoWidth, height: video.videoHeight },
      { width: video.offsetWidth, height: video.offsetHeight },
    );
    const scale = fitScale(picture, this.angle, box);
    this.recorder.set(container, 'transform-origin', '50% 50%');
    this.recorder.set(container, 'transform', `rotate(${this.angle}deg) scale(${scale})`);
  }

  private watch(video: HTMLVideoElement, container: HTMLElement): void {
    this.resizeObserver = new ResizeObserver(() => this.layout());
    this.resizeObserver.observe(container);
    this.resizeObserver.observe(video);
    video.addEventListener('loadedmetadata', this.onVideoEvent);
    video.addEventListener('resize', this.onVideoEvent);
  }

  private unwatch(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.video?.removeEventListener('loadedmetadata', this.onVideoEvent);
    this.video?.removeEventListener('resize', this.onVideoEvent);
  }
}
