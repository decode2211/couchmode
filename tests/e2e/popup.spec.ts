import type { Page } from '@playwright/test';
import { fitScale } from '../../src/core/fit';
import {
  expect,
  openPlayingPage,
  openPopupFor,
  sendToTestTab,
  test,
  testTabId,
  TWO_VIDEOS_PAGE,
  useInPlace,
} from './extension';

const SIZE = { width: 640, height: 360 };

const angleButton = (popup: Page, angle: number) => popup.locator(`button[data-angle="${angle}"]`);
const status = (popup: Page) => popup.locator('#status');

/** Rotation of #player read from its computed transform: [a, b] of the matrix. */
async function playerMatrix(page: Page): Promise<[number, number] | null> {
  const raw = await page.evaluate(
    () => getComputedStyle(document.getElementById('player') as HTMLElement).transform,
  );
  const m = /^matrix\(([^)]+)\)$/.exec(raw);
  if (!m?.[1]) return null;
  const [a, b] = m[1].split(',').map(Number);
  return [a ?? NaN, b ?? NaN];
}

test.describe('popup: rotation buttons', () => {
  test('labels the buttons by how you are lying', async ({ context, extPage, extensionId }) => {
    await openPlayingPage(context);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));
    await expect(angleButton(popup, 0)).toContainText('Upright');
    await expect(angleButton(popup, 90)).toContainText('Lying on right side');
    await expect(angleButton(popup, 270)).toContainText('Lying on left side');
  });

  test('rotates the video, marks the pressed button and shows the angle', async ({
    context,
    extPage,
    extensionId,
  }) => {
    const page = await openPlayingPage(context);
    await useInPlace(extPage);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));
    await expect(angleButton(popup, 0)).toHaveAttribute('aria-pressed', 'true');

    await angleButton(popup, 90).click();
    await expect(angleButton(popup, 90)).toHaveAttribute('aria-pressed', 'true');
    await expect(angleButton(popup, 0)).toHaveAttribute('aria-pressed', 'false');
    await expect(popup.locator('#current')).toHaveText('90°');
    await expect(status(popup)).toHaveText('Rotated to 90°.');
    const [a, b] = (await playerMatrix(page)) ?? [NaN, NaN];
    expect(a).toBeCloseTo(0, 5);
    expect(b).toBeCloseTo(fitScale(SIZE, 90, SIZE), 5);

    await angleButton(popup, 270).click();
    await expect(angleButton(popup, 270)).toHaveAttribute('aria-pressed', 'true');
    expect((await playerMatrix(page))?.[1]).toBeCloseTo(-fitScale(SIZE, 270, SIZE), 5);
  });

  test('0° puts the page back exactly', async ({ context, extPage, extensionId }) => {
    const page = await openPlayingPage(context);
    const html = () => page.evaluate(() => document.documentElement.outerHTML);
    const before = await html();
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));

    await angleButton(popup, 90).click();
    await expect(status(popup)).toHaveText('Rotated to 90°.');
    await angleButton(popup, 0).click();
    await expect(status(popup)).toHaveText('Back to normal.');
    await expect(angleButton(popup, 0)).toHaveAttribute('aria-pressed', 'true');
    expect(await html()).toBe(before);
  });

  test('shows the current angle when opened on an already rotated page', async ({
    context,
    extPage,
    extensionId,
  }) => {
    await openPlayingPage(context);
    await sendToTestTab(extPage, { type: 'cm/apply', angle: 270 });
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));
    await expect(angleButton(popup, 270)).toHaveAttribute('aria-pressed', 'true');
    await expect(popup.locator('#current')).toHaveText('270°');
  });
});

test.describe('popup: pages without a video or without access', () => {
  test('says there is no video yet, and an attempt reports it clearly', async ({
    context,
    extPage,
    extensionId,
  }) => {
    const page = await context.newPage();
    await page.goto('http://127.0.0.1:4173/no-video.html');
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));
    await expect(status(popup)).toContainText('No video found on this page yet');

    await angleButton(popup, 90).click();
    await expect(status(popup)).toContainText('No visible video');
    await expect(status(popup)).toHaveClass(/error/);
    // Controls stay usable so you can start a video and try again.
    await expect(angleButton(popup, 90)).toBeEnabled();
    await expect(angleButton(popup, 0)).toHaveAttribute('aria-pressed', 'true');
  });

  test("disables the controls on a page the extension can't run on", async ({ extPage }) => {
    // extPage is the popup opened as a tab, so its "active tab" is an extension page.
    await expect(status(extPage)).toContainText("can't run on this page");
    await expect(status(extPage)).toHaveClass(/error/);
    for (const angle of [0, 90, 270]) await expect(angleButton(extPage, angle)).toBeDisabled();
  });
});

