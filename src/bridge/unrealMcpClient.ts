import { isLoopbackStudioEndpoint } from "../brain/softwareStudioAdapters";
import type { UnrealStudioOperation } from "../brain/unrealStudioPlanner";

type JsonRpcResponse = {
  jsonrpc?: string;
  id?: number | string | null;
  result?: Record<string, unknown>;
  error?: { code?: number; message?: string; data?: unknown };
};
type McpTool = { name: string; description?: string; inputSchema?: Record<string, unknown>; annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean }; toolsetName?: string };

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
  toolsets?: Array<{ name: string; description: string }>;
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

function unwrapToolResult(result: Record<string, unknown>): Record<string, unknown> {
  if (result.structuredContent && typeof result.structuredContent === "object") return result.structuredContent as Record<string, unknown>;
  const blocks = Array.isArray(result.content) ? result.content as Array<Record<string, unknown>> : [];
  for (const block of blocks) {
    if (typeof block.text !== "string") continue;
    try {
      const parsed = JSON.parse(block.text);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch { /* Keep looking; tool output can contain explanatory text blocks. */ }
  }
  return result;
}

function readToolsets(value: Record<string, unknown>): Array<{ name: string; description: string }> {
  const raw = Array.isArray(value.toolsets) ? value.toolsets : Array.isArray(value.items) ? value.items : [];
  return raw.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const entry = item as Record<string, unknown>;
    const name = typeof entry.name === "string" ? entry.name : typeof entry.toolset_name === "string" ? entry.toolset_name : "";
    if (!name || name.length > 180) return [];
    return [{ name, description: String(entry.description || "").slice(0, 500) }];
  }).slice(0, 120);
}

export function readDescribedTools(value: Record<string, unknown>): McpTool[] {
  const direct = Array.isArray(value.tools) ? value.tools.map(item => ({ item, toolsetName: undefined as string | undefined })) : [];
  const grouped = Array.isArray(value.toolsets)
    ? (value.toolsets as Array<Record<string, unknown>>).flatMap(group => {
        const toolsetName = typeof group.name === "string" ? group.name : typeof group.toolset_name === "string" ? group.toolset_name : undefined;
        return Array.isArray(group.tools) ? group.tools.map(item => ({ item, toolsetName })) : [];
      })
    : [];
  return [...direct, ...grouped].flatMap(({ item, toolsetName }) => {
    if (!item || typeof item !== "object") return [];
    const entry = item as Record<string, unknown>;
    const shortName = typeof entry.name === "string" ? entry.name : typeof entry.qualified_name === "string" ? entry.qualified_name : "";
    if (!shortName || shortName.length > 240) return [];
    const name = shortName.includes(".") || !toolsetName ? shortName : `${toolsetName}.${shortName}`;
    return [{
      name,
      toolsetName: toolsetName || (name.includes(".") ? name.slice(0, name.lastIndexOf(".")) : undefined),
      description: String(entry.description || "").slice(0, 500),
      inputSchema: entry.inputSchema && typeof entry.inputSchema === "object" ? entry.inputSchema as Record<string, unknown>
        : entry.input_schema && typeof entry.input_schema === "object" ? entry.input_schema as Record<string, unknown> : {},
      annotations: entry.annotations && typeof entry.annotations === "object" ? entry.annotations as McpTool["annotations"] : undefined
    }];
  }).slice(0, 500);
}

export function mapOperationArguments(
  operation: UnrealStudioOperation,
  args: Record<string, unknown>,
  schema: Record<string, unknown>
): Record<string, unknown> {
  const properties = schema.properties && typeof schema.properties === "object"
    ? schema.properties as Record<string, Record<string, unknown>> : {};
  const mapped: Record<string, unknown> = {};
  const assign = (source: string, aliases: string[]) => {
    const key = aliases.find(alias => Object.prototype.hasOwnProperty.call(properties, alias));
    if (!key) throw new Error(`The selected Unreal tool schema has no supported ${source} field.`);
    mapped[key] = args[source];
  };
  if (operation === "scene.create") {
    assign("actorClass", ["actor_class", "actorClass", "class_path", "class_name", "actor_class_path"]);
    assign("name", ["name", "actor_name"]);
    assign("location", ["location", "world_location", "spawn_location"]);
  } else if (operation === "scene.transform") {
    assign("actorName", ["actor_name", "actorName", "target_actor", "object_name", "name"]);
    assign("location", ["location", "world_location", "new_location"]);
  }
  validateMcpArguments(mapped, schema);
  return mapped;
}

async function callMetaTool(session: Awaited<ReturnType<typeof createUnrealSession>>, name: string, args: Record<string, unknown>) {
  const response = await session.post("tools/call", { name, arguments: args });
  if (!response.result) throw new Error(`Unreal MCP ${name} returned no result.`);
  const unwrapped = unwrapToolResult(response.result);
  if (response.result.isError === true) throw new Error(`Unreal MCP ${name} failed: ${JSON.stringify(unwrapped).slice(0, 500)}`);
  return unwrapped;
}

