import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CYBERPUNK_GAME } from '../lib/defaultCyberpunkGame';
import { getPreviewQualityProfile, parsePreviewProject, serializePreviewProject } from './previewProject';

test('preview project round-trips a valid blueprint with a versioned envelope', () => {
  const raw = serializePreviewProject(DEFAULT_CYBERPUNK_GAME, '2026-12-28T00:00:00.000Z');
  const saved = parsePreviewProject(raw);
  assert.equal(saved.version, 1);
  assert.equal(saved.blueprint.gameTitle, DEFAULT_CYBERPUNK_GAME.gameTitle);
  assert.equal(saved.savedAt, '2026-12-28T00:00:00.000Z');
});

test('preview project rejects corrupt, unsupported and invalid data', () => {
  assert.throws(() => parsePreviewProject('{broken'), /valid JSON/);
  assert.throws(() => parsePreviewProject(JSON.stringify({ version: 99, savedAt: 'now', blueprint: DEFAULT_CYBERPUNK_GAME })), /version/);
  const invalid = { ...DEFAULT_CYBERPUNK_GAME, entities: [{ ...DEFAULT_CYBERPUNK_GAME.entities[0], id: '' }] };
  assert.throws(() => serializePreviewProject(invalid), /invalid/);
});

test('quality profile selects conservative settings for compact and constrained devices', () => {
  assert.equal(getPreviewQualityProfile(390, 8, 8).id, 'compact');
  assert.equal(getPreviewQualityProfile(1200, 4, 8).postProcessing, false);
  assert.equal(getPreviewQualityProfile(1920, 16, 12).id, 'high');
});
