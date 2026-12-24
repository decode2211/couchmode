import type { Page } from '@playwright/test';
import { fitScale } from '../../src/core/fit';
import type { ViewMode } from '../../src/shared/messages';
import {
  expect,
  HOSTILE_PAGE,
  openPlayingPage,
  sendToTestTab,
  test,
  useInPlace,
  YT_LIKE_PAGE,
} from './extension';
import { decodePng, type Rgba } from './png';

// The test video is 640x360 in a 640x360 player.
const SIZE = { width: 640, height: 360 };

const viewport = (page: Page) =>
  page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    height: document.documentElement.clientHeight,
  }));

const rectOf = (page: Page, selector: string) =>
  page.evaluate((sel) => {
    const r = (document.querySelector(sel) as HTMLElement).getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  }, selector);

const snapshot = (page: Page) => page.evaluate(() => document.documentElement.outerHTML);

const computed = (page: Page, selector: string, property: string) =>
  page.evaluate(
    ([sel, prop]) =>
      getComputedStyle(document.querySelector(sel as string) as HTMLElement).getPropertyValue(
        prop as string,
      ),
    [selector, property],
  );

const setMode = (extPage: Page, mode: ViewMode) =>
  sendToTestTab(extPage, { type: 'cm/mode', mode });
const rotate = (extPage: Page, angle: number) =>
  sendToTestTab(extPage, { type: 'cm/apply', angle });

async function pixels(page: Page) {
  return decodePng(await page.screenshot());
}

const isBlack = ([r, g, b]: Rgba) => r === 0 && g === 0 && b === 0;
const near = (a: Rgba, b: [number, number, number], tolerance = 8) =>
  Math.abs(a[0] - b[0]) <= tolerance &&
  Math.abs(a[1] - b[1]) <= tolerance &&
  Math.abs(a[2] - b[2]) <= tolerance;

test.describe('fill window: geometry', () => {
  test('fills the window: the player is fixed, centred, rotated and fitted', async ({
    context,
    extPage,
  }) => {
    const page = await openPlayingPage(context, HOSTILE_PAGE);
    const vp = await viewport(page);
    expect((await rotate(extPage, 90)).ok).toBe(true);

    expect(await computed(page, '#player', 'position')).toBe('fixed');
    const rect = await rectOf(page, '#player');
    // 360x640 once turned, scaled by the fit: min(vw/360, vh/640).
    const scale = fitScale(SIZE, 90, vp);
    expect(rect.width).toBeCloseTo(360 * scale, 0);
    expect(rect.height).toBeCloseTo(640 * scale, 0);
    expect(rect.x + rect.width / 2).toBeCloseTo(vp.width / 2, 0);
    expect(rect.y + rect.height / 2).toBeCloseTo(vp.height / 2, 0);
  });

  test('always fits inside the window and touches an edge, at any angle', async ({
    context,
    extPage,
  }) => {
    const page = await openPlayingPage(context, HOSTILE_PAGE);
    const vp = await viewport(page);
    for (const angle of [45, 90, 135, 180, 270, 300]) {
      await rotate(extPage, angle);
      const r = await rectOf(page, '#player');
      expect(r.width, `${angle}° width`).toBeLessThanOrEqual(vp.width + 1);
      expect(r.height, `${angle}° height`).toBeLessThanOrEqual(vp.height + 1);
      const touches = Math.abs(r.width - vp.width) < 1.5 || Math.abs(r.height - vp.height) < 1.5;
      expect(touches, `${angle}° touches an edge`).toBe(true);
      expect(r.x + r.width / 2, `${angle}° centred x`).toBeCloseTo(vp.width / 2, 0);
      expect(r.y + r.height / 2, `${angle}° centred y`).toBeCloseTo(vp.height / 2, 0);
    }
  });

  test('stays centred in the window when the page is scrolled', async ({ context, extPage }) => {
    const page = await openPlayingPage(context, HOSTILE_PAGE);
    await page.evaluate(() => window.scrollTo(0, 200));
    const vp = await viewport(page);
    await rotate(extPage, 90);
    const r = await rectOf(page, '#player');
    expect(r.y + r.height / 2).toBeCloseTo(vp.height / 2, 0);

    await rotate(extPage, 0);
    expect(await page.evaluate(() => window.scrollY)).toBe(200);
  });

  test('re-fits when the window is resized', async ({ context, extPage }) => {
    const page = await openPlayingPage(context, HOSTILE_PAGE);
    await rotate(extPage, 90);
    await page.setViewportSize({ width: 1000, height: 600 });

    await expect
      .poll(async () => {
        const vp = await viewport(page);
        const r = await rectOf(page, '#player');
        return {
          centreX: Math.round(r.x + r.width / 2 - vp.width / 2),
          centreY: Math.round(r.y + r.height / 2 - vp.height / 2),
          fillsHeight: Math.abs(r.height - vp.height) < 1.5,
        };
      })
      .toEqual({ centreX: 0, centreY: 0, fillsHeight: true });
  });

  test('works for a YouTube-like player with a collapsed wrapper and sibling captions', async ({
    context,
    extPage,
  }) => {
    const page = await openPlayingPage(context, YT_LIKE_PAGE);
    const vp = await viewport(page);
    await rotate(extPage, 90);
    const captions = await rectOf(page, '#captions');
    const controls = await rectOf(page, '#controls');
    expect(captions.height).toBeGreaterThan(captions.width);
    expect(controls.height).toBeGreaterThan(controls.width);
    const outer = await rectOf(page, '#outer');
    expect(outer.height).toBeCloseTo(Math.min(vp.height, fitScale(SIZE, 90, vp) * 640), 0);
  });
});

