import { JSDOM } from 'jsdom';
import { readFile } from 'node:fs/promises';

const HTML_PATH = new URL('../index.html', import.meta.url);

/**
 * Loads the full app (index.html) into a fresh jsdom window with its
 * inline script executed, and waits for appInit to have run.
 *
 * options:
 *   seedStorage — { key: value } written to localStorage BEFORE the app
 *                 script runs (device overrides, saved reports, snapshots)
 *   prices      — object served as prices.json; when omitted the fetch
 *                 rejects, simulating offline / no central price file
 */
export async function loadApp(options = {}) {
  const html = await readFile(HTML_PATH, 'utf8');
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    url: 'https://app.test/',
    pretendToBeVisual: true,
    beforeParse(window) {
      if (options.seedStorage) {
        for (const [key, value] of Object.entries(options.seedStorage)) {
          window.localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
        }
      }
      window.fetch = options.prices
        ? () => Promise.resolve({ ok: true, status: 200, json: async () => options.prices })
        : () => Promise.reject(new Error('offline (test)'));
      window.scrollTo = () => {};
      // exportPricesJson falls back to prompt() when navigator.clipboard is
      // absent (as in jsdom) — capture what it would have copied.
      window.prompt = (msg, val) => { window.__promptCapture = val; return val; };
    },
  });
  await new Promise((resolve) => {
    if (dom.window.document.readyState === 'complete') resolve();
    else dom.window.addEventListener('load', resolve);
  });
  // Let any DOMContentLoaded-queued init and prices.json microtasks finish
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

/** Reads the saved-reports array straight out of localStorage. */
export function savedReports(window) {
  return JSON.parse(window.localStorage.getItem('jsj_reports') || '[]');
}

/**
 * Makes an SVG element tappable in jsdom: getBoundingClientRect always
 * returns zeros there, which breaks the mud map's coordinate maths.
 */
export function stubSvgRect(window, id, size = 320) {
  const svg = window.document.getElementById(id);
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: size, height: size, right: size, bottom: size, x: 0, y: 0 });
  return svg;
}
