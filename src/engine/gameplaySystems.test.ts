import test from 'node:test';
import assert from 'node:assert/strict';
import { applyGameplayEvent, createGameplaySnapshot, NpcDecisionScheduler, resolveInteraction, type GameplayEvent, type QuestDefinition } from './gameplaySystems';
const quests: QuestDefinition[] = [{ id: 'first-contact', title: 'First Contact', objectives: [
  { id: 'meet', title: 'Meet guide', event: 'talk', targetId: 'guide' },
  { id: 'find-key', title: 'Find key', event: 'collect', targetId: 'key', dependsOn: ['meet'] },
  { id: 'open-gate', title: 'Open gate', event: 'interact', targetId: 'gate', dependsOn: ['find-key'] },
]}];
const event = (id: string, type: GameplayEvent['type'], targetId: string, timestamp = 10): GameplayEvent => ({ id, type, targetId, timestamp });

test('quest objectives unlock in dependency order and quest completes', () => {
  let state = createGameplaySnapshot(quests);
  assert.equal(state.quests['first-contact'].objectives['find-key'].status, 'locked');
  state = applyGameplayEvent(quests, state, event('e1', 'talk', 'guide'));
  assert.equal(state.quests['first-contact'].objectives['find-key'].status, 'active');
  state = applyGameplayEvent(quests, state, event('e2', 'collect', 'key', 20));
  state = applyGameplayEvent(quests, state, event('e3', 'interact', 'gate', 30));
  assert.equal(state.quests['first-contact'].status, 'completed');
  assert.equal(state.quests['first-contact'].completedAt, 30);
});

test('event delivery is idempotent and objective progress is bounded', () => {
  const defs: QuestDefinition[] = [{ id: 'collect', title: 'Collect', objectives: [{ id: 'coins', title: 'Coins', event: 'collect', targetId: 'coin', requiredCount: 3 }] }];
  let state = createGameplaySnapshot(defs);
  const pickup = { ...event('same', 'collect', 'coin'), amount: 2 };
  state = applyGameplayEvent(defs, state, pickup);
  state = applyGameplayEvent(defs, state, pickup);
  assert.equal(state.quests.collect.objectives.coins.progress, 2);
  state = applyGameplayEvent(defs, state, { ...event('next', 'collect', 'coin'), amount: 20 });
  assert.equal(state.quests.collect.objectives.coins.progress, 3);
});

test('invalid dependencies and duplicate objective ids are rejected', () => {
  assert.throws(() => createGameplaySnapshot([{ id: 'bad', title: 'Bad', objectives: [{ id: 'a', title: 'A', event: 'talk', dependsOn: ['missing'] }] }]));
  assert.throws(() => createGameplaySnapshot([{ id: 'bad', title: 'Bad', objectives: [{ id: 'a', title: 'A', event: 'talk' }, { id: 'a', title: 'A2', event: 'talk' }] }]));
});

test('interaction resolver applies tags, faction, range and stable priority', () => {
  const rules = [
    { id: 'generic', action: 'inspect', targetTags: ['usable'] },
    { id: 'locked', action: 'unlock', priority: 5, actorTags: ['key-holder'], targetTags: ['locked'], maxDistance: 2 },
    { id: 'faction', action: 'trade', priority: 5, allowedFactions: ['merchant'] },
  ];
  const context = { actor: { id: 'player', tags: ['key-holder'], faction: 'merchant' }, target: { id: 'door', tags: ['usable', 'locked'] }, distance: 1 };
  assert.deepEqual(resolveInteraction(rules, context), { ruleId: 'faction', action: 'trade' });
  assert.deepEqual(resolveInteraction(rules, { ...context, distance: 8 }), { ruleId: 'faction', action: 'trade' });
  assert.equal(resolveInteraction(rules, { ...context, target: { ...context.target, enabled: false } }), null);
});

test('NPC decisions are scheduled and prioritize interaction, preferred actors and flee', () => {
  const scheduler = new NpcDecisionScheduler([{ npcId: 'guard', updateIntervalMs: 500, preferredActorId: 'player' }]);
  const base = { visibleActorIds: ['player'], heardEventIds: ['noise'], nearbyInteractableIds: ['console'], healthRatio: 1 };
  assert.equal(scheduler.decideDue(0, { guard: base })[0].intent, 'interact');
  assert.equal(scheduler.decideDue(100, { guard: base }).length, 0);
  assert.equal(scheduler.decideDue(500, { guard: { ...base, nearbyInteractableIds: [] } })[0].intent, 'follow');
  assert.equal(scheduler.decideDue(1000, { guard: { ...base, healthRatio: 0.1 } })[0].intent, 'flee');
});

test('NPC memory is deduplicated and bounded', () => {
  const scheduler = new NpcDecisionScheduler([{ npcId: 'scout', memoryLimit: 2 }]);
  scheduler.observe('scout', { eventId: 'a', summary: 'Saw a signal', timestamp: 1 });
  scheduler.observe('scout', { eventId: 'a', summary: 'duplicate', timestamp: 2 });
  scheduler.observe('scout', { eventId: 'b', summary: 'Heard a sound', timestamp: 3 });
  scheduler.observe('scout', { eventId: 'c', summary: 'Found a trail', timestamp: 4 });
  assert.deepEqual(scheduler.getMemory('scout').map(item => item.eventId), ['b', 'c']);
});