test.describe('popup: messaging failures', () => {
  test('shows a readable message when sendMessage rejects, and recovers', async ({
    context,
    extPage,
    extensionId,
  }) => {
    await openPlayingPage(context);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));
    await popup.evaluate(() => {
      const real = chrome.runtime.sendMessage.bind(chrome.runtime);
      (window as unknown as { realSend: typeof real }).realSend = real;
      chrome.runtime.sendMessage = () =>
        Promise.reject(new Error('Could not establish connection. Receiving end does not exist.'));
    });

    await angleButton(popup, 90).click();
    await expect(status(popup)).toContainText('background worker is not responding');
    await expect(status(popup)).not.toContainText('Receiving end does not exist');
    await expect(status(popup)).toHaveClass(/error/);
    await expect(angleButton(popup, 90)).toHaveAttribute('aria-pressed', 'false');

    await popup.evaluate(() => {
      chrome.runtime.sendMessage = (
        window as unknown as { realSend: typeof chrome.runtime.sendMessage }
      ).realSend;
    });
    await angleButton(popup, 90).click();
    await expect(status(popup)).toHaveText('Rotated to 90°.');
    await expect(status(popup)).not.toHaveClass(/error/);
  });

  test('shows a message when the worker sends no reply', async ({
    context,
    extPage,
    extensionId,
  }) => {
    await openPlayingPage(context);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));
    await popup.evaluate(() => {
      chrome.runtime.sendMessage = () => Promise.resolve(undefined);
    });
    await angleButton(popup, 90).click();
    await expect(status(popup)).toContainText('did not get a reply');
  });
});

/** The rotation of #player in degrees (0-360), or null if it is not rotated. */
async function playerAngle(page: Page): Promise<number | null> {
  const m = await playerMatrix(page);
  if (!m) return null;
  const deg = (Math.atan2(m[1], m[0]) * 180) / Math.PI;
  return Math.round(((deg % 360) + 360) % 360);
}

const slider = (popup: Page) => popup.locator('#angle');

