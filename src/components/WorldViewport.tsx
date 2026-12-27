import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type {
  CameraMode,
  CsgRecipe,
  GameHudState,
  ImportedGlbAsset,
  LightingPreset,
  NpcProfile,
  RemotePlayer,
  SpawnedProp,
  WorldSpec,
} from '../lib/types';
import { HERO_BACKDROP_URL } from '../lib/blueprints';
import {
  buildAssetFromParts,
  buildCharacterModel,
  buildWorldStructure,
  createContactShadowTexture,
  createTerrainTexture,
  detectSoftwareGl,
  groundHeightAt,
  type AnimatedPartEntry,
} from '../engine/proceduralAssets';
import { buildCsgMesh } from '../engine/csgSculptor';
import { gameAudio } from '../engine/audioEngine';
import { NpcNavigationSystem } from '../engine/npcNavigation';
import { resolveWorldStructureAsset } from '../engine/worldAssetResolver';
import { selectAssetAnimationClip } from '../engine/assetIntelligence';
import { analyzeImportedAssetRuntime } from '../engine/universalAssetPipeline';
import { ImportedAssetPhysicsWorld } from '../engine/importedAssetPhysics';
import { AssetRuntimeAdapterRegistry, validateImportedAssetRuntime } from '../engine/assetRuntimeValidation';
import { createWorldAssetRuntimeAdapters } from '../engine/worldAssetRuntimeAdapters';
import { prepareRaycastAcceleration } from '../engine/threeBvh';
import { getRenderBudget } from '../engine/renderOptimization';
import { compactStaticMeshes } from '../engine/threeSceneOptimization';
import { RuntimeAdapterRegistry } from '../engine/runtimeRegistry';
import { createThreeRuntimeAdapter } from '../engine/threeRuntimeAdapter';
import type { RuntimeSession, OminiProjectManifest } from '../engine/runtimeContracts';

interface ProjectedLabel {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  y: number;
  visible: boolean;
  kind: 'npc' | 'player';
  speaking?: boolean;
  attitude?: string;
}

export interface SpawnedCsgProp {
  id: string;
  recipe: CsgRecipe;
  position: [number, number, number];
}

interface WorldViewportProps {
  world: WorldSpec;
  cameraMode: CameraMode;
  lightingPreset: LightingPreset;
  remotePlayers: RemotePlayer[];
  spawnedProps: SpawnedProp[];
  csgProps: SpawnedCsgProp[];
  importedGlbs: ImportedGlbAsset[];
  hdriUrl: string | null;
  groundTextureUrl: string | null;
  playMode: boolean;
  gameResetToken: number;
  selectedNpcId: string | null;
  onSelectNpc: (npcId: string) => void;
  onPlayerMove: (position: [number, number, number], rotationY: number) => void;
  onGameHudUpdate: (hud: GameHudState) => void;
}

const _vec3 = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _proj = new THREE.Vector3();

function getPresetLightOverrides(preset: LightingPreset, world: WorldSpec) {
  switch (preset) {
    case 'dawn':
      return { sky: '#c9b493', fog: '#c9b493', sun: '#ffd89c', intensity: 2.35, hemiSky: '#9ec1e0', hemiGround: '#4a3d2d' };
    case 'zenith':
      return { sky: '#9cb5cc', fog: '#a9bed1', sun: '#fff4dc', intensity: 2.7, hemiSky: '#b7d7f4', hemiGround: '#54514b' };
    case 'dusk':
      return { sky: '#49424b', fog: '#4c444d', sun: '#f0a25e', intensity: 1.9, hemiSky: '#717d9c', hemiGround: '#2f2624' };
    case 'obsidian':
      return { sky: '#181e28', fog: '#1a202c', sun: '#c9a66b', intensity: 1.65, hemiSky: '#4a5f7a', hemiGround: '#1a1c22' };
    default:
      return {
        sky: world.skyColor,
        fog: world.fogColor,
        sun: world.sunColor,
        intensity: world.sunIntensity,
        hemiSky: world.hemiSkyColor,
        hemiGround: world.hemiGroundColor,
      };
  }
}

