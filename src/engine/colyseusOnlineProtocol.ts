export interface NormalizedOnlineJoin {
  playerId: string;
  displayName: string;
  color: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
}

export interface NormalizedOnlineMove {
  sequence: number;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  acceptedAt: number;
}

const ID = /^[a-zA-Z0-9_-]{1,64}$/;
const COLOR = /^#[0-9a-fA-F]{6}$/;

export function normalizeOnlineJoin(value: unknown): NormalizedOnlineJoin | null {
  if (!value || typeof value !== 'object') return null;
  const input = value as Record<string, unknown>;
  if (typeof input.playerId !== 'string' || !ID.test(input.playerId)) return null;
  if (typeof input.displayName !== 'string' || !input.displayName.trim() || input.displayName.length > 40) return null;
  if (typeof input.color !== 'string' || !COLOR.test(input.color)) return null;
  const position = input.position;
  if (!Array.isArray(position) || position.length !== 3 || !position.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  const rotationY = typeof input.rotationY === 'number' && Number.isFinite(input.rotationY) ? input.rotationY : 0;
  return {
    playerId: input.playerId,
    displayName: input.displayName.trim(),
    color: input.color,
    x: clamp(position[0], -80, 80),
    y: clamp(position[1], -10, 60),
    z: clamp(position[2], -80, 80),
    rotationY: clamp(rotationY, -Math.PI * 8, Math.PI * 8),
  };
}

export function normalizeOnlineMove(
  value: unknown,
  lastSequence: number,
  lastMoveAt: number,
  now: number,
): NormalizedOnlineMove | null {
  if (!value || typeof value !== 'object') return null;
  const input = value as Record<string, unknown>;
  const sequence = input.sequence;
  const position = input.position;
  const rotationY = input.rotationY;
  if (!Number.isSafeInteger(sequence) || (sequence as number) <= lastSequence) return null;
  if (!Number.isFinite(now) || now - lastMoveAt < 25) return null;
  if (!Array.isArray(position) || position.length !== 3 || !position.every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  if (typeof rotationY !== 'number' || !Number.isFinite(rotationY)) return null;
  return {
    sequence: sequence as number,
    x: clamp(position[0], -80, 80),
    y: clamp(position[1], -10, 60),
    z: clamp(position[2], -80, 80),
    rotationY: clamp(rotationY, -Math.PI * 8, Math.PI * 8),
    acceptedAt: now,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
