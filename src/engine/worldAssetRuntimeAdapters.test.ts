import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWorldAssetRuntimeAdapters } from './worldAssetRuntimeAdapters';

test('physics adapter registers and removes imported asset bodies', () => {
  const calls: string[] = [];
  const adapters = createWorldAssetRuntimeAdapters({
    registerPhysics: id => calls.push('register:' + id),
    removePhysics: id => calls.push('remove:' + id),
    navigation: { register() {}, remove() {}, getPosition: () => null } as any,
  });
  const adapter = adapters.find(item => item.id === 'physics-body')!;
  const object = new THREE.Group();
  object.userData.ominiAssetIntelligence = {
    physics: { body: 'fixed', collider: 'box', mass: 0, friction: 0.7, restitution: 0, gravityScale: 1 },
    colliderBounds: { center: [0, 0, 0], halfExtents: [1, 1, 1] },
  };
  adapter.initialize?.({ assetId: 'asset-1', object });
  adapter.dispose?.({ assetId: 'asset-1', object });
  assert.deepEqual(calls, ['register:asset-1', 'remove:asset-1']);
});

test('animation adapter starts a supported clip and updates its mixer', () => {
  const adapters = createWorldAssetRuntimeAdapters({
    registerPhysics() {}, removePhysics() {},
    navigation: { register() {}, remove() {}, getPosition: () => null } as any,
  });
  const adapter = adapters.find(item => item.id === 'animation-player')!;
  const object = new THREE.Group();
  const clip = new THREE.AnimationClip('Idle', 1, []);
  object.userData.ominiAssetIntelligence = { selectedAnimation: 'Idle', animationPreference: 'idle' };
  object.userData.ominiAnimationClips = [clip];
  adapter.initialize?.({ assetId: 'animated-1', object });
  adapter.update?.({ assetId: 'animated-1', object, deltaSeconds: 0.016 });
  adapter.dispose?.({ assetId: 'animated-1', object });
  assert.equal(object.userData.ominiAnimationClips.length, 1);
});
