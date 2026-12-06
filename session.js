// The work of a tab, kept in IndexedDB so that a reload brings it back. Each tab has its own, named in sessionStorage; the
// work of a tab that was closed is deleted the next time the app opens. Nothing here is sent anywhere.
import { open } from './about.js';

const LOCK = 'session:';
/** @param {string} id */
const stateKey = (id) => ['session', id];
/** @param {string} id */
const filesOf = (id) => IDBKeyRange.bound(['file', id], ['file', id, []]);

/** @template T @param {IDBTransactionMode} mode @param {(store: IDBObjectStore) => T} work @returns {Promise<T>} */
async function inStore(mode, work) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('kv', mode);
      const result = work(tx.objectStore('kv'));
      tx.oncomplete = () => resolve(result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

// The lock says the tab is alive. A duplicated tab comes with the same name and takes the lock: `onLost` tells the first
// tab, which must stop writing.
/** @param {() => void} onLost */
export function claimSession(onLost) {
  const id = sessionStorage.getItem('session') ?? crypto.randomUUID();
  sessionStorage.setItem('session', id);
  navigator.locks.request(LOCK + id, { steal: true }, () => new Promise(() => {})).catch(onLost);
  return id;
}

// Written at once, where the deletion of a session takes a moment that a reload can cut short.
/** @param {boolean} emptied */
export const markEmptied = (emptied) => (emptied ? sessionStorage.setItem('session-emptied', '1') : sessionStorage.removeItem('session-emptied'));
export const wasEmptied = () => sessionStorage.getItem('session-emptied') !== null;

// shortcut: a tab caught between the two pages of a reload looks closed, and would lose its work if another tab opened at
// that instant; give the sessions a date and a grace period if it ever happens.
/** @param {string} mine */
export async function dropClosedSessions(mine) {
  const alive = new Set((await navigator.locks.query()).held?.map((lock) => lock.name));
  const keys = await inStore('readonly', (store) => store.getAllKeys(IDBKeyRange.bound(['session'], ['session', []])));
  const closed = /** @type {string[][]} */ (keys.result).map(([, id]) => id).filter((id) => id !== mine && !alive.has(LOCK + id));
  if (closed.length) await inStore('readwrite', (store) => closed.forEach((id) => (store.delete(stateKey(id)), store.delete(filesOf(id)))));
}

/** @param {string} id */
export const dropSession = (id) => inStore('readwrite', (store) => (store.delete(stateKey(id)), store.delete(filesOf(id))));

// One transaction, so that the state never points to files of another moment. A file of `files` that is null is deleted.
/** @param {string} id @param {unknown} state @param {Map<number, unknown>} files */
export const writeSession = (id, state, files) =>
  inStore('readwrite', (store) => {
    for (const [index, file] of files) file ? store.put(file, ['file', id, index]) : store.delete(['file', id, index]);
    store.put(state, stateKey(id));
  });

/** @param {string} id @returns {Promise<{ state: any, files: Map<number, any> } | null>} */
export async function readSession(id) {
  const { state, keys, values } = await inStore('readonly', (store) => ({ state: store.get(stateKey(id)), keys: store.getAllKeys(filesOf(id)), values: store.getAll(filesOf(id)) }));
  if (!state.result) return null;
  return { state: state.result, files: new Map(/** @type {[string, string, number][]} */ (keys.result).map(([, , index], at) => [index, values.result[at]])) };
}
