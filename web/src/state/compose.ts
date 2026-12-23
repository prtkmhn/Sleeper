// Composing a soundscape from words. On a browser with a built-in language model (Chrome's Prompt API) the model
// writes the recipe; otherwise the words are sketched into one on the spot. Either way recipeToMode keeps every value
// safe, and the soundscape is kept so it can come back later.
import { RECIPE_INSTRUCTIONS, type Recipe, recipeSchema, recipeToMode, sketchRecipe } from '../core/recipe';
import { nextGrowth } from '../core/garden';
import { registerMode, type ComposedMode } from '../core/modes';
import { createStore } from './store';

const kept = createStore<{ recipes: Recipe[] }>('lull.composed', { recipes: [] });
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
function scoredRecipe(recipe: Recipe): Recipe {
  const { melody, arp, sparkle, pad } = recipeToMode(recipe).mode.orchestra;
  return { ...recipe, melody, arp, sparkle, pad };
}

function keep(recipe: Recipe): ComposedMode {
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
