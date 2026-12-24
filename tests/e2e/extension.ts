import { chromium, test as base, type BrowserContext, type Page } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { ContentRequest, ContentResponse } from '../../src/shared/messages';

/** The e2e build (npm run build:e2e): the real extension plus a host permission for 127.0.0.1. */
const extensionPath = resolve('dist-e2e');

export const TEST_PAGE = 'http://127.0.0.1:4173/test-page.html';
export const YT_LIKE_PAGE = 'http://127.0.0.1:4173/yt-like.html';
export const TWO_VIDEOS_PAGE = 'http://127.0.0.1:4173/two-videos.html';
export const HOSTILE_PAGE = 'http://127.0.0.1:4173/hostile.html';

interface Fixtures {
  context: BrowserContext;
  extensionId: string;
  /** An extension page (the popup, opened as a tab) used to send messages as the popup would. */
  extPage: Page;
}

export const test = base.extend<Fixtures>({
  // eslint-disable-next-line no-empty-pattern
  context: async ({}, use) => {
    const userDataDir = mkdtempSync(join(tmpdir(), 'couchmode-e2e-'));
    const context = await chromium.launchPersistentContext(userDataDir, {
      channel: 'chromium', // new headless mode, which supports extensions
      headless: true,
      args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
    });
    await use(context);
    await context.close();
    rmSync(userDataDir, { recursive: true, force: true });
  },

  extensionId: async ({ context }, use) => {
    let [worker] = context.serviceWorkers();
    worker ??= await context.waitForEvent('serviceworker');
    await use(new URL(worker.url()).host);
  },

  extPage: async ({ context, extensionId }, use) => {
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/popup.html`);
    await use(page);
  },
});

export { expect } from '@playwright/test';

/** Opens a page from the local server and waits until its video is really playing. */
export async function openPlayingPage(context: BrowserContext, url = TEST_PAGE): Promise<Page> {
  const page = await context.newPage();
  await page.goto(url);
  await page.waitForFunction(() => {
    const v = document.querySelector('video');
    return !!v && v.readyState >= 2 && !v.paused && v.videoWidth > 0;
  });
  return page;
}

/** Sends a request through the real service worker to the (only) test-server tab. */
export function sendToTestTab(extPage: Page, request: ContentRequest): Promise<ContentResponse> {
  return extPage.evaluate(async (req) => {
    const [tab] = await chrome.tabs.query({ url: 'http://127.0.0.1/*' });
    if (tab?.id === undefined) throw new Error('test tab not found');
    return (await chrome.runtime.sendMessage({
      type: 'cm/forward',
      tabId: tab.id,
      request: req,
    })) as ContentResponse;
  }, request);
}

/** The id of the (only) tab showing the local test server, read from an extension page. */
export function testTabId(extPage: Page): Promise<number> {
  return extPage.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: 'http://127.0.0.1/*' });
    if (tab?.id === undefined) throw new Error('test tab not found');
    return tab.id;
  });
}

/**
 * Opens the popup as a tab, pointed at another tab. A real popup acts on the active
 * tab; here the popup is itself the active tab, so chrome.tabs.query is replaced (in
 * the test only) to return the test page's tab instead.
 */
export async function openPopupFor(
  context: BrowserContext,
  extensionId: string,
  tabId: number,
): Promise<Page> {
  const popup = await context.newPage();
  await popup.addInitScript((id) => {
    chrome.tabs.query = () => Promise.resolve([{ id } as chrome.tabs.Tab]);
  }, tabId);
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  return popup;
}

/** Switches the test tab to in-place mode (the content script defaults to fill window). */
export async function useInPlace(extPage: Page): Promise<void> {
  const response = await sendToTestTab(extPage, { type: 'cm/mode', mode: 'inplace' });
  if (!response.ok) throw new Error(response.error);
}
