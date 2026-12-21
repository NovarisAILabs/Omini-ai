import React, { useState } from 'react';
import { Box, Loader2, Plus, Send, Store, X } from 'lucide-react';
import type { AssetCategory, AssetPart, StudioAsset } from '../lib/types';
import { AssetTurntable } from './AssetTurntable';
import { sanitizeId } from '../lib/firebase';

const CATEGORIES: AssetCategory[] = ['Mechs', 'Architecture', 'Vehicles', 'Props', 'NPCs'];

interface GeneratedDraft {
  name: string;
  description: string;
  suggestedPrice: number;
  category: AssetCategory;
  prompt: string;
  parts: AssetPart[];
}

interface AssetsPanelProps {
  myAssets: StudioAsset[];
  isSignedIn: boolean;
  onRequestSignIn: () => void;
  onSpawnAsset: (input: { name: string; category: AssetCategory; parts: AssetPart[] }) => void;
  onSaveAsset: (draft: { name: string; category: AssetCategory; prompt: string; parts: AssetPart[] }) => Promise<void>;
  onListOnMarket: (draft: {
    assetId: string;
    title: string;
    description: string;
    category: AssetCategory;
    priceCredits: number;
    parts: AssetPart[];
  }) => Promise<void>;
  onClose: () => void;
}

