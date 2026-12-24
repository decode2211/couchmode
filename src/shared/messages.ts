/** Messages between the popup, the service worker and the content script. */

export interface VideoInfo {
  /** Position in document order. Stable while the page does not add or remove videos. */
  index: number;
  width: number;
  height: number;
  playing: boolean;
  /** True for the video that is (or would be) rotated. */
  selected: boolean;
}

export interface ContentState {
  /** Current angle in [0, 360). 0 when nothing is rotated. */
  angle: number;
  active: boolean;
  videos: VideoInfo[];
}

export const IDLE_STATE: ContentState = { angle: 0, active: false, videos: [] };

/** Popup or worker -> content script. */
export type ContentRequest =
  | { type: 'cm/apply'; angle: number }
  | { type: 'cm/reset' }
  | { type: 'cm/state' }
  | { type: 'cm/select'; index: number };

export type ContentResponse = { ok: true; state: ContentState } | { ok: false; error: string };

/** Popup -> service worker: deliver a request to a tab, injecting the content script if needed. */
export interface ForwardRequest {
  type: 'cm/forward';
  tabId: number;
  request: ContentRequest;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

export function isContentRequest(v: unknown): v is ContentRequest {
  if (!isObject(v)) return false;
  switch (v['type']) {
    case 'cm/apply':
      return typeof v['angle'] === 'number';
    case 'cm/select':
      return typeof v['index'] === 'number';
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
