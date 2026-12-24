# CouchMode

A browser extension that rotates the video on screen to match the angle of your head, so your laptop can stay flat while you lie down.

> Status: early development. Rotation works from the popup in two view modes. Per-site memory, keyboard shortcuts, the on-video button and the mini control bar are still to come. Netflix and Prime Video are **not yet verified**: see [docs/MANUAL-TESTING.md](docs/MANUAL-TESTING.md).

## What it does

Open the popup on a page with a playing video and pick how you are lying:

- **0° Upright**, **90° Lying on right side**, **270° Lying on left side**, or any angle from 0 to 360 with the slider (it snaps to 0, 90, 180, 270 and 360 within 5°).
- **Fill window** (default): the player turns and fills the window, and the rest of the page is blacked out. Clicks and scrolling outside the player are ignored while it is on.
- **In place**: the player turns inside its own box and the rest of the page stays visible.
- If a page has several videos, a chooser lets you pick which one to rotate.
- Pressing 0° puts the page back exactly as it was, including inline styles and `!important`, and leaves nothing behind.

CouchMode only changes CSS on the page. It never moves the video element in the DOM, never touches the video stream, and makes no network requests.

## Install (load unpacked)

Requires Node 20+.

```powershell
npm install
npm run build
```

Then in Chrome, Edge or Brave:

1. Open `chrome://extensions` (or `edge://extensions`).
2. Turn on **Developer mode**.
3. Click **Load unpacked** and choose the `dist` folder.

## Development

```powershell
npm run typecheck   # tsc --noEmit
npm run lint        # eslint
npm run format      # prettier --write
npm test            # vitest unit tests
npm run test:e2e    # builds dist-e2e/ and runs Playwright against local test pages
npm run build       # builds dist/
```

## License

MIT
