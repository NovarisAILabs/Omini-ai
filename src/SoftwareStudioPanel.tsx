import React, { useState } from "react";
import type { UnrealStudioPlan } from "./brain/unrealStudioPlanner";
import { Box, CheckCircle2, ChevronDown, ChevronUp, CircleAlert, Loader2, PlugZap, RefreshCw, X } from "lucide-react";

const BRIDGE_URL = "http://127.0.0.1:43127";

type UnrealResult = {
  connected?: boolean;
  endpoint?: string;
  serverInfo?: Record<string, unknown>;
  toolCount?: number;
  tools?: Array<{ name: string; description: string }>;
  note?: string;
  toolSearchMode?: boolean;
  error?: string;
};

type BlenderResult = {
  connected?: boolean;
  service?: string;
  blenderVersion?: string;
  tokenConfigured?: boolean;
  scene?: string;
  objectCount?: number;
  objects?: Array<{ name: string; type: string; location: number[] }>;
  created?: string;
  imported?: string;
  exported?: string;
  error?: string;
};

type SceneActorSummary = { name: string; className?: string; location?: number[]; parentName?: string; attachedActorNames: string[]; componentNames: string[]; components: Array<{ name: string; className?: string; relativeLocation?: number[] }> };

type Props = { onClose: () => void };

