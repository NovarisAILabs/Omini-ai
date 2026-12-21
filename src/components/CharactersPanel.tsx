import React, { useState } from 'react';
import { Loader2, MessageSquare, Send, X } from 'lucide-react';
import type { NpcAttitude, NpcProfile, WorldSpec } from '../lib/types';

interface CharactersPanelProps {
  world: WorldSpec;
  selectedNpcId: string | null;
  onSelectNpc: (id: string) => void;
  onUpdateNpc: (npc: NpcProfile, trustDelta: number) => void;
  onClose: () => void;
}

const ATTITUDE_STYLES: Record<NpcAttitude, string> = {
  hostile: 'text-red-300',
  wary: 'text-amber-300',
  neutral: 'text-slate-300',
  allied: 'text-emerald-300',
  devoted: 'text-[#F6CA72]',
};

export const CharactersPanel: React.FC<CharactersPanelProps> = ({
  world,
  selectedNpcId,
  onSelectNpc,
  onUpdateNpc,
  onClose,
}) => {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeNpc = world.npcs.find((n) => n.id === selectedNpcId) || world.npcs[0] || null;

  const sendMessage = async (text: string, choiceIntent?: string) => {
    if (!activeNpc || !text.trim() || loading) return;
    setLoading(true);
    setError(null);
    const trimmed = text.trim();
    setInput('');

    try {
      const res = await fetch('/api/agents/npc-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          worldTitle: world.title,
          worldSummary: world.summary,
          npc: {
            id: activeNpc.id,
            name: activeNpc.name,
            role: activeNpc.role,
            faction: activeNpc.faction,
            personality: activeNpc.personality,
            goal: activeNpc.goal,
            trust: activeNpc.trust,
            attitude: activeNpc.attitude,
            learnedTraits: activeNpc.learnedTraits,
            memorySummary: activeNpc.memorySummary,
            history: activeNpc.history.slice(-10).map((h) => ({ role: h.role, text: h.text })),
          },
          playerMessage: trimmed,
          choiceIntent,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not reach character AI.');
      }

      const now = Date.now();
      const updated: NpcProfile = {
        ...activeNpc,
        trust: data.trust,
        attitude: data.attitude,
        learnedTraits: data.learnedTraits,
        memorySummary: data.memorySummary,
        suggestedChoices: data.suggestedChoices?.length ? data.suggestedChoices : activeNpc.suggestedChoices,
        history: [
          ...activeNpc.history,
          { role: 'player', text: trimmed, timestamp: now },
          { role: 'npc', text: data.reply, timestamp: now + 1 },
        ],
      };
      onUpdateNpc(updated, Number(data.trustDelta) || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'NPC conversation failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-x-0 bottom-0 top-14 z-30 flex items-center justify-center bg-black/65 p-4 md:p-8">
      <div className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-white/10 bg-[#101318] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/8 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Adaptive Characters</h2>
            <p className="text-xs text-slate-400">
              AI NPCs remember your choices, shift faction trust, and adapt future dialogue.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Characters Panel"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:border-white/25 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid min-h-[480px] flex-1 grid-cols-1 overflow-hidden lg:grid-cols-12">
          {/* Roster */}
          <div className="space-y-3 overflow-y-auto border-b border-white/8 p-4 lg:col-span-4 lg:border-b-0 lg:border-r">
            {world.npcs.map((npc) => {
              const selected = npc.id === activeNpc?.id;
              const pct = Math.round(((npc.trust + 100) / 200) * 100);
              return (
                <button
                  key={npc.id}
                  type="button"
                  onClick={() => onSelectNpc(npc.id)}
                  className={`w-full rounded-lg border p-3.5 text-left transition-colors ${
                    selected
                      ? 'border-[#D99B38]/60 bg-[#171C24]'
                      : 'border-white/8 bg-[#12161D] hover:border-white/20'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display text-sm font-semibold text-white">{npc.name}</span>
                    <span className={`text-[11px] font-medium capitalize ${ATTITUDE_STYLES[npc.attitude]}`}>
                      {npc.attitude}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {npc.role} · {npc.faction}
                  </p>
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-[11px] text-slate-400">
                      <span>Trust</span>
                      <span className="font-mono tabular-nums text-slate-200">{npc.trust > 0 ? `+${npc.trust}` : npc.trust}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/8">
                      <div
                        className="h-full rounded-full bg-[#D99B38] transition-transform duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}

            <div className="border-t border-white/8 pt-4">
              <h3 className="mb-2 text-xs font-semibold text-slate-300">Active Objectives</h3>
              <div className="space-y-2">
                {world.quests.map((q) => (
                  <div key={q.id} className="rounded-lg border border-white/6 bg-[#0B0E14] p-3">
                    <p className="text-xs font-medium text-white">{q.title}</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{q.objective}</p>
                    <p className="mt-1.5 font-mono text-[11px] text-[#D99B38] tabular-nums">
                      Reward: {q.rewardCredits} CR
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Live Dialogue & Memory */}
          {activeNpc ? (
            <div className="flex flex-col overflow-hidden lg:col-span-8">
              <div className="border-b border-white/8 bg-[#13171F] px-5 py-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <span className="font-display text-base font-semibold text-white">{activeNpc.name}</span>
                    <span className="ml-2 text-xs text-slate-400">
                      {activeNpc.role} · {activeNpc.faction}
                    </span>
                  </div>
                  <span className="text-xs text-slate-400">
                    Learned: {activeNpc.learnedTraits.join(', ') || 'Still observing'}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  Memory: {activeNpc.memorySummary}
                </p>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-5">
                {activeNpc.history.map((msg, idx) => (
                  <div
                    key={`${idx}-${msg.timestamp}`}
                    className={`flex ${msg.role === 'player' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[82%] rounded-xl px-4 py-2.5 text-sm leading-relaxed ${
                        msg.role === 'player'
                          ? 'bg-[#D99B38] font-medium text-[#0B0D11]'
                          : 'border border-white/8 bg-[#161B23] text-slate-100'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                ))}
                {loading && (
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D99B38]" />
                    {activeNpc.name} is adapting response…
                  </div>
                )}
                {error && (
                  <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-200">
                    {error}
                  </div>
                )}
              </div>

              {/* Dynamic Suggested Player Choices */}
              <div className="space-y-2.5 border-t border-white/8 bg-[#0C0F14] p-4">
                <div className="flex flex-wrap gap-2">
                  {activeNpc.suggestedChoices.map((choice, idx) => (
                    <button
                      key={idx}
                      type="button"
                      disabled={loading}
                      onClick={() => sendMessage(choice.label, choice.intent)}
                      className="rounded-lg border border-white/12 bg-[#161B23] px-3 py-1.5 text-left text-xs text-slate-200 transition-colors hover:border-[#D99B38]/60 hover:text-white disabled:opacity-50"
                    >
                      {choice.label}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendMessage(input);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    maxLength={400}
                    placeholder={`Speak to ${activeNpc.name}…`}
                    className="flex-1 rounded-lg border border-white/10 bg-[#141820] px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-[#D99B38] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={loading || !input.trim()}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#D99B38] px-4 py-2 text-xs font-semibold text-[#0B0D11] hover:bg-[#E5AA4B] disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send
                  </button>
                </form>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center p-8 text-center lg:col-span-8">
              <MessageSquare className="h-8 w-8 text-slate-500" />
              <p className="mt-2 text-sm text-slate-400">No characters in this world yet.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
