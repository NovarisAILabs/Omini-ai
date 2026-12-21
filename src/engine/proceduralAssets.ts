import * as THREE from 'three';
import type { AssetPart, PrimitiveType, WorldStructure } from '../lib/types';
import {
  ASTRAL_SPIRE_PARTS,
  INTERCEPTOR_PARTS,
  RELIC_SHRINE_PARTS,
  VANGUARD_MECH_PARTS,
} from '../lib/blueprints';

export function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function groundHeightAt(
  x: number,
  z: number,
  amplitude: number,
  frequency: number,
): number {
  const dist = Math.hypot(x, z);
  // Keep central citadel plaza flat for crisp NPC and shrine grounding
  const plazaBlend = THREE.MathUtils.smoothstep(dist, 9.5, 22);
  const h =
    Math.sin(x * frequency) * Math.cos(z * frequency * 0.9) * amplitude +
    Math.sin((x + z) * frequency * 1.9 + 1.2) * (amplitude * 0.34) +
    Math.cos(x * frequency * 3.1 - z * frequency * 2.4) * (amplitude * 0.14);
  // Rise gently near outer horizon to frame natural perimeter ridge
  const ridge = THREE.MathUtils.smoothstep(dist, 34, 66) * (amplitude * 2.3 + 4.5);
  return h * plazaBlend + ridge;
}

