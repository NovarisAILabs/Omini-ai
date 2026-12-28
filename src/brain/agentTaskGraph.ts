/**
 * Omini AI Workshop task graph.
 * Agents exchange typed task outputs and proposals; they never mutate renderer state.
 */
export type WorkshopTaskStatus = 'pending' | 'running' | 'succeeded' | 'failed' | 'skipped';
export type WorkshopTask<T = unknown> = {
  id: string;
  role: string;
  dependsOn: string[];
  priority?: number;
  timeoutMs?: number;
  execute: (context: Readonly<Record<string, unknown>>, signal?: AbortSignal) => Promise<T> | T;
};
export type WorkshopTaskResult = { id: string; role: string; status: WorkshopTaskStatus; output?: unknown; error?: string };
export type WorkshopExecution = { results: WorkshopTaskResult[]; context: Record<string, unknown>; succeeded: boolean };

export function validateWorkshopGraph(tasks: Array<Pick<WorkshopTask, 'id' | 'dependsOn'> & { role?: string; timeoutMs?: number; priority?: number }>): void {
  if (!Array.isArray(tasks) || tasks.length === 0 || tasks.length > 64) throw new Error('Workshop graph must contain between 1 and 64 tasks.');
  const ids = new Set<string>();
  for (const task of tasks) {
    if (!task || typeof task.id !== 'string' || !/^[a-zA-Z0-9:_-]{1,100}$/.test(task.id) || ids.has(task.id)) throw new Error('Workshop task IDs must be unique and use safe identifier characters.');
    if ((task.role !== undefined && (typeof task.role !== 'string' || !task.role.trim() || task.role.length > 100)) || !Array.isArray(task.dependsOn) || task.dependsOn.length > 32 || new Set(task.dependsOn).size !== task.dependsOn.length || task.dependsOn.some((id) => typeof id !== 'string' || !/^[a-zA-Z0-9:_-]{1,100}$/.test(id)) || (task.timeoutMs !== undefined && (!Number.isFinite(task.timeoutMs) || task.timeoutMs < 1000 || task.timeoutMs > 120_000)) || (task.priority !== undefined && !Number.isFinite(task.priority))) throw new Error('Workshop task metadata is invalid.');
    ids.add(task.id);
  }
  for (const task of tasks) for (const dependency of task.dependsOn) {
    if (!ids.has(dependency) || dependency === task.id) throw new Error('Workshop task has an unknown or self dependency: ' + dependency);
  }
  const visiting = new Set<string>(), visited = new Set<string>();
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const visit = (id: string) => {
    if (visiting.has(id)) throw new Error('Workshop task graph contains a dependency cycle.');
    if (visited.has(id)) return;
    visiting.add(id);
    for (const dependency of byId.get(id)!.dependsOn) visit(dependency);
    visiting.delete(id);
    visited.add(id);
  };
  for (const task of tasks) visit(task.id);
}

function deepFreeze<T>(value: T, seen = new WeakSet<object>()): T {
  if (!value || typeof value !== 'object') return value;
  const object = value as object;
  if (seen.has(object)) return value;
  seen.add(object);
  for (const key of Reflect.ownKeys(object)) {
    const descriptor = Object.getOwnPropertyDescriptor(object, key);
    if (descriptor && 'value' in descriptor) deepFreeze(descriptor.value, seen);
  }
  return Object.freeze(value);
}

function isSafeArtifactPath(value: string): boolean {
  if (typeof value !== 'string' || !value || value.length > 240 || value.includes(String.fromCharCode(0)) || value.startsWith('/') || /^[a-z]:/i.test(value)) return false;
  const portable = value.replace(/\\/g, '/');
  const segments = portable.split('/');
  return segments.every((segment) => segment.length > 0 && segment !== '.' && segment !== '..');
}


/** Allows independent specialist work to continue when enough specialists completed. */
export function canContinueWithPartialResults(results: Array<Pick<WorkshopTaskResult, 'status'>>, minimumSuccessCount = 1): boolean {
  if (!Number.isInteger(minimumSuccessCount) || minimumSuccessCount < 1) return false;
  return results.filter((result) => result.status === 'succeeded').length >= minimumSuccessCount;
}

