import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { GeneratedFile } from './projectValidation';

const execFileAsync = promisify(execFile);
export type IsolatedBuildResult =
  | { status: 'not-configured'; message: string }
  | { status: 'passed' | 'failed'; durationMs: number; output: string; exitCode: number | null };

export type SandboxExecutor = (command: string, args: string[], options: Record<string, unknown>) => Promise<{ stdout?: string; stderr?: string }>;

export async function runIsolatedProjectBuild(
  files: GeneratedFile[],
  options: { enabled?: boolean; image?: string; timeoutMs?: number; signal?: AbortSignal; executor?: SandboxExecutor } = {},
): Promise<IsolatedBuildResult> {
  if (!options.enabled || !options.image?.trim()) {
    return { status: 'not-configured', message: 'Isolated build execution is disabled. Configure OMINI_SANDBOX_ENABLED=true and a preloaded OMINI_SANDBOX_IMAGE.' };
  }
  if (files.length < 1 || files.length > 12 || files.some((file) => !file.path || file.path.startsWith('/') || file.path.split('/').includes('..') || file.content.length > 18_000)) {
    throw new Error('Project files do not meet the isolated build safety limits.');
  }
  if (options.signal?.aborted) throw options.signal.reason ?? new Error('Build cancelled.');
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'omini-build-'));
  const started = Date.now();
  const executor = options.executor ?? (async (command, args, execOptions) => {
    const result = await execFileAsync(command, args, execOptions as never);
    return { stdout: String(result.stdout ?? ''), stderr: String(result.stderr ?? '') };
  });
  try {
    for (const file of files) {
      if (options.signal?.aborted) throw options.signal.reason ?? new Error('Build cancelled.');
      const destination = path.resolve(root, file.path);
      if (!destination.startsWith(root + path.sep)) throw new Error('Project file path escapes the isolated workspace.');
      await fs.mkdir(path.dirname(destination), { recursive: true });
      await fs.writeFile(destination, file.content, { encoding: 'utf8', mode: 0o644 });
    }
    await fs.chmod(root, 0o777);
    const hasLock = files.some((file) => file.path === 'package-lock.json');
    const install = hasLock ? 'npm ci --offline --ignore-scripts --no-audit --no-fund' : 'npm install --offline --ignore-scripts --no-audit --no-fund';
    const command = install + ' && npm run build';
    const args = [
      'run', '--rm', '--network=none', '--read-only', '--memory=768m', '--cpus=1',
      '--pids-limit=128', '--cap-drop=ALL', '--security-opt=no-new-privileges',
      '--user=65534:65534', '--env=HOME=/tmp', '--env=npm_config_cache=/opt/npm-cache', '--env=npm_config_logs_dir=/tmp/npm-logs', '--tmpfs=/tmp:rw,noexec,nosuid,size=64m',
      '--volume', root + ':/workspace:rw', '--workdir=/workspace',
      options.image.trim(), 'sh', '-lc', command,
    ];
    if (options.signal?.aborted) throw options.signal.reason ?? new Error('Build cancelled.');
    try {
      const result = await executor('docker', args, { timeout: Math.min(180_000, Math.max(10_000, options.timeoutMs ?? 120_000)), maxBuffer: 250_000, windowsHide: true, signal: options.signal });
      return { status: 'passed', durationMs: Date.now() - started, output: ((result.stdout ?? '') + '\n' + (result.stderr ?? '')).slice(-20_000), exitCode: 0 };
    } catch (error) {
      const failure = error as Error & { code?: number | string; stdout?: string; stderr?: string };
      if (options.signal?.aborted) throw failure;
      return {
        status: 'failed',
        durationMs: Date.now() - started,
        output: ((failure.stdout ?? '') + '\n' + (failure.stderr ?? '') + '\n' + failure.message).slice(-20_000),
        exitCode: typeof failure.code === 'number' ? failure.code : null,
      };
    }
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}
