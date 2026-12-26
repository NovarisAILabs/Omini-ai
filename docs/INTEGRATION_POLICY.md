# Omini Open-Source Integration Policy

## Default approach

Prefer, in order:

1. Use an existing capability already present in Omini.
2. Integrate a maintained upstream package behind an Omini adapter.
3. Use an external authoring/processing tool with a documented interchange format.
4. Fork upstream only when a required change cannot be maintained as a small adapter or plugin.
5. Build a new subsystem only when no suitable maintained option exists.

A fork must have a recorded upstream URL, pinned base commit/tag, reason for divergence, local patch summary and an upstream update plan.

## Candidate technology map

These are candidates, not automatic dependencies.

| Area | Current Omini baseline | Candidate / future evaluation | Policy |
|---|---|---|---|
| 3D rendering | Three.js | PlayCanvas Engine; Babylon.js | Keep Three.js while current code is Three-native. Run one comparative spike before considering migration. Do not bundle multiple full renderers by default. |
| Native game runtime/export | Existing browser preview/export | Godot | Later export/runtime adapter investigation. |
| Physics | Rapier 3D | Existing Rapier integration | Keep one physics implementation per runtime session unless a specific use case proves otherwise. |
| NPC steering | Yuka | Behaviour-tree library or Omini behaviour graph | Yuka is steering, not a complete AI/gameplay framework. Add higher-level behaviours through a separate capability. |
| 3D authoring | Blender worker integration | Blender | External authoring/processing tool; do not load Blender into the browser player. |
| Materials | Existing material handling | Material Maker | External procedural authoring workflow; exchange portable textures/material data. |
| Models | GLB/GLTF pipeline | Blockbench and other model tools | Integrate through GLB/GLTF and preserve licence/attribution metadata. |
| Audio | Omini audio engine | Howler.js / Tone.js where needed | Evaluate against browser/runtime audio support before adding dependencies. |
| Multiplayer | Existing voice hook only; no verified general room backend | Colyseus; Nakama | Choose one backend after multiplayer scope and deployment requirements are known. |
| Asset sources | Poly Haven plus configured/catalogue providers | Kenney, Quaternius, ambientCG, Poly Pizza, OpenGameArt and others | A catalogue entry is not a working adapter. Verify each source's API, download terms and asset-level licence. |

## Evaluation scorecard

Every proposed dependency should be scored from 0 to 5 on:

- Runtime compatibility with the current Omini baseline.
- Mobile/browser/desktop coverage relevant to the target.
- Maintenance activity and release quality.
- API stability and documentation.
- Performance and memory cost.
- Bundle/build complexity.
- Feature overlap with existing dependencies.
- Licence compatibility and attribution burden.
- Ease of replacing it later.
- Offline/local operation and billing requirements.

A package should not be adopted merely because it has many stars or impressive demos. Record the exact feature that it supplies and the alternative cost of not adopting it.

## Licence and attribution requirements

- Record package name, version, source URL, SPDX licence identifier and required notices.
- Preserve upstream copyright and licence files when copying or modifying source.
- Review transitive dependencies, fonts, models, textures, sound and sample assets separately.
- Do not infer a model's licence from the website or provider name; verify the individual asset or pack.
- Keep attribution attached to imported assets through project save and export.
- GPL-family authoring tools may be used as separate tools, but distribution, linking and derivative-work obligations must be reviewed before bundling or modifying them.
- Do not copy source code or asset packs into Omini without checking their actual terms.

## Integration boundaries

- Engine integrations implement the Omini runtime adapter contract.
- Asset integrations implement normalized provider/search/import contracts.
- Authoring tools exchange standard formats such as GLB/GLTF, PNG, WAV/OGG and documented project manifests.
- AI providers implement a common provider interface and return validated structured results.
- Multiplayer backends implement a transport/session interface; game logic must not be tied to one vendor.
- Optional integrations must advertise capability availability and a useful fallback.

## Anti-bottleneck rules

- No single AI provider is required to open or play a saved project.
- No single asset marketplace is required to generate a usable placeholder project.
- No single game genre is hard-coded into the project schema.
- No single input device is assumed.
- No single renderer is embedded into the universal project manifest.
- Heavy authoring tools are not loaded into the player.
- Optional features are lazy-loaded and can be omitted from a project.
- Existing working systems are not replaced without tests and a migration path.

## Stage gate for adopting a new engine

Before a renderer/runtime migration is approved:

1. Build the same small sample scene using the current Three.js path and the candidate engine.
2. Compare rendering quality, input, asset import, physics integration, mobile performance, memory and build size.
3. Prove that the Omini project manifest can load without embedding candidate-specific data in its core.
4. Estimate migration cost for the existing studio/world viewports and physics/NPC adapters.
5. Document the result and make an explicit decision.

Until this gate is passed, Three.js remains the current runtime baseline and PlayCanvas remains a candidate—not an adopted dependency.
