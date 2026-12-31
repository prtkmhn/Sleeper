import { afterEach, describe, expect, it, vi } from 'vitest';

const audio = vi.hoisted(() => ({
  ready: true, modeId: '', beds: { current: undefined, judge: vi.fn() },
  start: vi.fn(async () => {}), setMode: vi.fn(), setWorld: vi.fn(), setParams: vi.fn(), near: vi.fn(), setBlend: vi.fn(),
  setVolume: vi.fn(), setTrims: vi.fn(), setBed: vi.fn(), setParts: vi.fn(), setHush: vi.fn(), setNoiseColor: vi.fn(),
  play: vi.fn(), pause: vi.fn(), chime: vi.fn(),
}));
vi.mock('../audio/player', () => ({ player: audio }));

async function open(saved: object = {}) {
  const values = new Map<string, string>([['lull.settings', JSON.stringify({ look: 'ride', whole: true, ...saved })]]);
  vi.stubGlobal('localStorage', { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => values.set(k, v), removeItem: (k: string) => values.delete(k) });
  vi.stubGlobal('window', globalThis); vi.stubGlobal('navigator', {}); vi.stubGlobal('addEventListener', vi.fn());
  return { ...await import('./session'), ...await import('./store'), ...await import('../core/stage') };
}
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.resetModules(); vi.clearAllMocks(); });

describe('songs in the ocean', () => {
  it('opens with its suggestion, chosen by nobody, so the places go on bringing theirs', async () => {
    const s = await open(); s.openWith();
    expect(s.getSession().modeId).toBe(s.suggestion().id); expect(s.isFollowing()).toBe(true); expect(s.suggestion().why).toBeTruthy();
    expect(s.settings.get().habits.last).toEqual([s.getSession().modeId]);
    const other = s.OCEAN_SONGS.find((id) => id !== s.getSession().modeId)!, from = s.getSession().modeId;
    s.crossTo(from, [{ song: from, share: 1 }]); s.crossTo(other, [{ song: other, share: 1 }]); expect(s.getSession().modeId).toBe(other); expect(s.isFollowing()).toBe(true);
  });
  it('Next stays wherever you swim, goes through all eighteen, and back the same way', async () => {
    const s = await open(); s.openWith('ocean'); const way = ['ocean'];
    for (let i = 0; i < 17; i++) { s.nextSong(); way.push(s.getSession().modeId); }
    expect(new Set(way).size).toBe(18); expect(s.isFollowing()).toBe(false);
    s.crossTo('ice', [{ song: 'ice', share: 1 }]); expect(s.getSession().modeId).toBe(way[17]);
    for (let i = 16; i >= 0; i--) { s.previousSong(); expect(s.getSession().modeId).toBe(way[i]); }
    s.previousSong(); expect(s.getSession().modeId).not.toBe('ocean');
  });
  it('a song you never want goes at once, stays away from Next, from the opening and from its own place, and may come back', async () => {
    const s = await open({ favorites: ['m:rain'] }); s.openWith('rain'); s.setNever('rain', true);
    expect(s.getSession().modeId).not.toBe('rain'); expect(s.settings.get().favorites).toEqual([]); expect(s.isNever('rain')).toBe(true);
    for (let i = 0; i < 40; i++) { s.nextSong(); expect(s.getSession().modeId).not.toBe('rain'); }
    s.followPlaces(true, 'rain'); expect(s.getSession().modeId).not.toBe('rain');
    s.crossTo('relax', [{ song: 'relax', share: 1 }]); s.crossTo('ocean', [{ song: 'ocean', share: 1 }]); s.crossTo('rain', [{ song: 'rain', share: 1 }]); expect(s.getSession().modeId).toBe('ocean');
    s.setNever('rain', false); s.crossTo('ocean', [{ song: 'ocean', share: 1 }]); s.crossTo('rain', [{ song: 'rain', share: 1 }]); expect(s.getSession().modeId).toBe('rain');
  });
  it('learns from what you hear and what you leave', async () => {
    vi.useFakeTimers({ now: new Date(2026, 0, 5, 9, 0) });
    const s = await open(); await s.play('study', true); vi.advanceTimersByTime(20 * 6e4); await s.play('move', true); vi.advanceTimersByTime(12e3); await s.play('rain', true);
    const { songs } = s.settings.get().habits;
    expect(songs.study.at[1]).toBeGreaterThan(19); expect(songs.move).toMatchObject({ left: 1, at: [0, 0, 0, 0] });
  });
  it('the ride keeps its sixteen in their order', async () => {
    const s = await open({ whole: false }); s.selectMode('focus');
    for (let i = 0; i < 16; i++) { s.nextSong(); expect(s.getSession().modeId).toBe(s.STAGE_IDS[(s.STAGE_IDS.indexOf('focus') + i + 1) % 16]); }
  });
});

