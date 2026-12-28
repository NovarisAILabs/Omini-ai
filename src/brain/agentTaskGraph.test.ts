import test from 'node:test';
import assert from 'node:assert/strict';
import { canContinueWithPartialResults, executeWorkshopGraph, resolveAgentArtifactProposals, validateWorkshopGraph } from './agentTaskGraph';

test('executes independent specialists concurrently after a shared planning task', async () => {
  const graph = await executeWorkshopGraph([
    { id: 'plan', role: 'architect', dependsOn: [], execute: () => ({ scope: 'dashboard' }) },
    { id: 'ux', role: 'ux', dependsOn: ['plan'], execute: (ctx) => ({ plan: ctx.plan, result: 'layout' }) },
    { id: 'api', role: 'backend', dependsOn: ['plan'], execute: (ctx) => ({ plan: ctx.plan, result: 'contract' }) },
    { id: 'build', role: 'builder', dependsOn: ['ux', 'api'], execute: (ctx) => ({ ux: ctx.ux, api: ctx.api }) },
  ], 2);
  assert.equal(graph.succeeded, true);
  assert.deepEqual(graph.results.map((item) => item.status), ['succeeded', 'succeeded', 'succeeded', 'succeeded']);
});

test('marks dependent work skipped when a specialist fails', async () => {
  const graph = await executeWorkshopGraph([
    { id: 'plan', role: 'architect', dependsOn: [], execute: () => true },
    { id: 'bad', role: 'specialist', dependsOn: ['plan'], execute: () => { throw new Error('unavailable'); } },
    { id: 'build', role: 'builder', dependsOn: ['bad'], execute: () => true },
  ]);
  assert.equal(graph.results[1].status, 'failed');
  assert.equal(graph.results[2].status, 'skipped');
  assert.equal(graph.succeeded, false);
});

test('rejects duplicate IDs, missing dependencies and cycles', () => {
  assert.throws(() => validateWorkshopGraph([{ id: 'x', dependsOn: [] }, { id: 'x', dependsOn: [] }]), /unique/);
  assert.throws(() => validateWorkshopGraph([{ id: 'x', dependsOn: ['missing'] }]), /unknown/);
  assert.throws(() => validateWorkshopGraph([{ id: 'x', dependsOn: ['y'] }, { id: 'y', dependsOn: ['x'] }]), /cycle/);
});

test('resolves artifact conflicts deterministically and reports rejected proposals', () => {
  const merged = resolveAgentArtifactProposals([
    { path: 'src/app.ts', content: 'ux', agentId: 'ux', priority: 2, rationale: 'UI' },
    { path: 'src/app.ts', content: 'backend', agentId: 'backend', priority: 5, rationale: 'API' },
    { path: 'README.md', content: 'docs', agentId: 'writer', priority: 1, rationale: 'Docs' },
  ]);
  assert.equal(merged.accepted.find((item) => item.path === 'src/app.ts')?.agentId, 'backend');
  assert.deepEqual(merged.conflicts[0].rejected, ['ux']);
});

test('rejects unsafe artifact paths', () => {
  assert.throws(() => resolveAgentArtifactProposals([
    { path: '../secret', content: 'x', agentId: 'agent', priority: 1, rationale: 'bad' },
  ]), /unsafe path/);
});

test('passes deeply immutable context snapshots to downstream specialists', async () => {
  let nestedWasFrozen = false;
  const graph = await executeWorkshopGraph([
    { id: 'plan', role: 'architect', dependsOn: [], execute: () => ({ scope: { screens: ['home'] } }) },
    { id: 'ux', role: 'ux', dependsOn: ['plan'], execute: (context) => {
      const plan = context.plan as { scope: { screens: string[] } };
      nestedWasFrozen = Object.isFrozen(plan) && Object.isFrozen(plan.scope) && Object.isFrozen(plan.scope.screens);
      assert.throws(() => plan.scope.screens.push('unsafe'), TypeError);
      return 'done';
    } },
  ]);
  assert.equal(graph.succeeded, true);
  assert.equal(nestedWasFrozen, true);
});

