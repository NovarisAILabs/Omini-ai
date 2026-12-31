export type GameEntityType = 'player' | 'enemy' | 'vehicle' | 'building' | 'prop';

export type GameEntityShape = 'box' | 'sphere' | 'cylinder' | 'cone';

export interface GameEntity {
  id: string;
  name: string;
  type: GameEntityType;
  shape: GameEntityShape;
  color: string;
  emissive?: string;
  position: [number, number, number];
  scale: [number, number, number];
  rotationY?: number;
  rotation?: [number, number, number];
  hover?: boolean;
  label?: string;
  glbUrl?: string;
}

export interface GameHudBlueprint {
  hp: number;
  shield: number;
  ammo: string;
}

export interface TerrainBlueprint {
  segments: 32;
  heights: number[];
}


export interface TransformKeyframe {
  id: string;
  time: number;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
}

export interface EntityAnimationTrack {
  entityId: string;
  keyframes: TransformKeyframe[];
}

export interface GameBlueprint {
  terrain?: TerrainBlueprint;
  animationTracks?: EntityAnimationTrack[];
  gameTitle: string;
  prompt?: string;
  skyColor: string;
  horizonColor?: string;
  fogDensity: number;
  sunIntensity: number;
  polyHavenHdriQuery: string;
  appliedHdriName?: string;
  appliedHdriUrl?: string | null;
  sketchfabSearchQueries: string[];
  freesoundSearchQueries: string[];
  entities: GameEntity[];
  hud: GameHudBlueprint;
}

export interface StudioLogEntry {
  id: string;
  kind: 'player' | 'vehicle' | 'enemy' | 'sky' | 'sfx' | 'building' | 'system';
  label: string;
  value: string;
}

export type ViewportTool = 'orbit' | 'move' | 'fly' | 'chase' | 'reset';

export type StudioDrawer = 'none' | 'objects' | 'scripts' | 'terrain' | 'libraries';

export interface LiveStudioStats {
  fps: number;
  frameMs: number;
  playerPos: [number, number, number];
  playerYaw: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  ammoClip: number;
  ammoReserve: number;
  score: number;
  enemiesRemaining: number;
  totalEnemies: number;
  gameState: 'idle' | 'playing' | 'won' | 'lost';
}

export interface StudioServiceStatus {
  geminiActive: boolean;
  groqConfigured?: boolean;
  activeProvider?: 'gemini' | 'groq' | 'none';
  sketchfabConfigured: boolean;
  freesoundConfigured: boolean;
  polyHavenReady: boolean;
}

export interface AssetPresetItem {
  id: string;
  name: string;
  type: GameEntityType;
  shape: GameEntityShape;
  color: string;
  emissive: string;
  scale: [number, number, number];
  y: number;
  hover?: boolean;
}

export const ASSET_PRESET_LIBRARY: AssetPresetItem[] = [
  {
    id: 'preset-hover-car',
    name: 'Hover Cruiser',
    type: 'vehicle',
    shape: 'box',
    color: '#252b38',
    emissive: '#38bdf8',
    scale: [2.2, 0.72, 4.6],
    y: 4.2,
    hover: true,
  },
  {
    id: 'preset-cyber-tower',
    name: 'Neon Skyscraper',
    type: 'building',
    shape: 'box',
    color: '#1b202c',
    emissive: '#a855f7',
    scale: [7.5, 24, 7.5],
    y: 12,
  },
  {
    id: 'preset-enemy-drone',
    name: 'Security Drone',
    type: 'enemy',
    shape: 'sphere',
    color: '#2c3240',
    emissive: '#f43f5e',
    scale: [1.3, 1.3, 1.3],
    y: 2.2,
    hover: true,
  },
  {
    id: 'preset-neon-barrier',
    name: 'Plasma Barrier',
    type: 'prop',
    shape: 'box',
    color: '#1e293b',
    emissive: '#22d3ee',
    scale: [3.4, 1.1, 0.5],
    y: 0.55,
  },
  {
    id: 'preset-energy-crate',
    name: 'Supply Crate',
    type: 'prop',
    shape: 'box',
    color: '#2e3440',
    emissive: '#f59e0b',
    scale: [1.2, 1.2, 1.2],
    y: 0.6,
  },
  {
    id: 'preset-street-beacon',
    name: 'Street Pylon',
    type: 'prop',
    shape: 'cylinder',
    color: '#202632',
    emissive: '#ec4899',
    scale: [0.35, 5.2, 0.35],
    y: 2.6,
  },
];
