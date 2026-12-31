import React, { useMemo, useState } from 'react';
import { Box, Copy, FolderOpen, Layers, Search, Trash2, X } from 'lucide-react';
import type { GameEntity, GameBlueprint } from '../lib/studioTypes';
import type { ImportedGlbAsset } from '../lib/types';
import type { EditableEntityPatch, TerrainBrushMode } from '../engine/editorModel';
import type { TransformKeyframe } from '../lib/studioTypes';

type EditorTransformMode = 'translate' | 'rotate' | 'scale';

interface EditorWorkspaceProps {
  blueprint: GameBlueprint;
  importedGlbs: ImportedGlbAsset[];
  selectedEntityId: string | null;
  onSelect: (id: string) => void;
  onPatch: (id: string, patch: EditableEntityPatch) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
  transformMode: EditorTransformMode;
  onTransformModeChange: (mode: EditorTransformMode) => void;
  terrainBrushMode: TerrainBrushMode | null;
  terrainBrushRadius: number;
  terrainBrushStrength: number;
  onTerrainBrushRadiusChange: (value: number) => void;
  onTerrainBrushStrengthChange: (value: number) => void;
  onTerrainBrushModeChange: (mode: TerrainBrushMode | null) => void;
  animationTime: number;
  animationDuration: number;
  animationPlaying: boolean;
  selectedTrackKeyframes: TransformKeyframe[];
  onAnimationTimeChange: (time: number) => void;
  onToggleAnimationPlayback: () => void;
  onAddKeyframe: () => void;
  onRemoveKeyframe: (id: string) => void;
  onImport: () => void;
  onClose: () => void;
}

const axisLabels = ['X', 'Y', 'Z'] as const;

