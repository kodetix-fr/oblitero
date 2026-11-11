/** @typedef {{ x: number, y: number, w: number, h: number }} Rect */
/** @typedef {Rect & { remove: boolean }} Crop */
/** @typedef {import('./marks.js').Mark} Mark */
/** @typedef {{ id: number, file: number | null, source: number | null, blank?: { width: number, height: number }, rotation: number, angle: number, flip: boolean, crop: Crop | null, redactions: Rect[], marks: Mark[], hidden: boolean }} Page */
/** @typedef {{ file: number | null, pages: Page[] }} Run */

// A page of the document: where it comes from (`file`, and `source`, its index in that file) and what was done to it.
/** @param {number} count @param {{ file?: number, firstId?: number }} [options] @returns {Page[]} */
export function createPages(count, { file = 0, firstId = 0 } = {}) {
  return Array.from({ length: count }, (_, source) => ({ id: firstId + source, file, source, rotation: 0, angle: 0, flip: false, crop: null, redactions: [], marks: [], hidden: false }));
}

/** @param {number} id @param {number} width @param {number} height @returns {Page} */
export function blankPage(id, width, height) {
  return { id, file: null, source: null, blank: { width, height }, rotation: 0, angle: 0, flip: false, crop: null, redactions: [], marks: [], hidden: false };
}

// Puts new entries right before or after the entry `targetId`, or at the end when there is no such entry.
/** @template {{ id: number }} T @param {T[]} list @param {T[]} entries @param {number | null} targetId @param {boolean} after */
export function insertEntries(list, entries, targetId, after) {
  const index = list.findIndex((entry) => entry.id === targetId);
  const at = index < 0 ? list.length : index + (after ? 1 : 0);
  return [...list.slice(0, at), ...entries, ...list.slice(at)];
}

// A copy of each page of `ids`, right after it, with the ids that start at `firstId`.
/** @param {Page[]} pages @param {Set<number>} ids @param {number} firstId */
export function duplicate(pages, ids, firstId) {
  let next = firstId;
  const result = [];
  for (const page of pages) {
    result.push(page);
    if (ids.has(page.id)) result.push({ ...page, id: next++, redactions: page.redactions.map((rectangle) => ({ ...rectangle })) });
  }
  return { pages: result, nextId: next };
}

// "1-3, 7, 10-" -> the positions (0-based) of those pages. `-4` is pages 1 to 4, `10-` is page 10 to the last.
// Returns null when the text is not a list of numbers and ranges.
/** @param {string} text @param {number} count */
export function parseRange(text, count) {
  const positions = new Set();
  for (const part of text.split(',').map((item) => item.trim()).filter(Boolean)) {
    const match = /^(\d*)\s*(-?)\s*(\d*)$/.exec(part);
    if (!match || (!match[1] && !match[3])) return null;
    const dash = match[2] === '-';
    const first = match[1] ? Number(match[1]) : 1;
    const last = dash ? (match[3] ? Number(match[3]) : count) : first;
    if (first < 1 || last < first) return null;
    for (let page = first; page <= Math.min(last, count); page++) positions.add(page - 1);
  }
  return [...positions].sort((a, b) => a - b);
}

// Rectangles are fractions of the page as displayed, so a quarter turn of the page turns them too.
/** @param {Rect} rect @param {number} delta @returns {Rect} */
export function rotateRect({ x, y, w, h }, delta) {
  return delta > 0 ? { x: 1 - y - h, y: x, w: h, h: w } : { x: y, y: 1 - x - w, w: h, h: w };
}

// A mark stays on what it was put on, so a quarter turn of the page moves it and turns it with the page. A text is placed by the
// top left corner of its line.
/** @template {Mark} M @param {M} mark @param {number} delta @returns {M} */
export function rotateMark(mark, delta) {
  const turn = (mark.turn + delta + 360) % 360;
  if (mark.kind === 'image') return { ...mark, ...rotateRect(mark, delta), turn };
  if (mark.kind === 'shape') {
    const point = (/** @type {number} */ x, /** @type {number} */ y) => (delta > 0 ? [1 - y, x] : [y, 1 - x]);
    const [x1, y1] = point(mark.x1, mark.y1);
    const [x2, y2] = point(mark.x2, mark.y2);
    return { ...mark, x1, y1, x2, y2, turn };
  }
  return { ...mark, x: delta > 0 ? 1 - mark.y : mark.y, y: delta > 0 ? mark.x : 1 - mark.x, turn };
}

