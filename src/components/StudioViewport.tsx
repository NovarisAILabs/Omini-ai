import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type {
  GameBlueprint,
  GameEntity,
  LiveStudioStats,
  ViewportTool,
} from '../lib/studioTypes';
import type { ImportedGlbAsset } from '../lib/types';
import { detectSoftwareGl } from '../engine/proceduralAssets';
import { gameAudio } from '../engine/audioEngine';
import { mergeConsoleInput, normalizeGamepadInput } from '../engine/inputMapping';
import { NpcNavigationSystem } from '../engine/npcNavigation';
import { prepareRaycastAcceleration } from '../engine/threeBvh';
import { RuntimeAdapterRegistry } from '../engine/runtimeRegistry';
import { createThreeRuntimeAdapter } from '../engine/threeRuntimeAdapter';
import { getRenderBudget } from '../engine/renderOptimization';
import { evaluateBlueprintAnimations } from '../engine/animationTimeline';
import { compactStaticMeshes } from '../engine/threeSceneOptimization';
import { getPreviewQualityProfile } from '../engine/previewProject';
import type { RuntimeSession, OminiProjectManifest } from '../engine/runtimeContracts';

interface StudioViewportProps {
  blueprint: GameBlueprint;
  playMode: boolean;
  viewportTool: ViewportTool;
  lightingPct: number; // 0..150
  gravityMultiplier: number; // 0.2..2.5
  cameraDistance: number; // 1.8..14
  playerSpeed: number; // 5..20
  roadWetness: number; // 0.1..0.95
  groundTextureUrl: string | null;
  importedGlbs: ImportedGlbAsset[];
  resetSignal: number;
  onStatsUpdate: (stats: LiveStudioStats) => void;
  editorEnabled?: boolean;
  selectedEntityId?: string | null;
  editorTransformMode?: 'translate' | 'rotate' | 'scale';
  terrainBrushMode?: import('../engine/editorModel').TerrainBrushMode | null;
  onTerrainSculpt?: (x: number, z: number) => void;
  onTerrainStrokeStart?: () => void;
  onEntityTransform?: (id: string, patch: import('../engine/editorModel').EditableEntityPatch) => void;
  animationTime?: number;
}

function createRoadTextures(maxAniso: number) {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 512;
  colorCanvas.height = 512;
  const ctx = colorCanvas.getContext('2d')!;

  ctx.fillStyle = '#181c26';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt grain
  for (let i = 0; i < 4200; i++) {
    const v = 22 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 8})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  // Sidewalk curb glow strips on left/right edges
  ctx.fillStyle = '#252b3b';
  ctx.fillRect(0, 0, 48, 512);
  ctx.fillRect(464, 0, 48, 512);

  // Yellow/amber double dashed lane lines
  ctx.fillStyle = 'rgba(245, 166, 35, 0.72)';
  ctx.fillRect(246, 0, 5, 512);
  ctx.fillRect(261, 0, 5, 512);

  // White dashed outer lane lines
  ctx.fillStyle = 'rgba(203, 213, 225, 0.55)';
  for (let y = 0; y < 512; y += 96) {
    ctx.fillRect(142, y, 5, 48);
    ctx.fillRect(365, y, 5, 48);
  }

  // Subtle neon reflection puddle streaks
  const puddleGrad = ctx.createLinearGradient(0, 0, 512, 0);
  puddleGrad.addColorStop(0.15, 'rgba(34,211,238,0.12)');
  puddleGrad.addColorStop(0.5, 'rgba(232,127,90,0.08)');
  puddleGrad.addColorStop(0.85, 'rgba(236,72,153,0.12)');
  ctx.fillStyle = puddleGrad;
  ctx.fillRect(48, 0, 416, 512);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 512;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#686868';
  rctx.fillRect(0, 0, 512, 512);
  // Glossy wet rain puddles
  for (let i = 0; i < 48; i++) {
    const px = 60 + Math.random() * 390;
    const py = Math.random() * 512;
    const rx = 24 + Math.random() * 75;
    const ry = 36 + Math.random() * 110;
    const g = rctx.createRadialGradient(px, py, 2, px, py, Math.max(rx, ry));
    g.addColorStop(0, 'rgba(18,18,18,0.9)');
    g.addColorStop(1, 'rgba(110,110,110,0)');
    rctx.fillStyle = g;
    rctx.beginPath();
    rctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    rctx.fill();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 7);
  map.anisotropy = Math.min(8, maxAniso);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1, 7);

  return { map, roughnessMap };
}

function createBuildingFacadeTexture(baseColor: string, emissiveHex: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = 256;
  emCanvas.height = 512;
  const ectx = emCanvas.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 512);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 512);

  // Horizontal architectural floor ribs
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 0; y < 512; y += 24) {
    ctx.fillRect(0, y, 256, 2);
  }

  // Lit windows grid
  const warmCols = ['#ffd59c', '#ffe8bd', emissiveHex, '#bae6fd', '#f5d0fe'];
  for (let row = 1; row < 20; row++) {
    const y = row * 24 + 6;
    for (let col = 0; col < 10; col++) {
      const x = 10 + col * 24;
      const lit = Math.random() < 0.42;
      if (lit) {
        const wCol = warmCols[Math.floor(Math.random() * warmCols.length)];
        ctx.fillStyle = wCol;
        ctx.fillRect(x, y, 14, 10);
        ectx.fillStyle = wCol;
        ectx.fillRect(x, y, 14, 10);
      } else {
        ctx.fillStyle = 'rgba(10,14,22,0.85)';
        ctx.fillRect(x, y, 14, 10);
      }
    }
  }

  // Accent vertical neon trim
  ectx.fillStyle = emissiveHex;
  ectx.fillRect(2, 0, 4, 512);
  ectx.fillRect(250, 0, 4, 512);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

