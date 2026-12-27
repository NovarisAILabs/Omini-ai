# Omini Runtime Adapter Foundation

## Purpose

Omini projects must not be permanently coupled to one rendering engine. The runtime adapter contract is the boundary between the portable Omini project model and a concrete engine implementation.

Stage 2 introduces the engine-neutral contracts and capability-based registry. It does not yet migrate the existing Three.js viewports or claim PlayCanvas support.

## Implemented contracts

- `OminiProjectManifest`: engine-neutral project metadata, target profiles, requested capabilities and namespaced extensions.
- `RuntimeCapabilityDescriptor`: versioned capability declarations with availability.
- `RuntimeAdapter`: adapter identity, supported targets, capabilities, availability and session factory.
- `RuntimeSession`: load/start/pause/resume/resize/settings/diagnostics/dispose lifecycle.
- `RuntimeHostServices`: asset resolution, normalized input subscription and diagnostic reporting.
- `RuntimeAdapterRegistry`: duplicate-safe registration, deterministic capability matching, target filtering, preferred adapter selection and unavailable-capability exclusion.

## Current runtime mapping

The existing app uses Three.js directly in `StudioViewport` and `WorldViewport`. Physics and imported asset runtime systems also use Three.js objects. Those working systems are retained.

The first adapter implementation should wrap the current Three.js scene lifecycle behind `RuntimeSession` without changing how the current studio behaves. The existing imported-asset adapter registry is a different, narrower abstraction: it manages per-asset features such as physics, animation and navigation. It is not the top-level engine runtime registry.

## Migration sequence

1. Register the existing Three.js preview path as the first concrete Omini runtime adapter.
2. Move viewport lifecycle ownership behind runtime session creation/disposal, keeping the current scene-building code intact.
3. Route project capability requirements through the registry before creating a session.
4. Add a small PlayCanvas proof-of-concept using the same project manifest and compare mobile performance, asset support, physics integration and build size.
5. Add another runtime only when a real target or feature requires it.

## Non-goals for this stage

- No PlayCanvas, Babylon.js or Godot dependency is added.
- No existing renderer or viewport is replaced.
- No new physics engine is installed.
- No project genre is hard-coded into the runtime contract.
- No multiplayer, cloud storage or full editor dependency is introduced.

## Validation

The registry tests cover target matching, required capabilities, preferred adapter selection, stable/experimental ordering, unavailable capability exclusion, duplicate registration and safe disposal. Full repository type-check/build/test results must be recorded separately; this documentation and contract layer does not itself prove the entire application builds.
