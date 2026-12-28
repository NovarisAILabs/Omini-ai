import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CYBERPUNK_GAME } from '../lib/defaultCyberpunkGame';
import {
  EMPTY_EDITOR_HISTORY,
  patchGameEntity,
  removeGameEntity,
  pushEditorHistory,
  redoEditorHistory,
  undoEditorHistory,
} from './editorModel';

const original = structuredClone(DEFAULT_CYBERPUNK_GAME);
const player = original.entities.find((entity) => entity.type === 'player')!;

test('editor patches only the selected entity and preserves other project data', () => {
  const next = patchGameEntity(original, player.id, { name: 'Edited Player', position: [1, 2, 3] });
  assert.equal(next.entities.find((entity) => entity.id === player.id)?.name, 'Edited Player');
  assert.deepEqual(next.entities.find((entity) => entity.id === player.id)?.position, [1, 2, 3]);
  assert.equal(next.gameTitle, original.gameTitle);
});

test('editor rejects invalid values and unknown entities', () => {
  assert.throws(() => patchGameEntity(original, player.id, { scale: [1, 0, 1] }));
  assert.throws(() => patchGameEntity(original, player.id, { color: 'red' }));
  assert.throws(() => patchGameEntity(original, 'missing', { name: 'Nope' }));
});

test('player spawn is protected while ordinary entities can be removed', () => {
  assert.throws(() => removeGameEntity(original, player.id));
  const removable = original.entities.find((entity) => entity.type !== 'player')!;
  assert.equal(removeGameEntity(original, removable.id).entities.some((entity) => entity.id === removable.id), false);
});

test('undo and redo preserve bounded immutable snapshots', () => {
  const changed = patchGameEntity(original, player.id, { name: 'Changed' });
  const history = pushEditorHistory(EMPTY_EDITOR_HISTORY, original);
  const undone = undoEditorHistory(history, changed);
  assert.equal(undone.blueprint.entities.find((entity) => entity.id === player.id)?.name, player.name);
  const redone = redoEditorHistory(undone.history, undone.blueprint);
  assert.equal(redone.blueprint.entities.find((entity) => entity.id === player.id)?.name, 'Changed');
});
