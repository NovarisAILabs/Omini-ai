import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { JsonRoomStateStore } from './roomStateStore';

test('persists and reloads room state atomically', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'omini-room-'));
  try {
    const store = new JsonRoomStateStore<{ revision: number }>(path.join(directory, 'rooms.json'));
    assert.equal(await store.load(), null);
    await store.save({ revision: 7 });
    assert.deepEqual(await store.load(), { revision: 7 });
    assert.equal((await readFile(path.join(directory, 'rooms.json'), 'utf8')).includes('"revision":7'), true);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('rejects oversized persisted state', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'omini-room-'));
  try {
    const file = path.join(directory, 'rooms.json');
    const store = new JsonRoomStateStore<unknown>(file);
    const { writeFile } = await import('node:fs/promises');
    await writeFile(file, '"x"'.padEnd(2_000_001, 'x'));
    await assert.rejects(store.load(), /2 MB/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
