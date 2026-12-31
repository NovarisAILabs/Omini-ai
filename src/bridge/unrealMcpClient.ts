import { isLoopbackStudioEndpoint } from "../brain/softwareStudioAdapters";
import type { UnrealStudioOperation } from "../brain/unrealStudioPlanner";

type JsonRpcResponse = {
  jsonrpc?: string;
  id?: number | string | null;
  result?: Record<string, unknown>;
  error?: { code?: number; message?: string; data?: unknown };
};
type McpTool = { name: string; description?: string; inputSchema?: Record<string, unknown>; annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean } };

export function decodeMcpResponse(raw: string, contentType: string): JsonRpcResponse {
  if (contentType.includes("text/event-stream")) {
    const data = raw.split(/\r?\n/).filter(line => line.startsWith("data:"))
      .map(line => line.slice(5).trim()).filter(Boolean).join("\n");
    if (!data) throw new Error("Unreal MCP returned an empty event stream.");
    return JSON.parse(data) as JsonRpcResponse;
  }
  if (!raw.trim()) return {};
  return JSON.parse(raw) as JsonRpcResponse;
}

export function validateMcpArguments(value: unknown, schema: Record<string, unknown>, path = "arguments"): void {
  const type = schema.type;
  if (type === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${path} must be an object.`);
    const record = value as Record<string, unknown>;
    const properties = (schema.properties && typeof schema.properties === "object" ? schema.properties : {}) as Record<string, Record<string, unknown>>;
    const required = Array.isArray(schema.required) ? schema.required as string[] : [];
    for (const key of required) if (!(key in record)) throw new Error(`${path}.${key} is required by Unreal's tool schema.`);
    for (const key of Object.keys(record)) if (!(key in properties)) throw new Error(`${path}.${key} is not accepted by Omini's strict tool mapping.`);
    for (const [key, item] of Object.entries(record)) if (properties[key]) validateMcpArguments(item, properties[key], `${path}.${key}`);
    return;
  }
  if (type === "string" && typeof value !== "string") throw new Error(`${path} must be text.`);
  if (type === "number" && (typeof value !== "number" || !Number.isFinite(value))) throw new Error(`${path} must be a finite number.`);
  if (type === "integer" && (typeof value !== "number" || !Number.isInteger(value))) throw new Error(`${path} must be an integer.`);
  if (type === "boolean" && typeof value !== "boolean") throw new Error(`${path} must be true or false.`);
  if (type === "array") {
    if (!Array.isArray(value)) throw new Error(`${path} must be an array.`);
    if (typeof schema.maxItems === "number" && value.length > schema.maxItems) throw new Error(`${path} has too many items.`);
    if (schema.items && typeof schema.items === "object") value.forEach((item, index) => validateMcpArguments(item, schema.items as Record<string, unknown>, `${path}[${index}]`));
  }
  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) throw new Error(`${path} is not an allowed value.`);
}

export interface UnrealMcpDiscovery {
  connected: true;
  endpoint: string;
  serverInfo: Record<string, unknown>;
  protocolVersion: string;
  tools: Array<{ name: string; description: string; inputSchema: Record<string, unknown> }>;
  toolCount: number;
  toolSearchMode: boolean;
  note: string;
}

async function createUnrealSession(endpoint: string) {
  if (!isLoopbackStudioEndpoint(endpoint)) throw new Error("Unreal MCP must use a loopback URL such as http://127.0.0.1:8000/mcp.");
  let requestId = 0;
  let sessionId: string | null = null;
  let handshakeComplete = false;
  const protocolVersion = "2025-03-26";
  const post = async (method: string, params?: Record<string, unknown>, notification = false) => {
    const id = notification ? undefined : ++requestId;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
        ...(handshakeComplete ? { "MCP-Protocol-Version": protocolVersion } : {}),
        ...(sessionId ? { "Mcp-Session-Id": sessionId } : {})
      },
      body: JSON.stringify({ jsonrpc: "2.0", ...(id === undefined ? {} : { id }), method, ...(params ? { params } : {}) }),
      signal: AbortSignal.timeout(20_000)
    });
    if (!response.ok && response.status !== 202) {
      const detail = (await response.text()).slice(0, 400);
      throw new Error(`Unreal MCP ${method} failed (${response.status}): ${detail || response.statusText}`);
    }
    sessionId = response.headers.get("mcp-session-id") || sessionId;
    if (notification || response.status === 202) return {} as JsonRpcResponse;
    const parsed = decodeMcpResponse(await response.text(), response.headers.get("content-type") || "");
    if (parsed.error) throw new Error(parsed.error.message || `Unreal MCP ${method} failed.`);
    return parsed;
  };
  const initialized = await post("initialize", {
    protocolVersion, capabilities: {}, clientInfo: { name: "omini-ai-game-studio", version: "0.2.0" }
  });
  if (!initialized.result) throw new Error("Unreal MCP did not return an initialize result.");
  handshakeComplete = true;
  await post("notifications/initialized", undefined, true);
  const listed = await post("tools/list", {});
  const rawTools = Array.isArray(listed.result?.tools) ? listed.result.tools as McpTool[] : [];
  const tools = rawTools.filter(tool => typeof tool.name === "string" && tool.name.length <= 160)
    .slice(0, 250).map(tool => ({
      name: tool.name,
      description: String(tool.description || "").slice(0, 500),
      inputSchema: tool.inputSchema && typeof tool.inputSchema === "object" ? tool.inputSchema : {},
      annotations: tool.annotations && typeof tool.annotations === "object" ? tool.annotations : undefined
    }));
  return { post, initialized: initialized.result, tools, protocolVersion };
}