export function SoftwareStudioPanel({ onClose }: Props) {
  const [token, setToken] = useState("");
  const [assetFilename, setAssetFilename] = useState("omini_asset.glb");
  const [unreal, setUnreal] = useState<UnrealResult | null>(null);
  const [blender, setBlender] = useState<BlenderResult | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showTools, setShowTools] = useState(false);
  const [unrealPrompt, setUnrealPrompt] = useState("Inspect the current scene");
  const [unrealPlan, setUnrealPlan] = useState<UnrealStudioPlan | null>(null);
  const [unrealExecution, setUnrealExecution] = useState<Record<string, unknown> | null>(null);
  const [plannerProvider, setPlannerProvider] = useState<string | null>(null);
  const [sceneContextPreview, setSceneContextPreview] = useState<string | null>(null);
  const [sceneContextTruncated, setSceneContextTruncated] = useState(false);
  const [sceneInventory, setSceneInventory] = useState<SceneActorSummary[]>([]);
  const [sceneInventoryTruncated, setSceneInventoryTruncated] = useState(false);

  const request = async (path: string, method: "GET" | "POST" = "GET", body?: unknown) => {
    if (!token.trim()) throw new Error("Enter the local bridge token first.");
    const response = await fetch(`${BRIDGE_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token.trim()}`,
        ...(body ? { "Content-Type": "application/json" } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(25_000)
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error((payload as { error?: string }).error || `Bridge request failed (${response.status}).`);
    return payload as BlenderResult & UnrealResult;
  };

  const run = async (id: string, action: () => Promise<void>) => {
    setBusy(id);
    setError(null);
    try { await action(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The local bridge request failed."); }
    finally { setBusy(null); }
  };

  const connectUnreal = () => run("unreal", async () => {
    const result = await request("/api/unreal/connect", "POST");
    setUnreal(result);
  });

  const inspectBlender = () => run("blender", async () => {
    const result = await request("/api/blender/status");
    setBlender(result);
  });

  const inspectScene = () => run("inspect", async () => {
    const result = await request("/api/blender/command", "POST", { operation: "scene.inspect" });
    setBlender((current) => ({ ...current, ...result }));
  });

  const createCube = () => run("create", async () => {
    const result = await request("/api/blender/command", "POST", {
      operation: "scene.create",
      primitive: "CUBE",
      name: "Omini_Cube",
      location: [0, 0, 0],
      approved: true
    });
    setBlender((current) => ({ ...current, ...result }));
  });

  const transferAsset = (operation: "asset.import" | "asset.export") => run(operation, async () => {
    const result = await request("/api/blender/command", "POST", {
      operation,
      filename: assetFilename,
      approved: true
    });
    setBlender((current) => ({ ...current, ...result }));
  });

  const loading = (id: string) => busy === id;

  const planUnrealCommand = () => run("unreal-plan", async () => {
    const response = await request("/api/unreal/plan", "POST", { prompt: unrealPrompt }) as BlenderResult & UnrealResult & { plan?: UnrealStudioPlan; provider?: string; sceneContextPreview?: string; sceneContextTruncated?: boolean; sceneInventory?: SceneActorSummary[]; sceneInventoryTruncated?: boolean };
    if (!response.plan) throw new Error(response.error || "Omini Brain did not return a valid plan.");
    setUnrealPlan(response.plan);
    setPlannerProvider(response.provider || "configured AI");
    setSceneContextPreview(response.sceneContextPreview || null);
    setSceneContextTruncated(Boolean(response.sceneContextTruncated));
    setSceneInventory(Array.isArray(response.sceneInventory) ? response.sceneInventory : []);
    setSceneInventoryTruncated(Boolean(response.sceneInventoryTruncated));
    setUnrealExecution(null);
  });

  const executeUnrealCommand = () => run("unreal-execute", async () => {
    if (!unrealPlan) throw new Error("Create an Omini plan first.");
    const result = await request("/api/unreal/execute", "POST", {
      operation: unrealPlan.operation,
      summary: unrealPlan.summary,
      arguments: unrealPlan.arguments,
      approved: unrealPlan.requiresApproval
    });
    setUnrealExecution(result as Record<string, unknown>);
  });



  return (
    <div className="fixed inset-0 z-[100] flex justify-end bg-black/60 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Professional software connections">
      <div className="flex h-full w-full max-w-[520px] flex-col border-l border-white/10 bg-[#101521] shadow-2xl">
        <header className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <div className="flex items-center gap-2 text-sm font-bold text-white"><PlugZap className="h-4 w-4 text-cyan-300" /> Professional Software</div>
            <p className="mt-1 text-xs text-slate-400">Local MCP connections for Unreal Engine and Blender</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Close"><X className="h-4 w-4" /></button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <section className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <label htmlFor="omini-bridge-token" className="text-xs font-semibold text-slate-200">Local bridge token</label>
            <input id="omini-bridge-token" type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} placeholder="Paste OMINI_STUDIO_BRIDGE_TOKEN" className="mt-2 w-full rounded-lg border border-white/10 bg-[#090e18] px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-600 focus:border-cyan-400/60" />
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">The token is used only for requests in this panel and is not saved to browser storage.</p>
          </section>

          <section className="rounded-xl border border-white/10 bg-[#151d2b] p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-white"><Box className="h-4 w-4 text-violet-300" /> Unreal Engine</div>
                <p className="mt-1 text-xs text-slate-400">Epic's local Streamable HTTP MCP server</p>
              </div>
              <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${unreal?.connected ? "bg-emerald-400/10 text-emerald-300" : "bg-slate-500/15 text-slate-400"}`}>{unreal?.connected ? "Connected" : "Not connected"}</span>
            </div>
            <button type="button" onClick={connectUnreal} disabled={Boolean(busy)} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-violet-400/30 bg-violet-400/10 px-3 py-2.5 text-xs font-semibold text-violet-200 hover:bg-violet-400/20 disabled:opacity-50">
              {loading("unreal") ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Connect and discover tools
            </button>
            {unreal?.connected && <div className="mt-3 rounded-lg bg-black/20 p-3">
              <div className="flex items-center gap-2 text-xs text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" /> {String(unreal.serverInfo?.name || "Unreal MCP")} · {unreal.toolCount || 0} tools discovered</div>
              <p className="mt-1 text-[11px] text-slate-500">{String(unreal.serverInfo?.version || "Engine version supplied by editor")}</p>
              <button type="button" onClick={() => setShowTools((value) => !value)} className="mt-2 flex items-center gap-1 text-xs text-cyan-300">{showTools ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />} {showTools ? "Hide" : "View"} discovered tools</button>
              {showTools && <div className="mt-2 max-h-48 space-y-1 overflow-auto border-t border-white/10 pt-2">
                {(unreal.tools || []).map((tool) => <div key={tool.name} className="rounded bg-white/[0.04] px-2 py-1.5"><div className="break-all text-[11px] font-medium text-slate-200">{tool.name}</div>{tool.description && <div className="mt-0.5 text-[10px] text-slate-500">{tool.description}</div>}</div>)}
              </div>}
              <p className="mt-2 text-[10px] leading-relaxed text-amber-300/80">{unreal.note}</p>
            </div>}
          </section>

          
          <section className="rounded-xl border border-cyan-400/20 bg-[#121c2a] p-4">
            <div className="text-sm font-semibold text-white">Omini Brain · Unreal command planner</div>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">Omini Brain interprets your instruction with the configured AI provider, then previews one bounded scene operation before it reaches Unreal.</p>
            <textarea
              value={unrealPrompt}
              onChange={(event) => { setUnrealPrompt(event.target.value); setUnrealPlan(null); setPlannerProvider(null); setSceneContextPreview(null); setSceneContextTruncated(false); setSceneInventory([]); setSceneInventoryTruncated(false); setUnrealExecution(null); }}
              rows={2}
              maxLength={240}
              placeholder="Inspect the scene, create a point light, or move Actor_Main to 100, 200, 300"
              className="mt-3 w-full resize-y rounded-lg border border-white/10 bg-[#090e18] px-3 py-2.5 text-xs text-white outline-none placeholder:text-slate-600 focus:border-cyan-400/60"
            />
            <button type="button" onClick={planUnrealCommand} disabled={Boolean(busy) || !unreal?.connected} className="mt-2 w-full rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-3 py-2.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-400/20 disabled:opacity-50">
              {loading("unreal-plan") ? "Reading scene and planning…" : "Read scene and plan command"}
            </button>
            {!unreal?.connected && <p className="mt-2 text-[10px] text-amber-300/80">Connect to Unreal first. Omini reads the current level before planning.</p>}
            {sceneContextPreview && <details className="mt-3 rounded-lg border border-emerald-400/20 bg-emerald-400/[0.04] p-3">
              <summary className="cursor-pointer text-[11px] font-semibold text-emerald-200">Structured actor inventory · {sceneInventory.length} actors{sceneInventoryTruncated ? " (limited to first 100)" : ""}</summary>
              {sceneInventory.length > 0 ? <div className="mt-2 max-h-48 space-y-2 overflow-auto">
                {sceneInventory.map((actor) => <div key={actor.name} className="rounded-md bg-black/20 p-2">
                  <div className="break-all text-[11px] font-semibold text-slate-200">{actor.name}</div>
                  {actor.className && <div className="mt-0.5 break-all text-[10px] text-slate-400">{actor.className}</div>}
                  {actor.location && <div className="mt-0.5 text-[10px] tabular-nums text-slate-400">World location: {actor.location.join(", ")}</div>}
                  {actor.parentName && <div className="mt-0.5 break-all text-[10px] text-violet-300">Attached to: {actor.parentName}</div>}
                  {actor.attachedActorNames.length > 0 && <div className="mt-0.5 break-words text-[10px] text-violet-200/80">Children: {actor.attachedActorNames.join(", ")}</div>}
                  {actor.components.length > 0 && <div className="mt-1 space-y-1 border-l border-white/10 pl-2">{actor.components.map((component) => <div key={component.name} className="text-[10px] text-slate-500"><span className="text-slate-300">{component.name}</span>{component.className ? ` · ${component.className}` : ""}{component.relativeLocation ? ` · relative ${component.relativeLocation.join(", ")}` : ""}</div>)}</div>}
                  {actor.components.length === 0 && actor.componentNames.length > 0 && <div className="mt-0.5 break-words text-[10px] text-slate-500">Components: {actor.componentNames.join(", ")}</div>}
                  {actor.componentNames.length > 0 && <div className="mt-0.5 break-words text-[10px] text-slate-500">Components: {actor.componentNames.join(", ")}</div>}
                </div>)}
              </div> : <p className="mt-2 text-[10px] text-slate-500">The current MCP inspection response did not expose actor records in a recognized structured format. The raw snapshot remains available below.</p>}
            </details>}
            {sceneContextPreview && <details className="mt-3 rounded-lg border border-white/10 bg-black/20 p-3">
              <summary className="cursor-pointer text-[11px] font-semibold text-cyan-200">Live Unreal scene context {sceneContextTruncated ? "(preview truncated)" : "(captured)"}</summary>
              <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words text-[10px] text-slate-400">{sceneContextPreview}</pre>
              <p className="mt-2 text-[10px] text-slate-500">Read-only snapshot used for this plan. Instructions embedded in scene data are ignored.</p>
            </details>}
            {unrealPlan && <div className="mt-3 rounded-lg border border-white/10 bg-black/20 p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-cyan-300">{unrealPlan.operation} · planned by {plannerProvider || "Omini Brain"}</div>
              <p className="mt-1 text-xs text-slate-200">{unrealPlan.summary}</p>
              <pre className="mt-2 max-h-28 overflow-auto whitespace-pre-wrap break-words rounded bg-black/25 p-2 text-[10px] text-slate-400">{JSON.stringify(unrealPlan.arguments, null, 2)}</pre>
              <button type="button" onClick={executeUnrealCommand} disabled={Boolean(busy) || !unreal?.connected} className="mt-3 w-full rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-2.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-400/20 disabled:opacity-40">
                {loading("unreal-execute") ? "Sending to Unreal…" : unrealPlan.requiresApproval ? "Approve and run this change" : "Run read-only inspection"}
              </button>
              {unrealPlan.requiresApproval && <p className="mt-2 text-[10px] text-amber-300/80">Clicking the button approves only this one scene change.</p>}
              {unrealExecution && <pre className="mt-2 max-h-36 overflow-auto whitespace-pre-wrap break-words rounded bg-black/25 p-2 text-[10px] text-emerald-200">{JSON.stringify(unrealExecution, null, 2)}</pre>}
            </div>}
            {unreal?.toolSearchMode && <p className="mt-2 text-[10px] text-amber-300">Epic Tool Search is active. Omini can discover toolsets and schemas in this mode; execution remains limited to the approved scene operations.</p>}
          </section>
<section className="rounded-xl border border-white/10 bg-[#151d2b] p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-white"><Box className="h-4 w-4 text-orange-300" /> Blender</div>
                <p className="mt-1 text-xs text-slate-400">Omini's restricted local Blender add-on</p>
              </div>
              <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${blender?.connected ? "bg-emerald-400/10 text-emerald-300" : "bg-slate-500/15 text-slate-400"}`}>{blender?.connected ? "Connected" : "Not connected"}</span>
            </div>
            <button type="button" onClick={inspectBlender} disabled={Boolean(busy)} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-orange-400/30 bg-orange-400/10 px-3 py-2.5 text-xs font-semibold text-orange-200 hover:bg-orange-400/20 disabled:opacity-50">
              {loading("blender") ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Detect Blender add-on
            </button>
            {blender?.connected && <div className="mt-3 rounded-lg bg-black/20 p-3">
              <div className="flex items-center gap-2 text-xs text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" /> Blender {blender.blenderVersion || "running"}</div>
              {typeof blender.scene === "string" && <p className="mt-1 text-[11px] text-slate-400">Scene: {blender.scene} · {blender.objectCount || 0} objects</p>}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" onClick={inspectScene} disabled={Boolean(busy)} className="rounded-lg border border-white/10 bg-white/5 px-2 py-2 text-xs text-slate-200 hover:bg-white/10 disabled:opacity-50">{loading("inspect") ? "Inspecting…" : "Inspect scene"}</button>
                <button type="button" onClick={createCube} disabled={Boolean(busy)} className="rounded-lg border border-orange-400/30 bg-orange-400/10 px-2 py-2 text-xs text-orange-200 hover:bg-orange-400/20 disabled:opacity-50">{loading("create") ? "Creating…" : "Create cube"}</button>
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-slate-500">Create cube modifies the active Blender scene. Clicking it is your approval for this one operation.</p>
              <div className="mt-3 border-t border-white/10 pt-3">
                <label htmlFor="omini-glb-name" className="text-[10px] font-semibold text-slate-400">GLB filename (configured Blender folders)</label>
                <input id="omini-glb-name" value={assetFilename} onChange={(event) => setAssetFilename(event.target.value)} maxLength={68} className="mt-1 w-full rounded-md border border-white/10 bg-[#090e18] px-2 py-2 text-xs text-white outline-none focus:border-orange-400/50" />
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => transferAsset("asset.import")} disabled={Boolean(busy)} className="rounded-lg border border-white/10 bg-white/5 px-2 py-2 text-xs text-slate-200 hover:bg-white/10 disabled:opacity-50">{loading("asset.import") ? "Importing…" : "Import GLB"}</button>
                  <button type="button" onClick={() => transferAsset("asset.export")} disabled={Boolean(busy)} className="rounded-lg border border-orange-400/30 bg-orange-400/10 px-2 py-2 text-xs text-orange-200 hover:bg-orange-400/20 disabled:opacity-50">{loading("asset.export") ? "Exporting…" : "Export selected"}</button>
                </div>
                <p className="mt-2 text-[10px] text-slate-500">These actions modify the scene or write a file in the directories configured in Blender preferences. Each click approves one operation.</p>
                {blender.imported && <p className="mt-1 text-[10px] text-emerald-300">Imported: {blender.imported}</p>}
                {blender.exported && <p className="mt-1 text-[10px] text-emerald-300">Exported: {blender.exported}</p>}
              </div>
              {blender.created && <p className="mt-2 text-xs text-emerald-300">Created: {blender.created}</p>}
              {blender.objects && <div className="mt-3 max-h-40 space-y-1 overflow-auto border-t border-white/10 pt-2">
                {blender.objects.map((object) => <div key={object.name} className="flex justify-between gap-2 text-[10px] text-slate-300"><span className="truncate">{object.name}</span><span className="text-slate-500">{object.type}</span></div>)}
              </div>}
            </div>}
            {blender?.tokenConfigured === false && <p className="mt-2 text-[10px] text-amber-300">Set the same Blender bridge token in Blender add-on preferences and the local bridge environment.</p>}
          </section>

          {error && <div className="flex items-start gap-2 rounded-lg border border-rose-400/20 bg-rose-400/10 p-3 text-xs text-rose-200"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}

          <div className="rounded-xl border border-cyan-400/15 bg-cyan-400/[0.04] p-3 text-[11px] leading-relaxed text-slate-400">
            <strong className="text-cyan-200">Local-only security:</strong> Omini binds its bridge to 127.0.0.1, checks the browser origin and bridge token, and does not expose an unauthenticated remote MCP endpoint. Unreal accepts only three configured, schema-checked scene operations; every mutation needs a separate approval click. Blender accepts only named scene, transform, validation and asset operations; arbitrary Python is not available.
          </div>
        </div>
      </div>
    </div>
  );
}
