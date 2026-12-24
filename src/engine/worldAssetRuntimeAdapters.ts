import * as THREE from 'three';
import type { AssetRuntimeAdapter } from './assetRuntimeValidation';
import type { ImportedPhysicsDescriptor } from './importedAssetPhysics';
import type { NpcNavigationSystem } from './npcNavigation';
import { selectAssetAnimationClip } from './assetIntelligence';

export interface WorldAssetAdapterServices {
  registerPhysics: (id: string, object: THREE.Object3D, descriptor: ImportedPhysicsDescriptor) => void;
  removePhysics: (id: string) => void;
  navigation: NpcNavigationSystem;
  applyVehicleInput?: (id: string, throttle: number, steering: number, deltaSeconds: number) => boolean;
}

function getDescriptor(object: THREE.Object3D): any {
  return object.userData.ominiAssetIntelligence || {};
}

function getAnimationClips(object: THREE.Object3D): THREE.AnimationClip[] {
  const clips: THREE.AnimationClip[] = [];
  object.traverse(node => {
    const stored = node.userData.ominiAnimationClips;
    if (Array.isArray(stored)) {
      for (const clip of stored) if (clip && typeof clip.name === 'string') clips.push(clip);
    }
  });
  return clips;
}

/** Concrete adapters that bridge the universal registry to existing Omini runtime systems. */
export function createWorldAssetRuntimeAdapters(services: WorldAssetAdapterServices): AssetRuntimeAdapter[] {
  const mixers = new Map<string, THREE.AnimationMixer>();
  return [
    {
      id: 'physics-body',
      initialize: ({ assetId, object }) => {
        const descriptor = getDescriptor(object);
        if (descriptor.physics && descriptor.colliderBounds) {
          services.registerPhysics(assetId, object, descriptor as ImportedPhysicsDescriptor);
        }
      },
      dispose: ({ assetId }) => services.removePhysics(assetId),
    },
    {
      id: 'animation-player',
      initialize: ({ assetId, object }) => {
        const clips = getAnimationClips(object);
        if (!clips.length) return;
        const descriptor = getDescriptor(object);
        const names = clips.map(clip => clip.name);
        const selectedName = descriptor.selectedAnimation ||
          selectAssetAnimationClip(names, descriptor.animationPreference || 'idle');
        const clip = clips.find(candidate => candidate.name === selectedName) || clips[0];
        const mixer = new THREE.AnimationMixer(object);
        mixer.clipAction(clip).play();
        mixers.set(assetId, mixer);
      },
      update: ({ assetId, deltaSeconds }) => mixers.get(assetId)?.update(deltaSeconds),
      dispose: ({ assetId }) => {
        const mixer = mixers.get(assetId);
        mixer?.stopAllAction();
        mixer?.uncacheRoot(mixer.getRoot());
        mixers.delete(assetId);
      },
    },
    {
      id: 'character-navigation',
      initialize: ({ assetId, object }) => {
        const descriptor = getDescriptor(object);
        const attitude = typeof descriptor.attitude === 'string' ? descriptor.attitude : 'neutral';
        services.navigation.register(assetId, [object.position.x, object.position.y, object.position.z], attitude);
      },
      update: ({ assetId, object }) => {
        const position = services.navigation.getPosition(assetId);
        if (!position) return;
        object.position.x = position[0];
        object.position.z = position[2];
      },
      dispose: ({ assetId }) => services.navigation.remove(assetId),
    },

    {
      id: 'vehicle-control',
      initialize: ({ object }) => {
        const wheels: THREE.Object3D[] = [];
        object.traverse(node => {
          if (node !== object && /wheel|tire|tyre/i.test(node.name)) wheels.push(node);
        });
        object.userData.ominiVehicleRuntime = { wheels, speed: 0 };
        object.userData.ominiVehicleInput ||= { throttle: 0, steering: 0 };
        object.userData.ominiInteraction = {
          enabled: true, kind: 'vehicle',
          actions: ['drive', 'brake', 'steer'],
          source: 'verified-wheel-node-evidence',
        };
      },
      update: ({ assetId, object, deltaSeconds }) => {
        const runtime = object.userData.ominiVehicleRuntime;
        const input = object.userData.ominiVehicleInput || {};
        if (!runtime) return;
        const throttle = Number.isFinite(input.throttle) ? input.throttle : 0;
        const steering = Number.isFinite(input.steering) ? input.steering : 0;
        services.applyVehicleInput?.(assetId, throttle, steering, deltaSeconds);
        for (const wheel of runtime.wheels as THREE.Object3D[]) {
          wheel.rotation.x += throttle * deltaSeconds * 7;
          if (/front|steer/i.test(wheel.name)) wheel.rotation.y = steering * 0.38;
        }
      },
      dispose: ({ object }) => {
        delete object.userData.ominiVehicleRuntime;
        delete object.userData.ominiVehicleInput;
      },
    },
    {
      id: 'hinge-interaction',
      initialize: ({ object }) => {
        const hinges: Array<{ pivot: THREE.Group; target: number; current: number }> = [];
        object.updateMatrixWorld(true);
        object.traverse(node => {
          const candidate = node as THREE.Mesh;
          if (candidate === object || !candidate.isMesh || !/door|gate|hatch|leaf/i.test(candidate.name)) return;
          const parent = candidate.parent;
          if (!parent) return;
          const geometry = candidate.geometry;
          if (!geometry.boundingBox) geometry.computeBoundingBox();
          const bounds = geometry.boundingBox;
          if (!bounds) return;
          const pivot = new THREE.Group();
          pivot.name = candidate.name + '__omini_hinge';
          const localPivot = new THREE.Vector3(bounds.min.x, bounds.min.y, (bounds.min.z + bounds.max.z) / 2);
          parent.add(pivot);
          pivot.position.copy(localPivot);
          parent.updateMatrixWorld(true);
          pivot.attach(candidate);
          hinges.push({ pivot, target: 0, current: 0 });
        });
        object.userData.ominiHinges = hinges;
        object.userData.ominiInteraction = {
          enabled: hinges.length > 0,
          kind: 'hinged-object',
          actions: hinges.length ? ['open', 'close', 'toggle'] : [],
          requestedOpen: false,
          source: 'verified-door-node-and-mesh-evidence',
        };
      },
      update: ({ object, deltaSeconds }) => {
        const interaction = object.userData.ominiInteraction;
        const hinges = object.userData.ominiHinges as Array<{ pivot: THREE.Group; target: number; current: number }> | undefined;
        if (!interaction || !hinges?.length) return;
        const target = interaction.requestedOpen ? Math.PI / 2 : 0;
        for (const hinge of hinges) {
          hinge.target = target;
          hinge.current = THREE.MathUtils.damp(hinge.current, hinge.target, 7, deltaSeconds);
          hinge.pivot.rotation.y = hinge.current;
        }
      },
      dispose: ({ object }) => {
        const hinges = object.userData.ominiHinges as Array<{ pivot: THREE.Group }> | undefined;
        hinges?.forEach(hinge => {
          const parent = hinge.pivot.parent;
          if (!parent) return;
          const children = [...hinge.pivot.children];
          children.forEach(child => parent.attach(child));
          parent.remove(hinge.pivot);
        });
        delete object.userData.ominiHinges;
      },
    },
    {
      id: 'generic-interaction',
      initialize: ({ object }) => {
        const descriptor = getDescriptor(object);
        object.userData.ominiInteraction = {
          enabled: true,
          kind: descriptor.kind || 'prop',
          actions: descriptor.interaction?.actions || ['inspect'],
          source: 'inferred-asset-capability',
        };
      },
    },
    {
      id: 'foliage-motion',
      initialize: ({ object }) => {
        object.userData.ominiFoliageMotion = { enabled: true, amplitude: 0.025, frequency: 0.8 };
      },
      update: ({ object, deltaSeconds }) => {
        const data = object.userData.ominiFoliageMotion;
        if (!data?.enabled) return;
        const phase = (object.userData.ominiFoliagePhase || 0) + deltaSeconds * data.frequency;
        object.userData.ominiFoliagePhase = phase;
        object.rotation.z = Math.sin(phase) * data.amplitude;
      },
    },
  ];
}
