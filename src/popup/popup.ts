// Interim popup: three buttons to try the rotation engine. The full UI comes in Phase 4.

import type { ContentRequest, ContentResponse, ForwardRequest } from '../shared/messages';

const status = document.getElementById('status');

function show(text: string): void {
  if (status) status.textContent = text;
}

async function send(request: ContentRequest): Promise<ContentResponse> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) return { ok: false, error: 'No active tab.' };
  const message: ForwardRequest = { type: 'cm/forward', tabId: tab.id, request };
  return (await chrome.runtime.sendMessage(message)) as ContentResponse;
}

document.querySelectorAll<HTMLButtonElement>('button[data-angle]').forEach((button) => {
  button.addEventListener('click', async () => {
    const angle = Number(button.dataset['angle']);
    const response = await send({ type: 'cm/apply', angle });
    if (!response.ok) show(response.error);
    else show(response.state.active ? `Rotated to ${response.state.angle}°` : 'Back to normal');
  });
});
