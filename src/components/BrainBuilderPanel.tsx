import React, { useEffect, useRef, useState } from 'react';
import { buildHtmlPreview } from '../brain/htmlPreview';
import { ArrowRight, CheckCircle2, Clipboard, Code2, Loader2, Sparkles, X } from 'lucide-react';

type BrainPlan = {
  appName: string; appType: string; summary: string; features: string[];
  architecture: string[]; acceptanceCriteria: string[];
  specialists: { role: string; responsibility: string }[];
};
type BrainFile = { path: string; language: string; content: string; purpose: string };
type BrainResult = {
  plan: BrainPlan; files: BrainFile[]; setup: string[]; runCommand: string;
  specialistReports?: { role: string; decisions: string[]; implementationNotes: string[]; risks: string[]; source?: string; sourcePath?: string; profileLoaded?: boolean }[];
  taskGraph?: { id: string; role: string; status: 'pending' | 'running' | 'succeeded' | 'failed' | 'skipped'; error?: string }[];
  workshopWarnings?: { role: string; status: 'failed' | 'skipped'; reason: string }[];
  review: { score: number; strengths: string[]; issues: string[]; verification: string[]; readyForPreview: boolean };
  providers: string[]; executionNote: string;
  staticValidation?: { passed: boolean; checks: string[]; issues: string[] };
  agentCatalog?: { count: number; divisions: string[]; sources?: { agencyAgents: number; skillsClaudeCode: number } };
};
type Props = { onClose: () => void };
type SavedWorkspace = { id: string; savedAt: string; name: string; result: BrainResult };
type AgencyAgent = { id: string; name: string; division: string; responsibility: string; source: 'agency-agents' | 'skills-claude-code' };
type AgencyDirectory = { agents: AgencyAgent[]; total: number; page: number; pageSize: number; pages: number; divisions: string[] };
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createProjectZip(files: BrainFile[]): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let localOffset = 0;
  for (const file of files) {
    const name = encoder.encode(file.path);
    const data = encoder.encode(file.content);
    const checksum = crc32(data);
    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, name.length, true);
    lv.setUint16(28, 0, true);
    local.set(name, 30);
    localParts.push(local, data);

    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, localOffset, true);
    central.set(name, 46);
    centralParts.push(central);
    localOffset += local.length + data.length;
  }
  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, localOffset, true);
  ev.setUint16(20, 0, true);
  const chunks = [...localParts, ...centralParts, end];
  const blobParts: BlobPart[] = chunks.map((part) => {
    const copy = new Uint8Array(part.byteLength);
    copy.set(part);
    return copy.buffer;
  });
  return new Blob(blobParts, { type: 'application/zip' });
}


