# Omini-ai Blender asset worker

This optional isolated processor does not install Blender in the browser app or Node server.
It accepts local GLB 2.0 files, validates their headers and size, runs a fixed repository-owned
Blender script, packs file-backed textures when possible, removes unused datablocks, and
re-exports a self-contained GLB while preserving hierarchy, transforms, materials, skins
and animation.

This first pass is normalization and packaging. It does not claim automatic retopology,
UV unwrapping, rigging, collision generation, LOD creation or guaranteed polygon reduction.

## Run with Docker

Build once on a machine with Docker:

    docker build -t omini-blender-worker ./blender-worker

Process a file in a mounted working directory (the output directory must be writable by
the unprivileged worker user):

    docker run --rm --network none --read-only \
      --tmpfs /tmp:rw,noexec,nosuid,size=1g \
      --mount type=bind,src="$PWD/assets",dst=/work,readonly \
      --mount type=bind,src="$PWD/processed",dst=/out \
      --entrypoint python omini-blender-worker \
      /opt/omini-worker/process_glb.py \
      --input /work/source.glb --output /out/source.normalized.glb

For a local Blender installation:

    python blender-worker/process_glb.py --input ./assets/source.glb \
      --output ./processed/source.normalized.glb

## Safety boundary

- Local .glb only; no URL fetching or public unauthenticated upload endpoint.
- Input capped at 250 MiB and checked for a valid GLB 2.0 header.
- Blender is invoked with argument arrays, never a shell command or asset-supplied script.
- Use a dedicated container with no network, read-only root, temporary-storage limits,
  CPU/memory limits and an unprivileged account.
- Treat all imported model data as untrusted. Preserve source licence and attribution;
  processing does not change the source licence.

## Optional server integration

The import UI checks `/api/assets/providers`. When the server reports `worldAssembly.blenderWorker: ready`, the imported GLB is sent to `/api/assets/process-glb` for processing before it enters the scene. If the worker is disabled or processing fails, the original model is imported instead.

Enable this only on a trusted self-hosted deployment with Blender installed:

- `OMINI_BLENDER_ENABLED=true`
- `OMINI_BLENDER_BIN=/usr/bin/blender` (or the installed Blender executable path)
- Optional: `OMINI_BLENDER_PYTHON=python3`

The endpoint is disabled by default, requires a same-origin browser request, limits input to 250 MiB, rate-limits each client, allows one job at a time, uses a temporary working directory, and deletes temporary files after each job. The hosting environment must still enforce CPU and memory limits. Do not enable this endpoint on an untrusted public deployment without adding your application's authenticated-user middleware and stronger infrastructure-level quotas.

The browser-first workflow remains usable without a large Blender download or a paid processing service.
