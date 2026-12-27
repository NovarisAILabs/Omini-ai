# Stage 3 — Complete 3D Engine

## Implemented systems
- NPC decision layer: deterministic state machine for idle, patrol, investigate, chase, attack, flee and interaction. It emits intent; Yuka remains the steering/movement system.
- Rendering policy: device quality budgets, distance-based LOD plans and compatible static-mesh instancing groups.
- Raycast acceleration: optional three-mesh-bvh installer and scene traversal helper; it does not alter global raycasting until explicitly installed.
- Asset provenance: normalized source, creator, licence, attribution, retrieval timestamp, hash, modification history and explicit commercial/redistribution permissions. Unknown permissions are not publishable.
- Existing Rapier physics, Yuka steering, Three.js rendering, asset import pipeline and Blender worker are retained.

## Runtime policy
Quality tiers are performance profiles, not project limits. Projects may override them through runtime settings. LOD and instancing are opt-in decisions made by the runtime based on asset compatibility; animated or incompatible meshes are not grouped. BVH is installed explicitly so editor tools can opt in without silently changing every raycast.

## Asset publication policy
Every imported asset intended for distribution should carry provenance. An unknown licence or unknown usage permission blocks the publishable flag. Non-commercial and no-derivatives restrictions are checked against declared use/modifications. This is metadata validation, not legal advice; source licence text remains authoritative.

## Remaining integration work
These modules are tested independently. Wiring the NPC state machine into each world NPC, applying LOD/instancing to live scene assets, enabling BVH on editor selection raycasts, and connecting the asset provenance record to every provider import are follow-on integration tasks. Stage 3 should not be marked complete until these runtime paths are wired and browser/device validation is recorded.
