/** @template T @param {number} [limit] */
export function createHistory(limit = 100) {
  /** @type {T[]} */
  const past = [];
  /** @type {T[]} */
  const future = [];
  return {
    push(/** @type {T} */ state) {
      past.push(state);
      if (past.length > limit) past.shift();
      future.length = 0;
    },
    undo(/** @type {T} */ current) {
      if (past.length === 0) return null;
      future.push(current);
      return /** @type {T} */ (past.pop());
    },
    redo(/** @type {T} */ current) {
      if (future.length === 0) return null;
      past.push(current);
      return /** @type {T} */ (future.pop());
    },
    get states() {
      return [...past, ...future];
    },
    get snapshot() {
      return { past: [...past], future: [...future] };
    },
    restore(/** @type {{ past: T[], future: T[] }} */ saved) {
      past.splice(0, Infinity, ...saved.past);
      future.splice(0, Infinity, ...saved.future);
    },
    clear() {
      past.length = 0;
      future.length = 0;
    },
    get canUndo() {
      return past.length > 0;
    },
    get canRedo() {
      return future.length > 0;
    },
  };
}
