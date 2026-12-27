// Composing a soundscape from words. On a browser with a built-in language model (Chrome's Prompt API) the model
// writes the recipe; otherwise the words are sketched into one on the spot. Either way recipeToMode keeps every value
// safe, and the soundscape is kept so it can come back later.
import { hashText, RECIPE_INSTRUCTIONS, type Recipe, recipeSchema, recipeToMode, sketchRecipe } from '../core/recipe';
import { nextGrowth } from '../core/garden';
import { registerMode, type ComposedMode } from '../core/modes';
import { createStore, settings } from './store';

/** `words`: what it was made from. */
type Kept = Recipe & { words?: string };
const kept = createStore<{ recipes: Kept[] }>('lull.composed', { recipes: [] });
const KEEP = 48;

// Soundscapes composed before come back with the app, before anything asks for them by id.
for (const r of kept.get().recipes) registerMode(recipeToMode(r));

interface LanguageModelSession { prompt(input: string, options?: { responseConstraint?: object; signal?: AbortSignal }): Promise<string>; destroy?(): void }
interface LanguageModelApi {
  availability(options?: object): Promise<string>;
  create(options?: { initialPrompts?: { role: string; content: string }[] }): Promise<LanguageModelSession>;
}

/** True when this browser has a language model ready on the device (no download, no server). */
export async function modelReady(): Promise<boolean> {
  const lm = (globalThis as { LanguageModel?: LanguageModelApi }).LanguageModel;
  if (!lm) return false;
  try { return (await lm.availability()) === 'available'; } catch { return false; }
}

async function askModel(words: string): Promise<Partial<Recipe> | null> {
  const lm = (globalThis as { LanguageModel?: LanguageModelApi }).LanguageModel;
  if (!lm || !(await modelReady())) return null;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 20000);
  try {
    const s = await lm.create({ initialPrompts: [{ role: 'system', content: RECIPE_INSTRUCTIONS }] });
    const out = await s.prompt(words, { responseConstraint: recipeSchema(), signal: stop.signal });
    s.destroy?.();
    const parsed = JSON.parse(out) as Partial<Recipe>;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface Composed extends ComposedMode { recipe: Recipe; by: 'model' | 'sketch' }

/** Words in, a new soundscape out (registered and kept). */
export async function composeFromWords(words: string): Promise<Composed> {
  const sketch = sketchRecipe(words);
  const fromModel = await askModel(words);
  const recipe: Recipe = fromModel ? { ...sketch, ...fromModel, layers: { ...sketch.layers, ...(fromModel.layers ?? {}) } } : sketch;
  const composition = keep(recipe);
  return { ...composition, recipe: scoredRecipe(recipe), by: fromModel ? 'model' : 'sketch' };
}

// Keep the same palette in saved recipes, UI previews and actual playback.
function scoredRecipe(recipe: Kept): Kept {
  const { melody, arp, sparkle, pad } = recipeToMode(recipe).mode.orchestra;
  return { ...recipe, melody, arp, sparkle, pad };
}

function keep(recipe: Kept): ComposedMode {
  const c = recipeToMode(recipe);
  registerMode(c);
  kept.set((s) => ({ recipes: [scoredRecipe(recipe), ...s.recipes.filter((r) => recipeToMode(r).mode.id !== c.mode.id)].slice(0, KEEP) }));
  return c;
}

/** A new song grown from a world's own (registered and kept), or null if the world has none to grow from. */
export function growInRealm(realm: string): ComposedMode | null {
  const r = nextGrowth(realm);
  return r ? keep(r) : null;
}

export const composedRecipes = (): Recipe[] => kept.get().recipes.map(scoredRecipe);

// ---- the one ocean: a new song from your words
const SCALES = ['major pentatonic', 'major', 'lydian', 'mixolydian'], tidy = (s: string) => s.replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().slice(0, 240), same = (s: string) => tidy(s).toLowerCase();
/** What the words leave open is decided by the words themselves, so two wishes of one kind are still two songs. */
function decide(r: Recipe, words: string): Recipe {
  const h = hashText(same(words) + '.'), at = (n: number, shift: number) => (h >>> shift) % n;
  return {
    ...r, tempo: Math.max(44, Math.min(116, r.tempo + at(13, 3) - 6)), chordSeconds: r.chordSeconds * [.8, 1, 1.25][at(3, 8)], density: r.density + (at(5, 11) - 2) * .04,
    scale: r.scale === 'major pentatonic' ? SCALES[at(4, 15)] : r.scale, melody: at(3, 19) ? r.melody : r.melody === 'piano' ? 'strings' : 'piano',
  };
}
/** A song from your words, kept until you throw it away. It needs no network and no key; where the browser has a language model of its own, that one writes it.
 *  The same words bring the same song again. */
export async function songFromWords(text: string): Promise<{ id: string; name: string }> {
  const words = tidy(text);
  if (!/[\p{L}\p{N}]/u.test(words)) throw new Error('No words');
  const again = kept.get().recipes.find((r) => r.words && same(r.words) === same(words));
  if (again) { const { mode } = keep(again); return { id: mode.id, name: mode.name }; }
  const sketch = sketchRecipe(words), model = await askModel(words), taken = new Set(kept.get().recipes.map((r) => r.name));
  const recipe: Kept = { ...(model ? { ...sketch, ...model, layers: { ...sketch.layers, ...(model.layers ?? {}) } } : decide(sketch, words)), words }, { name } = recipeToMode(recipe).mode;
  recipe.name = name;
  for (let n = 2; taken.has(recipe.name); n++) recipe.name = `${name.slice(0, 25)} ${n}`;
  const { mode } = keep(recipe);
  return { id: mode.id, name: mode.name };
}
/** Throw it away. While it plays it goes on until you choose another one. */
export function forgetSong(id: string): void {
  const own = (r: Recipe) => recipeToMode(r).mode.id === id;
  if (!kept.get().recipes.some(own)) return;
  kept.set((s) => ({ recipes: s.recipes.filter((r) => !own(r)) }));
  settings.set((s) => ({ favorites: s.favorites.filter((k) => k !== 'm:' + id), recents: s.recents.filter((k) => k !== 'm:' + id) }));
}
