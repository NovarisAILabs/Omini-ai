/**
 * Genre-neutral gameplay primitives. Deterministic and independent of render frames,
 * AI vendors, and any particular runtime.
 */
export type GameplayEventType = 'interact' | 'collect' | 'defeat' | 'discover' | 'enter-zone' | 'talk' | 'custom';
export interface GameplayEvent { id: string; type: GameplayEventType; targetId?: string; actorId?: string; amount?: number; tags?: string[]; timestamp: number; payload?: Record<string, unknown>; }
export interface ObjectiveDefinition { id: string; title: string; description?: string; event: GameplayEventType; targetId?: string; requiredCount?: number; requiredTags?: string[]; dependsOn?: string[]; }
export interface ObjectiveState { id: string; progress: number; requiredCount: number; status: 'locked' | 'active' | 'completed'; completedAt?: number; }
export interface QuestDefinition { id: string; title: string; objectives: ObjectiveDefinition[]; repeatable?: boolean; }
export interface QuestState { questId: string; status: 'locked' | 'active' | 'completed'; objectives: Record<string, ObjectiveState>; completedAt?: number; }
export interface GameplaySnapshot { quests: Record<string, QuestState>; processedEventIds: string[]; }

export function createGameplaySnapshot(definitions: QuestDefinition[]): GameplaySnapshot {
  const quests: Record<string, QuestState> = {};
  for (const quest of definitions) {
    if (!quest.id || quests[quest.id]) throw new Error('Duplicate or empty quest id: ' + quest.id);
    const ids = new Set<string>();
    for (const objective of quest.objectives) {
      if (!objective.id || ids.has(objective.id)) throw new Error('Duplicate or empty objective id in ' + quest.id);
      ids.add(objective.id);
      const required = objective.requiredCount ?? 1;
      if (!Number.isFinite(required) || required < 1) throw new Error('Invalid requiredCount for objective ' + objective.id);
      for (const dependency of objective.dependsOn ?? []) {
        if (dependency === objective.id || !quest.objectives.some(item => item.id === dependency)) throw new Error('Unknown or self dependency ' + dependency + ' in objective ' + objective.id);
      }
    }
    const objectives: Record<string, ObjectiveState> = {};
    for (const objective of quest.objectives) objectives[objective.id] = {
      id: objective.id, progress: 0, requiredCount: objective.requiredCount ?? 1,
      status: (objective.dependsOn ?? []).length ? 'locked' : 'active',
    };
    quests[quest.id] = { questId: quest.id, status: quest.objectives.length ? 'active' : 'completed', objectives, ...(quest.objectives.length ? {} : { completedAt: 0 }) };
  }
  return { quests, processedEventIds: [] };
}

function matches(objective: ObjectiveDefinition, event: GameplayEvent): boolean {
  if (objective.event !== event.type || (objective.targetId && objective.targetId !== event.targetId)) return false;
  const tags = new Set(event.tags ?? []);
  return (objective.requiredTags ?? []).every(tag => tags.has(tag));
}

export function applyGameplayEvent(definitions: QuestDefinition[], snapshot: GameplaySnapshot, event: GameplayEvent): GameplaySnapshot {
  if (!event.id || !Number.isFinite(event.timestamp)) throw new Error('Gameplay events require an id and finite timestamp.');
  if (snapshot.processedEventIds.includes(event.id)) return snapshot;
  const quests = { ...snapshot.quests };
  for (const definition of definitions) {
    const current = quests[definition.id];
    if (!current || current.status !== 'active') continue;
    const objectives = { ...current.objectives };
    let changed = false;
    for (const objective of definition.objectives) {
      const state = objectives[objective.id];
      if (!state || state.status !== 'active' || !matches(objective, event)) continue;
      const increment = Math.max(1, Math.floor(Number.isFinite(event.amount) ? event.amount! : 1));
      const progress = Math.min(state.requiredCount, state.progress + increment);
      objectives[objective.id] = { ...state, progress, status: progress >= state.requiredCount ? 'completed' : 'active', ...(progress >= state.requiredCount ? { completedAt: event.timestamp } : {}) };
      changed = true;
    }
    if (!changed) continue;
    for (const objective of definition.objectives) {
      const state = objectives[objective.id];
      if (state.status === 'locked' && (objective.dependsOn ?? []).every(id => objectives[id]?.status === 'completed')) objectives[objective.id] = { ...state, status: 'active' };
    }
    const complete = definition.objectives.every(objective => objectives[objective.id]?.status === 'completed');
    quests[definition.id] = { ...current, objectives, status: complete ? 'completed' : 'active', ...(complete ? { completedAt: event.timestamp } : {}) };
  }
  return { quests, processedEventIds: [...snapshot.processedEventIds, event.id].slice(-2048) };
}

export interface InteractionActor { id: string; tags?: string[]; faction?: string; }
export interface InteractionTarget { id: string; tags?: string[]; faction?: string; enabled?: boolean; }
export interface InteractionRule { id: string; priority?: number; actorTags?: string[]; targetTags?: string[]; allowedFactions?: string[]; maxDistance?: number; action: string; }
export interface InteractionContext { actor: InteractionActor; target: InteractionTarget; distance: number; }