test('rejects Windows-style traversal, drive paths and oversized artifact proposals', () => {
  for (const path of ['..\\\\secret.txt', 'C:\\\\temp\\\\secret.txt', 'a/../secret.txt', 'a/'.repeat(130) + 'x']) {
    assert.throws(() => resolveAgentArtifactProposals([
      { path, content: 'x', agentId: 'agent', priority: 1, rationale: 'test' },
    ]), /unsafe path/);
  }
});

test('normalizes single-backslash Windows traversal before validating artifact paths', () => {
  for (const path of ['..\\secret.txt', 'folder\\..\\secret.txt', 'C:\\temp\\secret.txt']) {
    assert.throws(() => resolveAgentArtifactProposals([
      { path, content: 'x', agentId: 'agent', priority: 1, rationale: 'test' },
    ]), /unsafe path/);
  }
});

test('aborts a timed-out specialist and skips its dependants', async () => {
  let aborted = false;
  const graph = await executeWorkshopGraph([
    { id: 'slow', role: 'slow specialist', dependsOn: [], timeoutMs: 1000, execute: (_context, signal) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => resolve('late'), 1500);
      signal?.addEventListener('abort', () => { aborted = true; clearTimeout(timer); reject(signal.reason); }, { once: true });
    }) },
    { id: 'dependent', role: 'builder', dependsOn: ['slow'], execute: () => 'should not run' },
  ]);
  assert.equal(graph.results[0].status, 'failed');
  assert.equal(aborted, true);
  assert.match(graph.results[0].error || '', /timed out/);
  assert.equal(graph.results[1].status, 'skipped');
});

test('rejects oversized graphs, unsafe task IDs and duplicate dependencies', () => {
  assert.throws(() => validateWorkshopGraph(Array.from({ length: 65 }, (_, i) => ({ id: 'task-' + i, dependsOn: [] }))), /1 and 64/);
  assert.throws(() => validateWorkshopGraph([{ id: '../bad', dependsOn: [] }]), /safe identifier/);
  assert.throws(() => validateWorkshopGraph([{ id: 'task', dependsOn: ['x', 'x'] }, { id: 'x', dependsOn: [] }]), /metadata/);
});


test('cancels running specialists and skips tasks that have not started', async () => {
  const controller = new AbortController();
  let specialistAborted = false;
  const graphPromise = executeWorkshopGraph([
    { id: 'slow-a', role: 'specialist A', dependsOn: [], execute: (_context, signal) => new Promise((resolve, reject) => {
      signal?.addEventListener('abort', () => { specialistAborted = true; reject(signal.reason); }, { once: true });
    }) },
    { id: 'slow-b', role: 'specialist B', dependsOn: [], execute: (_context, signal) => new Promise((resolve, reject) => {
      signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
    }) },
    { id: 'later', role: 'later task', dependsOn: ['slow-a'], execute: () => 'must not run' },
  ], 2, controller.signal);
  await new Promise((resolve) => setTimeout(resolve, 10));
  controller.abort(new Error('User cancelled the build.'));
  const graph = await graphPromise;
  assert.equal(specialistAborted, true);
  assert.equal(graph.results[0].status, 'failed');
  assert.equal(graph.results[1].status, 'failed');
  assert.equal(graph.results[2].status, 'skipped');
  assert.equal(graph.succeeded, false);
});


test('does not start specialist work when cancellation arrives before task execution', async () => {
  const controller = new AbortController();
  let invoked = false;
  const pending = executeWorkshopGraph([
    { id: 'specialist', role: 'specialist', dependsOn: [], execute: () => { invoked = true; return 'unexpected'; } },
  ], 1, controller.signal);
  controller.abort(new Error('Cancelled before dispatch.'));
  const result = await pending;
  assert.equal(invoked, false);
  assert.equal(result.results[0].status, 'failed');
  assert.equal(result.succeeded, false);
});


test('allows synthesis after partial independent specialist failures but requires a minimum success count', () => {
  const partial = [{ status: 'succeeded' as const }, { status: 'failed' as const }, { status: 'skipped' as const }];
  assert.equal(canContinueWithPartialResults(partial), true);
  assert.equal(canContinueWithPartialResults(partial, 2), false);
  assert.equal(canContinueWithPartialResults([{ status: 'failed' as const }]), false);
  assert.equal(canContinueWithPartialResults(partial, 0), false);
});
