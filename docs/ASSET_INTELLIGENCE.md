# Automatic Asset Intelligence

Omini-ai owns technical setup for imported assets. World prompts describe the desired world and its content; they should not need to instruct the engine to add physics, collision, animation or interaction one object at a time.

## Current import-time behaviour

The world viewport classifies imported GLB assets from their names, provider category and tags. It assigns a conservative runtime profile for vehicles, characters, animals, buildings, trees, doors, rocks, generic props and unknown assets. The descriptor records intended body type, collider shape, mass, friction, restitution, gravity behaviour, interaction type and behaviour systems.

The importer also measures model bounds and stores collider center/half-extents with the descriptor. These are engine-owned defaults, not user prompt requirements. Existing GLB animation clips are inspected; an appropriate idle/locomotion clip is selected by name and played through a Three.js AnimationMixer when available. Missing clips do not prevent import.

## Important implementation boundary

The viewport now creates live Rapier rigid bodies and box-proxy colliders from the measured imported-model bounds. Fixed and kinematic bodies provide environment collision; dynamic bodies are stepped continuously and their transforms are synchronized back to the rendered model. The player character controller uses these colliders to slide and stop against imported objects. Complex meshes intentionally use measured box proxies for predictable performance; full triangle-mesh collision, terrain-conforming collision, wheel controllers, door hinges, wind deformation and autonomous animal behaviours remain future work. No missing rig, wheel or animation is fabricated.

## Design rule

Keep these decisions inside Omini-ai's asset/runtime pipeline. The user prompt describes the experience; the engine discovers assets, analyses them, chooses sensible defaults, reports unsupported capabilities and uses safe fallbacks.


## Universal seven-stage asset runtime

Imported models now pass through one reusable pipeline rather than requiring a hand-written feature for every asset category:

1. **Understand:** inspect model nodes, mesh/vertex counts, bounds, skinning/bones, metadata and animation names.
2. **Infer capabilities:** combine semantic clues with structural evidence and confidence scores. Unsupported capabilities are not asserted.
3. **Plan behaviours:** map inferred capabilities to reusable runtime adapter plans.
4. **Plan physics:** derive conservative collider dimensions and physical properties from the model and its inferred profile, with a fixed-body fallback when evidence is insufficient.
5. **Adapt runtime:** expose a pluggable adapter registry with initialize/update/dispose lifecycle hooks so engine systems can be added without adding asset-specific branches.
6. **Validate:** check physics values, geometry bounds, capability availability and missing adapter implementations; attach validation results to imported asset runtime metadata.
7. **Orchestrate:** expose `analyzeImportedAssetRuntime` as the single entry point used by the world viewport for every imported model.

The pipeline is intentionally evidence-driven. A vehicle label alone does not enable vehicle control without wheel evidence; a character label does not prove a skeletal rig exists. The adapter registry is an extension point: a plan marked ready means the asset has the required evidence, not that every adapter implementation is already installed.

Run focused checks with `npm run test:asset-runtime`. The full engine validation workflow also runs TypeScript and production build checks.


## Runtime adapter activation

The world viewport now registers concrete adapters for imported structures and imported library models through the same registry:

- **Physics body:** registers the inferred collider with the existing Rapier world and removes it when the asset leaves the scene.
- **Animation player:** selects an available imported clip and advances its Three.js animation mixer in the shared runtime update loop.
- **Character navigation:** connects structurally verified rigged character/animal assets to the existing Yuka navigation system.
- **Generic interaction:** exposes inferred interaction metadata on the imported object for world interaction systems.
- **Foliage motion:** applies a small bounded sway to imported foliage assets.

Vehicle wheel control and door hinge simulation remain unavailable adapters. Their evidence is retained, but the registry does not claim those controllers are operational. The validator reports those missing implementations when the asset has enough evidence to request them.

Imported structure models and library models now share the same runtime session lifecycle: initialize, update, dispose. Physics and animation sessions are cleaned up when assets are removed or the viewport is disposed.


## Vehicle and hinged-object runtime adapters

Verified imported vehicle assets with named wheel nodes now receive an arcade driving adapter. Runtime input is supplied through `object.userData.ominiVehicleInput` as normalized `throttle` and `steering` values; the Rapier adapter applies bounded drive and yaw impulses to the dynamic body and animates wheel nodes. This is a lightweight rigid-body driving foundation, not a full suspension/wheel-contact vehicle simulation.

Imported meshes named as door, gate, hatch, or leaf can receive a generic hinge adapter when the intelligence pass also confirms the required hinge-candidate evidence. The adapter creates a pivot from the mesh bounds, preserves the imported mesh transform, and responds to `object.userData.ominiInteraction.requestedOpen`. This provides open/close motion for simple single-leaf assets; multi-part doors, authored hinge axes, locks, and interactive UI controls still require richer asset metadata and interaction wiring.

Both adapters are registered through the universal runtime registry and clean up their runtime state on asset disposal. Vehicle input is intentionally neutral by default, and no driving or door action is triggered automatically.
