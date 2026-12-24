import type { Page } from '@playwright/test';
import { fitScale } from '../../src/core/fit';
import {
  expect,
  openPlayingPage,
  sendToTestTab,
  test,
  TEST_PAGE,
  useInPlace,
  YT_LIKE_PAGE,
} from './extension';

/** Reads the rotation of an element (default #player) from its computed transform matrix. */
async function matrix(page: Page, selector = '#player'): Promise<{ a: number; b: number }> {
  const raw = await page.evaluate(
    (sel) => getComputedStyle(document.querySelector(sel) as HTMLElement).transform,
    selector,
  );
  const m = /^matrix\(([^)]+)\)$/.exec(raw);
  if (!m?.[1]) throw new Error(`not rotated: ${raw}`);
  const [a, b] = m[1].split(',').map(Number);
  return { a: a ?? NaN, b: b ?? NaN };
}

const playerStyleAttr = (page: Page): Promise<string | null> =>
  page.evaluate(() => document.getElementById('player')?.getAttribute('style') ?? null);

// The test video is 640x360 in a 640x360 player.
const SIZE = { width: 640, height: 360 };

test.describe('rotation', () => {
  test('rotates the player 90 degrees clockwise and scales it to fit', async ({
    context,
    extPage,
  }) => {
    const page = await openPlayingPage(context);
    await useInPlace(extPage);
    const response = await sendToTestTab(extPage, { type: 'cm/apply', angle: 90 });
    expect(response.ok).toBe(true);

    const scale = fitScale(SIZE, 90, SIZE); // 360 / 640
    const { a, b } = await matrix(page);
    expect(a).toBeCloseTo(0, 5);
    expect(b).toBeCloseTo(scale, 5);
  });

  test('270 degrees turns the other way', async ({ context, extPage }) => {
    const page = await openPlayingPage(context);
    await useInPlace(extPage);
    await sendToTestTab(extPage, { type: 'cm/apply', angle: 270 });
    const { a, b } = await matrix(page);
    expect(a).toBeCloseTo(0, 5);
    expect(b).toBeCloseTo(-fitScale(SIZE, 270, SIZE), 5);
  });

  test('changing the angle updates the same container', async ({ context, extPage }) => {
    const page = await openPlayingPage(context);
    await useInPlace(extPage);
    await sendToTestTab(extPage, { type: 'cm/apply', angle: 90 });
    await sendToTestTab(extPage, { type: 'cm/apply', angle: 180 });
    const { a, b } = await matrix(page);
    expect(a).toBeCloseTo(-1, 5);
    expect(b).toBeCloseTo(0, 5);
  });

  test('subtitles and other player children turn with the video', async ({ context, extPage }) => {
    const page = await openPlayingPage(context);
    const box = () =>
      page.evaluate(() => {
        const r = (document.getElementById('subs') as HTMLElement).getBoundingClientRect();
        return { width: r.width, height: r.height };
      });
    const before = await box();
    expect(before.width).toBeGreaterThan(before.height); // a wide caption line
    await sendToTestTab(extPage, { type: 'cm/apply', angle: 90 });
    const after = await box();
    expect(after.height).toBeGreaterThan(after.width); // now standing on its side
  });

  test('reports the video in the state', async ({ context, extPage }) => {
    await openPlayingPage(context);
    const response = await sendToTestTab(extPage, { type: 'cm/apply', angle: 90 });
    if (!response.ok) throw new Error(response.error);
    expect(response.state).toMatchObject({ angle: 90, active: true });
    expect(response.state.videos).toEqual([
      {
        index: 0,
        width: 640,
        height: 360,
        shownWidth: 640,
        shownHeight: 360,
        playing: true,
        selected: true,
      },
    ]);
  });
});

