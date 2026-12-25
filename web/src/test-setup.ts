import { afterEach } from 'vitest';

// Long tests never pause by themselves. A breath between them lets the runner hear that the file is still going.
afterEach(() => new Promise<void>(done => setTimeout(done)));

// Node before 21 has no navigator, and GitHub tests with such a one.
if (typeof navigator === 'undefined') Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true, writable: true });
