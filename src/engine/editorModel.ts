import type { GameBlueprint, GameEntity } from '../lib/studioTypes';

export type TerrainBrushMode = 'raise' | 'lower' | 'smooth';
export const TERRAIN_SEGMENTS = 32;
export const TERRAIN_VERTEX_COUNT = (TERRAIN_SEGMENTS + 1) ** 2;

export function sculptTerrain(blueprint: GameBlueprint, worldX: number, worldZ: number, radius = 18, strength = 1, mode: TerrainBrushMode = 'raise'): GameBlueprint {
  if (![worldX, worldZ, radius, strength].every(Number.isFinite) || radius <= 0 || strength <= 0 || radius > 120 || strength > 5) throw new Error('Terrain brush settings are outside the safe range.');
  const current = blueprint.terrain?.heights ?? Array(TERRAIN_VERTEX_COUNT).fill(0);
  if (current.length !== TERRAIN_VERTEX_COUNT || !current.every(Number.isFinite)) throw new Error('Terrain data is invalid.');
  const heights = [...current]; const spacing = 240 / TERRAIN_SEGMENTS; const snapshot = [...current];
  for (let row = 0; row <= TERRAIN_SEGMENTS; row++) for (let col = 0; col <= TERRAIN_SEGMENTS; col++) {
    const x = -120 + col * spacing; const z = -140 + row * spacing; const distance = Math.hypot(x - worldX, z - worldZ);
    if (distance > radius) continue;
    const falloff = (1 - distance / radius) ** 2; const index = row * (TERRAIN_SEGMENTS + 1) + col;
    if (mode === 'raise') heights[index] = Math.min(12, heights[index] + strength * falloff);
    else if (mode === 'lower') heights[index] = Math.max(-8, heights[index] - strength * falloff);
    else {
      let sum = 0; let count = 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const nr = row + dz; const nc = col + dx; if (nr < 0 || nr > TERRAIN_SEGMENTS || nc < 0 || nc > TERRAIN_SEGMENTS) continue; sum += snapshot[nr * (TERRAIN_SEGMENTS + 1) + nc]; count++; }
      heights[index] += (sum / Math.max(1, count) - heights[index]) * Math.min(1, strength * falloff * 0.35);
    }
  }
  return { ...blueprint, terrain: { segments: TERRAIN_SEGMENTS, heights } };
}

export type EditableEntityPatch = Partial<Pick<GameEntity,
  'name' | 'color' | 'emissive' | 'position' | 'scale' | 'rotationY' | 'rotation' | 'hover'
>>;

export interface EditorHistoryState {
  past: GameBlueprint[];
  future: GameBlueprint[];
}

export const EMPTY_EDITOR_HISTORY: EditorHistoryState = { past: [], future: [] };

export function patchGameEntity(blueprint: GameBlueprint, entityId: string, patch: EditableEntityPatch): GameBlueprint {
  const target = blueprint.entities.find((entity) => entity.id === entityId);
  if (!target) throw new Error('The selected scene object no longer exists.');
  if (patch.name !== undefined && (!patch.name.trim() || patch.name.length > 120)) {
    throw new Error('Object names must contain 1–120 characters.');
  }
  if (patch.color !== undefined && !/^#[0-9a-f]{6}$/i.test(patch.color)) {
    throw new Error('Choose a valid six-digit hex color.');
  }
  if (patch.emissive !== undefined && !/^#[0-9a-f]{6}$/i.test(patch.emissive)) {
    throw new Error('Choose a valid six-digit emissive color.');
  }
  if (patch.position && (patch.position.length !== 3 || !patch.position.every(Number.isFinite))) {
    throw new Error('Position values must be finite numbers.');
  }
  if (patch.scale && (patch.scale.length !== 3 || !patch.scale.every((value) => Number.isFinite(value) && value > 0))) {
    throw new Error('Scale values must be positive finite numbers.');
  }
  if (patch.rotationY !== undefined && !Number.isFinite(patch.rotationY)) {
    throw new Error('Rotation must be a finite number.');
  }
  if (patch.rotation && (patch.rotation.length !== 3 || !patch.rotation.every(Number.isFinite))) {
    throw new Error('Rotation values must be finite numbers.');
  }
  return {
    ...blueprint,
    entities: blueprint.entities.map((entity) => entity.id === entityId ? { ...entity, ...patch } : entity),
  };
}

export function duplicateGameEntity(blueprint: GameBlueprint, entityId: string, newId: string): GameBlueprint {
  const source = blueprint.entities.find((entity) => entity.id === entityId);
  if (!source) throw new Error('The selected scene object no longer exists.');
  if (source.type === 'player') throw new Error('The player spawn cannot be duplicated.');
  if (!/^[a-zA-Z0-9:_-]{1,100}$/.test(newId) || blueprint.entities.some((entity) => entity.id === newId)) {
    throw new Error('A unique valid object ID is required.');
  }
  const copy: GameEntity = {
    ...source,
    id: newId,
    name: source.name.slice(0, 112) + ' Copy',
    position: [source.position[0] + 1.5, source.position[1], source.position[2] + 1.5],
    scale: [...source.scale] as [number, number, number],
  };
  const index = blueprint.entities.findIndex((entity) => entity.id === entityId);
  return {
    ...blueprint,
    entities: [...blueprint.entities.slice(0, index + 1), copy, ...blueprint.entities.slice(index + 1)],
  };
}

export function removeGameEntity(blueprint: GameBlueprint, entityId: string): GameBlueprint {
  const target = blueprint.entities.find((entity) => entity.id === entityId);
  if (!target) return blueprint;
  if (target.type === 'player') throw new Error('The player spawn cannot be removed.');
  return { ...blueprint, entities: blueprint.entities.filter((entity) => entity.id !== entityId) };
}

export function pushEditorHistory(history: EditorHistoryState, current: GameBlueprint): EditorHistoryState {
  return { past: [...history.past.slice(-49), current], future: [] };
}

export function undoEditorHistory(history: EditorHistoryState, current: GameBlueprint): { history: EditorHistoryState; blueprint: GameBlueprint } {
  const previous = history.past[history.past.length - 1];
  if (!previous) return { history, blueprint: current };
  return {
    history: { past: history.past.slice(0, -1), future: [current, ...history.future].slice(0, 50) },
    blueprint: previous,
  };
}

export function redoEditorHistory(history: EditorHistoryState, current: GameBlueprint): { history: EditorHistoryState; blueprint: GameBlueprint } {
  const next = history.future[0];
  if (!next) return { history, blueprint: current };
  return {
    history: { past: [...history.past, current].slice(-50), future: history.future.slice(1) },
    blueprint: next,
  };
}
