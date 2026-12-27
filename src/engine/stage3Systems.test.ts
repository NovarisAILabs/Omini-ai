import test from 'node:test';
import assert from 'node:assert/strict';
import { NpcBehaviorMachine } from './npcBehaviorMachine';
import { createLodPlan, getRenderBudget, groupInstancingCandidates } from './renderOptimization';
import * as THREE from 'three';
import { compactStaticMeshes, createThreeLod } from './threeSceneOptimization';
import { createAssetProvenance, validateAssetProvenance } from './assetProvenance';

test('NPC machine prioritizes interaction and low-health flee, then detects and attacks', () => {
  const brain = new NpcBehaviorMachine({ attackCooldown: 0.5 });
  assert.equal(brain.update(0.016, { targetVisible: true, targetDistance: 12, healthRatio: 1, heardNoise: false, hasInteractionRequest: false, isAtPatrolPoint: false, attackReady: true }).state, 'chase');
  assert.equal(brain.update(0.016, { targetVisible: true, targetDistance: 1, healthRatio: 1, heardNoise: false, hasInteractionRequest: false, isAtPatrolPoint: false, attackReady: true }).state, 'attack');
  assert.equal(brain.update(0.016, { targetVisible: true, targetDistance: 1, healthRatio: 0.1, heardNoise: false, hasInteractionRequest: false, isAtPatrolPoint: false, attackReady: true }).state, 'flee');
  assert.equal(brain.update(0.016, { targetVisible: false, targetDistance: 30, healthRatio: 1, heardNoise: false, hasInteractionRequest: true, isAtPatrolPoint: false, attackReady: false }).state, 'interact');
});

test('NPC investigate state expires back to patrol and clamps invalid delta', () => {
  const brain = new NpcBehaviorMachine({ investigateDuration: 1 });
  assert.equal(brain.update(0.02, { targetVisible: false, targetDistance: 50, healthRatio: 1, heardNoise: true, hasInteractionRequest: false, isAtPatrolPoint: false, attackReady: false }).state, 'investigate');
  let state = brain.snapshot().state;
  for (let frame = 0; frame < 11; frame += 1) state = brain.update(0.1, { targetVisible: false, targetDistance: 50, healthRatio: 1, heardNoise: false, hasInteractionRequest: false, isAtPatrolPoint: false, attackReady: false }).state;
  assert.equal(state, 'patrol');
  assert.equal(brain.update(Number.NaN, { targetVisible: false, targetDistance: 50, healthRatio: 1, heardNoise: false, hasInteractionRequest: false, isAtPatrolPoint: false, attackReady: false }).state, 'patrol');
});

test('render budgets adapt quality without changing project requirements', () => {
  assert.equal(getRenderBudget('low').enablePostProcessing, false);
  assert.equal(getRenderBudget('high').enablePostProcessing, true);
  assert.ok(getRenderBudget('low').maxPixelRatio < getRenderBudget('ultra').maxPixelRatio);
});

test('LOD plan is monotonic and clamps unsafe inputs', () => {
  const levels = createLodPlan(2, 1);
  assert.deepEqual(levels.map(level => level.detail), ['high', 'medium', 'low', 'impostor']);
  assert.ok(levels.every((level, index) => index === 0 || level.distance > levels[index - 1].distance));
  assert.ok(createLodPlan(-10, 0)[0].distance > 0);
});

test('instancing only groups compatible repeated static assets', () => {
  const groups = groupInstancingCandidates([
    { assetId: 'a', geometryKey: 'tree', materialKey: 'oak' },
    { assetId: 'b', geometryKey: 'tree', materialKey: 'oak' },
    { assetId: 'c', geometryKey: 'tree', materialKey: 'pine' },
    { assetId: 'd', geometryKey: 'tree', materialKey: 'oak', transformKey: 'animated' },
  ]);
  assert.deepEqual(groups, [{ key: 'tree::oak', assetIds: ['a', 'b'] }]);
});

test('asset provenance blocks unknown permissions and catches incompatible license metadata', () => {
  const base = { assetId: 'tree-1', sourceName: 'Library', sourceUrl: 'https://example.org/tree', license: 'CC0' as const, retrievedAt: '2026-12-27T00:00:00.000Z', commercialUseAllowed: true as const, redistributionAllowed: true as const };
  assert.equal(validateAssetProvenance(base).publishable, true);
  assert.equal(validateAssetProvenance({ ...base, license: 'unknown' }).publishable, false);
  assert.equal(validateAssetProvenance({ ...base, license: 'CC-BY-NC', commercialUseAllowed: true }).valid, false);
  assert.equal(validateAssetProvenance({ ...base, license: 'CC-BY-ND', modifications: ['optimized mesh'] }).valid, false);
});

test('normalized provider imports carry a publication-ready provenance record', () => {
  const record = {
    id: 'polyhaven:oak-tree',
    providerId: 'polyhaven',
    providerAssetId: 'oak-tree',
    name: 'Oak Tree',
    kind: 'model' as const,
    format: 'glb' as const,
    sourceUrl: 'https://polyhaven.com/a/oak_tree',
    downloadUrl: 'https://dl.polyhaven.org/file.glb',
    license: { spdxId: 'CC0-1.0', name: 'CC0', url: 'https://creativecommons.org/publicdomain/zero/1.0/', commercialUseAllowed: true, redistributionAllowed: true, modificationAllowed: true, verifiedAt: '2026-12-27T00:00:00.000Z' },
    attributionText: 'Poly Haven',
    status: 'ready-to-import' as const,
    metadata: { authors: ['Poly Haven'] },
  };
  const provenance = createAssetProvenance(record);
  assert.equal(provenance.license, 'CC0');
  assert.equal(validateAssetProvenance(provenance).publishable, true);
});

test('static mesh compaction creates a real InstancedMesh for repeated compatible geometry', () => {
  const root = new THREE.Group();
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshStandardMaterial();
  for (let i = 0; i < 3; i += 1) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(i * 2, 0, 0);
    root.add(mesh);
  }
  const result = compactStaticMeshes(root, 3);
  assert.deepEqual(result, { batches: 1, instancedMeshes: 3, sourceMeshesRemoved: 3 });
  assert.equal(root.children.length, 1);
  assert.equal((root.children[0] as THREE.InstancedMesh).isInstancedMesh, true);
  assert.equal((root.children[0] as THREE.InstancedMesh).count, 3);
});

test('authored LOD variants become a real THREE.LOD and missing variants are not fabricated', () => {
  const high = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  const low = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshBasicMaterial());
  const lod = createThreeLod([{ object: high, distance: 0, detail: 'high' }, { object: low, distance: 40, detail: 'low' }], 1);
  assert.ok(lod instanceof THREE.LOD);
  assert.equal(lod.levels.length, 2);
  assert.equal(createThreeLod([{ object: high, distance: 0, detail: 'high' }], 1), null);
});
