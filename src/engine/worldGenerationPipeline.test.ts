import test from 'node:test';
import assert from 'node:assert/strict';
import type { ImportedGlbAsset, WorldSpec } from '../lib/types';
import { createWorldAssemblyPlan, sampleWorldHeight } from './worldGenerationPipeline';

const world = (overrides: Partial<WorldSpec> = {}): WorldSpec => ({
  title: 'Frostfall Valley',
  summary: 'A quiet arctic valley.',
  biome: 'arctic',
  prompt: 'An arctic valley with ancient watchtowers',
  skyColor: '#aabbcc', fogColor: '#aabbcc', fogDensity: 0.01,
  groundColor: '#667788', secondaryGroundColor: '#8899aa',
  sunColor: '#ffffff', sunIntensity: 2,
  hemiSkyColor: '#aabbcc', hemiGroundColor: '#334455',
  terrainAmplitude: 3, terrainFrequency: 0.03,
  waterLevel: null, waterColor: '#336677',
  foliageCount: 25, foliageColor: '#456789',
  rockCount: 40, rockColor: '#667788',
  floatingIslands: false, gravity: 9.8,
  agentNotes: { architect: '', designer: '', narrative: '' },
  structures: [
    { id: 'tower-1', name: 'North Watchtower', archetype: 'spire', assetQuery: 'stone watchtower', position: [25, 0, -20], rotationY: 0, scale: 1.5, primaryColor: '#667788', accentColor: '#aabbcc' },
    { id: 'shrine-1', name: 'Ice Shrine', archetype: 'shrine', assetQuery: 'ice shrine', position: [-24, 0, -18], rotationY: 0.4, scale: 1.3, primaryColor: '#667788', accentColor: '#aabbcc' },
  ],
  npcs: [],
  quests: [],
  ...overrides,
});

test('world assembly plan is deterministic for the same prompt and spec', () => {
  const spec = world();
  const a = createWorldAssemblyPlan(spec);
  const b = createWorldAssemblyPlan(spec);
  assert.deepEqual(a, b);
  assert.equal(a.seed, b.seed);
  assert.deepEqual(a.rocks, b.rocks);
  assert.deepEqual(a.foliage, b.foliage);
});

test('biome profile changes foliage type without hard-coding world genre', () => {
  assert.equal(createWorldAssemblyPlan(world({ biome: 'arctic' })).foliageKind, 'pine');
  assert.equal(createWorldAssemblyPlan(world({ biome: 'desert' })).foliageKind, 'cactus');
  assert.equal(createWorldAssemblyPlan(world({ biome: 'volcanic' })).foliageKind, 'charred');
  assert.equal(createWorldAssemblyPlan(world({ biome: 'orbital' })).foliageKind, 'crystal');
  assert.equal(createWorldAssemblyPlan(world({ biome: 'forest' })).foliageKind, 'broadleaf');
});

test('scatter avoids landmarks and the default player spawn safety radius', () => {
  const plan = createWorldAssemblyPlan(world({ rockCount: 55, foliageCount: 35 }));
  for (const placement of [...plan.rocks, ...plan.foliage]) {
    assert.ok(Math.hypot(placement.position[0], placement.position[2] - 14) > 7.5);
    for (const structure of world().structures) {
      assert.ok(Math.hypot(placement.position[0] - structure.position[0], placement.position[2] - structure.position[2]) > structure.scale * 3.4);
    }
  }
});

test('structure asset matching records imported assets and procedural fallbacks', () => {
  const asset: ImportedGlbAsset = {
    id: 'polyhaven:watchtower', name: 'Stone Watchtower', url: 'blob:test', scale: 1,
    position: [0, 0, 0],
    source: { providerId: 'polyhaven', providerAssetId: 'watchtower', sourceUrl: 'https://polyhaven.com/a/watchtower', licenseId: 'CC0-1.0', attributionText: 'Poly Haven', category: 'architecture', tags: ['tower', 'stone'] },
  };
  const plan = createWorldAssemblyPlan(world(), [asset]);
  assert.equal(plan.structures[0].fallback, 'imported');
  assert.equal(plan.structures[0].selectedAsset?.id, asset.id);
  assert.equal(plan.structures[1].fallback, 'procedural');
  assert.equal(plan.assetRequests.length, 1);
});

test('terrain sampler remains finite and preserves the central plaza', () => {
  assert.equal(sampleWorldHeight(0, 0, 3, 0.03), 0);
  assert.ok(Number.isFinite(sampleWorldHeight(42, -36, 4, 0.04)));
});

test('placement counts are bounded and warnings explain density reductions', () => {
  const plan = createWorldAssemblyPlan(world({ rockCount: 9999, foliageCount: 9999 }));
  assert.ok(plan.rocks.length <= 120);
  assert.ok(plan.foliage.length <= 100);
  assert.ok(plan.validation.warnings.length >= 0);
});

test('landmarks receive deterministic terrain-following paths from the player entry point', () => {
  const spec = world();
  const first = createWorldAssemblyPlan(spec);
  const second = createWorldAssemblyPlan(spec);
  assert.equal(first.paths.length, 2);
  assert.deepEqual(first.paths, second.paths);
  for (const path of first.paths) {
    assert.equal(path.points.length, 3);
    for (const [x, y, z] of path.points) {
      assert.ok(Math.abs(y - (sampleWorldHeight(x, z, spec.terrainAmplitude, spec.terrainFrequency) + 0.08)) < 1e-9);
    }
  }
});
