# Stage 4 — World & Asset Generation

## Goal
Turn a natural-language world request into a deterministic, assembled environment that uses real library assets where available and procedural geometry only as a reliable fallback. This stage is world generation, not the full editor or multiplayer layer.

## Implemented in this branch
- **World prompt entry point:** the app exposes a World & Environment Generator beside the existing game-generation workflow. It calls the existing world-specification endpoint and mounts the generated `WorldViewport` as the actual preview.
- **Deterministic assembly plan:** `createWorldAssemblyPlan` converts a world spec into terrain parameters, landmark placements, NPC ground positions, environment scatter, asset requests and validation diagnostics. The seed is derived from the prompt/title/biome, so the same spec rebuilds the same environment.
- **Terrain consistency:** terrain dimensions, tessellation, height sampling and landmark/NPC grounding use one assembly plan and the same height function.
- **Biome-aware environments:** forest/citadel, arctic, desert, volcanic and orbital profiles select different foliage forms; rocks and foliage are rendered with real `THREE.InstancedMesh` batches.
- **Landmark paths:** the assembly plan generates deterministic, terrain-following trails from the player entry point to generated landmarks; the preview renders them as lightweight tube meshes.
- **Placement safety:** environment scatter avoids the player spawn region, NPC locations, and landmark footprints. Placement counts and imported model sizes are bounded.
- **Real asset resolution:** the assembly plan first matches the user's local/imported asset library. Up to four unresolved landmarks per generated world can then be searched against the live Poly Haven model catalogue.
- **Licence-aware import:** auto-resolved models must be verified CC0-1.0 with modification, commercial-use and redistribution permission. Only GLB models are accepted.
- **Mobile-aware network budget:** each auto-imported model is capped at 18 MiB on desktop and 10 MiB on compact/mobile layouts; no arbitrary external URL is accepted, and requests use the app's same-origin Poly Haven adapter. Failed or unsuitable lookups retain the procedural landmark fallback.
- **Local persistence:** auto-imported GLBs are passed to the existing IndexedDB project asset store through the app callback, so they can be restored in the same browser profile/device.
- **Existing asset intelligence:** imported models continue through the universal asset analysis, runtime adapter, Rapier physics and animation pipeline.
- **Existing custom asset generation:** the existing AI asset-part generator remains available through Asset Studio and can be spawned into the world.

## Current provider truth
- Poly Haven is the only model provider in this branch with live catalogue search and direct GLB import.
- Sketchfab search is metadata/preview only when configured; it is not an automatic download provider.
- Kenney, Quaternius, ambientCG, Poly Pizza and OpenGameArt remain catalogue-only. The UI and orchestration must not describe them as live integrations.
- Poly Haven credit/attribution requirements remain visible in the product; asset provenance is retained.

## Validation
- Unit tests cover deterministic planning, biome profiles, safe scatter, asset matching/fallback, terrain sampling, bounded CC0 auto-resolution, licence rejection and real instanced environment meshes.
- CI also runs the existing Rapier, Yuka, asset-runtime and Blender worker tests, TypeScript type-check and production build.
- Actual provider availability, real downloaded model appearance and mobile GPU performance still require browser/device QA. The automated suite does not claim a physical-device benchmark.

## Deliberate boundaries
- The current Blender worker normalizes and packages GLB files. It does not claim automatic retopology, rigging, UV creation or guaranteed LOD generation.
- Procedural environment assets are biome-aware support geometry; they do not replace curated authored hero assets.
- AI creates the world specification and asset-part descriptions. It does not mutate Three.js objects or run inside the frame loop.
- Projects remain previewable when Poly Haven is unavailable; procedural fallback remains available.
- No new renderer, physics engine, paid asset API, or required cloud storage service is introduced.

## Next work
1. Add a provider-neutral asset adapter interface for additional sources only after their real download/licence workflows are verified.
2. Expand world composition to authored terrain layers, roads/paths, water bodies, settlements and points of interest with collision-aware routing.
3. Add scene-level asset streaming and project packaging/export of generated world dependencies.
4. Add browser automation and real mobile/desktop performance QA.
