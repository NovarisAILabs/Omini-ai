import { promises as fs } from 'node:fs';
import path from 'node:path';

/** Atomic, single-host persistence for reconnectable room state. */
export class JsonRoomStateStore<T> {
  constructor(private readonly filePath: string) {}

  async load(): Promise<T | null> {
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      if (raw.length > 2_000_000) throw new Error('Persisted room state exceeds the 2 MB safety limit.');
      return JSON.parse(raw) as T;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  async save(value: T): Promise<void> {
    const directory = path.dirname(this.filePath);
    await fs.mkdir(directory, { recursive: true });
    const temporary = this.filePath + '.tmp';
    await fs.writeFile(temporary, JSON.stringify(value), { encoding: 'utf8', mode: 0o600 });
    await fs.rename(temporary, this.filePath);
  }
}
