import React, { useEffect, useState } from 'react';
import {
  Box,
  Check,
  Code2,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Play,
  Scissors,
  Search,
  Send,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type {
  CsgRecipe,
  FreesoundItem,
  PolyHavenItem,
  SketchfabItem,
} from '../lib/types';
import { generateCsgThreeJsCode, STARTER_CSG_RECIPES } from '../engine/csgSculptor';
import { gameAudio } from '../engine/audioEngine';
import { CsgPreview } from './CsgPreview';

type LibTab = 'csg' | 'polyhaven' | 'models' | 'audio';

interface FreeLibrariesPanelProps {
  onSpawnCsg: (recipe: CsgRecipe) => void;
  onApplyHdri: (hdrUrl: string, name: string) => void;
  onApplyGroundTexture: (diffuseUrl: string, name: string) => void;
  onImportGlbFile: (file: File) => void;
  onClose: () => void;
}

export const FreeLibrariesPanel: React.FC<FreeLibrariesPanelProps> = ({
  onSpawnCsg,
  onApplyHdri,
  onApplyGroundTexture,
  onImportGlbFile,
  onClose,
}) => {
  const [subTab, setSubTab] = useState<LibTab>('csg');
  const [feedback, setFeedback] = useState<string | null>(null);

  // CSG Sculptor state
  const [csgPrompt, setCsgPrompt] = useState('');
  const [csgRecipe, setCsgRecipe] = useState<CsgRecipe>(STARTER_CSG_RECIPES[0]);
  const [csgLoading, setCsgLoading] = useState(false);
  const [csgError, setCsgError] = useState<string | null>(null);
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);

  // Poly Haven state
  const [phType, setPhType] = useState<'hdri' | 'texture'>('hdri');
  const [phQuery, setPhQuery] = useState('');
  const [phItems, setPhItems] = useState<PolyHavenItem[]>([]);
  const [phLoading, setPhLoading] = useState(false);
  const [phApplying, setPhApplying] = useState<string | null>(null);
  const [phError, setPhError] = useState<string | null>(null);

  // Sketchfab state
  const [sfQuery, setSfQuery] = useState('sci fi mech');
  const [sfItems, setSfItems] = useState<SketchfabItem[]>([]);
  const [sfLoading, setSfLoading] = useState(false);
  const [sfError, setSfError] = useState<string | null>(null);

  // Freesound state
  const [fsQuery, setFsQuery] = useState('laser explosion');
  const [fsItems, setFsItems] = useState<FreesoundItem[]>([]);
  const [fsConfigured, setFsConfigured] = useState<boolean | null>(null);
  const [fsMessage, setFsMessage] = useState<string | null>(null);
  const [fsLoading, setFsLoading] = useState(false);

  const loadPolyHaven = async (type: 'hdri' | 'texture', q = '') => {
    setPhLoading(true);
    setPhError(null);
    try {
      const endpoint = type === 'hdri' ? '/api/assets/polyhaven/hdris' : '/api/assets/polyhaven/textures';
      const r = await fetch(`${endpoint}?q=${encodeURIComponent(q)}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'Could not load Poly Haven catalog.');
      setPhItems(Array.isArray(data.items) ? data.items : []);
    } catch (err) {
      setPhError(err instanceof Error ? err.message : 'Poly Haven request failed.');
    } finally {
      setPhLoading(false);
    }
  };

  const applyPolyHaven = async (item: PolyHavenItem) => {
    setPhApplying(item.id);
    setPhError(null);
    try {
      const r = await fetch(`/api/assets/polyhaven/files/${item.type}/${encodeURIComponent(item.id)}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'File lookup failed.');
      if (item.type === 'hdri' && data.hdrUrl) {
        onApplyHdri(data.hdrUrl, item.name);
        setFeedback(`Applied 1K HDRI sky "${item.name}" to the 3D scene.`);
      } else if (item.type === 'texture' && data.diffuseUrl) {
        onApplyGroundTexture(data.diffuseUrl, item.name);
        setFeedback(`Applied PBR ground texture "${item.name}" to terrain.`);
      } else {
        throw new Error('Asset URL was unavailable for this resolution.');
      }
    } catch (err) {
      setPhError(err instanceof Error ? err.message : 'Could not apply Poly Haven asset.');
    } finally {
      setPhApplying(null);
    }
  };

  const searchSketchfab = async (q = sfQuery) => {
    setSfLoading(true);
    setSfError(null);
    try {
      const r = await fetch(`/api/assets/sketchfab/search?q=${encodeURIComponent(q)}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'Sketchfab search failed.');
      setSfItems(Array.isArray(data.items) ? data.items : []);
    } catch (err) {
      setSfError(err instanceof Error ? err.message : 'Could not search Sketchfab.');
    } finally {
      setSfLoading(false);
    }
  };

  const searchFreesound = async (q = fsQuery) => {
    setFsLoading(true);
    try {
      const r = await fetch(`/api/audio/freesound/search?q=${encodeURIComponent(q)}`);
      const data = await r.json();
      setFsConfigured(Boolean(data.configured));
      setFsMessage(data.message || null);
      setFsItems(Array.isArray(data.sounds) ? data.sounds : []);
    } catch {
      setFsMessage('Could not reach Freesound API. Built-in Web Audio SFX remain active.');
    } finally {
      setFsLoading(false);
    }
  };

  useEffect(() => {
    if (subTab === 'polyhaven' && phItems.length === 0) {
      loadPolyHaven(phType, phQuery);
    }
    if (subTab === 'models' && sfItems.length === 0) {
      searchSketchfab(sfQuery);
    }
    if (subTab === 'audio' && fsConfigured === null) {
      searchFreesound(fsQuery);
    }
  }, [subTab]);

  const handleSculpt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (csgPrompt.trim().length < 3) {
      setCsgError('Describe the carved solid you want to sculpt.');
      return;
    }
    setCsgLoading(true);
    setCsgError(null);
    try {
      const r = await fetch('/api/agents/generate-csg', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: csgPrompt.trim() }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'CSG sculpting failed.');
      setCsgRecipe(data.recipe);
      setFeedback(`Sculpted "${data.recipe.name}" with ${data.recipe.operations.length} Boolean operations.`);
    } catch (err) {
      setCsgError(err instanceof Error ? err.message : 'Sculpting error.');
    } finally {
      setCsgLoading(false);
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(generateCsgThreeJsCode(csgRecipe)).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleGlbPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onImportGlbFile(file);
    setFeedback(`Imported "${file.name}" straight into the 3D scene via GLTFLoader.`);
    onClose();
  };

  return (
    <div className="fixed inset-x-0 bottom-0 top-14 z-30 flex items-center justify-center bg-black/65 p-4 md:p-8">
      <div className="flex max-h-full w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-white/10 bg-[#101318] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/8 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Free 3D Engine & Asset Libraries</h2>
            <p className="text-xs text-slate-400">
              In-browser CSG sculpting, Poly Haven skies & PBR textures, Sketchfab CC models, local CC0 GLB import, and free SFX.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Free Libraries"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:border-white/25 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sub-Navigation Segmented Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 bg-[#0C0F14] px-6 py-2.5">
          <div className="flex flex-wrap gap-1 rounded-lg bg-[#151A23] p-1">
            {[
              { id: 'csg' as LibTab, label: 'CSG Sculptor', icon: Scissors },
              { id: 'polyhaven' as LibTab, label: 'Poly Haven Skies & PBR', icon: ImageIcon },
              { id: 'models' as LibTab, label: 'Sketchfab & GLB', icon: Box },
              { id: 'audio' as LibTab, label: 'Free Sound FX', icon: Volume2 },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSubTab(item.id);
                    setFeedback(null);
                  }}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    subTab === item.id ? 'bg-[#232A36] text-[#F2B854]' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
          {feedback && (
            <span className="text-xs text-[#F2B854]">{feedback}</span>
          )}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* TAB 1: In-Browser Boolean CSG Sculptor (three-bvh-csg) */}
          {subTab === 'csg' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-5">
                <form onSubmit={handleSculpt} className="space-y-3">
                  <label htmlFor="csg-prompt" className="block text-xs font-medium text-slate-300">
                    Boolean CSG Sculpting Prompt (runs in browser via three-bvh-csg)
                  </label>
                  <textarea
                    id="csg-prompt"
                    rows={3}
                    value={csgPrompt}
                    onChange={(e) => setCsgPrompt(e.target.value)}
                    placeholder="Carve a futuristic bunker gate with arched doorway, recessed armor vents, and circular skylight hole"
                    className="w-full rounded-lg border border-white/10 bg-[#090B0E] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#D99B38] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={csgLoading}
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#D99B38] px-4 py-2 text-xs font-semibold text-[#0B0D11] hover:bg-[#E5AA4B] disabled:opacity-60"
                  >
                    {csgLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Scissors className="h-3.5 w-3.5" />}
                    {csgLoading ? 'Carving Mesh…' : 'Sculpt with AI'}
                  </button>
                  {csgError && (
                    <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                      {csgError}
                    </p>
                  )}
                </form>

                <div className="border-t border-white/8 pt-4">
                  <p className="mb-2 text-xs font-medium text-slate-300">Preset Sculptures</p>
                  <div className="flex flex-wrap gap-2">
                    {STARTER_CSG_RECIPES.map((r) => (
                      <button
                        key={r.name}
                        type="button"
                        onClick={() => setCsgRecipe(r)}
                        className={`rounded-lg border px-3 py-1.5 text-xs ${
                          csgRecipe.name === r.name
                            ? 'border-[#D99B38]/60 bg-[#1B212B] text-[#F2B854]'
                            : 'border-white/10 bg-[#141820] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {r.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 rounded-lg border border-white/8 bg-[#141820] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-white">{csgRecipe.name}</h3>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {csgRecipe.operations.length} boolean ops
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-400">{csgRecipe.description}</p>
                  <div className="space-y-1 pt-2 text-[11px] font-mono text-slate-300">
                    <div>base: {csgRecipe.base.shape}</div>
                    {csgRecipe.operations.map((op, i) => (
                      <div key={i} className="text-slate-400">
                        {i + 1}. {op.op.toUpperCase()} {op.shape}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-col space-y-3 lg:col-span-7">
                {showCode ? (
                  <div className="relative flex h-80 flex-col overflow-hidden rounded-lg border border-white/10 bg-[#090B0E]">
                    <div className="flex items-center justify-between border-b border-white/8 px-3.5 py-2">
                      <span className="font-mono text-[11px] text-slate-400">Generated Three.js + three-bvh-csg Code</span>
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        className="inline-flex items-center gap-1 rounded-md border border-white/12 px-2.5 py-1 text-[11px] text-slate-200 hover:border-white/25"
                      >
                        {copied ? <Check className="h-3 w-3 text-[#D99B38]" /> : <Copy className="h-3 w-3" />}
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <pre className="flex-1 overflow-auto p-4 font-mono text-[11px] leading-relaxed text-slate-200">
                      {generateCsgThreeJsCode(csgRecipe)}
                    </pre>
                  </div>
                ) : (
                  <CsgPreview recipe={csgRecipe} className="h-80 w-full border border-white/10" />
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCode((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#161B23] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-white/25"
                  >
                    <Code2 className="h-3.5 w-3.5" />
                    {showCode ? 'Show 3D Preview' : 'View Three.js Code'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSpawnCsg(csgRecipe);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#D99B38] px-4 py-2 text-xs font-semibold text-[#0B0D11] hover:bg-[#E5AA4B]"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Spawn in 3D World
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Poly Haven Free CC0 HDRI Skies & PBR Textures (No API Key) */}
          {subTab === 'polyhaven' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-1 rounded-lg bg-[#090B0E] p-1">
                  {(['hdri', 'texture'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setPhType(t);
                        loadPolyHaven(t, phQuery);
                      }}
                      className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium ${
                        phType === t ? 'bg-[#1D222B] text-[#F2B854]' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {t === 'hdri' ? '4K/1K Skies (HDRIs)' : 'PBR Ground Textures'}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    loadPolyHaven(phType, phQuery);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={phQuery}
                    onChange={(e) => setPhQuery(e.target.value)}
                    placeholder={phType === 'hdri' ? 'sunset, studio, alpine…' : 'rock, sand, basalt, snow…'}
                    className="w-56 rounded-lg border border-white/10 bg-[#090B0E] px-3 py-1.5 text-xs text-white placeholder-slate-500"
                  />
                  <button
                    type="submit"
                    className="rounded-lg border border-white/12 bg-[#161B23] px-3 py-1.5 text-xs text-white hover:border-white/25"
                  >
                    Filter
                  </button>
                </form>
              </div>

              {phError && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-200">
                  {phError}
                </div>
              )}

              {phLoading ? (
                <div className="flex items-center justify-center gap-2 py-14 text-xs text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin text-[#D99B38]" />
                  Loading Poly Haven CC0 catalog…
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                  {phItems.map((item) => (
                    <div key={item.id} className="overflow-hidden rounded-lg border border-white/8 bg-[#141820]">
                      <div className="aspect-square bg-[#0B0E14]">
                        <img
                          src={item.thumbnailUrl}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="p-2.5">
                        <p className="truncate text-xs font-medium text-white">{item.name}</p>
                        <button
                          type="button"
                          disabled={phApplying === item.id}
                          onClick={() => applyPolyHaven(item)}
                          className="mt-2 w-full rounded-md bg-[#D99B38]/16 py-1.5 text-[11px] font-medium text-[#F2B854] hover:bg-[#D99B38]/28 disabled:opacity-50"
                        >
                          {phApplying === item.id
                            ? 'Applying…'
                            : item.type === 'hdri'
                              ? 'Apply Sky'
                              : 'Apply Ground'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Sketchfab Free CC Models + Local Quaternius/Kenney GLB Importer */}
          {subTab === 'models' && (
            <div className="space-y-6">
              {/* Local CC0 GLB/GLTF Drop-In Loader */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#D99B38]/30 bg-[#14171D] p-5">
                <div>
                  <h3 className="font-display text-sm font-semibold text-white">
                    Import Local CC0 .GLB / .GLTF (Quaternius, Kenney.nl, Blender)
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Loads directly in your browser using Three.js GLTFLoader with zero server upload or storage cost.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg bg-[#D99B38] px-4 py-2 text-xs font-semibold text-[#0B0D11] hover:bg-[#E5AA4B]">
                  <Upload className="h-3.5 w-3.5" />
                  Load .GLB File
                  <input
                    type="file"
                    accept=".glb,.gltf"
                    onChange={handleGlbPick}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Sketchfab API Search */}
              <div className="space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    searchSketchfab(sfQuery);
                  }}
                  className="flex flex-wrap items-center gap-2"
                >
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={sfQuery}
                      onChange={(e) => setSfQuery(e.target.value)}
                      placeholder="Search free downloadable Sketchfab models (car, rifle, castle, tree)…"
                      className="w-full rounded-lg border border-white/10 bg-[#090B0E] py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#1D222B] px-4 py-2 text-xs font-medium text-white hover:bg-[#28303D]"
                  >
                    Search Sketchfab
                  </button>
                </form>

                {sfError && (
                  <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-200">
                    {sfError}
                  </p>
                )}

                {sfLoading ? (
                  <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin text-[#D99B38]" />
                    Searching Sketchfab Data API…
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {sfItems.map((m) => (
                      <div key={m.uid} className="overflow-hidden rounded-lg border border-white/8 bg-[#141820]">
                        <div className="aspect-[4/3] bg-[#0B0E14]">
                          {m.thumbnailUrl ? (
                            <img
                              src={m.thumbnailUrl}
                              alt={m.name}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center">
                              <Box className="h-7 w-7 text-slate-500" />
                            </div>
                          )}
                        </div>
                        <div className="p-3">
                          <p className="truncate text-xs font-semibold text-white">{m.name}</p>
                          <p className="mt-0.5 truncate text-[11px] text-slate-400">
                            {m.author} · {m.license}
                          </p>
                          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                            <span className="font-mono tabular-nums">{m.faceCount.toLocaleString()} tris</span>
                            <a
                              href={m.viewerUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[#F2B854] hover:underline"
                            >
                              Download GLB
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: Free Sound Effects (Built-in Procedural Web Audio + Freesound API) */}
          {subTab === 'audio' && (
            <div className="space-y-6">
              <div>
                <h3 className="font-display text-sm font-semibold text-white">Built-in Zero-Cost Game SFX (Web Audio API)</h3>
                <p className="mt-1 text-xs text-slate-400">
                  Real synthesized audio used live during Play Mode—instant playback with zero API keys or external downloads.
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                  {[
                    { label: 'Gunfire', fn: () => gameAudio.playBlaster() },
                    { label: 'Footstep', fn: () => gameAudio.playFootstep() },
                    { label: 'Jump', fn: () => gameAudio.playJump() },
                    { label: 'Explosion', fn: () => gameAudio.playExplosion() },
                    { label: 'Pickup Chime', fn: () => gameAudio.playPickup() },
                    { label: 'Victory', fn: () => gameAudio.playVictory() },
                  ].map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      onClick={s.fn}
                      className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#151922] px-3 py-2.5 text-xs font-medium text-white hover:border-[#D99B38]/60"
                    >
                      <Play className="h-3.5 w-3.5 text-[#D99B38]" />
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-t border-white/8 pt-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-white">Freesound API Search</h3>
                    <p className="text-xs text-slate-400">Pull real recorded gunfire, footsteps, explosions, and ambience.</p>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      searchFreesound(fsQuery);
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={fsQuery}
                      onChange={(e) => setFsQuery(e.target.value)}
                      placeholder="explosion, footsteps, wind…"
                      className="w-52 rounded-lg border border-white/10 bg-[#090B0E] px-3 py-1.5 text-xs text-white placeholder-slate-500"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[#1D222B] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#28303D]"
                    >
                      Search
                    </button>
                  </form>
                </div>

                {fsLoading && (
                  <div className="flex items-center gap-2 py-4 text-xs text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin text-[#D99B38]" />
                    Searching Freesound…
                  </div>
                )}

                {fsMessage && (
                  <div className="rounded-lg border border-white/10 bg-[#141820] px-4 py-3 text-xs text-slate-300">
                    {fsMessage}
                  </div>
                )}

                {fsItems.length > 0 && (
                  <div className="space-y-2">
                    {fsItems.map((s) => (
                      <div
                        key={s.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/8 bg-[#141820] px-4 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-white">{s.name}</p>
                          <p className="text-[11px] text-slate-400">
                            {s.username} · {s.duration.toFixed(1)}s · {s.license}
                          </p>
                        </div>
                        <audio controls preload="none" src={s.previewUrl} className="h-8 max-w-xs" />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
