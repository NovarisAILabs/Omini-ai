# Stage 7 — Playable Preview

## Delivered

- Versioned local preview-project serialization and strict validation before save or restore.
- Save and Load toolbar actions for the current game blueprint, with clear feedback for missing, corrupt or unsupported saves.
- Restoring a save resets the scene into a predictable edit/orbit state and rebuilds the generated-asset log.
- Device-aware compact, balanced and high quality profiles with conservative defaults for narrow screens and constrained hardware.
- Existing runtime visibility pause/resume, disposal lifecycle and render-budget adaptation remain the runtime foundation.

## Save boundaries

The preview save is stored in browser local storage on the current device and browser. It stores the game blueprint only; imported GLB binary assets continue to use the existing IndexedDB asset store. Cloud sync, multi-device collaboration and complete world-builder persistence are not included.

## Validation boundaries

Automated tests cover save round-tripping, malformed/unsupported save rejection, blueprint validation and quality profile selection. Browser rendering, mobile touch ergonomics, physical controller hardware and real GPU performance still need manual QA.
