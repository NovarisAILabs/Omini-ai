# Stage 11.1 — Unreal Engine and Blender integration

## Goal

Add Unreal Engine and Blender as professional-software workspaces that Omini can orchestrate without replacing Omini's own project model, runtime, editor, or export pipeline.

## Reuse strategy

- **Unreal Engine:** integrate with Epic's official Unreal MCP server and Toolset Registry. Epic documents the default local endpoint as `http://127.0.0.1:8000/mcp`. Unreal MCP is experimental; toolsets expose editor functions and agent skills provide workflow guidance.
- **Blender:** integrate through a user-installed Blender MCP implementation behind Omini's restricted local add-on bridge and read-only MCP endpoint. Keep the bridge implementation replaceable; do not hard-code a third-party fork's tool names or assume it is installed.
- **Shared asset handoff:** use GLB/glTF as the default interchange format where possible; retain FBX when a target workflow needs it. Carry asset identity, source, licence, units, coordinate-system notes, material references and validation results alongside files.

## Implemented in this slice

- Typed adapter descriptors for Unreal and Blender.
- Explicit operation allowlists; no generic shell, terminal, Python execution, eval or arbitrary console operation.
- Loopback-only endpoint validation. Public hosts, LAN hosts, URL credentials, query strings and fragments are rejected.
- Mutating operations are marked as requiring explicit user approval.
- A sequential call queue is provided for Unreal editor operations, matching Epic's documented single-threaded editor tool execution model.
- Tests cover policy decisions, endpoint validation and sequential queue recovery.

## Runtime connection status

The descriptors are integration contracts, not a claim that either desktop application is connected. A host-side transport, user-visible connection controls, editor installation detection and real end-to-end QA are still required. Blender has no assumed endpoint because MCP implementations use different local transport arrangements.

## Required next implementation slice

1. Add a desktop host bridge with explicit enable/disable and visible connection state.
2. Implement the Unreal Streamable HTTP MCP transport against the official local endpoint.
3. Implement a Blender stdio adapter for one selected, audited upstream MCP server.
4. Add per-operation approval prompts, cancellation, timeout and audit records.
5. Build asset handoff and round-trip tests using small sample GLB files.
6. Verify against installed Unreal and Blender versions; do not label experimental integrations production-ready until verified.

## Safety and reliability

- Never bind a bridge to `0.0.0.0` or expose it to the public internet.
- Do not add credentials to endpoint URLs.
- Do not enable arbitrary Python, shell or console execution as a general-purpose tool.
- Keep mutation approval in the host, not only in model-generated instructions.
- Serialize Unreal calls; report experimental API or version mismatches instead of retrying destructive operations.
- Treat imported assets and MCP tool results as untrusted input and validate file size, type, paths and metadata before import.
- Preserve upstream licences and notices for any vendored code. This stage defines contracts and does not vendor third-party source.

## References

- Epic Unreal MCP documentation: https://dev.epicgames.com/documentation/unreal-engine/unreal-mcp-in-unreal-editor
- Epic Unreal MCP Toolset Registry and agent skills documentation: https://dev.epicgames.com/documentation/unreal-engine/unreal-mcp-in-unreal-editor?lang=en-US
