import test from 'node:test';
import assert from 'node:assert/strict';
import { OnlineRoomRegistry, getReconnectDelay } from './onlineSession';

const player = (id = 'p1') => ({ id, displayName: 'Player', color: '#22aadd', position: [0, 0, 0] as [number, number, number], rotationY: 0 });

test('joins a room and returns a synchronized snapshot', () => {
  const rooms = new OnlineRoomRegistry();
  const joined = rooms.join('room-1', player(), 100);
  assert.equal(joined.ok, true);
  assert.equal(joined.ok && joined.snapshot.players.length, 1);
});

test('rejects malformed identities and enforces room capacity', () => {
  const rooms = new OnlineRoomRegistry(1);
  assert.equal(rooms.join('../bad', player(), 100).ok, false);
  assert.equal(rooms.join('room', player(), 100).ok, true);
  assert.equal(rooms.join('room', player('p2'), 100).ok, false);
});

test('accepts monotonic authoritative movement and rejects stale or over-fast updates', () => {
  const rooms = new OnlineRoomRegistry(8, 20_000, 25);
  rooms.join('room', player(), 100);
  assert.deepEqual(rooms.update('room', 'p1', 1, [100, 0, -100], 0, 130), { ok: true, revision: 2 });
  assert.equal(rooms.snapshot('room')?.players[0].position[0], 80);
  assert.deepEqual(rooms.update('room', 'p1', 1, [0, 0, 0], 0, 160), { ok: false, reason: 'stale-sequence' });
  assert.deepEqual(rooms.update('room', 'p1', 2, [0, 0, 0], 0, 140), { ok: false, reason: 'rate-limited' });
});

test('disconnect keeps a bounded reconnect window and resumes the player', () => {
  const rooms = new OnlineRoomRegistry(8, 1000);
  rooms.join('room', player(), 100);
  assert.equal(rooms.update('room', 'p1', 1, [1, 0, 1], 0, 130).ok, true);
  assert.equal(rooms.disconnect('room', 'p1', 200), true);
  assert.equal(rooms.snapshot('room')?.players.length, 0);
  const resumed = rooms.join('room', player(), 500);
  assert.equal(resumed.ok && resumed.resumed, true);
  assert.equal(resumed.ok && resumed.sequence, 1);
  assert.equal(rooms.update('room', 'p1', 2, [2, 0, 2], 0, 510).ok, true);
  assert.equal(rooms.prune(2000), 0);
});

test('expired disconnected players are pruned', () => {
  const rooms = new OnlineRoomRegistry(8, 1000);
  rooms.join('room', player(), 100);
  rooms.disconnect('room', 'p1', 200);
  assert.equal(rooms.prune(1200), 1);
});

test('reconnect delay grows exponentially and is capped', () => {
  assert.equal(getReconnectDelay(0), 400);
  assert.equal(getReconnectDelay(3), 3200);
  assert.equal(getReconnectDelay(99), 8000);
});

test('exports reconnectable state and restores it after a server restart', () => {
  const first = new OnlineRoomRegistry(8, 1000);
  first.join('room', player(), 100);
  first.update('room', 'p1', 1, [4, 0, 5], 0.5, 130);
  const persisted = first.exportState();
  const restarted = new OnlineRoomRegistry(8, 1000);
  assert.equal(restarted.restoreState(persisted, 200), 1);
  const resumed = restarted.join('room', player(), 300);
  assert.equal(resumed.ok && resumed.resumed, true);
  assert.equal(resumed.ok && resumed.sequence, 1);
  assert.equal(restarted.snapshot('room')?.players.length, 1);
});

test('persistence does not extend an already-disconnected player grace period', () => {
  const first = new OnlineRoomRegistry(8, 1000);
  first.join('room', player(), 100);
  first.disconnect('room', 'p1', 200);
  const persisted = first.exportState();
  const restarted = new OnlineRoomRegistry(8, 1000);
  assert.equal(restarted.restoreState(persisted, 1200), 0);
});