function createNeonSignTexture(text: string, color: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(9,12,20,0.92)';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = color;
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 246, 86);
  ctx.fillStyle = color;
  ctx.font = 'bold 38px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = color;
  ctx.shadowBlur = 16;
  ctx.fillText(text.slice(0, 10).toUpperCase(), 128, 50);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPlayerCharacter(armorColor: string, visorHex: string) {
  const root = new THREE.Group();
  const armorMat = new THREE.MeshStandardMaterial({ color: armorColor, roughness: 0.38, metalness: 0.78 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#141820', roughness: 0.52, metalness: 0.55 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: visorHex,
    emissive: visorHex,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.78, 0.26), darkMat);
  leftLeg.position.set(-0.18, 0.39, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.78, 0.26), darkMat);
  rightLeg.position.set(0.18, 0.39, 0);
  rightLeg.castShadow = true;

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.74, 0.42), armorMat);
  torso.position.set(0, 1.12, 0);
  torso.castShadow = true;

  // Back power core glowing strip (seen prominently in third-person chase!)
  const spinePack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 0.18), darkMat);
  spinePack.position.set(0, 1.16, 0.26);
  const spineCore = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.06), glowMat);
  spineCore.position.set(0, 1.16, 0.36);

  // Shoulders
  const leftShoulder = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.36), armorMat);
  leftShoulder.position.set(-0.46, 1.34, 0);
  leftShoulder.castShadow = true;
  const rightShoulder = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.36), armorMat);
  rightShoulder.position.set(0.46, 1.34, 0);
  rightShoulder.castShadow = true;

  // Helmet & glowing visor
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.38), armorMat);
  head.position.set(0, 1.69, 0);
  head.castShadow = true;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.06), glowMat);
  visor.position.set(0, 1.7, -0.2);
  const rearStrip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.05), glowMat);
  rearStrip.position.set(0, 1.72, 0.2);

  // Right arm & Energy Rifle
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.56, 0.22), darkMat);
  rightArm.position.set(0.44, 1.05, -0.18);
  rightArm.rotation.x = 0.65;
  const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.96), new THREE.MeshStandardMaterial({ color: '#27303f', roughness: 0.28, metalness: 0.88 }));
  rifle.position.set(0.44, 1.12, -0.58);
  rifle.castShadow = true;
  const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.38), glowMat);
  muzzle.position.set(0.44, 1.14, -0.9);

  root.add(leftLeg, rightLeg, torso, spinePack, spineCore, leftShoulder, rightShoulder, head, visor, rearStrip, rightArm, rifle, muzzle);
  return { root, leftLeg, rightLeg };
}

function buildHoverVehicle(entity: GameEntity) {
  const g = new THREE.Group();
  const [sx, sy, sz] = entity.scale;
  const em = entity.emissive || '#38bdf8';
  const bodyMat = new THREE.MeshStandardMaterial({ color: entity.color, roughness: 0.24, metalness: 0.84 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.08, metalness: 0.95 });
  const glowMat = new THREE.MeshStandardMaterial({ color: em, emissive: em, emissiveIntensity: 2.3 });
  const tailMat = new THREE.MeshStandardMaterial({ color: '#f43f5e', emissive: '#f43f5e', emissiveIntensity: 2.4 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(sx, sy * 0.72, sz), bodyMat);
  chassis.castShadow = true;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.76, sy * 0.58, sz * 0.48), canopyMat);
  cabin.position.set(0, sy * 0.45, -sz * 0.05);

  const sideLeft = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, sz * 0.85), glowMat);
  sideLeft.position.set(-sx * 0.51, -sy * 0.1, 0);
  const sideRight = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, sz * 0.85), glowMat);
  sideRight.position.set(sx * 0.51, -sy * 0.1, 0);

  const tailLeft = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.28, 0.12, 0.1), tailMat);
  tailLeft.position.set(-sx * 0.28, 0.04, sz * 0.5);
  const tailRight = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.28, 0.12, 0.1), tailMat);
  tailRight.position.set(sx * 0.28, 0.04, sz * 0.5);

  const headStrip = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.8, 0.1, 0.08), glowMat);
  headStrip.position.set(0, 0.04, -sz * 0.5);

  g.add(chassis, cabin, sideLeft, sideRight, tailLeft, tailRight, headStrip);

  if (entity.hover) {
    // Glowing thruster trail fins beneath hover car
    const thrusterGeo = new THREE.CylinderGeometry(0.18, 0.26, 0.18, 10);
    [[-0.36, -0.35], [0.36, -0.35], [-0.36, 0.35], [0.36, 0.35]].forEach(([fx, fz]) => {
      const th = new THREE.Mesh(thrusterGeo, glowMat);
      th.position.set(sx * fx, -sy * 0.42, sz * fz);
      g.add(th);
    });
  }
  return g;
}

