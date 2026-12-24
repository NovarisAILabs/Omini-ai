import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { analyzeImportedAssetRuntime } from './universalAssetPipeline';

test('runs the complete universal analysis pipeline for a generic imported model', () => {
  const root = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(3, 2, 5), new THREE.MeshBasicMaterial());
  mesh.name = 'CrateBody';
  root.add(mesh);
  const result = analyzeImportedAssetRuntime(root, 'Wooden crate', { category: 'Props', tags: ['movable'] });
  assert.equal(result.evidence.meshCount, 1);
  assert.equal(result.understanding.intelligence.kind, 'prop');
  assert.equal(result.validation.valid, true);
  assert.ok(result.summary.capabilityCount > 0);
  assert.equal(result.plan.physics.body, 'fixed');
});

test('returns explicit uncertainty for an unknown model instead of inventing capabilities', () => {
  const result = analyzeImportedAssetRuntime(new THREE.Group(), 'Unlabelled asset');
  assert.equal(result.understanding.intelligence.kind, 'unknown');
  assert.equal(result.ready, false);
  assert.ok(result.validation.warnings.length > 0);
});
