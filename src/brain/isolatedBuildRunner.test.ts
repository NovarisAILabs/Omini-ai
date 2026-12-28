import test from 'node:test';
import assert from 'node:assert/strict';
import { runIsolatedProjectBuild } from './isolatedBuildRunner';

test('does not execute projects unless an isolated image is configured', async () => {
  const result = await runIsolatedProjectBuild([{ path: 'package.json', content: '{"scripts":{"build":"vite build"}}' }]);
  assert.equal(result.status, 'not-configured');
});

test('runs the build in a no-network, resource-limited container', async () => {
  let captured: { command: string; args: string[] } | undefined;
  const result = await runIsolatedProjectBuild([
    { path: 'package.json', content: '{"scripts":{"build":"vite build"}}' },
    { path: 'package-lock.json', content: '{}' },
  ], {
    enabled: true,
    image: 'omini-node-build:latest',
    executor: async (command, args) => { captured = { command, args }; return { stdout: 'build complete' }; },
  });
  assert.equal(result.status, 'passed');
  assert.equal(captured?.command, 'docker');
  assert.equal(captured?.args.includes('--network=none'), true);
  assert.equal(captured?.args.includes('--memory=768m'), true);
  assert.equal(captured?.args.at(-1), 'npm ci --offline --ignore-scripts --no-audit --no-fund && npm run build');
});

test('reports container failures without throwing away diagnostic output', async () => {
  const result = await runIsolatedProjectBuild([{ path: 'package.json', content: '{}' }], {
    enabled: true,
    image: 'omini-node-build:latest',
    executor: async () => { throw Object.assign(new Error('compiler failed'), { code: 1, stderr: 'Type error' }); },
  });
  assert.equal(result.status, 'failed');
  assert.match(result.output, /Type error/);
});

test('rejects unsafe paths before starting a container', async () => {
  await assert.rejects(runIsolatedProjectBuild([{ path: '../escape.ts', content: 'bad' }], {
    enabled: true, image: 'omini-node-build:latest', executor: async () => ({})
  }), /safety limits/);
});


test('passes cancellation to the container process and propagates aborts', async () => {
  const controller = new AbortController();
  let receivedSignal: AbortSignal | undefined;
  const pending = runIsolatedProjectBuild([{ path: 'package.json', content: '{}' }], {
    enabled: true,
    image: 'omini-node-build:latest',
    signal: controller.signal,
    executor: async (_command, _args, options) => {
      receivedSignal = options.signal as AbortSignal;
      return new Promise((_resolve, reject) => {
        receivedSignal?.addEventListener('abort', () => reject(new Error('container process aborted')), { once: true });
      });
    },
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  controller.abort(new Error('User cancelled build.'));
  await assert.rejects(pending, /container process aborted/);
  assert.equal(receivedSignal, controller.signal);
});
