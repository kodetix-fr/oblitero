import { byId, icon, iconButton, sortable } from './dom.js';
import { t } from './i18n.js';

/** @typedef {{ id: number, name: string, detail: string, hidden: boolean, thumb: () => HTMLCanvasElement, tone: number | null }} FileRow */

// The list of files: one row for each run of pages that come from the same file. `onMove(ids, targetId, after)` follows
// the drag of a row; the buttons of a row call `onStep(id, step)`, `onToggle(id)`, `onOpen(id)` and `onRemove(id)`.
/**
 * @param {{ onMove: (ids: Set<number>, targetId: number, after: boolean) => void, onStep: (id: number, step: number) => void,
 *   onToggle: (id: number) => void, onOpen: (id: number) => void, onRemove: (id: number) => void }} handlers
 */
export function initFiles({ onMove, onStep, onToggle, onOpen, onRemove }) {
  const list = byId('file-list');
  /** @type {{ source: number | null, group: Set<number> }} */
  const drag = { source: null, group: new Set() };

  /** @param {FileRow} run @param {number} index @param {number} count */
  function row(run, index, count) {
    const element = document.createElement('li');
    element.className = 'file';
    element.draggable = true;
    element.dataset.id = String(run.id);
    if (run.hidden) element.dataset.hidden = '';
    if (run.tone !== null) {
      element.dataset.file = '';
      element.style.setProperty('--file-tone', String(run.tone));
    }
    const grip = document.createElement('span');
    grip.className = 'grip';
    grip.append(icon('grip'));
    const number = document.createElement('span');
    number.className = 'num';
    number.textContent = String(index + 1);
    const thumb = document.createElement('span');
    thumb.className = 'file-thumb';
    thumb.append(run.thumb());
    const text = document.createElement('span');
    text.className = 'file-text';
    const name = Object.assign(document.createElement('span'), { className: 'name', textContent: run.name, title: run.name });
    const detail = Object.assign(document.createElement('span'), { className: 'pages', textContent: run.detail });
    text.append(name, detail);
    const actions = document.createElement('span');
    actions.className = 'file-actions';
    /** @param {string} name @param {string} tip @param {() => void} onClick @param {boolean} [disabled] */
    const button = (name, tip, onClick, disabled) => iconButton(name, `${run.name}: ${tip}`, onClick, disabled, tip);
    actions.append(
      button('pages', t('files.open'), () => onOpen(run.id)),
      button(run.hidden ? 'eye' : 'eye-off', t(run.hidden ? 'files.show' : 'files.hide'), () => onToggle(run.id)),
      button('up', t('files.up'), () => onStep(run.id, -1), index === 0),
      button('down', t('files.down'), () => onStep(run.id, 1), index === count - 1),
      button('x', t('files.remove'), () => onRemove(run.id)),
    );
    element.append(grip, number, thumb, text, actions);
    return element;
  }

  sortable(list, { entry: '.file', idOf: (element) => Number(element.dataset.id), axis: 'y', state: drag, onMove });
  return { render: (/** @type {FileRow[]} */ runs) => list.replaceChildren(...runs.map((run, index) => row(run, index, runs.length))) };
}
