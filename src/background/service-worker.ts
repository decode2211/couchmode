// MV3 service worker. Keep it stateless: it can be stopped at any time.

import { isForwardRequest, type ContentResponse } from '../shared/messages';
import { sendToTab } from './tab-control';

chrome.runtime.onMessage.addListener(
  (message: unknown, _sender, sendResponse: (response: ContentResponse) => void) => {
    if (!isForwardRequest(message)) return false;
    sendToTab(message.tabId, message.request).then(sendResponse, (error: unknown) =>
      sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) }),
    );
    return true; // respond asynchronously
  },
);
