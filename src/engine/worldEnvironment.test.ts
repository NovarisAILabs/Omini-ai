import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { WorldSpec } from '../lib/types';
import { createWorldAssemblyPlan } from './worldGenerationPipeline';
import { createWorldEnvironment } from './worldEnvironment';

const baseWorld = (biome: WorldSpec['biome']): WorldSpec => ({
  title: 'Biome Test', summary: 'Environment instancing test', biome, prompt: 'Test biome',
  skyColor: '#aabbcc', fogColor: '#aabbcc', fogDensity: 0.01,
  groundColor: '#667788', secondaryGroundColor: '#8899aa',
  sunColor: '#ffffff', sunIntensity: 2, hemiSkyColor: '#aabbcc', hemiGroundColor: '#334455',
  terrainAmplitude: 3, terrainFrequency: 0.03, waterLevel: null, waterColor: '#336677',
  foliageCount: 5, foliageColor: '#456789', rockCount: 6, rockColor: '#667788',
  floatingIslands: false, gravity: 9.8,
  agentNotes: { architect: '', designer: '', narrative: '' },
  structures: [], npcs: [], quests: [],
});

test('environment renderer creates real instanced rocks and biome foliage', () => {
  for (const biome of ['forest', 'arctic', 'desert', 'volcanic', 'orbital'] as const) {
    const spec = baseWorld(biome);
    const plan = createWorldAssemblyPlan(spec);
    const group = createWorldEnvironment(plan, spec.rockColor, spec.foliageColor);
    assert.ok(group instanceof THREE.Group);
    assert.ok(group.children.some(child => (child as THREE.InstancedMesh).isInstancedMesh));
    assert.equal(group.userData.ominiBiome, biome);
    const instanced = group.children.filter(child => (child as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh[];
    assert.ok(instanced.every(mesh => mesh.count > 0));
  }
});

test('orbital environment uses crystal instances instead of terrestrial trunks', () => {
  const spec = baseWorld('orbital');
  const group = createWorldEnvironment(createWorldAssemblyPlan(spec), spec.rockColor, spec.foliageColor);
  assert.equal(group.children.length, 2);
  const crystals = group.children[1] as THREE.InstancedMesh;
  assert.ok(crystals.geometry instanceof THREE.OctahedronGeometry);
  assert.equal(crystals.count, 5);
});
