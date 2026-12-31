import assert from "node:assert/strict";
import test from "node:test";
import { GAME_STUDIO_ROLES, GAME_STUDIO_WORKFLOWS, getGameStudioWorkflow, selectGameStudioTeam } from "./gameStudioCatalog.ts";

test("Game Studio roles have unique IDs and valid parent references", () => {
  const ids = new Set(GAME_STUDIO_ROLES.map((role) => role.id));
  assert.equal(ids.size, GAME_STUDIO_ROLES.length);
  for (const role of GAME_STUDIO_ROLES) if (role.parent) assert.ok(ids.has(role.parent), role.id);
});

test("team selection filters engine-specific roles and bounds output", () => {
  const team = selectGameStudioTeam("Godot NPC navigation and QA", "godot", 6);
  assert.ok(team.length <= 6);
  assert.ok(team.some((role) => role.id === "godot-specialist"));
  assert.ok(team.every((role) => role.engine === "any" || role.engine === "godot"));
  assert.ok(GAME_STUDIO_ROLES.some((role) => role.id === "blender-specialist" && role.parent === "technical-artist"));
  assert.equal(selectGameStudioTeam("general game", "any", 0).length, 1);
});

test("workflow stages can be retrieved by stable ID", () => {
  assert.equal(GAME_STUDIO_WORKFLOWS.length, 7);
  assert.ok(getGameStudioWorkflow("qa")?.gate.includes("Failures"));
  assert.equal(getGameStudioWorkflow("unknown"), null);
});
