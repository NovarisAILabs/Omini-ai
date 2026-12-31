import type { StudioProductionPlan, AssetBrief } from '../brain/studioProductionPlanner';
import type { NormalizedAssetRecord } from './assetImport';
import { validateAssetProvenance } from './assetProvenance';
import type { GameplayEventType, InteractionRule, NpcDecisionProfile, QuestDefinition } from './gameplaySystems';

const EVENT_TYPES = new Set<GameplayEventType>(['interact', 'collect', 'defeat', 'discover', 'enter-zone', 'talk', 'custom']);
const KIND_MAP: Record<AssetBrief['kind'], NormalizedAssetRecord['kind'][]> = {
  character: ['character', 'model'],
  environment: ['environment', 'model'],
  prop: ['model', 'environment'],
  vehicle: ['model'],
  material: ['texture'],
  audio: ['audio'],
};

export interface ReusableAssetSlot {
  id: string;
  name: string;
  kind: AssetBrief['kind'];
  targetFormat: string;
  prompt: string;
  state: 'brief-only' | 'bound';
  importedAssetId?: string;
  sourceUrl?: string;
  license: 'unverified' | 'verified';
}

export interface ProductionRuntimeBundle {
  version: 1;
  projectTitle: string;
  quests: QuestDefinition[];
  interactions: InteractionRule[];
  npcProfiles: NpcDecisionProfile[];
  assetSlots: ReusableAssetSlot[];
}

export function buildProductionRuntimeBundle(plan: StudioProductionPlan): ProductionRuntimeBundle {
  const objectiveIds = plan.gameplay.map((feature) => feature.id);
  const objectives = plan.gameplay.map((feature, index) => {
    const events = feature.events.filter((event): event is GameplayEventType => EVENT_TYPES.has(event as GameplayEventType));
    return {
      id: feature.id,
      title: feature.name.slice(0, 100),
      description: feature.purpose.slice(0, 240),
      event: events[0] ?? 'interact',
      requiredCount: 1,
      ...(index > 0 ? { dependsOn: [objectiveIds[index - 1]] } : {}),
    };
  });
  const hasInteractions = plan.gameplay.some((feature) => feature.id === 'interaction-system');
  const hasAdaptiveNpc = plan.gameplay.some((feature) => feature.id === 'adaptive-npc');
  return {
    version: 1,
    projectTitle: plan.title,
    quests: [{ id: 'main-progression', title: plan.title.slice(0, 100), objectives }],
    interactions: hasInteractions ? [{
      id: 'default-context-interaction',
      priority: 10,
      targetTags: ['interactable'],
      maxDistance: 3,
      action: 'interact',
    }] : [],
    npcProfiles: hasAdaptiveNpc ? [{
      npcId: 'adaptive-npc',
      updateIntervalMs: 1000,
      memoryLimit: 20,
      lowHealthThreshold: 0.2,
    }] : [],
    assetSlots: plan.assets.map((asset) => ({
      id: asset.id,
      name: asset.name,
      kind: asset.kind,
      targetFormat: asset.targetFormat,
      prompt: asset.prompt,
      state: 'brief-only',
      license: 'unverified',
    })),
  };
}

/** Bind only a genuinely imported, format-compatible asset with valid provenance. */
export function bindImportedAssetToSlot(
  bundle: ProductionRuntimeBundle,
  slotId: string,
  asset: NormalizedAssetRecord,
): ProductionRuntimeBundle {
  const slot = bundle.assetSlots.find((item) => item.id === slotId);
  if (!slot) throw new Error('Unknown reusable asset slot: ' + slotId);
  if (slot.state === 'bound') throw new Error('Reusable asset slot is already bound.');
  if (!KIND_MAP[slot.kind].includes(asset.kind)) throw new Error('Imported asset kind is not compatible with this slot.');
  if (!['glb', 'gltf'].includes(asset.format) || asset.status !== 'imported') {
    throw new Error('Asset must be imported as GLB or glTF before it can be bound.');
  }
  if (!asset.provenance) throw new Error('Imported asset provenance is required.');
  const provenance = validateAssetProvenance(asset.provenance);
  if (!provenance.valid) throw new Error('Imported asset provenance is invalid: ' + provenance.errors.join(' '));
  return {
    ...bundle,
    assetSlots: bundle.assetSlots.map((item) => item.id === slotId ? {
      ...item,
      state: 'bound',
      importedAssetId: asset.id,
      sourceUrl: asset.sourceUrl,
      license: 'verified',
    } : item),
  };
}