export const WorldViewport: React.FC<WorldViewportProps> = ({
  world,
  cameraMode,
  lightingPreset,
  remotePlayers,
  spawnedProps,
  csgProps,
  importedGlbs,
  hdriUrl,
  groundTextureUrl,
  playMode,
  gameResetToken,
  selectedNpcId,
  onSelectNpc,
  onPlayerMove,
  onGameHudUpdate,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [labels, setLabels] = useState<ProjectedLabel[]>([]);

  const cameraModeRef = useRef(cameraMode);
  const selectedNpcRef = useRef(selectedNpcId);
  const onSelectNpcRef = useRef(onSelectNpc);
  const onPlayerMoveRef = useRef(onPlayerMove);
  const onGameHudRef = useRef(onGameHudUpdate);
  const worldRef = useRef(world);
  const remotePlayersRef = useRef(remotePlayers);
  const spawnedPropsRef = useRef(spawnedProps);
  const csgPropsRef = useRef(csgProps);
  const importedGlbsRef = useRef(importedGlbs);
  const lightingPresetRef = useRef(lightingPreset);
  const playModeRef = useRef(playMode);
  const hdriUrlRef = useRef(hdriUrl);
  const groundTexUrlRef = useRef(groundTextureUrl);

  const sceneHandlesRef = useRef<{
    rebuildWorld: (spec: WorldSpec) => void;
    applyLighting: (preset: LightingPreset, spec: WorldSpec) => void;
    syncProps: (props: SpawnedProp[]) => void;
    syncCsgProps: (items: SpawnedCsgProp[]) => void;
    syncGlbs: (items: ImportedGlbAsset[]) => void;
    syncPlayers: (players: RemotePlayer[]) => void;
    loadHdri: (url: string | null) => void;
    loadGroundTex: (url: string | null) => void;
    resetGame: (active: boolean) => void;
  } | null>(null);

  useEffect(() => { cameraModeRef.current = cameraMode; }, [cameraMode]);
  useEffect(() => { selectedNpcRef.current = selectedNpcId; }, [selectedNpcId]);
  useEffect(() => { onSelectNpcRef.current = onSelectNpc; }, [onSelectNpc]);
  useEffect(() => { onPlayerMoveRef.current = onPlayerMove; }, [onPlayerMove]);
  useEffect(() => { onGameHudRef.current = onGameHudUpdate; }, [onGameHudUpdate]);

  useEffect(() => {
    worldRef.current = world;
    sceneHandlesRef.current?.rebuildWorld(world);
    sceneHandlesRef.current?.syncGlbs(importedGlbsRef.current);
    sceneHandlesRef.current?.applyLighting(lightingPresetRef.current, world);
    if (playModeRef.current) sceneHandlesRef.current?.resetGame(true);
  }, [world]);

  useEffect(() => {
    lightingPresetRef.current = lightingPreset;
    if (!hdriUrlRef.current) {
      sceneHandlesRef.current?.applyLighting(lightingPreset, worldRef.current);
    }
  }, [lightingPreset]);

  useEffect(() => {
    spawnedPropsRef.current = spawnedProps;
    sceneHandlesRef.current?.syncProps(spawnedProps);
  }, [spawnedProps]);

  useEffect(() => {
    csgPropsRef.current = csgProps;
    sceneHandlesRef.current?.syncCsgProps(csgProps);
  }, [csgProps]);

  useEffect(() => {
    importedGlbsRef.current = importedGlbs;
    sceneHandlesRef.current?.rebuildWorld(worldRef.current);
    sceneHandlesRef.current?.syncGlbs(importedGlbs);
  }, [importedGlbs]);

  useEffect(() => {
    remotePlayersRef.current = remotePlayers;
    sceneHandlesRef.current?.syncPlayers(remotePlayers);
  }, [remotePlayers]);

  useEffect(() => {
    hdriUrlRef.current = hdriUrl;
    sceneHandlesRef.current?.loadHdri(hdriUrl);
  }, [hdriUrl]);

  useEffect(() => {
    groundTexUrlRef.current = groundTextureUrl;
    sceneHandlesRef.current?.loadGroundTex(groundTextureUrl);
  }, [groundTextureUrl]);

  useEffect(() => {
    playModeRef.current = playMode;
    sceneHandlesRef.current?.resetGame(playMode);
  }, [playMode, gameResetToken]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderBudget = getRenderBudget(isSoftwareGl ? 'low' : 'high');
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, renderBudget.maxPixelRatio));
    renderer.shadowMap.enabled = renderBudget.enableShadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const onLost = (e: Event) => { e.preventDefault(); setContextLost(true); };
    const onRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(worldRef.current.skyColor);
    scene.fog = new THREE.FogExp2(worldRef.current.fogColor, worldRef.current.fogDensity);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const defaultEnvTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = defaultEnvTex;
    let activeHdriEnvTex: THREE.Texture | null = null;

    const camera = new THREE.PerspectiveCamera(
      54,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.2,
      260,
    );
    camera.position.set(14, 10.5, 22);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 2.2, -3);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minDistance = 4;
    controls.maxDistance = 68;
    controls.update();

    const sunLight = new THREE.DirectionalLight(worldRef.current.sunColor, worldRef.current.sunIntensity);
    sunLight.position.set(34, 42, 26);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 4;
    sunLight.shadow.camera.far = 140;
    sunLight.shadow.camera.left = -45;
    sunLight.shadow.camera.right = 45;
    sunLight.shadow.camera.top = 45;
    sunLight.shadow.camera.bottom = -45;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.03;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#b9d4f2', 0.65);
    rimLight.position.set(-28, 18, -32);
    scene.add(rimLight);

    const hemiLight = new THREE.HemisphereLight(
      worldRef.current.hemiSkyColor,
      worldRef.current.hemiGroundColor,
      0.95,
    );
    scene.add(hemiLight);

    const contactShadowTex = createContactShadowTexture();
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const worldGroup = new THREE.Group();
    const propsGroup = new THREE.Group();
    const csgGroup = new THREE.Group();
    const glbGroup = new THREE.Group();
    const playersGroup = new THREE.Group();
    const gameGroup = new THREE.Group();
    scene.add(worldGroup, propsGroup, csgGroup, glbGroup, playersGroup, gameGroup);

    let terrainMeshRef: THREE.Mesh | null = null;
    let animatedParts: AnimatedPartEntry[] = [];
    const npcEntries = new Map<string, { group: THREE.Group; ring: THREE.Mesh; profile: NpcProfile; hitMesh: THREE.Mesh }>();
    const npcNavigation = new NpcNavigationSystem();
    const playerEntries = new Map<string, { group: THREE.Group; ring: THREE.Mesh; targetPos: THREE.Vector3; targetRotY: number }>();
    const propEntries = new Map<string, THREE.Group>();
    const csgEntries = new Map<string, THREE.Group>();
    const glbEntries = new Map<string, THREE.Group>();
    let physicsWorld: ImportedAssetPhysicsWorld | null = null;
    let physicsDisposed = false;
    const physicsAssetQueue = new Map<string, { position: [number, number, number]; rotationY: number; descriptor: any }>();
    const physicsVisualEntries = new Map<string, THREE.Object3D>();
    const syncPhysicsAsset = (id: string, position: [number, number, number], rotationY: number, descriptor: any) => {
      physicsAssetQueue.set(id, { position, rotationY, descriptor });
      physicsWorld?.syncAsset(id, position, rotationY, descriptor);
    };
    const assetRuntimeRegistry = new AssetRuntimeAdapterRegistry();
    const assetRuntimeSessions = new Map<string, { update: (deltaSeconds: number) => void; dispose: () => void }>();
    for (const adapter of createWorldAssetRuntimeAdapters({
      registerPhysics: (id, object, descriptor) => {
        physicsVisualEntries.set(id, object);
        syncPhysicsAsset(id, [object.position.x, object.position.y, object.position.z], object.rotation.y, descriptor);
      },
      removePhysics: (id) => {
        physicsWorld?.removeAsset(id);
        physicsAssetQueue.delete(id);
        physicsVisualEntries.delete(id);
      },
      navigation: npcNavigation,
      applyVehicleInput: (id, throttle, steering, deltaSeconds) =>
        physicsWorld?.applyVehicleInput(id, throttle, steering, deltaSeconds) ?? false,
    })) assetRuntimeRegistry.register(adapter);
    const disposeAssetRuntime = (id: string) => {
      assetRuntimeSessions.get(id)?.dispose();
      assetRuntimeSessions.delete(id);
    };
    const raycastTargets: THREE.Object3D[] = [];

    // Game runtime state
    interface Collectible { mesh: THREE.Group; baseY: number; collected: boolean }
    interface Drone { mesh: THREE.Group; originX: number; originZ: number; phase: number; radius: number; hp: number; alive: boolean }
    interface Bolt { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }
    const collectibles: Collectible[] = [];
    const drones: Drone[] = [];
    const bolts: Bolt[] = [];
    const gameStats = {
      active: false,
      score: 0,
      health: 100,
      maxHealth: 100,
      collected: 0,
      totalCollectibles: 6,
      dronesDestroyed: 0,
      totalDrones: 4,
      elapsedSec: 0,
      status: 'idle' as GameHudState['status'],
      damageCooldown: 0,
      jumpVel: 0,
      grounded: true,
    };

    const emitHud = () => {
      onGameHudRef.current({
        active: gameStats.active,
        score: gameStats.score,
        health: gameStats.health,
        maxHealth: gameStats.maxHealth,
        collected: gameStats.collected,
        totalCollectibles: gameStats.totalCollectibles,
        dronesDestroyed: gameStats.dronesDestroyed,
        totalDrones: gameStats.totalDrones,
        elapsedSec: Math.floor(gameStats.elapsedSec),
        status: gameStats.status,
      });
    };

    const clearGroup = (g: THREE.Group) => {
      while (g.children.length > 0) {
        const child = g.children[0];
        g.remove(child);
        child.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const m = obj as THREE.Mesh;
            if (Array.isArray(m.material)) {
              m.material.forEach((mat) => mat.dispose());
            } else if (m.material) {
              const mat = m.material as THREE.MeshStandardMaterial;
              if (mat.map && mat.map !== contactShadowTex) mat.map.dispose();
              mat.dispose();
            }
          }
        });
      }
    };

    const addContactShadow = (parent: THREE.Group, radius: number, x: number, y: number, z: number) => {
      const mat = new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(x, y + 0.04, z);
      parent.add(plane);
    };

    const loadGroundTex = (url: string | null) => {
      if (!terrainMeshRef) return;
      const mat = terrainMeshRef.material as THREE.MeshStandardMaterial;
      if (!url) {
        const tex = createTerrainTexture(worldRef.current.groundColor, worldRef.current.secondaryGroundColor, maxAniso);
        if (mat.map) mat.map.dispose();
        mat.map = tex;
        mat.needsUpdate = true;
        return;
      }
      const loader = new THREE.TextureLoader();
      loader.setCrossOrigin('anonymous');
      loader.load(url, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(22, 22);
        tex.anisotropy = Math.min(8, maxAniso);
        if (mat.map) mat.map.dispose();
        mat.map = tex;
        mat.needsUpdate = true;
      });
    };

    const loadHdri = (url: string | null) => {
      if (!url) {
        if (activeHdriEnvTex) {
          activeHdriEnvTex.dispose();
          activeHdriEnvTex = null;
        }
        scene.environment = defaultEnvTex;
        const cfg = getPresetLightOverrides(lightingPresetRef.current, worldRef.current);
        scene.background = new THREE.Color(cfg.sky);
        return;
      }
      const rgbe = new RGBELoader();
      rgbe.setCrossOrigin('anonymous');
      rgbe.load(url, (tex) => {
        tex.mapping = THREE.EquirectangularReflectionMapping;
        const env = pmrem.fromEquirectangular(tex).texture;
        tex.dispose();
        if (activeHdriEnvTex) activeHdriEnvTex.dispose();
        activeHdriEnvTex = env;
        scene.environment = env;
        scene.background = env;
      });
    };

    const resetGame = (active: boolean) => {
      clearGroup(gameGroup);
      collectibles.length = 0;
      drones.length = 0;
      bolts.length = 0;

      gameStats.active = active;
      gameStats.score = 0;
      gameStats.health = 100;
      gameStats.collected = 0;
      gameStats.dronesDestroyed = 0;
      gameStats.elapsedSec = 0;
      gameStats.damageCooldown = 0;
      gameStats.jumpVel = 0;
      gameStats.grounded = true;
      gameStats.status = active ? 'playing' : 'idle';

      if (active) {
        physicsWorld?.setCharacterPosition([camera.position.x, camera.position.y, camera.position.z]);
        const spec = worldRef.current;
        const spawnPositions: [number, number][] = [
          [-8, -10], [8, -10], [0, -18], [-15, 2], [14, 0], [0, 8],
        ];
        gameStats.totalCollectibles = spawnPositions.length;

        const coreMat = new THREE.MeshStandardMaterial({
          color: '#f5b84b',
          emissive: '#d99b38',
          emissiveIntensity: 1.6,
          roughness: 0.14,
          metalness: 0.85,
        });
        const ringMat = new THREE.MeshStandardMaterial({
          color: '#eef1f5',
          roughness: 0.25,
          metalness: 0.9,
        });

        spawnPositions.forEach(([cx, cz]) => {
          const g = new THREE.Group();
          const gy = groundHeightAt(cx, cz, spec.terrainAmplitude, spec.terrainFrequency);
          const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), coreMat);
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.06, 8, 24), ringMat);
          ring.rotation.x = Math.PI / 2;
          g.add(gem, ring);
          g.position.set(cx, gy + 1.5, cz);
          gameGroup.add(g);
          collectibles.push({ mesh: g, baseY: gy + 1.5, collected: false });
        });

        // Patrolling sentinel drones
        const droneCoords: [number, number, number][] = [
          [-10, -4, 5.5], [10, -6, 6.2], [0, -14, 7.0], [3, 4, 4.5],
        ];
        gameStats.totalDrones = droneCoords.length;

        droneCoords.forEach(([dx, dz, rad], idx) => {
          const dg = new THREE.Group();
          const hull = new THREE.Mesh(
            new THREE.SphereGeometry(0.72, 16, 12),
            new THREE.MeshStandardMaterial({ color: '#2b303a', roughness: 0.35, metalness: 0.88 }),
          );
          const eye = new THREE.Mesh(
            new THREE.BoxGeometry(0.6, 0.22, 0.3),
            new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 2.2 }),
          );
          eye.position.z = 0.62;
          const halo = new THREE.Mesh(
            new THREE.TorusGeometry(1.05, 0.08, 8, 24),
            new THREE.MeshStandardMaterial({ color: '#b58a3c', roughness: 0.3, metalness: 0.9 }),
          );
          halo.rotation.x = Math.PI / 2;
          dg.add(hull, eye, halo);
          const gy = groundHeightAt(dx, dz, spec.terrainAmplitude, spec.terrainFrequency);
          dg.position.set(dx, gy + 2.1, dz);
          gameGroup.add(dg);
          drones.push({ mesh: dg, originX: dx, originZ: dz, phase: idx * 1.5, radius: rad, hp: 1, alive: true });
        });

        camera.position.set(0, 3.2, 16);
        controls.target.set(0, 2.2, 0);
        controls.update();
      }

      emitHud();
    };

    const fireBlaster = () => {
      if (!gameStats.active || gameStats.status !== 'playing') return;
      gameAudio.playBlaster();
      camera.getWorldDirection(_forward);
      const boltGeo = new THREE.CylinderGeometry(0.08, 0.08, 1.35, 8);
      boltGeo.rotateX(Math.PI / 2);
      const boltMat = new THREE.MeshBasicMaterial({ color: '#f5b84b' });
      const bolt = new THREE.Mesh(boltGeo, boltMat);
      bolt.position.copy(camera.position).addScaledVector(_forward, 1.4);
      bolt.position.y -= 0.25;
      bolt.lookAt(bolt.position.clone().add(_forward));
      gameGroup.add(bolt);
      bolts.push({ mesh: bolt, vel: _forward.clone().multiplyScalar(38), life: 1.8 });
    };

    const rebuildWorld = (spec: WorldSpec) => {
      for (const id of [...assetRuntimeSessions.keys()]) {
        if (id.startsWith('structure:')) disposeAssetRuntime(id);
      }
      for (const id of [...physicsAssetQueue.keys()]) {
        if (!id.startsWith('structure:')) continue;
        disposeAssetRuntime(id);
        physicsWorld?.removeAsset(id);
        physicsAssetQueue.delete(id);
        physicsVisualEntries.delete(id);
      }
      clearGroup(worldGroup);
      animatedParts = [];
      npcNavigation.clear();
      npcEntries.clear();
      raycastTargets.length = 0;

      const terrainGeo = new THREE.PlaneGeometry(165, 165, 92, 92);
      terrainGeo.rotateX(-Math.PI / 2);
      const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        posAttr.setY(i, groundHeightAt(posAttr.getX(i), posAttr.getZ(i), spec.terrainAmplitude, spec.terrainFrequency));
      }
      terrainGeo.computeVertexNormals();
      const terrainTex = createTerrainTexture(spec.groundColor, spec.secondaryGroundColor, maxAniso);
      const terrainMat = new THREE.MeshStandardMaterial({ map: terrainTex, roughness: 0.9, metalness: 0.06 });
      terrainMeshRef = new THREE.Mesh(terrainGeo, terrainMat);
      terrainMeshRef.receiveShadow = true;
      worldGroup.add(terrainMeshRef);

      if (groundTexUrlRef.current) {
        loadGroundTex(groundTexUrlRef.current);
      }

      const plaza = new THREE.Mesh(
        new THREE.CylinderGeometry(10.5, 11.4, 0.28, 40),
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(spec.secondaryGroundColor).multiplyScalar(0.86),
          roughness: 0.78,
          metalness: 0.16,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        }),
      );
      plaza.position.set(0, -0.08, -2);
      plaza.receiveShadow = true;
      worldGroup.add(plaza);

      if (spec.waterLevel !== null) {
        const water = new THREE.Mesh(
          new THREE.PlaneGeometry(165, 165),
          new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(spec.waterColor || '#2a566b'),
            roughness: 0.12,
            metalness: 0.25,
            transparent: true,
            opacity: 0.78,
            clearcoat: 1,
          }),
        );
        water.rotation.x = -Math.PI / 2;
        water.position.y = spec.waterLevel;
        worldGroup.add(water);
      }

      const rockCount = Math.max(12, spec.rockCount);
      const rockInst = new THREE.InstancedMesh(
        new THREE.DodecahedronGeometry(0.95, 1),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.08 }),
        rockCount,
      );
      rockInst.castShadow = !isSoftwareGl;
      rockInst.receiveShadow = true;
      const baseRockColor = new THREE.Color(spec.rockColor);
      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();

      for (let i = 0; i < rockCount; i++) {
        const angle = (i / rockCount) * Math.PI * 2 + i * 0.618;
        const radius = 13 + ((i * 7.13) % 40);
        const rx = Math.cos(angle) * radius;
        const rz = Math.sin(angle) * radius;
        const ry = groundHeightAt(rx, rz, spec.terrainAmplitude, spec.terrainFrequency);
        const s = 0.65 + ((i * 19.3) % 100) / 55;
        dummy.position.set(rx, ry + s * 0.35, rz);
        dummy.rotation.set((i * 1.1) % 3, (i * 2.3) % 6, (i * 0.7) % 2);
        dummy.scale.set(s * 1.25, s * 0.78, s * 1.1);
        dummy.updateMatrix();
        rockInst.setMatrixAt(i, dummy.matrix);
        tint.copy(baseRockColor).offsetHSL(0, 0, ((i % 5) - 2) * 0.035);
        rockInst.setColorAt(i, tint);
      }
      rockInst.instanceMatrix.needsUpdate = true;
      if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
      rockInst.computeBoundingSphere();
      worldGroup.add(rockInst);

      if (spec.foliageCount > 0) {
        const count = spec.foliageCount;
        const trunks = new THREE.InstancedMesh(
          new THREE.CylinderGeometry(0.18, 0.28, 2.2, 8),
          new THREE.MeshStandardMaterial({ color: '#473628', roughness: 0.94, metalness: 0.02 }),
          count,
        );
        const leaves = new THREE.InstancedMesh(
          new THREE.ConeGeometry(1.4, 3.8, 7),
          new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.04 }),
          count,
        );
        const baseLeaf = new THREE.Color(spec.foliageColor);
        trunks.castShadow = !isSoftwareGl;
        leaves.castShadow = !isSoftwareGl;

        for (let i = 0; i < count; i++) {
          const angle = i * 2.39996;
          const radius = 15 + ((i * 5.3) % 36);
          const tx = Math.cos(angle) * radius;
          const tz = Math.sin(angle) * radius;
          const ty = groundHeightAt(tx, tz, spec.terrainAmplitude, spec.terrainFrequency);
          const sc = 0.85 + ((i * 3.7) % 10) * 0.06;

          dummy.position.set(tx, ty + 1.0 * sc, tz);
          dummy.rotation.set(0, angle, 0);
          dummy.scale.set(sc, sc, sc);
          dummy.updateMatrix();
          trunks.setMatrixAt(i, dummy.matrix);

          dummy.position.set(tx, ty + 3.2 * sc, tz);
          dummy.scale.set(sc, sc, sc);
          dummy.updateMatrix();
          leaves.setMatrixAt(i, dummy.matrix);

          tint.copy(baseLeaf).offsetHSL(((i % 3) - 1) * 0.02, 0, ((i % 4) - 1.5) * 0.03);
          leaves.setColorAt(i, tint);
        }
        trunks.instanceMatrix.needsUpdate = true;
        leaves.instanceMatrix.needsUpdate = true;
        if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
        trunks.computeBoundingSphere();
        leaves.computeBoundingSphere();
        worldGroup.add(trunks, leaves);
      }

      const structureLoader = new GLTFLoader();
      for (const s of spec.structures) {
        const built = buildWorldStructure(s);
        const gy = groundHeightAt(s.position[0], s.position[2], spec.terrainAmplitude, spec.terrainFrequency);
        const isFloating = s.archetype === 'monolith' && s.position[1] > 1.5;
        const y = isFloating ? gy + s.position[1] : gy;
        built.group.position.set(s.position[0], y, s.position[2]);
        built.group.rotation.y = s.rotationY;
        built.group.scale.setScalar(s.scale);
        worldGroup.add(built.group);
        animatedParts.push(...built.animated);
        addContactShadow(worldGroup, s.scale * 1.65, s.position[0], gy, s.position[2]);

        // Prefer a matching imported library model; keep the procedural build as a safe fallback.
        const selectedAsset = resolveWorldStructureAsset(s, importedGlbsRef.current);
        if (selectedAsset) {
          structureLoader.load(selectedAsset.url, (gltf) => {
            if (built.group.parent !== worldGroup) {
              gltf.scene.traverse((node) => {
                const mesh = node as THREE.Mesh;
                if (mesh.isMesh) {
                  mesh.geometry?.dispose();
                  const material = mesh.material;
                  if (Array.isArray(material)) material.forEach((entry) => entry.dispose());
                  else material?.dispose();
                }
              });
              return;
            }
            const model = gltf.scene;
            model.traverse((node) => {
              const mesh = node as THREE.Mesh;
              if (mesh.isMesh) {
                mesh.castShadow = !isSoftwareGl;
                mesh.receiveShadow = true;
              }
            });
            const bounds = new THREE.Box3().setFromObject(model);
            const size = bounds.getSize(new THREE.Vector3());
            const maxDim = Math.max(size.x, size.y, size.z, 0.01);
            model.scale.setScalar(4.2 / maxDim);
            model.updateMatrixWorld(true);
            const groundedBounds = new THREE.Box3().setFromObject(model);
            model.position.y -= groundedBounds.min.y;
            const importedBounds = new THREE.Box3().setFromObject(model);
            const importedCenter = importedBounds.getCenter(new THREE.Vector3());
            const importedSize = importedBounds.getSize(new THREE.Vector3());
            const assetRuntime = analyzeImportedAssetRuntime(
              model,
              selectedAsset.name,
              { category: selectedAsset.source?.category || '', tags: selectedAsset.source?.tags || [] },
              gltf.animations.map((clip) => clip.name),
            );
            const { evidence, understanding, plan: runtimePlan } = assetRuntime;
            const runtimeValidation = validateImportedAssetRuntime(runtimePlan, assetRuntimeRegistry);
            const intelligence = understanding.intelligence;
            const selectedAnimation = gltf.animations.length
              ? selectAssetAnimationClip(gltf.animations.map((clip) => clip.name), intelligence.animationPreference)
              : undefined;
            const runtimeDescriptor = {
              kind: intelligence.kind,
              behaviours: intelligence.behaviours,
              capabilities: understanding.capabilities,
              adapters: runtimePlan.adapters,
              validation: runtimeValidation,
              confidence: understanding.confidence,
              warnings: runtimeValidation.warnings,
              evidence: understanding.evidence,
              physics: runtimePlan.physics,
              animationPreference: intelligence.animationPreference,
              selectedAnimation,
              interaction: intelligence.interaction,
              colliderBounds: {
                center: [importedCenter.x * s.scale, importedCenter.y * s.scale, importedCenter.z * s.scale],
                halfExtents: [Math.max(0.05, importedSize.x * s.scale / 2), Math.max(0.05, importedSize.y * s.scale / 2), Math.max(0.05, importedSize.z * s.scale / 2)],
              },
            };
            model.userData.ominiAssetIntelligence = runtimeDescriptor;
            const importedGroup = new THREE.Group();
            importedGroup.userData.ominiAssetIntelligence = runtimeDescriptor;
            importedGroup.userData.ominiAnimationClips = gltf.animations;
            importedGroup.position.set(s.position[0], y, s.position[2]);
            importedGroup.rotation.y = s.rotationY;
            importedGroup.scale.setScalar(s.scale);
            importedGroup.add(model);
            physicsVisualEntries.set(`structure:${s.id}`, importedGroup);
            const session = assetRuntimeRegistry.createSession(`structure:${s.id}`, importedGroup, runtimePlan);
            assetRuntimeSessions.set(`structure:${s.id}`, session);
            worldGroup.remove(built.group);
            worldGroup.add(importedGroup);
          }, undefined, (error) => {
            console.warn('[World assets] Imported model failed to load; keeping procedural fallback.', error);
          });
        }
      }

      npcNavigation.setObstacles(spec.structures.map((structure) => ({
        position: structure.position,
        radius: Math.max(1.5, structure.scale * 2.2),
      })));

      for (const npc of spec.npcs) {
        const { group, speakingRing } = buildCharacterModel(npc.armorColor, npc.accentColor, true);
        const ny = groundHeightAt(npc.position[0], npc.position[2], spec.terrainAmplitude, spec.terrainFrequency);
        group.position.set(npc.position[0], ny, npc.position[2]);
        group.lookAt(0, ny, 14);
        const hitMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.95, 0.95, 2.5, 8),
          new THREE.MeshBasicMaterial({ visible: false }),
        );
        hitMesh.position.y = 1.25;
        hitMesh.userData = { npcId: npc.id };
        group.add(hitMesh);
        raycastTargets.push(hitMesh);
        worldGroup.add(group);
        addContactShadow(worldGroup, 0.85, npc.position[0], ny, npc.position[2]);
        npcEntries.set(npc.id, { group, ring: speakingRing, profile: npc, hitMesh });
        npcNavigation.register(npc.id, [npc.position[0], ny, npc.position[2]], npc.attitude);
      }
    };

    const applyLighting = (preset: LightingPreset, spec: WorldSpec) => {
      const cfg = getPresetLightOverrides(preset, spec);
      if (!hdriUrlRef.current) scene.background = new THREE.Color(cfg.sky);
      scene.fog = new THREE.FogExp2(cfg.fog, spec.fogDensity);
      sunLight.color.set(cfg.sun);
      sunLight.intensity = cfg.intensity;
      hemiLight.color.set(cfg.hemiSky);
      hemiLight.groundColor.set(cfg.hemiGround);
    };

    const syncProps = (propsList: SpawnedProp[]) => {
      const ids = new Set(propsList.map((p) => p.id));
      for (const [id, grp] of propEntries) {
        if (!ids.has(id)) {
          propsGroup.remove(grp);
          propEntries.delete(id);
        }
      }
      for (const p of propsList) {
        if (propEntries.has(p.id)) continue;
        const built = buildAssetFromParts(p.parts);
        const gy = groundHeightAt(p.position[0], p.position[2], worldRef.current.terrainAmplitude, worldRef.current.terrainFrequency);
        built.group.position.set(p.position[0], gy, p.position[2]);
        built.group.rotation.y = p.rotationY;
        built.group.scale.setScalar(p.scale);
        propsGroup.add(built.group);
        propEntries.set(p.id, built.group);
        animatedParts.push(...built.animated);
        addContactShadow(propsGroup, p.scale * 1.4, p.position[0], gy, p.position[2]);
      }
    };

    const syncCsgProps = (items: SpawnedCsgProp[]) => {
      for (const item of items) {
        if (csgEntries.has(item.id)) continue;
        const meshGroup = buildCsgMesh(item.recipe);
        const gy = groundHeightAt(item.position[0], item.position[2], worldRef.current.terrainAmplitude, worldRef.current.terrainFrequency);
        meshGroup.position.set(item.position[0], gy, item.position[2]);
        csgGroup.add(meshGroup);
        csgEntries.set(item.id, meshGroup);
        addContactShadow(csgGroup, 2.2, item.position[0], gy, item.position[2]);
      }
    };

    const syncGlbs = (items: ImportedGlbAsset[]) => {
      const loader = new GLTFLoader();
      const structureAssetIds = new Set(
        worldRef.current.structures
          .map((structure) => resolveWorldStructureAsset(structure, items)?.id)
          .filter((id): id is string => Boolean(id)),
      );
      for (const [id, entry] of glbEntries) {
        if (structureAssetIds.has(id) || !items.some((item) => item.id === id)) {
          glbGroup.remove(entry);
          disposeAssetRuntime(id);
          physicsWorld?.removeAsset(id);
          physicsAssetQueue.delete(id);
          physicsVisualEntries.delete(id);
          glbEntries.delete(id);
        }
      }
      for (const item of items) {
        if (structureAssetIds.has(item.id) || glbEntries.has(item.id)) continue;
        const placeholder = new THREE.Group();
        glbEntries.set(item.id, placeholder);
        physicsVisualEntries.set(item.id, placeholder);
        glbGroup.add(placeholder);

        loader.load(item.url, (gltf) => {
          const model = gltf.scene;
          if (gltf.animations.length === 0) compactStaticMeshes(model);
          prepareRaycastAcceleration(model);
          model.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              child.castShadow = !isSoftwareGl;
              child.receiveShadow = true;
            }
          });
          // Normalize size and ground flush at y=0
          const box = new THREE.Box3().setFromObject(model);
          const size = box.getSize(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z, 0.5);
          const targetScale = (3.6 / maxDim) * item.scale;
          model.scale.setScalar(targetScale);
          model.updateMatrixWorld(true);
          const groundedBox = new THREE.Box3().setFromObject(model);
          model.position.y -= groundedBox.min.y;
          const localBounds = new THREE.Box3().setFromObject(model);
          const colliderCenter = localBounds.getCenter(new THREE.Vector3());
          const colliderSize = localBounds.getSize(new THREE.Vector3());
          const assetRuntime = analyzeImportedAssetRuntime(
            model,
            item.name,
            { category: item.source?.category || '', tags: item.source?.tags || [] },
            gltf.animations.map((clip) => clip.name),
          );
          const { understanding, plan: runtimePlan } = assetRuntime;
          const intelligence = understanding.intelligence;
          const runtimeValidation = validateImportedAssetRuntime(runtimePlan, assetRuntimeRegistry);
          const selectedAnimation = gltf.animations.length
            ? selectAssetAnimationClip(gltf.animations.map((clip) => clip.name), intelligence.animationPreference)
            : undefined;
          const runtimeDescriptor = {
            kind: intelligence.kind,
            behaviours: intelligence.behaviours,
            capabilities: understanding.capabilities,
            adapters: runtimePlan.adapters,
            validation: runtimeValidation,
            confidence: understanding.confidence,
            warnings: runtimeValidation.warnings,
            evidence: assetRuntime.evidence,
            physics: runtimePlan.physics,
            animationPreference: intelligence.animationPreference,
            selectedAnimation,
            interaction: intelligence.interaction,
            colliderBounds: {
              center: [colliderCenter.x, colliderCenter.y, colliderCenter.z],
              halfExtents: [Math.max(0.05, colliderSize.x / 2), Math.max(0.05, colliderSize.y / 2), Math.max(0.05, colliderSize.z / 2)],
            },
          };
          model.userData.ominiAssetIntelligence = runtimeDescriptor;
          model.traverse((child) => { if (child !== model) child.userData.ominiAssetIntelligence = runtimeDescriptor; });
          const gy = groundHeightAt(item.position[0], item.position[2], worldRef.current.terrainAmplitude, worldRef.current.terrainFrequency);
          placeholder.position.set(item.position[0], gy, item.position[2]);
          placeholder.userData.ominiAssetIntelligence = runtimeDescriptor;
          placeholder.userData.ominiAnimationClips = gltf.animations;
          placeholder.add(model);
          const session = assetRuntimeRegistry.createSession(item.id, placeholder, runtimePlan);
          assetRuntimeSessions.set(item.id, session);
          addContactShadow(glbGroup, 1.8, item.position[0], gy, item.position[2]);
        });
      }
    };

    const syncPlayers = (playersList: RemotePlayer[]) => {
      const ids = new Set(playersList.map((p) => p.id));
      for (const [id, entry] of playerEntries) {
        if (!ids.has(id)) {
          playersGroup.remove(entry.group);
          playerEntries.delete(id);
        }
      }
      for (const p of playersList) {
        let entry = playerEntries.get(p.id);
        if (!entry) {
          const built = buildCharacterModel('#2c3442', p.color, false);
          const gy = groundHeightAt(p.position[0], p.position[2], worldRef.current.terrainAmplitude, worldRef.current.terrainFrequency);
          built.group.position.set(p.position[0], gy, p.position[2]);
          playersGroup.add(built.group);
          entry = {
            group: built.group,
            ring: built.speakingRing,
            targetPos: new THREE.Vector3(p.position[0], gy, p.position[2]),
            targetRotY: p.rotationY,
          };
          playerEntries.set(p.id, entry);
        } else {
          const gy = groundHeightAt(p.position[0], p.position[2], worldRef.current.terrainAmplitude, worldRef.current.terrainFrequency);
          entry.targetPos.set(p.position[0], gy, p.position[2]);
          entry.targetRotY = p.rotationY;
        }
        const ringMat = entry.ring.material as THREE.MeshBasicMaterial;
        ringMat.opacity = p.speaking ? 0.92 : p.voiceJoined ? 0.28 : 0.0;
      }
    };

    sceneHandlesRef.current = {
      rebuildWorld,
      applyLighting,
      syncProps,
      syncCsgProps,
      syncGlbs,
      syncPlayers,
      loadHdri,
      loadGroundTex,
      resetGame,
    };

    rebuildWorld(worldRef.current);
    applyLighting(lightingPresetRef.current, worldRef.current);
    syncProps(spawnedPropsRef.current);
    syncCsgProps(csgPropsRef.current);
    syncGlbs(importedGlbsRef.current);
    syncPlayers(remotePlayersRef.current);
    if (hdriUrlRef.current) loadHdri(hdriUrlRef.current);
    if (playModeRef.current) resetGame(true);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const keys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName || '')) return;
      const k = e.key.toLowerCase();
      keys.add(k);
      if (k === 'f' && gameStats.active && gameStats.status === 'playing') {
        fireBlaster();
      }
      if (k === ' ' && gameStats.active && gameStats.grounded && gameStats.status === 'playing') {
        gameStats.jumpVel = 8.4;
        gameStats.grounded = false;
        gameAudio.playJump();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 6) return;
      if (gameStats.active && gameStats.status === 'playing') {
        fireBlaster();
        return;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(raycastTargets, false);
      if (hits.length > 0 && typeof hits[0].object.userData?.npcId === 'string') {
        onSelectNpcRef.current(hits[0].object.userData.npcId);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    void ImportedAssetPhysicsWorld.create().then((runtime) => {
      if (physicsDisposed) { runtime.dispose(); return; }
      physicsWorld = runtime;
      runtime.setCharacterPosition([camera.position.x, camera.position.y, camera.position.z]);
      for (const [id, queued] of physicsAssetQueue) {
        runtime.syncAsset(id, queued.position, queued.rotationY, queued.descriptor);
      }
    }).catch((error) => console.warn('[Omini physics] Runtime unavailable; visual scene remains active.', error));
    let frameId = 0;
    let disposed = false;
    let runtimePaused = false;
    let runtimeSession: RuntimeSession | null = null;
    let labelAccum = 0;
    let hudAccum = 0;
    let lastPhysicsCameraMode = cameraModeRef.current;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) { if (sync) gl.deleteSync(sync); return; }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) frameId = window.setTimeout(poll, 5);
        else { if (sync) gl.deleteSync(sync); frameId = window.setTimeout(cb, 80); }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed || runtimePaused) return;
      const dt = Math.min(clock.getDelta(), 0.08);
      const elapsed = clock.elapsedTime;
      let physicsSteppedThisFrame = false;
      if (physicsWorld && cameraModeRef.current !== lastPhysicsCameraMode) {
        if (cameraModeRef.current === 'walk') physicsWorld.setCharacterPosition([camera.position.x, camera.position.y, camera.position.z]);
        lastPhysicsCameraMode = cameraModeRef.current;
      }

      for (let i = 0; i < animatedParts.length; i++) {
        const a = animatedParts[i];
        if (a.animation === 'spin') {
          a.mesh.rotation.z += dt * 0.65;
          a.mesh.rotation.y += dt * 0.35;
        } else if (a.animation === 'bob') {
          a.mesh.position.y = a.baseY + Math.sin(elapsed * 1.9 + i) * 0.14;
        } else if (a.animation === 'pulse_glow') {
          const mat = a.mesh.material as THREE.MeshStandardMaterial;
          mat.emissiveIntensity = a.baseEmissive * (0.78 + Math.sin(elapsed * 3.1 + i) * 0.25);
        } else if (a.animation === 'sway') {
          a.mesh.rotation.z = Math.sin(elapsed * 1.4 + i) * 0.06;
        }
      }

      npcNavigation.update(dt, [camera.position.x, camera.position.y - 2, camera.position.z], playModeRef.current);
      for (const session of assetRuntimeSessions.values()) session.update(dt);
      for (const [id, entry] of npcEntries) {
        const mat = entry.ring.material as THREE.MeshBasicMaterial;
        mat.opacity = id === selectedNpcRef.current ? 0.92 : 0.32;
        const agentPosition = npcNavigation.getPosition(id);
        if (agentPosition) {
          entry.group.position.x = THREE.MathUtils.damp(entry.group.position.x, agentPosition[0], 5, dt);
          entry.group.position.z = THREE.MathUtils.damp(entry.group.position.z, agentPosition[2], 5, dt);
        }
        entry.group.position.y =
          groundHeightAt(entry.group.position.x, entry.group.position.z, worldRef.current.terrainAmplitude, worldRef.current.terrainFrequency) +
          Math.sin(elapsed * 1.5 + entry.group.position.x) * 0.025;
        if (agentPosition && (npcNavigation.getState(id) === 'chase' || npcNavigation.getState(id) === 'attack')) {
          entry.group.lookAt(camera.position.x, entry.group.position.y, camera.position.z);
        }
      }

      for (const entry of playerEntries.values()) {
        entry.group.position.x = THREE.MathUtils.damp(entry.group.position.x, entry.targetPos.x, 7, dt);
        entry.group.position.y = THREE.MathUtils.damp(entry.group.position.y, entry.targetPos.y, 7, dt);
        entry.group.position.z = THREE.MathUtils.damp(entry.group.position.z, entry.targetPos.z, 7, dt);
        entry.group.rotation.y = THREE.MathUtils.damp(entry.group.rotation.y, entry.targetRotY, 8, dt);
      }

      // WASD movement (+ Sprint & Jump in Play Mode!)
      const moveFwd = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
      const moveSide = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
      const moveVert = (keys.has('e') ? 1 : 0) - (keys.has('q') ? 1 : 0);
      const sprint = keys.has('shift') ? 1.55 : 1.0;

      if (moveFwd !== 0 || moveSide !== 0 || (cameraModeRef.current === 'fly' && moveVert !== 0)) {
        const speed = (cameraModeRef.current === 'fly' ? 16 : 9.5) * sprint * dt;
        camera.getWorldDirection(_forward);
        _forward.y = 0;
        _forward.normalize();
        _right.crossVectors(_forward, _up).normalize();
        _vec3.set(0, 0, 0).addScaledVector(_forward, moveFwd * speed).addScaledVector(_right, moveSide * speed);
        const previousCameraPosition = camera.position.clone();
        if (physicsWorld && (cameraModeRef.current === 'walk' || gameStats.active)) {
          const result = physicsWorld.moveCharacter(
            [camera.position.x, camera.position.y, camera.position.z],
            [_vec3.x, 0, _vec3.z],
            dt,
            gameStats.active ? gameStats.jumpVel : undefined,
          );
          physicsSteppedThisFrame = true;
          camera.position.set(...result.position);
          gameStats.grounded = result.grounded;
          gameStats.jumpVel = result.verticalVelocity;
          controls.target.add(camera.position.clone().sub(previousCameraPosition));
        } else {
          camera.position.add(_vec3);
          controls.target.add(_vec3);
        }

        if (gameStats.active && gameStats.grounded) {
          gameAudio.playFootstep();
        }

        if ((cameraModeRef.current === 'walk' || gameStats.active) && !physicsWorld) {
          const gy = groundHeightAt(camera.position.x, camera.position.z, worldRef.current.terrainAmplitude, worldRef.current.terrainFrequency);
          if (gameStats.grounded) {
            camera.position.y = THREE.MathUtils.damp(camera.position.y, gy + 3.1, 10, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, gy + 2.2, 10, dt);
          }
        } else if (cameraModeRef.current === 'fly' && moveVert !== 0) {
          camera.position.y = THREE.MathUtils.clamp(camera.position.y + moveVert * speed, 1.5, 52);
          controls.target.y += moveVert * speed;
        }
        camera.position.x = THREE.MathUtils.clamp(camera.position.x, -44, 44);
        camera.position.z = THREE.MathUtils.clamp(camera.position.z, -44, 44);
        onPlayerMoveRef.current(
          [camera.position.x, Math.max(0, camera.position.y - 2), camera.position.z],
          Math.atan2(_forward.x, _forward.z),
        );
      }

      if (physicsWorld) {
        if (!physicsSteppedThisFrame) physicsWorld.step(dt);
        for (const [id, visual] of physicsVisualEntries) {
          const queued = physicsAssetQueue.get(id);
          if (queued?.descriptor?.physics?.body !== 'dynamic') continue;
          const bodyPosition = physicsWorld.getAssetPosition(id);
          if (!bodyPosition) continue;
          const center = queued.descriptor.colliderBounds.center;
          const cos = Math.cos(queued.rotationY);
          const sin = Math.sin(queued.rotationY);
          const offsetX = center[0] * cos + center[2] * sin;
          const offsetZ = -center[0] * sin + center[2] * cos;
          visual.position.set(bodyPosition[0] - offsetX, bodyPosition[1] - center[1], bodyPosition[2] - offsetZ);
          const bodyRotation = physicsWorld.getAssetRotation(id);
          if (bodyRotation) visual.quaternion.set(...bodyRotation);
        }
      }

      if (physicsWorld && !physicsSteppedThisFrame && (cameraModeRef.current === 'walk' || gameStats.active)) {
        const previousCameraPosition = camera.position.clone();
        const result = physicsWorld.moveCharacter(
          [camera.position.x, camera.position.y, camera.position.z],
          [0, 0, 0],
          dt,
          gameStats.active ? gameStats.jumpVel : undefined,
        );
        physicsSteppedThisFrame = true;
        camera.position.set(...result.position);
        controls.target.add(camera.position.clone().sub(previousCameraPosition));
        gameStats.grounded = result.grounded;
        gameStats.jumpVel = result.verticalVelocity;
      }

      // Active 3D Game Mode Physics & Collisions
      if (gameStats.active && gameStats.status === 'playing') {
        gameStats.elapsedSec += dt;
        if (gameStats.damageCooldown > 0) gameStats.damageCooldown -= dt;

        // Gravity jump physics
        if (!physicsWorld && !gameStats.grounded) {
          const gy = groundHeightAt(camera.position.x, camera.position.z, worldRef.current.terrainAmplitude, worldRef.current.terrainFrequency);
          gameStats.jumpVel -= 19.6 * dt;
          camera.position.y += gameStats.jumpVel * dt;
          controls.target.y += gameStats.jumpVel * dt;
          if (camera.position.y <= gy + 3.1) {
            const diff = gy + 3.1 - camera.position.y;
            camera.position.y += diff;
            controls.target.y += diff;
            gameStats.jumpVel = 0;
            gameStats.grounded = true;
          }
        }

        // Collectibles
        for (const c of collectibles) {
          if (c.collected) continue;
          c.mesh.rotation.y += dt * 1.8;
          c.mesh.position.y = c.baseY + Math.sin(elapsed * 2.4 + c.baseY) * 0.25;
          if (camera.position.distanceTo(c.mesh.position) < 3.4) {
            c.collected = true;
            c.mesh.visible = false;
            gameStats.collected += 1;
            gameStats.score += 100;
            gameAudio.playPickup();
            if (gameStats.collected >= gameStats.totalCollectibles) {
              gameStats.status = 'won';
              gameAudio.playVictory();
            }
            emitHud();
          }
        }

        // Patrolling Drones
        for (const d of drones) {
          if (!d.alive) continue;
          const t = elapsed * 0.75 + d.phase;
          const dx = d.originX + Math.cos(t) * d.radius;
          const dz = d.originZ + Math.sin(t) * d.radius;
          const gy = groundHeightAt(dx, dz, worldRef.current.terrainAmplitude, worldRef.current.terrainFrequency);
          d.mesh.position.set(dx, gy + 2.2 + Math.sin(t * 2) * 0.35, dz);
          d.mesh.lookAt(camera.position);

          if (gameStats.damageCooldown <= 0 && camera.position.distanceTo(d.mesh.position) < 2.9) {
            gameStats.health = Math.max(0, gameStats.health - 20);
            gameStats.damageCooldown = 1.2;
            gameAudio.playHit();
            if (gameStats.health <= 0) {
              gameStats.status = 'lost';
            }
            emitHud();
          }
        }

        // Blaster Bolts
        for (let i = bolts.length - 1; i >= 0; i--) {
          const b = bolts[i];
          b.mesh.position.addScaledVector(b.vel, dt);
          b.life -= dt;
          let hit = false;
          for (const d of drones) {
            if (d.alive && b.mesh.position.distanceTo(d.mesh.position) < 1.85) {
              d.alive = false;
              d.mesh.visible = false;
              gameStats.dronesDestroyed += 1;
              gameStats.score += 150;
              gameAudio.playExplosion();
              hit = true;
              emitHud();
              break;
            }
          }
          if (hit || b.life <= 0) {
            gameGroup.remove(b.mesh);
            b.mesh.geometry.dispose();
            (b.mesh.material as THREE.Material).dispose();
            bolts.splice(i, 1);
          }
        }

        hudAccum += dt;
        if (hudAccum >= 0.4) {
          hudAccum = 0;
          emitHud();
        }
      }

      controls.update();
      renderer.render(scene, camera);

      labelAccum += dt;
      if (labelAccum >= 0.08) {
        labelAccum = 0;
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        const next: ProjectedLabel[] = [];

        for (const [id, entry] of npcEntries) {
          _proj.copy(entry.group.position);
          _proj.y += 2.65;
          _proj.project(camera);
          if (_proj.z > -1 && _proj.z < 1 && camera.position.distanceTo(entry.group.position) < 44) {
            next.push({
              id,
              name: entry.profile.name,
              subtitle: entry.profile.role,
              x: (_proj.x * 0.5 + 0.5) * w,
              y: (-_proj.y * 0.5 + 0.5) * h,
              visible: true,
              kind: 'npc',
              attitude: entry.profile.attitude,
            });
          }
        }
        for (const p of remotePlayersRef.current) {
          const entry = playerEntries.get(p.id);
          if (!entry) continue;
          _proj.copy(entry.group.position);
          _proj.y += 2.55;
          _proj.project(camera);
          if (_proj.z > -1 && _proj.z < 1) {
            next.push({
              id: p.id,
              name: p.displayName,
              subtitle: p.speaking ? 'Speaking' : p.voiceJoined ? 'Voice' : 'Player',
              x: (_proj.x * 0.5 + 0.5) * w,
              y: (-_proj.y * 0.5 + 0.5) * h,
              visible: true,
              kind: 'player',
              speaking: p.speaking,
            });
          }
        }
        setLabels(next);
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    const runtimeRegistry = new RuntimeAdapterRegistry();
    runtimeRegistry.register(createThreeRuntimeAdapter(() => ({
      onStart: () => { runtimePaused = false; },
      onPause: () => { runtimePaused = true; cancelAnimationFrame(frameId); clearTimeout(frameId); },
      onResume: () => { runtimePaused = false; tick(); },
      onResize,
      onDispose: () => { runtimePaused = true; },
    })));
    const resolution = runtimeRegistry.resolve({
      target: 'web',
      requiredCapabilities: ['3d-rendering', 'gltf-assets'],
      optionalCapabilities: ['bvh-raycast'],
      preferredAdapterId: 'omini.three.webgl',
    });
    const visibilityHandler = () => {
      if (!runtimeSession) return;
      if (document.visibilityState === 'hidden') runtimeSession.pause();
      else runtimeSession.resume();
    };
    document.addEventListener('visibilitychange', visibilityHandler);
    const startRuntime = async () => {
      if (!resolution.ok) {
        console.error('No compatible Omini runtime adapter:', resolution);
        return;
      }
      const session = await resolution.adapter.createSession({
        resolveAsset: async () => null,
        reportDiagnostic: (level, message) => {
          if (level === 'error') console.error(message);
          else if (level === 'warning') console.warn(message);
        },
      });
      if (disposed) { await session.dispose(); return; }
      runtimeSession = session;
      const manifest: OminiProjectManifest = {
        schemaVersion: 1,
        projectId: 'world-preview',
        title: 'Omini World Preview',
        targetProfiles: ['web'],
        requiredCapabilities: ['3d-rendering', 'gltf-assets'],
        optionalCapabilities: ['bvh-raycast'],
      };
      try {
        await session.load(manifest);
        if (disposed) { await session.dispose(); return; }
        await session.start();
        if (document.visibilityState === 'hidden') session.pause();
        else if (!disposed) tick();
      } catch (error) {
        console.error('[Omini runtime] World session failed to start.', error);
      }
    };
    void startRuntime();

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', visibilityHandler);
      void runtimeSession?.dispose();
      physicsDisposed = true;
      for (const id of [...assetRuntimeSessions.keys()]) disposeAssetRuntime(id);
      physicsWorld?.dispose();
      physicsWorld = null;
      npcNavigation.clear();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      clearGroup(worldGroup);
      clearGroup(propsGroup);
      clearGroup(csgGroup);
      clearGroup(glbGroup);
      clearGroup(playersGroup);
      clearGroup(gameGroup);
      contactShadowTex.dispose();
      defaultEnvTex.dispose();
      if (activeHdriEnvTex) activeHdriEnvTex.dispose();
      pmrem.dispose();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      sceneHandlesRef.current = null;
    };
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#090B0E]">
      <div ref={mountRef} className="h-full w-full" />

      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {labels.map((label) => (
          <div
            key={`${label.kind}-${label.id}`}
            style={{ transform: `translate(${Math.round(label.x)}px, ${Math.round(label.y)}px) translate(-50%, -100%)` }}
            className="absolute left-0 top-0"
          >
            {label.kind === 'npc' ? (
              <button
                type="button"
                onClick={() => onSelectNpc(label.id)}
                className="pointer-events-auto flex flex-col items-center rounded-md border border-[#D99B38]/40 bg-[#0B0E14]/90 px-2.5 py-1 text-left transition-colors hover:border-[#D99B38]"
              >
                <span className="whitespace-nowrap text-[11px] font-semibold tracking-wide text-[#F3F5F8]">{label.name}</span>
                <span className="whitespace-nowrap text-[10px] text-[#C89B44]">{label.subtitle}</span>
              </button>
            ) : (
              <div
                className={`rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
                  label.speaking
                    ? 'border-[#D99B38] bg-[#1D160B]/95 text-[#F6CA72]'
                    : 'border-white/15 bg-[#0B0E14]/85 text-[#D5DCE6]'
                }`}
              >
                {label.name}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Play Mode Crosshair */}
      {playMode && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className="h-4 w-4 rounded-full border border-[#F2B854]/80" />
          <div className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#F2B854]" />
        </div>
      )}

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#090B0E]">
          <img
            src={HERO_BACKDROP_URL}
            alt="OmniVerse 3D world backdrop"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
          <div className="relative z-10 max-w-md rounded-xl border border-white/10 bg-[#101318]/95 p-6 text-center">
            <h2 className="font-display text-lg font-semibold text-white">3D viewport paused</h2>
            <p className="mt-2 text-sm text-slate-300">
              WebGL rendering context was interrupted. Refresh or resume to restore your scene.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
