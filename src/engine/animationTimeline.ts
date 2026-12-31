import type { EntityAnimationTrack, GameBlueprint, GameEntity, TransformKeyframe } from '../lib/studioTypes';

export type AnimatedTransform = Pick<TransformKeyframe, 'position' | 'rotation' | 'scale'>;

const MAX_DURATION = 60;
const MAX_KEYFRAMES = 500;

function validVector(value: unknown): value is [number, number, number] {
  return Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
}

export function setEntityKeyframe(
  blueprint: GameBlueprint,
  entityId: string,
  time: number,
  id: string,
): GameBlueprint {
  if (!Number.isFinite(time) || time < 0 || time > MAX_DURATION) throw new Error('Keyframe time must be between 0 and 60 seconds.');
  if (!/^[a-zA-Z0-9:_-]{1,100}$/.test(id)) throw new Error('A valid keyframe ID is required.');
  const entity = blueprint.entities.find((item) => item.id === entityId);
  if (!entity) throw new Error('Select an existing scene object first.');
  if (entity.type === 'player') throw new Error('Player animation tracks are not supported in this editor pass.');
  const tracks = blueprint.animationTracks ?? [];
  const existing = tracks.find((track) => track.entityId === entityId);
  const frame: TransformKeyframe = {
    id,
    time: Math.round(time * 1000) / 1000,
    position: [...entity.position] as [number, number, number],
    rotation: [...(entity.rotation ?? [0, entity.rotationY ?? 0, 0])] as [number, number, number],
    scale: [...entity.scale] as [number, number, number],
  };
  const keyframes = [...(existing?.keyframes ?? []).filter((item) => Math.abs(item.time - frame.time) > 0.0005), frame]
    .sort((a, b) => a.time - b.time);
  if (keyframes.length > MAX_KEYFRAMES) throw new Error('An animation track can contain at most 500 keyframes.');
  const nextTrack: EntityAnimationTrack = { entityId, keyframes };
  return {
    ...blueprint,
    animationTracks: existing
      ? tracks.map((track) => track.entityId === entityId ? nextTrack : track)
      : [...tracks, nextTrack],
  };
}

export function removeEntityKeyframe(blueprint: GameBlueprint, entityId: string, keyframeId: string): GameBlueprint {
  const tracks = blueprint.animationTracks ?? [];
  const track = tracks.find((item) => item.entityId === entityId);
  if (!track) return blueprint;
  const keyframes = track.keyframes.filter((frame) => frame.id !== keyframeId);
  return {
    ...blueprint,
    animationTracks: keyframes.length
      ? tracks.map((item) => item.entityId === entityId ? { ...item, keyframes } : item)
      : tracks.filter((item) => item.entityId !== entityId),
  };
}

export function validateAnimationTracks(blueprint: GameBlueprint): void {
  const entityIds = new Set(blueprint.entities.map((entity) => entity.id));
  const seenTracks = new Set<string>();
  let total = 0;
  for (const track of blueprint.animationTracks ?? []) {
    if (!entityIds.has(track.entityId) || seenTracks.has(track.entityId) || !Array.isArray(track.keyframes)) throw new Error('Animation track references an invalid or duplicate scene object.');
    seenTracks.add(track.entityId);
    let previous = -1;
    const frameIds = new Set<string>();
    for (const frame of track.keyframes) {
      total++;
      if (total > MAX_KEYFRAMES || !frame.id || frameIds.has(frame.id) || !Number.isFinite(frame.time) || frame.time < 0 || frame.time > MAX_DURATION || frame.time <= previous || !validVector(frame.position) || !validVector(frame.rotation) || !validVector(frame.scale) || frame.scale.some((value) => value <= 0)) throw new Error('Animation keyframe data is invalid.');
      frameIds.add(frame.id);
      previous = frame.time;
    }
  }
}

export function evaluateEntityAnimation(track: EntityAnimationTrack, time: number): AnimatedTransform | null {
  if (!Number.isFinite(time) || !track.keyframes.length) return null;
  const frames = track.keyframes;
  if (time < frames[0].time) return null;
  if (time === frames[0].time) return { position: [...frames[0].position], rotation: [...frames[0].rotation], scale: [...frames[0].scale] };
  const last = frames[frames.length - 1];
  if (time >= last.time) return { position: [...last.position], rotation: [...last.rotation], scale: [...last.scale] };
  let rightIndex = frames.findIndex((frame) => frame.time >= time);
  if (rightIndex <= 0) rightIndex = 1;
  const left = frames[rightIndex - 1];
  const right = frames[rightIndex];
  const amount = (time - left.time) / Math.max(0.000001, right.time - left.time);
  const mix = (a: number[], b: number[]) => a.map((value, index) => value + (b[index] - value) * amount) as [number, number, number];
  return { position: mix(left.position, right.position), rotation: mix(left.rotation, right.rotation), scale: mix(left.scale, right.scale) };
}

export function evaluateBlueprintAnimations(blueprint: GameBlueprint, time: number): Map<string, AnimatedTransform> {
  const result = new Map<string, AnimatedTransform>();
  for (const track of blueprint.animationTracks ?? []) {
    const transform = evaluateEntityAnimation(track, time);
    if (transform) result.set(track.entityId, transform);
  }
  return result;
}
