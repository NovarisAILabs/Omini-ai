import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlayablePrototypePrompt, createStudioProductionPlan, enhanceStudioProductionPlan } from './studioProductionPlanner';

test('creates an engine-neutral plan with coordinated design, assets and gameplay', () => {
  const plan = createStudioProductionPlan({ prompt: 'Create a fantasy RPG with quests, villages and adaptive enemies', engine: 'any' });
  assert.equal(plan.version, 1);
  assert.equal(plan.engine, 'any');
  assert.match(plan.genre, /RPG/);
  assert.ok(plan.team.length >= 3);
  assert.ok(plan.tasks.length >= 5);
  assert.ok(plan.assets.some((asset) => asset.kind === 'character'));
  assert.ok(plan.gameplay.some((feature) => feature.id === 'adaptive-npc'));
  assert.ok(plan.tasks.find((task) => task.id === 'implementation')?.dependsOn.includes('assets'));
});

test('respects a selected engine and adds a vehicle brief for racing games', () => {
  const plan = createStudioProductionPlan({ prompt: 'Build an online hover car racing game', engine: 'threejs' });
  assert.equal(plan.engine, 'threejs');
  assert.equal(plan.genre, 'Sports / Simulation');
  assert.ok(plan.assets.some((asset) => asset.kind === 'vehicle'));
  assert.ok(plan.gameplay.some((feature) => feature.id === 'multiplayer-session'));
});

test('rejects undersized prompts and safely ignores malformed AI enrichment', () => {
  assert.throws(() => createStudioProductionPlan({ prompt: '  ' }));
  const plan = createStudioProductionPlan({ prompt: 'A puzzle adventure game' });
  assert.equal(enhanceStudioProductionPlan(plan, 'not json', 'gemini'), plan);
});

test('accepts bounded AI enrichment without allowing it to replace task or asset contracts', () => {
  const plan = createStudioProductionPlan({ prompt: 'A mystery exploration game' });
  const enhanced = enhanceStudioProductionPlan(plan, JSON.stringify({ creativeDirection: 'Use quiet environmental storytelling.', risks: ['Scope creep'] }), 'groq');
  assert.equal(enhanced.aiEnhancement?.provider, 'groq');
  assert.equal(enhanced.tasks.length, plan.tasks.length);
  assert.equal(enhanced.assets.length, plan.assets.length);
});

test('builds a bounded prototype prompt that carries the design and gameplay brief forward', () => {
  const plan = createStudioProductionPlan({ prompt: 'A fantasy exploration game with villages, quests and intelligent guards' });
  const prompt = buildPlayablePrototypePrompt(plan);
  assert.ok(prompt.length <= 800);
  assert.match(prompt, /fantasy exploration game/i);
  assert.match(prompt, /Gameplay loop/i);
  assert.match(prompt, /interactive props/i);
});