test.describe('fill window: ancestors that break position: fixed or trap the player', () => {
  test('puts the player above a high-z-index site header and sidebar', async ({
    context,
    extPage,
  }) => {
    const page = await openPlayingPage(context, HOSTILE_PAGE);
    const vp = await viewport(page);
    const topOfPlayer = (p: Page) =>
      p.evaluate(
        ([x, y]) => {
          const el = document.elementFromPoint(x as number, y as number);
          return { id: el?.id ?? '', inPlayer: !!el?.closest('#player') };
        },
        [Math.round(vp.width / 2), 10],
      );

    // Sanity: without rotating, the header is what sits at that point.
    expect((await topOfPlayer(page)).id).toBe('masthead');

    await rotate(extPage, 90);
    expect((await topOfPlayer(page)).inPlayer).toBe(true);
  });

  test('neutralises every breaker on the way up, and restores them exactly', async ({
    context,
    extPage,
  }) => {
    const page = await openPlayingPage(context, HOSTILE_PAGE);
    const before = await snapshot(page);
    expect(await computed(page, '#a1', 'filter')).toContain('grayscale');

    await rotate(extPage, 90);
    // containing blocks
    expect(await computed(page, '#a1', 'filter')).toBe('none');
    expect(await computed(page, '#a1', 'backdrop-filter')).toBe('none');
    expect(await computed(page, '#a2', 'transform')).toBe('none');
    expect(await computed(page, '#a2', 'perspective')).toBe('none');
    expect(await computed(page, '#a2', 'contain')).toBe('none');
    expect(await computed(page, '#a3', 'will-change')).toBe('auto');
    expect(await computed(page, '#a4', 'container-type')).toBe('normal');
    // stacking contexts
    expect(await computed(page, '#a3', 'opacity')).toBe('1');
    expect(await computed(page, '#a3', 'z-index')).toBe('auto');
    expect(await computed(page, '#a3', 'isolation')).toBe('auto');
    expect(await computed(page, '#a3', 'clip-path')).toBe('none');
    expect(await computed(page, '#a4', 'position')).toBe('static');

    await rotate(extPage, 0);
    expect(await snapshot(page)).toBe(before);
    // the !important on the original inline filter survived
    expect(
      await page.evaluate(() =>
        (document.getElementById('a1') as HTMLElement).style.getPropertyPriority('filter'),
      ),
    ).toBe('important');
    expect(await computed(page, '#a1', 'filter')).toContain('grayscale');
  });

  test('leaves ancestors with nothing to neutralise untouched', async ({ context, extPage }) => {
    const page = await openPlayingPage(context, YT_LIKE_PAGE);
    const styleAttrs = () =>
      page.evaluate(() =>
        ['outer', 'movie_player'].map((id) => document.getElementById(id)?.getAttribute('style')),
      );
    const before = await styleAttrs();
    await rotate(extPage, 90);
    // #movie_player is inside the container; #outer is the container itself. Their parents
    // (<main>, <body>, <html>) need no change, so they must have no style attribute.
    const mainStyle = await page.evaluate(() =>
      document.querySelector('main')?.getAttribute('style'),
    );
    expect(mainStyle ?? null).toBeNull();
    expect(await styleAttrs()).not.toEqual(before); // the container itself is changed
    await rotate(extPage, 0);
    expect(await styleAttrs()).toEqual(before);
  });
});

