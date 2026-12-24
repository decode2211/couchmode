// Content script entry. Injected on demand with chrome.scripting.executeScript.
// Built as a self-contained IIFE (see vite.config.ts).

import { isContentRequest, type ContentRequest, type ContentResponse } from '../shared/messages';
import { RotationController } from './controller';

declare global {
  interface Window {
    __couchmode?: { dispose(): void };
  }
}

// If an earlier copy is still around (re-injection, or an orphan left by an
// extension reload), let it clean up before this copy takes over.
try {
  window.__couchmode?.dispose();
} catch {
  /* the old copy's extension context may be gone */
}

const controller = new RotationController();

function handle(request: ContentRequest): ContentResponse {
  try {
    switch (request.type) {
      case 'cm/apply':
        controller.apply(request.angle);
        break;
      case 'cm/reset':
        controller.reset();
        break;
      case 'cm/select':
        controller.selectVideo(request.index);
        break;
      case 'cm/mode':
        controller.setMode(request.mode);
        break;
      case 'cm/state':
        break;
    }
    return { ok: true, state: controller.getState() };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

const listener = (
  message: unknown,
  _sender: chrome.runtime.MessageSender,
  sendResponse: (response: ContentResponse) => void,
): boolean => {
  if (!isContentRequest(message)) return false;
  sendResponse(handle(message));
  return false;
};

chrome.runtime.onMessage.addListener(listener);

window.__couchmode = {
  dispose() {
    controller.dispose();
    try {
      chrome.runtime.onMessage.removeListener(listener);
    } catch {
      /* ignore */
    }
  },
};
