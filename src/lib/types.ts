export type BiomeType = 'citadel' | 'arctic' | 'desert' | 'volcanic' | 'forest' | 'orbital';

export type AssetCategory = 'Mechs' | 'Architecture' | 'Vehicles' | 'Props' | 'NPCs';

export type PrimitiveType =
  | 'box'
  | 'cylinder'
  | 'cone'
  | 'sphere'
  | 'octahedron'
  | 'torus'
  | 'dodecahedron'
  | 'capsule';

export type PartAnimation = 'none' | 'spin' | 'bob' | 'pulse_glow' | 'sway';

export interface AssetPart {
  name: string;
  geometry: PrimitiveType;
  position: [number, number, number];
  rotation: [number, number, number]; // radians
  scale: [number, number, number];
  color: string; // #rrggbb
  roughness: number; // 0..1
  metalness: number; // 0..1
  emissive?: string; // #rrggbb
  emissiveIntensity?: number; // 0..3
  animation?: PartAnimation;
}

export interface WorldStructure {
  id: string;
  name: string;
  archetype: 'monolith' | 'spire' | 'shrine' | 'arch' | 'mech' | 'starship' | 'ruin' | 'pillar' | 'beacon';
  /** Semantic hint used to match locally imported library assets during world assembly. */
  assetQuery?: string;
  position: [number, number, number];
  rotationY: number;
  scale: number;
  primaryColor: string;
  accentColor: string;
  emissiveColor?: string;
  parts?: AssetPart[];
}

export type NpcAttitude = 'hostile' | 'wary' | 'neutral' | 'allied' | 'devoted';

export interface NpcProfile {
  id: string;
  name: string;
  role: string;
  faction: string;
  personality: string;
  greeting: string;
  goal: string;
  position: [number, number, number];
  armorColor: string;
  accentColor: string;
  trust: number; // -100..100
  attitude: NpcAttitude;
  learnedTraits: string[];
  memorySummary: string;
  history: {
    role: 'player' | 'npc';
    text: string;
    timestamp: number;
  }[];
  suggestedChoices: {
    label: string;
    intent: string;
  }[];
}

export interface WorldQuest {
  id: string;
  title: string;
  objective: string;
  status: 'active' | 'completed';
  rewardCredits: number;
}

export interface WorldSpec {
  title: string;
  summary: string;
  biome: BiomeType;
  prompt: string;
  skyColor: string;
  fogColor: string;
  fogDensity: number;
  groundColor: string;
  secondaryGroundColor: string;
  sunColor: string;
  sunIntensity: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  terrainAmplitude: number;
  terrainFrequency: number;
  waterLevel: number | null;
  waterColor?: string;
  foliageCount: number;
  foliageColor: string;
  rockCount: number;
  rockColor: string;
  floatingIslands: boolean;
  gravity: number;
  agentNotes: {
    architect: string;
    designer: string;
    narrative: string;
  };
  structures: WorldStructure[];
  npcs: NpcProfile[];
  quests: WorldQuest[];
}

export interface SavedWorld {
  worldId: string;
  ownerId: string;
  ownerName: string;
  title: string;
  prompt: string;
  biome: BiomeType;
  visibility: 'public' | 'private';
  summary?: string;
  skyColor: string;
  fogColor: string;
  groundColor: string;
  sunColor: string;
  spec: WorldSpec;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudioAsset {
  assetId: string;
  ownerId: string;
  ownerName: string;
  name: string;
  category: AssetCategory;
  prompt?: string;
  thumbnailUrl?: string;
  parts: AssetPart[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MarketListing {
  listingId: string;
  assetId: string;
  sellerId: string;
  sellerName: string;
  buyerId?: string;
  title: string;
  description: string;
  category: AssetCategory;
  priceCredits: number;
  status: 'active' | 'sold' | 'cancelled';
  thumbnailUrl?: string;
  parts: AssetPart[];
  isStarter?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TradeTransaction {
  txId: string;
  listingId: string;
  assetTitle: string;
  sellerId: string;
  buyerId: string;
  priceCredits: number;
  createdAt?: unknown;
}

export interface RemotePlayer {
  id: string;
  displayName: string;
  color: string;
  position: [number, number, number];
  rotationY: number;
  speaking: boolean;
  voiceJoined: boolean;
}

export interface SpawnedProp {
  id: string;
  name: string;
  category: AssetCategory;
  ownerId: string;
  ownerName: string;
  position: [number, number, number];
  rotationY: number;
  scale: number;
  parts: AssetPart[];
}

export interface WorldEventLog {
  id: string;
  text: string;
  timestamp: number;
  kind: 'multiplayer' | 'npc' | 'market' | 'agent';
}

export type CameraMode = 'orbit' | 'walk' | 'fly';

export type LightingPreset = 'dawn' | 'zenith' | 'dusk' | 'obsidian';

export type StudioTab = 'studio' | 'assets' | 'libraries' | 'characters' | 'market';

export type CsgShapeType = 'box' | 'cylinder' | 'sphere' | 'cone' | 'torus';

export type CsgOperation = 'union' | 'subtract' | 'intersect';

export interface CsgStep {
  op: CsgOperation;
  shape: CsgShapeType;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
}

export interface CsgRecipe {
  name: string;
  description: string;
  material: {
    color: string;
    roughness: number;
    metalness: number;
  };
  base: {
    shape: CsgShapeType;
    position: [number, number, number];
    rotation: [number, number, number];
    scale: [number, number, number];
  };
  operations: CsgStep[];
}

export interface PolyHavenItem {
  id: string;
  name: string;
  categories: string[];
  thumbnailUrl: string;
  type: 'hdri' | 'texture';
}

export interface SketchfabItem {
  uid: string;
  name: string;
  author: string;
  thumbnailUrl: string;
  viewerUrl: string;
  license: string;
  faceCount: number;
}

export interface FreesoundItem {
  id: number;
  name: string;
  duration: number;
  username: string;
  previewUrl: string;
  license: string;
}

export interface PolyHavenModelItem {
  id: string;
  name: string;
  category: string;
  tags: string[];
  authors: string[];
  thumbnailUrl: string;
  sourceUrl: string;
  license: 'CC0-1.0';
}

export interface ImportedAssetSource {
  providerId: string;
  providerAssetId: string;
  sourceUrl: string;
  licenseId: string;
  attributionText: string;
  authors?: string[];
  category?: string;
  tags?: string[];
}

export interface ImportedGlbAsset {
  id: string;
  name: string;
  url: string; // Object URL or HTTPS URL
  scale: number;
  position: [number, number, number];
  source?: ImportedAssetSource;
}

export interface GameHudState {
  active: boolean;
  score: number;
  health: number;
  maxHealth: number;
  collected: number;
  totalCollectibles: number;
  dronesDestroyed: number;
  totalDrones: number;
  elapsedSec: number;
  status: 'idle' | 'playing' | 'won' | 'lost';
}

