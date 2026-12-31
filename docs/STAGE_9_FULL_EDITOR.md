# Stage 9 — Full Editor

- Integrated the Stage 8 Colyseus browser client into the generated WorldViewport through an explicit opt-in Join online / Leave online control. Remote players are rendered in the existing scene and local movement is sent through the sequenced client adapter.
- Offline preview remains the default. The legacy `/ws` service is preserved; Colyseus requires its separate service to be deployed and reachable.
- Added scene hierarchy search, selected-object inspector, transform/color editing, imported GLB/glTF browser and direct import action.
- Added validated object duplication with a safe offset, stable unique IDs and player-spawn protection.
- Added bounded undo/redo for editor changes and deletion. All edits flow through the canonical GameBlueprint, not a second renderer-owned scene graph.
- Added direct Move / Rotate / Scale viewport gizmos for selected non-player entities. Gizmo changes are written back into the blueprint and editor history.
- Added persistent 33×33 terrain sculpting with Raise / Lower / Smooth brushes, adjustable radius and strength, pointer capture, and one undo step per drag.
- Added a project-persisted transform animation timeline for non-player entities. Keyframes capture position, XYZ rotation and scale; the 10-second editor playhead supports scrubbing, playback, pause, keyframe replacement and deletion. Linear interpolation is applied in the live Three.js scene.
- Animation tracks are validated during preview-project save/load. Engine tests cover interpolation, pre-roll/base pose, keyframe replacement/removal and invalid track data. The timeline currently does not provide character rigging, animation clips or player-character keyframing.
- Playback state updates are throttled to 30 Hz for lower-power devices.
- Automated CI covers unit tests, Blender worker tests, TypeScript and production build. Browser, touch-device, controller, GPU and multi-device online QA still require real target environments.

## Deliberate follow-ups

Visual scripting, integrated debugging, broader character/rig animation, authenticated online membership, durable world snapshots and provisioned multi-instance infrastructure remain separate follow-ups. Theatre.js Studio has AGPL licensing implications and is not bundled.