test.describe('popup: angle slider', () => {
  test('is a 0 to 360 range with a readout', async ({ context, extPage, extensionId }) => {
    await openPlayingPage(context);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));
    await expect(slider(popup)).toHaveAttribute('min', '0');
    await expect(slider(popup)).toHaveAttribute('max', '360');
    await expect(slider(popup)).toHaveAccessibleName('Custom angle');
    await expect(popup.locator('#angle-out')).toHaveText('0°');
  });

  test('snaps to 90 within 5 degrees and rotates the page', async ({
    context,
    extPage,
    extensionId,
  }) => {
    const page = await openPlayingPage(context);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));

    await slider(popup).fill('87');
    await expect(slider(popup)).toHaveValue('90');
    await expect(popup.locator('#angle-out')).toHaveText('90°');
    await expect(angleButton(popup, 90)).toHaveAttribute('aria-pressed', 'true');
    await expect(status(popup)).toHaveText('Rotated to 90°.');
    expect(await playerAngle(page)).toBe(90);
  });

  test('snaps at exactly 5 degrees and not beyond', async ({ context, extPage, extensionId }) => {
    await openPlayingPage(context);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));
    const cases: Array<[string, string]> = [
      ['95', '90'],
      ['96', '96'],
      ['85', '90'],
      ['84', '84'],
      ['5', '0'],
      ['6', '6'],
      ['175', '180'],
      ['185', '180'],
      ['265', '270'],
      ['275', '270'],
      ['355', '360'],
      ['354', '354'],
    ];
    for (const [input, expected] of cases) {
      await slider(popup).fill(input);
      await expect(slider(popup), `${input} -> ${expected}`).toHaveValue(expected);
    }
  });

  test('leaves in-between angles as chosen', async ({ context, extPage, extensionId }) => {
    const page = await openPlayingPage(context);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));
    await slider(popup).fill('50');
    await expect(slider(popup)).toHaveValue('50');
    await expect(popup.locator('#current')).toHaveText('50°');
    for (const angle of [0, 90, 270]) {
      await expect(angleButton(popup, angle)).toHaveAttribute('aria-pressed', 'false');
    }
    expect(await playerAngle(page)).toBe(50);
  });

  test('snapping to 360 restores the page and keeps the slider at 360', async ({
    context,
    extPage,
    extensionId,
  }) => {
    const page = await openPlayingPage(context);
    const html = () => page.evaluate(() => document.documentElement.outerHTML);
    const before = await html();
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));

    await slider(popup).fill('120');
    await expect(popup.locator('#current')).toHaveText('120°');
    await slider(popup).fill('357');
    await expect(slider(popup)).toHaveValue('360');
    await expect(popup.locator('#angle-out')).toHaveText('360°');
    await expect(angleButton(popup, 0)).toHaveAttribute('aria-pressed', 'true');
    await expect(status(popup)).toHaveText('Back to normal.');
    expect(await html()).toBe(before);
  });

  test('moves with the buttons and shows the page angle when opened', async ({
    context,
    extPage,
    extensionId,
  }) => {
    await openPlayingPage(context);
    await sendToTestTab(extPage, { type: 'cm/apply', angle: 180 });
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));
    await expect(slider(popup)).toHaveValue('180');
    await expect(popup.locator('#angle-out')).toHaveText('180°');

    await angleButton(popup, 270).click();
    await expect(slider(popup)).toHaveValue('270');
  });

  test('keyboard steps move 1 degree and can pass a snap point', async ({
    context,
    extPage,
    extensionId,
  }) => {
    const page = await openPlayingPage(context);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));
    await angleButton(popup, 90).click();
    await expect(slider(popup)).toHaveValue('90');

    await slider(popup).focus();
    await popup.keyboard.press('ArrowRight');
    await expect(slider(popup)).toHaveValue('91'); // not pulled back to 90
    await expect(popup.locator('#current')).toHaveText('91°');
    expect(await playerAngle(page)).toBe(91);

    await popup.keyboard.press('ArrowLeft');
    await popup.keyboard.press('ArrowLeft');
    await expect(slider(popup)).toHaveValue('89');
    await expect(popup.locator('#current')).toHaveText('89°');
  });

  test('Page Up/Down move 15 degrees, Home and End jump to the ends', async ({
    context,
    extPage,
    extensionId,
  }) => {
    const page = await openPlayingPage(context);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));
    await slider(popup).focus();

    await popup.keyboard.press('PageUp');
    await expect(slider(popup)).toHaveValue('15');
    expect(await playerAngle(page)).toBe(15);
    await popup.keyboard.press('PageDown');
    await expect(slider(popup)).toHaveValue('0');
    await popup.keyboard.press('End');
    await expect(slider(popup)).toHaveValue('360');
    await popup.keyboard.press('ArrowRight');
    await expect(slider(popup)).toHaveValue('360');
    await popup.keyboard.press('Home');
    await expect(slider(popup)).toHaveValue('0');
  });

  test('goes back to the real angle if the page cannot be rotated', async ({
    context,
    extPage,
    extensionId,
  }) => {
    await openPlayingPage(context);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));
    await popup.evaluate(() => {
      chrome.runtime.sendMessage = () =>
        Promise.reject(new Error('Extension context invalidated.'));
    });
    await slider(popup).fill('120');
    await expect(status(popup)).toContainText('reloaded');
    await expect(slider(popup)).toHaveValue('0');
    await expect(popup.locator('#angle-out')).toHaveText('0°');
  });

  test('is disabled where the extension cannot run', async ({ extPage }) => {
    await expect(slider(extPage)).toBeDisabled();
  });
});

const chooser = (popup: Page) => popup.locator('#video');
const transformOf = (page: Page, selector: string) =>
  page.evaluate(
    (sel) => getComputedStyle(document.querySelector(sel) as HTMLElement).transform,
    selector,
  );

