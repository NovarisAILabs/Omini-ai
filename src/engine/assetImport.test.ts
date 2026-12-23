import test from 'node:test';
import assert from 'node:assert/strict';
import { findPolyHavenModelDownload, isTrustedPolyHavenDownload, normalizePolyHavenModel } from './assetImport';

test('Poly Haven model normalizer produces a licensed import-ready record', () => {
  const asset = normalizePolyHavenModel({
    id: 'old_town_house',
    name: 'Old Town House',
    sourceUrl: 'https://polyhaven.com/a/old_town_house',
    previewUrl: 'https://cdn.polyhaven.org/asset_img/thumbs/old_town_house.png',
    category: 'Buildings',
    authors: ['Artist'],
    download: { url: 'https://dl.polyhaven.org/file/model.glb', format: 'glb', size: 1024, md5: '0123456789abcdef0123456789abcdef' },
  });
  assert.equal(asset.id, 'polyhaven:old_town_house');
  assert.equal(asset.status, 'ready-to-import');
  assert.equal(asset.license.spdxId, 'CC0-1.0');
  assert.equal(asset.license.modificationAllowed, true);
  assert.equal(asset.checksum?.algorithm, 'md5');
});

test('Poly Haven model normalizer withholds unsafe or oversized downloads', () => {
  const unsafe = normalizePolyHavenModel({
    id: 'unsafe', name: 'Unsafe', sourceUrl: 'https://polyhaven.com/a/unsafe',
    download: { url: 'https://evil.example/file.glb', format: 'glb' },
  });
  const huge = normalizePolyHavenModel({
    id: 'huge', name: 'Huge', sourceUrl: 'https://polyhaven.com/a/huge',
    download: { url: 'https://dl.polyhaven.org/file/file.glb', format: 'glb', size: 999999999 },
  });
  assert.equal(unsafe.status, 'catalogued');
  assert.equal(unsafe.downloadUrl, undefined);
  assert.equal(huge.status, 'catalogued');
  assert.equal(huge.downloadUrl, undefined);
});

test('file tree discovery prefers GLB and rejects non-Poly Haven hosts', () => {
  const result = findPolyHavenModelDownload({
    blend: { url: 'https://dl.polyhaven.org/file/source.blend', size: 100 },
    gltf: { '1k': { glb: { url: 'https://dl.polyhaven.org/file/model.glb', size: 200 } } },
  });
  assert.equal(result?.format, 'glb');
  assert.equal(isTrustedPolyHavenDownload('https://example.com/model.glb'), false);
  assert.equal(isTrustedPolyHavenDownload('http://dl.polyhaven.org/model.glb'), false);
});
