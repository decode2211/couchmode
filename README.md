# CouchMode

A browser extension that rotates the video on screen to match the angle of your head, so your laptop can stay flat while you lie down.

> Status: early development (scaffold only). Rotation is not implemented yet.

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
npm test            # vitest
npm run build       # builds dist/
```

## License

MIT
