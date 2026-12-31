import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Activity,
  Box,
  Car,
  ChevronDown,
  ChevronRight,
  CloudSun,
  Code2,
  Download,
  FolderOpen,
  Gauge,
  Gamepad2,
  Globe,
  Layers,
  Loader2,
  LogOut,
  Maximize2,
  Mountain,
  Move,
  PanelsTopLeft,
  Orbit,
  Plane,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  Upload,
  User as UserIcon,
  Video,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import { auth, signInWithGoogle, signOutUser } from './lib/firebase';
import {
  ASSET_PRESET_LIBRARY,
  type AssetPresetItem,
  type GameBlueprint,
  type LiveStudioStats,
  type StudioDrawer,
  type StudioLogEntry,
  type StudioServiceStatus,
  type ViewportTool,
} from './lib/studioTypes';
import type { CsgRecipe, ImportedAssetSource, ImportedGlbAsset, RemotePlayer, WorldSpec } from './lib/types';
import { ColyseusOnlineClient } from './engine/colyseusOnlineClient';
import { listStoredGlbAssets, storeGlbAsset } from './engine/projectAssetStore';
import { DEFAULT_CYBERPUNK_GAME, PROMPT_IDEAS } from './lib/defaultCyberpunkGame';
import { downloadStandaloneGame } from './lib/exportGame';
import { parsePreviewProject, PREVIEW_SAVE_KEY, serializePreviewProject } from './engine/previewProject';
import { gameAudio } from './engine/audioEngine';
import { removeEntityKeyframe, setEntityKeyframe } from './engine/animationTimeline';
import { StudioViewport } from './components/StudioViewport';
import { WorldViewport } from './components/WorldViewport';
import { StudioDrawers } from './components/StudioDrawers';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BrainBuilderPanel } from './components/BrainBuilderPanel';
import { EditorWorkspace } from './components/EditorWorkspace';
import {
  EMPTY_EDITOR_HISTORY,
  duplicateGameEntity,
  patchGameEntity,
  pushEditorHistory,
  redoEditorHistory,
  removeGameEntity,
  sculptTerrain,
  undoEditorHistory,
  type EditableEntityPatch,
  type TerrainBrushMode,
} from './engine/editorModel';

function buildLogsFromBlueprint(bp: GameBlueprint): StudioLogEntry[] {
  const player = bp.entities.find((e) => e.type === 'player');
  const vehicles = bp.entities.filter((e) => e.type === 'vehicle');
  const enemies = bp.entities.filter((e) => e.type === 'enemy');
  const buildings = bp.entities.filter((e) => e.type === 'building');

  return [
    {
      id: 'log-player',
      kind: 'player',
      label: 'Player',
      value: `${player?.name || 'Cyber_Warrior_Heavy'}.glb`,
    },
    {
      id: 'log-vehicles',
      kind: 'vehicle',
      label: 'Vehicles',
      value: vehicles.length > 0 ? `${vehicles[0].name} (+${Math.max(0, vehicles.length - 1)} units)` : 'None spawned',
    },
    {
      id: 'log-enemies',
      kind: 'enemy',
      label: 'World',
      value: `${buildings.length} structures · ${enemies.length} enemies`,
    },
    {
      id: 'log-sky',
      kind: 'sky',
      label: 'Sky',
      value: bp.appliedHdriName || 'procedural_sunset_dome',
    },
    {
      id: 'log-sfx',
      kind: 'sfx',
      label: 'SFX',
      value: `${(bp.freesoundSearchQueries[0] || 'ambient_neon_hum').replace(/\s+/g, '_')}.mp3, blaster_fire.wav`,
    },
  ];
}

