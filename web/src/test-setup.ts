import { afterEach } from 'vitest';

// Long tests never pause by themselves. A breath between them lets the runner hear that the file is still going.
afterEach(() => new Promise<void>(done => setTimeout(done)));
