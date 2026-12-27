import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePolyHavenWorldAsset } from './worldAssetAutoResolver';

function glbFixture(): Blob {
  const bytes = new Uint8Array(20);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, bytes.byteLength, true);
  return new Blob([bytes], { type: 'model/gltf-binary' });
}

test('auto resolver returns a bounded CC0 GLB with source provenance', async () => {
  const originalFetch = globalThis.fetch;
  const glb = glbFixture();
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes('/models?q=')) {
      return new Response(JSON.stringify({ items: [{ id: 'stone_watchtower', name: 'Stone Watchtower', category: 'architecture', tags: ['tower'], authors: ['Artist'], sourceUrl: 'https://polyhaven.com/a/stone_watchtower' }] }), { status: 200 });
    }
    if (url.endsWith('/models/stone_watchtower')) {
      return new Response(JSON.stringify({
        importAvailable: true,
        asset: {
          id: 'polyhaven:stone_watchtower', providerAssetId: 'stone_watchtower', name: 'Stone Watchtower',
          format: 'glb', byteSize: 20, sourceUrl: 'https://polyhaven.com/a/stone_watchtower',
          status: 'ready-to-import', attributionText: 'Poly Haven',
          license: { spdxId: 'CC0-1.0', commercialUseAllowed: true, modificationAllowed: true, redistributionAllowed: true },
          metadata: { category: 'architecture', tags: ['tower'], authors: ['Artist'] },
        },
      }), { status: 200 });
    }
    if (url.endsWith('/models/stone_watchtower/download')) return new Response(glb, { status: 200 });
    throw new Error('Unexpected request: ' + url);
  };
  try {
    const result = await resolvePolyHavenWorldAsset('stone watchtower');
    assert.ok(result);
    assert.equal(result.asset.source?.licenseId, 'CC0-1.0');
    assert.equal(result.asset.source?.providerAssetId, 'stone_watchtower');
    assert.equal(result.blob.size, 20);
    URL.revokeObjectURL(result.asset.url);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('auto resolver skips assets without verified CC0 commercial and modification rights', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes('/models?q=')) {
      return new Response(JSON.stringify({ items: [{ id: 'unclear_model', name: 'Stone Watchtower', category: 'architecture', tags: [], authors: [], sourceUrl: 'https://polyhaven.com/a/unclear_model' }] }), { status: 200 });
    }
    return new Response(JSON.stringify({
      importAvailable: true,
      asset: {
        id: 'polyhaven:unclear_model', providerAssetId: 'unclear_model', name: 'Stone Watchtower',
        format: 'glb', status: 'ready-to-import', license: { spdxId: 'CC-BY-NC-4.0', commercialUseAllowed: false, modificationAllowed: true, redistributionAllowed: true },
        metadata: {},
      },
    }), { status: 200 });
  };
  try {
    assert.equal(await resolvePolyHavenWorldAsset('stone watchtower'), null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
