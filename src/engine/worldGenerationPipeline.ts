import type { ImportedGlbAsset, WorldSpec, WorldStructure } from '../lib/types';
import { resolveWorldStructureAsset } from './worldAssetResolver';

export type WorldFoliageKind = 'broadleaf' | 'pine' | 'cactus' | 'charred' | 'crystal';

export interface WorldPlacement {
  id: string;
  position: [number, number, number];
  rotationY: number;
  scale: number;
  variation: number;
}

export interface WorldStructurePlan {
  structure: WorldStructure;
  groundY: number;
  floating: boolean;
  selectedAsset?: ImportedGlbAsset;
  fallback: 'procedural' | 'imported';
}

export interface WorldPathPlan {
  id: string;
  points: Array<[number, number, number]>;
}

export interface WorldAssemblyPlan {
  schemaVersion: 1;
  seed: number;
  biome: WorldSpec['biome'];
  terrain: { size: number; segments: number; amplitude: number; frequency: number };
  foliageKind: WorldFoliageKind;
  rocks: WorldPlacement[];
  foliage: WorldPlacement[];
  paths: WorldPathPlan[];
  structures: WorldStructurePlan[];
  npcGroundPositions: Array<{ npcId: string; position: [number, number, number] }>;
  assetRequests: Array<{ structureId: string; query: string; fallback: 'procedural' }>;
  validation: { errors: string[]; warnings: string[] };
}

function hashSeed(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0 || 1;
}

function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleWorldHeight(x: number, z: number, amplitude: number, frequency: number): number {
  const distance = Math.hypot(x, z);
  const plazaBlend = smoothstep(9.5, 22, distance);
  const height =
    Math.sin(x * frequency) * Math.cos(z * frequency * 0.9) * amplitude +
    Math.sin((x + z) * frequency * 1.9 + 1.2) * amplitude * 0.34 +
    Math.cos(x * frequency * 3.1 - z * frequency * 2.4) * amplitude * 0.14;
  const ridge = smoothstep(34, 66, distance) * (amplitude * 2.3 + 4.5);
  return height * plazaBlend + ridge;
}

function smoothstep(min: number, max: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
  return t * t * (3 - 2 * t);
}

function distanceXZ(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(a[0] - b[0], a[2] - b[2]);
}

function getFoliageKind(biome: WorldSpec['biome']): WorldFoliageKind {
  switch (biome) {
    case 'arctic': return 'pine';
    case 'desert': return 'cactus';
    case 'volcanic': return 'charred';
    case 'orbital': return 'crystal';
    case 'forest': return 'broadleaf';
    case 'citadel': return 'broadleaf';
  }
}

/**
 * Converts an AI-authored world spec into a deterministic, validated assembly plan.
 * All procedural placements use a prompt-derived seed, so reloads produce the same world.
 */
