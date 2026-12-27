import type {
  RuntimeAdapter,
  RuntimeAdapterRequirement,
  RuntimeResolution,
} from './runtimeContracts';

/**
 * Runtime adapters are registered by the platform. Resolution is deterministic:
 * preferred adapter first, then stable adapters, then experimental adapters.
 * Unavailable adapters are never selected.
 */
export class RuntimeAdapterRegistry {
  private readonly adapters = new Map<string, RuntimeAdapter>();

  register(adapter: RuntimeAdapter): () => void {
    if (!adapter.id.trim()) throw new Error('Runtime adapter id is required.');
    if (this.adapters.has(adapter.id)) {
      throw new Error(`Runtime adapter "${adapter.id}" is already registered.`);
    }
    this.adapters.set(adapter.id, adapter);
    return () => {
      if (this.adapters.get(adapter.id) === adapter) this.adapters.delete(adapter.id);
    };
  }

  get(adapterId: string): RuntimeAdapter | undefined {
    return this.adapters.get(adapterId);
  }

  list(): RuntimeAdapter[] {
    return [...this.adapters.values()];
  }

  resolve(requirement: RuntimeAdapterRequirement): RuntimeResolution {
    const available = this.list().filter(adapter =>
      adapter.availability !== 'unavailable' &&
      adapter.supportedTargets.includes(requirement.target),
    );

    const ranked = available.sort((a, b) => {
      if (a.id === requirement.preferredAdapterId) return -1;
      if (b.id === requirement.preferredAdapterId) return 1;
      if (a.availability !== b.availability) {
        return a.availability === 'stable' ? -1 : 1;
      }
      return a.id.localeCompare(b.id);
    });

    const missingByAdapter = new Map<string, string[]>();
    const compatible = ranked.find(adapter => {
      const supported = new Set(adapter.capabilities
        .filter(capability => capability.availability !== 'unavailable')
        .map(capability => capability.id));
      const missing = requirement.requiredCapabilities.filter(id => !supported.has(id));
      missingByAdapter.set(adapter.id, missing);
      return missing.length === 0;
    });

    if (!compatible) {
      const closest = ranked
        .map(adapter => ({ id: adapter.id, missing: missingByAdapter.get(adapter.id) ?? requirement.requiredCapabilities }))
        .sort((a, b) => a.missing.length - b.missing.length)[0];
      return {
        ok: false,
        reason: 'no-compatible-adapter',
        candidates: ranked.map(adapter => adapter.id),
        missingCapabilities: closest?.missing ?? [...requirement.requiredCapabilities],
      };
    }

    const supported = new Set(compatible.capabilities
      .filter(capability => capability.availability !== 'unavailable')
      .map(capability => capability.id));
    const missingOptionalCapabilities = (requirement as RuntimeAdapterRequirement & {
      optionalCapabilities?: string[];
    }).optionalCapabilities?.filter(id => !supported.has(id)) ?? [];

    return { ok: true, adapter: compatible, missingOptionalCapabilities };
  }
}
