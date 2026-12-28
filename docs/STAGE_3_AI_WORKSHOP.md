# Stage 3 — AI Workshop and Agent Orchestration

## Delivered orchestration foundation

- Added a dependency-aware task graph with unique-ID, dependency and cycle validation.
- Independent specialist tasks can run concurrently with a bounded worker count; dependent tasks wait for their prerequisites.
- Task outputs are placed in a read-only shared context snapshot for downstream agents.
- Failed tasks are reported explicitly and dependent work is marked skipped rather than silently continuing.
- Added deterministic artifact proposal conflict resolution by path and priority, with rejected proposals reported for review; unsafe paths are rejected.
- Connected the existing AI Brain Builder to a task graph: the approved architecture plan is shared with selected specialists, specialist work runs concurrently, and implementation/repair/review continue as explicit later phases.
- Added task graph status to the Brain Builder result and UI.
- Retained the upstream agency repository as reference profiles only. Profile text is treated as untrusted reference material and cannot override system rules or the approved plan.
- Added tests for dependency ordering, concurrent specialist branches, failures, skipped dependencies, cycle detection, conflict resolution and path safety.

## Current execution flow

1. Principal architect creates and validates the product plan.
2. Selected specialist tasks receive the approved plan and their assigned profile/role context.
3. Independent specialists execute concurrently under a bounded concurrency limit.
4. The lead builder synthesizes the reports into project files.
5. Static validation runs; one bounded repair attempt is made when findings exist.
6. An independent review returns strengths, issues, verification steps and a preview-readiness assessment.

## Boundaries

- Specialist execution is currently backed by the configured Gemini/Groq interaction helper; it is not a fleet of independently hosted agents with separate long-running processes.
- The artifact resolver is a deterministic engine-neutral contract; model-generated source files still pass through the existing normalization and validation pipeline.
- The API does not execute generated source, deploy projects, or claim that a compiler/build passed. Static checks and AI review are not substitutes for CI.
- Agent profiles are pinned to a known upstream commit and cached. The catalogue is metadata/profile reference, not proof that every listed role is a separately executable service.
- Full tool permissions, durable shared memory, human approval gates for external side effects, and real isolated build execution remain follow-on work.
