import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CYBERPUNK_GAME } from '../lib/defaultCyberpunkGame';
import { createOminiProjectPackage, parseOminiProjectPackage, serializeOminiProjectPackage } from './exportPackage';

test('portable package round-trips project and asset references', () => {
  const pkg = createOminiProjectPackage(DEFAULT_CYBERPUNK_GAME, [{ id: 'asset-1', name: 'Neon Tower' }], '2026-12-28T00:00:00.000Z');
  const parsed = parseOminiProjectPackage(serializeOminiProjectPackage(pkg));
  assert.equal(parsed.project.gameTitle, DEFAULT_CYBERPUNK_GAME.gameTitle);
  assert.equal(parsed.assets[0].fileName, 'neon-tower.glb');
  assert.equal(parsed.assets[0].embedded, false);
});

test('tampered project data fails integrity verification', () => {
  const pkg = createOminiProjectPackage(DEFAULT_CYBERPUNK_GAME, []);
  const tampered = { ...pkg, project: { ...pkg.project, gameTitle: 'Tampered' } };
  assert.throws(() => parseOminiProjectPackage(JSON.stringify(tampered)), /integrity check/);
});

test('unsupported versions and duplicate asset IDs are rejected', () => {
  const pkg = createOminiProjectPackage(DEFAULT_CYBERPUNK_GAME, []);
  assert.throws(() => parseOminiProjectPackage(JSON.stringify({ ...pkg, version: 3 })), /Unsupported/);
  const duplicate = createOminiProjectPackage(DEFAULT_CYBERPUNK_GAME, [{ id: 'x', name: 'A' }, { id: 'x', name: 'B' }]);
  assert.throws(() => parseOminiProjectPackage(JSON.stringify(duplicate)), /duplicate asset/);
});


test('version 2 packages embed GLB payloads and retain transform metadata', () => {
  const bytes = new Uint8Array(12);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x46546c67, true); view.setUint32(4, 2, true); view.setUint32(8, 12, true);
  const encoded = Buffer.from(bytes).toString('base64');
  const pkg = createOminiProjectPackage(DEFAULT_CYBERPUNK_GAME, [{ id: 'embedded-1', name: 'Embedded Tower', scale: 2, position: [1, 2, 3], embeddedData: encoded }]);
  const parsed = parseOminiProjectPackage(serializeOminiProjectPackage(pkg));
  assert.equal(parsed.version, 2);
  assert.equal(parsed.assets[0].embedded, true);
  assert.equal(parsed.assets[0].scale, 2);
  assert.deepEqual(parsed.assets[0].position, [1, 2, 3]);
  assert.equal(parsed.assets[0].data, encoded);
});
