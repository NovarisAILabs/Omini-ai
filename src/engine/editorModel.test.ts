import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CYBERPUNK_GAME } from '../lib/defaultCyberpunkGame';
import {
  EMPTY_EDITOR_HISTORY,
  duplicateGameEntity,
  patchGameEntity,
  removeGameEntity,
  sculptTerrain,
  TERRAIN_VERTEX_COUNT,
  sculptTerrain,
  TERRAIN_VERTEX_COUNT,
  pushEditorHistory,
  redoEditorHistory,
  undoEditorHistory,
} from './editorModel';

const original = structuredClone(DEFAULT_CYBERPUNK_GAME);
const player = original.entities.find((entity) => entity.type === 'player')!;
const ordinary = original.entities.find((entity) => entity.type !== 'player')!;

test('editor patches only the selected entity and preserves other project data', () => {
  const next = patchGameEntity(original, player.id, { name: 'Edited Player', position: [1, 2, 3] });
  assert.equal(next.entities.find((entity) => entity.id === player.id)?.name, 'Edited Player');
  assert.deepEqual(next.entities.find((entity) => entity.id === player.id)?.position, [1, 2, 3]);
  assert.equal(next.gameTitle, original.gameTitle);
  const rotated = patchGameEntity(original, ordinary.id, { rotation: [0.2, 0.4, 0.6] });
  assert.deepEqual(rotated.entities.find((entity) => entity.id === ordinary.id)?.rotation, [0.2, 0.4, 0.6]);
});

test('editor rejects invalid values and unknown entities', () => {
  assert.throws(() => patchGameEntity(original, player.id, { scale: [1, 0, 1] }));
  assert.throws(() => patchGameEntity(original, player.id, { color: 'red' }));
  assert.throws(() => patchGameEntity(original, player.id, { rotation: [0, Number.NaN, 0] }));
  assert.throws(() => patchGameEntity(original, 'missing', { name: 'Nope' }));
});

test('player spawn is protected while ordinary entities can be removed', () => {
  assert.throws(() => removeGameEntity(original, player.id));
  assert.equal(removeGameEntity(original, ordinary.id).entities.some((entity) => entity.id === ordinary.id), false);
});

test('duplicate creates a uniquely identified offset copy without mutating source', () => {
  const next = duplicateGameEntity(original, ordinary.id, 'copy-object-1');
  const copy = next.entities.find((entity) => entity.id === 'copy-object-1');
  assert.ok(copy);
  assert.equal(copy.name, ordinary.name.slice(0, 112) + ' Copy');
  assert.deepEqual(copy.position, [ordinary.position[0] + 1.5, ordinary.position[1], ordinary.position[2] + 1.5]);
  assert.equal(original.entities.some((entity) => entity.id === 'copy-object-1'), false);
  assert.throws(() => duplicateGameEntity(original, player.id, 'player-copy'));
  assert.throws(() => duplicateGameEntity(original, ordinary.id, ordinary.id));
});

test('undo and redo preserve bounded immutable snapshots', () => {
  const changed = patchGameEntity(original, player.id, { name: 'Changed' });
  const history = pushEditorHistory(EMPTY_EDITOR_HISTORY, original);
  const undone = undoEditorHistory(history, changed);
  assert.equal(undone.blueprint.entities.find((entity) => entity.id === player.id)?.name, player.name);
  const redone = redoEditorHistory(undone.history, undone.blueprint);
  assert.equal(redone.blueprint.entities.find((entity) => entity.id === player.id)?.name, 'Changed');
});


test('terrain brush creates bounded persistent height data and raises a local area', () => {
  const raised = sculptTerrain(original, 0, -20, 20, 2, 'raise');
  assert.equal(raised.terrain?.heights.length, TERRAIN_VERTEX_COUNT);
  assert.ok(raised.terrain!.heights.some((height) => height > 0));
  assert.equal(raised.terrain!.heights[0], 0);
  const lowered = sculptTerrain(raised, 0, -20, 20, 1, 'lower');
  assert.ok(lowered.terrain!.heights.every((height) => height >= -8 && height <= 12));
  assert.equal(original.terrain, undefined);
});

test('terrain brush rejects unsafe settings and malformed terrain arrays', () => {
  assert.throws(() => sculptTerrain(original, 0, 0, 200, 1, 'raise'));
  assert.throws(() => sculptTerrain({ ...original, terrain: { segments: 32, heights: [1] } }, 0, 0));
});


test('terrain sculpting creates bounded editable height data without mutating the source', () => {
  const raised = sculptTerrain(original, 0, -20, 18, 1.2, 'raise');
  assert.equal(raised.terrain?.heights.length, TERRAIN_VERTEX_COUNT);
  assert.ok(raised.terrain!.heights.some((height) => height > 0));
  assert.equal(original.terrain, undefined);
  assert.ok(raised.terrain!.heights.every((height) => height >= -8 && height <= 12));
});

test('terrain sculpting rejects unsafe brush values and malformed height arrays', () => {
  assert.throws(() => sculptTerrain(original, 0, 0, 0, 1, 'raise'));
  assert.throws(() => sculptTerrain(original, Number.NaN, 0, 18, 1, 'raise'));
  const malformed = { ...original, terrain: { segments: 32 as const, heights: [0, 1, 2] } };
  assert.throws(() => sculptTerrain(malformed, 0, 0, 18, 1, 'raise'));
});

test('terrain smoothing preserves the height range and returns an independent snapshot', () => {
  const raised = sculptTerrain(original, 0, -20, 24, 2, 'raise');
  const smoothed = sculptTerrain(raised, 0, -20, 24, 1, 'smooth');
  assert.equal(smoothed.terrain?.heights.length, TERRAIN_VERTEX_COUNT);
  assert.notEqual(smoothed.terrain?.heights, raised.terrain?.heights);
  assert.ok(smoothed.terrain!.heights.every((height) => height >= -8 && height <= 12));
});