// The size of a text in points: a fraction of the side of the page that was its width when the text was placed.
/** @param {import('./marks.js').TextMark} mark @param {number} width @param {number} height */
export const textSizeOn = (mark, width, height) => mark.size * (mark.turn % 180 ? height : width);

/** @param {Page[]} pages @param {Set<number>} ids @param {number} delta @returns {Page[]} */
export function rotatePages(pages, ids, delta) {
  return pages.map((page) =>
    ids.has(page.id)
      ? {
          ...page,
          rotation: (page.rotation + delta + 360) % 360,
          redactions: page.redactions.map((rect) => rotateRect(rect, delta)),
          crop: page.crop && { ...page.crop, ...rotateRect(page.crop, delta) },
          marks: page.marks.map((mark) => rotateMark(mark, delta)),
        }
      : page,
  );
}

// Puts `order` (the pages of `ids`, rearranged) back into the places those pages held.
/** @param {Page[]} pages @param {Set<number>} ids @param {Page[]} order */
function refill(pages, ids, order) {
  let next = 0;
  return pages.map((page) => (ids.has(page.id) ? order[next++] : page));
}

/** @param {Page[]} pages @param {Set<number>} ids */
export const reversePages = (pages, ids) => refill(pages, ids, pages.filter((page) => ids.has(page.id)).reverse());

// One page of each file in turn, in the order the files first appear: the fronts and the backs of a duplex scan. A file with
// more pages ends the sequence with the rest.
/** @param {Page[]} pages @param {Set<number>} ids */
export function interleavePages(pages, ids) {
  /** @type {Map<number | null, Page[]>} */
  const groups = new Map();
  for (const page of pages) if (ids.has(page.id)) groups.set(page.file, [...(groups.get(page.file) ?? []), page]);
  const longest = Math.max(0, ...[...groups.values()].map((group) => group.length));
  const order = [];
  for (let index = 0; index < longest; index++) {
    for (const group of groups.values()) if (index < group.length) order.push(group[index]);
  }
  return refill(pages, ids, order);
}

// The angle and the mirror move the content under the rectangles, so they leave alone a page that has some, and a blank page.
/** @param {Page} page */
export const canAdjust = (page) => !page.blank && page.redactions.length === 0;

/** @param {Page[]} pages @param {Set<number>} ids @param {number} angle */
export const setAngle = (pages, ids, angle) => pages.map((page) => (ids.has(page.id) && canAdjust(page) ? { ...page, angle } : page));

/** @param {Page[]} pages @param {Set<number>} ids */
export const toggleFlip = (pages, ids) => pages.map((page) => (ids.has(page.id) && canAdjust(page) ? { ...page, flip: !page.flip } : page));

// Top to bottom is left to right and a half turn.
/** @param {Page[]} pages @param {Set<number>} ids */
export function flipVertical(pages, ids) {
  const adjustable = new Set(pages.filter((page) => ids.has(page.id) && canAdjust(page)).map((page) => page.id));
  return rotatePages(toggleFlip(pages, adjustable), adjustable, 180);
}

// Puts `mark` on each page of `ids`.
/** @param {Page[]} pages @param {Set<number>} ids @param {Mark} mark */
export const addMarks = (pages, ids, mark) => pages.map((page) => (ids.has(page.id) ? { ...page, marks: [...page.marks, mark] } : page));

// The shapes of the page `id` become `shapes`; its other marks stay.
/** @param {Page[]} pages @param {number} id @param {import('./marks.js').ShapeMark[]} shapes */
export const setShapes = (pages, id, shapes) => pages.map((page) => (page.id === id ? { ...page, marks: [...page.marks.filter((mark) => mark.kind !== 'shape'), ...shapes] } : page));

// Takes the marks off the pages of `ids`.
/** @param {Page[]} pages @param {Set<number>} ids */
export const clearMarks = (pages, ids) => pages.map((page) => (ids.has(page.id) && page.marks.length ? { ...page, marks: [] } : page));

// Adds the rectangles of `added` (page id to rectangles) to their pages.
/** @param {Page[]} pages @param {Map<number, Rect[]>} added */
export const addRedactions = (pages, added) => pages.map((page) => (added.has(page.id) ? { ...page, redactions: [...page.redactions, ...(added.get(page.id) ?? [])] } : page));