test.describe('restoring the page', () => {
  test('0 degrees restores the inline style exactly, text and !important included', async ({
    context,
    extPage,
  }) => {
    const page = await openPlayingPage(context);
    const original = await playerStyleAttr(page);
    // Sanity check that the fixture still has its awkward style text.
    expect(original).toBe(
      'width:640px ;height:360px !important;  transform:none !important; margin: 0 auto',
    );

    await sendToTestTab(extPage, { type: 'cm/apply', angle: 90 });
    expect(await playerStyleAttr(page)).toContain('rotate(90deg)');

    await sendToTestTab(extPage, { type: 'cm/apply', angle: 0 });
    expect(await playerStyleAttr(page)).toBe(original);

    const priorities = await page.evaluate(() => {
      const s = (document.getElementById('player') as HTMLElement).style;
      return {
        transform: [s.getPropertyValue('transform'), s.getPropertyPriority('transform')],
        height: [s.getPropertyValue('height'), s.getPropertyPriority('height')],
        margin: [s.getPropertyValue('margin'), s.getPropertyPriority('margin')],
      };
    });
    expect(priorities).toEqual({
      transform: ['none', 'important'],
      height: ['360px', 'important'],
      margin: ['0px auto', ''],
    });
  });

  test('the reset message restores exactly too, after several angle changes', async ({
    context,
    extPage,
  }) => {
    const page = await openPlayingPage(context);
    const original = await playerStyleAttr(page);
    for (const angle of [90, 270, 45, 180]) {
      await sendToTestTab(extPage, { type: 'cm/apply', angle });
    }
    await sendToTestTab(extPage, { type: 'cm/reset' });
    expect(await playerStyleAttr(page)).toBe(original);
  });

  test('removes the style attribute when the element had none', async ({ context, extPage }) => {
    const page = await openPlayingPage(context, `${TEST_PAGE}?bare`);
    expect(await playerStyleAttr(page)).toBeNull();

    await sendToTestTab(extPage, { type: 'cm/apply', angle: 90 });
    expect(await playerStyleAttr(page)).not.toBeNull();

    await sendToTestTab(extPage, { type: 'cm/apply', angle: 0 });
    expect(
      await page.evaluate(() => document.getElementById('player')?.hasAttribute('style')),
    ).toBe(false);
  });

  test('restores the exact inline style text even when nothing read it between apply and reset', async ({
    context,
    extPage,
  }) => {
    const page = await openPlayingPage(context);
    const original = await playerStyleAttr(page);

    await sendToTestTab(extPage, { type: 'cm/apply', angle: 270 });
    await sendToTestTab(extPage, { type: 'cm/reset' });

    expect(await playerStyleAttr(page)).toBe(original);
  });

  test('removes the style attribute even when nothing read it between apply and reset', async ({
    context,
    extPage,
  }) => {
    // Chrome quirk: after an inline style is changed through the CSSOM, removeAttribute('style')
    // is a no-op until the attribute has been read once. Reading it between apply and reset
    // (as other tests do) hides that, so this test deliberately does not.
    const page = await openPlayingPage(context, `${TEST_PAGE}?bare`);
    expect(await playerStyleAttr(page)).toBeNull();

    await sendToTestTab(extPage, { type: 'cm/apply', angle: 90 });
    await sendToTestTab(extPage, { type: 'cm/reset' });

    expect(
      await page.evaluate(() => document.getElementById('player')?.hasAttribute('style')),
    ).toBe(false);
  });

  test('leaves no styles, attributes or elements behind', async ({ context, extPage }) => {
    const page = await openPlayingPage(context);
    const snapshot = () => page.evaluate(() => document.documentElement.outerHTML);
    const before = await snapshot();

    await sendToTestTab(extPage, { type: 'cm/apply', angle: 270 });
    expect(await snapshot()).not.toBe(before);
    await sendToTestTab(extPage, { type: 'cm/apply', angle: 360 });

    expect(await snapshot()).toBe(before);
  });
});

