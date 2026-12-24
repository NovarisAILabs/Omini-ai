import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { understandImportedAsset } from './universalAssetIntelligence';
import { buildUniversalAssetRuntimePlan } from './universalAssetRuntime';
import { AssetRuntimeAdapterRegistry, validateImportedAssetRuntime } from './assetRuntimeValidation';

function planFor(name = 'Oak tree') {
  const understanding = understandImportedAsset({
    name, meshCount: 1, vertexCount: 120, nodeNames: ['Trunk'],
    bounds: { width: 2, height: 5, depth: 2 },
  });
  return buildUniversalAssetRuntimePlan(understanding);
}

test('adapter registry initializes, updates and disposes injected adapters', () => {
  const calls: string[] = [];
  const registry = new AssetRuntimeAdapterRegistry();
  registry.register({
    id: 'physics-body',
    initialize: () => calls.push('init'),
    update: ({ deltaSeconds }) => calls.push(`tick:${deltaSeconds}`),
    dispose: () => calls.push('dispose'),
  });
  const plan = planFor('Oak tree');
  const session = registry.createSession('tree-1', new THREE.Group(), plan);
  session.update(0.016);
  session.dispose();
  session.dispose();
  assert.deepEqual(calls, ['init', 'tick:0.016', 'dispose']);
});

test('validator reports safe plan and missing adapter implementations', () => {
  const plan = planFor();
  const registry = new AssetRuntimeAdapterRegistry();
  const result = validateImportedAssetRuntime(plan, registry);
  assert.equal(result.valid, true);
  assert.ok(result.warnings.some(warning => warning.includes('No runtime implementation')));
  assert.ok(result.score >= 0 && result.score <= 1);
});

test('validator rejects invalid physics bounds', () => {
  const plan = planFor();
  plan.physics.halfExtents[0] = Number.NaN;
  const result = validateImportedAssetRuntime(plan);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes('collider bounds')));
});
