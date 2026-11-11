import { buildPdf, fitPaper } from './export.js';
import { compressPdf, formatSize } from './compress.js';
import { recode } from './photo.js';
import { applyProperties } from './properties.js';
import { burnPage, outlineTree } from './render.js';
import { outlineFor, writeOutline } from './outline.js';
import { applyStamps } from './stamps.js';
import { failureText, t } from './i18n.js';

/** @typedef {import('./vendor/pdfjs/pdf.min.mjs').PDFDocumentProxy} RenderDoc */
/** @typedef {{ bytes: Uint8Array, kind: string }} Photo */
/** @typedef {{ name: string, bytes: Uint8Array | null, doc: RenderDoc | null, count: number, fields: import('./forms.js').FormField[], values: Record<string, string | boolean>, photo: Photo | null, original: Uint8Array | null, outline: Promise<import('./outline.js').OutlineNode[]> | null, repaired: { pages: number, declared: number | null } | null }} SourceFile */
/** @typedef {import('./pages-model.js').Page} Page */
/** @typedef {import('./outline.js').OutlineNode} OutlineNode */
/** @typedef {import('./stamps.js').StampSettings} StampSettings */
/** @typedef {import('./properties.js').PropertiesSettings} PropertiesSettings */
/** @typedef {{ stamps: StampSettings, properties: PropertiesSettings, compression: string, paper: { size: [number, number], margin: number } | null, protection: { password: string, print: boolean, copy: boolean } | null }} OutputSettings */

// Makes one result for each group of pages ({ name, entries }), one after the other so that a single result is in memory at a
// time; a group that fails is reported and the others still come out. Resolves with the files and one line of report per group.
/** @template T @param {Array<{ name: string, entries: T }>} groups @param {(entries: T) => Promise<Blob>} make */
export async function eachFile(groups, make) {
  /** @type {Array<{ name: string, blob: Blob }>} */
  const files = [];
  /** @type {string[]} */
  const report = [];
  for (const { name, entries } of groups) {
    try {
      files.push({ name, blob: await make(entries) });
      report.push(t('batch.line-done', { name }));
    } catch (error) {
      report.push(t('batch.line-failed', { name, message: failureText(error) }));
    }
  }
  return { files, report, failed: groups.length - files.length };
}

/** @type {WeakMap<Uint8Array, number>} */
const imageIds = new WeakMap();
let imageCount = 0;
/** @param {Uint8Array} png @returns {number} */
const imageId = (png) => {
  if (!imageIds.has(png)) imageIds.set(png, ++imageCount);
  return /** @type {number} */ (imageIds.get(png));
};

// What a burned picture depends on. The marks count only when a crop that removes what is outside draws them into it, and a
// picture of a mark is named by identity, not by its bytes.
/** @param {Pick<Page, 'file' | 'source' | 'rotation' | 'angle' | 'flip' | 'crop' | 'redactions' | 'marks'>} entry */
export const burnKey = (entry) =>
  JSON.stringify([entry.file, entry.source, entry.rotation, entry.angle, entry.flip, entry.crop, entry.redactions, entry.crop?.remove ? entry.marks : null], (_, value) =>
    value instanceof Uint8Array ? imageId(value) : value,
  );

// The outline of a file, read once; a read that fails is made again by the next export.
/** @param {Pick<SourceFile, 'doc' | 'outline'>} document @param {(doc: RenderDoc) => Promise<OutlineNode[]>} [read] */
export function outlineOf(document, read = outlineTree) {
  document.outline ??= read(document.doc).catch((error) => {
    document.outline = null;
    throw error;
  });
  return document.outline;
}

// Turns pages into PDF files, with what the document has set. `settings()` gives { stamps, properties, compression, paper,
// protection }; `protect(bytes, password, permissions)` encrypts a download.
/**
 * @param {SourceFile[]} documents
 * @param {() => OutputSettings} settings
 * @param {(key: string, vars?: Record<string, string | number>) => void} say
 * @param {(bytes: Uint8Array, password: string, permissions: { print: boolean, copy: boolean }) => Promise<Uint8Array>} protect
 */
export function createOutput(documents, settings, say, protect) {
  let saved = { before: 0, after: 0 };

  // `burned` keeps the pictures of the redacted pages from one build to the next, when they are many builds of the same pages.
  // `offset` is the number of pages of the parts before this one, for the Bates numbers. `preview` ({ stamps, place }) stamps one
  // page with settings that are not applied yet, as the page `index` of `total` of `place`.
  /**
   * @param {Page[]} entries
   * @param {Map<string, ReturnType<typeof burnPage>>} [burned]
   * @param {number} [offset]
   * @param {{ stamps: StampSettings, place: { index: number, total: number } } | null} [preview]
   */
  const build = async (entries, burned = new Map(), offset = 0, preview = null) => {
    const redacted = entries.filter((entry) => entry.redactions.length > 0).length;
    let drawn = 0;
    const burn = (/** @type {Page} */ entry) => {
      const key = burnKey(entry);
      if (!burned.has(key)) {
        if (!preview) say('status.redacting', { n: ++drawn, total: redacted });
        burned.set(key, burnPage(documents[/** @type {number} */ (entry.file)].doc, entry));
      }
      return /** @type {ReturnType<typeof burnPage>} */ (burned.get(key));
    };
    const { properties } = settings();
    // A bookmark can name what a rectangle hides, so a document with a redaction has none.
    const bookmarked = properties.bookmarks && redacted === 0 && !preview;
    /** @type {OutlineNode[][]} */
    const trees = [];
    if (bookmarked) {
      for (const file of new Set(entries.map((entry) => entry.file).filter((file) => file !== null))) {
        trees[file] = await outlineOf(documents[file]);
      }
    }
    return buildPdf(documents.map((document) => /** @type {Uint8Array} */ (document.bytes)), entries, burn, async (output) => {
      const { stamps, paper } = settings();
      if (paper) await fitPaper(output, paper.size, paper.margin);
      if (bookmarked) writeOutline(output, outlineFor(entries, trees, documents.map((document) => document.name)));
      await applyStamps(output, preview?.stamps ?? stamps, preview?.place ?? null, offset);
      applyProperties(output, properties);
    });
  };

  const squeeze = (/** @type {Uint8Array} */ bytes) => compressPdf(bytes, settings().compression, recode, (done, total) => total && say('status.compressing', { n: done + 1, total }));

  return {
    build,
    squeeze,
    // A preview is shown here, so it is not encrypted.
    /** @param {Page[]} entries @param {{ offset?: number, preview?: boolean }} [options] */
    async asPdf(entries, { offset = 0, preview = false } = {}) {
      const bytes = await build(entries, new Map(), offset);
      let result = bytes;
      if (settings().compression !== 'none') {
        const smaller = await squeeze(bytes);
        if (smaller.length < bytes.length) result = smaller;
      }
      saved.before += bytes.length;
      saved.after += result.length;
      const { protection } = settings();
      if (protection && !preview) result = await protect(result, protection.password, protection);
      return new Blob([result], { type: 'application/pdf' });
    },
    savedText() {
      if (settings().compression === 'none' || saved.after >= saved.before) return '';
      const { before, after } = saved;
      return () => t('status.compressed', { before: formatSize(before), after: formatSize(after) });
    },
    resetSaved() {
      saved = { before: 0, after: 0 };
    },
  };
}
