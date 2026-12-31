# Stage 11 — Omini Game Studio Integration

Upstream inspiration: [Donchitos/Claude-Code-Game-Studios](https://github.com/Donchitos/Claude-Code-Game-Studios), MIT licensed.

This is an Omini-native adaptation of the upstream studio hierarchy and workflow concepts. It is not a raw copy of the Claude Code template. Omini's AI Brain remains the host orchestrator; its existing task graph, memory, approval path, editor, runtime and export pipeline remain authoritative.

## Integration boundaries
- Adapt role metadata into Omini's specialist catalog.
- Map director, department-lead and specialist tiers into Omini's task graph.
- Support Web, Three.js, Godot, Unity and Unreal specialist routing.
- Add brief, design, prototype, production, QA, optimisation and release workflow gates.
- Keep user approval, bounded concurrency, task cancellation and safe artifact paths.

## Do not import as-is
Do not copy upstream Claude Code settings, shell hooks, permission rules, or prompt files into Omini's runtime. They are specific to Claude Code and could conflict with Omini's security and execution model. Any later copied upstream code must retain its MIT notice.

## Next work
Connect the catalog to Brain task-graph execution, add the Game Studio workspace, implement engine capability adapters, and add end-to-end build/QA/export tests.