export function createTerrainTexture(
  primaryHex: string,
  secondaryHex: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, size, size);

  const c1 = new THREE.Color(primaryHex);
  const c2 = new THREE.Color(secondaryHex);

  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1.5 + rand() * 9;
    const t = rand();
    const mix = c1.clone().lerp(c2, t);
    const alpha = 0.08 + rand() * 0.16;
    ctx.fillStyle = `rgba(${Math.round(mix.r * 255)}, ${Math.round(mix.g * 255)}, ${Math.round(mix.b * 255)}, ${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle architectural stone strata lines
  ctx.strokeStyle = `rgba(255, 255, 255, 0.035)`;
  ctx.lineWidth = 1;
  for (let i = 0; i < 64; i++) {
    const y = rand() * size;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + (rand() - 0.5) * 14);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(16, 16);
  texture.anisotropy = Math.min(8, maxAnisotropy);
  return texture;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.52)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const geometryCache = new Map<PrimitiveType, THREE.BufferGeometry>();

function getUnitGeometry(type: PrimitiveType): THREE.BufferGeometry {
  let geo = geometryCache.get(type);
  if (geo) return geo;
  switch (type) {
    case 'cylinder':
      geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
      break;
    case 'cone':
      geo = new THREE.ConeGeometry(0.5, 1, 16);
      break;
    case 'sphere':
      geo = new THREE.SphereGeometry(0.5, 22, 16);
      break;
    case 'octahedron':
      geo = new THREE.OctahedronGeometry(0.55, 0);
      break;
    case 'torus':
      geo = new THREE.TorusGeometry(0.5, 0.14, 12, 32);
      break;
    case 'dodecahedron':
      geo = new THREE.DodecahedronGeometry(0.52, 0);
      break;
    case 'capsule':
      geo = new THREE.CapsuleGeometry(0.32, 0.5, 8, 16);
      break;
    case 'box':
    default:
      geo = new THREE.BoxGeometry(1, 1, 1);
      break;
  }
  geometryCache.set(type, geo);
  return geo;
}

export interface AnimatedPartEntry {
  mesh: THREE.Mesh;
  animation: string;
  baseY: number;
  baseEmissive: number;
}

export function buildAssetFromParts(
  parts: AssetPart[],
  castShadow = true,
): { group: THREE.Group; animated: AnimatedPartEntry[] } {
  const group = new THREE.Group();
  const inner = new THREE.Group();
  const animated: AnimatedPartEntry[] = [];

  for (const p of parts) {
    const geo = getUnitGeometry(p.geometry);
    const hasEmissive = Boolean(p.emissive && (p.emissiveIntensity ?? 0) > 0);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(p.color),
      roughness: THREE.MathUtils.clamp(p.roughness ?? 0.5, 0.06, 0.98),
      metalness: THREE.MathUtils.clamp(p.metalness ?? 0.2, 0, 1),
      emissive: hasEmissive ? new THREE.Color(p.emissive!) : new THREE.Color(0x000000),
      emissiveIntensity: hasEmissive ? THREE.MathUtils.clamp(p.emissiveIntensity ?? 1, 0, 3) : 0,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = p.name;
    mesh.position.set(p.position[0], p.position[1], p.position[2]);
    mesh.rotation.set(p.rotation[0], p.rotation[1], p.rotation[2]);
    mesh.scale.set(
      Math.max(0.04, p.scale[0]),
      Math.max(0.04, p.scale[1]),
      Math.max(0.04, p.scale[2]),
    );
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    inner.add(mesh);

    if (p.animation && p.animation !== 'none') {
      animated.push({
        mesh,
        animation: p.animation,
        baseY: mesh.position.y,
        baseEmissive: mat.emissiveIntensity,
      });
    }
  }

  // Ground assembly strictly at y = 0 bottom-center
  inner.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner);
  if (Number.isFinite(box.min.y)) {
    inner.position.y -= box.min.y;
  }
  group.add(inner);
  return { group, animated };
}

function buildMonolith(primary: string, accent: string, emissive?: string): { group: THREE.Group; animated: AnimatedPartEntry[] } {
  const parts: AssetPart[] = [
    { name: 'lower_shard', geometry: 'cone', position: [0, 1.35, 0], rotation: [Math.PI, 0, 0], scale: [1.55, 2.7, 1.15], color: primary, roughness: 0.65, metalness: 0.4 },
    { name: 'mid_core', geometry: 'octahedron', position: [0, 2.95, 0], rotation: [0, 0.35, 0], scale: [0.92, 0.92, 0.92], color: emissive || accent, roughness: 0.16, metalness: 0.25, emissive: emissive || accent, emissiveIntensity: 1.5, animation: 'spin' },
    { name: 'upper_body', geometry: 'box', position: [0, 5.2, 0], rotation: [0, 0.1, 0], scale: [1.35, 3.6, 0.95], color: primary, roughness: 0.6, metalness: 0.45 },
    { name: 'gold_collar_1', geometry: 'box', position: [0, 3.6, 0], rotation: [0, 0.1, 0], scale: [1.52, 0.28, 1.12], color: accent, roughness: 0.24, metalness: 0.94 },
    { name: 'gold_collar_2', geometry: 'box', position: [0, 6.2, 0], rotation: [0, 0.1, 0], scale: [1.46, 0.22, 1.06], color: accent, roughness: 0.24, metalness: 0.94 },
    { name: 'crown_cap', geometry: 'cone', position: [0, 7.6, 0], rotation: [0, 0.78, 0], scale: [1.18, 1.3, 0.85], color: primary, roughness: 0.55, metalness: 0.5 },
    { name: 'orbital_ring', geometry: 'torus', position: [0, 2.95, 0], rotation: [Math.PI / 2.2, 0.2, 0], scale: [1.85, 1.85, 0.18], color: accent, roughness: 0.22, metalness: 0.94, animation: 'spin' },
  ];
  return buildAssetFromParts(parts);
}

function buildArch(primary: string, accent: string): { group: THREE.Group; animated: AnimatedPartEntry[] } {
  const parts: AssetPart[] = [
    { name: 'plinth_l', geometry: 'box', position: [-2.6, 0.3, 0], rotation: [0, 0, 0], scale: [1.5, 0.6, 1.5], color: primary, roughness: 0.86, metalness: 0.12 },
    { name: 'plinth_r', geometry: 'box', position: [2.6, 0.3, 0], rotation: [0, 0, 0], scale: [1.5, 0.6, 1.5], color: primary, roughness: 0.86, metalness: 0.12 },
    { name: 'column_l', geometry: 'box', position: [-2.55, 2.2, 0], rotation: [0, 0, -0.05], scale: [0.95, 3.4, 0.95], color: primary, roughness: 0.82, metalness: 0.15 },
    { name: 'column_r', geometry: 'box', position: [2.55, 2.2, 0], rotation: [0, 0, 0.05], scale: [0.95, 3.4, 0.95], color: primary, roughness: 0.82, metalness: 0.15 },
    { name: 'trim_l', geometry: 'box', position: [-2.08, 2.2, 0], rotation: [0, 0, -0.05], scale: [0.12, 3.2, 0.25], color: accent, roughness: 0.26, metalness: 0.92 },
    { name: 'trim_r', geometry: 'box', position: [2.08, 2.2, 0], rotation: [0, 0, 0.05], scale: [0.12, 3.2, 0.25], color: accent, roughness: 0.26, metalness: 0.92 },
    { name: 'beam', geometry: 'box', position: [0, 4.1, 0], rotation: [0, 0, 0], scale: [6.4, 0.72, 1.25], color: primary, roughness: 0.8, metalness: 0.18 },
    { name: 'beam_crest', geometry: 'box', position: [0, 4.58, 0], rotation: [0, 0, 0], scale: [4.6, 0.24, 1.0], color: accent, roughness: 0.25, metalness: 0.92 },
  ];
  return buildAssetFromParts(parts);
}

function buildBeacon(primary: string, accent: string, emissive?: string): { group: THREE.Group; animated: AnimatedPartEntry[] } {
  const glow = emissive || '#f59e0b';
  const parts: AssetPart[] = [
    { name: 'base', geometry: 'cylinder', position: [0, 0.25, 0], rotation: [0, 0, 0], scale: [1.8, 0.5, 1.8], color: primary, roughness: 0.78, metalness: 0.22 },
    { name: 'brace_1', geometry: 'box', position: [0.65, 1.2, 0], rotation: [0, 0, 0.25], scale: [0.22, 1.8, 0.22], color: accent, roughness: 0.3, metalness: 0.88 },
    { name: 'brace_2', geometry: 'box', position: [-0.65, 1.2, 0], rotation: [0, 0, -0.25], scale: [0.22, 1.8, 0.22], color: accent, roughness: 0.3, metalness: 0.88 },
    { name: 'stem', geometry: 'cylinder', position: [0, 1.9, 0], rotation: [0, 0, 0], scale: [0.42, 2.8, 0.42], color: primary, roughness: 0.45, metalness: 0.75 },
    { name: 'halo', geometry: 'torus', position: [0, 3.6, 0], rotation: [Math.PI / 2, 0, 0], scale: [1.3, 1.3, 0.2], color: accent, roughness: 0.24, metalness: 0.94, animation: 'spin' },
    { name: 'core', geometry: 'octahedron', position: [0, 3.6, 0], rotation: [0, 0, 0], scale: [0.62, 0.88, 0.62], color: glow, roughness: 0.14, metalness: 0.2, emissive: glow, emissiveIntensity: 1.9, animation: 'bob' },
  ];
  return buildAssetFromParts(parts);
}

export function buildWorldStructure(spec: WorldStructure): { group: THREE.Group; animated: AnimatedPartEntry[] } {
  if (spec.parts && spec.parts.length > 0) {
    return buildAssetFromParts(spec.parts);
  }
  switch (spec.archetype) {
    case 'shrine':
      return buildAssetFromParts(RELIC_SHRINE_PARTS);
    case 'spire':
      return buildAssetFromParts(ASTRAL_SPIRE_PARTS);
    case 'mech':
      return buildAssetFromParts(VANGUARD_MECH_PARTS);
    case 'starship':
      return buildAssetFromParts(INTERCEPTOR_PARTS);
    case 'monolith':
      return buildMonolith(spec.primaryColor, spec.accentColor, spec.emissiveColor);
    case 'arch':
      return buildArch(spec.primaryColor, spec.accentColor);
    case 'beacon':
    case 'pillar':
    case 'ruin':
    default:
      return buildBeacon(spec.primaryColor, spec.accentColor, spec.emissiveColor);
  }
}

export function buildCharacterModel(
  armorColor: string,
  accentColor: string,
  isNpc: boolean,
): { group: THREE.Group; speakingRing: THREE.Mesh } {
  const group = new THREE.Group();
  const armorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(armorColor),
    roughness: 0.42,
    metalness: 0.72,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentColor),
    roughness: 0.25,
    metalness: 0.9,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentColor),
    emissive: new THREE.Color(accentColor),
    emissiveIntensity: isNpc ? 1.5 : 1.8,
    roughness: 0.14,
    metalness: 0.2,
  });

  const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.36), armorMat);
  bootL.position.set(-0.18, 0.09, 0.04);
  const bootR = bootL.clone();
  bootR.position.x = 0.18;

  const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.72, 12), armorMat);
  legL.position.set(-0.18, 0.52, 0);
  const legR = legL.clone();
  legR.position.x = 0.18;

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.72, 0.38), armorMat);
  torso.position.set(0, 1.24, 0);
  torso.castShadow = true;

  const chestBand = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.42), trimMat);
  chestBand.position.set(0, 1.38, 0);

  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.48, 6, 10), armorMat);
  armL.position.set(-0.44, 1.18, 0);
  const armR = armL.clone();
  armR.position.x = 0.44;

  const pauldronL = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), trimMat);
  pauldronL.position.set(-0.43, 1.52, 0);
  const pauldronR = pauldronL.clone();
  pauldronR.position.x = 0.43;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 16, 14), armorMat);
  head.position.set(0, 1.84, 0);
  head.castShadow = true;

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.12), visorMat);
  visor.position.set(0, 1.86, 0.19);

  // Speaking / selection indicator ring sitting just above ground
  const ringMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(accentColor),
    transparent: true,
    opacity: isNpc ? 0.36 : 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const speakingRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.76, 32), ringMat);
  speakingRing.rotation.x = -Math.PI / 2;
  speakingRing.position.y = 0.04;

  [bootL, bootR, legL, legR, torso, chestBand, armL, armR, pauldronL, pauldronR, head, visor].forEach((m) => {
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  });
  group.add(speakingRing);

  return { group, speakingRing };
}