async function discoverToolSearchCatalog(session: Awaited<ReturnType<typeof createUnrealSession>>) {
  const toolsetsResult = await callMetaTool(session, "list_toolsets", {});
  const toolsets = readToolsets(toolsetsResult);
  if (!toolsets.length) throw new Error("Unreal tool-search mode returned no readable toolsets.");
  const relevant = toolsets.filter(item => /actor|level|world|scene|object|editor/i.test(`${item.name} ${item.description}`))
    .filter(item => !/console|python|script|terminal|file|asset|material|blueprint|animation|render/i.test(`${item.name} ${item.description}`))
    .slice(0, 16);
  if (!relevant.length) throw new Error("No safe actor/scene toolsets were found in Unreal's tool-search catalog.");
  const described = await callMetaTool(session, "describe_toolsets", {
    toolset_names: relevant.map(item => item.name),
    include_schemas: true
  });
  return { toolsets, tools: readDescribedTools(described) };
}

export async function discoverUnrealMcp(endpoint = process.env.OMINI_UNREAL_MCP_URL?.trim() || "http://127.0.0.1:8000/mcp"): Promise<UnrealMcpDiscovery> {
  const session = await createUnrealSession(endpoint);
  const toolSearchMode = session.tools.some(tool => ["list_toolsets", "describe_toolsets", "describe_tools", "call_tool"].includes(tool.name));
  let toolsets: Array<{ name: string; description: string }> | undefined;
  let tools = session.tools;
  let note = "Connected. Omini exposes only configured, schema-checked scene operations and requires approval for every change.";
  if (toolSearchMode) {
    try {
      const catalog = await discoverToolSearchCatalog(session);
      toolsets = catalog.toolsets;
      tools = catalog.tools;
      note = `Connected in Epic Tool Search mode. Omini inspected ${toolsets.length} toolsets and ${tools.length} tool schemas; only its three bounded scene operations can be invoked.`;
    } catch (error) {
      note = error instanceof Error ? error.message : "Connected, but Epic's tool-search catalog could not be read.";
    }
  }
  return {
    connected: true, endpoint,
    serverInfo: (session.initialized.serverInfo as Record<string, unknown>) || {},
    protocolVersion: String(session.initialized.protocolVersion || session.protocolVersion),
    tools, toolCount: tools.length, toolSearchMode, toolsets, note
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
  const configuredToolName = process.env[TOOL_ENV[operation]]?.trim();
  if (configuredToolName && configuredToolName.length > 240) throw new Error("Configured Unreal tool name is too long.");
  const session = await createUnrealSession(endpoint);
  const toolSearchMode = session.tools.some(tool => tool.name === "call_tool");
  let tool: McpTool | undefined;
  let result: Record<string, unknown>;
  if (toolSearchMode) {
    const catalog = await discoverToolSearchCatalog(session);
    const candidates = catalog.tools.filter(item => isSafeUnrealToolForOperation(operation, item));
    tool = configuredToolName
      ? candidates.find(item => item.name === configuredToolName)
      : candidates.length === 1 ? candidates[0] : undefined;
    if (!tool) {
      const names = candidates.slice(0, 8).map(item => item.name).join(", ");
      throw new Error(configuredToolName
        ? `Configured Unreal tool "${configuredToolName}" was not found among safe tools returned by Tool Search.`
        : candidates.length > 1
          ? `Tool Search found multiple safe candidates. Set ${TOOL_ENV[operation]} to one exact tool name: ${names}`
          : "Tool Search found no tool whose name and description match this bounded operation.");
    }
    if (tool.inputSchema.type !== "object" || !tool.inputSchema.properties || typeof tool.inputSchema.properties !== "object") {
      throw new Error("The selected Unreal tool must publish a concrete object input schema.");
    }
    validateMcpArguments(args, tool.inputSchema);
    const mappedArgs = mapOperationArguments(operation, args, tool.inputSchema);
    const lastDot = tool.name.lastIndexOf(".");
    const toolsetName = tool.toolsetName || (lastDot > 0 ? tool.name.slice(0, lastDot) : "");
    const toolName = lastDot > 0 ? tool.name.slice(lastDot + 1) : tool.name;
    const callArgs = { ...(toolsetName ? { toolset_name: toolsetName } : {}), tool_name: toolName, arguments: mappedArgs };
    result = await callMetaTool(session, "call_tool", callArgs);
  } else {
    tool = session.tools.find(item => item.name === configuredToolName);
    if (!tool) throw new Error(`Configure ${TOOL_ENV[operation]} with the exact reviewed Unreal tool name from tools/list.`);
    if (!isSafeUnrealToolForOperation(operation, tool)) throw new Error("The configured Unreal tool does not match Omini's safe operation policy.");
    if (tool.inputSchema.type !== "object" || !tool.inputSchema.properties || typeof tool.inputSchema.properties !== "object") {
      throw new Error("The configured Unreal tool must publish a concrete object input schema.");
    }
    validateMcpArguments(args, tool.inputSchema);
    const response = await session.post("tools/call", { name: tool.name, arguments: args });
    if (!response.result) throw new Error("Unreal MCP returned no tool result.");
    if (response.result.isError === true) throw new Error(`Unreal MCP inspection failed: ${JSON.stringify(unwrapToolResult(response.result)).slice(0, 500)}`);
    result = response.result;
  }
  return result;
}
