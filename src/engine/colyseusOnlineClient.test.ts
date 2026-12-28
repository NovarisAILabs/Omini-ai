import test from 'node:test';
import assert from 'node:assert/strict';
import { ColyseusOnlineClient } from './colyseusOnlineClient';

function fakeRoom() {
  const sent: Array<{ type: string; payload: unknown }> = [];
  let stateHandler: ((state: any) => void) | undefined;
  let leaveHandler: ((code: number) => void) | undefined;
  let errorHandler: ((code: number, message?: string) => void) | undefined;
  const room = {
    sessionId: 'session-1',
    state: { worldId: 'world-1', players: new Map() },
    send(type: string, payload: unknown) { sent.push({ type, payload }); },
    async leave() { leaveHandler?.(1000); },
    onStateChange(handler: typeof stateHandler) { stateHandler = handler; },
    onLeave(handler: typeof leaveHandler) { leaveHandler = handler; },
    onError(handler: typeof errorHandler) { errorHandler = handler; },
  };
  return { room, sent, emitState: () => stateHandler?.(room.state), emitError: (code: number, message: string) => errorHandler?.(code, message) };
}

test('joins Omini world and publishes synchronized player snapshots', async () => {
  const fake = fakeRoom();
  let joinedRoom = '';
  const client = new ColyseusOnlineClient('http://localhost:2567', () => ({
    async joinOrCreate(name, options) { joinedRoom = name; assert.equal(options.worldId, 'world-1'); assert.deepEqual(options.position, [1, 2, 3]); return fake.room; },
  }));
  let latest = '';
  const snapshot = await client.join({
    worldId: 'world-1', playerId: 'player-1', displayName: 'Player', color: '#22aadd', position: [1, 2, 3],
  }, { onState: (state) => { latest = state.worldId; } });
  assert.equal(joinedRoom, 'omini_world');
  assert.equal(snapshot.worldId, 'world-1');
  assert.equal(latest, 'world-1');
  assert.equal(client.connected, true);
  assert.equal(client.sessionId, 'session-1');
});

test('sends sequenced movement and voice presence only while joined', async () => {
  const fake = fakeRoom();
  const client = new ColyseusOnlineClient('https://online.example.test', () => ({
    async joinOrCreate() { return fake.room; },
  }));
  assert.equal(client.sendPosition([0, 0, 0], 0), false);
  await client.join({ worldId: 'world', playerId: 'p1', displayName: 'P', color: '#abcdef', position: [0, 0, 0] });
  assert.equal(client.sendPosition([1, 2, 3], 0.5), true);
  assert.equal(client.sendPosition([2, 3, 4], 1), true);
  assert.deepEqual(fake.sent[0], { type: 'move', payload: { sequence: 1, position: [1, 2, 3], rotationY: 0.5 } });
  assert.equal(client.setVoiceState(true, true), true);
  assert.deepEqual(fake.sent[2], { type: 'voice:state', payload: { speaking: true, voiceJoined: true } });
  await client.leave();
  assert.equal(client.connected, false);
});

test('rejects unsafe endpoints and malformed room identities', async () => {
  assert.throws(() => new ColyseusOnlineClient('file:///tmp/socket'));
  const client = new ColyseusOnlineClient('http://localhost:2567', () => ({ async joinOrCreate() { return fakeRoom().room; } }));
  await assert.rejects(() => client.join({
    worldId: '../bad', playerId: 'p1', displayName: 'P', color: '#abcdef', position: [0, 0, 0],
  }));
});
