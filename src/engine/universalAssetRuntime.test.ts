import test from 'node:test';
import assert from 'node:assert/strict';
import { understandImportedAsset } from './universalAssetIntelligence';
import { buildUniversalAssetRuntimePlan } from './universalAssetRuntime';

test('creates a generic runtime adapter plan from inferred capabilities', () => {
  const understanding = understandImportedAsset({
    name: 'Vehicle',
    nodeNames: ['Body', 'Wheel_Left', 'Wheel_Right'],
    animationNames: ['Idle'],
    meshCount: 3,
    skinnedMeshCount: 0,
    boneCount: 0,
    vertexCount: 900,
    bounds: { width: 4, height: 2, depth: 8 },
  });
  const plan = buildUniversalAssetRuntimePlan(understanding);
  assert.equal(plan.adapters.find(item => item.id === 'vehicle-control')?.status, 'ready');
  assert.equal(plan.adapters.find(item => item.id === 'animation-player')?.status, 'ready');
  assert.equal(plan.physics.body, 'dynamic');
  assert.ok(plan.physics.mass > 0);
});

test('uses conservative physics fallback when geometry evidence is absent', () => {
  const understanding = understandImportedAsset({ name: 'Unknown', meshCount: 0, vertexCount: 0 });
  const plan = buildUniversalAssetRuntimePlan(understanding);
  assert.equal(plan.physics.body, 'fixed');
  assert.equal(plan.physics.mass, 0);
  assert.ok(plan.physics.fallbackReason);
});

test('does not activate vehicle control from a vehicle label without wheel evidence', () => {
  const understanding = understandImportedAsset({
    name: 'Car',
    meshCount: 1,
    vertexCount: 100,
    nodeNames: ['Body'],
  });
  const plan = buildUniversalAssetRuntimePlan(understanding);
  assert.notEqual(plan.adapters.find(item => item.id === 'vehicle-control')?.status, 'ready');
});