export function BrainBuilderPanel({ onClose }: Props) {
  const [prompt, setPrompt] = useState('');
  const [target, setTarget] = useState('web-app');
  const [busy, setBusy] = useState(false);
  const [validationBusy, setValidationBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<BrainResult | null>(null);
  const [selectedFile, setSelectedFile] = useState(0);
  const [copied, setCopied] = useState('');
  const [workspaceSaved, setWorkspaceSaved] = useState(false);
  const [workspaceMessage, setWorkspaceMessage] = useState('');
  const [agentSearch, setAgentSearch] = useState('');
  const [agentDivision, setAgentDivision] = useState('');
  const [agentPage, setAgentPage] = useState(1);
  const [agentDirectory, setAgentDirectory] = useState<AgencyDirectory>({ agents: [], total: 0, page: 1, pageSize: 8, pages: 1, divisions: [] });
  const [agentDirectoryBusy, setAgentDirectoryBusy] = useState(false);
  const [selectedAgentIds, setSelectedAgentIds] = useState<string[]>([]);
  const [savedWorkspaces, setSavedWorkspaces] = useState<SavedWorkspace[]>(() => {
    try {
      const raw = localStorage.getItem('omini-ai-brain-workspaces-v2');
      if (raw) { const parsed = JSON.parse(raw); return Array.isArray(parsed) ? parsed.filter((item) => item?.id && item?.result?.files && item?.result?.plan).slice(0, 10) : []; }
      const legacy = localStorage.getItem('omini-ai-brain-workspace-v1');
      if (legacy) { const parsed = JSON.parse(legacy); return parsed?.result?.files ? [{ id: 'legacy-' + (parsed.savedAt || 'saved'), savedAt: parsed.savedAt || new Date().toISOString(), name: parsed.result.plan.appName || 'Saved project', result: parsed.result }] : []; }
    } catch { /* Ignore invalid browser-local workspace data. */ }
    return [];
  });
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState('');
  const [activePane, setActivePane] = useState<'code' | 'preview'>('code');
  const [editingFile, setEditingFile] = useState(false);
  const previewFrameRef = useRef<HTMLIFrameElement>(null);
  const buildAbortRef = useRef<AbortController | null>(null);
  const [previewDiagnostics, setPreviewDiagnostics] = useState<string[]>([]);
  useEffect(() => {
    const receivePreviewDiagnostic = (event: MessageEvent) => {
      if (event.source !== previewFrameRef.current?.contentWindow) return;
      if (!event.data || event.data.type !== 'omini-preview-diagnostic' || typeof event.data.message !== 'string') return;
      setPreviewDiagnostics((current) => [...current, event.data.message].slice(-8));
    };
    window.addEventListener('message', receivePreviewDiagnostic);
    return () => {
      window.removeEventListener('message', receivePreviewDiagnostic);
      buildAbortRef.current?.abort(new Error('AI Brain panel closed.'));
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ search: agentSearch, division: agentDivision, page: String(agentPage), pageSize: '8' });
    setAgentDirectoryBusy(true);
    fetch('/api/brain/agents?' + params.toString(), { signal: controller.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load the agency directory.');
        setAgentDirectory(data as AgencyDirectory);
      })
      .catch((error) => {
        if (!(error instanceof Error && error.name === 'AbortError')) setWorkspaceMessage(error instanceof Error ? error.message : 'Could not load the agency directory.');
      })
      .finally(() => { if (!controller.signal.aborted) setAgentDirectoryBusy(false); });
    return () => controller.abort();
  }, [agentSearch, agentDivision, agentPage]);

  const build = async (event: React.FormEvent) => {
    event.preventDefault();
    if (prompt.trim().length < 12) { setError('Describe the app in a little more detail (at least 12 characters).'); return; }
    const controller = new AbortController();
    buildAbortRef.current = controller;
    setBusy(true); setError(''); setResult(null);
    try {
      const response = await fetch('/api/brain/build-app', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt.trim(), target, agentIds: selectedAgentIds }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'The AI Brain could not complete this build.');
      setResult(data as BrainResult);
      setSelectedFile(0);
      setActivePane('code');
      setEditingFile(false);
      setWorkspaceSaved(false);
      setWorkspaceMessage('Build complete. Save this project to keep a local copy on this device.');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') setWorkspaceMessage('Build cancelled. Running specialist work was asked to stop.');
      else setError(err instanceof Error ? err.message : 'Build request failed.');
    } finally {
      if (buildAbortRef.current === controller) buildAbortRef.current = null;
      setBusy(false);
    }
  };

  const validateProject = async () => {
    if (!result) return;
    setValidationBusy(true);
    setError('');
    try {
      const response = await fetch('/api/brain/validate-project', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: result.files }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Source validation failed.');
      setResult((current) => current ? { ...current, staticValidation: data.staticValidation } : current);
      setWorkspaceSaved(false);
      setWorkspaceMessage(data.staticValidation.passed
        ? 'Edited source passed all available static checks. A real compiler build has not been run.'
        : 'Static checks found issues. Review the findings below before exporting.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Source validation failed.');
    } finally {
      setValidationBusy(false);
    }
  };

  const saveWorkspace = () => {
    if (!result) return;
    try {
      const savedAt = new Date().toISOString();
      const existing = savedWorkspaces.filter((item) => item.name !== result.plan.appName);
      const entry: SavedWorkspace = { id: globalThis.crypto?.randomUUID?.() || String(Date.now()), savedAt, name: result.plan.appName || 'Untitled project', result };
      const next = [entry, ...existing].slice(0, 10);
      localStorage.setItem('omini-ai-brain-workspaces-v2', JSON.stringify(next));
      setSavedWorkspaces(next);
      setSelectedWorkspaceId(entry.id);
      setWorkspaceSaved(true);
      setWorkspaceMessage('Project saved locally. Your 10 most recent projects are kept in this browser.');
    } catch {
      setWorkspaceMessage('Could not save locally. Download the project ZIP instead.');
    }
  };

  const restoreWorkspace = () => {
    const selected = savedWorkspaces.find((item) => item.id === selectedWorkspaceId) || savedWorkspaces[0];
    if (!selected) { setWorkspaceMessage('No locally saved projects were found in this browser.'); return; }
    setResult(selected.result);
    setSelectedFile(0);
    setActivePane('code');
    setEditingFile(false);
    setWorkspaceSaved(true);
    setWorkspaceMessage('Restored ' + selected.name + ' from this browser.');
  };

  const deleteWorkspace = () => {
    const next = savedWorkspaces.filter((item) => item.id !== selectedWorkspaceId);
    try {
      localStorage.setItem('omini-ai-brain-workspaces-v2', JSON.stringify(next));
      setSavedWorkspaces(next);
      setSelectedWorkspaceId(next[0]?.id || '');
      setWorkspaceSaved(false);
      setWorkspaceMessage('Saved project removed from this browser.');
    } catch {
      setWorkspaceMessage('Could not update the local project list.');
    }
  };

  const downloadFile = (file: BrainFile) => {
    const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = file.path.split('/').pop() || 'source.txt';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
    } catch { setError('Clipboard access was blocked by this browser.'); }
  };

  const updateSelectedFileContent = (content: string) => {
    setResult((current) => {
      if (!current) return current;
      return {
        ...current,
        files: current.files.map((file, index) => index === selectedFile ? { ...file, content } : file),
      };
    });
    setWorkspaceSaved(false);
    setResult((current) => current ? {
      ...current,
      staticValidation: {
        passed: false,
        checks: current.staticValidation?.checks || [],
        issues: ['Source was edited after the last validation. Run Validate source to refresh these results.'],
      },
    } : current);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm">
      <section className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-cyan-400/20 bg-[#101521] text-slate-100 shadow-2xl">
        <header className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-gradient-to-br from-violet-500 to-cyan-400 p-2"><Sparkles className="h-5 w-5 text-white" /></div>
            <div><h2 className="text-sm font-bold tracking-wide">OMINI AI BRAIN</h2><p className="text-xs text-slate-400">Autonomous application planning · building · review</p></div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close AI Brain" className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"><X className="h-5 w-5" /></button>
        </header>
        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-4 lg:grid-cols-[340px_minmax(0,1fr)]">
          <form onSubmit={build} className="flex flex-col gap-3">
            <label className="text-xs font-semibold text-slate-300" htmlFor="brain-prompt">What should Omini build?</label>
            <textarea id="brain-prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={8} maxLength={4000} placeholder="Describe the complete app, who it serves, its main screens, and what users should be able to do..." className="w-full resize-y rounded-xl border border-white/10 bg-[#1a2231] p-3 text-sm leading-relaxed text-white outline-none focus:border-cyan-400/60" />
            <label className="text-xs font-semibold text-slate-300" htmlFor="brain-target">Application type</label>
            <select id="brain-target" value={target} onChange={(e) => setTarget(e.target.value)} className="rounded-lg border border-white/10 bg-[#1a2231] px-3 py-2.5 text-sm text-white">
              <option value="web-app">Web application</option><option value="mobile-web">Mobile-first web app</option><option value="dashboard">Dashboard</option><option value="api">Backend API</option><option value="game">Game</option><option value="general">Choose for me</option>
            </select>
            <div className="flex gap-2">
              <button disabled={busy} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-3 text-sm font-bold text-white disabled:opacity-60">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {busy ? 'BRAIN IS BUILDING…' : 'BUILD APPLICATION'}
              </button>
              {busy && <button type="button" onClick={() => buildAbortRef.current?.abort(new Error('Build cancelled by the user.'))} className="rounded-xl border border-rose-400/30 px-3 py-3 text-sm font-semibold text-rose-200 hover:bg-rose-400/10">Cancel</button>}
            </div>
            <div className="rounded-xl border border-white/8 bg-white/[0.03] p-3 text-xs leading-relaxed text-slate-400">
              <p className="mb-1 font-semibold text-slate-200">How the brain works</p>
              <p>Product planner → specialist implementation team → independent QA and security review.</p>
              <p className="mt-2 text-cyan-200">Choose up to 5 specialists, or leave the selection empty for automatic matching.</p>
            </div>
            <details className="rounded-xl border border-cyan-400/15 bg-white/[0.025] p-3">
              <summary className="cursor-pointer text-xs font-semibold text-cyan-200">Explore agency directory · {agentDirectory.total || '…'} profiles · {selectedAgentIds.length} selected</summary>
              <div className="mt-3 grid gap-2">
                <input value={agentSearch} onChange={(event) => { setAgentSearch(event.target.value); setAgentPage(1); }} placeholder="Search roles or skills…" className="w-full rounded-lg border border-white/10 bg-[#1a2231] px-3 py-2 text-xs text-white outline-none focus:border-cyan-400/60" />
                <select value={agentDivision} onChange={(event) => { setAgentDivision(event.target.value); setAgentPage(1); }} className="w-full rounded-lg border border-white/10 bg-[#1a2231] px-3 py-2 text-xs text-white">
                  <option value="">All divisions</option>
                  {agentDirectory.divisions.map((division) => <option key={division} value={division}>{division}</option>)}
                </select>
                <div className="flex items-center justify-between text-[10px] text-slate-500">
                  <span>{agentDirectoryBusy ? 'Loading profiles…' : agentDirectory.total + ' matching profiles'}</span>
                  <span>Page {agentDirectory.page} / {agentDirectory.pages}</span>
                </div>
                <div className="grid gap-1.5">
                  {agentDirectory.agents.map((agent) => {
                    const selected = selectedAgentIds.includes(agent.id);
                    return <button key={agent.id} type="button" onClick={() => setSelectedAgentIds((current) => selected ? current.filter((id) => id !== agent.id) : current.length < 5 ? [...current, agent.id] : current)} className={`rounded-lg border px-2.5 py-2 text-left ${selected ? 'border-cyan-300/50 bg-cyan-300/10' : 'border-white/10 bg-black/20'}`}>
                      <span className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-200"><span>{agent.name}</span><span className={selected ? 'text-cyan-200' : 'text-slate-500'}>{selected ? 'Selected' : '＋ Select'}</span></span>
                      <span className="mt-1 block text-[9px] text-slate-500">{agent.division} · {agent.source === 'skills-claude-code' ? 'Skills Hub' : 'Agency'} · {agent.responsibility}</span>
                    </button>;
                  })}
                  {!agentDirectoryBusy && agentDirectory.agents.length === 0 && <p className="py-3 text-center text-[10px] text-slate-500">No matching profiles.</p>}
                </div>
                <div className="flex items-center justify-between">
                  <button type="button" disabled={agentDirectory.page <= 1 || agentDirectoryBusy} onClick={() => setAgentPage((page) => Math.max(1, page - 1))} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] text-slate-300 disabled:opacity-40">Previous</button>
                  <button type="button" disabled={agentDirectory.page >= agentDirectory.pages || agentDirectoryBusy} onClick={() => setAgentPage((page) => Math.min(agentDirectory.pages, page + 1))} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] text-slate-300 disabled:opacity-40">Next</button>
                </div>
                {selectedAgentIds.length > 0 && <button type="button" onClick={() => setSelectedAgentIds([])} className="text-left text-[10px] text-rose-300">Clear selected specialists</button>}
              </div>
            </details>
            {error && <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</p>}
          </form>
          <div className="min-h-[300px] overflow-hidden rounded-xl border border-white/10 bg-[#0b1019]">
            {!result && !busy && <div className="flex h-full min-h-[300px] flex-col items-center justify-center gap-3 p-8 text-center"><Code2 className="h-10 w-10 text-cyan-400/70" /><p className="text-sm font-semibold text-slate-200">Your project workspace is ready</p><p className="max-w-sm text-xs leading-relaxed text-slate-500">Describe an application and the brain will return an architecture plan, starter source files, setup steps, and an honest QA review.</p></div>}
            {busy && <div className="flex min-h-[300px] flex-col items-center justify-center gap-3"><Loader2 className="h-8 w-8 animate-spin text-cyan-400" /><p className="text-sm text-slate-300">Coordinating specialist agents…</p><p className="text-xs text-slate-500">Planning · implementation · independent review</p></div>}
            {result && <div className="flex h-full min-h-0 flex-col">
              <div className="border-b border-white/10 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-lg font-bold">{result.plan.appName}</h3><p className="text-xs text-slate-400">{result.plan.appType}</p></div><span className="rounded-full border border-cyan-400/25 bg-cyan-400/10 px-3 py-1 text-xs text-cyan-200">QA score {result.review.score}/100</span></div>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">{result.plan.summary}</p>
                <p className="mt-2 text-[10px] text-cyan-300/80">Specialist directory: {result.agentCatalog?.count ?? '—'} profiles across {result.agentCatalog?.divisions.length ?? '—'} divisions · {result.agentCatalog?.sources?.agencyAgents ?? '—'} Agency + {result.agentCatalog?.sources?.skillsClaudeCode ?? '—'} Skills Hub · {result.plan.specialists.length} selected</p>
                <div className="mt-3 flex flex-wrap gap-1.5">{result.plan.specialists.map((agent) => <span key={agent.role} title={agent.responsibility} className="rounded-md bg-white/5 px-2 py-1 text-[10px] text-slate-300">{agent.role}</span>)}</div>
                {result.taskGraph && <details className="mt-3 rounded-lg border border-white/10 bg-white/[0.03] p-3">
                  <summary className="cursor-pointer text-xs font-semibold text-cyan-200">Workshop task graph ({result.taskGraph.filter((task) => task.status === 'succeeded').length}/{result.taskGraph.length} completed)</summary>
                  <div className="mt-2 grid gap-1 sm:grid-cols-2">{result.taskGraph.map((task) => <div key={task.id} className="flex items-center justify-between gap-2 rounded-md bg-black/20 px-2 py-1.5 text-[10px]"><span className="truncate text-slate-300">{task.role}</span><span className={task.status === 'succeeded' ? 'text-emerald-300' : task.status === 'failed' ? 'text-rose-300' : 'text-amber-200'}>{task.status}</span></div>)}</div>
                </details>}
                {result.workshopWarnings && result.workshopWarnings.length > 0 && <div role="status" className="mt-3 rounded-lg border border-amber-400/20 bg-amber-400/5 p-3">
                  <p className="text-xs font-semibold text-amber-200">Partial specialist completion · {result.workshopWarnings.length} issue(s)</p>
                  <ul className="mt-2 grid gap-1 text-[10px] text-amber-100/80">{result.workshopWarnings.map((warning) => <li key={warning.role}><strong>{warning.role}</strong> · {warning.status}: {warning.reason}</li>)}</ul>
                  <p className="mt-2 text-[10px] text-slate-400">The build continued using successful specialist reports. Review these gaps before relying on the generated project.</p>
                </div>}
                {result.specialistReports && <details className="mt-3 rounded-lg border border-white/10 bg-white/[0.03] p-3">
                  <summary className="cursor-pointer text-xs font-semibold text-cyan-200">Specialist reports ({result.specialistReports.length} agents completed)</summary>
                  <div className="mt-3 grid gap-3 md:grid-cols-2">{result.specialistReports.map((report) => <div key={report.role} className="rounded-lg bg-black/20 p-3">
                    <p className="mb-1 text-xs font-semibold text-slate-200">{report.role}</p><p className="mb-2 text-[9px] text-slate-500">{report.profileLoaded ? 'Agency profile loaded' : report.source === 'skills-claude-code' ? 'Metadata-only profile · prompt text not imported' : 'Role metadata fallback'}{report.sourcePath ? ' · ' + report.sourcePath : ''}</p>
                    <ul className="list-disc space-y-1 pl-4 text-[10px] text-slate-400">{report.decisions.map((item, i) => <li key={i}>{item}</li>)}</ul>
                    {report.risks.length > 0 && <p className="mt-2 text-[10px] text-amber-300">Risks: {report.risks.join(' · ')}</p>}
                  </div>)}</div>
                </details>}
              </div>
              <div className="grid min-h-0 flex-1 lg:grid-cols-[210px_minmax(0,1fr)]">
                <nav className="border-b border-white/10 p-2 lg:border-b-0 lg:border-r">{result.files.map((file, index) => <button key={file.path} type="button" onClick={() => setSelectedFile(index)} className={`mb-1 w-full truncate rounded-lg px-3 py-2 text-left text-xs ${selectedFile === index ? 'bg-cyan-500/15 text-cyan-200' : 'text-slate-400 hover:bg-white/5'}`}>{file.path}</button>)}</nav>
                <div className="min-w-0 overflow-auto p-3">
                  {result.files[selectedFile] && <><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs font-semibold text-slate-200">{result.files[selectedFile].path}</p><p className="text-[10px] text-slate-500">{result.files[selectedFile].purpose}</p></div><div className="flex flex-wrap gap-1.5"><button type="button" onClick={() => setActivePane('code')} className={`rounded-md border px-2 py-1.5 text-[10px] ${activePane === 'code' ? 'border-cyan-400/30 text-cyan-200' : 'border-white/10 text-slate-400'}`}>Code</button><button type="button" onClick={validateProject} disabled={validationBusy} className="rounded-md border border-emerald-400/25 px-2 py-1.5 text-[10px] text-emerald-200 disabled:opacity-50">{validationBusy ? 'Checking…' : 'Validate source'}</button><button type="button" onClick={() => { setActivePane('code'); setEditingFile((current) => !current); }} className="rounded-md border border-violet-400/25 px-2 py-1.5 text-[10px] text-violet-200">{editingFile ? 'Done editing' : 'Edit source'}</button>{result.files.some((file) => /\.html?$/i.test(file.path)) && <button type="button" onClick={() => setActivePane('preview')} className={`rounded-md border px-2 py-1.5 text-[10px] ${activePane === 'preview' ? 'border-emerald-400/30 text-emerald-200' : 'border-white/10 text-slate-400'}`}>Preview HTML</button>}<button type="button" onClick={() => copy(result.files[selectedFile].content, result.files[selectedFile].path)} className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/10 px-2 py-1.5 text-[10px] text-slate-300"><Clipboard className="h-3 w-3" />{copied === result.files[selectedFile].path ? 'Copied' : 'Copy file'}</button><button type="button" onClick={() => downloadFile(result.files[selectedFile])} className="inline-flex shrink-0 items-center gap-1 rounded-md border border-cyan-400/20 px-2 py-1.5 text-[10px] text-cyan-200">Download file</button></div></div>{activePane === 'code' ? (editingFile ? <textarea aria-label={`Edit ${result.files[selectedFile].path}`} value={result.files[selectedFile].content} onChange={(event) => updateSelectedFileContent(event.target.value)} spellCheck={false} className="min-h-[42vh] w-full resize-y rounded-lg border border-violet-400/20 bg-black/35 p-3 font-mono text-[11px] leading-relaxed text-slate-200 outline-none focus:border-violet-400/50" /> : <pre className="max-h-[42vh] overflow-auto rounded-lg bg-black/35 p-3 text-[11px] leading-relaxed text-slate-300"><code>{result.files[selectedFile].content}</code></pre>) : /\.html?$/i.test(result.files[selectedFile].path) ? <div className="overflow-hidden rounded-lg border border-white/10 bg-white"><iframe ref={previewFrameRef} title={`Preview of ${result.files[selectedFile].path}`} sandbox="allow-scripts" referrerPolicy="no-referrer" onLoad={() => setPreviewDiagnostics([])} className="h-[48vh] min-h-[280px] w-full" srcDoc={buildHtmlPreview(result.files, result.files[selectedFile].path)} />{previewDiagnostics.length > 0 && <div role="status" className="mt-2 rounded-lg border border-amber-400/25 bg-amber-400/5 p-3 text-[10px] text-amber-100"><p className="mb-1 font-semibold">Preview runtime diagnostics</p><ul className="list-disc space-y-1 pl-4">{previewDiagnostics.map((message, index) => <li key={index}>{message}</li>)}</ul></div>}</div> : <p className="rounded-lg border border-amber-400/20 bg-amber-400/5 p-4 text-xs text-amber-100">Live preview is currently available for standalone HTML files. React/TypeScript projects still need a real isolated build step before they can be previewed.</p>}</>}
                </div>
              </div>
              <div className="border-t border-white/10 p-4">
                <div className="mb-2 flex items-center gap-2 text-xs font-semibold">{result.staticValidation?.passed ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <ArrowRight className="h-4 w-4 text-amber-400" />} Static source checks · {result.staticValidation?.passed ? "passed" : "review needed"}</div>{result.staticValidation && <div className="mb-3 rounded-lg border border-white/10 bg-white/[0.03] p-3"><ul className="space-y-1 text-[10px] text-slate-400">{result.staticValidation.checks.map((item, i) => <li key={i}>✓ {item}</li>)}</ul>{result.staticValidation.issues.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-4 text-[10px] text-amber-200">{result.staticValidation.issues.map((item, i) => <li key={i}>{item}</li>)}</ul>}</div>}<div className="mb-2 flex items-center gap-2 text-xs font-semibold">{result.review.readyForPreview ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <ArrowRight className="h-4 w-4 text-amber-400" />} Independent review</div>
                {result.review.issues.length > 0 && <ul className="mb-2 list-disc space-y-1 pl-5 text-[11px] text-amber-200">{result.review.issues.map((issue, i) => <li key={i}>{issue}</li>)}</ul>}
                <div className="flex flex-wrap items-center justify-between gap-2"><button type="button" onClick={saveWorkspace} className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/25 px-3 py-2 text-xs text-cyan-200">{workspaceSaved ? 'Save update' : 'Save workspace'}</button><select aria-label="Saved projects" value={selectedWorkspaceId} onChange={(event) => setSelectedWorkspaceId(event.target.value)} className="max-w-[180px] rounded-lg border border-white/10 bg-[#1a2231] px-2 py-2 text-xs text-slate-300"><option value="">Saved projects ({savedWorkspaces.length})</option>{savedWorkspaces.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><button type="button" onClick={restoreWorkspace} disabled={savedWorkspaces.length === 0} className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 disabled:opacity-40">Restore</button><button type="button" onClick={deleteWorkspace} disabled={!selectedWorkspaceId} className="inline-flex items-center gap-1 rounded-lg border border-rose-400/20 px-3 py-2 text-xs text-rose-200 disabled:opacity-40">Delete saved</button><button type="button" onClick={() => { const readme = "# " + result.plan.appName + "\n\n" + result.plan.summary + "\n\n## Setup\n" + result.setup.map((step) => "- " + step).join("\n") + "\n\nRun: " + result.runCommand + "\n"; const files = [...result.files, { path: "README.md", language: "markdown", purpose: "Project setup", content: readme }]; const url = URL.createObjectURL(createProjectZip(files)); const link = document.createElement("a"); link.href = url; link.download = result.plan.appName.toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".zip"; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 30000); }} className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/25 px-3 py-2 text-xs text-emerald-200">Download project ZIP</button><p className="text-[10px] text-slate-500">{result.executionNote}</p><button type="button" onClick={() => copy(result.files.map((f) => `// FILE: ${f.path}\n${f.content}`).join('\n\n'), 'all-files')} className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/25 px-3 py-2 text-xs text-cyan-200"><Clipboard className="h-3 w-3" />{copied === 'all-files' ? 'Copied all files' : 'Copy all source'}</button></div>
                {workspaceMessage && <p role="status" className="mt-2 text-[10px] text-cyan-200/80">{workspaceMessage}</p>}<p className="mt-2 text-[10px] text-slate-500">Run command: <code className="text-slate-300">{result.runCommand}</code> · Providers: {result.providers.join(' → ')}</p>
              </div>
            </div>}
          </div>
        </div>
      </section>
    </div>
  );
}
