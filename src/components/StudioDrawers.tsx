import React, { useState } from 'react';
import { Code2, Copy, Check, Trash2, X, Layers, Mountain, Sparkles } from 'lucide-react';
import type { GameBlueprint } from '../lib/studioTypes';
import { FreeLibrariesPanel } from './FreeLibrariesPanel';
import type { CsgRecipe, ImportedAssetSource } from '../lib/types';

interface DrawerProps {
  mode: 'objects' | 'scripts' | 'terrain' | 'libraries';
  blueprint: GameBlueprint;
  roadWetness: number;
  onChangeRoadWetness: (v: number) => void;
  onRemoveEntity: (id: string) => void;
  onApplyHdri: (url: string, name: string) => void;
  onApplyGroundTexture: (url: string, name: string) => void;
  onImportGlbFile: (file: File, source?: ImportedAssetSource) => void;
  onSpawnCsg: (recipe: CsgRecipe) => void;
  onClose: () => void;
}

export const StudioDrawers: React.FC<DrawerProps> = ({
  mode,
  blueprint,
  roadWetness,
  onChangeRoadWetness,
  onRemoveEntity,
  onApplyHdri,
  onApplyGroundTexture,
  onImportGlbFile,
  onSpawnCsg,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  if (mode === 'libraries') {
    return (
      <FreeLibrariesPanel
        onSpawnCsg={onSpawnCsg}
        onApplyHdri={onApplyHdri}
        onApplyGroundTexture={onApplyGroundTexture}
        onImportGlbFile={onImportGlbFile}
        onClose={onClose}
      />
    );
  }

  const jsonPreview = JSON.stringify(blueprint, null, 2);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(jsonPreview);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // noop
    }
  };

  return (
    <div className="absolute inset-4 z-30 flex flex-col overflow-hidden rounded-xl border border-white/12 bg-[#11151e]/96 shadow-2xl backdrop-blur-md">
      <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          {mode === 'objects' && <Layers className="h-4 w-4 text-cyan-400" />}
          {mode === 'scripts' && <Code2 className="h-4 w-4 text-violet-400" />}
          {mode === 'terrain' && <Mountain className="h-4 w-4 text-amber-400" />}
          <span>
            {mode === 'objects' && `Scene Objects (${blueprint.entities.length})`}
            {mode === 'scripts' && 'Generated Blueprint & Logic JSON'}
            {mode === 'terrain' && 'Terrain, Atmosphere & Sky Settings'}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-white/10 p-1.5 text-slate-300 hover:border-white/25 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {mode === 'objects' && (
        <div className="flex-1 overflow-y-auto p-4">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {blueprint.entities.map((ent) => (
              <div
                key={ent.id}
                className="flex items-center justify-between rounded-lg border border-white/8 bg-[#171c28] px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: ent.emissive || ent.color }}
                    />
                    <span className="truncate text-xs font-medium text-white">{ent.name}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                    <span className="capitalize">{ent.type}</span>
                    <span className="mx-1.5 opacity-50">·</span>
                    <span>{ent.shape}</span>
                    <span className="mx-1.5 opacity-50">·</span>
                    <span>
                      [{ent.position.map((n) => n.toFixed(1)).join(', ')}]
                    </span>
                  </div>
                </div>
                {ent.type !== 'player' && (
                  <button
                    type="button"
                    onClick={() => onRemoveEntity(ent.id)}
                    title="Remove object"
                    className="ml-2 rounded p-1 text-slate-500 hover:bg-red-500/15 hover:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {mode === 'scripts' && (
        <div className="flex flex-1 flex-col overflow-hidden p-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs text-slate-400">
              AI Game Director structured JSON schema driving the live Three.js engine
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#1a202e] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/50"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy JSON'}
            </button>
          </div>
          <pre className="flex-1 overflow-auto rounded-lg border border-white/8 bg-[#0b0e14] p-4 font-mono text-[11px] leading-relaxed text-cyan-200">
            {jsonPreview}
          </pre>
        </div>
      )}

      {mode === 'terrain' && (
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <div className="max-w-md rounded-lg border border-white/8 bg-[#171c28] p-4">
            <div className="mb-2 flex items-center justify-between text-xs font-medium text-white">
              <span>Wet Asphalt Reflection</span>
              <span className="font-mono text-cyan-300 tabular-nums">{Math.round(roadWetness * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={0.95}
              step={0.05}
              value={roadWetness}
              onChange={(e) => onChangeRoadWetness(Number(e.target.value))}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-white/10 accent-cyan-400"
            />
            <p className="mt-2 text-[11px] text-slate-400">
              Adjusts PBR road roughness so sunset lighting and neon signs shimmer dynamically across the street.
            </p>
          </div>

          <div className="max-w-md rounded-lg border border-white/8 bg-[#171c28] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Sparkles className="h-3.5 w-3.5 text-violet-400" />
              <span>Active Atmosphere</span>
            </div>
            <dl className="mt-3 space-y-1.5 text-xs text-slate-300">
              <div className="flex justify-between">
                <dt className="text-slate-400">Sky / HDRI</dt>
                <dd className="font-mono text-cyan-300">{blueprint.appliedHdriName || 'procedural_sunset'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Fog Density</dt>
                <dd className="font-mono tabular-nums">{blueprint.fogDensity.toFixed(4)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Sun Intensity</dt>
                <dd className="font-mono tabular-nums">{blueprint.sunIntensity.toFixed(2)}</dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
};
