// Loads the mascot's drawings on demand (one lazy chunk each, src/character/artIndex.js) and keeps
// the loaded ones, so the component can draw synchronously from what has arrived.
import { ART_LOADERS } from './artIndex.js';

const loaded = new Map();
const pending = new Map();

/** The drawing if it has loaded, else null. */
export const peekArt = id => loaded.get(id) || null;

/** Resolves to the drawing. A failed load (offline, a tap drawing not cached yet) can be retried. */
export function loadArt(id) {
  if (loaded.has(id)) return Promise.resolve(loaded.get(id));
  const load = ART_LOADERS[id];
  if (!load) return Promise.reject(new RangeError(`loadArt: no drawing "${id}"`));
  if (!pending.has(id)) {
    pending.set(id, load().then(m => { loaded.set(id, m.default); return m.default; })
      .finally(() => pending.delete(id)));
  }
  return pending.get(id);
}