test.describe('popup: video chooser', () => {
  test('is hidden when the page has a single video', async ({ context, extPage, extensionId }) => {
    await openPlayingPage(context);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));
    await expect(popup.locator('#video-section')).toBeHidden();
  });

  test('lists every video and preselects the largest playing one', async ({
    context,
    extPage,
    extensionId,
  }) => {
    await openPlayingPage(context, TWO_VIDEOS_PAGE);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));

    await expect(popup.locator('#video-section')).toBeVisible();
    await expect(chooser(popup)).toHaveAccessibleName('Video');
    const options = await chooser(popup).locator('option').allTextContents();
    expect(options).toEqual(['Video 1: 320×180, playing', 'Video 2: 480×270, playing']);
    await expect(chooser(popup)).toHaveValue('1');
  });

  test('rotates the video you picked, not the largest one', async ({
    context,
    extPage,
    extensionId,
  }) => {
    const page = await openPlayingPage(context, TWO_VIDEOS_PAGE);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));

    await chooser(popup).selectOption('0');
    await expect(status(popup)).toHaveText('Using video 1.');
    await angleButton(popup, 90).click();
    await expect(status(popup)).toHaveText('Rotated to 90°.');

    expect(await transformOf(page, '#p1')).not.toBe('none');
    expect(await transformOf(page, '#p2')).toBe('none');
  });

  test('switching video while rotated moves the rotation and restores the other', async ({
    context,
    extPage,
    extensionId,
  }) => {
    const page = await openPlayingPage(context, TWO_VIDEOS_PAGE);
    const styleOf = (sel: string) =>
      page.evaluate((s) => document.querySelector(s)?.getAttribute('style') ?? null, sel);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));

    await angleButton(popup, 270).click(); // defaults to the larger one, #p2
    await expect(status(popup)).toHaveText('Rotated to 270°.');
    expect(await transformOf(page, '#p2')).not.toBe('none');
    expect(await transformOf(page, '#p1')).toBe('none');

    await chooser(popup).selectOption('0');
    await expect(status(popup)).toHaveText('Using video 1.');
    expect(await transformOf(page, '#p1')).not.toBe('none');
    expect(await transformOf(page, '#p2')).toBe('none');
    expect(await styleOf('#p2')).toBeNull(); // restored exactly: no style attribute left
    await expect(angleButton(popup, 270)).toHaveAttribute('aria-pressed', 'true');
  });

  test('is disabled where the extension cannot run', async ({ extPage }) => {
    await expect(chooser(extPage)).toBeDisabled();
  });
});

test.describe('popup: accessibility', () => {
  test('tab order is buttons, slider, view mode, then video chooser, each with a visible focus ring', async ({
    context,
    extPage,
    extensionId,
  }) => {
    await openPlayingPage(context, TWO_VIDEOS_PAGE);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));
    await expect(chooser(popup)).toBeVisible();

    const focused = () =>
      popup.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        // A radio is visually hidden; its visible ring is on the label text beside it.
        const ringed = el.matches('input[type="radio"]')
          ? (el.nextElementSibling as HTMLElement)
          : el;
        const cs = getComputedStyle(ringed);
        return {
          id: el.id || el.getAttribute('data-angle') || el.tagName,
          outlineStyle: cs.outlineStyle,
          outlineWidth: cs.outlineWidth,
        };
      });

    const order: string[] = [];
    for (let i = 0; i < 6; i++) {
      await popup.keyboard.press('Tab');
      const f = await focused();
      order.push(f.id);
      expect(f.outlineStyle, `focus ring on ${f.id}`).toBe('solid');
      expect(f.outlineWidth, `focus ring on ${f.id}`).toBe('2px');
    }
    expect(order).toEqual(['0', '90', '270', 'angle', 'mode-fill', 'video']);
  });

  test('buttons work from the keyboard', async ({ context, extPage, extensionId }) => {
    const page = await openPlayingPage(context);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));
    await angleButton(popup, 90).focus();
    await popup.keyboard.press('Space');
    await expect(status(popup)).toHaveText('Rotated to 90°.');
    expect(await playerAngle(page)).toBe(90);

    await angleButton(popup, 0).focus();
    await popup.keyboard.press('Enter');
    await expect(status(popup)).toHaveText('Back to normal.');
    expect(await playerAngle(page)).toBeNull();
  });

  test('exposes the pressed state and the current angle to assistive technology', async ({
    context,
    extPage,
    extensionId,
  }) => {
    await openPlayingPage(context);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));
    await expect(popup.getByRole('button', { name: /^0°/, pressed: true })).toBeVisible();

    await angleButton(popup, 90).click();
    await expect(
      popup.getByRole('button', { name: /^90° Lying on right side/, pressed: true }),
    ).toBeVisible();
    await expect(popup.getByRole('button', { name: /^0°/, pressed: false })).toBeVisible();
    // The value is part of the badge's text, with a screen-reader-only prefix.
    await expect(popup.locator('.badge')).toHaveText('Current angle: 90°');
  });

  test('describes the slider and the chooser', async ({ context, extPage, extensionId }) => {
    await openPlayingPage(context, TWO_VIDEOS_PAGE);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));

    await expect(slider(popup)).toHaveAccessibleDescription(
      /Snaps to 0°, 90°, 180°, 270° and 360°/,
    );
    await slider(popup).fill('87');
    await expect(slider(popup)).toHaveAttribute('aria-valuetext', '90 degrees');

    await expect(chooser(popup)).toHaveAccessibleDescription(/more than one video/);
  });

  test('uses a lang attribute and a title', async ({ extPage }) => {
    await expect(extPage.locator('html')).toHaveAttribute('lang', 'en');
    await expect(extPage).toHaveTitle('CouchMode');
  });
});

