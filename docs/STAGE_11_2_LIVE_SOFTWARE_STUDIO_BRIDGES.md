# Stage 11.2 — Live Unreal and Blender connections

## What is implemented

### Local Omini bridge

Run a separate Node process on the desktop that hosts the software applications:

- `npm run studio:bridge`
- Binds only to `127.0.0.1:43127`.
- Requires `OMINI_STUDIO_BRIDGE_TOKEN` for all control and MCP requests.
- Uses an exact browser-origin allowlist. Local development origins are enabled by default.
- Never exposes a remote MCP listener or binds to `0.0.0.0`.

### Unreal Engine

- Uses Epic's official Unreal MCP Streamable HTTP endpoint, default `http://127.0.0.1:8000/mcp`.
- Performs MCP initialize, initialized notification and `tools/list`.
- Displays server identity, protocol version and discovered tool names in the Game Studio panel.
- This stage is intentionally discovery-only: it does not invoke arbitrary upstream tools or make scene changes. A reviewed operation-to-tool mapping and a separate user-approval UI are required before mutations are enabled.

Unreal setup:
1. Open the project in Unreal Editor.
2. Enable the Unreal MCP plugin and the All Toolsets plugin (or only the toolset plugins you need).
3. In Editor Preferences → Agentic Workflows → Model Context Protocol, confirm the server is running on loopback, normally port 8000 and path `/mcp`.
4. Keep the listener on localhost. Epic documents that the MCP server has no authentication layer; never expose it to a LAN or public network.

### Blender

- Install `blender-addon/omini_safe_bridge_addon.py` from Blender Preferences → Add-ons → Install from Disk, then enable it.
- The add-on listens only on `127.0.0.1:43128`.
- Set its Bridge token preference to the same value as `OMINI_BLENDER_BRIDGE_TOKEN`.
- Optional import/export directories can be configured in the add-on preferences.
- Commands are marshalled onto Blender's main thread using a timer queue. HTTP worker threads do not access the Blender Python API.
- The queue is bounded, request bodies are size-limited, and filenames are constrained to simple GLB names under the configured directories.
- Supported operations: inspect scene, create a bounded primitive, transform a named object, validate a mesh, import GLB and export selected objects as GLB.
- Arbitrary Python, shell and console execution are not exposed.

Omini also exposes a read-only MCP endpoint for Blender at `http://127.0.0.1:43127/mcp/blender`. It lists only `blender_scene_inspect` and `blender_mesh_validate`. Scene mutations remain in the Game Studio panel, where an explicit user click is the approval boundary.

## Environment

Configure these variables in the local shell before starting the bridge. Use a long, unique random token and do not commit it:

```bash
OMINI_STUDIO_BRIDGE_TOKEN=replace-with-a-long-random-token
OMINI_BLENDER_BRIDGE_TOKEN=use-the-same-token-as-the-blender-addon
OMINI_UNREAL_MCP_URL=http://127.0.0.1:8000/mcp
OMINI_STUDIO_BRIDGE_PORT=43127
```

For a hosted Omini frontend, add its exact origin to `OMINI_STUDIO_ALLOWED_ORIGINS` on the local bridge process, for example `https://your-omini-domain.example`. Do not use a wildcard. The browser panel still talks to the local loopback bridge; the hosted application server does not proxy desktop traffic.

Start the Omini app and local bridge in separate terminals:

```bash
npm run dev
npm run studio:bridge
```

Open the app from an allowed origin and select **3D Software** in the Game Studio header. Paste the bridge token into the panel, then connect Unreal or detect Blender.

## Validation and known limits

- Automated transport parsing and loopback-policy tests are included in `npm test`.
- GitHub Actions is not configured for this branch at the time this stage was authored; tests and builds must still be run in a local checkout.
- The Unreal connection has not been verified against an installed editor in this environment.
- The Blender add-on has not been executed inside Blender here. Install it and test on a disposable project before using important work.
- Blender's official experimental MCP server warns that its default integration can execute generated Python without protective guards. Omini therefore uses its own limited add-on instead of enabling unrestricted code execution.
- The local bridge requires the desktop Node process, Blender add-on and/or Unreal editor to be running on the same computer as the bridge.

## Security model

- Loopback bind only; no remote desktop listener.
- Exact CORS origin allowlist and bearer token for Omini browser/API calls.
- Constant-time token comparison in the Node bridge.
- Separate Blender add-on token.
- Named operation allowlists and Zod request validation.
- No model-supplied arbitrary upstream Unreal tool invocation.
- Human-click approval for Blender mutations in the panel.
- Asset paths are confined to configured directories and GLB imports are limited to 100 MB.

## References

- Epic Unreal MCP: https://dev.epicgames.com/documentation/unreal-engine/unreal-mcp-in-unreal-editor
- Blender Lab MCP security note: https://www.blender.org/lab/mcp-server/
- Blender Lab MCP setup: https://projects.blender.org/lab/blender_mcp/wiki/Setup
