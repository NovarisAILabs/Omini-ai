# Stage 3 — Complete 3D Engine

## Implemented and connected
- **NPC intelligence:** deterministic decision state machine for patrol, investigate, chase, attack, flee and interaction is connected to the existing Yuka navigation system used by Studio and World previews. Yuka continues to own steering; Omini owns intent.
- **Raycast acceleration:** the three-mesh-bvh implementation is installed once and BVH trees are built for imported GLB models in both viewports.
- **Adaptive rendering:** Studio and World viewports select low/high device budgets, including pixel-ratio and shadow policy; Studio post-processing follows the selected budget.
- **Live static instancing:** repeated compatible, non-skinned meshes in imported GLB assets are compacted into real THREE.InstancedMesh batches. Animated and morph-target meshes are excluded.
- **Authored LOD support:** the engine can build THREE.LOD objects from actual supplied variants and provides tested distance plans. It deliberately does not fake LOD by duplicating high-detail geometry.
- **Asset provenance:** normalized Poly Haven imports now carry source, SPDX licence, licence URL, creator/attribution, retrieval time, checksum and use permissions. Validation blocks publication when permissions are unknown or incompatible.
- **Runtime boundary:** both Studio and World previews are registered and resolved through the engine-neutral runtime registry. Their sessions own load/start/pause/resume/resize/diagnostics/dispose lifecycle, including page-visibility pause/resume.
- Existing Rapier physics, Yuka steering, Three.js rendering, asset import pipeline and Blender worker remain in place.

## Validation and remaining completion gates
- Unit tests cover NPC state transitions, device budgets, LOD plans, actual THREE.InstancedMesh compaction, authored THREE.LOD creation, asset provenance validation/conversion and runtime lifecycle.
- Existing Rapier physics regression tests remain in the suite.
- **GitHub Actions passed** on the Stage 3 branch: unit tests, Blender worker tests, TypeScript type-check and production build.
- Browser/device physics validation and before/after frame-time/memory measurements still need a real browser/device run.
- A PlayCanvas proof-of-concept remains a comparison exercise, not a requirement to replace Three.js or add another runtime prematurely.

## Deliberate constraints
- No new renderer or physics engine is added. Three.js, Rapier and Yuka remain the active stack.
- Low/balanced/high/ultra budgets are device profiles, not project limits or genre restrictions.
- BVH is applied to imported GLB geometry; it does not silently change every geometry or custom raycast path.
- LOD requires real authored lower-detail variants; no fake reduction is performed.
- Instancing excludes animated, skinned, morph-target or incompatible geometry/material combinations.
- Licence metadata validation is a publication gate, not a replacement for the original source licence terms.
