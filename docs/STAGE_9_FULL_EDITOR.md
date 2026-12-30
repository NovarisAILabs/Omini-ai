# Stage 9 — Full Editor foundation

- Integrated the Stage 8 Colyseus browser client into the generated WorldViewport through an explicit opt-in Join online / Leave online control. Remote players are rendered in the existing scene and local movement is sent through the sequenced client adapter.
- Offline preview remains the default. The legacy `/ws` service is preserved; Colyseus requires its separate service to be deployed and reachable.
- Added scene hierarchy search, selected-object inspector, transform/color editing, imported GLB/glTF browser and direct import action.
- Added validated object duplication with a safe offset, stable unique IDs and player-spawn protection.
- Added bounded undo/redo for editor changes and deletion. All edits flow through the canonical GameBlueprint, not a second renderer-owned scene graph.
- Automated CI covers unit tests, Blender worker tests, TypeScript and production build. Browser, touch-device, controller, GPU and multi-device online QA still require real target environments.

## Deliberate follow-ups

Viewport drag gizmos, terrain authoring, animation timeline, visual scripting, integrated debugging, authenticated online membership, durable world snapshots and provisioned multi-instance infrastructure remain separate follow-ups. Theatre.js Studio has AGPL licensing implications and is not bundled.
