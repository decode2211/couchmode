import { normalizeAngle } from '../core/angle';
import { snapAngle } from '../core/snap';
import { IDLE_STATE, type ContentState } from '../shared/messages';
import { send } from './api';
import { keyboardAngle } from './slider-keys';

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} is missing from popup.html`);
  return el as T;
}

const current = byId('current');
const statusLine = byId('status');
const slider = byId<HTMLInputElement>('angle');
const sliderReadout = byId('angle-out');
const angleButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('button[data-angle]'));

/** The last state the page confirmed. The controls snap back to it if a request fails. */
let known: ContentState = IDLE_STATE;

function show(text: string, isError = false): void {
  statusLine.textContent = text;
  statusLine.classList.toggle('error', isError);
}

function setEnabled(enabled: boolean): void {
  for (const button of angleButtons) button.disabled = !enabled;
  slider.disabled = !enabled;
}

function describeSlider(angle: number): void {
  sliderReadout.textContent = `${angle}°`;
  slider.setAttribute('aria-valuetext', `${angle} degrees`);
}

function render(state: ContentState): void {
  known = state;
  current.textContent = `${Math.round(state.angle * 10) / 10}°`;
  for (const button of angleButtons) {
    button.setAttribute('aria-pressed', String(Number(button.dataset['angle']) === state.angle));
  }
  // Keep the thumb where the page says it is, but never fight a drag in progress, and
  // leave 360 alone when the page is at 0 (they mean the same thing).
  if (!pending && normalizeAngle(Number(slider.value)) !== state.angle) {
    slider.value = String(state.angle);
    describeSlider(state.angle);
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

slider.addEventListener('input', () => {
  const raw = Number(slider.value);
  const snapped = snapAngle(raw);
  if (snapped !== raw) slider.value = String(snapped);
  describeSlider(snapped);
  void requestAngle(snapped, false);
});

// 'change' fires when a drag ends: announce the result once, not on every degree.
slider.addEventListener('change', () => void requestAngle(Number(slider.value), true));

slider.addEventListener('keydown', (event) => {
  const next = keyboardAngle(event.key, Number(slider.value));
  if (next === null) return;
  event.preventDefault();
  slider.value = String(next);
  describeSlider(next);
  void requestAngle(next, true);
});

async function init(): Promise<void> {
  const response = await send({ type: 'cm/state' });
  if (!response.ok) {
    show(response.error, true);
    setEnabled(false);
    return;
  }
  render(response.state);
  describeSlider(response.state.angle);
  if (response.state.videos.length === 0) {
    show('No video found on this page yet. Start one, then pick an angle.');
  }
}

void init();
