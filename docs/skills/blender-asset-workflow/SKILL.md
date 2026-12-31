---
name: blender-asset-workflow
description: Safe, repeatable Blender modelling, validation and asset interchange workflow through an audited local MCP bridge.
---

# Blender Asset Workflow

- Inspect the current scene, object selection, units, transforms and target asset format before editing.
- Prefer named, schema-validated operations from the selected Blender MCP server.
- Never enable arbitrary Python or shell execution as a general-purpose action.
- Ask for approval before modifying or deleting scene objects, importing assets, exporting files or starting expensive renders.
- Keep changes incremental and validate mesh topology, transforms, material references and export settings.
- Prefer GLB/glTF for portable interchange when the target supports it; use FBX only when required by the destination workflow.
- Record asset source, licence, units, coordinate-system assumptions and validation results.
- Verify exported files by re-importing a temporary copy or inspecting metadata before handing them to Omini.
- Keep the bridge local and user-controlled; do not expose it to the public internet.
