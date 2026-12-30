// Your own songs: one quiet way to bring a file from the phone, and on each of them a new name or goodbye.
import { useRef, useState } from 'react';
import { addOwnFile, removeOwnFile, renameOwnFile, useOwnFiles } from '../../../state/own-songs';
import { isOcean } from '../../../world/ocean/view';
import { useRide } from '../../ride/kit';

/** The new song plays at once, in the world you are in, and belongs to it from then on. */
export function AddSong() {
  const { ride, song } = useRide();
  const input = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false), [wrong, setWrong] = useState('');
  const add = async (file: File) => {
    setBusy(true); setWrong('');
    try { const one = await addOwnFile(file, isOcean(ride) ? ride.at : undefined); song(one.id); }
    catch (e) { setWrong(e instanceof Error && e.message ? e.message : 'That song could not be added.'); }
    finally { setBusy(false); }
  };
  return <div className="add-song">
    <button type="button" disabled={busy} onClick={() => input.current?.click()}>{busy ? 'Adding your song…' : '+ Add my song'}</button>
    <input ref={input} type="file" accept="audio/*,.m4a,.mp3,.wav,.aac,.flac" hidden onChange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) void add(f); }} />
    <p role="alert">{wrong}</p>
  </div>;
}

/** Rename and remove, under a song that is yours. Removing asks once. Nothing for a song that did not come from a file. */
export function OwnTools({ id }: { id: string }) {
  const file = useOwnFiles().find((f) => f.id === id);
  const [naming, setNaming] = useState<string | null>(null), [sure, setSure] = useState(false);
  if (!file) return null;
  if (naming !== null) return <form className="own-tools" onSubmit={(e) => { e.preventDefault(); if (naming.trim()) renameOwnFile(id, naming.trim()); setNaming(null); }}>
    <input autoFocus aria-label="New name" value={naming} maxLength={60} onChange={(e) => setNaming(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setNaming(null); } }} />
    <button type="submit">Save</button>
  </form>;
  return <div className="own-tools">
    <button type="button" aria-label={`Rename ${file.name}`} onClick={() => { setSure(false); setNaming(file.name); }}>Rename</button>
    <button type="button" aria-label={sure ? `Yes, remove ${file.name}` : `Remove ${file.name}`} onClick={() => { if (sure) void removeOwnFile(id); else setSure(true); }} onBlur={() => setSure(false)}>{sure ? 'Really remove?' : 'Remove'}</button>
  </div>;
}