// The rectangles of the page `id` become `rectangles`.
/** @param {Page[]} pages @param {number} id @param {Rect[]} rectangles */
export const setRedactions = (pages, id, rectangles) => pages.map((page) => (page.id === id ? { ...page, redactions: rectangles } : page));

// A crop is a rectangle of the displayed page ({ x, y, w, h } as fractions) and whether what is outside is destroyed (`remove`):
// then the page becomes a picture of what is inside. null takes the crop away.
/** @param {Page[]} pages @param {Set<number>} ids @param {Crop | null} crop */
export const setCrop = (pages, ids, crop) => pages.map((page) => (ids.has(page.id) && !page.blank ? { ...page, crop } : page));

/** @param {Page[]} pages @param {Set<number>} ids */
export const removePages = (pages, ids) => pages.filter((page) => !ids.has(page.id));

// Consecutive pages that come from the same file make one run (a blank page is a run of its own file, null).
/** @param {Page[]} pages */
export function runsOf(pages) {
  /** @type {Run[]} */
  const runs = [];
  for (const page of pages) {
    const last = runs.at(-1);
    if (last && last.file === page.file) last.pages.push(page);
    else runs.push({ file: page.file, pages: [page] });
  }
  return runs;
}

// Hiding keeps a page in the document view but out of every result. Hides the pages of `ids`, or shows them again when
// all of them are already hidden.
/** @param {Page[]} pages @param {Set<number>} ids */
export function toggleHidden(pages, ids) {
  const targets = pages.filter((page) => ids.has(page.id));
  if (targets.length === 0) return pages;
  const hidden = !targets.every((page) => page.hidden);
  return pages.map((page) => (ids.has(page.id) ? { ...page, hidden } : page));
}

/** @param {Page[]} pages */
export function showAll(pages) {
  return pages.some((page) => page.hidden) ? pages.map((page) => (page.hidden ? { ...page, hidden: false } : page)) : pages;
}

/** @param {Page[]} pages */
export const visible = (pages) => pages.filter((page) => !page.hidden);
/** @param {Page[]} pages @param {Set<number>} ids @param {number} step */
export function movePages(pages, ids, step) {
  const next = pages.slice();
  if (step < 0) {
    for (let i = 1; i < next.length; i++) {
      if (ids.has(next[i].id) && !ids.has(next[i - 1].id)) [next[i - 1], next[i]] = [next[i], next[i - 1]];
    }
  } else {
    for (let i = next.length - 2; i >= 0; i--) {
      if (ids.has(next[i].id) && !ids.has(next[i + 1].id)) [next[i], next[i + 1]] = [next[i + 1], next[i]];
    }
  }
  return next;
}

/** @param {Page[]} pages @param {number} fromId @param {number} toId */
export function rangeIds(pages, fromId, toId) {
  const from = pages.findIndex((page) => page.id === fromId);
  const to = pages.findIndex((page) => page.id === toId);
  if (from < 0 || to < 0) return [];
  return pages.slice(Math.min(from, to), Math.max(from, to) + 1).map((page) => page.id);
}

// Moves the entries of `ids` (kept in their order) right before or right after the entry `targetId`.
/** @template {{ id: number }} T @param {T[]} list @param {Set<number>} ids @param {number} targetId @param {boolean} after */
export function place(list, ids, targetId, after) {
  if (ids.has(targetId)) return list;
  const rest = list.filter((entry) => !ids.has(entry.id));
  const index = rest.findIndex((entry) => entry.id === targetId);
  if (index < 0) return list;
  const at = index + (after ? 1 : 0);
  return [...rest.slice(0, at), ...list.filter((entry) => ids.has(entry.id)), ...rest.slice(at)];
}

// A run is named by its first page. Moves the runs named in `keys` right before or after the run `targetKey`.
/** @param {Run} run */
export const runKey = (run) => run.pages[0].id;
/** @param {Page[]} pages @param {Set<number>} keys @param {number} targetKey @param {boolean} after */
export function moveRuns(pages, keys, targetKey, after) {
  const runs = runsOf(pages);
  const moving = new Set(runs.filter((run) => keys.has(runKey(run))).flatMap((run) => run.pages.map((page) => page.id)));
  const target = runs.find((run) => runKey(run) === targetKey);
  return target ? place(pages, moving, target.pages[after ? target.pages.length - 1 : 0].id, after) : pages;
}

