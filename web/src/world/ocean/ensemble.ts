import { partNames } from '../../core/parted';
import { NATURE_NAMES, type NatureName } from '../../core/mix';
import { SOUND_NAME, toThing, type SeaMix } from './heard';
import { CAST, KIND } from './kinds';

export const INSTRUMENTS = ['Strings', 'Clarinet', 'Piano', 'Flute'] as const;
/** The part of the song each of them holds: a recording is one finished sound, so these are its registers and not its instruments. */
export const PIECES = ['deep', 'warm', 'melody', 'bright'] as const;
export const PLAYERS = ['bass', 'pad', 'bells', 'arp'] as const;
export type Effect = NatureName | 'noise';
export const WATER: Record<Effect, string> = {
  noise: 'sardine', rain: 'silverside', wind: 'sailfish', waves: 'dolphin', thunder: 'hammerhead',
  crickets: 'fireflySquid', stream: 'seaOtter', fire: 'angler', reef: 'clownfish', whaleSong: 'humpback',
  whaleClicks: 'narwhal', deepHum: 'blueWhale', softHush: 'mola', vinyl: 'ammonite', gulls: 'gull', birds: 'songbird',
};
export const SKY: Partial<Record<Effect, string>> = {
  noise: 'starling', rain: 'swallow', wind: 'kite', waves: 'pelican', thunder: 'eagle', crickets: 'owl', gulls: 'gull', birds: 'songbird',
};
export const skyWorld = (id: string) => ['ocean','move','wake','skipping'].includes(id);
export interface SoundAnimal { id: Effect; kind: string; name: string; level: number; many: number }
const labels: Partial<Record<Effect, string>> = { vinyl: 'Old record', whaleClicks: 'Clicks' };
export function effects(sky: boolean, color: string, mix?: SeaMix) {
  const list: SoundAnimal[] = [];
  for (const id of ['noise' as const, ...NATURE_NAMES]) {
    const kind = (sky ? SKY : WATER)[id];
    if (!kind) continue;
    const name = id === 'noise' ? color[0].toUpperCase() + color.slice(1) + ' noise' : labels[id] ?? SOUND_NAME[id];
    const level = !mix ? 0 : id === 'noise' ? 2 * (mix.noise ?? 0) : toThing(mix.level[id], mix.rest[id] ?? .4);
    const many = id === 'noise' ? (sky ? 22 : 14) : id === 'rain' ? (sky ? 5 : 8) : id === 'waves' ? 2 : 1;
    list.push({ id, kind, name, level, many });
  }
  return list;
}
/** What the four hold in this song: its real parts where it has them. */
export const instrumentsIn = (song?: string): readonly string[] => (song && partNames(song)) || INSTRUMENTS;
export function playersAt(at: string, song?: string) {
  const cast = CAST[at] ?? CAST.focus;
  return PLAYERS.map((part, band) => ({
    part, id: 'player-' + part, name: instrumentsIn(song)[band], piece: song && partNames(song) ? undefined : PIECES[band], animal: KIND[cast[band].kind].name,
  }));
}
export function castList(at: string, color: string) {
  const sky = skyWorld(at);
  const names: { id: string; name: string; animal: string }[] = playersAt(at);
  for (const { id, name, kind } of effects(false, color)) {
    if (sky && !SKY[id]) continue;
    names.push({ id, name, animal: sky ? SKY[id]! : kind === 'hammerhead' ? 'Hammerhead' : kind === 'humpback' ? 'Humpback' : KIND[kind]?.name ?? kind });
  }
  return names;
}