describe('music without end', () => {
  it('plays on for three days in the world you are in, whatever the hour, when no timer is set', async () => {
    vi.useFakeTimers({ now: new Date(2026, 0, 5, 9, 0) });
    const s = await open({ auto: true }); vi.stubGlobal('document', { addEventListener: vi.fn(), visibilityState: 'visible' }); s.boot();
    for (const song of ['ice', 'g-stillwater-1']) {
      s.visitOceanWorld('ice'); await s.play(song); audio.pause.mockClear();
      for (let h = 0; h < 72; h++) { vi.advanceTimersByTime(3600e3); s.crossTo('ice', [{ song: 'ice', share: 1 }]); }
      expect(s.getSession()).toMatchObject({ playing: true, modeId: song, timerEndsAt: 0, endingAt: 0 }); expect(s.settings.get().oceanWorld).toBe('ice'); expect(audio.pause).not.toHaveBeenCalled();
    }
  });
});

describe('explicit ocean visits', () => {
  it('a destination wins over manual music, and a later song cannot move the rider', async () => {
    const s = await open();
    s.resumeOcean('focus');
    s.crossTo('focus');
    for (const id of s.OCEAN_SONGS) {
      s.selectMode(id === 'rain' ? 'study' : 'rain');
      s.visitOceanWorld(id);
      expect(s.settings.get().oceanWorld).toBe(id);
      expect(s.getSession().modeId).toBe(id);
      s.selectMode('lullaby');
      expect(s.settings.get().oceanWorld).toBe(id);
    }
    s.visitOceanWorld('unknown');
    expect(s.getSession().modeId).toBe('lullaby');
  });
  it('restores a manually chosen song in Ice Cave and keeps saved preferences', async () => {
    const s = await open({ oceanWorld:'ice', lastMode:'lullaby', favorites:['m:study'], tide:.73, trims:{ lullaby:{ bass:.32 } } });
    s.resumeOcean();
    s.crossTo('ice');
    expect(s.getSession().modeId).toBe('lullaby');
    expect(s.settings.get()).toMatchObject({ oceanWorld:'ice', favorites:['m:study'], tide:.73, trims:{ lullaby:{ bass:.32 } } });
    s.visitOceanWorld('study');
    expect(s.getSession().modeId).toBe('study');
    expect(s.settings.get().oceanMix?.trims.bass).toBe(.32);
  });
  it('a late start cannot undo a destination or reset the sleep clock', async () => {
    const s = await open();
    await s.play('focus');
    s.setTimer('fixed', 20);
    const end = s.getSession().timerEndsAt;
    let finish!: () => void;
    audio.start.mockImplementationOnce(() => new Promise<void>(r => { finish = r; }));
    const old = s.play('rain');
    s.visitOceanWorld('ice');
    finish();
    await old;
    expect(s.getSession()).toMatchObject({modeId:'ice', timerEndsAt:end, starting:false});
  });
});