// Moves the run `key` one run up (step -1) or down (step 1).
/** @param {Page[]} pages @param {number} key @param {number} step */
export function stepRun(pages, key, step) {
  const runs = runsOf(pages);
  const index = runs.findIndex((run) => runKey(run) === key);
  const neighbor = index < 0 ? undefined : runs[index + step];
  return neighbor ? moveRuns(pages, new Set([key]), runKey(neighbor), step > 0) : pages;
}

// A cut sits after the page whose id is in `cuts`: the pages between two cuts make one part.
/** @param {Page[]} pages @param {Set<number>} cuts */
export function partsOf(pages, cuts) {
  /** @type {Page[][]} */
  const parts = [[]];
  pages.forEach((page, index) => {
    parts[parts.length - 1].push(page);
    if (cuts.has(page.id) && index < pages.length - 1) parts.push([]);
  });
  return parts;
}

/** @param {Page[]} pages @param {number} size */
export function cutEvery(pages, size) {
  /** @type {Set<number>} */
  const cuts = new Set();
  for (let i = size - 1; i < pages.length - 1; i += size) cuts.add(pages[i].id);
  return cuts;
}

// A cut right before each of the pages `starts`, so that a part begins on each of them.
/** @param {Page[]} pages @param {Set<number>} starts */
export function cutBefore(pages, starts) {
  /** @type {Set<number>} */
  const cuts = new Set();
  pages.forEach((page, index) => {
    if (index > 0 && starts.has(page.id)) cuts.add(pages[index - 1].id);
  });
  return cuts;
}

// The pages that begin a chapter: `starts` gives, for each file, the indexes of its pages where its outline begins one.
/** @param {Page[]} pages @param {Map<number, Set<number>>} starts */
export const chapterPages = (pages, starts) => new Set(pages.filter((page) => page.file !== null && page.source !== null && starts.get(page.file)?.has(page.source)).map((page) => page.id));

// The longest parts that hold within `limit` bytes, and their sizes. `sizeOf` builds consecutive pages and gives their real
// size, which is not the sum of the pages (they share fonts and pictures). A page over the limit alone is a part of its own.
/** @param {Page[]} pages @param {number} limit @param {(pages: Page[]) => Promise<number>} sizeOf */
export async function cutToFit(pages, limit, sizeOf) {
  const shown = visible(pages);
  /** @type {Set<number>} */
  const cuts = new Set();
  /** @type {number[]} */
  const sizes = [];
  let start = 0;
  while (start < shown.length) {
    const from = start;
    const room = shown.length - from;
    let size = await sizeOf(shown.slice(from, from + 1));
    let good = 1;
    let bad = size > limit ? 2 : room + 1;
    while (bad - good > 1) {
      const count = bad > room ? Math.min(good * 2, room) : (good + bad) >> 1;
      const measured = await sizeOf(shown.slice(from, from + count));
      if (measured <= limit) {
        good = count;
        size = measured;
      } else {
        bad = count;
      }
    }
    sizes.push(size);
    start += good;
    if (start < shown.length) cuts.add(shown[start - 1].id);
  }
  return { cuts, sizes };
}

/** @param {Page[]} pages @param {Set<number>} cuts */
export function keepCuts(pages, cuts) {
  const cuttable = new Set(pages.slice(0, -1).map((page) => page.id));
  return new Set([...cuts].filter((id) => cuttable.has(id)));
}

// Adds a cut after each of the pages `ids`, or removes them all when every one of them already has one.
/** @param {Page[]} pages @param {Set<number>} cuts @param {Set<number>} ids */
export function toggleCuts(pages, cuts, ids) {
  const targets = pages.slice(0, -1).filter((page) => ids.has(page.id)).map((page) => page.id);
  if (targets.length === 0) return cuts;
  const remove = targets.every((id) => cuts.has(id));
  const next = new Set(cuts);
  for (const id of targets) {
    if (remove) next.delete(id);
    else next.add(id);
  }
  return next;
}

// The parts that go into the result: the pages between two cuts, without the hidden ones, and no empty part.
/** @param {Page[]} pages @param {Set<number>} cuts */
export function exportParts(pages, cuts) {
  return partsOf(pages, cuts).map(visible).filter((part) => part.length > 0);
}
