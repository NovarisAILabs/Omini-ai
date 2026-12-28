# Omini Stages 1–9 Integration Audit

Date: 2026-12-28
Branch: `stage-9/full-editor`

This audit records what the current staged branches and source contracts establish. It is not a claim that all stages have been merged into `main`, nor a substitute for end-to-end browser/device QA.

## Current delivery map

| Stage | Verified implementation area | Remaining integration boundary |
|---|---|---|
| 1 — Foundation | Architecture, integration policy, portable project/runtime boundaries | PR #2 remains open; reconcile and merge the staged dependency chain before mainline release. |
| 2 — Runtime adapters | Engine-neutral contracts and capability-aware registry | Expand real adapter conformance tests as additional runtimes are added. |
| 3 — Engine foundation | Three.js runtime lifecycle, viewport integration, BVH acceleration, optimization and NPC state-machine groundwork | The AI Workshop/task-graph specialist orchestration is still outstanding; do not call it delivered. |
| 4 — World/assets | Deterministic world assembly, environment placement, asset resolution and persistence | Full world authoring/persistence and live provider QA remain. |
| 5 — Gameplay/NPC | Quest/objective state, interaction resolution, scheduled NPC decisions and bounded memory | Genre-specific gameplay modules and deeper animation/behavior authoring remain extensible work. |
| 6 — Console/controllers | Shared keyboard/gamepad mapping and touch actions | Physical controller and touch-device QA remains. |
| 7 — Playable preview | Versioned local blueprint save/load and quality profiles | Save currently stores the game blueprint; world-builder state and asset binaries remain in separate storage paths. |
| 8 — Online | Not yet delivered | Rooms, synchronization, reconnect and authoritative online services remain outstanding. |
| 9 — Full editor | Hierarchy, inspector, imported-model browser, validated edits and bounded undo/redo | Viewport transform gizmos, terrain editing, animation timeline, visual scripting and integrated debugging remain. |

## Cross-stage contracts to preserve

1. The project model remains engine-neutral. Runtime-specific data belongs in namespaced extensions; editor operations should modify project data, not reach into renderer internals.
2. A project session owns one active runtime. Optional capabilities should remain lazy and should not force every project to load every subsystem.
3. AI generation and agent planning stay outside render/frame loops. Generated results should be validated, represented as typed project changes, then applied through the project/editor model.
4. Saved projects must remain locally previewable without AI or online services. Online support in Stage 8 must remain optional and must not become a hard dependency for offline preview.
5. Input remains normalized across keyboard, mouse, touch and gamepad. The editor should not fork gameplay input handling.
6. Imported binary assets remain in the existing asset store; project metadata should refer to stable asset identities rather than embedding large binary payloads in the blueprint.
7. The editor uses the same blueprint and runtime session as preview. Avoid a second scene graph with independent ownership.

## Open-source reuse decisions

| Project | Potential contribution | Decision |
|---|---|---|
| Three.js | Existing rendering/runtime base | Keep; avoid renderer replacement. |
| Theatre.js | Animation sequencing and visual timeline candidate | Evaluate later. Core is Apache-2.0; Studio is AGPL-3.0, so distribution and deployment obligations need review before bundling Studio. |
| Threed Studio | Editor layout/workflow reference | Reference only until its exact licence and code provenance are verified; do not copy code blindly. |
| React Three Fiber / Drei | Declarative React scene authoring and helpers | Not introduced into the current imperative Three.js viewport; avoid parallel scene ownership. |
| Yuka | NPC steering/navigation | Retain existing integration; do not duplicate navigation. |
| Rapier | Physics | Retain existing integration; do not add a second physics world. |
| three-mesh-bvh | Accelerated mesh queries/raycasting | Retain existing integration. |
| Blender | Offline asset preparation and worker pipeline | Retain as an optional preparation tool; do not imply automatic rigging/retopology that the worker does not provide. |
| Poly Haven | CC0 environment/model assets | Retain bounded resolver and verify asset metadata/rights before import. |

## Priority follow-ups

- Finish Stage 8 with an opt-in transport and room abstraction, bounded message schemas, reconnect state and offline-first tests.
- Complete the Stage 3 AI Workshop as a separate capability: task graph, specialist execution, typed changes, conflict resolution and build/repair loop.
- Extend the editor model to world structures/NPCs and persistent terrain settings without coupling it to Three.js.
- Add viewport selection and transform gizmos through an adapter-facing interaction contract.
- Add animation timeline only after choosing a licence-compatible integration path.
- Add browser integration tests and manual mobile/controller/GPU QA before calling the editor production-ready.

## Validation and release caveats

- PRs for Stages 1–7 are still staged dependencies and are not equivalent to a tested, merged mainline release.
- Stage 9 PR #9 is based on Stage 7 because Stage 8 is intentionally still pending; the branch does not claim online capabilities.
- CI results for the Stage 9 branch must be read from its GitHub Actions run. A queued or running workflow is not a pass.
- No physical-device QA is claimed by this audit.