describe('one working ocean mix and an independent snapshot', () => {
  it('carries muted players and nature, noise colour and master levels across the catalogue', async () => {
    const s = await open({ softV: 1 });
    const { worldSongs } = await import('../core/worlds');
    s.resumeOcean('lullaby');
    s.setTrim('bells', 1.36);
    s.setTrim('arp', 0);
    s.setMixLevel('recording', .72);
    s.setMixLevel('animals', .84);
    s.setNature('rain', .27);
    s.setNature('waves', 0);
    s.setHush(.17, 'brown');
    s.keepMix();
    const snapshot = structuredClone(s.settings.get().oceanMix!);
    const saved = structuredClone(s.settings.get().keptOceanMix!);
    for (const id of [...s.OCEAN_SONGS, ...worldSongs().flatMap(w => w.songs.map(song => song.id))]) {
      s.selectMode(id);
      expect(s.settings.get().oceanMix).toEqual(snapshot);
    }
    s.visitOceanWorld('ice');
    s.setVolume(.39);
    s.resetTrims(); s.setHush(0, 'pink');
    expect(s.settings.get().oceanMix?.trims.bells).toBeUndefined();
    expect(s.settings.get().keptOceanMix).toEqual(saved);
    s.recallMix(saved);
    expect(s.settings.get()).toMatchObject({ oceanWorld:'ice', volume:.39, hush:.17, hushColor:'brown' });
    expect(s.settings.get().oceanMix).toEqual(snapshot);
    expect(audio.setHush).toHaveBeenLastCalledWith(.17, 'brown');
    expect(audio.setTrims).toHaveBeenLastCalledWith(expect.objectContaining({ bells:1.36, arp:0, rain:.27, waves:0 }), expect.objectContaining({ recording:.72, animals:.84 }));
  });
  it('keeps legacy song snapshots accessible and independent after saving an ocean mix', async () => {
    const legacy = {mix:{animals:.33}, trims:{pad:.68}, hush:.14, hushColor:'pink'};
    const s = await open({softV:1, kept:{focus:legacy}, trims:{focus:{bass:.23}}});
    s.resumeOcean('focus');
    s.keepMix();
    const saved = s.settings.get().keptOceanMix!;
    expect(saved.trims.bass).toBe(.23);
    expect(s.settings.get().kept.focus).toEqual(legacy);
    s.recallMix(s.settings.get().kept.focus);
    expect(s.settings.get().oceanMix).toMatchObject({mix:{animals:.33}, trims:{pad:.68}});
    expect(s.settings.get().keptOceanMix).toEqual(saved);
    s.recallMix(saved);
    expect(s.settings.get().oceanMix?.trims.bass).toBe(.23);
  });
});

describe('whole songs in a place', () => {
  const start = async () => { const s = await open(), { realOf } = await import('../core/real'), { player } = await import('../audio/player'), real = realOf('rain').map((r) => r.id), heard = (t: string | null) => (player as unknown as { onTrack(t: string | null): void }).onTrack(t); s.boot(); s.openWith('rain'); s.crossTo('rain', [{ song: 'rain', share: 1 }]); return { s, real, heard }; };
  it('Rain stays Rain while its songs go by, and says which one it is', async () => {
    const { s, real, heard } = await start(); expect(s.heardSong()).toBe('rain');
    heard(real[2]); expect(s.getSession().modeId).toBe('rain'); expect(s.heardSong()).toBe(real[2]); heard(real[3]); expect(s.heardSong()).toBe(real[3]); expect(s.isFollowing()).toBe(true);
  });
  it('Next goes to the next one of them and round, and the place still brings its own music when you swim on', async () => {
    const { s, real, heard } = await start(); heard(real[4]); s.nextSong(); expect(s.getSession().modeId).toBe(real[5]); heard(real[5]); s.nextSong(); expect(s.getSession().modeId).toBe(real[0]); s.previousSong(); expect(s.getSession().modeId).toBe(real[5]);
    expect(s.isFollowing()).toBe(true); s.crossTo('ocean', [{ song: 'ocean', share: 1 }]); expect(s.getSession().modeId).toBe('ocean');
  });
  it('one you chose hands over to the one after it', async () => {
    (audio as unknown as { goesOn: unknown }).goesOn = vi.fn(); const { s, real, heard } = await start(); s.selectMode(real[1]); heard(real[1]); expect(s.getSession().modeId).toBe(real[1]);
    heard(real[2]); expect(s.getSession().modeId).toBe(real[2]); expect((audio as unknown as { goesOn: unknown }).goesOn).toHaveBeenCalledWith(real[2]); expect(s.isFollowing()).toBe(true);
  });
  it('chosen in another place it stays with you, like every song you ask for', async () => { const { s, real } = await start(); s.crossTo('ocean', [{ song: 'ocean', share: 1 }]); s.selectMode(real[0]); expect(s.isFollowing()).toBe(false); s.crossTo('sleep', [{ song: 'sleep', share: 1 }]); expect(s.getSession().modeId).toBe(real[0]); });
  it('one you never want goes at once and is passed over', async () => { const { s, real, heard } = await start(); heard(real[1]); s.setNever(real[1], true); expect(s.getSession().modeId).toBe(real[2]); heard(real[2]); s.previousSong(); expect(s.getSession().modeId).toBe(real[0]); });
  it('the song a machine made does not come back by itself', async () => { const s = await open({ oceanWorld: 'rain', lastMode: 'p-rain-1' }); s.resumeOcean(); expect(s.getSession().modeId).toBe('rain'); expect(s.isFollowing()).toBe(true); });
});