export function createWorldAssemblyPlan(
  world: WorldSpec,
  importedAssets: ImportedGlbAsset[] = [],
): WorldAssemblyPlan {
  const seed = hashSeed(`${world.title}\u0000${world.prompt}\u0000${world.biome}`);
  const random = createRandom(seed);
  const warnings: string[] = [];
  const errors: string[] = [];
  const foliageKind = getFoliageKind(world.biome);
  const structures = world.structures.map((structure): WorldStructurePlan => {
    const selectedAsset = resolveWorldStructureAsset(structure, importedAssets);
    const groundY = sampleWorldHeight(
      structure.position[0], structure.position[2], world.terrainAmplitude, world.terrainFrequency,
    );
    const floating = structure.archetype === 'monolith' && structure.position[1] > 1.5;
    return {
      structure,
      groundY,
      floating,
      ...(selectedAsset ? { selectedAsset } : {}),
      fallback: selectedAsset ? 'imported' : 'procedural',
    };
  });

  const blockers = [
    ...structures.map(({ structure }) => ({
      position: structure.position,
      radius: Math.max(3.2, structure.scale * 3.4),
    })),
    ...world.npcs.map(npc => ({ position: npc.position, radius: 2.8 })),
    { position: [0, 0, 14] as [number, number, number], radius: 7.5 },
  ];

  const createPlacements = (kind: 'rock' | 'foliage', requested: number): WorldPlacement[] => {
    const count = Math.max(0, Math.min(kind === 'rock' ? 120 : 100, Math.floor(Number.isFinite(requested) ? requested : 0)));
    const placements: WorldPlacement[] = [];
    let attempts = 0;
    while (placements.length < count && attempts < count * 24 + 60) {
      attempts += 1;
      const angle = random() * Math.PI * 2;
      const radius = kind === 'rock' ? 15 + random() * 55 : 18 + random() * 42;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const candidate: [number, number, number] = [x, 0, z];
      const safe = blockers.every(blocker => distanceXZ(candidate, blocker.position) > blocker.radius) &&
        placements.every(existing => distanceXZ(candidate, existing.position) > (kind === 'rock' ? 2.0 : 3.4));
      if (!safe) continue;
      const scale = kind === 'rock' ? 0.55 + random() * 1.8 : 0.72 + random() * 0.85;
      placements.push({
        id: `${kind}-${placements.length + 1}`,
        position: [x, sampleWorldHeight(x, z, world.terrainAmplitude, world.terrainFrequency), z],
        rotationY: random() * Math.PI * 2,
        scale,
        variation: random(),
      });
    }
    if (placements.length < count) {
      warnings.push(`Placed ${placements.length} of ${count} requested ${kind}s to preserve clear space around gameplay locations.`);
    }
    return placements;
  };

  if (!world.structures.length) warnings.push('This world has no authored landmarks; procedural environment remains available.');
  if (world.structures.length > 24) warnings.push('Large structure count may affect mobile rendering.');
  for (let i = 0; i < structures.length; i += 1) {
    for (let j = i + 1; j < structures.length; j += 1) {
      const a = structures[i], b = structures[j];
      const required = Math.max(2.5, (a.structure.scale + b.structure.scale) * 1.65);
      if (distanceXZ(a.structure.position, b.structure.position) < required) {
        warnings.push(`Landmarks "${a.structure.name}" and "${b.structure.name}" may overlap.`);
      }
    }
  }
  const spawn: [number, number, number] = [0, 0, 14];
  const paths: WorldPathPlan[] = structures
    .filter(({ structure }) => distanceXZ(spawn, structure.position) > 12)
    .map(({ structure }, index) => {
      const start: [number, number, number] = [spawn[0], sampleWorldHeight(spawn[0], spawn[2], world.terrainAmplitude, world.terrainFrequency) + 0.08, spawn[2]];
      const end: [number, number, number] = [structure.position[0], sampleWorldHeight(structure.position[0], structure.position[2], world.terrainAmplitude, world.terrainFrequency) + 0.08, structure.position[2]];
      const midX = (start[0] + end[0]) / 2;
      const midZ = (start[2] + end[2]) / 2;
      const dx = end[0] - start[0];
      const dz = end[2] - start[2];
      const length = Math.max(0.001, Math.hypot(dx, dz));
      const bend = (random() - 0.5) * Math.min(8, length * 0.18);
      const controlX = midX - (dz / length) * bend;
      const controlZ = midZ + (dx / length) * bend;
      const control: [number, number, number] = [
        controlX,
        sampleWorldHeight(controlX, controlZ, world.terrainAmplitude, world.terrainFrequency) + 0.08,
        controlZ,
      ];
      return { id: 'path-' + structure.id + '-' + index, points: [start, control, end] };
    });

  const assetRequests = structures
    .filter(entry => !entry.selectedAsset)
    .map(entry => ({
      structureId: entry.structure.id,
      query: entry.structure.assetQuery?.trim() || `${entry.structure.name} ${entry.structure.archetype}`,
      fallback: 'procedural' as const,
    }));

  return {
    schemaVersion: 1,
    seed,
    biome: world.biome,
    terrain: {
      size: 165,
      segments: 92,
      amplitude: Math.max(0.1, Math.min(12, Number(world.terrainAmplitude) || 3)),
      frequency: Math.max(0.005, Math.min(0.1, Number(world.terrainFrequency) || 0.032)),
    },
    foliageKind,
    rocks: createPlacements('rock', world.rockCount),
    foliage: createPlacements('foliage', world.foliageCount),
    paths,
    structures,
    npcGroundPositions: world.npcs.map(npc => ({
      npcId: npc.id,
      position: [
        npc.position[0],
        sampleWorldHeight(npc.position[0], npc.position[2], world.terrainAmplitude, world.terrainFrequency),
        npc.position[2],
      ],
    })),
    assetRequests,
    validation: { errors, warnings },
  };
}
