import { Client } from '@colyseus/sdk';

export type ColyseusPlayerSnapshot = {
  id: string;
  displayName: string;
  color: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  speaking: boolean;
  voiceJoined: boolean;
};

export type ColyseusOnlineSnapshot = {
  worldId: string;
  players: ColyseusPlayerSnapshot[];
};

export type ColyseusJoinOptions = {
  worldId: string;
  playerId: string;
  displayName: string;
  color: string;
  position: [number, number, number];
  rotationY?: number;
};

type RoomLike = {
  sessionId: string;
  state: {
    worldId: string;
    players: Map<string, ColyseusPlayerSnapshot> | {
      forEach(callback: (player: ColyseusPlayerSnapshot, sessionId: string) => void): void;
    };
  };
  send(type: string, payload: unknown): void;
  leave(consented?: boolean): Promise<unknown>;
  onStateChange(callback: (state: RoomLike['state']) => void): void;
  onLeave(callback: (code: number) => void): void;
  onError(callback: (code: number, message?: string) => void): void;
};

type ClientLike = {
  joinOrCreate(roomName: string, options: Record<string, unknown>): Promise<unknown>;
};

function snapshotFromRoom(state: RoomLike['state']): ColyseusOnlineSnapshot {
  const players: ColyseusPlayerSnapshot[] = [];
  state.players.forEach((player) => players.push({ ...player }));
  return { worldId: state.worldId, players };
}

/** Browser-side transport adapter for Omini's optional Colyseus room service. */
export class ColyseusOnlineClient {
  private room: RoomLike | null = null;
  private sequence = 0;
  private client: ClientLike;

  constructor(endpoint: string, clientFactory: (endpoint: string) => ClientLike = (url) => new Client(url)) {
    const parsed = new URL(endpoint);
    if (!['http:', 'https:', 'ws:', 'wss:'].includes(parsed.protocol)) {
      throw new Error('Online server URL must use HTTP(S) or WS(S).');
    }
    if (parsed.username || parsed.password) throw new Error('Credentials are not allowed in the online server URL.');
    this.client = clientFactory(endpoint);
  }

  get connected(): boolean {
    return this.room !== null;
  }

  get sessionId(): string | null {
    return this.room?.sessionId ?? null;
  }

  async join(options: ColyseusJoinOptions, handlers: {
    onState?: (snapshot: ColyseusOnlineSnapshot) => void;
    onLeave?: (code: number) => void;
    onError?: (code: number, message?: string) => void;
  } = {}): Promise<ColyseusOnlineSnapshot> {
    if (this.room) throw new Error('This client is already connected to an online room.');
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(options.worldId) || !/^[a-zA-Z0-9_-]{1,64}$/.test(options.playerId)) {
      throw new Error('World and player IDs must contain only letters, numbers, underscores or hyphens.');
    }
    const [x, y, z] = options.position;
    const room = await this.client.joinOrCreate('omini_world', {
      worldId: options.worldId,
      playerId: options.playerId,
      displayName: options.displayName,
      color: options.color,
      x, y, z,
      rotationY: options.rotationY ?? 0,
    }) as RoomLike;
    this.room = room;
    this.sequence = 0;
    room.onStateChange((state) => handlers.onState?.(snapshotFromRoom(state)));
    room.onLeave((code) => {
      if (this.room === room) this.room = null;
      handlers.onLeave?.(code);
    });
    room.onError((code, message) => handlers.onError?.(code, message));
    const snapshot = snapshotFromRoom(room.state);
    handlers.onState?.(snapshot);
    return snapshot;
  }

  sendPosition(position: [number, number, number], rotationY: number): boolean {
    if (!this.room || !position.every(Number.isFinite) || !Number.isFinite(rotationY)) return false;
    this.sequence += 1;
    this.room.send('move', { sequence: this.sequence, x: position[0], y: position[1], z: position[2], rotationY });
    return true;
  }

  setVoiceState(speaking: boolean, voiceJoined: boolean): boolean {
    if (!this.room) return false;
    this.room.send('voice:state', { speaking: Boolean(speaking), voiceJoined: Boolean(voiceJoined) });
    return true;
  }

  async leave(): Promise<void> {
    const room = this.room;
    this.room = null;
    if (room) await room.leave(true);
  }
}
