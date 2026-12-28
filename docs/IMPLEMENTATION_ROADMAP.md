# Omini implementation roadmap

This roadmap preserves the agreed ten-stage product sequence. Technical engine work may be delivered as prerequisites inside a stage without changing the product-stage order.

| Stage | Scope | Status |
|---|---|---|
| 1 | Foundation audit and architecture | Implemented on stage-1/foundation-architecture; PR #2 remains open. |
| 2 | Runtime adapter foundation | Contracts and registry implemented on stage-2/runtime-adapter-foundation; PR #3 remains open. |
| 3 | AI Workshop and agent orchestration | Existing AI helpers and agency catalogue are groundwork only. A real task graph, specialist execution, typed project changes, conflict resolution and build/repair loop remain to be completed. |
| 4 | World and asset generation | Implemented on stage-4/world-asset-generation; PR #5 open. Includes deterministic world assembly, biome environments, trails, asset matching and bounded Poly Haven auto-import. |
| 5 | Gameplay and NPC intelligence | Implemented on stage-5/gameplay-npc-intelligence; quest/objective state, declarative interaction resolution, scheduled NPC decisions and bounded memory. PR #6 pending. |
| 6 | Omini Console and controllers | Implemented on stage-6/omini-console-controllers; optional HUD toggle, touch controls, keyboard/mouse and standard gamepad input. PR #7 pending. |
| 7 | Playable preview | Implemented on stage-7/playable-preview; versioned local save/reload, validated project restore, device quality profiles and regression coverage. PR #8 pending. |
| 8 | Online capabilities | Implemented foundation on stage-8/online-capabilities: bounded room registry, server-validated movement, sequence/rate checks, reconnect grace and room revisions. In-memory only; durable/distributed state and live multi-device QA remain. PR pending. |
| 9 | Full editor | Modular scene hierarchy, inspector, asset browser, terrain, animation, visual scripting and debugging over the same project model. |
| 10 | Export ecosystem | Portable builds and deployment/export targets with dependency and licence packaging. |

## Stage 6 delivery details

The console is an optional in-game overlay. Touch buttons feed the same player action path as keyboard controls, and standard gamepad input is normalized with a deadzone and polled in the simulation tick. Hardware/browser QA remains outstanding.

## Engine foundation already delivered

The Stage 3 engine work added NPC state-machine integration, BVH raycasting, adaptive rendering, instancing/LOD primitives and the Three.js runtime adapter lifecycle across both viewports. It is foundational work for later gameplay and preview; it does not mean the full AI Workshop or gameplay-authoring stages are finished.

## Project constraints

- Reuse mature open-source tools and existing Omini systems; avoid rebuilding commodity engine features.
- Keep the platform genre-, provider-, device- and workflow-independent.
- One active runtime per project session; capabilities remain opt-in.
- Keep AI generation outside the frame loop and make saved projects playable without AI/cloud availability.
- Preview-first; the full editor is a later stage.
- Omini Console/HUD is adaptive and optional.
- Support keyboard, mouse, touch and gamepad/controller input.
- Keep dedicated security hardening as its own later milestone, while preserving safe defaults now.
- Complete and verify each stage before advancing; do not claim physical-device QA without an actual device run.


## Stage 7 delivery details

- Added a versioned preview-save envelope with strict blueprint validation, duplicate-ID rejection and safe parse errors.
- Added local-device Save and Load controls. Loading restores the saved blueprint, rebuilds the generated-asset log and resets the viewport into edit/orbit mode; it does not overwrite the imported GLB asset store.
- Added compact, balanced and high device quality profiles. The existing StudioViewport render-budget path continues to choose pixel ratio and post-processing based on software/WebGL capability; the new profile helper is covered independently for device constraints.
- Corrected a floating-point precision assertion in the Stage 6 controller merge test so CI checks the intended numeric tolerance rather than binary floating-point representation.
- Browser storage is device-local and browser-specific. Cloud sync and cross-device project transfer are not part of this stage.
- Actual browser, touch-device, controller and GPU performance QA still require hands-on testing.


## Stage 8 delivery details

- Reused the existing WebSocket transport and added a transport-independent room registry.
- Room capacity is bounded; player identities and movement payloads are validated, movement is sequenced and rate-limited, and position/rotation values are clamped.
- Disconnected players have a bounded reconnect window and can resume while the server process retains their room.
- Room snapshots expose a monotonic revision. Local preview remains usable without joining a room.
- In-memory state is not durable or shared across server instances. A database/pub-sub adapter and authenticated membership are still required for production scale.

- Room recovery state is atomically stored at `OMINI_ONLINE_STATE_PATH` (default `data/online-rooms.json`) and restored at startup; disconnected members resume only within their remaining grace period.
- The JSON store is durable on a persistent single-host volume, not a multi-instance shared database.