export async function executeWorkshopGraph(tasks: WorkshopTask[], concurrency = 4, parentSignal?: AbortSignal): Promise<WorkshopExecution> {
  validateWorkshopGraph(tasks);
  const limit = Math.max(1, Math.min(8, Math.floor(concurrency) || 1));
  const states = new Map<string, WorkshopTaskResult>(tasks.map((task) => [task.id, { id: task.id, role: task.role, status: 'pending' }]));
  const context: Record<string, unknown> = {};
  while ([...states.values()].some((item) => item.status === 'pending' || item.status === 'running')) {
    if (parentSignal?.aborted) {
      for (const state of states.values()) if (state.status === 'pending') { state.status = 'skipped'; state.error = 'Workshop cancelled by the caller.'; }
      break;
    }
    let changed = false;
    for (const task of tasks) {
      const state = states.get(task.id)!;
      if (state.status !== 'pending') continue;
      const dependencies = task.dependsOn.map((id) => states.get(id)!);
      if (dependencies.some((item) => item.status === 'failed' || item.status === 'skipped')) {
        state.status = 'skipped'; state.error = 'A dependency did not complete.'; changed = true;
      }
    }
    const ready = tasks.filter((task) => {
      const state = states.get(task.id)!;
      return state.status === 'pending' && task.dependsOn.every((id) => states.get(id)?.status === 'succeeded');
    }).sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || a.id.localeCompare(b.id)).slice(0, limit);
    if (!ready.length) {
      if (!changed && [...states.values()].some((item) => item.status === 'pending')) throw new Error('Workshop graph cannot make progress.');
      if (!changed) break;
      continue;
    }
    for (const task of ready) states.get(task.id)!.status = 'running';
    await Promise.all(ready.map(async (task) => {
      const state = states.get(task.id)!;
      const timeoutMs = Math.floor(task.timeoutMs ?? 90_000);
      const controller = new AbortController();
      const abortFromParent = () => controller.abort(parentSignal?.reason ?? new Error('Workshop cancelled by the caller.'));
      if (parentSignal?.aborted) abortFromParent();
      else parentSignal?.addEventListener('abort', abortFromParent, { once: true });
      let timeout: ReturnType<typeof setTimeout> | undefined;
      let abortListener: (() => void) | undefined;
      try {
        const output = await Promise.race([
          Promise.resolve().then(() => {
            if (controller.signal.aborted) throw controller.signal.reason ?? new Error('Workshop cancelled.');
            return task.execute(deepFreeze({ ...context }), controller.signal);
          }),
          new Promise<never>((_, reject) => {
            if (parentSignal?.aborted) reject(parentSignal.reason ?? new Error('Workshop cancelled by the caller.'));
            else if (parentSignal) {
              abortListener = () => reject(parentSignal.reason ?? new Error('Workshop cancelled by the caller.'));
              parentSignal.addEventListener('abort', abortListener, { once: true });
            }
            timeout = setTimeout(() => {
              controller.abort(new Error('Task timed out.'));
              reject(new Error('Task timed out after ' + timeoutMs + 'ms.'));
            }, timeoutMs);
          }),
        ]);
        deepFreeze(output);
        context[task.id] = output;
        state.output = output;
        state.status = 'succeeded';
      } catch (error) {
        state.status = 'failed';
        state.error = error instanceof Error ? error.message.slice(0, 300) : 'Task failed.';
      } finally {
        if (timeout) clearTimeout(timeout);
        if (abortListener) parentSignal?.removeEventListener('abort', abortListener);
        parentSignal?.removeEventListener('abort', abortFromParent);
      }
    }));
  }
  const results = tasks.map((task) => states.get(task.id)!);
  return { results, context, succeeded: results.every((item) => item.status === 'succeeded') };
}

export type AgentArtifactProposal = {
  path: string;
  content: string;
  agentId: string;
  priority: number;
  rationale: string;
};
export type ProposalMergeResult = { accepted: AgentArtifactProposal[]; conflicts: Array<{ path: string; winner: string; rejected: string[] }> };

/** Deterministic path-level conflict resolution; ties are reported instead of silently overwritten. */
export function resolveAgentArtifactProposals(proposals: AgentArtifactProposal[]): ProposalMergeResult {
  const grouped = new Map<string, AgentArtifactProposal[]>();
  for (const proposal of proposals) {
    if (!isSafeArtifactPath(proposal.path) || typeof proposal.agentId !== 'string' || !proposal.agentId || proposal.agentId.length > 100 || typeof proposal.content !== 'string' || proposal.content.length > 500_000 || typeof proposal.rationale !== 'string' || proposal.rationale.length > 500 || !Number.isFinite(proposal.priority)) {
      throw new Error('Agent artifact proposal contains an unsafe path or invalid data.');
    }
    grouped.set(proposal.path, [...(grouped.get(proposal.path) ?? []), proposal]);
  }
  const accepted: AgentArtifactProposal[] = [], conflicts: ProposalMergeResult['conflicts'] = [];
  for (const [path, items] of grouped) {
    const sorted = [...items].sort((a, b) => b.priority - a.priority || a.agentId.localeCompare(b.agentId));
    accepted.push(sorted[0]);
    if (sorted.length > 1) conflicts.push({ path, winner: sorted[0].agentId, rejected: sorted.slice(1).map((item) => item.agentId) });
  }
  return { accepted: accepted.sort((a, b) => a.path.localeCompare(b.path)), conflicts };
}
