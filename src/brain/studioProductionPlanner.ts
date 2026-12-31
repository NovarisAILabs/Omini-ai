import { selectGameStudioTeam, type StudioEngine } from './gameStudioCatalog';

export type ProductionEngine = StudioEngine;
export interface ProductionPlanInput { prompt: string; engine?: ProductionEngine; }
export interface ProductionTask {
  id: string;
  title: string;
  department: string;
  description: string;
  ownerRoleIds: string[];
  dependsOn: string[];
  acceptanceCriteria: string[];
}
export interface AssetBrief {
  id: string;
  kind: 'character' | 'environment' | 'prop' | 'vehicle' | 'material' | 'audio';
  name: string;
  prompt: string;
  targetFormat: string;
  validation: string[];
}
export interface GameplayFeature {
  id: string;
  name: string;
  purpose: string;
  events: string[];
  npcBehaviour: string;
}
export interface StudioProductionPlan {
  version: 1;
  title: string;
  brief: string;
  engine: ProductionEngine;
  genre: string;
  coreLoop: string[];
  designDirection: string;
  team: Array<{ id: string; title: string; department: string; responsibility: string }>;
  tasks: ProductionTask[];
  assets: AssetBrief[];
  gameplay: GameplayFeature[];
  qualityGates: string[];
  createdAt: string;
  aiEnhancement?: { provider: 'gemini' | 'groq'; creativeDirection: string; risks: string[] };
}

const clampText = (value: string, max: number) => value.trim().slice(0, max);
const has = (text: string, words: string[]) => words.some((word) => text.includes(word));

function inferGenre(prompt: string): string {
  const p = prompt.toLowerCase();
  if (has(p, ['football', 'soccer', 'basketball', 'racing', 'sport'])) return 'Sports / Simulation';
  if (has(p, ['horror', 'survival', 'zombie'])) return 'Survival / Horror';
  if (has(p, ['rpg', 'quest', 'fantasy', 'magic'])) return 'Action RPG / Adventure';
  if (has(p, ['strategy', 'tower defense', 'tactics'])) return 'Strategy';
  if (has(p, ['platformer', 'jump', '2d'])) return 'Platformer';
  if (has(p, ['shooter', 'combat', 'battle', 'war'])) return 'Action / Combat';
  if (has(p, ['racing', 'car', 'vehicle'])) return 'Racing';
  return 'Adventure / Action';
}

