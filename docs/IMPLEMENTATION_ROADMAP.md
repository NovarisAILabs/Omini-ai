# Omini implementation roadmap

This roadmap preserves the agreed ten-stage product sequence. Technical engine work may be delivered as prerequisites inside a stage without changing the product-stage order.

| Stage | Scope | Status |
|---|---|---|
| 1 | Foundation audit and architecture | Implemented on stage-1/foundation-architecture; PR #2 remains open. |
| 2 | Runtime adapter foundation | Contracts and registry implemented on stage-2/runtime-adapter-foundation; PR #3 remains open. |
| 3 | AI Workshop and agent orchestration | Expanded implementation on stage-3/ai-workshop-orchestration: dependency-aware specialist task graph, bounded parallel execution and deadlines, browser/panel cancellation propagation through specialist tasks and the isolated Docker process, immutable shared plan context, strict graph/path validation, deterministic artifact conflict reporting, durable local specialist memory, and an opt-in network-isolated Docker build runner. PR #12 remains open; sandbox image/cache configuration, Gemini request cancellation at the provider transport, Skills Hub prompt-text licensing confirmation, and multi-instance shared memory remain deployment work. |
| 4 | World and asset generation | Implemented on stage-4/world-asset-generation; PR #5 open. Includes deterministic world assembly, biome environments, trails, asset matching and bounded Poly Haven auto-import. |
| 5 | Gameplay and NPC intelligence | Implemented on stage-5/gameplay-npc-intelligence; quest/objective state, declarative interaction resolution, scheduled NPC decisions and bounded memory. PR #6 pending. |
| 6 | Omini Console and controllers | Implemented on stage-6/omini-console-controllers; optional HUD toggle, touch controls, keyboard/mouse and standard gamepad input. PR #7 pending. |
| 7 | Playable preview | Implemented on stage-7/playable-preview; versioned local save/reload, validated project restore, device quality profiles and regression coverage. PR #8 pending. |
| 8 | Online capabilities | Optional rooms, synchronization, reconnection and server-authoritative features; local/offline preview must remain available. |
| 9 | Full editor | First functional editor foundation delivered on stage-9/full-editor; PR #9 open. Transform gizmos, terrain authoring, animation timeline, visual scripting and integrated debugging remain. |
| 10 | Export ecosystem | Portable .omini.json project package with integrity checks and external asset references, plus standalone HTML export. PR #10 open; full binary asset bundling and native platform builds remain. |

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


## Stage 9 — Full Editor foundation

- Added a live scene hierarchy, selected-object inspector and imported-model asset browser over the existing GameBlueprint.
- Object editing supports names, base/emissive colors, position, scale and Y rotation; updates feed the existing Three.js viewport through the canonical blueprint state.
- Added bounded undo/redo snapshots for inspector edits and deletion; the player spawn is protected from deletion.
- Added validation for object identity, names, colors, finite positions/rotation and positive scale values.
- Added regression tests for patch validation, protected deletion and undo/redo.
- Open-source assessment: retain the existing direct Three.js runtime. Theatre.js is a candidate for an isolated animation-timeline integration after compatibility and AGPL studio licensing review; do not bundle its studio into a distributable build without a deliberate licence decision. Threed Studio is a workflow reference, not a dependency. React Three Fiber is not introduced because the current viewport is imperative Three.js rather than R3F.
- Stage 9 is a first usable editor foundation, not the entire promised editor: visual transform gizmos, terrain authoring, animation timeline, visual scripting and integrated runtime debugging remain follow-on work.
- Stage 8 online capabilities remains outstanding and is not implied complete by this branch.


## Stage 10 — Export ecosystem foundation

- Existing standalone HTML export remains available as a playable browser deliverable.
- Added a versioned `.omini.json` portable project package containing the canonical blueprint, asset reference manifest, runtime dependency declaration, licence/attribution metadata and an integrity checksum.
- Added package import with format/version, required metadata, duplicate asset identity and checksum validation; imported projects reset editor history and return to edit mode.
- Added Project Export and Import controls alongside the standalone Game export.
- The current package carries asset references, not model binaries. Imported GLB/glTF files still need to be supplied separately on another device; the UI reports this rather than pretending assets are embedded.
- Native desktop/mobile builds, one-click hosting, binary asset bundling, provider-specific deployment adapters and signed release artefacts remain future export targets.
- No new runtime dependency was introduced. The existing Three.js standalone export path is retained.


## Stage 3 — AI Workshop delivery details

- The existing Brain Builder now runs selected specialist roles as dependency-aware graph nodes rather than a bare Promise.all fan-out.
- Specialist nodes share the approved plan, run with a bounded concurrency of four, and expose succeeded/failed/skipped state in the UI.
- Build synthesis, static validation, one bounded repair pass and independent review remain explicit downstream phases.
- Added an engine-neutral proposal merger that deterministically selects a path-level winner and records conflicts for review.
- The upstream agency profiles remain pinned reference material; Omini does not claim that every catalogue entry is an independently hosted executable agent.
- The orchestration endpoint never executes generated source directly. The optional Docker runner is the only execution path and remains disabled until a trusted prebuilt offline sandbox image is configured.

- AI Workshop memory now persists locally through `OMINI_AGENT_MEMORY_PATH` and is reused by specialist role on matching project types.
- An optional isolated build runner is integrated into the Brain Builder response. It only reports a successful build when a configured prebuilt sandbox image actually completes the offline build.
- Specialist task graphs are capped at 64 nodes, with safe unique IDs, at most 32 unique dependencies per task, and bounded 1–120 second deadlines. Timed-out work is marked failed and downstream tasks are skipped.
- Specialist execution receives abort signals; profile downloads and Groq fallback requests are cancelled on timeout, and the orchestrator stops awaiting Gemini work after the deadline.
- Specialist context snapshots are deeply frozen. Artifact proposal paths normalize Windows separators before traversal checks and reject oversized or malformed proposals.
- Specialist memory writes recover after transient filesystem failures; per-role and total entry limits are clamped and covered by tests.
