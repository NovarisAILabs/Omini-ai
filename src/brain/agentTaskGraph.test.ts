import test from 'node:test';
import assert from 'node:assert/strict';
import { executeWorkshopGraph, resolveAgentArtifactProposals, validateWorkshopGraph } from './agentTaskGraph';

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
