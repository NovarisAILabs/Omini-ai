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

## Integration status

The worker is independently runnable but is not yet connected to the app import button
or a hosted job queue. The browser-first workflow therefore remains usable without a
large Blender download or a paid processing service.
