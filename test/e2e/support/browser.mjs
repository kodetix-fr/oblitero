// Launches Playwright's Chromium with a throwaway copy of the extension, in a throwaway profile.
import { chromium } from 'playwright-core';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts } from '../../../vendor/pdf-lib.esm.min.js';
import { listRuntimeFiles } from '../../../scripts/package.mjs';

export const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

export async function launchExtension() {
  const root = mkdtempSync(join(tmpdir(), 'obl-'));
  const ext = join(root, 'ext');
  for (const file of listRuntimeFiles(REPO)) {
    mkdirSync(dirname(join(ext, file)), { recursive: true });
    cpSync(join(REPO, file), join(ext, file));
  }
  const cleanup = () => rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });

  let context;
  try {
    context = await chromium.launchPersistentContext(join(root, 'profile'), {
      // An older Chrome only loads extensions in the new headless mode, which it must be asked for.
      ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, headless: false } : { channel: 'chromium', headless: true }),
      args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, '--no-first-run', '--no-default-browser-check', '--lang=en-US', ...(process.env.CHROME_PATH ? ['--headless=new'] : [])],
      locale: 'en-US',
      acceptDownloads: true,
      viewport: { width: 1280, height: 900 },
    });
    const errors = [];
    const watch = (page) => {
      page.on('console', (message) => message.type() === 'error' && errors.push(`[console.error] ${message.text()}`));
      page.on('pageerror', (error) => errors.push(`[pageerror] ${error.message}`));
    };
    context.pages().forEach(watch);
    context.on('page', watch);

    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker', { timeout: 20_000 }));
    // An older Chrome hands the worker over before its extension APIs are bound.
    for (let tries = 0; !(await worker.evaluate(() => !!globalThis.chrome?.runtime)); tries++) {
      if (tries === 500) throw new Error('the extension APIs never came');
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const id = worker.url().split('/')[2];
    return {
      context,
      worker,
      id,
      errors,
      dir: root,
      async openApp() {
        const page = await context.newPage();
        await page.goto(`chrome-extension://${id}/app.html`);
        return page;
      },
      async close() {
        await context.close();
        cleanup();
      },
    };
  } catch (error) {
    await context?.close().catch(() => {});
    cleanup();
    throw error;
  }
}

// One page per entry of `pages`: { size, text }. The text (a line, or an array of lines) is drawn in the upper left corner.
/** @param {string} dir @param {string} name @param {{ size: number, text?: string | string[] }[]} pages @param {{ title?: string }} [options] */
export async function writePdf(dir, name, pages, { title } = {}) {
  const document = await PDFDocument.create();
  if (title) document.setTitle(title);
  const font = await document.embedFont(StandardFonts.Helvetica);
  for (const { size, text } of pages) {
    const page = document.addPage([size, size]);
    [text || []].flat().forEach((line, i) => page.drawText(line, { x: 20, y: size - 50 - i * 30, size: 18, font }));
  }
  const path = join(dir, name);
  writeFileSync(path, await document.save({ useObjectStreams: false }));
  return path;
}
