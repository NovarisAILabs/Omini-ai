import test from 'node:test';
import assert from 'node:assert/strict';
import { buildProductionRuntimeBundle, bindImportedAssetToSlot } from './productionRuntime';
import { createStudioProductionPlan } from '../brain/studioProductionPlanner';
import type { NormalizedAssetRecord } from './assetImport';

const makeAsset = (): NormalizedAssetRecord => ({
  id: 'polyhaven:hero',
  providerId: 'polyhaven',
  providerAssetId: 'hero',
  name: 'Hero Model',
  kind: 'character',
  format: 'glb',
  sourceUrl: 'https://polyhaven.com/a/hero',
  downloadUrl: 'https://dl.polyhaven.org/file.glb',
  license: { spdxId: 'CC0-1.0', commercialUseAllowed: true, redistributionAllowed: true, modificationAllowed: true },
  attributionText: 'Poly Haven',
  status: 'imported',
  metadata: { authors: ['Creator'] },
  importedAt: '2026-12-31T00:00:00.000Z',
  provenance: {
    assetId: 'polyhaven:hero',
    sourceName: 'polyhaven',
    sourceUrl: 'https://polyhaven.com/a/hero',
    license: 'CC0',
    retrievedAt: '2026-12-31T00:00:00.000Z',
    commercialUseAllowed: true,
    redistributionAllowed: true,
  },
});

test('compiles a production plan into runtime-ready quest, interaction, NPC and asset-slot contracts', () => {
  const plan = createStudioProductionPlan({ prompt: 'Create a fantasy RPG with quests, villages and adaptive enemies' });
  const bundle = buildProductionRuntimeBundle(plan);
  assert.equal(bundle.quests.length, 1);
  assert.ok(bundle.quests[0].objectives.length >= 2);
  assert.equal(bundle.quests[0].objectives[1].dependsOn?.[0], bundle.quests[0].objectives[0].id);
  assert.ok(bundle.interactions.length > 0);
  assert.ok(bundle.npcProfiles.length > 0);
  assert.ok(bundle.assetSlots.every((slot) => slot.state === 'brief-only' && slot.license === 'unverified'));
});

test('binds only imported, compatible assets with valid provenance', () => {
  const plan = createStudioProductionPlan({ prompt: 'Create a fantasy RPG with quests and characters' });
  const bundle = buildProductionRuntimeBundle(plan);
  const bound = bindImportedAssetToSlot(bundle, 'hero-character', makeAsset());
  assert.equal(bound.assetSlots.find((slot) => slot.id === 'hero-character')?.state, 'bound');
  assert.equal(bound.assetSlots.find((slot) => slot.id === 'hero-character')?.license, 'verified');
  assert.equal(bundle.assetSlots.find((slot) => slot.id === 'hero-character')?.state, 'brief-only');
});

test('rejects unimported or incompatible assets and unknown slots', () => {
  const plan = createStudioProductionPlan({ prompt: 'Create a fantasy RPG with characters' });
  const bundle = buildProductionRuntimeBundle(plan);
  assert.throws(() => bindImportedAssetToSlot(bundle, 'hero-character', { ...makeAsset(), status: 'ready-to-import' }), /must be imported/);
  assert.throws(() => bindImportedAssetToSlot(bundle, 'hero-character', { ...makeAsset(), kind: 'audio' }), /not compatible/);
  assert.throws(() => bindImportedAssetToSlot(bundle, 'missing-slot', makeAsset()), /Unknown reusable asset slot/);
});
