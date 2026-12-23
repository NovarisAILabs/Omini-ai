# Omini-ai asset pipeline foundation

## Current architecture

The asset catalogue separates a provider's existence from its actual integration status. A catalogue-only provider is discoverable as a future source, but the application must not imply that it can search or download from that provider yet.

Current integrations:
- Poly Haven: API search and application of HDRIs and PBR textures, plus a live 3D-model catalog and normalized GLB/GLTF download resolver. Model imports retain source, CC0 licence, author, size and provider checksum metadata. The API requires a visible “Powered by Poly Haven” credit in the product.
- Sketchfab: API search metadata and previews when a server API key is configured. Search results are not treated as downloadable assets.
- Freesound: API search when configured; results remain previews until download and licence handling are implemented.
- Local GLB/GLTF: user-selected files can be imported through the existing Three.js loader.

Catalogue-only sources:
- Kenney, Quaternius, ambientCG, Poly Pizza and OpenGameArt are listed for future adapters. They are not represented as live search or download integrations.

## Import pipeline contract

The first normalized import adapter now produces a Poly Haven model record containing:
- provider and provider asset identifier;
- stable internal ID, import readiness state and a visible attribution string;
- source page and original download URL;
- file format, byte size, checksum and dimensions;
- asset kinds and preview URL;
- explicit CC0-1.0 licence identifier, source licence URL and attribution text;
- verified permissions for modification, commercial use and redistribution;
- provider checksum (MD5 when supplied), import timestamp and processing status.

Do not infer permissions from a provider name. Verify the licence at the individual asset or pack level and default to deny for modification, commercial use and redistribution when permission is missing.

## Runtime safety

- Only accept HTTP(S) asset URLs.
- Keep provider API credentials on the server.
- Enforce download size, content-type and timeout limits in future download adapters.
- Treat downloaded model files as untrusted input.
- Process Blender jobs in the optional isolated `blender-worker/` container, never inside the web request process. The current worker validates local GLB 2.0 files and performs a fixed-script normalization/packaging pass; it is not yet connected to a hosted job queue.
- Keep source assets and derived/optimized assets linked so attribution survives export.

## World assembly direction

The world generator should prefer catalogued/imported assets for buildings, vegetation, props, characters and vehicles. Procedural primitives remain a fallback for placeholders, collision proxies, simple geometry and missing assets—not the primary source of visible world content.

The Poly Haven model adapter exposes `GET /api/assets/polyhaven/models?q=...` for catalog search and `GET /api/assets/polyhaven/models/:id` for a normalized import record. The Libraries panel now displays searchable model previews and imports compatible single-file GLB models into the active scene through `GET /api/assets/polyhaven/models/:id/download`. The server re-resolves the provider metadata, checks the provider download host, enforces a 250 MB streaming limit, and only serves GLB files; GLTF files with external dependencies remain catalogue-only in this first import experience. Imported scene entries retain provider ID, source URL, CC0 licence ID, attribution and author metadata in the current app session. The downloaded bytes and normalized scene metadata are persisted in browser IndexedDB, then restored as object URLs on reload. This is local to the same browser profile/device and is not cloud sync or shared server storage. World/project-level asset references, export bundling and cross-device sync remain future work. The catalogue excludes model categories that are not appropriate for this experience. An optional `blender-worker/` container now provides isolated GLB normalization and texture packaging; it is not required by the browser app and is not yet wired to the import UI or a remote queue.

Existing Poly Haven HDRI/texture, Sketchfab, local GLB import, Yuka NPC navigation, Rapier physics, terrain and world viewport systems are retained. This document describes the integration boundary; it does not claim that the not-yet-built adapters or Blender worker already exist.
