import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeOnlineJoin, normalizeOnlineMove } from './colyseusOnlineProtocol';

test('normalizes valid join data and bounds player coordinates', () => {
  assert.deepEqual(normalizeOnlineJoin({
    playerId: 'player_1',
    displayName: '  Builder  ',
    color: '#22aadd',
    position: [120, -20, 4],
    rotationY: 100,
  }), {
    playerId: 'player_1',
    displayName: 'Builder',
    color: '#22aadd',
    x: 80,
    y: -10,
    z: 4,
    rotationY: Math.PI * 8,
  });
});

test('rejects malformed join identities, colors and coordinates', () => {
  assert.equal(normalizeOnlineJoin({ playerId: '../bad', displayName: 'A', color: '#22aadd', position: [0, 0, 0] }), null);
  assert.equal(normalizeOnlineJoin({ playerId: 'p1', displayName: 'A', color: 'red', position: [0, 0, 0] }), null);
  assert.equal(normalizeOnlineJoin({ playerId: 'p1', displayName: 'A', color: '#22aadd', position: [0, Infinity, 0] }), null);
});

test('accepts monotonic movement at the server rate limit and bounds coordinates', () => {
  assert.deepEqual(normalizeOnlineMove({ sequence: 1, position: [100, 0, -100], rotationY: 0 }, 0, 0, 25), {
    sequence: 1, x: 80, y: 0, z: -80, rotationY: 0, acceptedAt: 25,
  });
});

test('rejects stale, too-fast and malformed movement', () => {
  assert.equal(normalizeOnlineMove({ sequence: 1, position: [0, 0, 0], rotationY: 0 }, 1, 0, 30), null);
  assert.equal(normalizeOnlineMove({ sequence: 2, position: [0, 0, 0], rotationY: 0 }, 1, 10, 30), null);
  assert.equal(normalizeOnlineMove({ sequence: 2, position: [0, 0], rotationY: 0 }, 1, 0, 30), null);
});