export async function discoverUnrealMcp(endpoint = process.env.OMINI_UNREAL_MCP_URL?.trim() || "http://127.0.0.1:8000/mcp"): Promise<UnrealMcpDiscovery> {
  const session = await createUnrealSession(endpoint);
  const toolSearchMode = session.tools.some(tool => ["list_toolsets", "describe_toolsets", "describe_tools", "call_tool"].includes(tool.name));
  return {
    connected: true, endpoint,
    serverInfo: (session.initialized.serverInfo as Record<string, unknown>) || {},
    protocolVersion: String(session.initialized.protocolVersion || session.protocolVersion),
    tools: session.tools, toolCount: session.tools.length, toolSearchMode,
    note: toolSearchMode
      ? "Epic tool-search mode is enabled. Omini can discover the meta-tools but does not yet execute through the dynamic tool-search wrapper."
      : "Connected. Omini exposes only configured, schema-checked scene operations and requires approval for every change."
  };
}

export function isSafeUnrealToolForOperation(operation: UnrealStudioOperation, tool: McpTool): boolean {
  const description = `${tool.name} ${tool.description || ""}`.toLowerCase();
  if (/\b(console|python|shell|terminal|exec|script|file|delete|remove|save|command|process|system|exit|restart|blueprint|material|animation|render|import|export|asset)\b/.test(description)) return false;
  if (operation !== "scene.inspect" && (tool.annotations?.readOnlyHint === true || tool.annotations?.destructiveHint === true)) return false;
  if (operation === "scene.inspect") return /\b(inspect|list|get|selected|query|describe)\b/.test(description) && /\b(actor|level|scene|object)\b/.test(description);
  if (operation === "scene.create") return /\b(spawn|create|add)\b/.test(description) && /\b(actor)\b/.test(description);
  return /\b(transform|location|move)\b/.test(description) && /\b(actor)\b/.test(description);
}

const TOOL_ENV: Record<UnrealStudioOperation, string> = {
  "scene.inspect": "OMINI_UNREAL_INSPECT_TOOL",
  "scene.create": "OMINI_UNREAL_CREATE_TOOL",
  "scene.transform": "OMINI_UNREAL_TRANSFORM_TOOL"
};

export async function executeApprovedUnrealOperation(
  operation: UnrealStudioOperation,
  args: Record<string, unknown>,
  approved: boolean,
  endpoint = process.env.OMINI_UNREAL_MCP_URL?.trim() || "http://127.0.0.1:8000/mcp"
): Promise<Record<string, unknown>> {
  if (operation !== "scene.inspect" && !approved) throw new Error("This Unreal operation requires explicit user approval.");
  if (operation === "scene.inspect" && Object.keys(args).length) throw new Error("Scene inspection accepts no arguments.");
  if (operation === "scene.create") {
    if (Object.keys(args).sort().join(",") !== "actorClass,location,name") throw new Error("Point-light creation accepts only actorClass, name, and location.");
    if (args.actorClass !== "/Script/Engine.PointLight" || args.name !== "Omini_PointLight") throw new Error("Only the reviewed Omini point-light creation action is enabled.");
    if (!Array.isArray(args.location) || args.location.length !== 3 || args.location.some(n => typeof n !== "number" || !Number.isFinite(n) || Math.abs(n) > 10000)) throw new Error("Point-light location must contain three bounded finite coordinates.");
  }
  if (operation === "scene.transform") {
    if (Object.keys(args).sort().join(",") !== "actorName,location") throw new Error("Actor movement accepts only actorName and location.");
    if (typeof args.actorName !== "string" || !/^[A-Za-z0-9_ -]{1,48}$/.test(args.actorName)) throw new Error("Enter a valid actor name.");
    if (!Array.isArray(args.location) || args.location.length !== 3 || args.location.some(n => typeof n !== "number" || !Number.isFinite(n) || Math.abs(n) > 10000)) throw new Error("Actor location must contain three bounded finite coordinates.");
  }
  const toolName = process.env[TOOL_ENV[operation]]?.trim();
  if (!toolName || toolName.length > 160) throw new Error(`Configure ${TOOL_ENV[operation]} with the exact reviewed Unreal tool name.`);
  const session = await createUnrealSession(endpoint);
  if (session.tools.some(tool => tool.name === "call_tool")) {
    throw new Error("Epic Unreal MCP tool-search mode is enabled. Turn off Enable Tool Search in Unreal Editor preferences for this approved direct-tool bridge.");
  }
  const tool = session.tools.find(item => item.name === toolName);
  if (!tool) throw new Error(`Configured Unreal tool "${toolName}" was not present in the current editor's tools/list response.`);
  if (!isSafeUnrealToolForOperation(operation, tool)) throw new Error("The configured Unreal tool does not match Omini's safe operation policy.");
  if (tool.inputSchema.type !== "object" || !tool.inputSchema.properties || typeof tool.inputSchema.properties !== "object") {
    throw new Error("The configured Unreal tool must publish a concrete object input schema.");
  }
  validateMcpArguments(args, tool.inputSchema);
  const response = await session.post("tools/call", { name: toolName, arguments: args });
  if (!response.result) throw new Error("Unreal MCP returned no tool result.");
  return response.result;
}
