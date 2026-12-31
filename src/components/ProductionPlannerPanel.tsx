import React, { useState } from 'react';
import { Loader2, Play, Sparkles, X } from 'lucide-react';
import { buildPlayablePrototypePrompt } from '../brain/studioProductionPlanner';

type Props = { onClose: () => void; onGeneratePrototype: (prompt: string) => Promise<boolean> };
type Plan = {
  title: string; genre: string; engine: string; designDirection: string;
  coreLoop: string[]; team: Array<{ id: string; title: string; department: string }>;
  tasks: Array<{ id: string; title: string; description: string; acceptanceCriteria: string[] }>;
  assets: Array<{ id: string; kind: string; name: string; prompt: string; targetFormat: string }>;
  gameplay: Array<{ id: string; name: string; purpose: string; npcBehaviour: string }>;
  aiEnhancement?: { provider: string; risks: string[] };
  runtime?: { quests: Array<{ objectives: Array<{ id: string; title: string; event: string; dependsOn?: string[] }> }>; interactions: Array<{ id: string; action: string }>; npcProfiles: Array<{ npcId: string; updateIntervalMs?: number }>; assetSlots: Array<{ id: string; name: string; state: 'brief-only' | 'bound'; license: 'unverified' | 'verified' }> };
};

export function ProductionPlannerPanel({ onClose, onGeneratePrototype }: Props) {
  const [prompt, setPrompt] = useState('Create an open-world football adventure with clubs, stadiums, career progression and intelligent teammates');
  const [engine, setEngine] = useState('any');
  const [plan, setPlan] = useState<Plan | null>(null);
  const [busy, setBusy] = useState(false);
  const [prototypeBusy, setPrototypeBusy] = useState(false);
  const [error, setError] = useState('');
  const generatePrototype = async () => {
    if (!plan || prototypeBusy) return;
    setPrototypeBusy(true); setError('');
    try {
      const success = await onGeneratePrototype(buildPlayablePrototypePrompt(plan));
      if (success) onClose();
      else setError('The prototype generator could not finish. Check the studio error message and try again.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Prototype generation failed.'); }
    finally { setPrototypeBusy(false); }
  };
  const generate = async () => {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/studio/production-plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt, engine }) });
      const payload = await response.json() as Plan & { error?: string };
      if (!response.ok) throw new Error(payload.error || 'Could not create the production plan.');
      setPlan(payload);
    } catch (err) { setError(err instanceof Error ? err.message : 'Production planning failed.'); }
    finally { setBusy(false); }
  };
  return <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm">
    <section className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-cyan-400/20 bg-[#101522] shadow-2xl">
      <header className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div><div className="flex items-center gap-2 text-sm font-bold text-white"><Sparkles className="h-4 w-4 text-cyan-300" /> Universal AI Production Studio</div><p className="mt-1 text-xs text-slate-400">One plan for the AI brain, game design, 3D assets and gameplay systems.</p></div>
        <button onClick={onClose} aria-label="Close production planner" className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"><X className="h-4 w-4" /></button>
      </header>
      <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-5 lg:grid-cols-[minmax(260px,0.8fr)_1.2fr]">
        <div className="space-y-3">
          <label className="block text-xs font-semibold text-slate-300">Describe the game you want to build</label>
          <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={800} rows={8} className="w-full rounded-xl border border-white/10 bg-[#080d18] p-3 text-sm text-white outline-none focus:border-cyan-400/50" />
          <label className="block text-xs font-semibold text-slate-300">Target engine</label>
          <select value={engine} onChange={(event) => setEngine(event.target.value)} className="w-full rounded-lg border border-white/10 bg-[#080d18] p-3 text-sm text-white">
            <option value="any">Engine independent</option><option value="web">Web</option><option value="threejs">Three.js</option><option value="godot">Godot</option><option value="unity">Unity</option><option value="unreal">Unreal</option>
          </select>
          <button disabled={busy || prompt.trim().length < 3} onClick={generate} className="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-3 text-sm font-bold text-slate-950 disabled:opacity-50">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{busy ? 'Planning production…' : 'Generate production plan'}</button>
          {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
          <p className="text-[11px] leading-relaxed text-slate-500">The planner creates a reviewable plan and task graph. It does not silently execute code or import assets into an editor.</p>
        </div>
        <div className="space-y-4">
          {!plan ? <div className="flex h-full min-h-56 items-center justify-center rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-slate-500">Your game production plan will appear here.</div> : <>
            <div className="rounded-xl border border-cyan-400/20 bg-cyan-400/5 p-4"><div className="text-lg font-bold text-white">{plan.title}</div><div className="mt-1 text-xs text-cyan-200">{plan.genre} · {plan.engine}</div><p className="mt-3 text-sm leading-relaxed text-slate-300">{plan.designDirection}</p><div className="mt-3 flex flex-wrap gap-2">{plan.coreLoop.map((step, index) => <span key={index} className="rounded-full bg-white/5 px-2.5 py-1 text-[11px] text-slate-300">{index + 1}. {step}</span>)}</div></div>
            <div><h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Specialist team · {plan.team.length}</h3><div className="flex flex-wrap gap-2">{plan.team.map((role) => <span key={role.id} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-slate-300">{role.title}</span>)}</div></div>
            <div><h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Production task graph · {plan.tasks.length}</h3><div className="space-y-2">{plan.tasks.map((task, index) => <div key={task.id} className="rounded-lg border border-white/10 bg-white/[0.025] p-3"><div className="text-sm font-semibold text-white">{index + 1}. {task.title}</div><p className="mt-1 text-xs text-slate-400">{task.description}</p><p className="mt-2 text-[11px] text-emerald-200">Done when: {task.acceptanceCriteria.join(' · ')}</p></div>)}</div></div>
            <div><h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">3D & audio asset briefs · {plan.assets.length}</h3><div className="grid gap-2 sm:grid-cols-2">{plan.assets.map((asset) => <div key={asset.id} className="rounded-lg border border-white/10 p-3"><div className="text-xs font-semibold text-white">{asset.name}</div><p className="mt-1 text-[11px] text-slate-400">{asset.kind} · {asset.targetFormat}</p><p className="mt-2 text-[11px] text-slate-500">{asset.prompt}</p></div>)}</div></div>
            <div><h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Gameplay intelligence</h3><div className="space-y-2">{plan.gameplay.map((feature) => <div key={feature.id} className="rounded-lg border border-white/10 p-3"><div className="text-xs font-semibold text-white">{feature.name}</div><p className="mt-1 text-xs text-slate-400">{feature.purpose}</p><p className="mt-1 text-[11px] text-violet-200">{feature.npcBehaviour}</p></div>)}</div></div>

            <div><h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Compiled runtime · gameplay & reusable asset slots</h3><div className="grid grid-cols-2 gap-2 sm:grid-cols-4"><div className="rounded-lg border border-white/10 p-3"><div className="text-lg font-bold text-white">{plan.runtime?.quests.reduce((total, quest) => total + quest.objectives.length, 0) ?? 0}</div><div className="text-[11px] text-slate-400">Quest objectives</div></div><div className="rounded-lg border border-white/10 p-3"><div className="text-lg font-bold text-white">{plan.runtime?.interactions.length ?? 0}</div><div className="text-[11px] text-slate-400">Interaction rules</div></div><div className="rounded-lg border border-white/10 p-3"><div className="text-lg font-bold text-white">{plan.runtime?.npcProfiles.length ?? 0}</div><div className="text-[11px] text-slate-400">NPC profiles</div></div><div className="rounded-lg border border-white/10 p-3"><div className="text-lg font-bold text-white">{plan.runtime?.assetSlots.length ?? 0}</div><div className="text-[11px] text-slate-400">Reusable asset slots</div></div></div><div className="mt-2 space-y-1">{plan.runtime?.assetSlots.map((slot) => <div key={slot.id} className="flex items-center justify-between rounded-md bg-white/[0.025] px-3 py-2 text-[11px]"><span className="text-slate-300">{slot.name}</span><span className="text-amber-200">{slot.state === 'bound' ? 'Imported · licence checked' : 'Awaiting imported GLB · licence unverified'}</span></div>)}</div><p className="mt-2 text-[11px] text-slate-500">Gameplay is compiled into Omini quest, interaction and NPC contracts. Asset slots become bound only after a compatible GLB/glTF import with valid provenance; briefs alone are not treated as finished 3D models.</p></div>
            <button disabled={prototypeBusy} onClick={generatePrototype} className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-400 px-4 py-3 text-sm font-bold text-slate-950 disabled:opacity-50">{prototypeBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}{prototypeBusy ? 'Generating playable 3D prototype…' : 'Generate playable 3D prototype'}</button>
            <p className="text-[11px] text-slate-500">Creates a scene blueprint using Omini’s existing AI Game Director. Test it in the viewport and export it with the existing project tools.</p>
          </>}
        </div>
      </div>
    </section>
  </div>;
}
