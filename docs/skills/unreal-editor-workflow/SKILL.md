---
name: unreal-editor-workflow
description: Safe, staged workflows for inspecting and editing Unreal projects through the official local Unreal MCP integration.
---

# Unreal Editor Workflow

- Begin by inspecting the project, selected level, relevant actors and available toolsets.
- Discover tool schemas before calling tools; never assume a tool exists from its display label.
- Read the relevant project skill/toolset guidance before editing Blueprints, PCG graphs, materials, Niagara systems or Sequencer content.
- Make the smallest reversible change that satisfies the task.
- Prefer inspect and preview operations before mutation.
- Ask for user approval before creating, moving, deleting, importing, exporting or editing project content.
- Keep calls sequential because Unreal MCP tool calls execute on the editor/game thread.
- After a change, inspect the result and run the narrowest relevant validation or automation test.
- Do not use arbitrary Python, shell, terminal, eval or unrestricted console execution.
- Treat Unreal MCP as experimental and report version/API limitations honestly.
- Keep the MCP endpoint on loopback; never expose the unauthenticated local server to a network.
