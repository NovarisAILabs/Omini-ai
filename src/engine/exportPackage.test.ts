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
  assert.throws(() => parseOminiProjectPackage(JSON.stringify({ ...pkg, version: 2 })), /Unsupported/);
  const duplicate = createOminiProjectPackage(DEFAULT_CYBERPUNK_GAME, [{ id: 'x', name: 'A' }, { id: 'x', name: 'B' }]);
  assert.throws(() => parseOminiProjectPackage(JSON.stringify(duplicate)), /duplicate asset/);
});
