import type { Page } from '@playwright/test';
import { fitScale } from '../../src/core/fit';
import { expect, openPlayingPage, openPopupFor, sendToTestTab, test, testTabId } from './extension';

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
