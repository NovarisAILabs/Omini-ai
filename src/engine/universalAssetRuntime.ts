import type { ImportedAssetUnderstanding } from './universalAssetIntelligence';

export type RuntimeAdapterId =
  | 'physics-body'
  | 'character-navigation'
  | 'animation-player'
  | 'vehicle-control'
  | 'hinge-interaction'
  | 'generic-interaction'
  | 'foliage-motion';

export interface RuntimeAdapterPlan {
  id: RuntimeAdapterId;
  status: 'ready' | 'needs-asset-data' | 'metadata-only';
  capabilityIds: string[];
  reason?: string;
}

export interface UniversalPhysicsConfig {
  body: 'fixed' | 'dynamic' | 'kinematic';
  collider: 'box' | 'capsule' | 'sphere';
  halfExtents: [number, number, number];
  mass: number;
  friction: number;
  restitution: number;
  gravityScale: number;
  confidence: number;
  fallbackReason?: string;
}

export interface UniversalAssetRuntimePlan {
  adapters: RuntimeAdapterPlan[];
  physics: UniversalPhysicsConfig;
  warnings: string[];
}

const ADAPTERS: Array<{ id: RuntimeAdapterId; capabilities: string[]; requiresStructure?: boolean }> = [
  { id: 'physics-body', capabilities: ['physics.collider'] },
  { id: 'character-navigation', capabilities: ['character.navigation'], requiresStructure: true },
  { id: 'animation-player', capabilities: ['animation.playback'] },
  { id: 'vehicle-control', capabilities: ['interaction.drive', 'vehicle.wheel-candidates'], requiresStructure: true },
  { id: 'hinge-interaction', capabilities: ['interaction.open', 'interaction.hinge-candidate'], requiresStructure: true },
  { id: 'generic-interaction', capabilities: ['interaction.inspect'] },
  { id: 'foliage-motion', capabilities: ['environment.foliage'] },
];

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
}

/** Builds a reusable adapter plan; unsupported capabilities are never marked ready. */
export function buildUniversalAssetRuntimePlan(
  understanding: ImportedAssetUnderstanding,
): UniversalAssetRuntimePlan {
  const capabilityMap = new Map(understanding.capabilities.map(item => [item.id, item]));
  const evidence = understanding.evidence;
  const hasGeometry = (evidence.meshCount || 0) > 0 && (evidence.vertexCount || 0) > 0;
  const adapters = ADAPTERS.map(adapter => {
    const found = adapter.capabilities.filter(id => capabilityMap.has(id));
    const complete = found.length === adapter.capabilities.length;
    const status: RuntimeAdapterPlan['status'] = complete
      ? adapter.requiresStructure && !hasGeometry ? 'needs-asset-data' : 'ready'
      : adapter.capabilities.some(id => capabilityMap.has(id)) ? 'metadata-only' : 'needs-asset-data';
    return {
      id: adapter.id,
      status,
      capabilityIds: found,
      ...(!complete ? { reason: `Missing capability evidence: ${adapter.capabilities.filter(id => !capabilityMap.has(id)).join(', ')}` } : {}),
      ...(complete && adapter.requiresStructure && !hasGeometry ? { reason: 'A usable mesh is required before this adapter can run.' } : {}),
    };
  });

  const source = understanding.intelligence.physics;
  const bounds = evidence.bounds || { width: 1, height: 1, depth: 1 };
  const width = clamp(bounds.width / 2, 0.05, 100);
  const height = clamp(bounds.height / 2, 0.05, 100);
  const depth = clamp(bounds.depth / 2, 0.05, 100);
  const largest = Math.max(width, height, depth);
  const smallest = Math.min(width, height, depth);
  const aspect = largest / Math.max(smallest, 0.05);
  let collider: UniversalPhysicsConfig['collider'] = source.collider === 'sphere'
    ? 'sphere'
    : source.collider === 'capsule' ? 'capsule' : 'box';
  if (source.body === 'dynamic' && aspect > 5) collider = 'box';
  const hasColliderEvidence = capabilityMap.has('physics.collider') && hasGeometry;
  const body = hasColliderEvidence ? source.body : 'fixed';
  const fallbackReason = hasColliderEvidence ? undefined : 'Insufficient geometry/collision evidence; using a conservative fixed proxy.';
  const physics: UniversalPhysicsConfig = {
    body,
    collider,
    halfExtents: [width, height, depth],
    mass: body === 'dynamic' ? clamp(source.mass, 0.1, 5000) : 0,
    friction: clamp(source.friction, 0, 2),
    restitution: clamp(source.restitution, 0, 1),
    gravityScale: body === 'fixed' ? 0 : clamp(source.gravityScale, 0, 4),
    confidence: hasColliderEvidence ? Math.min(understanding.confidence, 0.95) : 0.25,
    ...(fallbackReason ? { fallbackReason } : {}),
  };
  const warnings = [...understanding.warnings];
  if (fallbackReason) warnings.push(fallbackReason);
  return { adapters, physics, warnings };
}
