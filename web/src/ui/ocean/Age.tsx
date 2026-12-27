// Where you are in the Journey of Life, in the one ocean: the name of the age, when it was, and one sentence. It comes with the age and goes again; the sea tells the rest (world/ocean/ages.ts).
import './age.css';

export function AgeWords({ name, when, line, stamp }: { name: string; when: string; line: string; stamp: number }) {
  return stamp ? <div className="age-words" key={stamp} role="status"><b>{name}</b><span>{when}</span><p>{line}</p></div> : null;
}
