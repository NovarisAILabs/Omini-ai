import test from 'node:test';
import assert from 'node:assert/strict';
import { ImportedAssetPhysicsWorld } from './importedAssetPhysics';

test('creates measured fixed colliders and blocks the character controller', async () => {
  const physics = await ImportedAssetPhysicsWorld.create();
  try {
    physics.setCharacterPosition([0, 3.1, 0]);
    physics.syncAsset('wall', [2, 0, 0], 0, {
      physics: { body: 'fixed', collider: 'box', mass: 0, friction: 0.8, restitution: 0, gravityScale: 0 },
      colliderBounds: { center: [0, 1, 0], halfExtents: [0.5, 1, 1] },
    });
    assert.ok(physics.getAssetPosition('wall'));
    const moved = physics.moveCharacter([0, 3.1, 0], [3, 0, 0]);
    assert.ok(moved.position[0] < 1.3, `character should stop before the imported wall; actual x=${moved.position[0]}`);
  } finally {
    physics.dispose();
  }
});

test('removes imported physics bodies safely', async () => {
  const physics = await ImportedAssetPhysicsWorld.create();
  try {
    physics.syncAsset('crate', [0, 0, 0], 0, {
      physics: { body: 'fixed', collider: 'box', mass: 0, friction: 0.6, restitution: 0, gravityScale: 0 },
      colliderBounds: { center: [0, 0.5, 0], halfExtents: [0.5, 0.5, 0.5] },
    });
    physics.removeAsset('crate');
    assert.equal(physics.getAssetPosition('crate'), null);
  } finally {
    physics.dispose();
  }
});