test.describe('fill window: the video element is never moved', () => {
  test('no node is added, removed or moved by rotating, switching modes or resetting', async ({
    context,
    extPage,
  }) => {
    const page = await openPlayingPage(context, HOSTILE_PAGE);
    const position = () =>
      page.evaluate(() => {
        const v = document.getElementById('video') as HTMLElement;
        const parent = v.parentElement as HTMLElement;
        return { parent: parent.id, index: Array.from(parent.children).indexOf(v) };
      });
    const before = await position();
    await page.evaluate(() => {
      const w = window as unknown as { __obs: MutationObserver; __records: number };
      w.__records = 0;
      w.__obs = new MutationObserver((records) => {
        w.__records += records.filter((r) => r.type === 'childList').length;
      });
      w.__obs.observe(document, { subtree: true, childList: true });
    });

    await rotate(extPage, 90);
    await setMode(extPage, 'inplace');
    await setMode(extPage, 'fill');
    await rotate(extPage, 270);
    await rotate(extPage, 0);

    const records = await page.evaluate(() => {
      const w = window as unknown as { __obs: MutationObserver; __records: number };
      return w.__records + w.__obs.takeRecords().filter((r) => r.type === 'childList').length;
    });
    expect(records).toBe(0);
    expect(await position()).toEqual(before);
  });
});

test.describe('fill window: blacking out the rest of the page', () => {
  test('paints the page black around the player, including fixed headers and sidebars', async ({
    context,
    extPage,
  }) => {
    const page = await openPlayingPage(context, HOSTILE_PAGE);
    const vp = await viewport(page);
    // Points well outside the (turned) player, which sits in the middle of the window.
    const header = { x: vp.width - 100, y: 20 };
    const sidebar = { x: 190, y: 300 };
    const body = { x: vp.width - 100, y: vp.height - 80 };

    const plain = await pixels(page);
    expect(near(plain.pixel(header.x, header.y), [204, 0, 0])).toBe(true);
    expect(near(plain.pixel(sidebar.x, sidebar.y), [0, 170, 0])).toBe(true);
    expect(near(plain.pixel(body.x, body.y), [51, 51, 85])).toBe(true);

    await rotate(extPage, 90);
    const filled = await pixels(page);
    expect(isBlack(filled.pixel(header.x, header.y))).toBe(true);
    expect(isBlack(filled.pixel(sidebar.x, sidebar.y))).toBe(true);
    expect(isBlack(filled.pixel(body.x, body.y))).toBe(true);
    // ...and the picture itself is showing in the middle.
    expect(isBlack(filled.pixel(Math.round(vp.width / 2), Math.round(vp.height / 2)))).toBe(false);

    await rotate(extPage, 0);
    const restored = await pixels(page);
    expect(near(restored.pixel(header.x, header.y), [204, 0, 0])).toBe(true);
    expect(near(restored.pixel(body.x, body.y), [51, 51, 85])).toBe(true);
  });

  test('swallows clicks and scrolling outside the player, and lets them through again after', async ({
    context,
    extPage,
  }) => {
    const page = await openPlayingPage(context, HOSTILE_PAGE);
    const vp = await viewport(page);
    const count = (name: '__sidebarClicks' | '__playerClicks') =>
      page.evaluate((n) => (window as unknown as Record<string, number>)[n] ?? -1, name);
    const sidebarButton = { x: 100, y: 170 };

    await rotate(extPage, 90);
    await page.mouse.click(sidebarButton.x, sidebarButton.y); // on the (hidden) sidebar button
    expect(await count('__sidebarClicks')).toBe(0);
    await page.mouse.click(Math.round(vp.width / 2), Math.round(vp.height / 2)); // on the player
    expect(await count('__playerClicks')).toBe(1);

    await page.mouse.move(sidebarButton.x, 400);
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    await rotate(extPage, 0);
    await page.mouse.click(sidebarButton.x, sidebarButton.y);
    expect(await count('__sidebarClicks')).toBe(1);
    await page.mouse.move(sidebarButton.x, 400);
    await page.mouse.wheel(0, 300);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  });
});

