# Stage 8 — Online Capabilities

## Delivered foundation

- Added a transport-independent online room registry with bounded room/player capacity.
- Added strict room/player identity validation, normalized player display metadata and bounded position/rotation state.
- Added monotonic movement sequencing and server-side movement rate limiting.
- Added reconnect grace windows; a disconnected player can resume the same room identity before expiry, including continuity of the server-side movement sequence.
- Added room revisions and synchronized snapshots for clients.
- Integrated the registry with the existing WebSocket room join, movement and disconnect lifecycle.
- Extended the HTTP room-state snapshot with a revision number.
- Added capped exponential reconnect-delay helper for transport clients.
- Added atomic, single-host JSON persistence with a 2 MB state limit and startup restoration of reconnectable room state.
- Connected persistence to join, movement and disconnect events with coalesced writes to avoid writing to disk for every high-frequency movement packet.
- Added regression tests for room joins, capacity, malformed identities, movement validation, stale sequence rejection, rate limiting, reconnect and expiry, restart recovery, and persistence size limits.
- Local preview remains independent of the online room registry.

## Existing online transport retained

The existing WebSocket endpoint remains the transport for player presence, movement, props, world events and WebRTC signaling. The new registry adds bounded room lifecycle and authoritative movement validation without introducing a second networking dependency.

## Deployment boundary

The JSON store is durable on a persistent single-host volume. Configure `OMINI_ONLINE_STATE_PATH` to select its file location. It is not a distributed database: multiple server instances do not share room state or publish events to one another. Shared PostgreSQL/Redis storage and pub/sub, authenticated room membership, production abuse controls and cross-instance failover remain deployment work.

## Validation boundary

GitHub Actions validates the unit tests, Blender worker tests, TypeScript type-check and production build. Real multi-browser and mobile network-interruption tests remain necessary before production multiplayer sign-off.
