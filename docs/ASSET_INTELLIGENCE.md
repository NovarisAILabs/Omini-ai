# Automatic Asset Intelligence

Omini-ai owns technical setup for imported assets. World prompts describe the desired world and its content; they should not need to instruct the engine to add physics, collision, animation or interaction one object at a time.

## Current import-time behaviour

The world viewport classifies imported GLB assets from their names, provider category and tags. It assigns a conservative runtime profile for vehicles, characters, animals, buildings, trees, doors, rocks, generic props and unknown assets. The descriptor records intended body type, collider shape, mass, friction, restitution, gravity behaviour, interaction type and behaviour systems.

The importer also measures model bounds and stores collider center/half-extents with the descriptor. These are engine-owned defaults, not user prompt requirements. Existing GLB animation clips are inspected; an appropriate idle/locomotion clip is selected by name and played through a Three.js AnimationMixer when available. Missing clips do not prevent import.

## Important implementation boundary

The current viewport attaches physics/collider descriptors and measured bounds to the imported model. It does **not yet create live Rapier rigid bodies or guarantee runtime collision response for imported GLBs**. Those descriptors are the input contract for the next shared world-physics integration. Likewise, wheel controllers, door hinges, wind deformation and autonomous animal behaviours are identified as behaviour requirements but are not yet fully simulated. No missing rig, wheel or animation is fabricated.

## Design rule

Keep these decisions inside Omini-ai's asset/runtime pipeline. The user prompt describes the experience; the engine discovers assets, analyses them, chooses sensible defaults, reports unsupported capabilities and uses safe fallbacks.
