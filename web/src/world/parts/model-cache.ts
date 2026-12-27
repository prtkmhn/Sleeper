import type { Cast, Fit } from './sculpt';

// Only generated numbers are stored, never textures, audio or personal data.
// Bump the revision when a sculptor, UV layout or species definition changes.
const REVISION = 1, MAX = 32 * 1024 * 1024;
export function castKey(id: string, details: number[], fit?: Fit) {
  return JSON.stringify([REVISION, id, details, fit?.most, fit?.along, fit?.below, fit?.slim]);
}
export function usable(casts: Cast[] | undefined, count: number): casts is Cast[] {
  return Array.isArray(casts) && casts.length === count && casts.every(c => {
    if (!(c?.pos instanceof Float32Array) || !(c.idx instanceof Uint32Array)) return false;
    const n = c.pos.length/3;
    return n > 0 && c.idx.length > 0 && c.idx.length%3 === 0 && c.nrm?.length === n*3 &&
      c.skin?.length === n*3 && c.uv?.length === n*2 && c.fin?.length === n*2 && c.ao?.length === n &&
      c.sheet?.w > 0 && c.sheet.h > 0 && c.reach > 0;
  });
}

let opening: Promise<IDBDatabase | undefined> | undefined;
function open() {
  return opening ??= new Promise(resolve => {
    if (typeof indexedDB === 'undefined') return resolve(undefined);
    const req = indexedDB.open('lull-models', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('forms');
      req.result.createObjectStore('sizes').createIndex('age', 'age');
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); opening = undefined; };
      resolve(db);
    };
    req.onerror = req.onblocked = () => resolve(undefined);
  });
}

export async function recall(key: string, count: number) {
  try {
    const db = await open();
    if (!db) return;
    return await new Promise<Cast[] | undefined>(resolve => {
      const req = db.transaction('forms').objectStore('forms').get(key);
      req.onsuccess = () => resolve(usable(req.result,count) ? req.result : undefined);
      req.onerror = () => resolve(undefined);
    });
  } catch { return; }
}

// IndexedDB takes its structured clone synchronously at put(). Queue it
// before transferring ownership of the buffers to the drawing thread.
export async function remember(key: string, casts: Cast[]) {
  try {
    const db = await open();
    if (!db || !casts.length) return;
    let bytes = 0;
    for (const c of casts) for (const a of [c.pos,c.nrm,c.skin,c.fin,c.uv,c.idx,c.ao]) bytes += a.byteLength;
    if (bytes > MAX / 4) return;
    const tx = db.transaction(['forms','sizes'],'readwrite');
    const forms = tx.objectStore('forms'), sizes = tx.objectStore('sizes');
    forms.put(casts,key);
    sizes.put({ age: Date.now(), bytes },key);
    // Visit only tiny metadata records. Evict oldest first without
    // reading other meshes into the worker just to measure the cache.
    const cursor = sizes.index('age').openCursor(null,'prev');
    let sum = 0;
    cursor.onsuccess = () => {
      const c = cursor.result;
      if (!c) return;
      sum += c.value.bytes;
      if (sum > MAX) { forms.delete(c.primaryKey); c.delete(); }
      c.continue();
    };
  } catch { /* Private browsing, a blocked store or no space. */ }
}
