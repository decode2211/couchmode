/** Turns the errors Chrome's messaging APIs throw into sentences a person can act on. */

export const NO_RESPONSE = 'CouchMode did not get a reply. Close this popup and try again.';

export function readableError(error: unknown): string {
  const raw = error instanceof Error ? error.message : typeof error === 'string' ? error : '';

  if (/Extension context invalidated/i.test(raw)) {
    return 'CouchMode was just updated or reloaded. Close this popup and open it again.';
  }
  if (/Receiving end does not exist|Could not establish connection/i.test(raw)) {
    return "CouchMode's background worker is not responding. Reload the extension at chrome://extensions and try again.";
  }
  if (/message port closed|message channel closed/i.test(raw)) {
    return 'The page closed before it could reply. Try again.';
  }
  if (/No tab with id|tab was closed/i.test(raw)) {
    return 'That tab was closed. Switch to the tab with the video and try again.';
  }
  return raw ? `Something went wrong: ${raw}` : 'Something went wrong. Try again.';
}
