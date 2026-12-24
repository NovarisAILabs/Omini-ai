# Automatic Asset Intelligence

Omini-ai owns technical setup for imported assets. World prompts describe the desired world and its content; they should not need to instruct the engine to add physics, collision, animation or interaction one object at a time.

## Current import-time behaviour

The world viewport classifies imported GLB assets from their names, provider category and tags. It assigns a conservative runtime profile for vehicles, characters, animals, buildings, trees, doors, rocks, generic props and unknown assets. The descriptor records intended body type, collider shape, mass, friction, restitution, gravity behaviour, interaction type and behaviour systems.

The importer also measures model bounds and stores collider center/half-extents with the descriptor. These are engine-owned defaults, not user prompt requirements. Existing GLB animation clips are inspected; an appropriate idle/locomotion clip is selected by name and played through a Three.js AnimationMixer when available. Missing clips do not prevent import.

## Important implementation boundary

The viewport now creates live Rapier rigid bodies and box-proxy colliders from the measured imported-model bounds. Fixed and kinematic bodies provide environment collision; dynamic bodies are stepped continuously and their transforms are synchronized back to the rendered model. The player character controller uses these colliders to slide and stop against imported objects. Complex meshes intentionally use measured box proxies for predictable performance; full triangle-mesh collision, terrain-conforming collision, wheel controllers, door hinges, wind deformation and autonomous animal behaviours remain future work. No missing rig, wheel or animation is fabricated.

## Design rule

Keep these decisions inside Omini-ai's asset/runtime pipeline. The user prompt describes the experience; the engine discovers assets, analyses them, chooses sensible defaults, reports unsupported capabilities and uses safe fallbacks.
