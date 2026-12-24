import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { inspectImportedAsset, understandImportedAsset } from './universalAssetIntelligence';

test('inspects generic geometry, bounds, nodes and skeletal structure', () => {
  const root = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 4), new THREE.MeshBasicMaterial());
  mesh.name = 'Body';
  root.add(mesh);
  const evidence = inspectImportedAsset(root, 'Unknown asset', {}, ['Idle']);
  assert.equal(evidence.meshCount, 1);
  assert.equal(evidence.vertexCount, 24);
  assert.deepEqual(evidence.bounds, { width: 2, height: 3, depth: 4 });
  assert.deepEqual(evidence.animationNames, ['Idle']);
});

test('infers capabilities from both semantics and verified structure', () => {
  const understanding = understandImportedAsset({
    name: 'Vehicle',
    nodeNames: ['Body', 'Front_Wheel', 'Rear_Wheel'],
    animationNames: ['Idle'],
    meshCount: 3,
    skinnedMeshCount: 0,
    boneCount: 0,
    vertexCount: 1200,
  });
  const ids = understanding.capabilities.map(item => item.id);
  assert.ok(ids.includes('interaction.drive'));
  assert.ok(ids.includes('vehicle.wheel-candidates'));
  assert.ok(ids.includes('animation.playback'));
  assert.equal(understanding.warnings.length, 0);
});

test('does not claim skeletal animation or wheel capability without evidence', () => {
  const understanding = understandImportedAsset({
    name: 'Horse',
    nodeNames: ['Body'],
    animationNames: [],
    meshCount: 1,
    skinnedMeshCount: 0,
    boneCount: 0,
    vertexCount: 300,
  });
  const ids = understanding.capabilities.map(item => item.id);
  assert.ok(!ids.includes('animation.skeletal'));
  assert.ok(!ids.includes('vehicle.wheel-candidates'));
  assert.ok(understanding.warnings.some(warning => warning.includes('skeletal rig')));
});
