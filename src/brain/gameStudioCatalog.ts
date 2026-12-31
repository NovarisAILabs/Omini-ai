/**
 * Omini-native Game Studio roles, adapted from the hierarchy concepts in
 * Donchitos/Claude-Code-Game-Studios (MIT). No upstream prompts or hooks run here.
 */
export type StudioTier = "director" | "lead" | "specialist";
export type StudioEngine = "any" | "web" | "threejs" | "godot" | "unity" | "unreal";
export interface StudioRole {
  id: string;
  title: string;
  tier: StudioTier;
  department: string;
  engine: StudioEngine;
  keywords: string[];
  parent: string | null;
  responsibility: string;
}

export const GAME_STUDIO_ROLES: readonly StudioRole[] = Object.freeze([
  { id: "creative-director", title: "Creative Director", tier: "director", department: "creative", engine: "any", keywords: ["vision", "genre", "theme", "feel"], parent: null, responsibility: "Protects creative vision and resolves design conflicts." },
  { id: "technical-director", title: "Technical Director", tier: "director", department: "technology", engine: "any", keywords: ["architecture", "engine", "performance", "integration"], parent: null, responsibility: "Owns technical direction and architecture." },
  { id: "studio-producer", title: "Studio Producer", tier: "director", department: "production", engine: "any", keywords: ["plan", "scope", "milestone", "coordinate"], parent: null, responsibility: "Coordinates departments, dependencies and delivery." },
  { id: "game-designer", title: "Game Design Lead", tier: "lead", department: "design", engine: "any", keywords: ["mechanic", "loop", "balance", "progression"], parent: "creative-director", responsibility: "Defines mechanics, rules and progression." },
  { id: "art-director", title: "Art Director", tier: "lead", department: "art", engine: "any", keywords: ["visual", "style", "art", "asset"], parent: "creative-director", responsibility: "Maintains visual direction and asset consistency." },
  { id: "narrative-lead", title: "Narrative Lead", tier: "lead", department: "narrative", engine: "any", keywords: ["story", "dialogue", "character", "lore"], parent: "creative-director", responsibility: "Maintains story and world continuity." },
  { id: "lead-programmer", title: "Lead Programmer", tier: "lead", department: "engineering", engine: "any", keywords: ["code", "system", "runtime", "gameplay"], parent: "technical-director", responsibility: "Coordinates implementation and code quality." },
  { id: "audio-director", title: "Audio Director", tier: "lead", department: "audio", engine: "any", keywords: ["sound", "music", "audio", "voice"], parent: "creative-director", responsibility: "Owns sound and music direction." },
  { id: "qa-lead", title: "QA Lead", tier: "lead", department: "qa", engine: "any", keywords: ["test", "bug", "quality", "playtest"], parent: "technical-director", responsibility: "Defines acceptance criteria and test evidence." },
  { id: "gameplay-programmer", title: "Gameplay Programmer", tier: "specialist", department: "engineering", engine: "any", keywords: ["player", "movement", "combat", "input"], parent: "lead-programmer", responsibility: "Implements controls and gameplay mechanics." },
  { id: "ai-programmer", title: "Game AI Programmer", tier: "specialist", department: "engineering", engine: "any", keywords: ["npc", "ai", "behavior", "navigation"], parent: "lead-programmer", responsibility: "Builds NPC decisions and navigation." },
  { id: "engine-programmer", title: "Engine Programmer", tier: "specialist", department: "engineering", engine: "any", keywords: ["render", "physics", "scene", "runtime"], parent: "lead-programmer", responsibility: "Integrates rendering, physics and runtime systems." },
  { id: "level-designer", title: "Level Designer", tier: "specialist", department: "design", engine: "any", keywords: ["level", "map", "terrain", "world"], parent: "game-designer", responsibility: "Designs levels, pacing and world layouts." },
  { id: "systems-designer", title: "Systems Designer", tier: "specialist", department: "design", engine: "any", keywords: ["economy", "progression", "balance", "reward"], parent: "game-designer", responsibility: "Designs interconnected game systems." },
  { id: "technical-artist", title: "Technical Artist", tier: "specialist", department: "art", engine: "any", keywords: ["shader", "material", "rig", "animation"], parent: "art-director", responsibility: "Bridges art and engineering pipelines." },
  { id: "sound-designer", title: "Sound Designer", tier: "specialist", department: "audio", engine: "any", keywords: ["sfx", "sound", "music", "audio"], parent: "audio-director", responsibility: "Creates and integrates interactive audio." },
  { id: "qa-tester", title: "QA Tester", tier: "specialist", department: "qa", engine: "any", keywords: ["test", "bug", "verify", "playtest"], parent: "qa-lead", responsibility: "Runs checks and reports reproducible failures." },
  { id: "performance-analyst", title: "Performance Analyst", tier: "specialist", department: "qa", engine: "any", keywords: ["fps", "memory", "performance", "profiling"], parent: "qa-lead", responsibility: "Finds frame-time and memory bottlenecks." },
  { id: "release-manager", title: "Release Manager", tier: "specialist", department: "production", engine: "any", keywords: ["export", "release", "package", "publish"], parent: "studio-producer", responsibility: "Checks packaging and release readiness." },
  { id: "web-engine-specialist", title: "Web Engine Specialist", tier: "specialist", department: "engine", engine: "web", keywords: ["web", "browser", "vite", "phaser"], parent: "engine-programmer", responsibility: "Adapts projects to browser runtimes." },
  { id: "threejs-specialist", title: "Three.js Specialist", tier: "specialist", department: "engine", engine: "threejs", keywords: ["three", "threejs", "webgl", "gltf"], parent: "engine-programmer", responsibility: "Owns Three.js rendering and scene integration." },
  { id: "godot-specialist", title: "Godot Specialist", tier: "specialist", department: "engine", engine: "godot", keywords: ["godot", "gdscript", "node"], parent: "engine-programmer", responsibility: "Handles Godot-specific project work." },
  { id: "unity-specialist", title: "Unity Specialist", tier: "specialist", department: "engine", engine: "unity", keywords: ["unity", "csharp", "addressables"], parent: "engine-programmer", responsibility: "Handles Unity-specific project work." },
  { id: "unreal-specialist", title: "Unreal Specialist", tier: "specialist", department: "engine", engine: "unreal", keywords: ["unreal", "ue5", "blueprint"], parent: "engine-programmer", responsibility: "Handles Unreal-specific project work." },
  { id: "blender-specialist", title: "Blender Specialist", tier: "specialist", department: "3d-tools", engine: "any", keywords: ["blender", "mesh", "sculpt", "uv", "rigging", "gltf", "fbx"], parent: "technical-artist", responsibility: "Creates, validates and exports production-ready 3D assets through Blender workflows." }
]);