export const StudioViewport: React.FC<StudioViewportProps> = ({
  blueprint,
  playMode,
  viewportTool,
  lightingPct,
  gravityMultiplier,
  cameraDistance,
  playerSpeed,
  roadWetness,
  groundTextureUrl,
  importedGlbs,
  resetSignal,
  onStatsUpdate,
  editorEnabled = false,
  selectedEntityId = null,
  editorTransformMode = 'translate',
  terrainBrushMode = null,
  onTerrainSculpt,
  onTerrainStrokeStart,
  onEntityTransform,
  animationTime = 0,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const blueprintRef = useRef(blueprint);
  const playModeRef = useRef(playMode);
  const toolRef = useRef(viewportTool);
  const lightingPctRef = useRef(lightingPct);
  const gravityRef = useRef(gravityMultiplier);
  const camDistRef = useRef(cameraDistance);
  const speedRef = useRef(playerSpeed);
  const wetnessRef = useRef(roadWetness);
  const groundTexRef = useRef(groundTextureUrl);
  const glbsRef = useRef(importedGlbs);
  const onStatsRef = useRef(onStatsUpdate);
  const editorEnabledRef = useRef(editorEnabled);
  const selectedEntityIdRef = useRef(selectedEntityId);
  const editorTransformModeRef = useRef(editorTransformMode);
  const terrainBrushModeRef = useRef(terrainBrushMode);
  const onTerrainSculptRef = useRef(onTerrainSculpt);
  const onTerrainStrokeStartRef = useRef(onTerrainStrokeStart);
  const onEntityTransformRef = useRef(onEntityTransform);
  const animationTimeRef = useRef(animationTime);

  const handlesRef = useRef<{
    rebuildScene: (bp: GameBlueprint) => void;
    loadHdri: (url: string | null) => void;
    loadGroundTex: (url: string | null) => void;
    syncGlbs: (items: ImportedGlbAsset[]) => void;
    applyLiveParams: () => void;
    resetView: () => void;
    resetGameState: () => void;
    syncEditorSelection: () => void;
    applyAnimationTime: (time: number) => void;
  } | null>(null);

  useEffect(() => { onStatsRef.current = onStatsUpdate; }, [onStatsUpdate]);
  useEffect(() => { editorEnabledRef.current = editorEnabled; handlesRef.current?.syncEditorSelection(); }, [editorEnabled]);
  useEffect(() => { selectedEntityIdRef.current = selectedEntityId; handlesRef.current?.syncEditorSelection(); }, [selectedEntityId]);
  useEffect(() => { editorTransformModeRef.current = editorTransformMode; handlesRef.current?.syncEditorSelection(); }, [editorTransformMode]);
  useEffect(() => { terrainBrushModeRef.current = terrainBrushMode; handlesRef.current?.syncEditorSelection(); }, [terrainBrushMode]);
  useEffect(() => { onTerrainSculptRef.current = onTerrainSculpt; }, [onTerrainSculpt]);
  useEffect(() => { onTerrainStrokeStartRef.current = onTerrainStrokeStart; }, [onTerrainStrokeStart]);
  useEffect(() => { onEntityTransformRef.current = onEntityTransform; }, [onEntityTransform]);
  useEffect(() => { animationTimeRef.current = animationTime; handlesRef.current?.applyAnimationTime(animationTime); }, [animationTime]);
  useEffect(() => { playModeRef.current = playMode; handlesRef.current?.resetGameState(); }, [playMode]);
  useEffect(() => {
    toolRef.current = viewportTool;
    if (viewportTool === 'reset') handlesRef.current?.resetView();
  }, [viewportTool]);
  useEffect(() => { lightingPctRef.current = lightingPct; handlesRef.current?.applyLiveParams(); }, [lightingPct]);
  useEffect(() => { gravityRef.current = gravityMultiplier; }, [gravityMultiplier]);
  useEffect(() => { camDistRef.current = cameraDistance; }, [cameraDistance]);
  useEffect(() => { speedRef.current = playerSpeed; }, [playerSpeed]);
  useEffect(() => { wetnessRef.current = roadWetness; handlesRef.current?.applyLiveParams(); }, [roadWetness]);
  useEffect(() => {
    blueprintRef.current = blueprint;
    handlesRef.current?.rebuildScene(blueprint);
    handlesRef.current?.applyAnimationTime(animationTimeRef.current);
    handlesRef.current?.loadHdri(blueprint.appliedHdriUrl || null);
  }, [blueprint]);
  useEffect(() => {
    groundTexRef.current = groundTextureUrl;
    handlesRef.current?.loadGroundTex(groundTextureUrl);
  }, [groundTextureUrl]);
  useEffect(() => {
    glbsRef.current = importedGlbs;
    handlesRef.current?.syncGlbs(importedGlbs);
  }, [importedGlbs]);
  useEffect(() => {
    handlesRef.current?.resetGameState();
    handlesRef.current?.resetView();
  }, [resetSignal]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = container.clientWidth || 900;
    const height = container.clientHeight || 600;
    const deviceMemory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    const qualityProfile = getPreviewQualityProfile(width, deviceMemory, navigator.hardwareConcurrency);
    const renderBudget = getRenderBudget(isSoftwareGl || qualityProfile.id === 'compact' ? 'low' : 'high');

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, renderBudget.maxPixelRatio, qualityProfile.pixelRatio));
    renderer.shadowMap.enabled = renderBudget.enableShadows && qualityProfile.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const onLost = (e: Event) => { e.preventDefault(); setContextLost(true); };
    const onRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(blueprintRef.current.horizonColor || '#e87f5a', blueprintRef.current.fogDensity || 0.011);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const defaultEnvTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = defaultEnvTex;
    let activeHdriTex: THREE.Texture | null = null;

    const camera = new THREE.PerspectiveCamera(56, width / height, 0.2, 260);
    camera.position.set(0.5, 3.2, 18.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    const transformControls = new TransformControls(camera, renderer.domElement);
    transformControls.setMode('translate');
    transformControls.setSpace('world');
    transformControls.enabled = false;
    scene.add(transformControls.getHelper());
    const entityObjects = new Map<string, THREE.Object3D>();
    transformControls.addEventListener('dragging-changed', (event) => { controls.enabled = !event.value; });
    transformControls.addEventListener('mouseUp', () => {
      const object = transformControls.object;
      const id = selectedEntityIdRef.current;
      if (!object || !id) return;
      const entity = blueprintRef.current.entities.find((item) => item.id === id);
      if (!entity || entity.type === 'player') return;
      if (editorTransformModeRef.current === 'rotate') {
        onEntityTransformRef.current?.(id, { rotation: [object.rotation.x, object.rotation.y, object.rotation.z] });
        return;
      }
      if (editorTransformModeRef.current === 'scale') {
        const nextScale: [number, number, number] = [
          Math.max(0.05, entity.scale[0] * object.scale.x),
          Math.max(0.05, entity.scale[1] * object.scale.y),
          Math.max(0.05, entity.scale[2] * object.scale.z),
        ];
        onEntityTransformRef.current?.(id, { scale: nextScale });
        return;
      }
      const y = entity.type === 'building' ? object.position.y - entity.scale[1] * 0.5 : object.position.y;
      onEntityTransformRef.current?.(id, { position: [object.position.x, y, object.position.z] });
    });
    controls.target.set(0, 2.2, 2);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minDistance = 1.8;
    controls.maxDistance = 65;
    controls.update();

    // Post-processing subtle bloom on real GPUs
    const composer = renderBudget.enablePostProcessing && qualityProfile.postProcessing ? new EffectComposer(renderer) : null;
    if (composer) {
      composer.addPass(new RenderPass(scene, camera));
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(width, height), 0.36, 0.35, 0.88));
      composer.addPass(new OutputPass());
    }

    // Sunset Sky Dome Shader (looks dramatic immediately before/without HDRI)
    const skyUniforms = {
      uTop: { value: new THREE.Color(blueprintRef.current.skyColor || '#241b35') },
      uMid: { value: new THREE.Color('#7c3f68') },
      uHorizon: { value: new THREE.Color(blueprintRef.current.horizonColor || '#e87f5a') },
      uSunDir: { value: new THREE.Vector3(0.08, 0.14, -1).normalize() },
    };
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(180, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: skyUniforms,
        vertexShader: `
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform vec3 uTop;
          uniform vec3 uMid;
          uniform vec3 uHorizon;
          uniform vec3 uSunDir;
          varying vec3 vWorldPos;
          void main() {
            vec3 dir = normalize(vWorldPos);
            float h = clamp(dir.y, 0.0, 1.0);
            vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
            col = mix(col, uTop, smoothstep(0.24, 0.82, h));
            float sunAmt = max(dot(dir, uSunDir), 0.0);
            col += vec3(1.0, 0.68, 0.42) * pow(sunAmt, 16.0) * 0.55;
            col += vec3(1.0, 0.92, 0.78) * smoothstep(0.996, 0.999, sunAmt) * 0.9;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    );
    scene.add(skyDome);

    // Three-point + cyberpunk sunset lighting
    const hemiLight = new THREE.HemisphereLight('#b59be0', '#2b1e34', 0.95);
    const sunLight = new THREE.DirectionalLight('#ffb980', 2.2);
    sunLight.position.set(14, 24, -36);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.left = -45;
    sunLight.shadow.camera.right = 45;
    sunLight.shadow.camera.top = 45;
    sunLight.shadow.camera.bottom = -45;
    sunLight.shadow.bias = -0.0005;

    const cyanFill = new THREE.PointLight('#22d3ee', 28, 38, 1.6);
    cyanFill.position.set(-8, 6, 4);
    const magentaFill = new THREE.PointLight('#ec4899', 26, 38, 1.6);
    magentaFill.position.set(8, 6, -6);
    scene.add(hemiLight, sunLight, cyanFill, magentaFill);

    // Wet Asphalt Avenue Ground
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const roadTexSet = createRoadTextures(maxAniso);
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTexSet.map,
      roughnessMap: roadTexSet.roughnessMap,
      roughness: 1 - wetnessRef.current * 0.65,
      metalness: 0.42,
    });
    const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(18, 180), roadMat);
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.position.set(0, 0, -18);
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);

    const cityGround = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240, 32, 32),
      new THREE.MeshStandardMaterial({ color: '#11141d', roughness: 0.85, metalness: 0.2 }),
    );
    cityGround.rotation.x = -Math.PI / 2;
    cityGround.position.set(0, -0.04, -20);
    cityGround.receiveShadow = true;
    scene.add(cityGround);

    // Sidewalks
    const curbMat = new THREE.MeshStandardMaterial({ color: '#1f2433', roughness: 0.65, metalness: 0.25 });
    const leftSidewalk = new THREE.Mesh(new THREE.BoxGeometry(36, 0.26, 180), curbMat);
    leftSidewalk.position.set(-27, 0.1, -18);
    leftSidewalk.receiveShadow = true;
    const rightSidewalk = new THREE.Mesh(new THREE.BoxGeometry(36, 0.26, 180), curbMat);
    rightSidewalk.position.set(27, 0.1, -18);
    rightSidewalk.receiveShadow = true;
    scene.add(leftSidewalk, rightSidewalk);

    // Glowing curb neon strips
    const curbNeonL = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.08, 160),
      new THREE.MeshBasicMaterial({ color: '#22d3ee' }),
    );
    curbNeonL.position.set(-9.05, 0.22, -18);
    const curbNeonR = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.08, 160),
      new THREE.MeshBasicMaterial({ color: '#f472b6' }),
    );
    curbNeonR.position.set(9.05, 0.22, -18);
    scene.add(curbNeonL, curbNeonR);

    const entitiesGroup = new THREE.Group();
    const glbGroup = new THREE.Group();
    const fxGroup = new THREE.Group();
    scene.add(entitiesGroup, glbGroup, fxGroup);

    let playerObj = buildPlayerCharacter('#1e2636', '#38bdf8');
    scene.add(playerObj.root);
    const playerPos = new THREE.Vector3(0, 0, 14);
    let physicsWorld: import('../engine/physicsWorld').StudioPhysicsWorld | null = null;
    let physicsBuildId = 0;
    let physicsFailed = false;
    const rebuildPhysics = async (bp: GameBlueprint) => {
      const buildId = ++physicsBuildId;
      try {
        const { StudioPhysicsWorld } = await import('../engine/physicsWorld');
        const nextWorld = await StudioPhysicsWorld.create(bp);
        if (disposed || buildId !== physicsBuildId) { nextWorld.dispose(); return; }
        physicsWorld?.dispose();
        physicsWorld = nextWorld;
        physicsWorld.setPosition([playerPos.x, playerPos.y, playerPos.z]);
        physicsFailed = false;
      } catch (error) {
        physicsWorld?.dispose();
        physicsWorld = null;
        physicsFailed = true;
        console.warn('[StudioPhysics] Rapier unavailable; using safe movement fallback.', error);
      }
    };
    let playerYaw = 0; // 0 faces -Z down the avenue
    let jumpVel = 0;
    let grounded = true;

    interface Mover { id: string; mesh: THREE.Group; baseY: number; speed: number; hover: boolean; phase: number }
    interface EnemyRuntime { id: string; mesh: THREE.Group; originX: number; originZ: number; phase: number; hp: number; alive: boolean; hover: boolean }
    interface BoltRuntime { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }
    interface ParticleRuntime { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }

    const movers: Mover[] = [];
    const enemies: EnemyRuntime[] = [];
    const enemyNavigation = new NpcNavigationSystem();
    const bolts: BoltRuntime[] = [];
    const particles: ParticleRuntime[] = [];
    const glbMap = new Map<string, THREE.Group>();

    const gameState = {
      hp: 100,
      maxHp: 100,
      shield: 75,
      maxShield: 75,
      clip: 30,
      reserve: 120,
      score: 0,
      status: 'idle' as LiveStudioStats['gameState'],
      dmgCooldown: 0,
    };

    const clearGroup = (g: THREE.Group) => {
      while (g.children.length > 0) {
        const c = g.children[0];
        g.remove(c);
        c.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            const m = o as THREE.Mesh;
            m.geometry?.dispose();
            const mats = Array.isArray(m.material) ? m.material : [m.material];
            mats.forEach((mat) => {
              if (!mat) return;
              const std = mat as THREE.MeshStandardMaterial;
              std.map?.dispose();
              std.emissiveMap?.dispose();
              mat.dispose();
            });
          }
        });
      }
    };

    const applyLiveParams = () => {
      const factor = lightingPctRef.current / 100;
      const bp = blueprintRef.current;
      sunLight.intensity = (bp.sunIntensity || 2.1) * factor;
      hemiLight.intensity = 0.55 + 0.5 * factor;
      cyanFill.intensity = 18 + 20 * factor;
      magentaFill.intensity = 16 + 18 * factor;
      renderer.toneMappingExposure = 0.8 + 0.42 * factor;
      roadMat.roughness = Math.max(0.08, 1 - wetnessRef.current * 0.82);
    };

    const loadHdri = (url: string | null) => {
      if (!url) {
        if (activeHdriTex) {
          activeHdriTex.dispose();
          activeHdriTex = null;
        }
        scene.environment = defaultEnvTex;
        skyDome.visible = true;
        return;
      }
      const rgbe = new RGBELoader();
      rgbe.setCrossOrigin('anonymous');
      rgbe.load(
        url,
        (tex) => {
          tex.mapping = THREE.EquirectangularReflectionMapping;
          const env = pmrem.fromEquirectangular(tex).texture;
          tex.dispose();
          if (activeHdriTex) activeHdriTex.dispose();
          activeHdriTex = env;
          scene.environment = env;
          skyDome.visible = false;
          scene.background = env;
        },
        undefined,
        () => {
          // Keep procedural sunset dome if remote HDRI fails CORS/network
          skyDome.visible = true;
        },
      );
    };

    const loadGroundTex = (url: string | null) => {
      if (!url) {
        roadMat.map = roadTexSet.map;
        roadMat.needsUpdate = true;
        return;
      }
      const loader = new THREE.TextureLoader();
      loader.setCrossOrigin('anonymous');
      loader.load(url, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(3, 18);
        roadMat.map = tex;
        roadMat.needsUpdate = true;
      });
    };

    const syncGlbs = (items: ImportedGlbAsset[]) => {
      const loader = new GLTFLoader();
      for (const item of items) {
        if (glbMap.has(item.id)) continue;
        const holder = new THREE.Group();
        glbMap.set(item.id, holder);
        glbGroup.add(holder);
        loader.load(item.url, (gltf) => {
          const model = gltf.scene;
          if (gltf.animations.length === 0) compactStaticMeshes(model);
          prepareRaycastAcceleration(model);
          const box = new THREE.Box3().setFromObject(model);
          const sz = box.getSize(new THREE.Vector3());
          const scale = 3.2 / Math.max(sz.x, sz.y, sz.z, 0.5);
          model.scale.setScalar(scale * item.scale);
          model.updateMatrixWorld(true);
          const gBox = new THREE.Box3().setFromObject(model);
          model.position.y -= gBox.min.y;
          holder.position.set(item.position[0], 0, item.position[2]);
          holder.add(model);
        });
      }
    };

    const rebuildScene = (bp: GameBlueprint) => {
      clearGroup(entitiesGroup);
      entityObjects.clear();
      movers.length = 0;
      enemies.length = 0;
      enemyNavigation.clear();
      enemyNavigation.setObstacles(bp.entities.filter((entity) => entity.type === 'building' || entity.type === 'prop').map((entity) => ({
        position: entity.position,
        radius: Math.max(entity.scale[0], entity.scale[2]) * 0.6,
      })));

      const terrainHeights = bp.terrain?.heights;
      const groundPositions = cityGround.geometry.attributes.position as THREE.BufferAttribute;
      for (let row = 0; row <= 32; row++) for (let col = 0; col <= 32; col++) {
        const index = row * 33 + col;
        groundPositions.setZ(index, terrainHeights?.length === 1089 && Number.isFinite(terrainHeights[index]) ? terrainHeights[index] : 0);
      }
      groundPositions.needsUpdate = true;
      cityGround.geometry.computeVertexNormals();
      cityGround.geometry.computeBoundingSphere();
      skyUniforms.uTop.value.set(bp.skyColor || '#241b35');
      skyUniforms.uHorizon.value.set(bp.horizonColor || '#e87f5a');
      scene.fog = new THREE.FogExp2(bp.horizonColor || bp.skyColor || '#e87f5a', bp.fogDensity || 0.011);

      const ammoParts = (bp.hud?.ammo || '30 / 120').split('/').map((s) => Number(s.trim()));
      gameState.maxHp = bp.hud?.hp || 100;
      gameState.hp = gameState.maxHp;
      gameState.maxShield = bp.hud?.shield ?? 75;
      gameState.shield = gameState.maxShield;
      gameState.clip = Number.isFinite(ammoParts[0]) && ammoParts[0] > 0 ? ammoParts[0] : 30;
      gameState.reserve = Number.isFinite(ammoParts[1]) && ammoParts[1] >= 0 ? ammoParts[1] : 120;

      void rebuildPhysics(bp);
      for (const e of bp.entities) {
        if (e.type === 'player') {
          scene.remove(playerObj.root);
          playerObj = buildPlayerCharacter(e.color || '#1e2636', e.emissive || '#38bdf8');
          playerPos.set(e.position[0], 0, e.position[2]);
          playerYaw = 0;
          playerObj.root.position.copy(playerPos);
          scene.add(playerObj.root);
          entityObjects.set(e.id, playerObj.root);
          continue;
        }

        if (e.type === 'building') {
          const [sx, sy, sz] = e.scale;
          const facade = createBuildingFacadeTexture(e.color || '#1b2030', e.emissive || '#22d3ee');
          const bMat = new THREE.MeshStandardMaterial({
            map: facade.map,
            emissive: new THREE.Color('#ffffff'),
            emissiveMap: facade.emissiveMap,
            emissiveIntensity: 0.72,
            roughness: 0.55,
            metalness: 0.45,
          });
          const grp = new THREE.Group();
          const tower = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), bMat);
          tower.castShadow = !isSoftwareGl;
          tower.receiveShadow = true;
          grp.add(tower);

          // Rooftop neon edge rim
          const rim = new THREE.Mesh(
            new THREE.BoxGeometry(sx + 0.16, 0.25, sz + 0.16),
            new THREE.MeshBasicMaterial({ color: e.emissive || '#22d3ee' }),
          );
          rim.position.y = sy * 0.5;
          grp.add(rim);

          // Glowing billboard signage facing the avenue
          if (e.label) {
            const signTex = createNeonSignTexture(e.label, e.emissive || '#22d3ee');
            const sign = new THREE.Mesh(
              new THREE.PlaneGeometry(Math.min(sx * 0.85, 6.2), 2.3),
              new THREE.MeshBasicMaterial({ map: signTex }),
            );
            const towardCenter = e.position[0] < 0 ? 1 : -1;
            sign.position.set(towardCenter * (sx * 0.5 + 0.15), -sy * 0.16 + 4.5, 0);
            sign.rotation.y = towardCenter * (Math.PI / 2);
            grp.add(sign);
          }

          grp.position.set(e.position[0], sy * 0.5, e.position[2]);
          grp.rotation.set(...(e.rotation || [0, e.rotationY || 0, 0]));
          entitiesGroup.add(grp);
          entityObjects.set(e.id, grp);
          continue;
        }

        if (e.type === 'vehicle') {
          const vg = buildHoverVehicle(e);
          vg.position.set(e.position[0], e.position[1], e.position[2]);
          vg.rotation.set(...(e.rotation || [0, e.rotationY || 0, 0]));
          entitiesGroup.add(vg);
          entityObjects.set(e.id, vg);
          movers.push({
            id: e.id,
            mesh: vg,
            baseY: e.position[1],
            speed: e.hover ? 8.5 + Math.random() * 4.5 : 0,
            hover: Boolean(e.hover),
            phase: Math.random() * Math.PI * 2,
          });
          continue;
        }

        if (e.type === 'enemy') {
          const eg = new THREE.Group();
          const em = e.emissive || '#f43f5e';
          const hullGeo = e.shape === 'cylinder'
            ? new THREE.CylinderGeometry(e.scale[0] * 0.42, e.scale[0] * 0.48, e.scale[1], 12)
            : new THREE.SphereGeometry(e.scale[0] * 0.56, 16, 12);
          const hull = new THREE.Mesh(hullGeo, new THREE.MeshStandardMaterial({ color: e.color || '#2a2d3a', roughness: 0.32, metalness: 0.84 }));
          hull.castShadow = !isSoftwareGl;
          const eye = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.24), new THREE.MeshBasicMaterial({ color: em }));
          eye.position.set(0, 0.08, 0.52);
          const halo = new THREE.Mesh(
            new THREE.TorusGeometry(e.scale[0] * 0.78, 0.055, 8, 24),
            new THREE.MeshBasicMaterial({ color: em }),
          );
          halo.rotation.x = Math.PI / 2;
          eg.add(hull, eye, halo);
          eg.position.set(e.position[0], e.position[1], e.position[2]);
          eg.rotation.set(...(e.rotation || [0, e.rotationY || 0, 0]));
          entitiesGroup.add(eg);
          entityObjects.set(e.id, eg);
          enemies.push({
            id: e.id,
            mesh: eg,
            originX: e.position[0],
            originZ: e.position[2],
            phase: Math.random() * Math.PI * 2,
            hp: 2,
            alive: true,
            hover: Boolean(e.hover),
          });
          enemyNavigation.register(e.id, e.position, 'hostile');
          continue;
        }

        // Prop / lamp / barrier
        const pg = new THREE.Group();
        const [sx, sy, sz] = e.scale;
        const pGeo = e.shape === 'cylinder'
          ? new THREE.CylinderGeometry(sx * 0.5, sx * 0.5, sy, 12)
          : e.shape === 'sphere'
            ? new THREE.SphereGeometry(sx * 0.5, 14, 10)
            : e.shape === 'cone'
              ? new THREE.ConeGeometry(sx * 0.5, sy, 12)
              : new THREE.BoxGeometry(sx, sy, sz);
        const body = new THREE.Mesh(pGeo, new THREE.MeshStandardMaterial({ color: e.color || '#2a303f', roughness: 0.42, metalness: 0.72 }));
        body.castShadow = !isSoftwareGl;
        body.receiveShadow = true;
        pg.add(body);

        if (e.emissive) {
          const strip = new THREE.Mesh(
            new THREE.BoxGeometry(e.shape === 'cylinder' ? sx * 2.2 : sx * 0.92, e.shape === 'cylinder' ? 0.22 : 0.14, e.shape === 'cylinder' ? 0.22 : sz + 0.06),
            new THREE.MeshBasicMaterial({ color: e.emissive }),
          );
          strip.position.y = e.shape === 'cylinder' ? sy * 0.46 : sy * 0.36;
          pg.add(strip);
        }
        pg.position.set(e.position[0], e.position[1], e.position[2]);
        pg.rotation.set(...(e.rotation || [0, e.rotationY || 0, 0]));
        entitiesGroup.add(pg);
        entityObjects.set(e.id, pg);
      }
      syncEditorSelection();
      applyLiveParams();
    };

    const applyAnimationTime = (time: number) => {
      const bp = blueprintRef.current;
      const animated = evaluateBlueprintAnimations(bp, time);
      for (const entity of bp.entities) {
        if (entity.type === 'player') continue;
        const object = entityObjects.get(entity.id);
        if (!object) continue;
        const transform = animated.get(entity.id);
        const position = transform?.position ?? entity.position;
        const rotation = transform?.rotation ?? entity.rotation ?? [0, entity.rotationY ?? 0, 0];
        const scale = transform?.scale ?? entity.scale;
        object.position.set(position[0], entity.type === 'building' ? position[1] + scale[1] * 0.5 : position[1], position[2]);
        object.rotation.set(rotation[0], rotation[1], rotation[2]);
        object.scale.set(scale[0] / entity.scale[0], scale[1] / entity.scale[1], scale[2] / entity.scale[2]);
      }
    };

    const syncEditorSelection = () => {
      if (!editorEnabledRef.current || playModeRef.current || terrainBrushModeRef.current || !selectedEntityIdRef.current) {
        transformControls.detach();
        transformControls.enabled = false;
        return;
      }
      const selectedEntity = blueprintRef.current.entities.find((entity) => entity.id === selectedEntityIdRef.current);
      if (!selectedEntity || selectedEntity.type === 'player') { transformControls.detach(); transformControls.enabled = false; return; }
      const target = entityObjects.get(selectedEntityIdRef.current);
      if (!target) { transformControls.detach(); transformControls.enabled = false; return; }
      transformControls.enabled = true;
      transformControls.setMode(editorTransformModeRef.current);
      transformControls.attach(target);
    };

    const resetView = () => {
      camera.position.set(playerPos.x + 0.5, playerPos.y + 3.0, playerPos.z + camDistRef.current);
      controls.target.set(playerPos.x, playerPos.y + 1.8, playerPos.z - 8);
      controls.update();
    };

    const resetGameState = () => {
      const bp = blueprintRef.current;
      const ammoParts = (bp.hud?.ammo || '30 / 120').split('/').map((s) => Number(s.trim()));
      gameState.hp = gameState.maxHp;
      gameState.shield = gameState.maxShield;
      gameState.clip = Number.isFinite(ammoParts[0]) && ammoParts[0] > 0 ? ammoParts[0] : 30;
      gameState.reserve = Number.isFinite(ammoParts[1]) && ammoParts[1] >= 0 ? ammoParts[1] : 120;
      gameState.score = 0;
      gameState.dmgCooldown = 0;
      gameState.status = playModeRef.current ? 'playing' : 'idle';
      for (const en of enemies) {
        en.alive = true;
        en.hp = 2;
        en.mesh.visible = true;
      }
    };

    const spawnExplosion = (pos: THREE.Vector3, colorHex: string) => {
      const geo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
      const mat = new THREE.MeshBasicMaterial({ color: colorHex });
      for (let i = 0; i < 12; i++) {
        const p = new THREE.Mesh(geo, mat);
        p.position.copy(pos);
        fxGroup.add(p);
        particles.push({
          mesh: p,
          vel: new THREE.Vector3((Math.random() - 0.5) * 14, Math.random() * 9, (Math.random() - 0.5) * 14),
          life: 0.55 + Math.random() * 0.25,
        });
      }
    };

    const shoot = () => {
      if (gameState.clip <= 0) {
        gameAudio.playReload();
        return;
      }
      gameState.clip -= 1;
      gameAudio.playBlaster();
      const dir = new THREE.Vector3(-Math.sin(playerYaw), 0, -Math.cos(playerYaw)).normalize();
      const boltGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.35, 8);
      boltGeo.rotateX(Math.PI / 2);
      const bolt = new THREE.Mesh(boltGeo, new THREE.MeshBasicMaterial({ color: '#22d3ee' }));
      bolt.position.copy(playerPos).add(new THREE.Vector3(0.38, 1.25, -0.4));
      bolt.lookAt(bolt.position.clone().add(dir));
      fxGroup.add(bolt);
      bolts.push({ mesh: bolt, vel: dir.multiplyScalar(48), life: 1.5 });
    };

    handlesRef.current = { rebuildScene, loadHdri, loadGroundTex, syncGlbs, applyLiveParams, resetView, resetGameState, syncEditorSelection, applyAnimationTime };
    rebuildScene(blueprintRef.current);
    resetView();
    if (blueprintRef.current.appliedHdriUrl) loadHdri(blueprintRef.current.appliedHdriUrl);

    const keys = new Set<string>();
    let lastPadJump = false;
    let lastPadFire = false;
    let lastPadReload = false;
    const onKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName || '')) return;
      const k = e.key.toLowerCase();
      keys.add(k);
      if (k === 'f' && playModeRef.current) shoot();
      if (k === ' ' && grounded) {
        jumpVel = 8.4 * Math.sqrt(Math.max(0.4, 1 / gravityRef.current * 1.1));
        grounded = false;
        gameAudio.playJump();
      }
      if (k === 'r' && gameState.reserve > 0 && gameState.clip < 30) {
        const take = Math.min(30 - gameState.clip, gameState.reserve);
        gameState.clip += take;
        gameState.reserve -= take;
        gameAudio.playReload();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    let downPos = { x: 0, y: 0 };
    let terrainPainting = false;
    const terrainRaycaster = new THREE.Raycaster();
    const terrainPointer = new THREE.Vector2();
    const paintTerrainAt = (event: PointerEvent) => {
      if (!editorEnabledRef.current || playModeRef.current || !terrainBrushModeRef.current) return;
      const rect = renderer.domElement.getBoundingClientRect();
      terrainPointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      terrainRaycaster.setFromCamera(terrainPointer, camera);
      const hit = terrainRaycaster.intersectObject(cityGround, false)[0];
      if (hit) onTerrainSculptRef.current?.(hit.point.x, hit.point.z);
    };
    const finishTerrainStroke = () => {
      if (!terrainPainting) return;
      terrainPainting = false;
      controls.enabled = true;
    };
    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
      if (editorEnabledRef.current && terrainBrushModeRef.current && !playModeRef.current) {
        terrainPainting = true;
        controls.enabled = false;
        renderer.domElement.setPointerCapture?.(e.pointerId);
        onTerrainStrokeStartRef.current?.();
        paintTerrainAt(e);
      }
    };
    const onPointerMove = (e: PointerEvent) => { if (terrainPainting) paintTerrainAt(e); };
    const onPointerUp = (e: PointerEvent) => {
      finishTerrainStroke();
      if (playModeRef.current && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) < 6) shoot();
    };
    const onPointerCancel = () => finishTerrainStroke();
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerCancel);
    renderer.domElement.addEventListener('lostpointercapture', onPointerCancel);

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer?.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let runtimePaused = false;
    let runtimeSession: RuntimeSession | null = null;
    let fpsAccum = 0;
    let fpsFrames = 0;
    let lastFps = 60;
    let lastMs = 16;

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
      const tStart = performance.now();
      const dt = Math.min(clock.getDelta(), 0.08);
      const t = clock.elapsedTime;
      applyAnimationTime(animationTimeRef.current);

      // Unified keyboard + standard gamepad input, sampled once per simulation tick.
      const pad = normalizeGamepadInput(navigator.getGamepads?.()[0] ?? null);
      const input = mergeConsoleInput(keys, navigator.getGamepads?.()[0] ?? null);
      if (pad.jump && !lastPadJump && grounded) { jumpVel = 8.4 * Math.sqrt(Math.max(0.4, 1 / gravityRef.current * 1.1)); grounded = false; gameAudio.playJump(); }
      if (pad.fire && !lastPadFire && playModeRef.current) shoot();
      if (pad.reload && !lastPadReload && gameState.reserve > 0 && gameState.clip < 30) { const take = Math.min(30 - gameState.clip, gameState.reserve); gameState.clip += take; gameState.reserve -= take; gameAudio.playReload(); }
      lastPadJump = pad.jump; lastPadFire = pad.fire; lastPadReload = pad.reload;
      const fwd = input.forward;
      const side = input.strafe;
      const moving = fwd !== 0 || side !== 0;
      const wasGrounded = grounded;
      const moveSpeed = speedRef.current * (input.sprint ? 1.5 : 1.0);
      const moveX = moving ? (side / Math.max(1, Math.hypot(side, fwd))) * moveSpeed * dt : 0;
      const moveZ = moving ? (-fwd / Math.max(1, Math.hypot(side, fwd))) * moveSpeed * dt : 0;
      if (moving) {
        playerYaw = THREE.MathUtils.lerp(playerYaw, Math.atan2(-side, fwd), 0.14);
        playerObj.leftLeg.rotation.x = Math.sin(t * 11) * 0.45;
        playerObj.rightLeg.rotation.x = -Math.sin(t * 11) * 0.45;
        if (wasGrounded && playModeRef.current) gameAudio.playFootstep();
      } else {
        playerObj.leftLeg.rotation.x *= 0.85;
        playerObj.rightLeg.rotation.x *= 0.85;
      }

      if (!grounded) jumpVel -= 19.6 * gravityRef.current * dt;
      if (physicsWorld) {
        const result = physicsWorld.move([playerPos.x, playerPos.y, playerPos.z], [moveX, moveZ], jumpVel, dt);
        playerPos.set(result.position[0], result.position[1], result.position[2]);
        grounded = result.grounded;
        jumpVel = result.verticalVelocity;
      } else {
        playerPos.x = THREE.MathUtils.clamp(playerPos.x + moveX, -8.2, 8.2);
        playerPos.z = THREE.MathUtils.clamp(playerPos.z + moveZ, -48, 26);
        if (!grounded) {
          playerPos.y += jumpVel * dt;
          if (playerPos.y <= 0) { playerPos.y = 0; jumpVel = 0; grounded = true; }
        }
      }
      if (grounded && !wasGrounded && jumpVel <= 0) jumpVel = 0;

      playerObj.root.position.copy(playerPos);
      playerObj.root.rotation.y = playerYaw;

      // Third-person chase camera in Play Mode or Chase tool
      if (playModeRef.current || toolRef.current === 'chase' || moving) {
        const desiredCam = new THREE.Vector3(playerPos.x + 0.55, playerPos.y + 2.65, playerPos.z + camDistRef.current);
        camera.position.lerp(desiredCam, playModeRef.current ? 0.12 : 0.08);
        controls.target.lerp(new THREE.Vector3(playerPos.x, playerPos.y + 1.8, playerPos.z - 8), 0.14);
      }

      // Hover cars & ambient animation
      for (const m of movers) {
        if (blueprintRef.current.animationTracks?.some((track) => track.entityId === m.id)) continue;
        m.mesh.position.y = m.baseY + Math.sin(t * 2.2 + m.phase) * (m.hover ? 0.35 : 0.0);
        if (m.speed > 0) {
          m.mesh.position.z += (m.mesh.rotation.y > 1.5 ? 1 : -1) * m.speed * dt;
          if (m.mesh.position.z < -62) m.mesh.position.z = 28;
          if (m.mesh.position.z > 30) m.mesh.position.z = -58;
        }
      }

      // Yuka NPC steering: patrol while editing, pursue while playing.
      if (gameState.dmgCooldown > 0) gameState.dmgCooldown -= dt;
      enemyNavigation.update(dt, [playerPos.x, playerPos.y, playerPos.z], playModeRef.current);
      for (const en of enemies) {
        if (!en.alive) continue;
        const hasAnimationTrack = blueprintRef.current.animationTracks?.some((track) => track.entityId === en.id);
        const agentPosition = hasAnimationTrack ? null : enemyNavigation.getPosition(en.id);
        if (agentPosition) {
          en.mesh.position.x = THREE.MathUtils.damp(en.mesh.position.x, agentPosition[0], 6, dt);
          en.mesh.position.z = THREE.MathUtils.damp(en.mesh.position.z, agentPosition[2], 6, dt);
        }
        if (!hasAnimationTrack) {
          if (en.hover) en.mesh.position.y = 2.3 + Math.sin(t * 2.5 + en.phase) * 0.3;
          else en.mesh.position.y = Math.max(0.8, en.mesh.position.y);
          en.mesh.lookAt(playerPos.x, en.mesh.position.y, playerPos.z);
        }

        if (playModeRef.current && gameState.status === 'playing' && gameState.dmgCooldown <= 0) {
          if (en.mesh.position.distanceTo(playerPos) < 2.2) {
            gameState.dmgCooldown = 1.0;
            if (gameState.shield > 0) gameState.shield = Math.max(0, gameState.shield - 15);
            else gameState.hp = Math.max(0, gameState.hp - 15);
            gameAudio.playHit();
            if (gameState.hp <= 0) gameState.status = 'lost';
          }
        }
      }

      // Blaster bolts
      for (let i = bolts.length - 1; i >= 0; i--) {
        const b = bolts[i];
        b.mesh.position.addScaledVector(b.vel, dt);
        b.life -= dt;
        for (const en of enemies) {
          if (en.alive && en.mesh.position.distanceTo(b.mesh.position) < 1.8) {
            en.hp -= 1;
            b.life = 0;
            spawnExplosion(b.mesh.position, '#22d3ee');
            if (en.hp <= 0) {
              en.alive = false;
              en.mesh.visible = false;
              gameState.score += 150;
              spawnExplosion(en.mesh.position, '#f43f5e');
              gameAudio.playExplosion();
              if (enemies.every((x) => !x.alive)) {
                gameState.status = 'won';
                gameAudio.playVictory();
              }
            }
            break;
          }
        }
        if (b.life <= 0) {
          fxGroup.remove(b.mesh);
          b.mesh.geometry.dispose();
          bolts.splice(i, 1);
        }
      }

      // Explosion particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.vel.y -= 18 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.life -= dt;
        p.mesh.scale.setScalar(Math.max(0.01, p.life));
        if (p.life <= 0) {
          fxGroup.remove(p.mesh);
          particles.splice(i, 1);
        }
      }

      controls.update();
      if (composer) composer.render();
      else renderer.render(scene, camera);

      const frameMs = Math.max(1, performance.now() - tStart);
      fpsAccum += dt;
      fpsFrames += 1;
      if (fpsAccum >= 0.25) {
        lastFps = Math.min(120, Math.round(fpsFrames / fpsAccum));
        lastMs = Math.round(frameMs);
        fpsAccum = 0;
        fpsFrames = 0;
        onStatsRef.current({
          fps: lastFps,
          frameMs: lastMs,
          playerPos: [playerPos.x, playerPos.y, playerPos.z],
          playerYaw,
          hp: gameState.hp,
          maxHp: gameState.maxHp,
          shield: gameState.shield,
          maxShield: gameState.maxShield,
          ammoClip: gameState.clip,
          ammoReserve: gameState.reserve,
          score: gameState.score,
          enemiesRemaining: enemies.filter((e) => e.alive).length,
          totalEnemies: enemies.length,
          gameState: gameState.status,
        });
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
      getDiagnostics: () => ({ fps: lastFps, frameTimeMs: lastMs }),
    })));
    const resolution = runtimeRegistry.resolve({
      target: 'web',
      requiredCapabilities: ['3d-rendering', 'gltf-assets'],
      optionalCapabilities: ['post-processing', 'bvh-raycast'],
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
      const projectManifest: OminiProjectManifest = {
        schemaVersion: 1,
        projectId: 'studio-preview',
        title: 'Omini Studio Preview',
        targetProfiles: ['web'],
        requiredCapabilities: ['3d-rendering', 'gltf-assets'],
        optionalCapabilities: ['post-processing', 'bvh-raycast'],
      };
      try {
        await session.load(projectManifest);
        if (disposed) { await session.dispose(); return; }
        await session.start();
        if (document.visibilityState === 'hidden') session.pause();
        else if (!disposed) tick();
      } catch (error) {
        console.error('[Omini runtime] Studio session failed to start.', error);
      }
    };
    void startRuntime();

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', visibilityHandler);
      void runtimeSession?.dispose();
      physicsBuildId += 1;
      enemyNavigation.clear();
      physicsWorld?.dispose();
      physicsWorld = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerCancel);
      renderer.domElement.removeEventListener('lostpointercapture', onPointerCancel);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      clearGroup(entitiesGroup);
      clearGroup(glbGroup);
      clearGroup(fxGroup);
      roadTexSet.map.dispose();
      roadTexSet.roughnessMap.dispose();
      defaultEnvTex.dispose();
      activeHdriTex?.dispose();
      pmrem.dispose();
      transformControls.detach();
      transformControls.dispose();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      handlesRef.current = null;
    };
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#10131a]">
      <div ref={mountRef} className="h-full w-full" />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0d1017]/95 p-6 text-center">
          <div>
            <p className="font-display text-lg font-semibold text-white">3D Viewport Paused</p>
            <p className="mt-1 text-xs text-slate-400">WebGL rendering context interrupted.</p>
          </div>
        </div>
      )}
    </div>
  );
};
