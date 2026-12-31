import assert from "node:assert/strict";
import test from "node:test";
import {
  SOFTWARE_STUDIO_ADAPTERS,
  SequentialStudioCallQueue,
  authorizeStudioOperation,
  isLoopbackStudioEndpoint
} from "./softwareStudioAdapters.ts";

test("Unreal and Blender adapters expose bounded, distinct operation sets", () => {
  assert.ok(SOFTWARE_STUDIO_ADAPTERS.unreal.allowedOperations.includes("blueprint.edit"));
  assert.ok(!SOFTWARE_STUDIO_ADAPTERS.blender.allowedOperations.includes("blueprint.edit"));
  assert.ok(SOFTWARE_STUDIO_ADAPTERS.blender.allowedOperations.includes("geometry.create"));
  assert.equal(SOFTWARE_STUDIO_ADAPTERS.blender.transport, "local-http-mcp");
  assert.equal(SOFTWARE_STUDIO_ADAPTERS.blender.endpoint, "http://127.0.0.1:43127/mcp/blender");
  assert.equal(SOFTWARE_STUDIO_ADAPTERS.unreal.experimental, true);
});

test("only loopback HTTP endpoints are accepted", () => {
  assert.equal(isLoopbackStudioEndpoint("http://127.0.0.1:8000/mcp"), true);
  assert.equal(isLoopbackStudioEndpoint("http://localhost:9000/mcp"), true);
  assert.equal(isLoopbackStudioEndpoint("http://192.168.1.20:8000/mcp"), false);
  assert.equal(isLoopbackStudioEndpoint("https://example.com/mcp"), false);
  assert.equal(isLoopbackStudioEndpoint("http://localhost:8000/mcp?token=x"), false);
  assert.equal(isLoopbackStudioEndpoint("file:///tmp/server"), false);
});

test("mutations require approval and disabled bridges cannot be used", () => {
  const config = { software: "unreal" as const, endpoint: "http://127.0.0.1:8000/mcp", userEnabled: true };
  assert.deepEqual(authorizeStudioOperation(config, "scene.inspect", "scene.inspect"), {
    allowed: true, requiresApproval: false, endpoint: config.endpoint
  });
  const edit = authorizeStudioOperation(config, "blueprint.edit", "blueprint.edit");
  assert.equal(edit.allowed, true);
  if (edit.allowed) assert.equal(edit.requiresApproval, true);
  assert.deepEqual(authorizeStudioOperation({ ...config, userEnabled: false }, "scene.inspect", "actor_list"), {
    allowed: false, reason: "disabled"
  });
});

test("arbitrary code and non-allowlisted actions are rejected", () => {
  const config = { software: "blender" as const, endpoint: "http://127.0.0.1:8000/mcp", userEnabled: true };
  assert.deepEqual(authorizeStudioOperation(config, "scene.inspect", "execute_python_script"), {
    allowed: false, reason: "blocked-tool"
  });
  assert.deepEqual(authorizeStudioOperation(config, "blueprint.edit", "blueprint.edit"), {
    allowed: false, reason: "operation-not-allowlisted"
  });
  assert.deepEqual(authorizeStudioOperation({ ...config, endpoint: "http://10.0.0.2:8000/mcp" }, "scene.inspect", "scene.inspect"), {
    allowed: false, reason: "non-local-endpoint"
  });
});

test("sequential call queue runs one editor operation at a time and recovers after failure", async () => {
  const queue = new SequentialStudioCallQueue();
  const order: string[] = [];
  let active = 0;
  let maximumActive = 0;
  const task = (name: string, fail = false) => queue.run(async () => {
    active += 1;
    maximumActive = Math.max(maximumActive, active);
    order.push(name + ":start");
    await new Promise(resolve => setTimeout(resolve, 2));
    order.push(name + ":end");
    active -= 1;
    if (fail) throw new Error("expected");
    return name;
  });
  const first = task("one");
  const second = task("two");
  const failed = task("three", true);
  const fourth = task("four");
  await Promise.all([first, second, failed.catch(() => undefined), fourth]);
  assert.equal(maximumActive, 1);
  assert.deepEqual(order, [
    "one:start", "one:end", "two:start", "two:end",
    "three:start", "three:end", "four:start", "four:end"
  ]);
  assert.equal(queue.size, 0);
});