export function resolveInteraction(rules: InteractionRule[], context: InteractionContext): { ruleId: string; action: string } | null {
  if (context.target.enabled === false || !Number.isFinite(context.distance) || context.distance < 0) return null;
  const actorTags = new Set(context.actor.tags ?? []);
  const targetTags = new Set(context.target.tags ?? []);
  const eligible = rules.filter(rule =>
    (rule.actorTags ?? []).every(tag => actorTags.has(tag)) &&
    (rule.targetTags ?? []).every(tag => targetTags.has(tag)) &&
    (!rule.allowedFactions || rule.allowedFactions.includes(context.actor.faction ?? '')) &&
    (rule.maxDistance === undefined || (Number.isFinite(rule.maxDistance) && context.distance <= rule.maxDistance))
  );
  eligible.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || a.id.localeCompare(b.id));
  const selected = eligible[0];
  return selected ? { ruleId: selected.id, action: selected.action } : null;
}

export type NpcIntent = 'idle' | 'patrol' | 'investigate' | 'follow' | 'interact' | 'flee';
export interface NpcPerception { visibleActorIds: string[]; heardEventIds: string[]; nearbyInteractableIds: string[]; healthRatio: number; }
export interface NpcMemory { eventId: string; summary: string; timestamp: number; }
export interface NpcDecision { npcId: string; intent: NpcIntent; targetId?: string; reason: string; decidedAt: number; }
export interface NpcDecisionProfile { npcId: string; updateIntervalMs?: number; memoryLimit?: number; lowHealthThreshold?: number; preferredActorId?: string; }
interface NpcRuntimeState { nextDecisionAt: number; memory: NpcMemory[]; decision: NpcDecision; }

/** Event/schedule-driven cognition. Call decideDue from a scheduler, never every render frame. */
export class NpcDecisionScheduler {
  private readonly states = new Map<string, NpcRuntimeState>();
  constructor(private readonly profiles: NpcDecisionProfile[]) {
    for (const profile of profiles) {
      if (!profile.npcId || this.states.has(profile.npcId)) throw new Error('NPC profiles require unique ids.');
      this.states.set(profile.npcId, { nextDecisionAt: 0, memory: [], decision: { npcId: profile.npcId, intent: 'idle', reason: 'Awaiting perception.', decidedAt: 0 } });
    }
  }
  observe(npcId: string, memory: NpcMemory): void {
    const state = this.states.get(npcId);
    if (!state || !memory.eventId || !Number.isFinite(memory.timestamp) || state.memory.some(item => item.eventId === memory.eventId)) return;
    const profile = this.profiles.find(item => item.npcId === npcId)!;
    state.memory = [...state.memory, memory].slice(-Math.max(1, Math.min(100, Math.floor(profile.memoryLimit ?? 20))));
  }
  getMemory(npcId: string): NpcMemory[] { return [...(this.states.get(npcId)?.memory ?? [])]; }
  getDecision(npcId: string): NpcDecision | null { const value = this.states.get(npcId)?.decision; return value ? { ...value } : null; }
  decideDue(now: number, perceptions: Record<string, NpcPerception>): NpcDecision[] {
    if (!Number.isFinite(now)) return [];
    const decisions: NpcDecision[] = [];
    for (const profile of this.profiles) {
      const state = this.states.get(profile.npcId)!;
      if (now < state.nextDecisionAt || !perceptions[profile.npcId]) continue;
      const perception = perceptions[profile.npcId];
      state.nextDecisionAt = now + Math.max(100, Math.min(60000, profile.updateIntervalMs ?? 1000));
      const health = Math.max(0, Math.min(1, Number.isFinite(perception.healthRatio) ? perception.healthRatio : 1));
      const preferred = profile.preferredActorId && perception.visibleActorIds.includes(profile.preferredActorId) ? profile.preferredActorId : perception.visibleActorIds[0];
      let decision: NpcDecision;
      if (health <= Math.max(0, Math.min(1, profile.lowHealthThreshold ?? 0.2))) decision = { npcId: profile.npcId, intent: 'flee', reason: 'Health threshold reached.', decidedAt: now };
      else if (perception.nearbyInteractableIds.length) decision = { npcId: profile.npcId, intent: 'interact', targetId: perception.nearbyInteractableIds[0], reason: 'Eligible nearby interaction.', decidedAt: now };
      else if (preferred) decision = { npcId: profile.npcId, intent: 'follow', targetId: preferred, reason: 'Preferred visible actor.', decidedAt: now };
      else if (perception.heardEventIds.length) decision = { npcId: profile.npcId, intent: 'investigate', targetId: perception.heardEventIds[0], reason: 'Recent audible event.', decidedAt: now };
      else decision = { npcId: profile.npcId, intent: 'patrol', reason: 'No higher-priority stimulus.', decidedAt: now };
      state.decision = decision; decisions.push({ ...decision });
    }
    return decisions;
  }
}
