# Manual test checklist: YouTube, Netflix, Prime Video

Status: **nothing on this page has been verified on a real streaming site.** The automated
tests use local fixtures only. Netflix and Prime Video need a login and use DRM, so only you
can confirm them. Fill in the results table at the bottom; "works" means you saw it.

Out of scope for this round (planned for Phase 10, so do not report them as bugs yet):
fullscreen, ads swapping the video, navigating to another video while rotated, and videos
inside iframes. Note what happens if you stumble into one, but do not hunt for them.

## Setup

```powershell
cd e:\Couchmode
npm run build
```

1. Open `chrome://extensions` (or `edge://extensions`), turn on Developer mode.
2. **Load unpacked** the `dist` folder, or press the reload arrow on the CouchMode card if it is
   already loaded. Reload the site's tab afterwards.
3. Note the browser and version (`chrome://version`) for the results table.
4. Keep the card's **Errors** button in view: any red count there after a test is a finding.

## The checks

Run these on each site, in order. "Page" means the site's normal watch page, not fullscreen.

### A. Starting state

1. Start a video and let it play. If a pre-roll ad plays, wait for it to finish first.
2. Open the CouchMode popup. **Expect:** current angle 0°, "Fill window" selected, the video
   chooser hidden (or, if shown, the right video preselected). No error text.

### B. Fill window (the default)

3. Press **90° Lying on right side**. **Expect:**
   - the player turns clockwise and fills the window, with the picture upright for someone lying
     on their right side;
   - everything else on the page is black: no site header, sidebar, recommendations or cookie
     banner showing through or over the player;
   - the video keeps playing without restarting, rebuffering or going black. Audio continues.
4. Turn captions/subtitles on (Netflix and Prime: use the subtitles menu). **Expect:** the text
   turns with the picture, upright and readable.
5. Move the mouse over the player. **Expect:** the site's controls appear, turned with the
   picture. Then try them, in this order, and note which fail:
   play/pause button, seek bar (click a point, check it seeks to that point), volume,
   subtitle menu, settings menu (menus should open inside the player and be turned too).
6. Press **Space** (or the site's play/pause key). **Expect:** it toggles playback.
7. Click in the black area outside the picture. **Expect:** nothing happens (it does not pause
   the video, and nothing behind the black reacts). Scroll the mouse wheel there: the page
   behind must not scroll.
8. Press **270° Lying on left side**. **Expect:** turns the other way, same fit.
9. Drag the slider slowly through 0° to 360°. **Expect:** smooth turning, snapping at 0, 90, 180,
   270 and 360, the picture always fully inside the window, never cropped.
10. Resize the browser window while rotated. **Expect:** the picture re-fits within about a
    second and stays centred.

### C. In place

11. Select **In place** in the popup while rotated. **Expect:** the page comes back (header,
    recommendations, etc.) and the player is rotated inside its own box, picture fitted inside it.
12. Switch back to **Fill window**, then to **In place** again. **Expect:** no leftover black
    areas, no stuck layout, no flicker beyond a frame.

### D. Restoring the page

13. Press **0° Upright**. **Expect:** the page looks exactly as it did before you started:
    same layout, same scroll position, controls where they were, video still playing from the
    same position with no restart.
14. Repeat steps 3 and 13 five times quickly. **Expect:** it never drifts, and the page never
    ends up half rotated or with a stuck black overlay.
15. Reload the tab. **Expect:** the page is normal (nothing persists yet; that is Phase 7).

### E. Errors

16. On `chrome://extensions`, the CouchMode card shows no **Errors** button. If it does, copy
    the text.
17. Open DevTools (F12) on the page, Console tab: note any red errors that appear when you
    rotate. Errors from the site itself that were already there do not count.

## When something fails: collect this

Paste the snippet below into the DevTools console **while the video is on screen and not
rotated**, press Enter, and copy the JSON it prints. It lists the video and every ancestor with
its size and any property that affects fill window mode (transforms, filters, containment,
stacking). If the player is inside an iframe, switch the console's context dropdown (top left of
the Console, it says "top") to that frame first. Add a screenshot and the popup's text.

