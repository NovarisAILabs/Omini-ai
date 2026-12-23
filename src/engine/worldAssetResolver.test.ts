import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveWorldStructureAsset } from './worldAssetResolver';
import type { ImportedGlbAsset, WorldStructure } from '../lib/types';

const structure: WorldStructure = {
  id: 'spire-1', name: 'Eastern Observatory', archetype: 'spire',
  position: [12, 0, -8], rotationY: 0, scale: 1.4,
  primaryColor: '#555555', accentColor: '#c89b44',
  assetQuery: 'stone observatory tower',
};
const asset = (id: string, name: string, category: string, tags: string[] = []): ImportedGlbAsset => ({
  id, name, url: 'blob:test', scale: 1, position: [0, 0, 0],
  source: { providerId: 'polyhaven', providerAssetId: id, sourceUrl: 'https://polyhaven.com', licenseId: 'CC0-1.0', attributionText: 'Poly Haven', category, tags },
});

test('selects the most relevant imported library asset for a structure', () => {
  assert.equal(resolveWorldStructureAsset(structure, [
    asset('a', 'Pine Tree', 'Nature', ['tree']),
    asset('b', 'Stone Observatory Tower', 'Architecture', ['tower', 'observatory']),
  ])?.id, 'b');
});

test('returns no asset when available models are unrelated', () => {
  assert.equal(resolveWorldStructureAsset(structure, [asset('a', 'Pine Tree', 'Nature', ['foliage'])]), undefined);
});

test('uses the best match deterministically', () => {
  const items = [asset('a', 'Stone Tower', 'Architecture', ['tower']), asset('b', 'Stone Observatory Tower', 'Architecture', ['observatory'])];
  assert.equal(resolveWorldStructureAsset(structure, items)?.id, 'b');
});
