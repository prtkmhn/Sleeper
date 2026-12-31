import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const HOME = 'https://lull.test', url = (u: string | { url: string }) => new URL(typeof u === 'string' ? u : u.url, HOME).href;
/** The service worker in a small world of its own: caches in memory, and a network that answers with what it was asked for. */
function worker(kept: Record<string, Record<string, string>>) {
  const all = new Map(Object.entries(kept).map(([n, c]) => [n, new Map(Object.entries(c).map(([k, v]) => [url(k), v]))])), asked: string[] = [];
  const open = (n: string) => { const c = all.get(n) ?? new Map<string, string>(); all.set(n, c); return {
    keys: async () => [...c.keys()].map((u) => ({ url: u })), match: async (k: string | { url: string }) => c.get(url(k)), put: async (k: string | { url: string }, v: string | { body: string }) => { c.set(url(k), typeof v === 'string' ? v : v.body); },
    addAll: async (l: string[]) => l.forEach((k) => c.set(url(k), 'new')), delete: async (k: { url: string }) => { for (const u of [...c.keys()]) if (u.split('?')[0] === url(k).split('?')[0]) c.delete(u); },
  }; };
  const on = new Map<string, (e: unknown) => void>();
  const answer = (body: string) => ({ ok: true, body, headers: { get: () => null }, clone: () => answer(body) });
  runInNewContext(readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8'), {
    URL, console, self: { addEventListener: (n: string, f: (e: unknown) => void) => on.set(n, f), location: { origin: HOME }, skipWaiting() {}, clients: { claim() {} } },
    caches: { open: async (n: string) => open(n), keys: async () => [...all.keys()], delete: async (n: string) => all.delete(n), match: async (k: { url: string }) => { for (const c of all.values()) if (c.has(url(k))) return c.get(url(k)); } },
    fetch: async (r: string | { url: string }) => { asked.push(url(r)); return answer('from the net'); },
  });
  const settle = () => new Promise((f) => setTimeout(f, 5));
  return {
    all, asked, settle,
    async tell(name: string) { let done: Promise<unknown> = Promise.resolve(); on.get(name)!({ waitUntil: (p: Promise<unknown>) => { done = p; } }); await done; await settle(); },
    async get(path: string, headers: string[] = []) { let answered = false; on.get('fetch')!({ request: { url: HOME + path, method: 'GET', mode: 'cors', headers: { has: (h: string) => headers.includes(h) } }, respondWith: (p: Promise<unknown>) => { answered = true; void p; } }); await settle(); return answered; },
  };
}

describe('the service worker', () => {
  it('takes the songs along when a new version of Lull comes', async () => {
    const w = worker({ 'lull-v3-old': { '/': 'old page', '/assets/a.js': 'old', '/beds/rain-1.m4a?v=x': 'rain', '/beds/beds.json': 'list', '/samples/piano-60.m4a': 'piano' }, 'lull-songs': { '/beds/sleep-1.m4a?v=y': 'sleep' } });
    await w.tell('install'); await w.tell('activate');
    expect([...w.all.keys()].sort()).toEqual(['lull-songs', 'lull-v3-']);
    expect(Object.fromEntries(w.all.get('lull-songs')!)).toEqual({ [url('/beds/sleep-1.m4a?v=y')]: 'sleep', [url('/beds/rain-1.m4a?v=x')]: 'rain' });
    // The instruments stay usable at once and are then fetched afresh.
    expect(w.all.get('lull-v3-')!.get(url('/samples/piano-60.m4a'))).toBe('from the net');
    expect(w.all.get('lull-v3-')!.get(url('/'))).toBe('new'); expect(w.all.get('lull-v3-')!.has(url('/assets/a.js'))).toBe(false);
  });
  it('keeps a song that is played, one recording of each name', async () => {
    const w = worker({ 'lull-songs': { '/beds/rain-1.m4a?v=old': 'old rain' } });
    expect(await w.get('/beds/rain-1.m4a?v=new')).toBe(true);
    expect([...w.all.get('lull-songs')!.keys()]).toEqual([url('/beds/rain-1.m4a?v=new')]);
    w.asked.length = 0; await w.get('/beds/rain-1.m4a?v=new'); expect(w.asked).toEqual([]);
  });
  it('keeps the extra songs beside the others', async () => { const w = worker({}); await w.get('/auditions/autumn-1.m4a'); expect([...w.all.get('lull-songs')!.keys()]).toEqual([url('/auditions/autumn-1.m4a')]); });
  it('keeps the whole songs by real artists', async () => { const w = worker({}); await w.get('/real/rain/waiting-1.m4a'); expect([...w.all.get('lull-songs')!.keys()]).toEqual([url('/real/rain/waiting-1.m4a')]); });
  it('keeps the real parts of a woven song too', async () => { const w = worker({}); await w.get('/parted/rain/a1-piano-a.m4a'); expect([...w.all.get('lull-songs')!.keys()]).toEqual([url('/parted/rain/a1-piano-a.m4a')]); });
  it('keeps the spoken lines through a new version, one file of each name', async () => {
    const w = worker({ 'lull-spoken': { '/voice/anna-calm.voice?v=a': 'old' } }); await w.tell('install'); await w.tell('activate'); expect(w.all.get('lull-spoken')!.size).toBe(1);
    await w.get('/voice/anna-calm.voice?v=b'); expect([...w.all.get('lull-spoken')!.keys()]).toEqual([url('/voice/anna-calm.voice?v=b')]); w.asked.length = 0; await w.get('/voice/anna-calm.voice?v=b'); expect(w.asked).toEqual([]);
  });
  it('stays out of it when the page puts a song away itself', async () => { const w = worker({}); expect(await w.get('/beds/rain-1.m4a?v=new', ['x-keep'])).toBe(false); expect(w.asked).toEqual([]); });
});
