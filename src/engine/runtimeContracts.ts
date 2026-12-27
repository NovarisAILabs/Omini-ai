/**
 * Engine-neutral contracts for Omini runtime integrations.
 *
 * The project manifest deliberately contains no Three.js, PlayCanvas, Babylon.js,
 * or Godot types. Engine-specific payloads belong in namespaced extensions.
 */

export type RuntimeTarget = 'web' | 'mobile-web' | 'desktop' | 'native';

export type RuntimeAvailability = 'stable' | 'experimental' | 'unavailable';

export interface OminiProjectManifest {
  schemaVersion: number;
  projectId: string;
  title: string;
  description?: string;
  /** Genre is descriptive metadata, not a closed engine enum. */
  genre?: string;
  targetProfiles: RuntimeTarget[];
  /** Only capabilities required by this project should be requested. */
  requiredCapabilities: string[];
  optionalCapabilities?: string[];
  /** Provider/runtime-specific data must be namespaced, e.g. "omini.three". */
  extensions?: Record<string, unknown>;
}

export interface RuntimeCapabilityDescriptor {
  id: string;
  version: string;
  description: string;
  availability: RuntimeAvailability;
  optionalDependencies?: string[];
}

export interface RuntimeDiagnostics {
  adapterId: string;
  adapterVersion: string;
  state: 'created' | 'loading' | 'ready' | 'running' | 'paused' | 'error' | 'disposed';
  fps?: number;
  frameTimeMs?: number;
  memoryBytes?: number;
  warnings: string[];
  errors: string[];
  metadata?: Record<string, string | number | boolean | null>;
}

export interface RuntimeInputEvent {
  action: string;
  value: number | boolean | string;
  device: 'keyboard' | 'mouse' | 'touch' | 'gamepad' | 'other';
  timestamp: number;
}

export interface RuntimeHostServices {
  /** Resolve an asset by stable Omini asset ID. Implementations may use local or remote storage. */
  resolveAsset(assetId: string): Promise<Blob | ArrayBuffer | string | null>;
  /** Subscribe to normalized input actions. */
  subscribeInput?(listener: (event: RuntimeInputEvent) => void): () => void;
  /** Report non-fatal runtime diagnostics to the host UI/logging system. */
  reportDiagnostic?(level: 'info' | 'warning' | 'error', message: string): void;
}

export interface RuntimeSession {
  load(project: OminiProjectManifest): Promise<void>;
  start(): Promise<void> | void;
  pause(): void;
  resume(): void;
  resize?(width: number, height: number, pixelRatio?: number): void;
  updateSettings?(settings: Record<string, unknown>): void;
  getDiagnostics(): RuntimeDiagnostics;
  dispose(): Promise<void> | void;
}

export interface RuntimeAdapter {
  id: string;
  version: string;
  displayName: string;
  description: string;
  supportedTargets: RuntimeTarget[];
  capabilities: RuntimeCapabilityDescriptor[];
  availability: RuntimeAvailability;
  /** Create a new isolated runtime session. The adapter owns its session resources. */
  createSession(host: RuntimeHostServices): Promise<RuntimeSession> | RuntimeSession;
}

export interface RuntimeAdapterRequirement {
  target: RuntimeTarget;
  requiredCapabilities: string[];
  optionalCapabilities?: string[];
  preferredAdapterId?: string;
}

export type RuntimeResolution =
  | { ok: true; adapter: RuntimeAdapter; missingOptionalCapabilities: string[] }
  | { ok: false; reason: 'no-compatible-adapter'; candidates: string[]; missingCapabilities: string[] };
