// Interim popup: three buttons to try the rotation engine. The full UI comes in Phase 4.

import { send } from './api';

const status = document.getElementById('status');

function show(text: string, isError = false): void {
  if (!status) return;
  status.textContent = text;
  status.classList.toggle('error', isError);
}

document.querySelectorAll<HTMLButtonElement>('button[data-angle]').forEach((button) => {
  button.addEventListener('click', async () => {
    const angle = Number(button.dataset['angle']);
    const response = await send({ type: 'cm/apply', angle });
    if (!response.ok) show(response.error, true);
    else show(response.state.active ? `Rotated to ${response.state.angle}°` : 'Back to normal');
  });
});
