import type { GameBlueprint } from '../lib/studioTypes';
import { validateAnimationTracks } from './animationTimeline';

export const PREVIEW_SAVE_VERSION = 1;
export const PREVIEW_SAVE_KEY = 'omini.preview-project.v1';

export interface SavedPreviewProject {
  version: typeof PREVIEW_SAVE_VERSION;
  savedAt: string;
  blueprint: GameBlueprint;
}

export interface PreviewQualityProfile {
  id: 'compact' | 'balanced' | 'high';
  pixelRatio: number;
  shadows: boolean;
  postProcessing: boolean;
  foliageDensity: number;
}

export function getPreviewQualityProfile(width: number, deviceMemory?: number, hardwareConcurrency?: number): PreviewQualityProfile {
  const compact = width <= 768 || (deviceMemory !== undefined && deviceMemory <= 4) || (hardwareConcurrency !== undefined && hardwareConcurrency <= 4);
  if (compact) return { id: 'compact', pixelRatio: 1, shadows: false, postProcessing: false, foliageDensity: 0.45 };
  const constrained = (deviceMemory !== undefined && deviceMemory <= 8) || (hardwareConcurrency !== undefined && hardwareConcurrency <= 8);
  if (constrained) return { id: 'balanced', pixelRatio: 1.25, shadows: true, postProcessing: false, foliageDensity: 0.7 };
  return { id: 'high', pixelRatio: 1.75, shadows: true, postProcessing: true, foliageDensity: 1 };
}

export function validatePreviewBlueprint(value: unknown): value is GameBlueprint {
  if (!value || typeof value !== 'object') return false;
  const bp = value as Partial<GameBlueprint>;
  if (typeof bp.gameTitle !== 'string' || !bp.gameTitle.trim()) return false;
  if (!Array.isArray(bp.entities) || bp.entities.length > 2000) return false;
  if (typeof bp.skyColor !== 'string' || !Number.isFinite(bp.fogDensity) || !Number.isFinite(bp.sunIntensity)) return false;
  if (!Array.isArray(bp.sketchfabSearchQueries) || !Array.isArray(bp.freesoundSearchQueries)) return false;
  if (!bp.hud || !Number.isFinite(bp.hud.hp) || !Number.isFinite(bp.hud.shield) || typeof bp.hud.ammo !== 'string') return false;
  const ids = new Set<string>();
  const validEntities = bp.entities.every((entity) => {
    if (!entity || typeof entity.id !== 'string' || !entity.id || ids.has(entity.id)) return false;
    ids.add(entity.id);
    return typeof entity.name === 'string' &&
      ['player', 'enemy', 'vehicle', 'building', 'prop'].includes(String(entity.type)) &&
      ['box', 'sphere', 'cylinder', 'cone'].includes(String(entity.shape)) &&
      typeof entity.color === 'string' &&
      Array.isArray(entity.position) && entity.position.length === 3 && entity.position.every(Number.isFinite) &&
      Array.isArray(entity.scale) && entity.scale.length === 3 && entity.scale.every(Number.isFinite);
  });
  if (!validEntities) return false;
  try { validateAnimationTracks(bp as GameBlueprint); } catch { return false; }
  return true;
}

export function serializePreviewProject(blueprint: GameBlueprint, savedAt = new Date().toISOString()): string {
  if (!validatePreviewBlueprint(blueprint)) throw new Error('Cannot save an invalid preview project.');
  const record: SavedPreviewProject = { version: PREVIEW_SAVE_VERSION, savedAt, blueprint };
  return JSON.stringify(record);
}

export function parsePreviewProject(raw: string): SavedPreviewProject {
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw new Error('Saved project is not valid JSON.'); }
  if (!value || typeof value !== 'object') throw new Error('Saved project has an invalid format.');
  const record = value as Partial<SavedPreviewProject>;
  if (record.version !== PREVIEW_SAVE_VERSION) throw new Error('Saved project version is not supported.');
  if (typeof record.savedAt !== 'string' || !validatePreviewBlueprint(record.blueprint)) {
    throw new Error('Saved project is incomplete or invalid.');
  }
  return record as SavedPreviewProject;
}
