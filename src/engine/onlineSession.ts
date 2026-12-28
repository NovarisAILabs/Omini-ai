/**
 * Server-side online room state primitives.
 * No transport dependency: WebSocket/HTTP adapters own sockets and authentication.
 */
export type OnlinePlayer = {
  id: string;
  displayName: string;
  color: string;
  position: [number, number, number];
  rotationY: number;
};
export type OnlineRoomSnapshot = {
  roomId: string;
  revision: number;
  players: OnlinePlayer[];
};
type Member = { player: OnlinePlayer; connected: boolean; lastSequence: number; lastUpdateAt: number; expiresAt: number };
type Room = { revision: number; members: Map<string, Member>; touchedAt: number };
export type OnlineJoinResult =
  | { ok: true; resumed: boolean; sequence: number; snapshot: OnlineRoomSnapshot }
  | { ok: false; reason: 'invalid-room' | 'invalid-player' | 'room-full' };
export type OnlineMoveResult = { ok: true; revision: number } | { ok: false; reason: 'not-joined' | 'stale-sequence' | 'rate-limited' | 'invalid-position' };
type PersistedRoomState = { roomId: string; revision: number; members: Array<{ player: OnlinePlayer; connected: boolean; lastSequence: number; expiresAt: number }> };

const ROOM_ID = /^[a-zA-Z0-9_-]{1,64}$/;
const PLAYER_ID = /^[a-zA-Z0-9_-]{1,64}$/;
const COLOR = /^#[0-9a-fA-F]{6}$/;

export class OnlineRoomRegistry {
  private readonly rooms = new Map<string, Room>();
  constructor(
    readonly maxPlayersPerRoom = 32,
    readonly reconnectGraceMs = 20_000,
    readonly minMoveIntervalMs = 25,
    readonly maxRooms = 256,
  ) {}

  join(roomId: string, player: OnlinePlayer, now = Date.now()): OnlineJoinResult {
    this.prune(now);
    if (!ROOM_ID.test(roomId)) return { ok: false, reason: 'invalid-room' };
    if (!PLAYER_ID.test(player.id) || !player.displayName.trim() || player.displayName.length > 40 || !COLOR.test(player.color)) {
      return { ok: false, reason: 'invalid-player' };
    }
    if (!this.rooms.has(roomId) && this.rooms.size >= this.maxRooms) return { ok: false, reason: 'room-full' };
    let room = this.rooms.get(roomId);
    if (!room) {
      room = { revision: 0, members: new Map(), touchedAt: now };
      this.rooms.set(roomId, room);
    }
    const existing = room.members.get(player.id);
    if (existing?.connected) return { ok: false, reason: 'invalid-player' };
    const activeCount = [...room.members.values()].filter((member) => member.connected).length;
    const resumed = Boolean(existing && existing.expiresAt >= now);
    if (!resumed && activeCount >= this.maxPlayersPerRoom) return { ok: false, reason: 'room-full' };
    const cleanPlayer: OnlinePlayer = {
      id: player.id,
      displayName: player.displayName.trim(),
      color: player.color,
      position: this.cleanPosition(player.position),
      rotationY: Number.isFinite(player.rotationY) ? Math.max(-Math.PI * 8, Math.min(Math.PI * 8, player.rotationY)) : 0,
    };
    room.members.set(player.id, { player: resumed && existing ? { ...existing.player, ...cleanPlayer } : cleanPlayer, connected: true, lastSequence: existing?.lastSequence ?? 0, lastUpdateAt: 0, expiresAt: 0 });
    room.revision += 1;
    room.touchedAt = now;
    return { ok: true, resumed, sequence: existing?.lastSequence ?? 0, snapshot: this.snapshot(roomId)! };
  }

  update(roomId: string, playerId: string, sequence: number, position: unknown, rotationY: number, now = Date.now()): OnlineMoveResult {
    const room = this.rooms.get(roomId);
    const member = room?.members.get(playerId);
    if (!room || !member?.connected) return { ok: false, reason: 'not-joined' };
    if (!Number.isSafeInteger(sequence) || sequence <= member.lastSequence) return { ok: false, reason: 'stale-sequence' };
    if (now - member.lastUpdateAt < this.minMoveIntervalMs) return { ok: false, reason: 'rate-limited' };
    if (!Array.isArray(position) || position.length !== 3 || !position.every((value) => typeof value === 'number' && Number.isFinite(value)) || !Number.isFinite(rotationY)) {
      return { ok: false, reason: 'invalid-position' };
    }
    member.player = {
      ...member.player,
      position: this.cleanPosition(position as number[]),
      rotationY: Math.max(-Math.PI * 8, Math.min(Math.PI * 8, rotationY)),
    };
    member.lastSequence = sequence;
    member.lastUpdateAt = now;
    room.revision += 1;
    room.touchedAt = now;
    return { ok: true, revision: room.revision };
  }