const modeRadio = (popup: Page, mode: 'fill' | 'inplace') => popup.locator(`#mode-${mode}`);
const position = (page: Page, selector: string) =>
  page.evaluate(
    (sel) => getComputedStyle(document.querySelector(sel) as HTMLElement).position,
    selector,
  );

test.describe('popup: view mode', () => {
  test('defaults to fill window and explains it', async ({ context, extPage, extensionId }) => {
    await openPlayingPage(context);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));
    await expect(modeRadio(popup, 'fill')).toBeChecked();
    await expect(modeRadio(popup, 'inplace')).not.toBeChecked();
    await expect(popup.locator('#mode-hint')).toContainText('rest of the page is blacked out');
    await expect(popup.getByRole('group', { name: 'View' })).toBeVisible();
    await expect(popup.getByRole('radio', { name: 'Fill window' })).toBeChecked();
  });

  test('rotating in fill mode fills the window; switching to in place keeps the page', async ({
    context,
    extPage,
    extensionId,
  }) => {
    const page = await openPlayingPage(context);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));

    await angleButton(popup, 90).click();
    await expect(status(popup)).toHaveText('Rotated to 90°.');
    expect(await position(page, '#player')).toBe('fixed');

    await popup.getByText('In place', { exact: true }).click();
    await expect(status(popup)).toHaveText('View: in place.');
    await expect(modeRadio(popup, 'inplace')).toBeChecked();
    await expect(popup.locator('#mode-hint')).toContainText('page stays visible');
    await expect(popup.locator('#current')).toHaveText('90°'); // still rotated
    expect(await position(page, '#player')).toBe('relative');
    expect(await playerAngle(page)).toBe(90);

    await popup.getByText('Fill window', { exact: true }).click();
    await expect(status(popup)).toHaveText('View: fill window.');
    expect(await position(page, '#player')).toBe('fixed');
  });

  test('the choice is kept by the page and shown the next time the popup opens', async ({
    context,
    extPage,
    extensionId,
  }) => {
    await openPlayingPage(context);
    const first = await openPopupFor(context, extensionId, await testTabId(extPage));
    await first.getByText('In place', { exact: true }).click();
    await expect(status(first)).toHaveText('View: in place.');

    const second = await openPopupFor(context, extensionId, await testTabId(extPage));
    await expect(modeRadio(second, 'inplace')).toBeChecked();
    await expect(second.locator('#mode-hint')).toContainText('page stays visible');
  });

  test('arrow keys move between the two modes and apply them', async ({
    context,
    extPage,
    extensionId,
  }) => {
    const page = await openPlayingPage(context);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));
    await angleButton(popup, 270).click();
    await expect(status(popup)).toHaveText('Rotated to 270°.');

    await modeRadio(popup, 'fill').focus();
    await popup.keyboard.press('ArrowRight');
    await expect(modeRadio(popup, 'inplace')).toBeChecked();
    await expect(status(popup)).toHaveText('View: in place.');
    expect(await position(page, '#player')).toBe('relative');
  });

  test('goes back to the real mode if the change fails', async ({
    context,
    extPage,
    extensionId,
  }) => {
    await openPlayingPage(context);
    const popup = await openPopupFor(context, extensionId, await testTabId(extPage));
    await popup.evaluate(() => {
      chrome.runtime.sendMessage = () =>
        Promise.reject(new Error('Extension context invalidated.'));
    });
    await popup.getByText('In place', { exact: true }).click();
    await expect(status(popup)).toContainText('reloaded');
    await expect(modeRadio(popup, 'fill')).toBeChecked();
  });

  test('is disabled where the extension cannot run', async ({ extPage }) => {
    await expect(modeRadio(extPage, 'fill')).toBeDisabled();
    await expect(modeRadio(extPage, 'inplace')).toBeDisabled();
  });
});
