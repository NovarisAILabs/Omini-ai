import test from 'node:test';
import assert from 'node:assert/strict';
import { createThreeRuntimeAdapter } from './threeRuntimeAdapter';
import type { RuntimeHostServices } from './runtimeContracts';

test('Three.js adapter exposes stable web capabilities and lifecycle transitions', async () => {
  const calls: string[] = [];
  const adapter = createThreeRuntimeAdapter(() => ({
    onLoad: () => { calls.push('load'); },
    onStart: () => { calls.push('start'); },
    onPause: () => { calls.push('pause'); },
    onResume: () => { calls.push('resume'); },
    onResize: (w, h) => { calls.push(`resize:${w}x${h}`); },
    onDispose: () => { calls.push('dispose'); },
    getDiagnostics: () => ({ fps: 59, frameTimeMs: 17 }),
  }));
  assert.equal(adapter.availability, 'stable');
  assert.ok(adapter.capabilities.some(capability => capability.id === '3d-rendering'));
  const host: RuntimeHostServices = { resolveAsset: async () => null };
  const session = await adapter.createSession(host);
  assert.equal(session.getDiagnostics().state, 'created');
  await session.load({ schemaVersion: 1, projectId: 'test', title: 'Test', targetProfiles: ['web'], requiredCapabilities: ['3d-rendering'] });
  await session.start();
  assert.equal(session.getDiagnostics().state, 'running');
  session.pause();
  assert.equal(session.getDiagnostics().state, 'paused');
  session.resume();
  session.resize?.(640, 480);
  assert.equal(session.getDiagnostics().fps, 59);
  await session.dispose();
  assert.equal(session.getDiagnostics().state, 'disposed');
  assert.deepEqual(calls, ['load', 'start', 'pause', 'resume', 'resize:640x480', 'dispose']);
});
