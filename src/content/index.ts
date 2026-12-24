// Content script entry. Injected on demand with chrome.scripting.executeScript.
// Built as a self-contained IIFE (see vite.config.ts).

declare global {
  interface Window {
    __couchmodeLoaded?: boolean;
  }
}

if (!window.__couchmodeLoaded) {
  window.__couchmodeLoaded = true;
}

export {};
