/**
 * Omini's guarded bridge contracts for professional 3D software.
 *
 * These descriptors do not claim a running editor connection. A host must
 * supply a transport implementation after the user enables the local bridge.
 * Raw code execution and arbitrary console access are intentionally excluded.
 */
export type StudioSoftware = "unreal" | "blender";
export type StudioTransport = "local-http-mcp" | "local-http-bridge";
export type StudioOperation =
  | "scene.inspect"
  | "scene.create"
  | "scene.transform"
  | "asset.import"
  | "asset.export"
  | "material.create"
  | "animation.inspect"
  | "animation.create"
  | "render.preview"
  | "blueprint.inspect"
  | "blueprint.edit"
  | "geometry.create"
  | "mesh.validate";

export interface SoftwareStudioAdapter {
  id: StudioSoftware;
  displayName: string;
  transport: StudioTransport;
  endpoint: string | null;
  experimental: boolean;
  allowedOperations: readonly StudioOperation[];
  blockedToolPatterns: readonly string[];
}

const COMMON_BLOCKED = Object.freeze([
  "execute_python", "python_exec", "run_python", "exec_command",
  "shell", "terminal", "console", "eval", "arbitrary_code"
]);

export const SOFTWARE_STUDIO_ADAPTERS: Readonly<Record<StudioSoftware, SoftwareStudioAdapter>> = Object.freeze({
  unreal: Object.freeze({
    id: "unreal",
    displayName: "Unreal Engine",
    transport: "local-http-mcp",
    endpoint: "http://127.0.0.1:8000/mcp",
    experimental: true,
    allowedOperations: Object.freeze([
      "scene.inspect", "scene.create", "scene.transform", "asset.import",
      "asset.export", "material.create", "animation.inspect", "animation.create",
      "render.preview", "blueprint.inspect", "blueprint.edit"
    ] as StudioOperation[]),
    blockedToolPatterns: COMMON_BLOCKED
  }),
  blender: Object.freeze({
    id: "blender",
    displayName: "Blender",
    transport: "local-http-mcp",
    endpoint: "http://127.0.0.1:43127/mcp/blender",
    experimental: true,
    allowedOperations: Object.freeze([
      "scene.inspect", "scene.create", "scene.transform", "asset.import",
      "asset.export", "material.create", "animation.inspect", "animation.create",
      "render.preview", "geometry.create", "mesh.validate"
    ] as StudioOperation[]),
    blockedToolPatterns: COMMON_BLOCKED
  })
});

export interface StudioConnectionConfig {
  software: StudioSoftware;
  endpoint: string;
  userEnabled: boolean;
}

export type StudioAuthorization =
  | { allowed: true; requiresApproval: boolean; endpoint: string }
  | { allowed: false; reason: "disabled" | "non-local-endpoint" | "operation-not-allowlisted" | "blocked-tool" };

const MUTATING_OPERATIONS = new Set<StudioOperation>([
  "scene.create", "scene.transform", "asset.import", "asset.export",
  "material.create", "animation.create", "blueprint.edit", "geometry.create"
]);

/** Accept only loopback HTTP(S) addresses; no LAN, public, DNS or credentialed URLs. */
export function isLoopbackStudioEndpoint(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    if (url.username || url.password || url.search || url.hash) return false;
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    return false;
  }
}

export function authorizeStudioOperation(
  config: StudioConnectionConfig,
  operation: StudioOperation,
  canonicalActionId: string
): StudioAuthorization {
  if (!config.userEnabled) return { allowed: false, reason: "disabled" };
  if (!isLoopbackStudioEndpoint(config.endpoint)) return { allowed: false, reason: "non-local-endpoint" };
  const adapter = SOFTWARE_STUDIO_ADAPTERS[config.software];
  if (!adapter.allowedOperations.includes(operation)) return { allowed: false, reason: "operation-not-allowlisted" };
  // Only Omini-owned canonical action IDs may cross this boundary. The host
  // maps these IDs to discovered upstream MCP tool names; model-supplied raw
  // tool names are never accepted here.
  if (canonicalActionId !== operation) return { allowed: false, reason: "blocked-tool" };
  const normalized = canonicalActionId.toLowerCase().replace(/[^a-z0-9_.]/g, "_");
  if (adapter.blockedToolPatterns.some(pattern => normalized.includes(pattern))) {
    return { allowed: false, reason: "blocked-tool" };
  }
  return {
    allowed: true,
    requiresApproval: MUTATING_OPERATIONS.has(operation),
    endpoint: config.endpoint
  };
}

/**
 * Unreal executes MCP tool calls on the editor/game thread. This queue keeps
 * calls sequential and prevents overlapping editor mutations from Omini.
 */
export class SequentialStudioCallQueue {
  private tail: Promise<unknown> = Promise.resolve();
  private pending = 0;

  get size(): number { return this.pending; }

  run<T>(task: () => Promise<T>): Promise<T> {
    this.pending += 1;
    const result = this.tail.then(task);
    this.tail = result.then(
      () => { this.pending -= 1; },
      () => { this.pending -= 1; }
    );
    return result;
  }
}
