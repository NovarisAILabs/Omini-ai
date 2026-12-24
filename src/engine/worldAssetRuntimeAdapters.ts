import * as THREE from 'three';
import type { AssetRuntimeAdapter, AssetRuntimeContext } from './assetRuntimeValidation';
import type { ImportedPhysicsDescriptor, ImportedAssetPhysicsWorld } from './importedAssetPhysics';
import type { NpcNavigationSystem } from './npcNavigation';
import { selectAssetAnimationClip } from './assetIntelligence';

export interface WorldAssetAdapterServices {
  registerPhysics: (id: string, object: THREE.Object3D, descriptor: ImportedPhysicsDescriptor) => void;
  removePhysics: (id: string) => void;
  navigation: NpcNavigationSystem;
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
        const direction = services.navigation.getHeading?.(assetId);
        if (direction !== undefined && Number.isFinite(direction)) object.rotation.y = direction;
      },
      dispose: ({ assetId }) => services.navigation.remove(assetId),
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
      id: 'vehicle-control',
      initialize: ({ object }) => {
        // Preserve verified wheel-node evidence for a future vehicle controller;
        // do not pretend wheel physics exists until a controller is registered.
        object.userData.ominiVehicleEvidence = {
          wheelNodes: [] as string[],
          controller: 'not-installed',
        };
        object.traverse(node => {
          if (/wheel|tire|tyre/i.test(node.name)) object.userData.ominiVehicleEvidence.wheelNodes.push(node.name);
        });
      },
    },
    {
      id: 'hinge-interaction',
      initialize: ({ object }) => {
        object.userData.ominiHingeEvidence = {
          candidate: true,
          controller: 'not-installed',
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
