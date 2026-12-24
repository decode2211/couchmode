import { defineConfig, type UserConfig } from 'vite';
import { resolve } from 'node:path';

/**
 * The extension is built in three separate Vite passes, selected with the
 * COUCHMODE_TARGET env var (see scripts/build.mjs):
 *
 *  - popup:      HTML entry, normal app build. Also copies public/ (manifest, icons).
 *  - content:    single self-contained IIFE. Injected with chrome.scripting, so it
 *                cannot use ES imports or code-split chunks. A lib IIFE build only
 *                accepts one entry, which is why it gets its own pass.
 *  - background: single ES module service worker, no chunks.
 */
const target = process.env.COUCHMODE_TARGET ?? 'popup';
const outDir = resolve(import.meta.dirname, process.env.COUCHMODE_OUT ?? 'dist');

const lib = (entry: string, format: 'iife' | 'es', fileName: string): UserConfig => ({
  publicDir: false,
  build: {
    outDir,
    emptyOutDir: false,
    target: 'chrome120',
    minify: false,
    sourcemap: false,
    lib: {
      entry: resolve(import.meta.dirname, entry),
      formats: [format],
      name: 'CouchMode',
      fileName: () => fileName,
    },
  },
});

export default defineConfig(() => {
  if (target === 'content') return lib('src/content/index.ts', 'iife', 'content.js');
  if (target === 'background')
    return lib('src/background/service-worker.ts', 'es', 'background.js');
  return {
    root: resolve(import.meta.dirname, 'src/popup'),
    base: './',
    publicDir: resolve(import.meta.dirname, 'public'),
    build: {
      outDir,
      emptyOutDir: true,
      target: 'chrome120',
      minify: false,
      rollupOptions: { input: { popup: resolve(import.meta.dirname, 'src/popup/popup.html') } },
    },
  } satisfies UserConfig;
});
