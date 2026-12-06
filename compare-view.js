import { formatSize } from './compress.js';
import { byId, unreadablePage } from './dom.js';
import { clamp } from './math.js';
import { t } from './i18n.js';
import { closeRender, openRender, pageSize, renderPage } from './render.js';

/** @typedef {import('./page-output.js').RenderDoc} RenderDoc */

const COMPARE_WIDTH = 860;

// A dialog that shows the same page of two PDFs, the first on the left of a line the pointer drags and the second on its right.
export function initCompare() {
  const dialog = byId('compare-dialog');
  const stage = byId('compare-stage');
  const handle = byId('compare-handle');
  /** @type {Promise<[RenderDoc, RenderDoc]> | null} */
  let docs = null;
  let page = 0;
  let token = 0;

  /** @param {number} percent */
  function setSplit(percent) {
    const split = clamp(percent, 0, 100);
    stage.style.setProperty('--split', `${split}%`);
    handle.setAttribute('aria-valuenow', String(Math.round(split)));
  }
  const followPointer = (/** @type {PointerEvent} */ event) => {
    const box = stage.getBoundingClientRect();
    setSplit(((event.clientX - box.left) / box.width) * 100);
  };
  stage.addEventListener('pointerdown', (/** @type {PointerEvent} */ event) => {
    stage.setPointerCapture(event.pointerId);
    followPointer(event);
    handle.focus();
  });
  stage.addEventListener('pointermove', (/** @type {PointerEvent} */ event) => stage.hasPointerCapture(event.pointerId) && followPointer(event));
  handle.addEventListener('keydown', (/** @type {KeyboardEvent} */ event) => {
    const now = Number(handle.getAttribute('aria-valuenow'));
    const target = /** @type {Record<string, number | undefined>} */ ({ ArrowLeft: now - (event.shiftKey ? 20 : 5), ArrowRight: now + (event.shiftKey ? 20 : 5), Home: 0, End: 100 })[event.key];
    if (target === undefined) return;
    event.preventDefault();
    setSplit(target);
  });

  async function paint() {
    const mine = ++token;
    try {
      const [before, after] = await /** @type {Promise<[RenderDoc, RenderDoc]>} */ (docs);
      if (mine !== token) return;
      page = Math.min(page, before.numPages - 1);
      byId('compare-page').textContent = t('compare.page-of', { n: page + 1, total: before.numPages });
      byId('compare-prev').disabled = page === 0;
      byId('compare-next').disabled = page === before.numPages - 1;
      const scale = (COMPARE_WIDTH * devicePixelRatio) / (await pageSize(before, page, 0)).width;
      const canvases = [document.createElement('canvas'), document.createElement('canvas')];
      await Promise.all([renderPage(before, page, 0, canvases[0], scale), renderPage(after, page, 0, canvases[1], scale)]);
      if (mine === token) byId('compare-pages').replaceChildren(...canvases);
    } catch {
      if (mine === token) byId('compare-pages').replaceChildren(unreadablePage());
    }
  }
  for (const [id, step] of /** @type {Array<[string, number]>} */ ([['compare-prev', -1], ['compare-next', 1]])) {
    byId(id).addEventListener('click', () => {
      page += step;
      paint();
    });
  }

  dialog.addEventListener('close', () => {
    token += 1;
    docs?.then(([before, after]) => {
      closeRender(before);
      closeRender(after);
    }, () => {});
  });
  byId('compare-close').addEventListener('click', () => dialog.close());

  return {
    /** @param {Uint8Array} beforeBytes @param {Uint8Array} afterBytes @param {string} caption */
    async open(beforeBytes, afterBytes, caption) {
      docs = Promise.all([openRender(beforeBytes), openRender(afterBytes)]);
      page = 0;
      setSplit(50);
      byId('compare-caption').textContent = caption;
      byId('compare-before-size').textContent = formatSize(beforeBytes.length);
      byId('compare-after-size').textContent = formatSize(afterBytes.length);
      byId('compare-pages').replaceChildren();
      dialog.showModal();
      await paint();
    },
  };
}
