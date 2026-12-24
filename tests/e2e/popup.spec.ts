import { expect, test } from './extension';

// The fixture opens popup.html as a normal tab, so it is also the active tab here.

test.describe('popup errors', () => {
  test('shows a readable message when sendMessage rejects', async ({ extPage }) => {
    await extPage.evaluate(() => {
      chrome.runtime.sendMessage = () =>
        Promise.reject(new Error('Could not establish connection. Receiving end does not exist.'));
    });
    await extPage.getByRole('button', { name: '90°', exact: true }).click();

    const status = extPage.locator('#status');
    await expect(status).toContainText('background worker is not responding');
    await expect(status).not.toContainText('Receiving end does not exist');
    await expect(status).toHaveClass(/error/);
  });

  test('shows a message when the worker sends no reply', async ({ extPage }) => {
    await extPage.evaluate(() => {
      chrome.runtime.sendMessage = () => Promise.resolve(undefined);
    });
    await extPage.getByRole('button', { name: '90°', exact: true }).click();
    await expect(extPage.locator('#status')).toContainText('did not get a reply');
  });

  test("says so on a page the extension can't run on", async ({ extPage }) => {
    // The active tab is the extension's own page, which cannot be scripted.
    await extPage.getByRole('button', { name: '90°', exact: true }).click();
    await expect(extPage.locator('#status')).toContainText("can't run on this page");
    await expect(extPage.locator('#status')).toHaveClass(/error/);
  });

  test('clears the error styling after a success', async ({ extPage }) => {
    await extPage.getByRole('button', { name: '90°', exact: true }).click();
    await expect(extPage.locator('#status')).toHaveClass(/error/);
    // 0 degrees on a page with nothing rotated succeeds: nothing to restore.
    await extPage.getByRole('button', { name: '0°', exact: true }).click();
    await expect(extPage.locator('#status')).toHaveText('Back to normal');
    await expect(extPage.locator('#status')).not.toHaveClass(/error/);
  });
});
