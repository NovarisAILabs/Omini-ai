import test from 'node:test';
import assert from 'node:assert/strict';
import { RuntimeAdapterRegistry } from './runtimeRegistry';
import type { RuntimeAdapter } from './runtimeContracts';

function adapter(
  id: string,
  capabilities: string[],
  availability: RuntimeAdapter['availability'] = 'stable',
  supportedTargets: RuntimeAdapter['supportedTargets'] = ['web', 'mobile-web'],
): RuntimeAdapter {
  return {
    id,
    version: '1.0.0',
    displayName: id,
    description: 'Test adapter',
    supportedTargets,
    availability,
    capabilities: capabilities.map(capabilityId => ({
      id: capabilityId,
      version: '1.0.0',
      description: capabilityId,
      availability: 'stable',
    })),
    createSession: () => {
      throw new Error('Session creation is not part of registry resolution tests.');
    },
  };
}

test('resolves an adapter only when target and all required capabilities match', () => {
  const registry = new RuntimeAdapterRegistry();
  registry.register(adapter('three', ['rendering.3d', 'input.gamepad']));
  registry.register(adapter('canvas-2d', ['rendering.2d']));

  const result = registry.resolve({
    target: 'mobile-web',
    requiredCapabilities: ['rendering.3d', 'input.gamepad'],
  });

  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.adapter.id, 'three');
});

test('prefers a requested compatible adapter without forcing it when incompatible', () => {
  const registry = new RuntimeAdapterRegistry();
  registry.register(adapter('experimental-runtime', ['rendering.3d'], 'experimental'));
  registry.register(adapter('stable-runtime', ['rendering.3d']));

  const preferred = registry.resolve({
    target: 'web',
    requiredCapabilities: ['rendering.3d'],
    preferredAdapterId: 'experimental-runtime',
  });
  assert.equal(preferred.ok, true);
  if (preferred.ok) assert.equal(preferred.adapter.id, 'experimental-runtime');

  const fallback = registry.resolve({
    target: 'web',
    requiredCapabilities: ['rendering.3d', 'physics.rigid-body'],
    preferredAdapterId: 'experimental-runtime',
  });
  assert.equal(fallback.ok, false);
});

test('does not select unavailable adapters or unavailable capabilities', () => {
  const registry = new RuntimeAdapterRegistry();
  registry.register(adapter('unavailable', ['rendering.3d'], 'unavailable'));
  const partial = adapter('partial', ['rendering.3d']);
  partial.capabilities.push({
    id: 'physics.rigid-body',
    version: '0.1.0',
    description: 'Not ready',
    availability: 'unavailable',
  });
  registry.register(partial);

  const result = registry.resolve({
    target: 'web',
    requiredCapabilities: ['rendering.3d', 'physics.rigid-body'],
  });
  assert.equal(result.ok, false);
  if (!result.ok) assert.deepEqual(result.candidates, ['partial']);
});

test('registration disposer removes only the adapter instance it registered', () => {
  const registry = new RuntimeAdapterRegistry();
  const original = adapter('three', ['rendering.3d']);
  const dispose = registry.register(original);
  dispose();
  assert.equal(registry.get('three'), undefined);
});

test('rejects duplicate adapter IDs instead of silently replacing integrations', () => {
  const registry = new RuntimeAdapterRegistry();
  registry.register(adapter('three', ['rendering.3d']));
  assert.throws(() => registry.register(adapter('three', ['rendering.2d'])), /already registered/);
});
