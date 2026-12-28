# Stage 3 — AI Workshop and Agent Orchestration

## Delivered orchestration foundation

- Added a dependency-aware task graph with unique-ID, dependency and cycle validation.
- Independent specialist tasks can run concurrently with a bounded worker count; dependent tasks wait for their prerequisites.
- Task outputs are placed in a read-only shared context snapshot for downstream agents.
- Failed tasks are reported explicitly and dependent work is marked skipped rather than silently continuing.
- Added deterministic artifact proposal conflict resolution by path and priority, with rejected proposals reported for review; unsafe paths are rejected.
- Connected the existing AI Brain Builder to a task graph: the approved architecture plan is shared with selected specialists, specialist work runs concurrently, and implementation/repair/review continue as explicit later phases. Added a searchable, division-filtered, paginated agency directory; users can explicitly choose up to five profiles or leave selection empty for automatic role matching.
- Added task graph status to the Brain Builder result and UI.
- Retained the upstream agency repository as reference profiles only. Profile text is treated as untrusted reference material and cannot override system rules or the approved plan.
- Added per-task execution deadlines (with abort signals), including cancellation propagation into specialist profile fetches, supported AI requests, and the isolated Docker build process; browser cancellation and panel closure abort the request, running specialists receive cancellation, and tasks not yet dispatched are not started. Graph/task metadata limits, deep immutable context snapshots, and portable path validation normalize Windows separators before checking traversal.
- Added tests for timeout failure propagation, caller cancellation, pre-dispatch cancellation, skipped dependants, graph size limits, duplicate dependencies, unsafe IDs and Windows path traversal. Isolated build tests cover abort propagation to the container executor.

## Agency directory and selection

- The directory API supports case-insensitive search, division filtering and bounded pagination across the combined pinned catalogue: 302 Agency profiles plus 422 Skills Hub agent definitions (724 role entries).
- The Brain Builder exposes the catalogue and lets users choose up to five specialist profiles. Empty selection retains automatic prompt-based matching across both sources.
- Unknown or duplicate profile IDs are rejected before any provider request. Agency profile markdown is fetched from its pinned upstream commit. Skills Hub contributes 422 path/name/category metadata entries pinned to `ac67ed85889b15fa9e784e2a93a83f8916870698`; its README advertises MIT, but the inspected tree contains no LICENSE file and GitHub reports no detected license, so Omini does not copy or fetch its prompt text. Those entries use Omini-authored role metadata until licensing is confirmed.

## Current execution flow

1. Principal architect creates and validates the product plan.
2. Selected specialist tasks receive the approved plan and their assigned profile/role context.
3. Independent specialists execute concurrently under a bounded concurrency limit.
4. The lead builder synthesizes the reports into project files.
5. Static validation runs; one bounded repair attempt is made when findings exist.
6. An independent review returns strengths, issues, verification steps and a preview-readiness assessment.

## Boundaries

- Specialist execution is currently backed by the configured Gemini/Groq interaction helper; it is not a fleet of independently hosted agents with separate long-running processes. The 724 catalogue entries are selectable role profiles, not 724 separately hosted model instances.
- The artifact resolver is a deterministic engine-neutral contract; model-generated source files still pass through the existing normalization and validation pipeline.
- The API does not execute generated source, deploy projects, or claim that a compiler/build passed. Static checks and AI review are not substitutes for CI.
- Agent profiles are pinned to a known upstream commit and cached. The catalogue is metadata/profile reference, not proof that every listed role is a separately executable service.
- Added durable local specialist memory, keyed by specialist role and project type, with bounded decisions/lessons and atomic file replacement. Transient write failures no longer poison the serialized write queue, and configured per-role/global bounds are clamped. Configure `OMINI_AGENT_MEMORY_PATH` to select a persistent volume path.
- Added an opt-in isolated project build runner. When `OMINI_SANDBOX_ENABLED=true` and `OMINI_SANDBOX_IMAGE` are configured, it runs the generated project's offline dependency install and build inside Docker with no network, a read-only container root, a writable temporary project mount, non-root user, dropped capabilities, memory/CPU/process limits and a timeout.
- The sandbox image must be preloaded with the required package cache/toolchain; the runner intentionally does not open network access to download arbitrary project dependencies. The Docker process receives the request AbortSignal so a disconnected or cancelled browser request can stop the container process; temporary project files are removed in a `finally` cleanup. Without configuration it reports `not-configured` rather than pretending a build ran.
- The role memory and room persistence files are local to one server host. Multi-instance shared memory, shared room state/pub-sub, full tool permission policies and human approval gates for external side effects remain deployment work.


## Isolated build configuration

- `OMINI_SANDBOX_ENABLED=true`
- `OMINI_SANDBOX_IMAGE` must name a trusted, prebuilt Docker image with Node/npm and the offline package cache needed by generated projects.
- The sandbox is network-disabled and resource-limited. Build output is capped before returning it to the caller.
- If Docker or the image is not available, the server must not claim execution succeeded; configure the image and run the GitHub CI suite before enabling it in production.


## Partial specialist recovery

- Independent specialist failures no longer discard all successful work. Synthesis continues when at least one specialist report succeeds; when none succeeds, the request fails safely.
- Failed or skipped specialist roles and their reasons are included in `workshopWarnings` and displayed in the Brain Builder result. The task graph retains the original per-task status.
- Partial completion is explicitly disclosed in the execution note; it is not represented as a fully successful specialist run.
