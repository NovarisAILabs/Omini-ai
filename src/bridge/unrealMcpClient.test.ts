import assert from "node:assert/strict";
import test from "node:test";
import { decodeMcpResponse, discoverUnrealMcp, validateMcpArguments, isSafeUnrealToolForOperation, readDescribedTools, mapOperationArguments } from "./unrealMcpClient.ts";
import { isLoopbackStudioEndpoint } from "../brain/softwareStudioAdapters.ts";

test("MCP JSON responses decode without changing the result", () => {
  const decoded = decodeMcpResponse(JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    result: { serverInfo: { name: "unreal-mcp" } }
  }), "application/json");
  assert.equal(decoded.result?.serverInfo && (decoded.result.serverInfo as { name: string }).name, "unreal-mcp");
});

test("MCP Streamable HTTP SSE responses decode data events", () => {
  const decoded = decodeMcpResponse(
    'event: message\ndata: {"jsonrpc":"2.0","id":2,"result":{"tools":[]}}\n\n',
    "text/event-stream"
  );
  assert.deepEqual(decoded.result?.tools, []);
});

test("MCP decoder rejects empty event streams", () => {
  assert.throws(() => decodeMcpResponse("event: message\n\n", "text/event-stream"), /empty event stream/i);
});

test("Unreal MCP endpoint must remain on loopback", () => {
  assert.equal(isLoopbackStudioEndpoint("http://127.0.0.1:8000/mcp"), true);
  assert.equal(isLoopbackStudioEndpoint("http://localhost:8000/mcp"), true);
  assert.equal(isLoopbackStudioEndpoint("http://10.0.0.4:8000/mcp"), false);
  assert.equal(isLoopbackStudioEndpoint("http://example.com/mcp"), false);
});

test("Unreal MCP discovery refuses non-local endpoints before making a request", async () => {
  await assert.rejects(
    discoverUnrealMcp("http://192.168.1.10:8000/mcp"),
    /loopback URL/i
  );
});

test("Unreal argument validation rejects fields outside a strict tool schema", () => {
  const schema = { type: "object", properties: { actorName: { type: "string" } }, required: ["actorName"], additionalProperties: false };
  assert.doesNotThrow(() => validateMcpArguments({ actorName: "Actor_Main" }, schema));
  assert.throws(() => validateMcpArguments({ actorName: "Actor_Main", consoleCommand: "..." }, schema), /not accepted/i);
  assert.throws(() => validateMcpArguments({}, schema), /required/i);
});

test("Unreal operation policy accepts only matching actor tools", () => {
  const inspect = { name: "EditorToolset.ActorToolset.ListActors", description: "List all actors in the current level.", inputSchema: { type: "object", properties: {} } };
  const spawn = { name: "EditorToolset.ActorToolset.SpawnActor", description: "Spawn an actor into the active level.", inputSchema: { type: "object", properties: {} } };
  const move = { name: "EditorToolset.ActorToolset.SetActorLocation", description: "Set actor location in the active level.", inputSchema: { type: "object", properties: {} } };
  const dangerous = { name: "EditorToolset.Console.RunCommand", description: "Run a console command to execute arbitrary code.", inputSchema: { type: "object", properties: {} } };
  assert.equal(isSafeUnrealToolForOperation("scene.inspect", inspect), true);
  assert.equal(isSafeUnrealToolForOperation("scene.create", spawn), true);
  assert.equal(isSafeUnrealToolForOperation("scene.transform", move), true);
  assert.equal(isSafeUnrealToolForOperation("scene.create", dangerous), false);
});

test("Unreal operation policy rejects read-only or destructive mutation tools", () => {
  const readOnly = { name: "ActorTool.SpawnActor", description: "Spawn an actor.", annotations: { readOnlyHint: true }, inputSchema: { type: "object", properties: {} } };
  const destructive = { name: "ActorTool.SetActorLocation", description: "Set actor location.", annotations: { destructiveHint: true }, inputSchema: { type: "object", properties: {} } };
  assert.equal(isSafeUnrealToolForOperation("scene.create", readOnly), false);
  assert.equal(isSafeUnrealToolForOperation("scene.transform", destructive), false);
});

test("Tool Search parser keeps toolset identity and full schemas", () => {
  const tools = readDescribedTools({ toolsets: [{ name: "EditorToolset.ActorToolset", tools: [{ name: "SpawnActor", description: "Spawn an actor into the current level.", input_schema: { type: "object", properties: { actor_class: { type: "string" }, name: { type: "string" }, location: { type: "array", items: { type: "number" } } }, required: ["actor_class", "name", "location"] }, annotations: { readOnlyHint: false } }] }] });
  assert.equal(tools.length, 1);
  assert.equal(tools[0].name, "EditorToolset.ActorToolset.SpawnActor");
  assert.equal(tools[0].toolsetName, "EditorToolset.ActorToolset");
  assert.equal(tools[0].inputSchema.type, "object");
});

test("Tool Search maps the fixed Omini point-light operation to a compatible Unreal schema", () => {
  const schema = { type: "object", properties: { actor_class: { type: "string" }, name: { type: "string" }, location: { type: "array", items: { type: "number" } } }, required: ["actor_class", "name", "location"] };
  const mapped = mapOperationArguments("scene.create", { actorClass: "/Script/Engine.PointLight", name: "Omini_PointLight", location: [0, 0, 200] }, schema);
  assert.deepEqual(mapped, { actor_class: "/Script/Engine.PointLight", name: "Omini_PointLight", location: [0, 0, 200] });
});

test("Tool Search refuses unsupported required fields rather than guessing", () => {
  const schema = { type: "object", properties: { actor_class: { type: "string" }, name: { type: "string" }, location: { type: "array", items: { type: "number" } }, rotation: { type: "array", items: { type: "number" } } }, required: ["actor_class", "name", "location", "rotation"] };
  assert.throws(() => mapOperationArguments("scene.create", { actorClass: "/Script/Engine.PointLight", name: "Omini_PointLight", location: [0, 0, 200] }, schema), /rotation is required/i);
});