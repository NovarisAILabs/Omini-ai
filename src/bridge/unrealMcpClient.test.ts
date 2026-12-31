import assert from "node:assert/strict";
import test from "node:test";
import { decodeMcpResponse, discoverUnrealMcp, executeApprovedUnrealOperation, validateMcpArguments, isSafeUnrealToolForOperation, readDescribedTools, mapOperationArguments } from "./unrealMcpClient.ts";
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
test("Unreal Tool Search discovers a safe tool and invokes it through call_tool", async () => {
  const originalFetch = globalThis.fetch;
  const originalOverride = process.env.OMINI_UNREAL_CREATE_TOOL;
  delete process.env.OMINI_UNREAL_CREATE_TOOL;
  const requests: Array<{ method: string; params?: Record<string, unknown> }> = [];
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body || "{}")) as { method: string; params?: Record<string, unknown> };
    requests.push(body);
    const json = (result: Record<string, unknown>, id = 1) => new Response(JSON.stringify({ jsonrpc: "2.0", id, result }), { status: 200, headers: { "Content-Type": "application/json" } });
    if (body.method === "initialize") return json({ protocolVersion: "2025-03-26", serverInfo: { name: "unreal-mcp" } });
    if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
    if (body.method === "tools/list") return json({ tools: [{ name: "list_toolsets" }, { name: "describe_toolsets" }, { name: "describe_tools" }, { name: "call_tool" }] });
    const params = body.params || {};
    if (params.name === "list_toolsets") return json({ content: [{ type: "text", text: JSON.stringify({ toolsets: [{ name: "EditorToolset.ActorToolset", description: "Actor creation and transforms" }] }) }] });
    if (params.name === "describe_toolsets") return json({ content: [{ type: "text", text: JSON.stringify({ toolsets: [{ name: "EditorToolset.ActorToolset", tools: [{ name: "SpawnActor", description: "Spawn an actor in the current level.", input_schema: { type: "object", properties: { actor_class: { type: "string" }, name: { type: "string" }, location: { type: "array", items: { type: "number" } } }, required: ["actor_class", "name", "location"] } }] }] }) }] });
    if (params.name === "call_tool") return json({ content: [{ type: "text", text: "Point light created." }] });
    throw new Error("Unexpected mocked MCP request: " + body.method);
  };
  try {
    const result = await executeApprovedUnrealOperation("scene.create", {
      actorClass: "/Script/Engine.PointLight", name: "Omini_PointLight", location: [0, 0, 200]
    }, true);
    assert.equal(Array.isArray(result.content), true);
    const invoked = requests.find(item => item.params?.name === "call_tool");
    assert.ok(invoked);
    assert.deepEqual(invoked.params?.arguments, {
      toolset_name: "EditorToolset.ActorToolset",
      tool_name: "SpawnActor",
      arguments: { actor_class: "/Script/Engine.PointLight", name: "Omini_PointLight", location: [0, 0, 200] }
    });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalOverride === undefined) delete process.env.OMINI_UNREAL_CREATE_TOOL;
    else process.env.OMINI_UNREAL_CREATE_TOOL = originalOverride;
  }
});


test("Direct-mode Unreal scene inspection fails closed when MCP marks the tool result as an error", async () => {
  const originalFetch = globalThis.fetch;
  const originalName = process.env.OMINI_UNREAL_INSPECT_TOOL;
  process.env.OMINI_UNREAL_INSPECT_TOOL = "ActorTool.ListActors";
  globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body || "{}")) as { method: string };
    const json = (result: Record<string, unknown>) => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }), { status: 200, headers: { "Content-Type": "application/json" } });
    if (body.method === "initialize") return json({ protocolVersion: "2025-03-26", serverInfo: { name: "unreal-mcp" } });
    if (body.method === "notifications/initialized") return new Response(null, { status: 202 });
    if (body.method === "tools/list") return json({ tools: [{ name: "ActorTool.ListActors", description: "List actors in the current level.", inputSchema: { type: "object", properties: {} } }] });
    if (body.method === "tools/call") return json({ isError: true, content: [{ type: "text", text: "Editor inspection unavailable." }] });
    throw new Error("Unexpected mocked MCP request.");
  };
  try {
    await assert.rejects(executeApprovedUnrealOperation("scene.inspect", {}, false), /inspection failed/i);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalName === undefined) delete process.env.OMINI_UNREAL_INSPECT_TOOL;
    else process.env.OMINI_UNREAL_INSPECT_TOOL = originalName;
  }
});