export const AssetsPanel: React.FC<AssetsPanelProps> = ({
  myAssets,
  isSignedIn,
  onRequestSignIn,
  onSpawnAsset,
  onSaveAsset,
  onListOnMarket,
  onClose,
}) => {
  const [prompt, setPrompt] = useState('');
  const [category, setCategory] = useState<AssetCategory>('Mechs');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<GeneratedDraft | null>(null);
  const [listPrice, setListPrice] = useState(180);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = prompt.trim();
    if (cleaned.length < 3) {
      setError('Enter a short description of the 3D asset you want to build.');
      return;
    }
    setLoading(true);
    setError(null);
    setActionMsg(null);
    try {
      const res = await fetch('/api/agents/generate-asset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: cleaned, category }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate 3D asset.');
      }
      const nextDraft: GeneratedDraft = {
        name: data.asset.name,
        description: data.asset.description,
        suggestedPrice: data.asset.suggestedPrice,
        category: data.asset.category,
        prompt: cleaned,
        parts: data.asset.parts,
      };
      setDraft(nextDraft);
      setListPrice(nextDraft.suggestedPrice);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Asset generation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!draft) return;
    if (!isSignedIn) {
      onRequestSignIn();
      return;
    }
    setBusyAction('save');
    setActionMsg(null);
    try {
      await onSaveAsset({
        name: draft.name,
        category: draft.category,
        prompt: draft.prompt,
        parts: draft.parts,
      });
      setActionMsg(`Saved "${draft.name}" to your library.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save asset.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleList = async () => {
    if (!draft) return;
    if (!isSignedIn) {
      onRequestSignIn();
      return;
    }
    setBusyAction('list');
    setActionMsg(null);
    try {
      const assetId = sanitizeId(`asset-${Date.now()}`);
      await onListOnMarket({
        assetId,
        title: draft.name,
        description: draft.description,
        category: draft.category,
        priceCredits: Math.max(10, Math.min(100000, Math.round(listPrice))),
        parts: draft.parts,
      });
      setActionMsg(`Listed "${draft.name}" on the marketplace for ${listPrice} CR.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish listing.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="fixed inset-x-0 bottom-0 top-14 z-30 flex items-center justify-center bg-black/65 p-4 md:p-8">
      <div className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-white/10 bg-[#101318] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/8 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Asset Studio</h2>
            <p className="text-xs text-slate-400">Generate articulated PBR 3D assets, deploy to the world, or list for trade.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Assets Studio"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300 transition-colors hover:border-white/25 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto p-6 lg:grid-cols-12">
          {/* Left: Prompt Builder */}
          <div className="space-y-5 lg:col-span-6">
            <form onSubmit={handleGenerate} className="space-y-4">
              <div>
                <label className="mb-2 block text-xs font-medium text-slate-300">Category</label>
                <div className="flex flex-wrap gap-1 rounded-lg bg-[#090B0E] p-1">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        category === cat
                          ? 'bg-[#1D222B] text-[#F2B854]'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="asset-prompt" className="mb-2 block text-xs font-medium text-slate-300">
                  Describe your 3D creation
                </label>
                <textarea
                  id="asset-prompt"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  rows={3}
                  maxLength={400}
                  placeholder="Armored desert hover tank with sloped bronze hull, twin rail turrets, and amber thruster vents"
                  className="w-full rounded-lg border border-white/10 bg-[#090B0E] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#D99B38] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#D99B38] px-5 py-2.5 text-sm font-semibold text-[#0B0D11] transition-colors hover:bg-[#E5AA4B] disabled:opacity-60"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Box className="h-4 w-4" />}
                  {loading ? 'Building Model…' : 'Generate 3D Asset'}
                </button>
                <span className="text-xs text-slate-500 tabular-nums">{prompt.length}/400</span>
              </div>

              {error && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                  {error}
                </div>
              )}
              {actionMsg && (
                <div className="rounded-lg border border-[#D99B38]/35 bg-[#D99B38]/10 px-3.5 py-2.5 text-xs text-[#F5C976]">
                  {actionMsg}
                </div>
              )}
            </form>

            {/* Owned Library */}
            <div className="border-t border-white/8 pt-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Your Library</h3>
                <span className="text-xs text-slate-400 tabular-nums">{myAssets.length} items</span>
              </div>
              {myAssets.length === 0 ? (
                <p className="rounded-lg border border-white/6 bg-[#090B0E]/60 px-4 py-5 text-xs text-slate-400">
                  {isSignedIn
                    ? 'Generate an asset or purchase one from the Market to build your reusable studio library.'
                    : 'Sign in with Google to save custom assets and store purchased marketplace creations.'}
                </p>
              ) : (
                <div className="grid max-h-56 grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                  {myAssets.map((item) => (
                    <div
                      key={item.assetId}
                      className="flex items-center justify-between gap-3 rounded-lg border border-white/8 bg-[#151921] px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-white">{item.name}</p>
                        <p className="text-[11px] text-slate-400">
                          {item.category} · {item.parts.length} parts
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onSpawnAsset({ name: item.name, category: item.category, parts: item.parts });
                          onClose();
                        }}
                        className="shrink-0 whitespace-nowrap rounded-md border border-[#D99B38]/40 bg-[#D99B38]/12 px-2.5 py-1 text-[11px] font-medium text-[#F2B854] hover:bg-[#D99B38]/22"
                      >
                        Deploy
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Live 3D Turntable Preview */}
          <div className="flex flex-col space-y-4 lg:col-span-6">
            {draft ? (
              <>
                <AssetTurntable parts={draft.parts} className="h-72 w-full border border-white/8" />
                <div className="space-y-3 rounded-lg border border-white/8 bg-[#151921] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-semibold text-white">{draft.name}</h3>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {draft.category} · {draft.parts.length} procedural PBR parts
                      </p>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-300">{draft.description}</p>

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSpawnAsset({ name: draft.name, category: draft.category, parts: draft.parts });
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#D99B38] px-4 py-2 text-xs font-semibold text-[#0B0D11] hover:bg-[#E5AA4B]"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Spawn in World
                    </button>
                    <button
                      type="button"
                      onClick={handleSave}
                      disabled={busyAction !== null}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-[#1B2029] px-3.5 py-2 text-xs font-medium text-white hover:border-white/30"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {busyAction === 'save' ? 'Saving…' : 'Save to Library'}
                    </button>
                  </div>

                  <div className="mt-2 flex items-center gap-2 border-t border-white/8 pt-3">
                    <label htmlFor="market-price" className="text-xs text-slate-400 whitespace-nowrap">
                      Price (CR)
                    </label>
                    <input
                      id="market-price"
                      type="number"
                      min={10}
                      max={100000}
                      value={listPrice}
                      onChange={(e) => setListPrice(Number(e.target.value) || 10)}
                      className="w-24 rounded-md border border-white/10 bg-[#090B0E] px-2.5 py-1.5 font-mono text-xs text-white tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={handleList}
                      disabled={busyAction !== null}
                      className="ml-auto inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#D99B38]/40 bg-[#D99B38]/10 px-3.5 py-1.5 text-xs font-medium text-[#F2B854] hover:bg-[#D99B38]/20"
                    >
                      <Store className="h-3.5 w-3.5" />
                      {busyAction === 'list' ? 'Listing…' : 'List on Market'}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex h-full min-h-[300px] flex-col items-center justify-center rounded-xl border border-dashed border-white/12 bg-[#090B0E]/60 p-8 text-center">
                <Box className="h-8 w-8 text-slate-500" />
                <p className="mt-3 font-display text-sm font-semibold text-slate-200">
                  Interactive 3D turntable ready
                </p>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-400">
                  Describe a mech, building, vehicle, or relic prop on the left to inspect its PBR geometry here in real time.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
