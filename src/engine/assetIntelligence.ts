export type IntelligentAssetKind =
  | 'vehicle' | 'character' | 'animal' | 'building' | 'tree'
  | 'door' | 'rock' | 'prop' | 'unknown';

export interface AssetPhysicsProfile {
  body: 'fixed' | 'dynamic' | 'kinematic';
  collider: 'box' | 'capsule' | 'sphere' | 'trimesh';
  mass: number;
  friction: number;
  restitution: number;
  gravityScale: number;
}

export interface AssetIntelligence {
  kind: IntelligentAssetKind;
  behaviours: string[];
  physics: AssetPhysicsProfile;
  animationPreference: 'idle-walk' | 'locomotion' | 'sway' | 'hinge' | 'none';
  interaction: 'drive' | 'talk' | 'open' | 'inspect' | 'none';
}

const PROFILES: Record<IntelligentAssetKind, AssetIntelligence> = {
  vehicle: { kind: 'vehicle', behaviours: ['vehicle-controller', 'wheel-detection'], physics: { body: 'dynamic', collider: 'box', mass: 900, friction: 0.8, restitution: 0.05, gravityScale: 1 }, animationPreference: 'locomotion', interaction: 'drive' },
  character: { kind: 'character', behaviours: ['npc-brain', 'navigation', 'interaction'], physics: { body: 'kinematic', collider: 'capsule', mass: 70, friction: 0.7, restitution: 0, gravityScale: 1 }, animationPreference: 'idle-walk', interaction: 'talk' },
  animal: { kind: 'animal', behaviours: ['animal-ai', 'navigation', 'ambient-behaviour'], physics: { body: 'kinematic', collider: 'capsule', mass: 35, friction: 0.65, restitution: 0, gravityScale: 1 }, animationPreference: 'locomotion', interaction: 'inspect' },
  building: { kind: 'building', behaviours: ['static-environment', 'interior-boundaries'], physics: { body: 'fixed', collider: 'trimesh', mass: 0, friction: 0.85, restitution: 0, gravityScale: 0 }, animationPreference: 'none', interaction: 'inspect' },
  tree: { kind: 'tree', behaviours: ['foliage-wind'], physics: { body: 'fixed', collider: 'trimesh', mass: 0, friction: 0.75, restitution: 0, gravityScale: 0 }, animationPreference: 'sway', interaction: 'inspect' },
  door: { kind: 'door', behaviours: ['hinge-candidate', 'use-interaction'], physics: { body: 'kinematic', collider: 'box', mass: 20, friction: 0.6, restitution: 0, gravityScale: 0 }, animationPreference: 'hinge', interaction: 'open' },
  rock: { kind: 'rock', behaviours: ['static-obstacle'], physics: { body: 'fixed', collider: 'trimesh', mass: 0, friction: 0.9, restitution: 0.02, gravityScale: 0 }, animationPreference: 'none', interaction: 'inspect' },
  prop: { kind: 'prop', behaviours: ['generic-interactable'], physics: { body: 'fixed', collider: 'box', mass: 0, friction: 0.65, restitution: 0.05, gravityScale: 0 }, animationPreference: 'none', interaction: 'inspect' },
  unknown: { kind: 'unknown', behaviours: ['generic-interactable'], physics: { body: 'fixed', collider: 'box', mass: 0, friction: 0.65, restitution: 0, gravityScale: 0 }, animationPreference: 'none', interaction: 'inspect' },
};

export function inferAssetIntelligence(name: string, category = '', tags: string[] = []): AssetIntelligence {
  const text = [name, category, ...tags].join(' ').toLowerCase().replace(/[_-]+/g, ' ');
  const has = (...terms: string[]) => terms.some((term) => new RegExp(`\\b${term}\\b`, 'i').test(text));
  if (has('car', 'vehicle', 'truck', 'bus', 'motorcycle', 'motorbike', 'van', 'tractor', 'boat', 'aircraft')) return { ...PROFILES.vehicle, behaviours: [...PROFILES.vehicle.behaviours] };
  if (has('human', 'person', 'character', 'mannequin', 'soldier', 'npc', 'people')) return { ...PROFILES.character, behaviours: [...PROFILES.character.behaviours] };
  if (has('animal', 'dog', 'cat', 'horse', 'cow', 'bird', 'deer', 'wolf', 'lion', 'elephant')) return { ...PROFILES.animal, behaviours: [...PROFILES.animal.behaviours] };
  if (has('door', 'gate', 'hatch')) return { ...PROFILES.door, behaviours: [...PROFILES.door.behaviours] };
  if (has('tree', 'plant', 'palm', 'pine', 'oak', 'bush', 'foliage')) return { ...PROFILES.tree, behaviours: [...PROFILES.tree.behaviours] };
  if (has('building', 'house', 'hotel', 'warehouse', 'church', 'temple', 'tower', 'structure', 'architecture')) return { ...PROFILES.building, behaviours: [...PROFILES.building.behaviours] };
  if (has('rock', 'boulder', 'stone', 'cliff')) return { ...PROFILES.rock, behaviours: [...PROFILES.rock.behaviours] };
  if (has('prop', 'furniture', 'chair', 'table', 'crate', 'barrel', 'lamp')) return { ...PROFILES.prop, behaviours: [...PROFILES.prop.behaviours] };
  return { ...PROFILES.unknown, behaviours: [...PROFILES.unknown.behaviours] };
}

/** Select a useful locomotion clip by name; otherwise use the first available clip. */
export function selectAssetAnimationClip(names: string[], preference: AssetIntelligence['animationPreference']): string | undefined {
  if (!names.length || preference === 'none' || preference === 'sway' || preference === 'hinge') return undefined;
  const preferred = preference === 'idle-walk'
    ? ['idle', 'walk', 'stand']
    : ['idle', 'walk', 'run', 'move', 'drive'];
  return preferred.map((term) => names.find((name) => name.toLowerCase().includes(term))).find(Boolean)
    || names[0];
}
