import 'dotenv/config';
import { defineRoom, defineServer, Room, type Client } from 'colyseus';
import { schema, t } from '@colyseus/schema';
import { RedisPresence } from '@colyseus/redis-presence';
import { GameDatabase, DatabaseDriver } from '@colyseus/database';
import { normalizeOnlineJoin, normalizeOnlineMove } from './src/engine/colyseusOnlineProtocol';

const port = Number(process.env.OMINI_COLYSEUS_PORT) || 2567;
const redisUrl = process.env.REDIS_URL?.trim();
const databaseUrl = process.env.DATABASE_URL?.trim();
const production = process.env.NODE_ENV === 'production';

if (production && !redisUrl) {
  throw new Error('OMINI distributed online server requires REDIS_URL for cross-process presence.');
}
if (production && (!databaseUrl || !/^postgres(?:ql)?:\/\//i.test(databaseUrl))) {
  throw new Error('OMINI distributed online server requires a PostgreSQL DATABASE_URL for shared room matchmaking storage.');
}

const PlayerState = schema({
  id: t.string(),
  displayName: t.string(),
  color: t.string(),
  x: t.number(),
  y: t.number(),
  z: t.number(),
  rotationY: t.number(),
  speaking: t.boolean(),
  voiceJoined: t.boolean(),
}, 'OminiPlayer');

const WorldRoomState = schema({
  worldId: t.string(),
  players: t.map(PlayerState),
}, 'OminiWorldRoom');

class OminiWorldRoom extends Room {
  maxClients = 32;
  patchRate = 50;
  state = new WorldRoomState();
  private sequences = new Map<string, number>();
  private lastMoveAt = new Map<string, number>();

  async onCreate(options: Record<string, unknown>) {
    const worldId = typeof options.worldId === 'string' ? options.worldId : 'helios-citadel';
    this.state.worldId = worldId.slice(0, 64);
    await this.setMetadata({ worldId: this.state.worldId, engine: 'omini' });

    this.onMessage('move', (client: Client, raw: unknown) => {
      const player = this.state.players.get(client.sessionId);
      if (!player) return;
      const move = normalizeOnlineMove(raw, this.sequences.get(client.sessionId) ?? 0, this.lastMoveAt.get(client.sessionId) ?? 0, Date.now());
      if (!move) return;
      player.x = move.x;
      player.y = move.y;
      player.z = move.z;
      player.rotationY = move.rotationY;
      this.sequences.set(client.sessionId, move.sequence);
      this.lastMoveAt.set(client.sessionId, move.acceptedAt);
    });

    this.onMessage('voice:state', (client: Client, raw: unknown) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || !raw || typeof raw !== 'object') return;
      const value = raw as Record<string, unknown>;
      player.speaking = Boolean(value.speaking);
      player.voiceJoined = Boolean(value.voiceJoined);
    });
  }

  onJoin(client: Client, rawOptions: Record<string, unknown>) {
    const join = normalizeOnlineJoin(rawOptions);
    if (!join || this.state.players.has(client.sessionId)) {
      client.leave(4000, 'Invalid player identity or join data.');
      return;
    }
    const player = new PlayerState();
    player.id = join.playerId;
    player.displayName = join.displayName;
    player.color = join.color;
    player.x = join.x;
    player.y = join.y;
    player.z = join.z;
    player.rotationY = join.rotationY;
    player.speaking = false;
    player.voiceJoined = false;
    this.state.players.set(client.sessionId, player);
    this.sequences.set(client.sessionId, 0);
    this.lastMoveAt.set(client.sessionId, 0);
  }

  onLeave(client: Client) {
    this.state.players.delete(client.sessionId);
    this.sequences.delete(client.sessionId);
    this.lastMoveAt.delete(client.sessionId);
  }
}

const database = new GameDatabase({
  connectionString: databaseUrl || process.env.OMINI_LOCAL_DATABASE_URL || './data/omini-online.db',
});
const presence = redisUrl ? new RedisPresence(redisUrl) : undefined;

const server = defineServer({
  database,
  driver: new DatabaseDriver({ database }),
  ...(presence ? { presence } : {}),
  rooms: {
    omini_world: defineRoom(OminiWorldRoom).filterBy(['worldId']),
  },
});

server.listen(port);
console.info(`[Omini Online] Colyseus room service listening on :${port} (${production ? 'distributed' : 'development'})`);
