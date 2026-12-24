# CouchMode

A browser extension that rotates the video on screen to match the angle of your head, so your laptop can stay flat while you lie down.

> Status: early development. Basic in-place rotation works from a temporary popup (0°, 90°, 270°). The full popup, fill-window mode, shortcuts and per-site memory are still to come.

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
npm run test:e2e    # builds dist-e2e/ and runs Playwright against a local test page
npm run build       # builds dist/
```

## License

MIT
