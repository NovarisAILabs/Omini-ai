import test from 'node:test';
import assert from 'node:assert/strict';
import { inferAssetIntelligence, selectAssetAnimationClip } from './assetIntelligence';

test('infers distinct runtime responsibilities from imported asset metadata', () => {
  assert.equal(inferAssetIntelligence('SUV Car', 'Vehicles').kind, 'vehicle');
  assert.equal(inferAssetIntelligence('Oak Tree', 'Nature').animationPreference, 'sway');
  assert.equal(inferAssetIntelligence('Village House', 'Architecture').physics.collider, 'trimesh');
  assert.equal(inferAssetIntelligence('Wooden Door').interaction, 'open');
  assert.equal(inferAssetIntelligence('Horse').kind, 'animal');
});

test('chooses a useful animation clip by semantic name', () => {
  assert.equal(selectAssetAnimationClip(['Run', 'Idle_Loop', 'Walk'], 'idle-walk'), 'Idle_Loop');
  assert.equal(selectAssetAnimationClip(['Take 001'], 'locomotion'), 'Take 001');
  assert.equal(selectAssetAnimationClip(['Idle'], 'none'), undefined);
});
