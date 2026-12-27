# Stage 3 — Complete 3D Engine

## Implemented and connected
- **NPC intelligence:** deterministic decision state machine for patrol, investigate, chase, attack, flee and interaction is connected to the existing Yuka navigation system used by Studio and World previews. Yuka continues to own steering; Omini owns intent.
- **Raycast acceleration:** the three-mesh-bvh implementation is installed once and BVH trees are built for imported GLB models in both viewports.
- **Adaptive rendering:** Studio and World viewports now select low/high device budgets, including pixel-ratio and shadow policy; Studio post-processing follows the selected budget.
- **Asset provenance:** normalized Poly Haven imports now carry source, SPDX licence, licence URL, creator/attribution, retrieval time, checksum and use permissions. Validation blocks publication when permissions are unknown or incompatible.
- **Runtime boundary:** the Studio preview is registered and resolved through the engine-neutral runtime registry. Its session owns load/start/pause/resume/resize/diagnostics/dispose lifecycle, including page visibility pause/resume.
- **Optimization primitives:** tested quality profiles, distance-based LOD plans and compatibility-safe static instancing grouping are available to runtime systems.
- Existing Rapier physics, Yuka steering, Three.js rendering, asset import pipeline and Blender worker remain in place.

## Still required before Stage 3 can be called complete
1. Apply LOD plans to actual imported/procedural scene assets when matching lower-detail variants exist.
2. Convert repeated compatible static meshes into live InstancedMesh batches in the scene (the grouping planner is implemented, but automatic scene compaction is not).
3. Route WorldViewport lifecycle through the runtime adapter as well; StudioViewport is the first integrated viewport.
4. Complete browser physics regression tests and device-profile validation on mobile and desktop.
5. Record before/after frame-time and memory measurements for representative scenes.
6. Verify the full CI workflow (unit tests, Blender worker tests, type-check and production build) on this Stage 3 branch.

## Deliberate constraints
- No new renderer or physics engine is added. Three.js, Rapier and Yuka remain the active stack.
- Low/balanced/high/ultra budgets are device profiles, not project limits or genre restrictions.
- BVH is used for imported GLB geometry; it does not silently change every geometry or custom raycast path.
- LOD requires real authored lower-detail variants; the engine must not pretend that duplicating a high-detail mesh is an optimization.
- Instancing excludes animated, skinned or incompatible geometry/material combinations.
- Licence metadata validation is a publication gate, not a replacement for the original source licence terms.
