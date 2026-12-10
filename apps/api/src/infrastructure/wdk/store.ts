import { mkdir, open, readFile, rename, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { emptyState, type StateStore } from './ledger.js';
import type { LedgerState } from './types.js';

/** Un escritor por ruta. No se recupera automáticamente un lock tras un crash. */
export class FileStore implements StateStore {
  private closed = false;
  private constructor(readonly path: string, readonly state: LedgerState) {}
  static async open(path: string, mode?: LedgerState['mode']) {
    path = resolve(path);
    await mkdir(dirname(path), { recursive: true });
    await mkdir(`${path}.lock`); // EEXIST: otro proceso o recuperación manual pendiente.
    try {
      let state = emptyState();
      try {
        const parsed = JSON.parse(await readFile(path, 'utf8')) as LedgerState;
        if (parsed.version !== 1 || !Array.isArray(parsed.nodes) || !Array.isArray(parsed.events) || !Array.isArray(parsed.batches)) throw Error('INVALID_LEDGER');
        state = parsed;
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
      }
      if (state.mode !== mode && (state.mode || state.nodes.length || state.events.length || state.batches.length)) throw Error('LEDGER_MODE_MISMATCH');
      if (mode) state.mode = mode;
      return new FileStore(path, state);
    } catch (err) { await rm(`${path}.lock`, { recursive: true }); throw err; }
  }
  async save(state: LedgerState) {
    if (this.closed) throw Error('STORE_CLOSED');
    const tmp = `${this.path}.tmp`;
    const handle = await open(tmp, 'w', 0o600);
    try { await handle.writeFile(JSON.stringify(state)); await handle.sync(); } finally { await handle.close(); }
    await rename(tmp, this.path);
  }
  async close() {
    if (this.closed) return;
    await rm(`${this.path}.lock`, { recursive: true });
    this.closed = true;
  }
}
