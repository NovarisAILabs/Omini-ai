# Omini Engine Architecture

## Product principle

Omini is a general-purpose, AI-assisted creation platform. It must not be designed around one genre, one device, one AI provider, one renderer, one asset provider or one user workflow.

The first experience may be a simple playable preview, but the underlying project must remain extensible enough for different game genres, interaction styles, target devices and future runtimes.

## Architectural rules

1. **Own the platform, not every low-level technology.** Omini owns its project model, orchestration, capability system, workflows, preview experience and integrations. It reuses proven engines and specialist tools.
2. **One active runtime per project session.** Runtime adapters may target different engines, but a project session should not load multiple full engines by default.
3. **Capabilities are composable.** A project declares what it needs. A racing game can request vehicle physics and lap timing; an exploration game can request atmosphere and interaction; a 2D puzzle can omit 3D systems entirely.
4. **Optional integrations stay optional.** A missing provider, AI model, editor tool or multiplayer service must not prevent offline/local preview of an already generated project.
5. **Stable contracts before provider-specific code.** Engine and asset integrations implement Omini interfaces rather than leaking provider-specific data throughout the platform.
6. **Progressive complexity.** Preview-first now; editor, collaboration, advanced export and additional runtimes can be enabled later without rebuilding the project format.

## Logical layers

```text
Omini Platform (React UI, project management, preview shell)
        |
        v
Omini Project Model (versioned manifest, scenes, assets, systems, input)
        |
        +--------------------+
        |                    |
        v                    v
AI Workshop             Capability Registry
(planning and agents)   (what a project needs and what is available)
        |                    |
        +----------+---------+
                   |
                   v
          Build / Validation Pipeline
                   |
                   v
            Runtime Adapter API
                   |
          +--------+---------+
          |                  |
          v                  v
 Current Three.js       Future runtime
 adapter                adapters (evaluated)
          |
          +--> Rapier physics adapter
          +--> Yuka NPC steering adapter
          +--> Omini input / audio / UI systems
          |
          v
     Playable Preview
```

## Current implementation versus target

### Current baseline

- React + Vite + TypeScript application.
- Three.js scene rendering in the existing studio/world viewports.
- Rapier physics for character and imported-asset collision foundations.
- Yuka for NPC steering/navigation.
- Existing audio engine, asset providers, asset intelligence and preview/export code.
- Gemini/Groq server-side AI interaction helper.

### Target architecture

- Versioned, portable Omini project manifest independent of any one renderer.
- Runtime adapter interface with explicit lifecycle: create session, load project, update, pause/resume, resize, collect diagnostics and dispose.
- Capability registry describing supported systems and their requirements.
- Asset-provider adapters with normalized search, import, attribution and licence metadata.
- AI task contracts that produce validated project changes rather than direct uncontrolled edits to runtime state.
- Preview shell that consumes a project and selected runtime adapter.
- Later editor tools that edit the same project model used by preview and export.

## Project model direction

A project manifest should support, at minimum:

- `schemaVersion`, project ID, title, description and creation metadata.
- Genre as descriptive metadata, not a closed enum that blocks new genres.
- Target platforms and quality profiles.
- One or more scenes with stable IDs and entity/component references.
- Asset references with source, version, format, checksum, attribution and licence metadata.
- Systems/capabilities requested by the project.
- Input action maps that can map to keyboard, mouse, touch, gamepad or other controllers.
- UI/console specification that may be empty when the game does not need a HUD.
- Audio, physics, animation, navigation and multiplayer settings when applicable.
- Generation provenance and validation results.

The manifest should use additive, namespaced extension data so new capabilities can be introduced without breaking older projects. Runtime-specific data belongs in adapter-owned extension fields, not in the universal core schema.

## Capability registry

Each capability descriptor should declare:

- Stable capability ID and version.
- Human-readable purpose.
- Required and optional dependencies.
- Supported runtime adapters.
- Supported target profiles (browser, mobile, desktop, etc.).
- Resource estimate and fallback behaviour.
- Whether it is available, experimental, unavailable or requires an external service.

Examples: `rendering.3d`, `rendering.2d`, `physics.rigid-body`, `character.controller`, `vehicle.controller`, `npc.steering`, `world.terrain`, `world.weather`, `audio.spatial`, `ui.adaptive-console`, `input.gamepad`, `multiplayer.rooms`.

Capabilities are opt-in per project. Omini must not force a HUD, multiplayer, NPCs, physics or 3D into projects that do not request them.

## Runtime adapter contract

The first implementation should define a small TypeScript contract, not a universal abstraction for every possible engine feature. Start with:

- `id`, `version`, supported capabilities and supported target profiles.
- `createSession(project, host)`.
- Session methods: `load`, `start`, `pause`, `resume`, `resize`, `updateSettings`, `getDiagnostics`, `dispose`.
- Asset resolution and input delivery through host-provided services.
- Explicit capability negotiation before a project is loaded.

The current Three.js implementation should be wrapped incrementally. Do not rewrite every viewport or physics module at once.

## AI Workshop boundaries

The orchestrator should create a task graph from the user's request. Specialist agents may propose project changes through typed outputs:

- game design and mechanics;
- world and level design;
- characters and NPC behaviour;
- gameplay implementation;
- asset selection and import;
- audio and atmosphere;
- UI and adaptive console;
- testing and performance review.

Agents share the versioned project model and task results, not mutable renderer objects. The orchestrator resolves conflicts, validates changes and requests a build. The runtime does not call an AI model every frame.

AI providers are replaceable services. A generated project must remain playable when the AI service is offline.

## Preview and future editor

The preview shell loads a validated project, chooses a compatible runtime adapter, negotiates requested capabilities, and presents play/pause/restart plus relevant project controls.

The future editor must edit the same project model. Scene hierarchy, inspector, asset browser, terrain tools, animation tools, visual scripting, NPC authoring and debugging are editor modules—not separate incompatible project formats.

## Performance and portability principles

- Prefer lazy loading of optional capabilities.
- Avoid loading authoring tools in the player runtime.
- Use asset compression, LOD, streaming and device quality profiles.
- Provide reduced-quality/mobile profiles rather than assuming desktop hardware.
- Keep expensive generation and asset conversion outside the frame loop.
- Make local preview possible without cloud sync or multiplayer.
- Avoid mandatory billing-backed services in the core runtime.

## Decisions deliberately deferred

- Final choice between Three.js and PlayCanvas for the long-term primary runtime.
- Native Godot export/runtime.
- Full multiplayer backend.
- Cloud asset storage and collaboration.
- Full visual editor implementation.
- Advanced simulation, vehicle dynamics and procedural world generation.

Each deferred decision requires a small proof-of-concept and compatibility/performance evidence before adoption.
