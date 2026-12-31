import assert from "node:assert/strict";
import test from "node:test";
import { decodeMcpResponse, discoverUnrealMcp, validateMcpArguments } from "./unrealMcpClient.ts";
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
