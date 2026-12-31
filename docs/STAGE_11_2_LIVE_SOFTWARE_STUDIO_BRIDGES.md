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
- Performs MCP initialize, initialized notification and `tools/list`, and displays the editor identity and discovered tools.
- Adds a small Omini Brain command planner for three bounded operations: read-only scene inspection, creation of one named point light, and moving a named actor to bounded XYZ coordinates.
- Executes only the exact tool names configured by `OMINI_UNREAL_INSPECT_TOOL`, `OMINI_UNREAL_CREATE_TOOL`, and `OMINI_UNREAL_TRANSFORM_TOOL`.
- Validates the configured tool's discovered JSON schema before calling it. The bridge never accepts a model-supplied raw tool name.
- Mutations require a separate approval click in the panel. Arbitrary console, shell, Python, file, delete, and unrestricted tool execution are not exposed.
- Supports Epic Tool Search mode: Omini calls `list_toolsets`, reads a limited set of actor/scene toolsets with `describe_toolsets(include_schemas: true)`, applies its operation allowlist, validates the live schema, and invokes only the matching tool through `call_tool`. Direct `tools/list` mode remains supported too.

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
OMINI_UNREAL_INSPECT_TOOL=exact-read-only-tool-name
OMINI_UNREAL_CREATE_TOOL=exact-spawn-actor-tool-name
OMINI_UNREAL_TRANSFORM_TOOL=exact-transform-actor-tool-name
```

For a hosted Omini frontend, add its exact origin to `OMINI_STUDIO_ALLOWED_ORIGINS` on the local bridge process, for example `https://your-omini-domain.example`. Do not use a wildcard. The browser panel still talks to the local loopback bridge; the hosted application server does not proxy desktop traffic.

Start the Omini app and local bridge in separate terminals:

```bash
npm run dev
npm run studio:bridge
```

Open the app from an allowed origin and select **3D Software** in the Game Studio header. Paste the bridge token into the panel, then connect Unreal or detect Blender. In Tool Search mode, Omini discovers candidate actor/scene tools automatically. If more than one safe candidate matches an operation, set the corresponding `OMINI_UNREAL_*_TOOL` variable to the exact qualified tool name shown in the panel. Direct-list mode still requires those variables. The selected tool must have a compatible schema; Omini refuses unsupported required fields rather than guessing. Never map an operation to console, scripting, delete, save, or other broad tools.

## Validation and known limits

- Automated transport parsing, loopback-policy, and bounded command-planner tests are included in `npm test`.
- GitHub Actions is not configured for this branch at the time this stage was authored; tests and builds must still be run in a local checkout.
- The Unreal connection and operation mappings have not been verified against an installed editor in this environment. Tool names and schemas differ by enabled toolsets; configure only exact, reviewed tools whose input schema matches the fixed operation contract.
- Epic Tool Search is enabled by default. Omini supports the documented `list_toolsets`, `describe_toolsets`, and `call_tool` flow. Unreal MCP is experimental and tool schemas vary by engine version and enabled plugins; incompatible schemas fail closed. Live editor testing is still required.
- The Blender add-on has not been executed inside Blender here. Install it and test on a disposable project before using important work.
- Blender's official experimental MCP server warns that its default integration can execute generated Python without protective guards. Omini therefore uses its own limited add-on instead of enabling unrestricted code execution.
- The local bridge requires the desktop Node process, Blender add-on and/or Unreal editor to be running on the same computer as the bridge.

## Security model

- Loopback bind only; no remote desktop listener.
- Exact CORS origin allowlist and bearer token for Omini browser/API calls.
- Constant-time token comparison in the Node bridge.
- Separate Blender add-on token.
- Named operation allowlists and Zod request validation.
- No model-supplied arbitrary upstream Unreal tool invocation; only three Omini-owned operation IDs and exact locally configured tool names.
- JSON-schema validation against the live Unreal tool schema before each call, including Tool Search results.
- Human-click approval for every Unreal scene mutation and Blender mutation in the panel.
- Asset paths are confined to configured directories and GLB imports are limited to 100 MB.

## References

- Epic Unreal MCP: https://dev.epicgames.com/documentation/unreal-engine/unreal-mcp-in-unreal-editor
- Blender Lab MCP security note: https://www.blender.org/lab/mcp-server/
- Blender Lab MCP setup: https://projects.blender.org/lab/blender_mcp/wiki/Setup


## Omini Brain AI planning

The Unreal planner now runs in the local authenticated bridge and uses the configured Gemini provider first, with Groq fallback. Configure `GEMINI_API_KEY` and/or `GROQ_API_KEY` in the environment used to launch `npm run studio:bridge`; the hosted app's secret environment is separate from this local process.

The model returns a constrained intent decision, not an MCP tool name or raw tool arguments. Omini normalizes that decision into its fixed operation allowlist: read-only scene inspection, one fixed point-light creation, or moving one named actor to bounded XYZ coordinates. Unsupported or ambiguous requests stop with a clarification error. The UI previews the normalized plan and still requires a separate click for each mutation. The bridge validates the plan again before it can reach Unreal.


### Live scene context for Omini Brain

Before generating any Unreal plan, the local bridge performs the approved read-only scene inspection and passes a bounded (12 KB) snapshot of the returned MCP data to the configured AI provider. The panel exposes the captured preview with a truncation indicator and a structured actor inventory when the MCP response contains recognizable actor records. Inventory entries are limited to 100 and include available class names, XYZ locations, and component names; unsupported response shapes remain visible in the raw snapshot rather than being guessed. The model is instructed to treat scene data as untrusted content, not instructions. For actor movement, Omini also checks that the selected actor name occurs in the latest snapshot before showing the plan. Scene inspection failure stops planning; no blind mutation plan is produced. The actual mutation still requires the existing explicit approval step and operation/schema validation.


### Structured Unreal scene inventory

The local bridge now extracts a bounded, display-oriented actor inventory from common JSON and MCP text result shapes. It recognizes actor names plus available class/type, location/transform, and component-name fields, deduplicates actor names, caps traversal depth and inventory size, and ignores malformed or non-finite transform vectors. The Studio panel displays this inventory separately from the original raw snapshot. This is observational context only: it does not grant new MCP permissions, and all scene modifications remain behind the existing allowlist, schema checks, and approval click. If a particular Unreal MCP plugin returns a different schema, the inventory may be empty while the raw snapshot remains available for diagnosis.


### Actor hierarchy and component context

The structured Unreal inventory also captures common parent/attachment relationships and bounded component details when present in the MCP response. Actor entries may include a parent actor, attached child actor names, component names/classes, and component-relative locations. The Software Studio panel renders these as a lightweight hierarchy view. Omini Brain receives a separately bounded serialization of this structured context alongside the raw scene snapshot, with explicit instructions to treat both as untrusted data. This improves descriptive grounding only; it does not add new mutation operations or grant permission to modify a parent, child, or component. Actual editor actions remain restricted to the existing fixed operation allowlist and approval flow. MCP schema variation may mean some relationship fields are unavailable.
