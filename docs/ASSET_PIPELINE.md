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
- Process Blender jobs in an isolated worker, never inside the web request process.
- Keep source assets and derived/optimized assets linked so attribution survives export.

## World assembly direction

The world generator should prefer catalogued/imported assets for buildings, vegetation, props, characters and vehicles. Procedural primitives remain a fallback for placeholders, collision proxies, simple geometry and missing assets—not the primary source of visible world content.

The Poly Haven model adapter exposes `GET /api/assets/polyhaven/models?q=...` for catalog search and `GET /api/assets/polyhaven/models/:id` for a normalized import record and a verified GLB/GLTF download URL. It prefers GLB, rejects untrusted hosts and files over 250 MB, and reports catalog-only status when no compatible file is found. The current endpoint resolves metadata and a direct provider download URL; it does not yet persist downloaded bytes or attach imported models to a world automatically.

Existing Poly Haven HDRI/texture, Sketchfab, local GLB import, Yuka NPC navigation, Rapier physics, terrain and world viewport systems are retained. This document describes the integration boundary; it does not claim that the not-yet-built adapters or Blender worker already exist.
