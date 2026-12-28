# Stage 5 — Gameplay and NPC Intelligence

## Delivered foundation

- Event-driven quest/objective state with dependency-ordered objectives, progress counts, target/tag filters, completion timestamps and duplicate-event protection.
- Declarative interaction resolver with actor/target tags, faction permissions, range checks, enabled-state checks and stable priority ordering. It returns an action decision; the host owns side effects and authorization.
- Scheduled NPC cognition with bounded decision cadence, perception inputs, priority-based intents (flee, interact, follow, investigate, patrol), preferred-actor targeting and bounded deduplicated memory.
- Deterministic and engine-neutral. No renderer dependency, vendor lock-in or AI call in the render loop.

## Integration boundary

Existing Yuka navigation and Rapier physics remain responsible for movement/navigation and physical simulation. This stage produces gameplay state and high-level NPC intent; it does not replace those systems or claim a complete animation/combat stack. AI providers may later enrich authored dialogue or plans, but runtime decisions remain usable without network access.

## Validation

The gameplay systems tests cover quest dependency progression, idempotent event delivery, bounded counters, invalid definitions, interaction constraints and deterministic NPC scheduling/memory.

Browser playthroughs, mobile/desktop performance and multiplayer authority are not claimed by this code-level stage.
