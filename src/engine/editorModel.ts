import type { GameBlueprint, GameEntity } from '../lib/studioTypes';

export type EditableEntityPatch = Partial<Pick<GameEntity,
  'name' | 'color' | 'emissive' | 'position' | 'scale' | 'rotationY' | 'hover'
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
  return {
    ...blueprint,
    entities: blueprint.entities.map((entity) => entity.id === entityId ? { ...entity, ...patch } : entity),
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
