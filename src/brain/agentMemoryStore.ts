import { promises as fs } from 'node:fs';
import path from 'node:path';

export type AgentMemoryEntry = {
  role: string;
  projectType: string;
  appName: string;
  decisions: string[];
  lessons: string[];
  updatedAt: string;
};
export class AgentMemoryStore {
  private writeQueue: Promise<void> = Promise.resolve();
  constructor(private readonly filePath: string, private readonly maxEntriesPerRole = 30) {}

  async read(role: string, projectType: string): Promise<AgentMemoryEntry[]> {
    const all = await this.load();
    const limit = Math.max(1, Math.min(100, Math.floor(this.maxEntriesPerRole) || 30));
    return all.filter((entry) => entry.role === role && entry.projectType === projectType).slice(-limit);
  }

  async append(entry: AgentMemoryEntry): Promise<void> {
    const operation = this.writeQueue.catch(() => undefined).then(async () => {
      const all = await this.load();
      const clean: AgentMemoryEntry = {
        role: entry.role.slice(0, 100),
        projectType: entry.projectType.slice(0, 80),
        appName: entry.appName.slice(0, 100),
        decisions: entry.decisions.slice(0, 6).map((value) => value.slice(0, 240)),
        lessons: entry.lessons.slice(0, 4).map((value) => value.slice(0, 240)),
        updatedAt: entry.updatedAt,
      };
      const next = [...all.filter((item) => !(item.role === clean.role && item.projectType === clean.projectType && item.appName === clean.appName)), clean];
      const limit = Math.max(30, Math.min(2000, (Math.floor(this.maxEntriesPerRole) || 30) * 20));
      const bounded = next.slice(-limit);
      await fs.mkdir(path.dirname(this.filePath), { recursive: true });
      const temporary = this.filePath + '.' + process.pid + '.tmp';
      await fs.writeFile(temporary, JSON.stringify(bounded), { encoding: 'utf8', mode: 0o600 });
      await fs.rename(temporary, this.filePath);
    });
    this.writeQueue = operation.catch(() => undefined);
    return operation;
  }

  private async load(): Promise<AgentMemoryEntry[]> {
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      if (raw.length > 1_000_000) return [];
      const value = JSON.parse(raw);
      if (!Array.isArray(value)) return [];
      return value.filter((item): item is AgentMemoryEntry =>
        item && typeof item.role === 'string' && typeof item.projectType === 'string' &&
        typeof item.appName === 'string' && Array.isArray(item.decisions) && Array.isArray(item.lessons) &&
        typeof item.updatedAt === 'string');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw error;
    }
  }
}
