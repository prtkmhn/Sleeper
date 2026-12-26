/** Changes parts of a shader that is written elsewhere, and says so at once when that one no longer has them. */
export function swap(text: string, ...pairs: [from: string, to: string][]): string {
  for (const [from, to] of pairs) { if (!text.includes(from)) throw new Error('ocean: the shader has changed: ' + from.slice(0, 60)); text = text.replaceAll(from, to); }
  return text;
}
