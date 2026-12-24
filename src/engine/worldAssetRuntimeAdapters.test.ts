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
  const track = new THREE.NumberKeyframeTrack('.position[x]', [0, 1], [0, 2]);
  const clip = new THREE.AnimationClip('Idle', 1, [track]);
  object.userData.ominiAssetIntelligence = { selectedAnimation: 'Idle', animationPreference: 'idle' };
  object.userData.ominiAnimationClips = [clip];
  adapter.initialize?.({ assetId: 'animated-1', object });
  adapter.update?.({ assetId: 'animated-1', object, deltaSeconds: 0.5 });
  assert.ok(object.position.x > 0);
  adapter.dispose?.({ assetId: 'animated-1', object });
  assert.equal(object.userData.ominiAnimationClips.length, 1);
});

test('character adapter synchronizes an imported model with Yuka navigation', () => {
  const adapters = createWorldAssetRuntimeAdapters({
    registerPhysics() {}, removePhysics() {},
    navigation: {
      register() {},
      remove() {},
      getPosition: () => [4, 0, 7],
    } as any,
  });
  const adapter = adapters.find(item => item.id === 'character-navigation')!;
  const object = new THREE.Group();
  adapter.initialize?.({ assetId: 'npc-1', object });
  adapter.update?.({ assetId: 'npc-1', object, deltaSeconds: 0.016 });
  assert.equal(object.position.x, 4);
  assert.equal(object.position.z, 7);
});

test('foliage adapter applies bounded procedural motion', () => {
  const adapters = createWorldAssetRuntimeAdapters({
    registerPhysics() {}, removePhysics() {},
    navigation: { register() {}, remove() {}, getPosition: () => null } as any,
  });
  const adapter = adapters.find(item => item.id === 'foliage-motion')!;
  const object = new THREE.Group();
  adapter.initialize?.({ assetId: 'tree-1', object });
  adapter.update?.({ assetId: 'tree-1', object, deltaSeconds: 0.1 });
  assert.ok(Math.abs(object.rotation.z) <= 0.025);
  assert.ok(object.userData.ominiFoliagePhase > 0);
});


test('vehicle adapter forwards bounded driving input and animates verified wheels', () => {
  const inputs: Array<[string, number, number]> = [];
  const adapters = createWorldAssetRuntimeAdapters({
    registerPhysics() {}, removePhysics() {},
    navigation: { register() {}, remove() {}, getPosition: () => null } as any,
    applyVehicleInput: (id, throttle, steering) => { inputs.push([id, throttle, steering]); return true; },
  });
  const adapter = adapters.find(item => item.id === 'vehicle-control')!;
  const object = new THREE.Group();
  const wheel = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.2));
  wheel.name = 'Front_Wheel';
  object.add(wheel);
  object.userData.ominiVehicleInput = { throttle: 0.7, steering: 0.4 };
  adapter.initialize?.({ assetId: 'car-1', object });
  adapter.update?.({ assetId: 'car-1', object, deltaSeconds: 0.1 });
  assert.deepEqual(inputs, [['car-1', 0.7, 0.4]]);
  assert.ok(wheel.rotation.x > 0);
  assert.ok(wheel.rotation.y > 0);
  adapter.dispose?.({ assetId: 'car-1', object });
});

test('hinge adapter opens and closes a detected imported door mesh', () => {
  const adapters = createWorldAssetRuntimeAdapters({
    registerPhysics() {}, removePhysics() {},
    navigation: { register() {}, remove() {}, getPosition: () => null } as any,
  });
  const adapter = adapters.find(item => item.id === 'hinge-interaction')!;
  const object = new THREE.Group();
  const door = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 0.15));
  door.name = 'Door_Leaf';
  object.add(door);
  adapter.initialize?.({ assetId: 'door-1', object });
  const interaction = object.userData.ominiInteraction;
  assert.equal(interaction.enabled, true);
  interaction.requestedOpen = true;
  adapter.update?.({ assetId: 'door-1', object, deltaSeconds: 0.2 });
  const hinges = object.userData.ominiHinges as Array<{ pivot: THREE.Group }>;
  assert.ok(hinges[0].pivot.rotation.y > 0);
  interaction.requestedOpen = false;
  adapter.update?.({ assetId: 'door-1', object, deltaSeconds: 0.2 });
  assert.ok(hinges[0].pivot.rotation.y < Math.PI / 2);
  adapter.dispose?.({ assetId: 'door-1', object });
  assert.equal(object.userData.ominiHinges, undefined);
});