  disconnect(roomId: string, playerId: string, now = Date.now()): boolean {
    const room = this.rooms.get(roomId);
    const member = room?.members.get(playerId);
    if (!room || !member) return false;
    member.connected = false;
    member.expiresAt = now + this.reconnectGraceMs;
    room.revision += 1;
    room.touchedAt = now;
    return true;
  }

  exportState(): PersistedRoomState[] {
    return [...this.rooms.entries()].map(([roomId, room]) => ({
      roomId,
      revision: room.revision,
      members: [...room.members.values()].map((member) => ({
        player: { ...member.player, position: [...member.player.position] as [number, number, number] },
        connected: false,
        lastSequence: member.lastSequence,
        expiresAt: member.connected ? Date.now() + this.reconnectGraceMs : member.expiresAt,
      })),
    }));
  }

  restoreState(value: unknown, now = Date.now()): number {
    if (!Array.isArray(value)) return 0;
    this.rooms.clear();
    let restored = 0;
    for (const candidate of value.slice(0, this.maxRooms)) {
      if (!candidate || typeof candidate !== 'object') continue;
      const item = candidate as Partial<PersistedRoomState>;
      if (typeof item.roomId !== 'string' || !ROOM_ID.test(item.roomId) || !Array.isArray(item.members)) continue;
      const room: Room = { revision: Number.isSafeInteger(item.revision) ? Math.max(0, item.revision!) : 0, members: new Map(), touchedAt: now };
      for (const raw of item.members.slice(0, this.maxPlayersPerRoom)) {
        if (!raw || typeof raw !== 'object' || !raw.player) continue;
        const player = raw.player;
        if (!PLAYER_ID.test(player.id) || typeof player.displayName !== 'string' || !player.displayName.trim() || player.displayName.length > 40 || !COLOR.test(player.color)) continue;
        if (!Array.isArray(player.position) || player.position.length !== 3 || !player.position.every(Number.isFinite)) continue;
        const expiresAt = Number.isFinite(raw.expiresAt) ? raw.expiresAt : now + this.reconnectGraceMs;
        if (expiresAt <= now) continue;
        room.members.set(player.id, {
          player: { id: player.id, displayName: player.displayName, color: player.color, position: this.cleanPosition(player.position), rotationY: Number.isFinite(player.rotationY) ? player.rotationY : 0 },
          connected: false,
          lastSequence: Number.isSafeInteger(raw.lastSequence) ? Math.max(0, raw.lastSequence) : 0,
          lastUpdateAt: 0,
          expiresAt,
        });
        restored += 1;
      }
      if (room.members.size) this.rooms.set(item.roomId, room);
    }
    return restored;
  }

  snapshot(roomId: string): OnlineRoomSnapshot | null {
    const room = this.rooms.get(roomId);
    if (!room) return null;
    return {
      roomId,
      revision: room.revision,
      players: [...room.members.values()].filter((member) => member.connected).map((member) => ({ ...member.player, position: [...member.player.position] as [number, number, number] })),
    };
  }

  prune(now = Date.now()): number {
    let removed = 0;
    for (const [roomId, room] of this.rooms) {
      for (const [playerId, member] of room.members) {
        if (!member.connected && member.expiresAt <= now) {
          room.members.delete(playerId);
          room.revision += 1;
          removed += 1;
        }
      }
      if (room.members.size === 0 && now - room.touchedAt > this.reconnectGraceMs) this.rooms.delete(roomId);
    }
    return removed;
  }

  private cleanPosition(position: readonly number[]): [number, number, number] {
    return [
      Math.max(-80, Math.min(80, position[0])),
      Math.max(-10, Math.min(60, position[1])),
      Math.max(-80, Math.min(80, position[2])),
    ];
  }
}

export function getReconnectDelay(attempt: number, baseMs = 400, maxMs = 8_000): number {
  const safeAttempt = Math.max(0, Math.min(8, Math.floor(Number.isFinite(attempt) ? attempt : 0)));
  return Math.min(maxMs, baseMs * 2 ** safeAttempt);
}
