// Interim popup: three buttons to try the rotation engine. The full UI comes in Phase 4.

import type { ContentRequest, ContentResponse, ForwardRequest } from '../shared/messages';
import { NO_RESPONSE, readableError } from '../shared/errors';

const status = document.getElementById('status');

function show(text: string, isError = false): void {
  if (!status) return;
  status.textContent = text;
  status.classList.toggle('error', isError);
}

/** Sends a request to the active tab through the service worker. Never throws. */
async function send(request: ContentRequest): Promise<ContentResponse> {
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

document.querySelectorAll<HTMLButtonElement>('button[data-angle]').forEach((button) => {
  button.addEventListener('click', async () => {
    const angle = Number(button.dataset['angle']);
    const response = await send({ type: 'cm/apply', angle });
    if (!response.ok) show(response.error, true);
    else show(response.state.active ? `Rotated to ${response.state.angle}°` : 'Back to normal');
  });
});
