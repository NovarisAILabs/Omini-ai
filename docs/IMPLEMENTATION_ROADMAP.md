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
## Stage 6 delivery details

The console is an optional in-game overlay. Touch buttons feed the same player action path as keyboard controls, and standard gamepad input is normalized with a deadzone and polled in the simulation tick. Hardware/browser QA remains outstanding.

| 7 | Playable preview | Robust play/test lifecycle, save/reload, diagnostics, input handling and mobile/desktop quality behaviour. |
| 8 | Online capabilities | Optional rooms, synchronization, reconnection and server-authoritative features; local/offline preview must remain available. |
| 9 | Full editor | Modular scene hierarchy, inspector, asset browser, terrain, animation, visual scripting and debugging over the same project model. |
| 10 | Export ecosystem | Portable builds and deployment/export targets with dependency and licence packaging. |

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
