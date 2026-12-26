// The iPhone app shows this same page in a web view. This is the page's half of the bridge between them;
// the phone's half is ios/Lull/Web/LullWeb.swift. In a browser there is no phone and nothing here does anything.
interface Bridge { postMessage(message: object): Promise<unknown> }
const bridge = (globalThis as { webkit?: { messageHandlers?: { lull?: Bridge } } }).webkit?.messageHandlers?.lull;

export const onPhone = !!bridge;

export const tellPhone = (type: string, body: object = {}): Promise<unknown> =>
  bridge ? bridge.postMessage({ type, ...body }).catch(() => undefined) : Promise.resolve(undefined);

const calls: Record<string, (...a: never[]) => void> = {};
/** Everything the phone may ask of the page: Siri, widgets, Lock Screen buttons, heart rate. */
export function answerPhone(more: Record<string, (...a: never[]) => void>): void {
  if (!bridge) return;
  alsoAnswer(more);
  (globalThis as { lullApp?: unknown }).lullApp = calls;
  void tellPhone('ready');
}
/** More that it may ask, from parts of the page that come later (night/bridge.ts). */
export const alsoAnswer = (more: Record<string, (...a: never[]) => void>): void => { Object.assign(calls, more); };
