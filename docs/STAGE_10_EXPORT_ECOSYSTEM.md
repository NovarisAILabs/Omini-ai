# Stage 10 — Export Ecosystem Foundation

## Delivered

- Kept the existing standalone playable HTML export.
- Added a versioned `.omini.json` project package format.
- Package metadata includes the canonical GameBlueprint, external asset references, runtime dependency declaration, attribution/licence reminder and FNV-1a integrity checksum.
- Added import/export controls in the studio.
- Import validates format/version, project and asset metadata, duplicate asset IDs and integrity checksum before changing the current project.
- Import resets editor history and returns the studio to edit mode.
- Added regression tests for round-trip, tamper detection, unsupported versions and duplicate asset IDs.
- No additional runtime dependency was added.

## Important packaging boundary

The current `.omini.json` package stores asset references, not the GLB/glTF binary files. The original model files must be transferred separately and relinked on the destination device. This is explicitly surfaced to the user; the package does not claim to be a self-contained binary archive.

## Open-source and portability approach

- Retain the current Three.js standalone HTML exporter.
- Keep the project package format engine-neutral at the project-data layer, while declaring the current runtime dependency.
- Avoid adding a ZIP dependency until a verified binary-asset bundling workflow is ready.
- Do not claim native Windows/macOS/Linux/Android/iOS builds or one-click cloud hosting in this stage.

## Remaining export ecosystem work

- Binary asset bundling and stable asset relinking.
- Native desktop/mobile build adapters.
- Web hosting/deployment adapters.
- Signed release artefacts, reproducible build metadata and platform-specific licence notices.
- Integration QA for exported builds across browsers and devices.
