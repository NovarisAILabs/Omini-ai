import test from 'node:test';
import assert from 'node:assert/strict';
import { canUseAssetLicense, isSafeAssetUrl, listAssetProviders } from './assetProviders';

test('provider directory distinguishes live integrations from catalog-only sources', () => {
  const providers = listAssetProviders({ sketchfabConfigured: true, freesoundConfigured: false });
  const sketchfab = providers.find((provider) => provider.id === 'sketchfab');
  const freesound = providers.find((provider) => provider.id === 'freesound');
  const kenney = providers.find((provider) => provider.id === 'kenney');

  assert.equal(sketchfab?.status, 'ready');
  assert.equal(sketchfab?.directImportAvailable, false);
  assert.equal(freesound?.status, 'needs-configuration');
  assert.equal(kenney?.status, 'catalog-only');
});

test('asset licence permissions default to deny for modification and redistribution', () => {
  assert.equal(canUseAssetLicense(undefined, 'preview'), false);
  assert.equal(canUseAssetLicense({ commercialUseAllowed: true }, 'commercial'), true);
  assert.equal(canUseAssetLicense({ commercialUseAllowed: true }, 'modify'), false);
  assert.equal(canUseAssetLicense({ redistributionAllowed: true }, 'redistribute'), true);
});

test('asset URLs accept only bounded HTTP(S) URLs', () => {
  assert.equal(isSafeAssetUrl('https://cdn.example.com/model.glb'), true);
  assert.equal(isSafeAssetUrl('http://localhost/model.glb'), true);
  assert.equal(isSafeAssetUrl('javascript:alert(1)'), false);
  assert.equal(isSafeAssetUrl('file:///etc/passwd'), false);
  assert.equal(isSafeAssetUrl('not a url'), false);
  assert.equal(isSafeAssetUrl('x'.repeat(2049)), false);
});
