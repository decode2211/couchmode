import { readFileSync } from 'node:fs';
import { expect, HOSTILE_PAGE, openPlayingPage, test } from './extension';

/** The snippet in docs/MANUAL-TESTING.md is advice to a person; this keeps it working. */
function documentedSnippet(): string {
  const doc = readFileSync('docs/MANUAL-TESTING.md', 'utf8').replace(/\r\n/g, '\n');
  const marked = /<!-- diagnostic:start -->\s*```js\n([\s\S]*?)```\s*<!-- diagnostic:end -->/.exec(
    doc,
  );
  if (!marked?.[1]) throw new Error('diagnostic snippet not found in docs/MANUAL-TESTING.md');
  return marked[1];
}

test('the documented diagnostic snippet prints the video and its ancestor chain', async ({
  context,
}) => {
  const page = await openPlayingPage(context, HOSTILE_PAGE);
  const logged: string[] = [];
  page.on('console', (message) => logged.push(message.text()));

  await page.evaluate(documentedSnippet());
  await expect.poll(() => logged.length).toBe(1);

  const report = JSON.parse(logged[0] ?? '{}') as {
    topFrame: boolean;
    videos: number;
    video: { shown: string; intrinsic: string; paused: boolean; drm: boolean };
    chain: Array<{ el: string; size: string; odd?: Record<string, string> }>;
  };
  expect(report).toMatchObject({ topFrame: true, videos: 1 });
  expect(report.video).toMatchObject({
    shown: '640x360',
    intrinsic: '640x360',
    paused: false,
    drm: false,
  });

  const byId = (id: string) => report.chain.find((entry) => entry.el.startsWith(`div#${id}`));
  expect(report.chain[0]?.el).toBe('video#video');
  // The hostile ancestors are reported, with the property that matters.
  expect(byId('a1')?.odd?.['filter']).toContain('grayscale');
  expect(byId('a2')?.odd).toMatchObject({ perspective: '800px' });
  expect(byId('a3')?.odd).toMatchObject({ 'z-index': '1', isolation: 'isolate' });
  expect(byId('a4')?.odd).toMatchObject({ position: 'sticky', 'container-type': 'inline-size' });
  // The chain runs all the way up to <html>.
  expect(report.chain.at(-1)?.el).toBe('html');
});
