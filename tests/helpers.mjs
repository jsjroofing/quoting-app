import { JSDOM } from 'jsdom';
import { readFile } from 'node:fs/promises';

const HTML_PATH = new URL('../index.html', import.meta.url);

/**
 * Loads the full app (index.html) into a fresh jsdom window with its
 * inline script executed, and waits for appInit to have run.
 */
export async function loadApp() {
  const html = await readFile(HTML_PATH, 'utf8');
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    url: 'https://app.test/',
    pretendToBeVisual: true,
    beforeParse(window) {
      // The app fetches prices.json at startup; offline path is fine for tests.
      window.fetch = () => Promise.reject(new Error('offline (test)'));
      window.scrollTo = () => {};
    },
  });
  await new Promise((resolve) => {
    if (dom.window.document.readyState === 'complete') resolve();
    else dom.window.addEventListener('load', resolve);
  });
  // Let any DOMContentLoaded-queued init finish
  await new Promise((r) => setTimeout(r, 25));
  return dom.window;
}

const TINY_JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAAAAAAAD/2wBDAAg=';
export { TINY_JPEG };

/** Walks the leak wizard from sec-0 through to sec-6 (quote step). */
export function walkLeakWizardToQuote(window) {
  window.setLeakMode('single');
  window.goSec(1);
  window.goSec(2);
  window.goSec(3);
  window.goSec(4);
  window.goSec(5);
  window.goSec(6);
}