test.describe('pages without a video', () => {
  test('reports a clear error and changes nothing', async ({ context, extPage }) => {
    const page = await context.newPage();
    await page.goto('http://127.0.0.1:4173/no-video.html');
    const before = await page.evaluate(() => document.documentElement.outerHTML);

    const response = await sendToTestTab(extPage, { type: 'cm/apply', angle: 90 });
    expect(response).toEqual({ ok: false, error: expect.stringContaining('No visible video') });
    expect(await page.evaluate(() => document.documentElement.outerHTML)).toBe(before);
  });
});

test.describe('YouTube-like player (collapsed zero-height video wrapper)', () => {
  test('rotates the whole player, so captions and controls turn with the picture', async ({
    context,
    extPage,
  }) => {
    const page = await openPlayingPage(context, YT_LIKE_PAGE);
    await useInPlace(extPage);
    const sizeOf = (sel: string) =>
      page.evaluate((s) => {
        const r = (document.querySelector(s) as HTMLElement).getBoundingClientRect();
        return { width: r.width, height: r.height };
      }, sel);
    const transformOf = (sel: string) =>
      page.evaluate(
        (s) => getComputedStyle(document.querySelector(s) as HTMLElement).transform,
        sel,
      );

    // The fixture really has a collapsed wrapper, like YouTube.
    expect(await sizeOf('.video-container')).toMatchObject({ width: 640, height: 0 });

    const captionsBefore = await sizeOf('#captions');
    const controlsBefore = await sizeOf('#controls');
    expect(captionsBefore.width).toBeGreaterThan(captionsBefore.height);
    expect(controlsBefore.width).toBeGreaterThan(controlsBefore.height);

    const response = await sendToTestTab(extPage, { type: 'cm/apply', angle: 90 });
    expect(response.ok).toBe(true);

    // Exactly one ancestor of the video turned. It is not the video and not the
    // collapsed wrapper, and it holds the captions and the controls.
    const turned = await page.evaluate(() => {
      const video = document.getElementById('video') as HTMLElement;
      const rotated: Element[] = [];
      for (let el: Element | null = video; el && el !== document.body; el = el.parentElement) {
        if (getComputedStyle(el).transform !== 'none') rotated.push(el);
      }
      const el = rotated[0] as HTMLElement | undefined;
      return {
        count: rotated.length,
        isVideo: el === video,
        isWrapper: !!el?.classList.contains('video-container'),
        holdsCaptions: !!el?.contains(document.getElementById('captions')),
        holdsControls: !!el?.contains(document.getElementById('controls')),
        matrix: el ? getComputedStyle(el).transform : '',
      };
    });
    expect(turned).toMatchObject({
      count: 1,
      isVideo: false,
      isWrapper: false,
      holdsCaptions: true,
      holdsControls: true,
    });
    const [ma, mb] = (/matrix\(([^)]+)\)/.exec(turned.matrix)?.[1] ?? '').split(',').map(Number);
    expect(ma).toBeCloseTo(0, 5);
    expect(mb).toBeCloseTo(fitScale(SIZE, 90, SIZE), 5);
    expect(await transformOf('#video')).toBe('none');
    expect(await transformOf('.video-container')).toBe('none');

    // The siblings of the wrapper turned with it.
    const captionsAfter = await sizeOf('#captions');
    const controlsAfter = await sizeOf('#controls');
    expect(captionsAfter.height).toBeGreaterThan(captionsAfter.width);
    expect(controlsAfter.height).toBeGreaterThan(controlsAfter.width);
  });

  test('restores the page exactly', async ({ context, extPage }) => {
    const page = await openPlayingPage(context, YT_LIKE_PAGE);
    const snapshot = () => page.evaluate(() => document.documentElement.outerHTML);
    const before = await snapshot();
    await sendToTestTab(extPage, { type: 'cm/apply', angle: 270 });
    expect(await snapshot()).not.toBe(before);
    await sendToTestTab(extPage, { type: 'cm/reset' });
    expect(await snapshot()).toBe(before);
  });
});
