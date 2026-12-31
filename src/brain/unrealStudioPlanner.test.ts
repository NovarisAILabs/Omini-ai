import assert from "node:assert/strict";
import test from "node:test";
import { isActorPresentInSceneContext, normalizeAiUnrealDecision, planUnrealStudioCommand, validateUnrealStudioPlan } from "./unrealStudioPlanner.ts";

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


test("AI inspection decisions normalize to a read-only Omini operation", () => {
  const plan = normalizeAiUnrealDecision({ operation: "scene.inspect", actorName: null, location: null, clarification: null });
  assert.equal(plan.operation, "scene.inspect");
  assert.equal(plan.requiresApproval, false);
  assert.deepEqual(plan.arguments, {});
});

test("AI creation decisions cannot choose arbitrary classes or locations", () => {
  const plan = normalizeAiUnrealDecision({ operation: "scene.create", actorName: "InjectedActor", location: [999, 999, 999], clarification: null });
  assert.deepEqual(plan.arguments, { actorClass: "/Script/Engine.PointLight", name: "Omini_PointLight", location: [0, 0, 200] });
  assert.equal(plan.requiresApproval, true);
});

test("AI transform decisions require one named actor and bounded XYZ coordinates", () => {
  const plan = normalizeAiUnrealDecision({ operation: "scene.transform", actorName: "Actor_Main", location: [10, 20, 30], clarification: null });
  assert.deepEqual(plan.arguments, { actorName: "Actor_Main", location: [10, 20, 30] });
  assert.throws(() => normalizeAiUnrealDecision({ operation: "scene.transform", actorName: "Actor_Main", location: [10001, 0, 0] }), /bounded finite coordinates/i);
  assert.throws(() => normalizeAiUnrealDecision({ operation: "scene.transform", actorName: "", location: [0, 0, 0] }), /actor name/i);
});

test("AI unsupported decisions fail closed", () => {
  assert.throws(() => normalizeAiUnrealDecision({ operation: "unsupported", clarification: "That action is not supported." }), /not supported/i);
  assert.throws(() => normalizeAiUnrealDecision({ operation: "scene.delete" }), /unsupported Unreal operation/i);
});


test("AI actor selection must match an actor name present in the current scene snapshot", () => {
  const snapshot = JSON.stringify({ actors: [{ name: "SM_Robot_01" }, { name: "DirectionalLight" }] });
  assert.equal(isActorPresentInSceneContext("SM_Robot_01", snapshot), true);
  assert.equal(isActorPresentInSceneContext("Actor_Not_In_Level", snapshot), false);
  assert.equal(isActorPresentInSceneContext("SM_Robot_01", JSON.stringify({ actors: [{ name: "SM_Robot_010" }] })), false);
  assert.equal(isActorPresentInSceneContext("", snapshot), false);
});


test("structured Unreal inventory extracts actor names, classes, transforms and components from MCP text", async () => {
  const { extractUnrealSceneInventory } = await import("./unrealStudioPlanner.ts");
  const inventory = extractUnrealSceneInventory({
    content: [{ type: "text", text: JSON.stringify({ result: { actors: [
      { name: "SM_Robot_01", class_name: "StaticMeshActor", location: [10, 20, 30], components: [{ name: "StaticMeshComponent0" }, { name: "Collision" }] },
      { name: "DirectionalLight", className: "DirectionalLight", actor: true },
      { name: "NotAnActor", note: "plain metadata only" }
    ] } }) }]
  });
  assert.deepEqual(inventory, [
    { name: "SM_Robot_01", className: "StaticMeshActor", location: [10, 20, 30], attachedActorNames: [], componentNames: ["StaticMeshComponent0", "Collision"], components: [{ name: "StaticMeshComponent0" }, { name: "Collision" }] },
    { name: "DirectionalLight", className: "DirectionalLight", attachedActorNames: [], componentNames: [], components: [] }
  ]);
});

test("structured Unreal inventory bounds output and ignores malformed or non-finite transforms", async () => {
  const { extractUnrealSceneInventory } = await import("./unrealStudioPlanner.ts");
  const actors = Array.from({ length: 120 }, (_, index) => ({ name: `Actor_${index}`, className: "Actor", location: [0, Number.NaN, 0] }));
  const inventory = extractUnrealSceneInventory({ actors });
  assert.equal(inventory.length, 100);
  assert.equal(inventory[0].location, undefined);
  assert.deepEqual(inventory[0].attachedActorNames, []);
  assert.deepEqual(inventory[0].components, []);
});


test("structured Unreal inventory captures actor parent, attached children and component detail", async () => {
  const { extractUnrealSceneInventory } = await import("./unrealStudioPlanner.ts");
  const inventory = extractUnrealSceneInventory({ actors: [{
    name: "BP_Robot",
    actor_class: "BlueprintActor",
    parent_actor: { name: "BP_RobotRoot" },
    attached_actors: [{ name: "CameraActor" }, "WeaponSocketActor"],
    components: [
      { name: "RootComponent", class_name: "SceneComponent", relative_location: [0, 0, 0] },
      { component_name: "Mesh", type: "StaticMeshComponent", relative_transform: { location: [1, 2, 3] } }
    ]
  }] });
  assert.deepEqual(inventory, [{
    name: "BP_Robot",
    className: "BlueprintActor",
    parentName: "BP_RobotRoot",
    attachedActorNames: ["CameraActor", "WeaponSocketActor"],
    componentNames: ["RootComponent", "Mesh"],
    components: [
      { name: "RootComponent", className: "SceneComponent", relativeLocation: [0, 0, 0] },
      { name: "Mesh", className: "StaticMeshComponent", relativeLocation: [1, 2, 3] }
    ]
  }]);
});
