import {
  IDLE_STATE,
  needsContentScript,
  type ContentRequest,
  type ContentResponse,
} from '../shared/messages';

async function trySend(
  tabId: number,
  request: ContentRequest,
): Promise<ContentResponse | undefined> {
  try {
    return (await chrome.tabs.sendMessage(tabId, request)) as ContentResponse | undefined;
  } catch {
    // "Receiving end does not exist": the content script is not in the tab.
    return undefined;
  }
}

/**
 * Delivers a request to the tab's content script, injecting it first if it is
 * not there yet. Requests that need no script (see needsContentScript) never
 * inject: with no script there is nothing to reset and nothing to report.
 */
export async function sendToTab(tabId: number, request: ContentRequest): Promise<ContentResponse> {
  const first = await trySend(tabId, request);
  if (first) return first;

  if (!needsContentScript(request)) return { ok: true, state: IDLE_STATE };

  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
  } catch {
    return { ok: false, error: "CouchMode can't run on this page." };
  }
  return (await trySend(tabId, request)) ?? { ok: false, error: 'The page did not respond.' };
}
