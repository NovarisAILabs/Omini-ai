import type {
  RuntimeAdapter,
  RuntimeHostServices,
  RuntimeSession,
} from './runtimeContracts';

export interface ThreeViewportLifecycle {
  onLoad?: () => Promise<void> | void;
  onStart: () => Promise<void> | void;
  onPause: () => void;
  onResume: () => void;
  onResize?: (width: number, height: number, pixelRatio?: number) => void;
  onDispose: () => Promise<void> | void;
  getDiagnostics?: () => { fps?: number; frameTimeMs?: number; warnings?: string[]; errors?: string[] };
}

/** Bridges an existing Three.js viewport into the engine-neutral runtime lifecycle. */
export function createThreeRuntimeAdapter(
  createLifecycle: (host: RuntimeHostServices) => ThreeViewportLifecycle,
): RuntimeAdapter {
  return {
    id: 'omini.three.webgl',
    version: '1.0.0',
    displayName: 'Omini Three.js Runtime',
    description: 'The current WebGL preview runtime, exposed through Omini runtime contracts.',
    supportedTargets: ['web', 'mobile-web', 'desktop'],
    availability: 'stable',
    capabilities: [
      { id: '3d-rendering', version: '1.0.0', description: 'Three.js WebGL scene rendering.', availability: 'stable' },
      { id: 'gltf-assets', version: '1.0.0', description: 'GLTF/GLB scene asset loading.', availability: 'stable' },
      { id: 'post-processing', version: '1.0.0', description: 'Optional composer-based post-processing.', availability: 'stable' },
      { id: 'bvh-raycast', version: '1.0.0', description: 'Optional three-mesh-bvh raycast acceleration.', availability: 'stable' },
    ],
    async createSession(host): Promise<RuntimeSession> {
      const lifecycle = createLifecycle(host);
      let state: 'created' | 'loading' | 'ready' | 'running' | 'paused' | 'disposed' | 'error' = 'created';
      let warnings: string[] = [];
      let errors: string[] = [];
      return {
        async load() {
          if (state === 'disposed') throw new Error('Cannot load a disposed Three.js runtime session.');
          state = 'loading';
          try {
            await lifecycle.onLoad?.();
            state = 'ready';
          } catch (error) {
            state = 'error';
            errors = [error instanceof Error ? error.message : String(error)];
            host.reportDiagnostic?.('error', errors[0]);
            throw error;
          }
        },
        async start() {
          if (state !== 'ready' && state !== 'paused') throw new Error(`Cannot start Three.js runtime from state: ${state}`);
          await lifecycle.onStart();
          state = 'running';
        },
        pause() {
          if (state !== 'running') return;
          lifecycle.onPause();
          state = 'paused';
        },
        resume() {
          if (state !== 'paused') return;
          lifecycle.onResume();
          state = 'running';
        },
        resize(width, height, pixelRatio) {
          if (state !== 'disposed') lifecycle.onResize?.(width, height, pixelRatio);
        },
        getDiagnostics() {
          const details = lifecycle.getDiagnostics?.();
          warnings = details?.warnings ?? warnings;
          errors = details?.errors ?? errors;
          return {
            adapterId: 'omini.three.webgl',
            adapterVersion: '1.0.0',
            state,
            fps: details?.fps,
            frameTimeMs: details?.frameTimeMs,
            warnings: [...warnings],
            errors: [...errors],
          };
        },
        async dispose() {
          if (state === 'disposed') return;
          await lifecycle.onDispose();
          state = 'disposed';
        },
      };
    },
  };
}
