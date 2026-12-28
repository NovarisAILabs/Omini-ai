# Stage 8 — Online Capabilities

## Delivered foundation

- Added a transport-independent online room registry with bounded room/player capacity.
- Added strict room/player identity validation, normalized player display metadata and bounded position/rotation state.
- Added monotonic movement sequencing and server-side movement rate limiting.
- Added reconnect grace windows; a disconnected player can resume the same room identity before expiry, including continuity of the server-side movement sequence.
- Added room revisions and synchronized snapshots for clients.
- Integrated the original WebSocket room join, movement and disconnect lifecycle.
- Extended the HTTP room-state snapshot with a revision number.
- Added capped exponential reconnect-delay helper for transport clients.
- Added atomic, single-host JSON persistence with a 2 MB state limit and startup restoration of reconnectable room state.
- Connected persistence to join, movement and disconnect events with coalesced writes to avoid writing to disk for every high-frequency movement packet.
- Added an optional Colyseus 0.18 online room service as a separate process, preserving the existing `/ws` transport while providing a migration path to authoritative schema-synchronized rooms and matchmaking.
- The Colyseus service filters matchmaking by world ID, caps rooms at 32 players, validates identities and coordinates, enforces monotonic movement sequences and a 25 ms movement interval, and synchronizes player/voice state.
- Colyseus uses its official PostgreSQL-capable `@colyseus/database` driver for shared room matchmaking records and Redis Presence for cross-process pub/sub and shared presence.
- Added unit tests for the Colyseus join and movement message contract.

- Added the official `@colyseus/sdk` browser client adapter with world matchmaking, synchronized player snapshots, sequenced movement messages, voice-presence messages, leave handling and connection/error callbacks.
- Added client-adapter regression tests; the browser adapter is available to the app but is not yet wired into the live Studio viewport, so the existing transport remains unchanged by default.
- Local preview remains independent of all online services.

## Open-source integration

The optional service uses Colyseus (MIT), `@colyseus/schema` (MIT), `@colyseus/database` and `@colyseus/redis-presence`. Colyseus was selected because it provides authoritative room lifecycles, schema-based delta synchronization, matchmaking and a documented distributed presence/driver model without forcing a rewrite of Omini's current WebSocket endpoint.

## Running the optional Colyseus service

- Development: `npm run dev:online` (defaults to port 2567 and a local SQLite database at `data/omini-online.db`).
- Production: build with `npm run build`, then run `npm run start:online`.
- Configure `OMINI_COLYSEUS_PORT` to change the service port.
- Production requires `DATABASE_URL` using PostgreSQL and `REDIS_URL`; the service intentionally refuses to start in production without both.
- Clients join room type `omini_world` with a `worldId` option and player data; the world ID is a matchmaking filter.
- The original Omini browser client still uses `/ws`. The Colyseus service is an optional parallel backend, not yet the default client transport. A client migration and real multi-instance deployment test are still required before switching traffic.

## Deployment boundary

The original JSON store is durable on a persistent single-host volume. Configure `OMINI_ONLINE_STATE_PATH` to select its file location. It is not a distributed database.

The Colyseus sidecar provides shared matchmaking metadata through the database driver and cross-process IPC/presence through Redis. Active room simulation remains owned by the process hosting each room; Colyseus routes clients to that host. This does not magically replicate arbitrary game-world state between room processes. Durable game saves/world snapshots, authenticated membership, production abuse controls, operational Redis/PostgreSQL provisioning and cross-instance failover tests remain deployment work.

## Validation boundary

GitHub Actions validates the unit tests, Blender worker tests, TypeScript type-check and production build. The optional service's dependency/API compatibility must be confirmed by CI. Real multi-browser and mobile network-interruption tests remain necessary before production multiplayer sign-off.