export function createStudioProductionPlan(input: ProductionPlanInput): StudioProductionPlan {
  const prompt = clampText(input.prompt, 800);
  if (prompt.length < 3) throw new Error('Describe the game in at least 3 characters.');
  const engine = input.engine ?? 'any';
  const genre = inferGenre(prompt);
  const lower = prompt.toLowerCase();
  const title = clampText(prompt.split(/[.!?]/)[0] || 'Untitled Game', 72);
  const roles = selectGameStudioTeam(prompt, engine, 12);
  const roleIds = (terms: string[]) => {
    const matches = roles.filter((role) => terms.some((term) => (role.department + ' ' + role.title + ' ' + role.responsibility).toLowerCase().includes(term)));
    return (matches.length ? matches : roles.slice(0, 2)).slice(0, 3).map((role) => role.id);
  };
  const coreLoop = has(lower, ['football', 'soccer', 'basketball', 'racing'])
    ? ['Enter match or event', 'Compete using responsive controls', 'Earn rewards and unlock upgrades', 'Advance to a harder challenge']
    : ['Explore the world and discover objectives', 'Use core mechanics to overcome challenges', 'Earn resources, information or rewards', 'Unlock new areas and increase challenge'];
  const gameplay: GameplayFeature[] = [
    { id: 'objective-progression', name: 'Objective and progression system', purpose: 'Track missions, milestones and unlock conditions.', events: ['discover', 'interact', 'collect', 'complete'], npcBehaviour: 'NPCs can offer, react to and update objectives.' },
    { id: 'interaction-system', name: 'Context-aware interactions', purpose: 'Resolve interactions from actor, target, tags and range.', events: ['interact', 'talk', 'enter-zone'], npcBehaviour: 'NPC reactions depend on role, faction and relationship state.' },
    { id: 'adaptive-npc', name: 'Adaptive NPC behaviour', purpose: 'Give NPCs goals, states, perception and bounded reactions.', events: ['see-player', 'hear-event', 'threat-detected', 'goal-complete'], npcBehaviour: 'Use finite state transitions and cooldowns; avoid unbounded autonomous actions.' },
  ];
  if (has(lower, ['multiplayer', 'online', 'co-op', 'coop'])) gameplay.push({
    id: 'multiplayer-session', name: 'Multiplayer session rules', purpose: 'Define authority, player state replication and reconnect behaviour.', events: ['player-joined', 'player-left', 'state-updated'], npcBehaviour: 'Server-authoritative shared NPC state with deterministic event handling.',
  });
  const assets: AssetBrief[] = [
    { id: 'hero-character', kind: 'character', name: 'Player / hero character', prompt: 'Production-ready game character matching this brief: ' + prompt, targetFormat: 'glTF 2.0 / GLB', validation: ['Check scale and origin', 'Validate mesh and material references', 'Confirm rig and animation compatibility'] },
    { id: 'world-kit', kind: 'environment', name: 'Environment kit', prompt: 'Modular environment pieces and a coherent playable world for: ' + prompt, targetFormat: 'glTF 2.0 / GLB', validation: ['Check modular pivots', 'Check collision proxies', 'Validate texture and material budgets'] },
    { id: 'interactive-props', kind: 'prop', name: 'Interactive props', prompt: 'Reusable interactive props that support the core loop for: ' + prompt, targetFormat: 'glTF 2.0 / GLB', validation: ['Check interaction origin and bounds', 'Verify LOD suitability', 'Record source and licence'] },
    { id: 'audio-pack', kind: 'audio', name: 'Audio identity pack', prompt: 'Original ambience, UI feedback and gameplay sound effects for: ' + prompt, targetFormat: 'WAV / OGG', validation: ['Check duration and peak levels', 'Record source and licence', 'Keep dialogue and effects separately addressable'] },
  ];
  if (has(lower, ['car', 'racing', 'vehicle', 'hover'])) assets.push({
    id: 'vehicle-kit', kind: 'vehicle', name: 'Vehicle kit', prompt: 'Playable vehicle with clean pivots, wheel or hover attachment points for: ' + prompt, targetFormat: 'glTF 2.0 / GLB', validation: ['Check forward axis and scale', 'Validate wheel or hover attachment points', 'Check collision proxy'] });
  const tasks: ProductionTask[] = [
    { id: 'brief', title: 'Lock the game brief', department: 'direction', description: 'Confirm audience, genre, player fantasy, platform and scope.', ownerRoleIds: roleIds(['producer', 'director', 'designer']), dependsOn: [], acceptanceCriteria: ['One-sentence game pitch approved', 'Target engine and platform recorded', 'First playable milestone defined'] },
    { id: 'systems', title: 'Design the core gameplay systems', department: 'design', description: 'Turn the core loop into mechanics, progression, interactions and NPC rules.', ownerRoleIds: roleIds(['game designer', 'systems', 'narrative']), dependsOn: ['brief'], acceptanceCriteria: ['Core loop has 3-5 steps', 'Each mechanic has player feedback', 'Objectives and failure states are defined'] },
    { id: 'world', title: 'Plan the playable world', department: 'world', description: 'Create level layout, traversal, encounter spaces and environmental storytelling.', ownerRoleIds: roleIds(['level', 'world', 'environment']), dependsOn: ['systems'], acceptanceCriteria: ['Spawn and navigation routes are clear', 'Encounter spaces have readable purpose', 'World scale and bounds are documented'] },
    { id: 'assets', title: 'Build the 3D and audio asset backlog', department: '3d-tools', description: 'Prepare reusable asset briefs, formats, validation and provenance requirements.', ownerRoleIds: roleIds(['technical artist', 'blender', '3d']), dependsOn: ['world'], acceptanceCriteria: ['Every asset has a prompt and target format', 'Scale, pivots and collision rules are defined', 'Licences and attribution are tracked'] },
    { id: 'implementation', title: 'Implement a playable vertical slice', department: 'engineering', description: 'Connect input, gameplay events, world assets and runtime adapters without engine lock-in.', ownerRoleIds: roleIds(['programmer', 'engine', 'developer']), dependsOn: ['systems', 'world', 'assets'], acceptanceCriteria: ['Player can complete one core-loop cycle', 'Gameplay state survives scene transitions', 'Engine-specific code stays behind adapters'] },
    { id: 'qa', title: 'Test, tune and profile', department: 'quality', description: 'Verify gameplay, accessibility, asset integrity and runtime performance.', ownerRoleIds: roleIds(['qa', 'testing', 'performance']), dependsOn: ['implementation'], acceptanceCriteria: ['Critical flow tests pass', 'No missing or unlicensed assets', 'Performance baseline is recorded'] },
  ];
  return {
    version: 1, title, brief: prompt, engine, genre, coreLoop,
    designDirection: 'Build a readable, responsive ' + genre.toLowerCase() + ' experience. Prioritise a fun 5-minute playable loop before expanding content. Keep gameplay data and asset manifests engine-neutral.',
    team: roles.map((role) => ({ id: role.id, title: role.title, department: role.department, responsibility: role.responsibility })),
    tasks, assets, gameplay,
    qualityGates: ['Human approval of the brief before production', 'Validate generated content before import or execution', 'Keep asset provenance and licence metadata', 'Run gameplay and accessibility checks on every vertical slice', 'Measure performance on the target device before adding visual complexity'],
    createdAt: new Date().toISOString(),
  };
}


/** Creates a bounded, engine-neutral brief for the existing playable scene generator. */
export function buildPlayablePrototypePrompt(plan: StudioProductionPlan): string {
  const sections = [
    clampText(plan.brief, 360),
    'Genre: ' + clampText(plan.genre, 70),
    'Visual direction: ' + clampText(plan.designDirection, 180),
    'Gameplay loop: ' + plan.coreLoop.slice(0, 4).map(step => clampText(step, 80)).join('; '),
    'Gameplay systems: ' + plan.gameplay.slice(0, 4).map(feature => clampText(feature.name, 60)).join('; '),
    'Build a coherent playable 3D prototype with a player spawn, clear traversal space, interactive props and relevant NPC/enemy/vehicle entities.',
  ];
  return clampText(sections.join('. '), 800);
}

export function enhanceStudioProductionPlan(
  plan: StudioProductionPlan,
  raw: string,
  provider: 'gemini' | 'groq',
): StudioProductionPlan {
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    const creativeDirection = typeof value.creativeDirection === 'string' ? clampText(value.creativeDirection, 900) : '';
    const risks = Array.isArray(value.risks) ? value.risks.filter((item): item is string => typeof item === 'string').slice(0, 5).map((item) => clampText(item, 180)) : [];
    if (!creativeDirection) return plan;
    return { ...plan, designDirection: creativeDirection, aiEnhancement: { provider, creativeDirection, risks } };
  } catch {
    return plan;
  }
}