<!-- diagnostic:start -->

```js
(() => {
  const NEUTRAL = {
    transform: 'none',
    translate: 'none',
    rotate: 'none',
    scale: 'none',
    perspective: 'none',
    filter: 'none',
    'backdrop-filter': 'none',
    contain: 'none',
    'container-type': 'normal',
    'content-visibility': 'visible',
    'will-change': 'auto',
    opacity: '1',
    'mix-blend-mode': 'normal',
    isolation: 'auto',
    'clip-path': 'none',
    'mask-image': 'none',
    position: 'static',
    'z-index': 'auto',
  };
  const videos = [...document.querySelectorAll('video')];
  const out = {
    page: location.origin + location.pathname,
    topFrame: window === top,
    iframes: document.querySelectorAll('iframe').length,
    videos: videos.length,
    fullscreen: !!document.fullscreenElement,
  };
  videos.sort((a, b) => b.offsetWidth * b.offsetHeight - a.offsetWidth * a.offsetHeight);
  const video = videos[0];
  if (video) {
    out.video = {
      shown: video.offsetWidth + 'x' + video.offsetHeight,
      intrinsic: video.videoWidth + 'x' + video.videoHeight,
      paused: video.paused,
      drm: !!video.mediaKeys,
    };
    out.chain = [];
    for (let el = video; el; el = el.parentElement) {
      const cs = getComputedStyle(el);
      const odd = {};
      for (const [prop, neutral] of Object.entries(NEUTRAL)) {
        const value = cs.getPropertyValue(prop).trim();
        if (value && value !== neutral) odd[prop] = value;
      }
      const name =
        el.tagName.toLowerCase() +
        (el.id ? '#' + el.id : '') +
        [...el.classList]
          .slice(0, 2)
          .map((c) => '.' + c)
          .join('');
      out.chain.push({
        el: name,
        size: el.offsetWidth + 'x' + el.offsetHeight,
        ...(Object.keys(odd).length ? { odd } : {}),
      });
    }
  }
  console.log(JSON.stringify(out, null, 1));
})();
```

<!-- diagnostic:end -->

## What to expect per site (hypotheses, not facts)

These are guesses to focus your attention. Treat none of them as known.

- **YouTube.** Captions and controls already rotate in in-place mode (you confirmed this). New in
  fill mode: whether the site header (`ytd-masthead`) stays hidden behind the player, and whether
  the player keeps its size when the window is resized.
- **Netflix.** The player sizes the video from the window with its own script. Fill mode pins the
  player to the size it had and scales it, so this should work, but it is the likeliest place to
  see a wrongly sized or off-centre picture. DRM video: confirm the picture is not black, green or
  frozen when rotated, and that there is no playback error.
- **Prime Video.** The player has a separate overlay layer for controls and captions. Check that
  they turn and stay clickable, and that the picture is not black (DRM).

## Results

Fill in one row per site. Use: **ok**, **partly** (say what), **broken** (say what), or **not tested**.

| Check                                        | YouTube | Netflix | Prime Video |
| -------------------------------------------- | ------- | ------- | ----------- |
| Browser and version                          |         |         |             |
| A. Starting state (2)                        |         |         |             |
| B. Fill: 90° turns and fills, rest black (3) |         |         |             |
| B. Playback continues, picture not black (3) |         |         |             |
| B. Captions turn with the picture (4)        |         |         |             |
| B. Controls appear, turned (5)               |         |         |             |
| B. Play/pause, seek, volume work (5)         |         |         |             |
| B. Menus open and are turned (5)             |         |         |             |
| B. Space toggles playback (6)                |         |         |             |
| B. Black area inert, no scrolling behind (7) |         |         |             |
| B. 270°, slider, resize (8 to 10)            |         |         |             |
| C. In place and switching modes (11, 12)     |         |         |             |
| D. 0° restores everything exactly (13)       |         |         |             |
| D. Repeated on/off is stable (14)            |         |         |             |
| E. No extension errors (16, 17)              |         |         |             |
