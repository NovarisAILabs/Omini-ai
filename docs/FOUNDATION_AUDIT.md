# Omini Foundation Audit — Stage 1

Audit target: `feat/omni-engine-completion` at the Stage 1 planning baseline. The default `main` branch is intentionally unchanged.

## Repository and branch findings

- Repository: `NovarisAILabs/Omini-ai`.
- Default branch: `main`.
- The existing `feat/omni-engine-completion` branch is 203 commits ahead of `main` and contains substantial work. It is the source baseline for this architecture branch; it must not be discarded or recreated.
- `feat/yuka-npc-navigation` exists separately and has an open pull request. Its work should be reviewed for overlap before any merge.
- The completion branch has an engine-validation workflow definition, but the queried commit status endpoint returned no status checks. This audit therefore does not claim that tests or a production build have passed.

## Existing capabilities verified in source

| Area | Existing implementation | Audit finding |
|---|---|---|
| Frontend | React 19 + Vite + TypeScript | Existing studio UI is reusable. |
| Current 3D scene/runtime | Three.js, including studio/world viewports | This is the actual current renderer. There is no verified PlayCanvas runtime integration in this branch. |
| Physics | Rapier 3D compatibility package and `StudioPhysicsWorld` | Reuse the existing physics foundation; do not add a second physics engine by default. |
| NPC steering | Yuka `EntityManager`, seek/arrive/wander/flee/obstacle avoidance | Reuse as an optional NPC movement capability. It is not a complete NPC intelligence or quest system. |
| Asset import | Local GLB/GLTF plus Poly Haven model resolver/import flow | Keep the provider boundary and import metadata. |
| Asset discovery | Poly Haven integrated; Sketchfab/Freesound require configuration; Kenney, Quaternius, ambientCG, Poly Pizza and OpenGameArt are catalogue-only | UI/catalogue presence must not be described as a live importer. |
| Asset intelligence | Classification, inferred capabilities, runtime adapter registry and validation | Strong reusable foundation; readiness must continue to distinguish inferred capability from implemented behaviour. |
| Asset storage | IndexedDB stores GLB data in the current browser profile | This is local device storage, not cloud project sync or a portable project archive. |
| Audio | Existing `audioEngine.ts` | Reuse and extend behind a common audio interface. |
| AI | Gemini primary with Groq fallback in server-side interaction helper | Keep AI provider choice behind an interface; do not make the runtime depend on either provider. |
| AI specialist catalogue | Agency roster metadata index | Third-party notices describe 302 profile files across 19 divisions. This is a metadata catalogue, not proof that all upstream agent workflows are installed or executable. |
| Project validation | Generated file normalization, path checks, local import checks and credential-pattern scan | Useful baseline, but the current 12-file and 100,000-character limits are fixed policy choices, not universal engine limits. Revisit as configurable resource profiles. |
| Preview/export | Existing studio preview and standalone-game export path | Preserve while we make project data portable and runtime adapters replaceable. |
| Blender | Optional separate worker for GLB processing | Keep opt-in and external to the browser runtime. |

## Important constraints discovered

1. **The current app is not a blank engine shell.** It is a React/Three.js studio with existing world, asset, physics, NPC, audio and AI functionality.
2. **The current domain model is narrow.** Types include a fixed biome set, asset categories and game-specific structures. These should become extensible project data and capability registrations rather than being copied into every new game type.
3. **The default experience is cyberpunk-oriented.** The default blueprint and UI examples are useful fixtures, but must not become assumptions that all Omini projects are shooters, cyberpunk worlds or even 3D games.
4. **The current asset store is browser-local.** Portable project packages, cloud sync and collaboration are not established by the existing IndexedDB asset store.
5. **A specialist roster is not an agent runtime.** Omini should select and orchestrate roles through its own task contract; it should not blindly execute arbitrary copied agent prompts or scripts.
6. **Runtime coupling exists.** Current physics, navigation and viewport code directly uses Three.js objects. Introduce an adapter boundary gradually; do not attempt a risky wholesale renderer rewrite during Stage 1.
7. **Test evidence is incomplete.** Test files and a CI workflow exist on the completion branch, but this audit has not run those tests. Obtain actual CI results before declaring the branch validated.

## Stage 1 reuse decisions

- Preserve the completion branch as the starting point.
- Preserve Three.js as the current production renderer until a measured PlayCanvas comparison proves that switching is worth the migration cost.
- Preserve Rapier as the current physics implementation and Yuka as an optional NPC steering implementation.
- Preserve the asset provider registry and normalized asset metadata model.
- Make project format, runtime adapter interfaces, capability registry and provider adapters explicit architecture boundaries.
- Keep Blender and other heavyweight authoring tools outside the interactive browser runtime.
- Do not add Babylon.js, PlayCanvas and Godot simultaneously. Evaluate one alternative at a time through small compatibility spikes.
- Do not delete existing features or merge the open Yuka PR as part of this audit.

## Stage 1 exit criteria

- [x] Existing branches and source structure inspected.
- [x] Reusable systems and known constraints recorded.
- [x] Current renderer and physics choices distinguished from future candidates.
- [x] Architecture and integration rules documented.
- [ ] CI/test/build results independently verified.
- [ ] Stage 2 runtime adapter implementation started.

Stage 1 is an architecture and audit baseline, not a claim that the entire engine is complete.
