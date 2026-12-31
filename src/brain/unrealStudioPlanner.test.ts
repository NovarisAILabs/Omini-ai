import assert from "node:assert/strict";
import test from "node:test";
import { planUnrealStudioCommand, validateUnrealStudioPlan } from "./unrealStudioPlanner.ts";

test("planner produces a read-only scene inspection", () => {
  const plan = planUnrealStudioCommand("Inspect the current scene");
  assert.equal(plan.operation, "scene.inspect");
  assert.equal(plan.requiresApproval, false);
  assert.deepEqual(plan.arguments, {});
  assert.equal(validateUnrealStudioPlan(plan), true);
});

test("planner limits creation to a reviewed point light action", () => {
  const plan = planUnrealStudioCommand("Create a point light");
  assert.equal(plan.operation, "scene.create");
  assert.equal(plan.requiresApproval, true);
  assert.equal(plan.arguments.actorClass, "/Script/Engine.PointLight");
});

test("planner parses bounded actor transforms", () => {
  const plan = planUnrealStudioCommand("Move Actor_Main to 100, 200, 300");
  assert.equal(plan.operation, "scene.transform");
  assert.deepEqual(plan.arguments.location, [100, 200, 300]);
  assert.throws(() => planUnrealStudioCommand("Move Actor_Main to 100000, 0, 0"), /coordinates/i);
});

test("planner rejects unsupported or ambiguous commands", () => {
  assert.throws(() => planUnrealStudioCommand("delete everything"), /currently plan/i);
  assert.equal(validateUnrealStudioPlan({ operation: "scene.create", summary: "x", arguments: {}, requiresApproval: false }), false);
});