test.describe('in place: the page stays visible', () => {
  test('keeps the player in its box and the page untouched around it', async ({
    context,
    extPage,
  }) => {
    const page = await openPlayingPage(context, HOSTILE_PAGE);
    await useInPlace(extPage);
    const vp = await viewport(page);
    const original = await rectOf(page, '#player');
    const ancestorAttrs = () =>
      page.evaluate(() =>
        ['a1', 'a2', 'a3', 'a4'].map((id) => document.getElementById(id)?.getAttribute('style')),
      );
    const attrsBefore = await ancestorAttrs();

    await rotate(extPage, 90);
    expect(await computed(page, '#player', 'position')).toBe('relative');
    const r = await rectOf(page, '#player');
    expect(r.x).toBeGreaterThanOrEqual(original.x - 1);
    expect(r.y).toBeGreaterThanOrEqual(original.y - 1);
    expect(r.x + r.width).toBeLessThanOrEqual(original.x + original.width + 1);
    expect(r.y + r.height).toBeLessThanOrEqual(original.y + original.height + 1);
    expect(await ancestorAttrs()).toEqual(attrsBefore); // ancestors are not touched at all

    // The rest of the page is still there: header and sidebar visible and clickable.
    const shot = await pixels(page);
    expect(near(shot.pixel(vp.width - 100, 20), [204, 0, 0])).toBe(true);
    expect(near(shot.pixel(190, 300), [0, 170, 0])).toBe(true);
    await page.mouse.click(100, 170);
    expect(
      await page.evaluate(() => (window as unknown as Record<string, number>)['__sidebarClicks']),
    ).toBe(1);
  });
});

test.describe('switching view modes', () => {
  test('moves between fill and in place while rotated, and restores the page exactly', async ({
    context,
    extPage,
  }) => {
    const page = await openPlayingPage(context, HOSTILE_PAGE);
    const before = await snapshot(page);

    await rotate(extPage, 90);
    expect(await computed(page, '#player', 'position')).toBe('fixed');
    expect(await computed(page, '#a1', 'filter')).toBe('none');

    const toInPlace = await setMode(extPage, 'inplace');
    expect(toInPlace.ok && toInPlace.state).toMatchObject({
      angle: 90,
      active: true,
      mode: 'inplace',
    });
    expect(await computed(page, '#player', 'position')).toBe('relative');
    expect(await computed(page, '#a1', 'filter')).toContain('grayscale'); // ancestors restored

    await setMode(extPage, 'fill');
    expect(await computed(page, '#player', 'position')).toBe('fixed');
    expect(await computed(page, '#a1', 'filter')).toBe('none');

    await rotate(extPage, 0);
    expect(await snapshot(page)).toBe(before);
  });

  test('remembers the mode while nothing is rotated', async ({ context, extPage }) => {
    const page = await openPlayingPage(context, HOSTILE_PAGE);
    await setMode(extPage, 'inplace');
    await rotate(extPage, 90);
    expect(await computed(page, '#player', 'position')).toBe('relative');
    await rotate(extPage, 0);
    const state = await sendToTestTab(extPage, { type: 'cm/state' });
    expect(state.ok && state.state.mode).toBe('inplace');
  });
});
