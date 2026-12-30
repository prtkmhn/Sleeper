// Your own songs as the pages see them.
import { useSyncExternalStore } from 'react';
import { ownFiles, removeOwnFile as forget, watchOwn, type OwnFile } from '../audio/own-files';
import { getSession, selectMode } from './session';
import { settings } from './store';

export { addOwnFile, ownFiles, renameOwnFile, type OwnFile } from '../audio/own-files';
export const useOwnFiles = (): OwnFile[] => useSyncExternalStore(watchOwn, ownFiles, ownFiles);
/** The music of the place comes back first when it is the song that plays. Its heart goes too. */
export async function removeOwnFile(id: string): Promise<void> {
  if (getSession().modeId === id) selectMode(settings.get().oceanWorld ?? ownFiles().find((f) => f.id === id)?.home ?? 'relax');
  settings.set((s) => ({ favorites: s.favorites.filter((k) => k !== 'm:' + id), recents: s.recents.filter((k) => k !== 'm:' + id) }));
  await forget(id);
}