function OmniverseStudioApp() {
  const [user, setUser] = useState<User | null>(null);
  const [blueprint, setBlueprint] = useState<GameBlueprint>(DEFAULT_CYBERPUNK_GAME);
  const [prompt, setPrompt] = useState('Create a cyberpunk city shootout at sunset with hover cars');
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [brainOpen, setBrainOpen] = useState(false);
  const [worldBuilderOpen, setWorldBuilderOpen] = useState(false);
  const [worldPrompt, setWorldPrompt] = useState('A vast arctic frontier with frozen pine forests, an ancient watchtower, a ruined observatory and a hidden settlement');
  const [worldGenerating, setWorldGenerating] = useState(false);
  const [worldError, setWorldError] = useState<string | null>(null);
  const [generatedWorld, setGeneratedWorld] = useState<WorldSpec | null>(null);
  const [worldMode, setWorldMode] = useState(false);
  const [selectedWorldNpcId, setSelectedWorldNpcId] = useState<string | null>(null);

  const [playMode, setPlayMode] = useState(false);
  const [showConsole, setShowConsole] = useState(true);
  const [editorOpen, setEditorOpen] = useState(false);
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [editorTransformMode, setEditorTransformMode] = useState<'translate' | 'rotate' | 'scale'>('translate');
  const [terrainBrushMode, setTerrainBrushMode] = useState<TerrainBrushMode | null>(null);
  const [terrainBrushRadius, setTerrainBrushRadius] = useState(18);
  const [terrainBrushStrength, setTerrainBrushStrength] = useState(0.65);
  const [editorHistory, setEditorHistory] = useState(EMPTY_EDITOR_HISTORY);
  const [viewportTool, setViewportTool] = useState<ViewportTool>('orbit');
  const [drawer, setDrawer] = useState<StudioDrawer>('none');
  const [resetSignal, setResetSignal] = useState(0);
  const [animationTime, setAnimationTime] = useState(0);
  const [animationPlaying, setAnimationPlaying] = useState(false);
  const animationDuration = 10;
  const selectedTrackKeyframes = useMemo(() => blueprint.animationTracks?.find((track) => track.entityId === selectedEntityId)?.keyframes ?? [], [blueprint.animationTracks, selectedEntityId]);

  useEffect(() => {
    if (!animationPlaying) return;
    let frameId = 0;
    let previous = performance.now();
    let accumulated = 0;
    const tick = (now: number) => {
      const delta = Math.min(0.1, Math.max(0, (now - previous) / 1000));
      previous = now;
      accumulated += delta;
      if (accumulated >= 1 / 30) {
        const step = accumulated;
        accumulated = 0;
        setAnimationTime((time) => {
          const next = time + step;
          return next >= animationDuration ? 0 : next;
        });
      }
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [animationPlaying, animationDuration]);

  // Live Real-Time Inspector Sliders
  const [lightingPct, setLightingPct] = useState(84);
  const [gravityMult, setGravityMult] = useState(1.0);
  const [cameraDistance, setCameraDistance] = useState(4.2);
  const [playerSpeed, setPlayerSpeed] = useState(10);
  const [roadWetness, setRoadWetness] = useState(0.75);

  // Audio Mixer State
  const [masterVol, setMasterVol] = useState(0.65);
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [ambientOn, setAmbientOn] = useState(false);

  // Collapsible Right-Sidebar Sections
  const [openAssetLib, setOpenAssetLib] = useState(false);
  const [openAudioMixer, setOpenAudioMixer] = useState(false);
  const [openPlayerCfg, setOpenPlayerCfg] = useState(false);

  // External & local assets
  const [groundTextureUrl, setGroundTextureUrl] = useState<string | null>(null);
  const [importedGlbs, setImportedGlbs] = useState<ImportedGlbAsset[]>([]);
  const [remotePlayers, setRemotePlayers] = useState<RemotePlayer[]>([]);
  const [onlineEndpoint, setOnlineEndpoint] = useState('ws://localhost:2567');
  const [onlineConnected, setOnlineConnected] = useState(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const onlineClientRef = useRef<ColyseusOnlineClient | null>(null);
  const glbInputRef = useRef<HTMLInputElement | null>(null);

  // Connection status from backend
  const [status, setStatus] = useState<StudioServiceStatus>({
    geminiActive: true,
    groqConfigured: false,
    activeProvider: 'gemini',
    sketchfabConfigured: false,
    freesoundConfigured: false,
    polyHavenReady: true,
  });

  const [logs, setLogs] = useState<StudioLogEntry[]>(() => buildLogsFromBlueprint(DEFAULT_CYBERPUNK_GAME));

  const [stats, setStats] = useState<LiveStudioStats>({
    fps: 60,
    frameMs: 12,
    playerPos: [0, 0, 14],
    playerYaw: 0,
    hp: 100,
    maxHp: 100,
    shield: 75,
    maxShield: 75,
    ammoClip: 30,
    ammoReserve: 120,
    score: 0,
    enemiesRemaining: 3,
    totalEnemies: 3,
    gameState: 'idle',
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3400);
  }, []);

  const handleSavePreview = useCallback(() => {
    try {
      localStorage.setItem(PREVIEW_SAVE_KEY, serializePreviewProject(blueprint));
      showToast(`Saved "${blueprint.gameTitle}" locally on this device.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not save this preview.');
    }
  }, [blueprint, showToast]);

  const handleLoadPreview = useCallback(() => {
    try {
      const raw = localStorage.getItem(PREVIEW_SAVE_KEY);
      if (!raw) {
        showToast('No local preview save found on this device.');
        return;
      }
      const saved = parsePreviewProject(raw);
      setBlueprint(saved.blueprint);
      setEditorHistory(EMPTY_EDITOR_HISTORY);
      setSelectedEntityId(null);
      setLogs(buildLogsFromBlueprint(saved.blueprint));
      setWorldMode(false);
      setPlayMode(false);
      setViewportTool('orbit');
      setDrawer('none');
      setResetSignal((value) => value + 1);
      showToast(`Loaded "${saved.blueprint.gameTitle}" from local save.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not load the saved preview.');
    }
  }, [showToast]);
  
  const handleJoinOnline = useCallback(async () => {
    if (!generatedWorld) {
      showToast('Generate or open a world before joining an online room.');
      return;
    }
    const endpoint = onlineEndpoint.trim();
    if (!endpoint) {
      setOnlineError('Enter the Colyseus server address first.');
      return;
    }
    try {
      setOnlineError(null);
      const client = new ColyseusOnlineClient(endpoint);
      const playerId = 'player-' + Date.now().toString(36);
      const worldId = generatedWorld.title.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'omini-world';
      const snapshot = await client.join({
        worldId,
        playerId,
        displayName: (user?.displayName || 'Player').slice(0, 40),
        color: '#38bdf8',
        position: [...stats.playerPos] as [number, number, number],
        rotationY: stats.playerYaw,
      }, {
        onState: (next) => setRemotePlayers(next.players.filter((player) => player.id !== playerId).map((player) => ({
          id: player.id, displayName: player.displayName, color: player.color,
          position: [player.x, player.y, player.z] as [number, number, number],
          rotationY: player.rotationY, speaking: player.speaking, voiceJoined: player.voiceJoined,
        }))),
        onLeave: () => {
          onlineClientRef.current = null;
          setOnlineConnected(false);
          setRemotePlayers([]);
        },
        onError: (_code, message) => setOnlineError(message || 'The online room reported a connection error.'),
      });
      onlineClientRef.current = client;
      setOnlineConnected(true);
      setRemotePlayers(snapshot.players.filter((player) => player.id !== playerId).map((player) => ({
        id: player.id, displayName: player.displayName, color: player.color,
        position: [player.x, player.y, player.z] as [number, number, number],
        rotationY: player.rotationY, speaking: player.speaking, voiceJoined: player.voiceJoined,
      })));
      showToast('Joined online world: ' + worldId);
    } catch (error) {
      setOnlineConnected(false);
      setOnlineError(error instanceof Error ? error.message : 'Could not join the online world.');
    }
  }, [generatedWorld, onlineEndpoint, showToast, stats.playerPos, stats.playerYaw, user]);

  const handleLeaveOnline = useCallback(async () => {
    const client = onlineClientRef.current;
    onlineClientRef.current = null;
    setOnlineConnected(false);
    setRemotePlayers([]);
    if (client) {
      try { await client.leave(); } catch { /* connection is already considered closed locally */ }
    }
  }, []);

  useEffect(() => () => {
    const client = onlineClientRef.current;
    onlineClientRef.current = null;
    if (client) void client.leave().catch(() => {});
  }, []);

  const handleWorldAssetResolved = useCallback((asset: ImportedGlbAsset, blob: Blob) => {
    setImportedGlbs((current) => current.some((entry) => entry.id === asset.id) ? current : [...current, asset]);
    storeGlbAsset(asset, blob).catch((error) => {
      console.warn('[World assets] Could not persist auto-resolved model in this browser.', error);
      showToast('World asset loaded for this session; local browser storage was unavailable.');
    });
    setLogs((current) => [{ id: 'world-asset-' + asset.id, kind: 'building', label: 'World asset', value: asset.name }, ...current.slice(0, 5)]);
  }, [showToast]);


  useEffect(() => {
    let active = true;
    listStoredGlbAssets().then((records) => {
      if (!active) return;
      const restored = records.map(({ asset, blob }) => ({ ...asset, url: URL.createObjectURL(blob) }));
      setImportedGlbs((current) => {
        const byId = new Map(restored.map((asset) => [asset.id, asset]));
        current.forEach((asset) => byId.set(asset.id, asset));
        return [...byId.values()];
      });
    }).catch((error) => {
      console.warn('[Assets] Could not restore locally stored GLB assets.', error);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUser(u));
    fetch('/api/studio/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setStatus(data as StudioServiceStatus);
      })
      .catch(() => {});
    return unsub;
  }, []);

  const lightingLabel = useMemo(() => {
    if (lightingPct < 40) return 'Night / Neon';
    if (lightingPct < 92) return 'Sunset / Dusk';
    if (lightingPct < 125) return 'Golden Hour';
    return 'Overcast Daylight';
  }, [lightingPct]);

  const gravityLabel = useMemo(() => {
    const mps2 = (gravityMult * 9.8).toFixed(1);
    if (gravityMult < 0.45) return `Moon / ${mps2}m/s²`;
    if (gravityMult < 1.35) return `Earth / ${mps2}m/s²`;
    return `Heavy / ${mps2}m/s²`;
  }, [gravityMult]);

  const cameraLabel = useMemo(() => {
    if (cameraDistance < 3.4) return 'Close Shoulder';
    if (cameraDistance < 6.8) return 'Third-Person Chase';
    return 'Tactical Wide';
  }, [cameraDistance]);

  const handleGenerateGame = async (e?: React.FormEvent, customPrompt?: string) => {
    if (e) e.preventDefault();
    const targetPrompt = (customPrompt ?? prompt).trim();
    if (targetPrompt.length < 3) {
      setErrorMsg('Enter a game scene prompt first.');
      return;
    }
    setGenerating(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/studio/generate-game', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: targetPrompt }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate game blueprint.');
      const provider = res.headers.get('X-AI-Provider');
      if (provider === 'gemini' || provider === 'groq') {
        setStatus((current) => ({ ...current, activeProvider: provider }));
      }
      const nextBp = data.blueprint as GameBlueprint;
      setBlueprint(nextBp);
      setEditorHistory(EMPTY_EDITOR_HISTORY);
      setSelectedEntityId(null);
      setLogs(buildLogsFromBlueprint(nextBp));
      setPlayMode(false);
      setResetSignal((s) => s + 1);
      showToast(`Built "${nextBp.gameTitle}" with ${nextBp.entities.length} live 3D entities`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setGenerating(false);
    }
  };
  
  const handleGenerateWorld = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const targetPrompt = worldPrompt.trim();
    if (targetPrompt.length < 3) {
      setWorldError('Describe the world you want to build (at least 3 characters).');
      return;
    }
    setWorldGenerating(true);
    setWorldError(null);
    try {
      const response = await fetch('/api/agents/generate-world', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: targetPrompt }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'World generation failed.');
      if (!data.world || !Array.isArray(data.world.structures) || !Array.isArray(data.world.npcs)) {
        throw new Error('The world generator returned an incomplete world specification.');
      }
      setGeneratedWorld(data.world as WorldSpec);
      setSelectedWorldNpcId(null);
      setWorldMode(true);
      setPlayMode(false);
      setViewportTool('orbit');
      setResetSignal((current) => current + 1);
      showToast('Built "' + data.world.title + '" with terrain, landmarks and biome-aware assets.');
    } catch (error) {
      setWorldError(error instanceof Error ? error.message : 'World generation failed.');
    } finally {
      setWorldGenerating(false);
    }
  };


  const handleSpawnPreset = (preset: AssetPresetItem) => {
    const xOffset = (Math.random() - 0.5) * 8;
    const zOffset = Math.max(-30, stats.playerPos[2] - 8 - Math.random() * 8);
    const id = `spawn-${Date.now().toString(36)}`;
    setBlueprint((prev) => {
      const next = {
        ...prev,
        entities: [
          ...prev.entities,
          {
            id,
            name: preset.name,
            type: preset.type,
            shape: preset.shape,
            color: preset.color,
            emissive: preset.emissive,
            position: [Number(xOffset.toFixed(1)), preset.y, Number(zOffset.toFixed(1))] as [number, number, number],
            scale: preset.scale,
            hover: preset.hover,
          },
        ],
      };
      setLogs(buildLogsFromBlueprint(next));
      return next;
    });
    showToast(`Spawned ${preset.name} into scene`);
  };

  const handleRemoveEntity = (id: string) => {
    setBlueprint((prev) => {
      const next = { ...prev, entities: prev.entities.filter((e) => e.id !== id) };
      setLogs(buildLogsFromBlueprint(next));
      return next;
    });
  };

  const handleAddAnimationKeyframe = () => {
    if (!selectedEntityId) return;
    try {
      const next = setEntityKeyframe(blueprint, selectedEntityId, animationTime, `key-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`);
      setEditorHistory((history) => pushEditorHistory(history, blueprint));
      setBlueprint(next);
      showToast(`Keyframe saved at ${animationTime.toFixed(2)}s.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not add animation keyframe.');
    }
  };

  const handleRemoveAnimationKeyframe = (keyframeId: string) => {
    if (!selectedEntityId) return;
    const next = removeEntityKeyframe(blueprint, selectedEntityId, keyframeId);
    if (next === blueprint) return;
    setEditorHistory((history) => pushEditorHistory(history, blueprint));
    setBlueprint(next);
  };

  const handleEditorPatch = (id: string, patch: EditableEntityPatch) => {
    try {
      let next = patchGameEntity(blueprint, id, patch);
      const hasTransformChange = Boolean(patch.position || patch.rotation || patch.scale);
      const hasTrack = blueprint.animationTracks?.some((track) => track.entityId === id);
      if (hasTransformChange && hasTrack && !animationPlaying) {
        next = setEntityKeyframe(next, id, animationTime, `edit-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
      }
      setEditorHistory((history) => pushEditorHistory(history, blueprint));
      setBlueprint(next);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not update this scene object.');
    }
  };

  const handleTerrainStrokeStart = () => {
    setEditorHistory((history) => pushEditorHistory(history, blueprint));
  };

  const handleTerrainSculpt = (x: number, z: number) => {
    try {
      const next = sculptTerrain(blueprint, x, z, terrainBrushRadius, terrainBrushStrength, terrainBrushMode || 'raise');
      setBlueprint(next);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not sculpt terrain.');
      setTerrainBrushMode(null);
    }
  };

  const handleEditorDuplicate = (id: string) => {
    try {
      const nextId = `copy-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const next = duplicateGameEntity(blueprint, id, nextId);
      setEditorHistory((history) => pushEditorHistory(history, blueprint));
      setBlueprint(next);
      setSelectedEntityId(nextId);
      showToast('Duplicated scene object.');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not duplicate this scene object.');
    }
  };

  const handleEditorDelete = (id: string) => {
    try {
      const next = removeGameEntity(blueprint, id);
      if (next === blueprint) return;
      setEditorHistory((history) => pushEditorHistory(history, blueprint));
      setBlueprint(next);
      setSelectedEntityId(null);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not remove this scene object.');
    }
  };

  const handleEditorUndo = () => {
    const result = undoEditorHistory(editorHistory, blueprint);
    setEditorHistory(result.history);
    setBlueprint(result.blueprint);
  };

  const handleEditorRedo = () => {
    const result = redoEditorHistory(editorHistory, blueprint);
    setEditorHistory(result.history);
    setBlueprint(result.blueprint);
  };

  const handleImportGlbFile = (file: File, source?: ImportedAssetSource) => {
    const url = URL.createObjectURL(file);
    const id = `glb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const asset: ImportedGlbAsset = { id, name: file.name, url, scale: 1.0, position: [0, 0, Math.max(-18, stats.playerPos[2] - 6)], ...(source ? { source } : {}) };
    setImportedGlbs((prev) => [...prev, asset]);
    storeGlbAsset(asset, file).catch((error) => {
      console.warn('[Assets] Could not persist imported GLB in this browser.', error);
      showToast(`Imported "${file.name}" for this session; browser storage was unavailable.`);
    });
    setLogs((prev) => [
      { id: `log-${id}`, kind: 'vehicle', label: 'GLB', value: file.name },
      ...prev.slice(0, 5),
    ]);
    showToast(source ? `Imported "${file.name}" from Poly Haven (CC0).` : `Imported local .GLB "${file.name}"`);
  };

  const handleSpawnCsg = (recipe: CsgRecipe) => {
    setBlueprint((prev) => ({
      ...prev,
      entities: [
        ...prev.entities,
        {
          id: `csg-${Date.now()}`,
          name: recipe.name,
          type: 'prop',
          shape: 'box',
          color: recipe.material.color,
          emissive: '#38bdf8',
          position: [0, 1.2, Math.max(-16, stats.playerPos[2] - 7)],
          scale: recipe.base.scale,
        },
      ],
    }));
    showToast(`Placed sculpted "${recipe.name}"`);
  };

  const handleExportGame = () => {
    downloadStandaloneGame(blueprint);
    showToast(`Exported playable HTML game "${blueprint.gameTitle}"`);
  };

  const dispatchVirtualKey = (key: string, type: 'keydown' | 'keyup') => {
    window.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true }));
  };

  const handleMasterVolChange = (val: number) => {
    setMasterVol(val);
    gameAudio.setVolume(val);
  };

  const handleToggleSfx = () => {
    const next = !sfxEnabled;
    setSfxEnabled(next);
    gameAudio.setEnabled(next);
    if (next) gameAudio.playPickup();
  };

  const handleToggleAmbient = () => {
    const next = !ambientOn;
    setAmbientOn(next);
    gameAudio.toggleAmbient(next);
  };

  const hpPct = Math.max(0, Math.min(100, (stats.hp / Math.max(1, stats.maxHp)) * 100));
  const shieldPct = Math.max(0, Math.min(100, (stats.shield / Math.max(1, stats.maxShield || 100)) * 100));

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0e1118] text-[#eef2f7]">
      {/* Hidden local GLB importer */}
      <input
        ref={glbInputRef}
        type="file"
        accept=".glb,.gltf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImportGlbFile(f);
          e.target.value = '';
        }}
      />

      {/* Row 1: Primary Brand Header */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-6 border-b border-white/8 bg-[#121621] px-5">
        <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 via-fuchsia-500 to-cyan-400 p-[1.5px]">
            <div className="flex h-full w-full items-center justify-center rounded-[6px] bg-[#121621]">
              <svg viewBox="0 0 24 24" className="h-4 w-4 text-cyan-300" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M12 2L20 7V17L12 22L4 17V7L12 2Z" />
                <path d="M12 8L16 10.5V15.5L12 18L8 15.5V10.5L12 8Z" className="stroke-violet-400" />
              </svg>
            </div>
          </div>
          <span className="font-display text-sm font-bold tracking-wide text-white">
            OMNIVERSE <span className="bg-gradient-to-r from-violet-400 to-cyan-300 bg-clip-text text-transparent">AI</span>
          </span>
          <span className="h-4 w-px bg-white/15" aria-hidden="true" />
          <span className="text-xs font-medium text-slate-400">Game Studio</span>
        </div>

        <div className="flex items-center gap-3">
          <button type="button" onClick={() => setBrainOpen(true)} className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/20">
            <Sparkles className="h-3.5 w-3.5" /> AI Brain
          </button>
          {user ? (
            <button
              type="button"
              onClick={signOutUser}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/12 bg-[#1a2030] px-3 py-1 text-xs font-medium text-slate-200 hover:border-white/25"
            >
              <UserIcon className="h-3.5 w-3.5 text-cyan-300" />
              <span className="max-w-[110px] truncate">{user.displayName || user.email?.split('@')[0]}</span>
              <LogOut className="h-3 w-3 text-slate-400" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => signInWithGoogle().catch(() => {})}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/12 bg-[#1a2030] px-3.5 py-1 text-xs font-medium text-slate-200 hover:border-violet-400/50"
            >
              <UserIcon className="h-3.5 w-3.5 text-slate-300" />
              Sign In
            </button>
          )}
        </div>
      </header>

      {/* Row 2: Studio Toolbar matching reference layout */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-white/8 bg-[#161a26] px-5">
        <div className="flex min-w-0 items-center gap-2 text-xs">
          <span className="hidden text-slate-400 sm:inline">My Projects</span>
          <span className="hidden text-slate-600 sm:inline">/</span>
          <span className="truncate font-semibold text-white">{blueprint.gameTitle}</span>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => {
              const next = !playMode;
              setPlayMode(next);
              if (next) {
                setDrawer('none');
                setViewportTool('chase');
                showToast('Play Mode active — WASD Move · Space Jump · Click/F Shoot · R Reload');
              } else {
                setViewportTool('orbit');
              }
            }}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg transition-all ${
              playMode
                ? 'bg-gradient-to-r from-rose-600 to-orange-500 shadow-rose-600/30 hover:brightness-110'
                : 'bg-gradient-to-r from-violet-600 via-fuchsia-500 to-cyan-500 shadow-violet-600/35 hover:brightness-110'
            }`}
          >
            {playMode ? <Square className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current" />}
            {playMode ? 'Stop Game' : 'Play / Test Game'}
          </button>

          <button type="button" onClick={() => setShowConsole((value) => !value)} className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${showConsole ? 'border-cyan-400/40 bg-cyan-500/10 text-cyan-200' : 'border-white/10 bg-[#1c2231] text-slate-400'}`} aria-pressed={showConsole}>
            <Gamepad2 className="h-3.5 w-3.5" /> Console {showConsole ? 'On' : 'Off'}
          </button>

          <button type="button" onClick={() => { setPlayMode(false); setDrawer('none'); setSelectedEntityId((current) => current || blueprint.entities[0]?.id || null); setEditorOpen((open) => !open); }} className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${editorOpen ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-100' : 'border-white/10 bg-[#1c2231] text-slate-300 hover:border-cyan-400/40'}`} aria-pressed={editorOpen}>
            <PanelsTopLeft className="h-3.5 w-3.5" /> Full Editor
          </button>
          <button type="button" onClick={handleEditorUndo} disabled={!editorHistory.past.length} className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-white/10 bg-[#1c2231] px-2 py-1.5 text-xs text-slate-300 disabled:opacity-30" title="Undo editor change">Undo</button>
          <button type="button" onClick={handleEditorRedo} disabled={!editorHistory.future.length} className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg border border-white/10 bg-[#1c2231] px-2 py-1.5 text-xs text-slate-300 disabled:opacity-30" title="Redo editor change">Redo</button>

          <button
            type="button"
            onClick={() => setDrawer(drawer === 'objects' ? 'none' : 'objects')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              drawer === 'objects'
                ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                : 'border-white/10 bg-[#1c2231] text-slate-300 hover:border-white/25 hover:text-white'
            }`}
          >
            <Box className="h-3.5 w-3.5" />
            Scene Objects
          </button>

          <button
            type="button"
            onClick={() => setDrawer(drawer === 'scripts' ? 'none' : 'scripts')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              drawer === 'scripts'
                ? 'border-violet-400/50 bg-violet-500/15 text-violet-200'
                : 'border-white/10 bg-[#1c2231] text-slate-300 hover:border-white/25 hover:text-white'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            Scripts
          </button>

          <button
            type="button"
            onClick={() => setDrawer(drawer === 'terrain' ? 'none' : 'terrain')}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              drawer === 'terrain'
                ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                : 'border-white/10 bg-[#1c2231] text-slate-300 hover:border-white/25 hover:text-white'
            }`}
          >
            <Mountain className="h-3.5 w-3.5" />
            Terrain
          </button>

          <button
            type="button"
            onClick={() => {
              setWorldBuilderOpen(true);
              if (generatedWorld) setWorldMode(true);
            }}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${worldMode ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200' : 'border-white/10 bg-[#1c2231] text-slate-300 hover:border-emerald-400/40 hover:text-white'}`}
          >
            <Mountain className="h-3.5 w-3.5" />
            {worldMode ? 'World Preview' : 'World Builder'}
          </button>

          <button type="button" onClick={handleSavePreview} className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20" title="Save the current game blueprint on this device">
            <Download className="h-3.5 w-3.5" /> Save
          </button>
          <button type="button" onClick={handleLoadPreview} className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-white/12 bg-[#1c2231] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/50" title="Reload the last local preview save">
            <FolderOpen className="h-3.5 w-3.5" /> Load
          </button>
          <button
            type="button"
            onClick={handleExportGame}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-white/12 bg-[#1c2231] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
            Export Game
          </button>
        </div>

        {/* Live FPS & Frame-Time Telemetry */}
        <div className="hidden shrink-0 items-center gap-3 text-xs font-mono tabular-nums lg:flex">
          <span className="inline-flex items-center gap-1.5 text-emerald-400">
            <Gauge className="h-3.5 w-3.5" />
            {stats.fps} FPS
          </span>
          <span className="inline-flex items-center gap-1 text-emerald-300/80">
            <Activity className="h-3.5 w-3.5" />
            {stats.frameMs}ms
          </span>
        </div>
      </div>

      {/* Main 3-Column Studio Workspace */}
      <div className="flex min-h-0 flex-1 gap-3 p-3">
        {/* LEFT SIDEBAR: AI Game Director */}
        <aside className="flex w-[278px] shrink-0 flex-col gap-3 overflow-y-auto rounded-xl border border-white/10 bg-[#151924] p-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-200">
              <Sparkles className="h-3.5 w-3.5 text-violet-400" />
              <span>AI Game Director</span>
            </div>
            <span className="rounded-md border border-white/10 bg-[#1d2333] px-2 py-0.5 text-[10px] font-medium text-slate-300">
              {status.activeProvider === 'groq' ? 'Groq Backup' : status.activeProvider === 'none' ? 'AI Offline' : 'Gemini + Groq'}
            </span>
          </div>

          <form onSubmit={handleGenerateGame} className="space-y-2.5">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={4}
              maxLength={800}
              placeholder="Create a cyberpunk city shootout at sunset with hover cars..."
              className="w-full resize-none rounded-lg border border-white/10 bg-[#1c2130] p-3 text-xs leading-relaxed text-white placeholder-slate-400 focus:border-violet-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={generating}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-violet-600 via-fuchsia-500 to-cyan-400 px-4 py-2.5 text-xs font-bold tracking-wide text-white shadow-lg shadow-violet-600/25 transition-all hover:brightness-110 disabled:opacity-60"
            >
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {generating ? 'GENERATING WORLD…' : 'GENERATE GAME'}
            </button>
          </form>

          <div className="rounded-lg border border-white/8 bg-[#101522] p-3">
            <button
              type="button"
              onClick={() => setWorldBuilderOpen((open) => !open)}
              className="flex w-full items-center justify-between gap-2 text-left text-xs font-semibold text-slate-100"
              aria-expanded={worldBuilderOpen}
            >
              <span className="flex items-center gap-2"><Mountain className="h-3.5 w-3.5 text-emerald-300" /> World & Environment Generator</span>
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${worldBuilderOpen ? 'rotate-180' : ''}`} />
            </button>
            {worldBuilderOpen && (
              <form onSubmit={handleGenerateWorld} className="mt-3 space-y-2.5">
                <textarea
                  value={worldPrompt}
                  onChange={(event) => setWorldPrompt(event.target.value)}
                  rows={4}
                  maxLength={600}
                  placeholder="Describe the world, biome, landmarks, atmosphere and places to explore…"
                  className="w-full resize-none rounded-lg border border-white/10 bg-[#1c2130] p-3 text-xs leading-relaxed text-white placeholder-slate-400 focus:border-emerald-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={worldGenerating}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-500 px-4 py-2.5 text-xs font-bold tracking-wide text-white transition-all hover:brightness-110 disabled:opacity-60"
                >
                  {worldGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mountain className="h-4 w-4" />}
                  {worldGenerating ? 'ASSEMBLING WORLD…' : 'GENERATE FULL WORLD'}
                </button>
                {worldError && <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-2 text-[11px] text-rose-200">{worldError}</p>}
                {generatedWorld && (
                  <button type="button" onClick={() => setWorldMode(true)} className="w-full rounded-md border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-[11px] font-medium text-emerald-200">
                    Open last generated world: {generatedWorld.title}
                  </button>
                )}
              </form>
            )}
          </div>

          {/* Quick Idea Chips */}
          <div className="flex flex-wrap gap-1.5">
            {PROMPT_IDEAS.slice(0, 2).map((idea, i) => (
              <button
                key={i}
                type="button"
                disabled={generating}
                onClick={() => {
                  setPrompt(idea);
                  handleGenerateGame(undefined, idea);
                }}
                className="truncate rounded-md border border-white/8 bg-[#1a202f] px-2 py-1 text-[10px] text-slate-400 hover:border-violet-400/40 hover:text-slate-200"
              >
                {i === 0 ? 'Cyberpunk Sunset' : 'Volcanic Mech Arena'}
              </button>
            ))}
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/12 px-3 py-2 text-[11px] text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* 4 Live Connection Status Badges with Green Dots */}
          <div className="space-y-1.5 border-t border-white/8 pt-3">
            {[
              {
                icon: Sparkles,
                text: `Gemini AI Director: ${status.geminiActive ? 'Active' : 'Fallback Ready'}`,
                ok: status.geminiActive,
              },
              {
                icon: Sparkles,
                text: `Groq Backup: ${status.groqConfigured ? 'Configured' : 'Not configured'}`,
                ok: Boolean(status.groqConfigured),
              },
              {
                icon: Box,
                text: status.sketchfabConfigured
                  ? '3D Assets (.GLB): Sketchfab connected'
                  : '3D Assets (.GLB): Connected',
                ok: true,
              },
              {
                icon: Sun,
                text: `Poly Haven Lighting: ${blueprint.appliedHdriUrl ? 'HDRI applied' : 'Ready'}`,
                ok: status.polyHavenReady,
              },
              {
                icon: Waves,
                text: status.freesoundConfigured
                  ? 'Freesound Audio: Connected'
                  : 'Freesound Audio: Ready',
                ok: true,
              },
            ].map((row, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-2 rounded-lg border border-white/6 bg-[#1b202e] px-2.5 py-2 text-[11px] text-slate-300"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <row.icon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span className="truncate">{row.text}</span>
                </div>
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    row.ok ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]' : 'bg-amber-400'
                  }`}
                />
              </div>
            ))}
          </div>

          {/* Generated Logic & Assets Log Box */}
          <div className="mt-auto rounded-lg border border-white/8 bg-[#10141f] p-3">
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-200">
              <Layers className="h-3.5 w-3.5 text-cyan-400" />
              <span>Generated Logic & Assets</span>
            </div>
            <div className="space-y-1.5 font-mono text-[10px] leading-snug text-slate-400">
              {logs.map((entry) => (
                <div key={entry.id} className="flex items-start gap-1.5">
                  <span className="shrink-0 text-slate-500">
                    {entry.kind === 'player' && <UserIcon className="h-3 w-3 text-cyan-400" />}
                    {entry.kind === 'vehicle' && <Car className="h-3 w-3 text-violet-400" />}
                    {entry.kind === 'enemy' && <Layers className="h-3 w-3 text-rose-400" />}
                    {entry.kind === 'sky' && <CloudSun className="h-3 w-3 text-amber-400" />}
                    {entry.kind === 'sfx' && <Volume2 className="h-3 w-3 text-emerald-400" />}
                  </span>
                  <div className="min-w-0 truncate">
                    <span className="text-slate-300">{entry.label}: </span>
                    <span className="text-slate-400">{entry.value}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>

        {/* CENTER VIEWPORT: Interactive 3D WebGL Canvas */}
        <main className="relative min-w-0 flex-1 overflow-hidden rounded-xl border border-white/10 bg-[#0d1017] shadow-2xl">
          {worldMode && generatedWorld && (
            <div className="absolute left-3 top-3 z-20 flex max-w-[min(94%,460px)] flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-[#0b111d]/95 p-2 shadow-xl backdrop-blur">
              {!onlineConnected && <input aria-label="Colyseus server address" value={onlineEndpoint} onChange={(event) => setOnlineEndpoint(event.target.value)} placeholder="ws://localhost:2567" className="min-w-0 flex-1 rounded-md border border-white/10 bg-[#171e2c] px-2 py-1.5 text-[11px] text-white outline-none focus:border-cyan-400/60" />}
              <button type="button" onClick={() => onlineConnected ? void handleLeaveOnline() : void handleJoinOnline()} className="rounded-md border border-cyan-400/30 bg-cyan-500/10 px-3 py-1.5 text-[11px] font-semibold text-cyan-100 hover:bg-cyan-500/20">
                {onlineConnected ? 'Leave online' : 'Join online'}
              </button>
              <span className="text-[10px] text-slate-300">{onlineConnected ? remotePlayers.length + ' other players' : 'Offline preview'}</span>
              {onlineError && <span role="status" className="w-full text-[10px] text-rose-300">{onlineError}</span>}
            </div>
          )}
          {worldMode && generatedWorld ? (
            <WorldViewport
              world={generatedWorld}
              cameraMode={viewportTool === 'orbit' ? 'orbit' : viewportTool === 'fly' ? 'fly' : 'walk'}
              lightingPreset="zenith"
              remotePlayers={remotePlayers}
              spawnedProps={[]}
              csgProps={[]}
              importedGlbs={importedGlbs}
              hdriUrl={blueprint.appliedHdriUrl || null}
              groundTextureUrl={groundTextureUrl}
              playMode={playMode}
              gameResetToken={resetSignal}
              selectedNpcId={selectedWorldNpcId}
              onSelectNpc={setSelectedWorldNpcId}
              onPlayerMove={(position, rotationY) => {
                setStats((current) => ({ ...current, playerPos: position, playerYaw: rotationY }));
                onlineClientRef.current?.sendPosition(position, rotationY);
              }}
              onGameHudUpdate={(hud) => setStats((current) => ({
                ...current,
                hp: hud.health,
                maxHp: hud.maxHealth,
                score: hud.score,
                enemiesRemaining: Math.max(0, hud.totalDrones - hud.dronesDestroyed),
                totalEnemies: hud.totalDrones,
              }))}
              onAssetResolved={handleWorldAssetResolved}
            />
          ) : (
            <StudioViewport
            blueprint={blueprint}
            playMode={playMode}
            viewportTool={viewportTool}
            lightingPct={lightingPct}
            gravityMultiplier={gravityMult}
            cameraDistance={cameraDistance}
            playerSpeed={playerSpeed}
            roadWetness={roadWetness}
            groundTextureUrl={groundTextureUrl}
            importedGlbs={importedGlbs}
            resetSignal={resetSignal}
            onStatsUpdate={setStats}
            editorEnabled={editorOpen}
            selectedEntityId={selectedEntityId}
            editorTransformMode={editorTransformMode}
            terrainBrushMode={terrainBrushMode}
            onTerrainStrokeStart={handleTerrainStrokeStart}
            onTerrainSculpt={handleTerrainSculpt}
            onEntityTransform={handleEditorPatch}
            animationTime={animationTime}
          />
          )}

          {!worldMode && editorOpen && (
            <EditorWorkspace
              blueprint={blueprint}
              importedGlbs={importedGlbs}
              selectedEntityId={selectedEntityId}
              onSelect={setSelectedEntityId}
              onPatch={handleEditorPatch}
              onDelete={handleEditorDelete}
              onDuplicate={handleEditorDuplicate}
              transformMode={editorTransformMode}
              onTransformModeChange={setEditorTransformMode}
              terrainBrushMode={terrainBrushMode}
              terrainBrushRadius={terrainBrushRadius}
              terrainBrushStrength={terrainBrushStrength}
              onTerrainBrushRadiusChange={setTerrainBrushRadius}
              onTerrainBrushStrengthChange={setTerrainBrushStrength}
              onTerrainBrushModeChange={setTerrainBrushMode}
              animationTime={animationTime}
              animationDuration={animationDuration}
              animationPlaying={animationPlaying}
              selectedTrackKeyframes={selectedTrackKeyframes}
              onAnimationTimeChange={setAnimationTime}
              onToggleAnimationPlayback={() => setAnimationPlaying((playing) => !playing)}
              onAddKeyframe={handleAddAnimationKeyframe}
              onRemoveKeyframe={handleRemoveAnimationKeyframe}
              onImport={() => glbInputRef.current?.click()}
              onClose={() => setEditorOpen(false)}
            />
          )}

          {worldMode && generatedWorld && (
            <button type="button" onClick={() => { setWorldMode(false); setPlayMode(false); }} className="absolute right-4 top-4 z-20 rounded-lg border border-white/15 bg-[#111827]/85 px-3 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur hover:border-white/30">
              Return to Game Studio
            </button>
          )}

          {!worldMode && <>
          {showConsole && <>
          {/* Top-Left In-Game HUD Overlay (HP, Shield, Ammo) */}
          <div className="pointer-events-none absolute left-4 top-4 z-10 w-52 space-y-1.5 rounded-lg border border-white/10 bg-[#0c1019]/75 p-2.5 backdrop-blur-md">
            <div>
              <div className="mb-0.5 flex justify-between text-[11px] font-semibold">
                <span className="text-emerald-300">HP: {stats.hp}/{stats.maxHp}</span>
                {playMode && <span className="font-mono text-cyan-300 tabular-nums">{stats.score} PTS</span>}
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/12">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-lime-400 transition-all duration-150"
                  style={{ width: `${hpPct}%` }}
                />
              </div>
            </div>
            <div>
              <div className="mb-0.5 flex justify-between text-[10px] font-medium text-sky-300">
                <span>SHD: {stats.shield}</span>
                {playMode && (
                  <span className="text-rose-300 tabular-nums">
                    Hostiles: {stats.enemiesRemaining}/{stats.totalEnemies}
                  </span>
                )}
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/12">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all duration-150"
                  style={{ width: `${shieldPct}%` }}
                />
              </div>
            </div>
            <div className="pt-0.5 font-mono text-sm font-bold tracking-wider text-white tabular-nums">
              {stats.ammoClip} / {stats.ammoReserve}
            </div>
          </div>

          {/* Top-Right Tactical Minimap Radar */}
          <div className="pointer-events-none absolute right-4 top-4 z-10 h-28 w-28 overflow-hidden rounded-lg border border-cyan-400/30 bg-[#0b1220]/78 p-1.5 backdrop-blur-md">
            <svg viewBox="-26 -54 52 82" className="h-full w-full">
              <line x1="-10" y1="-54" x2="-10" y2="28" stroke="rgba(34,211,238,0.2)" strokeWidth="0.6" />
              <line x1="10" y1="-54" x2="10" y2="28" stroke="rgba(34,211,238,0.2)" strokeWidth="0.6" />
              {blueprint.entities.map((ent) => {
                if (ent.type === 'building') {
                  return (
                    <rect
                      key={ent.id}
                      x={ent.position[0] - ent.scale[0] / 2}
                      y={ent.position[2] - ent.scale[2] / 2}
                      width={ent.scale[0]}
                      height={ent.scale[2]}
                      fill="rgba(56,189,248,0.22)"
                      stroke="rgba(56,189,248,0.45)"
                      strokeWidth="0.4"
                    />
                  );
                }
                if (ent.type === 'enemy') {
                  return <circle key={ent.id} cx={ent.position[0]} cy={ent.position[2]} r="1.4" fill="#fb7185" />;
                }
                if (ent.type === 'vehicle') {
                  return <rect key={ent.id} x={ent.position[0] - 1} y={ent.position[2] - 1.5} width="2" height="3" fill="#a78bfa" />;
                }
                return null;
              })}
              {/* Player directional marker */}
              <g transform={`translate(${stats.playerPos[0]}, ${stats.playerPos[2]}) rotate(${(-stats.playerYaw * 180) / Math.PI})`}>
                <polygon points="0,-2.8 1.9,2.2 -1.9,2.2" fill="#22d3ee" />
              </g>
            </svg>
          </div>

          </>}

          {/* Center Crosshair when Play Mode Active */}
          {playMode && (
            <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
              <div className="h-5 w-5 rounded-full border border-cyan-300/75" />
              <div className="absolute left-1/2 top-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-300" />
            </div>
          )}

          {playMode && showConsole && (
            <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex items-end justify-between px-4 sm:px-8" aria-label="Touch game controls">
              <div className="pointer-events-auto grid grid-cols-3 gap-1.5 touch-none select-none">
                <span />
                {(['w'] as const).map((key) => <button key={key} type="button" aria-label="Move forward" onContextMenu={(e) => e.preventDefault()} onPointerDown={(e) => { e.preventDefault(); dispatchVirtualKey(key, 'keydown'); }} onPointerUp={() => dispatchVirtualKey(key, 'keyup')} onPointerCancel={() => dispatchVirtualKey(key, 'keyup')} onPointerLeave={() => dispatchVirtualKey(key, 'keyup')} className="h-12 w-12 rounded-xl border border-cyan-300/35 bg-slate-900/80 text-lg font-bold text-cyan-100 shadow-lg backdrop-blur active:bg-cyan-500/40">↑</button>)}
                <span />
                {(['a','s','d'] as const).map((key) => <button key={key} type="button" aria-label={key === 'a' ? 'Move left' : key === 's' ? 'Move backward' : 'Move right'} onContextMenu={(e) => e.preventDefault()} onPointerDown={(e) => { e.preventDefault(); dispatchVirtualKey(key, 'keydown'); }} onPointerUp={() => dispatchVirtualKey(key, 'keyup')} onPointerCancel={() => dispatchVirtualKey(key, 'keyup')} onPointerLeave={() => dispatchVirtualKey(key, 'keyup')} className="h-12 w-12 rounded-xl border border-cyan-300/35 bg-slate-900/80 text-lg font-bold text-cyan-100 shadow-lg backdrop-blur active:bg-cyan-500/40">{key === 'a' ? '←' : key === 's' ? '↓' : '→'}</button>)}
              </div>
              <div className="pointer-events-auto flex items-end gap-2 touch-none select-none">
                {([{ key: 'r', label: 'Reload' }, { key: ' ', label: 'Jump' }, { key: 'f', label: 'Fire' }] as const).map((item) => <button key={item.label} type="button" aria-label={item.label} onPointerDown={(e) => { e.preventDefault(); dispatchVirtualKey(item.key, 'keydown'); }} onPointerUp={() => dispatchVirtualKey(item.key, 'keyup')} onPointerCancel={() => dispatchVirtualKey(item.key, 'keyup')} onPointerLeave={() => dispatchVirtualKey(item.key, 'keyup')} className="h-12 min-w-12 rounded-xl border border-violet-300/35 bg-slate-900/85 px-3 text-[11px] font-bold text-violet-100 shadow-lg backdrop-blur active:bg-violet-500/40">{item.label}</button>)}
              </div>
            </div>
          )}

          {/* Transient Toast Notice */}
          {toast && (
            <div className="pointer-events-none absolute left-1/2 top-4 z-20 -translate-x-1/2 rounded-lg border border-cyan-400/40 bg-[#0d1320]/92 px-3.5 py-1.5 text-xs font-medium text-cyan-200 shadow-lg backdrop-blur-md">
              {toast}
            </div>
          )}

          {/* Win / Defeat Overlay */}
          {playMode && (stats.gameState === 'won' || stats.gameState === 'lost') && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/55 backdrop-blur-xs">
              <div className="w-72 rounded-xl border border-violet-400/40 bg-[#131724] p-5 text-center shadow-2xl">
                <h2 className="font-display text-xl font-bold text-white">
                  {stats.gameState === 'won' ? 'Sector Cleared' : 'Suit Offline'}
                </h2>
                <p className="mt-1.5 text-xs text-slate-300">
                  Final Score: <span className="font-mono font-bold text-cyan-300 tabular-nums">{stats.score}</span>
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setResetSignal((s) => s + 1)}
                    className="rounded-lg bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-1.5 text-xs font-semibold text-white"
                  >
                    Play Again
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlayMode(false)}
                    className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-200 hover:border-white/30"
                  >
                    Back to Edit
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Bottom Floating Viewport Toolbar & WASD Instruction Bar */}
          <div className="pointer-events-none absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-1.5">
            <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-white/12 bg-[#111521]/88 p-1 backdrop-blur-md">
              {[
                { id: 'orbit' as ViewportTool, icon: Orbit, label: 'Orbit' },
                { id: 'move' as ViewportTool, icon: Move, label: 'Move' },
                { id: 'fly' as ViewportTool, icon: Plane, label: 'Fly' },
                { id: 'chase' as ViewportTool, icon: Video, label: 'Chase Cam' },
                { id: 'reset' as ViewportTool, icon: Maximize2, label: 'Reset Camera' },
              ].map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  title={tool.label}
                  onClick={() => setViewportTool(tool.id)}
                  className={`rounded-md p-1.5 transition-colors ${
                    viewportTool === tool.id
                      ? 'bg-violet-500/30 text-cyan-300'
                      : 'text-slate-400 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <tool.icon className="h-3.5 w-3.5" />
                </button>
              ))}
            </div>
            <div className="rounded-md border border-white/10 bg-[#0d111b]/88 px-3.5 py-1 text-[11px] font-medium text-slate-200 backdrop-blur-md">
              Press <span className="font-mono text-cyan-300">[WASD]</span> to Move & Test
              {playMode && <span className="ml-2 text-slate-400">· [Space] Jump · [Click/F] Fire · [R] Reload</span>}
            </div>
          </div>

          {/* Inspector & Library Drawers Overlay */}
          {drawer !== 'none' && (
            <StudioDrawers
              mode={drawer}
              blueprint={blueprint}
              roadWetness={roadWetness}
              onChangeRoadWetness={setRoadWetness}
              onRemoveEntity={handleRemoveEntity}
              onApplyHdri={(url, name) => {
                setBlueprint((prev) => {
                  const next = { ...prev, appliedHdriUrl: url, appliedHdriName: name };
                  setLogs(buildLogsFromBlueprint(next));
                  return next;
                });
                showToast(`Applied Poly Haven sky "${name}"`);
              }}
              onApplyGroundTexture={(url, name) => {
                setGroundTextureUrl(url);
                showToast(`Applied PBR texture "${name}"`);
              }}
              onImportGlbFile={handleImportGlbFile}
              onSpawnCsg={handleSpawnCsg}
              onClose={() => setDrawer('none')}
            />
          )}
          </>}
        </main>

        {/* RIGHT SIDEBAR: Game Settings & Inspector */}
        <aside className="flex w-[268px] shrink-0 flex-col gap-3 overflow-y-auto rounded-xl border border-white/10 bg-[#151924] p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-200">
            <SlidersHorizontal className="h-3.5 w-3.5 text-cyan-400" />
            <span>Game Settings & Inspector</span>
          </div>

          {/* Live Slider 1: Lighting & Atmosphere */}
          <div className="space-y-2 rounded-lg border border-white/8 bg-[#1b202f] p-3">
            <div className="flex items-center justify-between text-xs font-medium text-white">
              <span className="inline-flex items-center gap-1.5">
                <Sun className="h-3.5 w-3.5 text-amber-300" />
                Lighting & Atmosphere
              </span>
              <span className="font-mono text-[11px] text-slate-300 tabular-nums">{lightingPct}%</span>
            </div>
            <input
              type="range"
              min={15}
              max={150}
              value={lightingPct}
              onChange={(e) => setLightingPct(Number(e.target.value))}
              className="studio-slider w-full"
              style={{
                background: `linear-gradient(90deg, #8b5cf6 0%, #22d3ee ${(lightingPct / 150) * 100}%, rgba(255,255,255,0.12) ${(lightingPct / 150) * 100}%)`,
              }}
            />
            <div className="text-[11px] text-slate-400">{lightingLabel}</div>
          </div>

          {/* Live Slider 2: Physics & Gravity */}
          <div className="space-y-2 rounded-lg border border-white/8 bg-[#1b202f] p-3">
            <div className="flex items-center justify-between text-xs font-medium text-white">
              <span className="inline-flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-violet-300" />
                Physics & Gravity
              </span>
              <span className="font-mono text-[11px] text-slate-300 tabular-nums">{gravityMult.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={0.2}
              max={2.5}
              step={0.1}
              value={gravityMult}
              onChange={(e) => setGravityMult(Number(e.target.value))}
              className="studio-slider w-full"
              style={{
                background: `linear-gradient(90deg, #8b5cf6 0%, #22d3ee ${((gravityMult - 0.2) / 2.3) * 100}%, rgba(255,255,255,0.12) ${((gravityMult - 0.2) / 2.3) * 100}%)`,
              }}
            />
            <div className="text-[11px] text-slate-400">{gravityLabel}</div>
          </div>

          {/* Live Slider 3: Camera Distance */}
          <div className="space-y-2 rounded-lg border border-white/8 bg-[#1b202f] p-3">
            <div className="flex items-center justify-between text-xs font-medium text-white">
              <span className="inline-flex items-center gap-1.5">
                <Video className="h-3.5 w-3.5 text-cyan-300" />
                Camera Distance
              </span>
              <span className="font-mono text-[11px] text-slate-300 tabular-nums">{cameraDistance.toFixed(1)}m</span>
            </div>
            <input
              type="range"
              min={2.0}
              max={14.0}
              step={0.2}
              value={cameraDistance}
              onChange={(e) => setCameraDistance(Number(e.target.value))}
              className="studio-slider w-full"
              style={{
                background: `linear-gradient(90deg, #8b5cf6 0%, #22d3ee ${((cameraDistance - 2.0) / 12.0) * 100}%, rgba(255,255,255,0.12) ${((cameraDistance - 2.0) / 12.0) * 100}%)`,
              }}
            />
            <div className="text-[11px] text-slate-400">{cameraLabel}</div>
          </div>

          {/* Collapsible Section: Asset Library */}
          <div className="overflow-hidden rounded-lg border border-white/8 bg-[#1b202f]">
            <button
              type="button"
              onClick={() => setOpenAssetLib((v) => !v)}
              className="flex w-full items-center justify-between px-3 py-2.5 text-xs font-medium text-slate-200 hover:text-white"
            >
              <span className="inline-flex items-center gap-2">
                <FolderOpen className="h-3.5 w-3.5 text-slate-400" />
                Asset Library
              </span>
              {openAssetLib ? <ChevronDown className="h-3.5 w-3.5 text-slate-400" /> : <ChevronRight className="h-3.5 w-3.5 text-slate-400" />}
            </button>
            {openAssetLib && (
              <div className="space-y-2 border-t border-white/8 p-2.5">
                <div className="grid grid-cols-2 gap-1.5">
                  {ASSET_PRESET_LIBRARY.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSpawnPreset(item)}
                      className="flex items-center gap-1 rounded-md border border-white/8 bg-[#141824] px-2 py-1.5 text-left text-[10px] font-medium text-slate-200 hover:border-cyan-400/50"
                    >
                      <Plus className="h-3 w-3 shrink-0 text-cyan-400" />
                      <span className="truncate">{item.name}</span>
                    </button>
                  ))}
                </div>
                <div className="flex gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => glbInputRef.current?.click()}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-white/10 bg-[#141824] px-2 py-1.5 text-[10px] text-slate-300 hover:border-violet-400/50"
                  >
                    <Upload className="h-3 w-3" />
                    Import .GLB
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawer('libraries')}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-cyan-500/30 bg-cyan-500/12 px-2 py-1.5 text-[10px] text-cyan-200 hover:bg-cyan-500/20"
                  >
                    <Globe className="h-3 w-3" />
                    Online Hub
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Collapsible Section: Audio Mixer */}
          <div className="overflow-hidden rounded-lg border border-white/8 bg-[#1b202f]">
            <button
              type="button"
              onClick={() => setOpenAudioMixer((v) => !v)}
              className="flex w-full items-center justify-between px-3 py-2.5 text-xs font-medium text-slate-200 hover:text-white"
            >
              <span className="inline-flex items-center gap-2">
                <Volume2 className="h-3.5 w-3.5 text-slate-400" />
                Audio Mixer
              </span>
              {openAudioMixer ? <ChevronDown className="h-3.5 w-3.5 text-slate-400" /> : <ChevronRight className="h-3.5 w-3.5 text-slate-400" />}
            </button>
            {openAudioMixer && (
              <div className="space-y-2.5 border-t border-white/8 p-3 text-xs">
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-slate-300">
                    <span>Master Volume</span>
                    <span className="font-mono tabular-nums">{Math.round(masterVol * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={masterVol}
                    onChange={(e) => handleMasterVolChange(Number(e.target.value))}
                    className="studio-slider w-full"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleToggleSfx}
                    className={`flex flex-1 items-center justify-center gap-1 rounded-md border py-1.5 text-[10px] font-medium ${
                      sfxEnabled ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200' : 'border-white/10 bg-[#141824] text-slate-400'
                    }`}
                  >
                    {sfxEnabled ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
                    SFX {sfxEnabled ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleAmbient}
                    className={`flex flex-1 items-center justify-center gap-1 rounded-md border py-1.5 text-[10px] font-medium ${
                      ambientOn ? 'border-violet-400/40 bg-violet-500/15 text-violet-200' : 'border-white/10 bg-[#141824] text-slate-400'
                    }`}
                  >
                    <Waves className="h-3 w-3" />
                    Hum {ambientOn ? 'On' : 'Off'}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => gameAudio.playBlaster()}
                  className="w-full rounded-md border border-white/10 bg-[#141824] py-1 text-[10px] text-slate-300 hover:border-cyan-400/40"
                >
                  Test Blaster SFX
                </button>
              </div>
            )}
          </div>

          {/* Collapsible Section: Player Settings */}
          <div className="overflow-hidden rounded-lg border border-white/8 bg-[#1b202f]">
            <button
              type="button"
              onClick={() => setOpenPlayerCfg((v) => !v)}
              className="flex w-full items-center justify-between px-3 py-2.5 text-xs font-medium text-slate-200 hover:text-white"
            >
              <span className="inline-flex items-center gap-2">
                <UserIcon className="h-3.5 w-3.5 text-slate-400" />
                Player Settings
              </span>
              {openPlayerCfg ? <ChevronDown className="h-3.5 w-3.5 text-slate-400" /> : <ChevronRight className="h-3.5 w-3.5 text-slate-400" />}
            </button>
            {openPlayerCfg && (
              <div className="space-y-2.5 border-t border-white/8 p-3 text-xs">
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-slate-300">
                    <span>Move Speed</span>
                    <span className="font-mono tabular-nums">{playerSpeed} m/s</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={20}
                    step={1}
                    value={playerSpeed}
                    onChange={(e) => setPlayerSpeed(Number(e.target.value))}
                    className="studio-slider w-full"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setBlueprint(DEFAULT_CYBERPUNK_GAME);
                    setLogs(buildLogsFromBlueprint(DEFAULT_CYBERPUNK_GAME));
                    setResetSignal((s) => s + 1);
                    showToast('Reset to starter Neon Outpost scene');
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-white/10 bg-[#141824] py-1.5 text-[11px] text-slate-300 hover:border-white/25 hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset Starter Scene
                </button>
              </div>
            )}
          </div>
        </aside>
      </div>
      {brainOpen && <BrainBuilderPanel onClose={() => setBrainOpen(false)} />}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <OmniverseStudioApp />
    </ErrorBoundary>
  );
}