export const EditorWorkspace: React.FC<EditorWorkspaceProps> = ({
  blueprint, importedGlbs, selectedEntityId, onSelect, onPatch, onDelete, onDuplicate, transformMode, onTransformModeChange, terrainBrushMode, terrainBrushRadius, terrainBrushStrength, onTerrainBrushRadiusChange, onTerrainBrushStrengthChange, onTerrainBrushModeChange, animationTime, animationDuration, animationPlaying, selectedTrackKeyframes, onAnimationTimeChange, onToggleAnimationPlayback, onAddKeyframe, onRemoveKeyframe, onImport, onClose,
}) => {
  const [query, setQuery] = useState('');
  const selected = blueprint.entities.find((entity) => entity.id === selectedEntityId) ?? null;
  const filteredEntities = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return needle ? blueprint.entities.filter((entity) => entity.name.toLowerCase().includes(needle) || entity.type.toLowerCase().includes(needle)) : blueprint.entities;
  }, [blueprint.entities, query]);
  const updateVector = (entity: GameEntity, field: 'position' | 'scale' | 'rotation', axis: number, value: string) => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return;
    const current = field === 'rotation' ? (entity.rotation || [0, entity.rotationY || 0, 0]) : entity[field];
    const next = [...current] as [number, number, number];
    next[axis] = field === 'rotation' ? (parsed * Math.PI) / 180 : parsed;
    onPatch(entity.id, { [field]: next });
  };

  return (
    <section className="absolute right-3 top-3 bottom-3 z-30 flex w-[min(680px,58%)] min-h-0 flex-col overflow-hidden rounded-xl border border-cyan-400/25 bg-[#0d121d]/[.98] shadow-2xl backdrop-blur-xl">
      <header className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Layers className="h-4 w-4 text-cyan-300" /> Full Editor
          <span className="text-[11px] font-normal text-slate-400">{blueprint.entities.length} scene objects</span>
        </div>
        <button type="button" onClick={onClose} aria-label="Close full editor" className="rounded-md border border-white/10 p-1.5 text-slate-300 hover:text-white"><X className="h-4 w-4" /></button>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(150px,0.85fr)_minmax(210px,1.15fr)_minmax(150px,0.8fr)]">
        <aside className="min-h-0 overflow-y-auto border-b border-white/10 p-3 md:border-b-0 md:border-r">
          <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400"><Box className="h-3.5 w-3.5" /> Scene hierarchy</div>
          <label className="mb-2 flex items-center gap-2 rounded-md border border-white/10 bg-[#171e2c] px-2 py-1.5 text-slate-400"><Search className="h-3 w-3" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find object or type" className="min-w-0 flex-1 bg-transparent text-xs text-white outline-none" /></label>
          <div className="space-y-1">
            {filteredEntities.map((entity) => (
              <button key={entity.id} type="button" onClick={() => onSelect(entity.id)} className={`flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs ${selectedEntityId === entity.id ? 'bg-cyan-500/15 text-cyan-100 ring-1 ring-cyan-400/30' : 'text-slate-300 hover:bg-white/5'}`}>
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: entity.emissive || entity.color }} />
                <span className="min-w-0 flex-1 truncate">{entity.name}</span>
                <span className="text-[9px] uppercase text-slate-500">{entity.type}</span>
              </button>
            ))}
            {filteredEntities.length === 0 && <p className="px-2 py-4 text-xs text-slate-500">No matching scene objects.</p>}
          </div>
        </aside>
        <main className="min-h-0 overflow-y-auto border-b border-white/10 p-4 md:border-b-0 md:border-r">
          <div className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Inspector</div>
          <div className="mb-4 grid grid-cols-3 gap-1 rounded-lg border border-white/10 bg-[#171e2c] p-1" aria-label="3D transform mode">
            {([{ id: 'translate', label: 'Move' }, { id: 'rotate', label: 'Rotate' }, { id: 'scale', label: 'Scale' }] as const).map((mode) => (
              <button key={mode.id} type="button" aria-pressed={transformMode === mode.id} onClick={() => onTransformModeChange(mode.id)} className={`rounded-md px-2 py-2 text-[11px] font-semibold transition-colors ${transformMode === mode.id ? 'bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/30' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>{mode.label}</button>
            ))}
          </div>
          <div className="mb-4 rounded-lg border border-emerald-400/20 bg-emerald-500/[.06] p-3">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-200">Terrain sculpting</div>
            <div className="grid grid-cols-4 gap-1">
              {([{ id: null, label: 'Off' }, { id: 'raise', label: 'Raise' }, { id: 'lower', label: 'Lower' }, { id: 'smooth', label: 'Smooth' }] as const).map((mode) => <button key={mode.label} type="button" aria-pressed={terrainBrushMode === mode.id} onClick={() => onTerrainBrushModeChange(mode.id)} className={`rounded-md px-1 py-2 text-[10px] font-semibold ${terrainBrushMode === mode.id ? 'bg-emerald-400/20 text-emerald-100 ring-1 ring-emerald-300/30' : 'bg-white/5 text-slate-400 hover:text-white'}`}>{mode.label}</button>)}
            </div>
            <label className="mt-3 block text-[10px] text-slate-400">Brush radius <span className="float-right font-mono text-slate-200">{terrainBrushRadius.toFixed(0)} m</span>
              <input aria-label="Terrain brush radius" type="range" min="6" max="48" step="2" value={terrainBrushRadius} onChange={(event) => onTerrainBrushRadiusChange(Number(event.target.value))} className="mt-1 w-full accent-emerald-400" />
            </label>
            <label className="mt-2 block text-[10px] text-slate-400">Brush strength <span className="float-right font-mono text-slate-200">{terrainBrushStrength.toFixed(2)}</span>
              <input aria-label="Terrain brush strength" type="range" min="0.1" max="2" step="0.05" value={terrainBrushStrength} onChange={(event) => onTerrainBrushStrengthChange(Number(event.target.value))} className="mt-1 w-full accent-emerald-400" />
            </label>
            <p className="mt-2 text-[10px] text-slate-400">Choose a brush, then drag across the 3D ground. Each drag is one undo step.</p>
          </div>
          {selected ? (
            <div className="space-y-4">
              <label className="block space-y-1 text-xs text-slate-300">Object name
                <input value={selected.name} maxLength={120} onChange={(event) => onPatch(selected.id, { name: event.target.value })} className="w-full rounded-md border border-white/10 bg-[#171e2c] px-3 py-2 text-sm text-white outline-none focus:border-cyan-400/60" />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 text-xs text-slate-300">Base color<input type="color" value={selected.color} onChange={(event) => onPatch(selected.id, { color: event.target.value })} className="h-9 w-full rounded-md border border-white/10 bg-[#171e2c] p-1" /></label>
                <label className="space-y-1 text-xs text-slate-300">Emissive<input type="color" value={selected.emissive || '#000000'} onChange={(event) => onPatch(selected.id, { emissive: event.target.value })} className="h-9 w-full rounded-md border border-white/10 bg-[#171e2c] p-1" /></label>
              </div>
              {(['position', 'scale', 'rotation'] as const).map((field) => (
                <div key={field}>
                  <div className="mb-2 text-xs font-semibold capitalize text-slate-200">{field}{field === 'rotation' ? ' (degrees)' : ''}</div>
                  <div className="grid grid-cols-3 gap-2">
                    {axisLabels.map((axis, index) => (
                      <label key={axis} className="space-y-1 text-[10px] text-slate-400">{axis}
                        <input type="number" step="0.1" value={field === 'rotation' ? (((selected.rotation || [0, selected.rotationY || 0, 0])[index] * 180) / Math.PI) : selected[field][index]} onChange={(event) => updateVector(selected, field, index, event.target.value)} className="w-full rounded-md border border-white/10 bg-[#171e2c] px-2 py-2 text-xs text-white outline-none focus:border-cyan-400/60" />
                      </label>
                    ))}
                  </div>
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={selected.type === 'player'} onClick={() => onDuplicate(selected.id)} className="inline-flex items-center gap-2 rounded-md border border-cyan-400/25 px-3 py-2 text-xs text-cyan-100 hover:bg-cyan-500/10 disabled:opacity-40"><Copy className="h-3.5 w-3.5" /> Duplicate</button>
                <button type="button" disabled={selected.type === 'player'} onClick={() => onDelete(selected.id)} className="inline-flex items-center gap-2 rounded-md border border-rose-400/25 px-3 py-2 text-xs text-rose-200 hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-40"><Trash2 className="h-3.5 w-3.5" /> Delete</button>
              </div>
              <p className="text-[10px] text-slate-500">Changes update the live scene blueprint. Duplicate creates an offset copy. Player spawn is protected.</p>
            </div>
          ) : <p className="rounded-lg border border-dashed border-white/10 p-4 text-xs text-slate-500">Select an object in the hierarchy to inspect and edit it.</p>}
        </main>
        <aside className="min-h-0 overflow-y-auto p-3">
          <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400"><FolderOpen className="h-3.5 w-3.5" /> Asset browser</div>
          <button type="button" onClick={onImport} className="mb-3 w-full rounded-md border border-cyan-400/25 bg-cyan-500/10 px-3 py-2 text-xs font-medium text-cyan-100 hover:bg-cyan-500/15">Import GLB / glTF</button>
          <div className="space-y-2">
            {importedGlbs.map((asset) => <div key={asset.id} className="rounded-md border border-white/8 bg-white/[.03] px-2.5 py-2"><div className="truncate text-xs text-slate-200">{asset.name}</div><div className="text-[10px] text-slate-500">Imported 3D asset</div></div>)}
            {importedGlbs.length === 0 && <p className="text-xs text-slate-500">No imported models yet. Add a GLB or glTF file to populate this project browser.</p>}
          </div>
        </aside>
      </div>
      <footer className="shrink-0 border-t border-violet-400/20 bg-[#101625] p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-violet-200">Animation timeline <span className="ml-2 font-normal normal-case text-slate-500">Transform keyframes · {selected?.name ?? 'Select an object'}</span></div>
          <div className="flex gap-1.5">
            <button type="button" onClick={onToggleAnimationPlayback} className="rounded-md border border-violet-300/25 bg-violet-500/10 px-3 py-1.5 text-[11px] font-semibold text-violet-100">{animationPlaying ? 'Pause' : 'Play'}</button>
            <button type="button" disabled={!selected || selected.type === 'player'} onClick={onAddKeyframe} className="rounded-md border border-cyan-300/25 bg-cyan-500/10 px-3 py-1.5 text-[11px] font-semibold text-cyan-100 disabled:opacity-40">+ Add keyframe</button>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="w-12 shrink-0 font-mono text-[10px] text-slate-300">{animationTime.toFixed(2)}s</span>
          <input aria-label="Animation playhead" type="range" min="0" max={animationDuration} step="0.01" value={animationTime} onChange={(event) => onAnimationTimeChange(Number(event.target.value))} className="min-w-0 flex-1 accent-violet-400" />
          <span className="w-10 shrink-0 text-right font-mono text-[10px] text-slate-500">{animationDuration}s</span>
        </div>
        <div className="mt-2 flex max-h-16 flex-wrap gap-1.5 overflow-y-auto">
          {selectedTrackKeyframes.map((frame) => <div key={frame.id} className="flex items-center gap-1 rounded border border-violet-300/20 bg-violet-500/[.08] px-2 py-1">
            <button type="button" onClick={() => onAnimationTimeChange(frame.time)} className="font-mono text-[10px] text-violet-100">{frame.time.toFixed(2)}s ◆</button>
            <button type="button" aria-label={`Delete keyframe at ${frame.time.toFixed(2)} seconds`} onClick={() => onRemoveKeyframe(frame.id)} className="text-[10px] text-slate-500 hover:text-rose-300">×</button>
          </div>)}
          {selectedTrackKeyframes.length === 0 && <span className="text-[10px] text-slate-500">Move the playhead, position / rotate / scale the selected object, then add a keyframe. Playback interpolates between keys.</span>}
        </div>
      </footer>
    </section>
  );
};
