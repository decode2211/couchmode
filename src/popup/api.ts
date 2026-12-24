import { NO_RESPONSE, readableError } from '../shared/errors';
import type { ContentRequest, ContentResponse, ForwardRequest } from '../shared/messages';

/** Sends a request to the active tab through the service worker. Never throws. */
export async function send(request: ContentRequest): Promise<ContentResponse> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id === undefined) return { ok: false, error: 'There is no active tab to rotate.' };
    const message: ForwardRequest = { type: 'cm/forward', tabId: tab.id, request };
    const response = (await chrome.runtime.sendMessage(message)) as ContentResponse | undefined;
    return response ?? { ok: false, error: NO_RESPONSE };
  } catch (error) {
    return { ok: false, error: readableError(error) };
  }
}
