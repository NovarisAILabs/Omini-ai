import * as THREE from 'three';
import type { RuntimeAdapterId, UniversalAssetRuntimePlan } from './universalAssetRuntime';

export interface AssetRuntimeContext {
  assetId: string;
  object: THREE.Object3D;
  deltaSeconds: number;
}

export interface AssetRuntimeAdapter {
  id: RuntimeAdapterId;
  initialize?: (context: Omit<AssetRuntimeContext, 'deltaSeconds'>) => void;
  update?: (context: AssetRuntimeContext) => void;
  dispose?: (context: Omit<AssetRuntimeContext, 'deltaSeconds'>) => void;
}

export interface AssetRuntimeValidation {
  valid: boolean;
  score: number;
  errors: string[];
  warnings: string[];
  readyAdapters: RuntimeAdapterId[];
  unavailableAdapters: RuntimeAdapterId[];
}

/** A per-engine registry; adapters are injected, never globally hardcoded into asset types. */
export class AssetRuntimeAdapterRegistry {
  private readonly adapters = new Map<RuntimeAdapterId, AssetRuntimeAdapter>();

  register(adapter: AssetRuntimeAdapter): () => void {
    this.adapters.set(adapter.id, adapter);
    return () => {
      if (this.adapters.get(adapter.id) === adapter) this.adapters.delete(adapter.id);
    };
  }

  has(id: RuntimeAdapterId): boolean {
    return this.adapters.has(id);
  }

  createSession(assetId: string, object: THREE.Object3D, plan: UniversalAssetRuntimePlan) {
    const context = { assetId, object };
    const active = plan.adapters
      .filter(item => item.status === 'ready')
      .map(item => this.adapters.get(item.id))
      .filter((adapter): adapter is AssetRuntimeAdapter => Boolean(adapter));
    active.forEach(adapter => adapter.initialize?.(context));
    let disposed = false;
    return {
      activeAdapterIds: active.map(adapter => adapter.id),
      update: (deltaSeconds: number) => {
        if (disposed) return;
        const dt = Math.min(0.1, Math.max(0, Number.isFinite(deltaSeconds) ? deltaSeconds : 0));
        active.forEach(adapter => adapter.update?.({ ...context, deltaSeconds: dt }));
      },
      dispose: () => {
        if (disposed) return;
        disposed = true;
        [...active].reverse().forEach(adapter => adapter.dispose?.(context));
      },
    };
  }
}

export function validateImportedAssetRuntime(
  plan: UniversalAssetRuntimePlan,
  registry?: AssetRuntimeAdapterRegistry,
): AssetRuntimeValidation {
  const errors: string[] = [];
  const warnings = [...plan.warnings];
  if (plan.physics.halfExtents.some(value => !Number.isFinite(value) || value <= 0)) {
    errors.push('Physics collider bounds must be finite positive values.');
  }
  if (plan.physics.mass < 0 || plan.physics.friction < 0 || plan.physics.restitution < 0 || plan.physics.restitution > 1) {
    errors.push('Physics material values are outside supported ranges.');
  }
  const readyAdapters = plan.adapters.filter(item => item.status === 'ready').map(item => item.id);
  const unavailableAdapters = plan.adapters.filter(item => item.status !== 'ready').map(item => item.id);
  if (registry) {
    const missing = readyAdapters.filter(id => !registry.has(id));
    if (missing.length) warnings.push(`No runtime implementation registered for: ${missing.join(', ')}.`);
  }
  const score = Math.max(0, Math.min(1,
    1 - errors.length * 0.5 - unavailableAdapters.length * 0.04 - warnings.length * 0.02,
  ));
  return { valid: errors.length === 0, score, errors, warnings, readyAdapters, unavailableAdapters };
}
