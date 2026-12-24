import { normalizeAngle } from '../core/angle';
import { snapAngle } from '../core/snap';
import {
  IDLE_STATE,
  isViewMode,
  type ContentState,
  type VideoInfo,
  type ViewMode,
} from '../shared/messages';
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
const modeHint = byId('mode-hint');
const modeRadios = Array.from(document.querySelectorAll<HTMLInputElement>('input[name="mode"]'));
const videoSection = byId('video-section');
const videoSelect = byId<HTMLSelectElement>('video');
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
  videoSelect.disabled = !enabled;
  for (const radio of modeRadios) radio.disabled = !enabled;
}

function describeSlider(angle: number): void {
  sliderReadout.textContent = `${angle}°`;
  slider.setAttribute('aria-valuetext', `${angle} degrees`);
}

/** Rebuilt only when the list changes, so an open dropdown is not closed under the user. */
let videoListKey = '';

function describeVideo(video: VideoInfo): string {
  const size = `${video.shownWidth}×${video.shownHeight}`;
  return `Video ${video.index + 1}: ${size}${video.playing ? ', playing' : ''}`;
}

function renderVideos(videos: VideoInfo[]): void {
  const several = videos.length > 1;
  videoSection.hidden = !several;
  if (!several) {
    videoListKey = '';
    return;
  }
  const key = JSON.stringify(videos.map((v) => [v.index, v.shownWidth, v.shownHeight, v.playing]));
  if (key !== videoListKey) {
    videoListKey = key;
    videoSelect.replaceChildren(
      ...videos.map((video) => {
        const option = document.createElement('option');
        option.value = String(video.index);
        option.textContent = describeVideo(video);
        return option;
      }),
    );
  }
  const selected = videos.find((v) => v.selected);
  if (selected) videoSelect.value = String(selected.index);
}

const MODE_NAMES: Record<ViewMode, string> = { fill: 'Fill window', inplace: 'In place' };
const MODE_HINTS: Record<ViewMode, string> = {
  fill: 'The player fills the window and the rest of the page is blacked out.',
  inplace: 'The player turns inside its own box and the rest of the page stays visible.',
};

function renderMode(mode: ViewMode): void {
  for (const radio of modeRadios) radio.checked = radio.value === mode;
  modeHint.textContent = MODE_HINTS[mode];
}

function render(state: ContentState): void {
  known = state;
  renderVideos(state.videos);
  renderMode(state.mode);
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

for (const radio of modeRadios) {
  radio.addEventListener('change', async () => {
    if (!radio.checked || !isViewMode(radio.value)) return;
    const mode = radio.value;
    const response = await send({ type: 'cm/mode', mode });
    if (!response.ok) {
      show(response.error, true);
      render(known);
      return;
    }
    render(response.state);
    show(`View: ${MODE_NAMES[mode].toLowerCase()}.`);
  });
}

videoSelect.addEventListener('change', async () => {
  const index = Number(videoSelect.value);
  const response = await send({ type: 'cm/select', index });
  if (!response.ok) {
    show(response.error, true);
    render(known);
    return;
  }
  render(response.state);
  show(`Using video ${index + 1}.`);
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
