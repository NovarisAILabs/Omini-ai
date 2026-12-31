# Stage 12 — Universal AI Game Production

Stage 12 connects the first four Omini-ai capability areas through one engine-neutral production planning workflow. Unreal and Blender remain optional specialist adapters; neither is required to create a plan.

## What is implemented

- **AI brain and specialist routing:** selects a bounded team from Omini's native Game Studio role catalogue using the brief and optional target engine.
- **Game creation planning:** turns a short game brief into a core loop, ordered production tasks, dependencies and acceptance criteria.
- **3D and audio asset planning:** creates character, environment, prop, optional vehicle and audio briefs with target formats and validation checks. Asset provenance and licence checks remain explicit.
- **Gameplay intelligence planning:** proposes objective progression, context-aware interactions, adaptive NPC behaviour and optional multiplayer session rules.
- **Provider-aware creative enrichment:** the server can use Gemini first and Groq fallback through the existing AI helper. AI may enrich creative direction and list risks only; the validated task, role, asset and gameplay contracts remain deterministic.
- **Review-first UI:** the Game Plan action opens a mobile-friendly panel showing the team, task graph, asset briefs and gameplay systems.
- **Playable prototype handoff:** the plan can now be converted into a bounded prompt and sent to the existing AI Game Director endpoint. Its generated 3D scene blueprint loads into the main Omini viewport, where the existing play controls, local save, standalone export and `.omini.json` project export remain available.

## API

POST /api/studio/production-plan

Request:
- prompt: 3–800 characters
- engine: any, web, threejs, godot, unity, or unreal (defaults to any)

Response includes version, title, brief, engine, genre, coreLoop, team, tasks, assets, gameplay, qualityGates and createdAt. X-AI-Provider reports gemini, groq, or local-planner.

## Safety and execution boundary

This endpoint creates a production plan; it does not execute generated code, call arbitrary MCP tools, modify a live scene, download assets or publish a game. The separate prototype action invokes Omini's existing game-blueprint generator and loads its validated/bounded scene blueprint into the browser viewport; this is a playable prototype handoff, not a native Unreal/Unity/Godot build or a finished GLB asset generator. Any later execution must pass through the existing engine adapters, asset validation/provenance checks and explicit approval gates.

## Validation

The production planner has deterministic tests for engine selection, role assignment, task dependencies, asset briefs, gameplay coverage, invalid prompts, bounded AI enrichment and the prototype prompt handoff. CI remains the source of truth for the complete application build and test status.
