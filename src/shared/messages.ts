import { normalizeAngle } from '../core/angle';

/** Messages between the popup, the service worker and the content script. */

export interface VideoInfo {
  /** Position in document order. Stable while the page does not add or remove videos. */
  index: number;
  /** Intrinsic size of the media, 0 until metadata has loaded. */
  width: number;
  height: number;
  /** Size the video is shown at on the page, in CSS px. */
  shownWidth: number;
  shownHeight: number;
  playing: boolean;
  /** True for the video that is (or would be) rotated. */
  selected: boolean;
}

/**
 * How a rotated video is shown.
 *  - fill:    the player fills the window and the rest of the page is blacked out.
 *  - inplace: the player is rotated inside its own box and the page stays visible.
 */
export type ViewMode = 'fill' | 'inplace';
export const DEFAULT_VIEW_MODE: ViewMode = 'fill';

export const isViewMode = (v: unknown): v is ViewMode => v === 'fill' || v === 'inplace';

export interface ContentState {
  /** Current angle in [0, 360). 0 when nothing is rotated. */
  angle: number;
  active: boolean;
  mode: ViewMode;
  videos: VideoInfo[];
}

export const IDLE_STATE: ContentState = {
  angle: 0,
  active: false,
  mode: DEFAULT_VIEW_MODE,
  videos: [],
};

/** Popup or worker -> content script. */
export type ContentRequest =
  | { type: 'cm/apply'; angle: number }
  | { type: 'cm/reset' }
  | { type: 'cm/state' }
  | { type: 'cm/select'; index: number }
  | { type: 'cm/mode'; mode: ViewMode };

export type ContentResponse = { ok: true; state: ContentState } | { ok: false; error: string };

/** Popup -> service worker: deliver a request to a tab, injecting the content script if needed. */
export interface ForwardRequest {
  type: 'cm/forward';
  tabId: number;
  request: ContentRequest;
}

/**
 * True if delivering this request needs the content script to be in the page.
 * Resetting, and rotating to 0 degrees (which is a reset), must work and never
 * inject anything on pages where the script was never added. A state request does
 * inject: the popup asks for state when it opens, to show the current angle and
 * list the page's videos. The script is inert until it is told to rotate.
 */
export function needsContentScript(request: ContentRequest): boolean {
  switch (request.type) {
    case 'cm/reset':
      return false;
    case 'cm/apply':
      return normalizeAngle(request.angle) !== 0;
    case 'cm/state':
    case 'cm/select':
    case 'cm/mode':
      return true;
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

export function isContentRequest(v: unknown): v is ContentRequest {
  if (!isObject(v)) return false;
  switch (v['type']) {
    case 'cm/apply':
      return typeof v['angle'] === 'number';
    case 'cm/select':
      return typeof v['index'] === 'number';
    case 'cm/mode':
      return isViewMode(v['mode']);
    case 'cm/reset':
    case 'cm/state':
      return true;
    default:
      return false;
  }
}

export function isForwardRequest(v: unknown): v is ForwardRequest {
  return (
    isObject(v) &&
    v['type'] === 'cm/forward' &&
    typeof v['tabId'] === 'number' &&
    isContentRequest(v['request'])
  );
}
