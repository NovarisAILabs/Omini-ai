import { isLoopbackStudioEndpoint } from "../brain/softwareStudioAdapters";

type JsonRpcResponse = {
  jsonrpc?: string;
  id?: number | string | null;
  result?: Record<string, unknown>;
  error?: { code?: number; message?: string; data?: unknown };
};

type McpTool = {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
};

export function decodeMcpResponse(raw: string, contentType: string): JsonRpcResponse {
  if (contentType.includes("text/event-stream")) {
    const data = raw.split(/\r?\n/).filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim()).filter(Boolean).join("\n");
    if (!data) throw new Error("Unreal MCP returned an empty event stream.");
    return JSON.parse(data) as JsonRpcResponse;
  }
  if (!raw.trim()) return {};
  return JSON.parse(raw) as JsonRpcResponse;
}

export interface UnrealMcpDiscovery {
  connected: true;
  endpoint: string;
  serverInfo: Record<string, unknown>;
  protocolVersion: string;
  tools: Array<{ name: string; description: string; inputSchema: Record<string, unknown> }>;
  toolCount: number;
  note: string;
}

export async function discoverUnrealMcp(endpoint = process.env.OMINI_UNREAL_MCP_URL?.trim() || "http://127.0.0.1:8000/mcp"): Promise<UnrealMcpDiscovery> {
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
      body: JSON.stringify({
        jsonrpc: "2.0",
        ...(id === undefined ? {} : { id }),
        method,
        ...(params ? { params } : {})
      }),
      signal: AbortSignal.timeout(15_000)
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
    protocolVersion,
    capabilities: {},
    clientInfo: { name: "omini-ai-game-studio", version: "0.1.0" }
  });
  if (!initialized.result) throw new Error("Unreal MCP did not return an initialize result.");
  handshakeComplete = true;
  await post("notifications/initialized", undefined, true);
  const listed = await post("tools/list", {});
  const rawTools = Array.isArray(listed.result?.tools) ? listed.result.tools as McpTool[] : [];
  const tools = rawTools.filter((tool) => typeof tool.name === "string" && tool.name.length <= 160)
    .slice(0, 250).map((tool) => ({
      name: tool.name,
      description: String(tool.description || "").slice(0, 500),
      inputSchema: tool.inputSchema && typeof tool.inputSchema === "object" ? tool.inputSchema : {}
    }));
  return {
    connected: true,
    endpoint,
    serverInfo: (initialized.result.serverInfo as Record<string, unknown>) || {},
    protocolVersion: String(initialized.result.protocolVersion || protocolVersion),
    tools,
    toolCount: tools.length,
    note: "Connected for tool discovery. Omini does not execute raw upstream tools until a reviewed operation mapping and user approval are available."
  };
}
