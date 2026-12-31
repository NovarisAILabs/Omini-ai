import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CYBERPUNK_GAME } from '../lib/defaultCyberpunkGame';
import { evaluateEntityAnimation, removeEntityKeyframe, setEntityKeyframe, validateAnimationTracks } from './animationTimeline';

const blueprint = structuredClone(DEFAULT_CYBERPUNK_GAME);
const entity = blueprint.entities.find((item) => item.type !== 'player')!;

test('animation keyframes capture the selected entity transform and replace a key at the same time', () => {
  const first = setEntityKeyframe(blueprint, entity.id, 0, 'frame-a');
  const moved = { ...first, entities: first.entities.map((item) => item.id === entity.id ? { ...item, position: [10, 2, 4] as [number, number, number] } : item) };
  const replaced = setEntityKeyframe(moved, entity.id, 0, 'frame-b');
  const track = replaced.animationTracks?.find((item) => item.entityId === entity.id);
  assert.equal(track?.keyframes.length, 1);
  assert.equal(track?.keyframes[0].id, 'frame-b');
  assert.deepEqual(track?.keyframes[0].position, [10, 2, 4]);
});

test('animation evaluator interpolates position, rotation and scale between keyframes', () => {
  const first = { id: 'a', time: 0, position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], scale: [1, 1, 1] as [number, number, number] };
  const second = { id: 'b', time: 2, position: [10, 4, -2] as [number, number, number], rotation: [0, Math.PI, 0] as [number, number, number], scale: [3, 5, 7] as [number, number, number] };
  const value = evaluateEntityAnimation({ entityId: entity.id, keyframes: [first, second] }, 1);
  assert.deepEqual(value?.position, [5, 2, -1]);
  assert.ok(Math.abs((value?.rotation[1] ?? 0) - Math.PI / 2) < 1e-8);
  assert.deepEqual(value?.scale, [2, 3, 4]);
});

test('animation evaluator holds the first and last keyed transforms outside the keyed range', () => {
  const first = { id: 'a', time: 2, position: [1, 2, 3] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], scale: [1, 1, 1] as [number, number, number] };
  const last = { ...first, id: 'b', time: 4, position: [4, 5, 6] as [number, number, number] };
  const track = { entityId: entity.id, keyframes: [first, last] };
  assert.deepEqual(evaluateEntityAnimation(track, 0)?.position, first.position);
  assert.deepEqual(evaluateEntityAnimation(track, 8)?.position, last.position);
});

test('animation tracks reject duplicate ids, unordered frames, invalid vectors and missing entities', () => {
  const base = setEntityKeyframe(blueprint, entity.id, 1, 'frame-a');
  assert.throws(() => validateAnimationTracks({ ...base, animationTracks: [{ entityId: 'missing', keyframes: base.animationTracks![0].keyframes }] }));
  assert.throws(() => validateAnimationTracks({ ...base, animationTracks: [{ entityId: entity.id, keyframes: [base.animationTracks![0].keyframes[0], base.animationTracks![0].keyframes[0]] }] }));
  assert.throws(() => validateAnimationTracks({ ...base, animationTracks: [{ entityId: entity.id, keyframes: [{ ...base.animationTracks![0].keyframes[0], position: [0, Number.NaN, 0] as [number, number, number] }] }] }));
});

test('removing the final keyframe removes its empty track', () => {
  const keyed = setEntityKeyframe(blueprint, entity.id, 0, 'frame-a');
  const next = removeEntityKeyframe(keyed, entity.id, 'frame-a');
  assert.equal(next.animationTracks?.length ?? 0, 0);
});
