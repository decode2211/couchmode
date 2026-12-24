import { IDLE_STATE, type ContentState } from '../shared/messages';
import { send } from './api';

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} is missing from popup.html`);
  return el as T;
}

const current = byId('current');
const statusLine = byId('status');
const angleButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('button[data-angle]'));

/** The last state the page confirmed. The controls snap back to it if a request fails. */
let known: ContentState = IDLE_STATE;

function show(text: string, isError = false): void {
  statusLine.textContent = text;
  statusLine.classList.toggle('error', isError);
}

function setEnabled(enabled: boolean): void {
  for (const button of angleButtons) button.disabled = !enabled;
}

function render(state: ContentState): void {
  known = state;
  current.textContent = `${Math.round(state.angle * 10) / 10}°`;
  for (const button of angleButtons) {
    button.setAttribute('aria-pressed', String(Number(button.dataset['angle']) === state.angle));
  }
}

// Only the newest requested angle matters: while one request is in flight, later
// ones replace each other instead of queueing up.
let pending: { angle: number; announce: boolean } | null = null;
let busy = false;

async function requestAngle(angle: number, announce: boolean): Promise<void> {
  pending = { angle, announce };
  if (busy) return;
  busy = true;
  try {
    while (pending) {
      const { angle: next, announce: say } = pending;
      pending = null;
      const response = await send({ type: 'cm/apply', angle: next });
      if (!response.ok) {
        show(response.error, true);
        render(known);
      } else {
        render(response.state);
        if (say)
          show(response.state.active ? `Rotated to ${response.state.angle}°.` : 'Back to normal.');
      }
    }
  } finally {
    busy = false;
  }
}

for (const button of angleButtons) {
  button.addEventListener('click', () => void requestAngle(Number(button.dataset['angle']), true));
}

async function init(): Promise<void> {
  const response = await send({ type: 'cm/state' });
  if (!response.ok) {
    show(response.error, true);
    setEnabled(false);
    return;
  }
  render(response.state);
  if (response.state.videos.length === 0) {
    show('No video found on this page yet. Start one, then pick an angle.');
  }
}

void init();