export const GAME_STUDIO_WORKFLOWS = Object.freeze([
  { id: "brief", title: "Brief & vision", gate: "User approves the game brief." },
  { id: "design", title: "Design & architecture", gate: "Systems and implementation plan are reviewed." },
  { id: "prototype", title: "Playable prototype", gate: "A runnable prototype exists before scope expands." },
  { id: "production", title: "Feature production", gate: "Each feature has acceptance criteria and a checkpoint." },
  { id: "qa", title: "QA & playtest", gate: "Failures are recorded and visual changes have play evidence." },
  { id: "optimise", title: "Optimisation", gate: "Performance changes are measured against a baseline." },
  { id: "release", title: "Package & release", gate: "Exports, licences and release checks pass." }
] as const);

export function selectGameStudioTeam(request: string, engine: StudioEngine = "any", limit = 8): StudioRole[] {
  const max = Number.isFinite(limit) ? Math.max(1, Math.min(20, Math.floor(limit))) : 8;
  const tokens = request.toLowerCase().split(/[^a-z0-9+#]+/).filter((token) => token.length > 2);
  const candidates = GAME_STUDIO_ROLES.filter((role) => role.engine === "any" || engine === "any" || role.engine === engine)
    .map((role) => ({ role, score: role.keywords.filter((keyword) => tokens.some((token) => keyword.includes(token) || token.includes(keyword))).length + (role.engine === engine && engine !== "any" ? 3 : 0) }))
    .sort((a, b) => b.score - a.score || a.role.title.localeCompare(b.role.title));
  const selected = candidates.filter((item) => item.score > 0).slice(0, max).map((item) => item.role);
  const add = (id: string) => {
    const role = candidates.find((item) => item.role.id === id)?.role;
    if (role && selected.length < max && !selected.some((item) => item.id === id)) selected.push(role);
  };
  if (selected.length < Math.min(3, max)) ["studio-producer", "game-designer", "lead-programmer", "qa-lead"].forEach(add);
  [...selected].forEach((role) => { if (role.parent) add(role.parent); });
  return selected;
}

export function getGameStudioWorkflow(id: string) {
  return GAME_STUDIO_WORKFLOWS.find((workflow) => workflow.id === id) ?? null;
}
