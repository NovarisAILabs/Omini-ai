import crypto from "node:crypto";
import express, { type Request, type Response, type NextFunction } from "express";
import http from "node:http";
import { z } from "zod";
import { discoverUnrealMcp, executeApprovedUnrealOperation } from "./unrealMcpClient";
import { validateUnrealStudioPlan } from "../brain/unrealStudioPlanner";

const PORT = Number(process.env.OMINI_STUDIO_BRIDGE_PORT) || 43127;
const BLENDER_ENDPOINT = "http://127.0.0.1:43128";
const BRIDGE_TOKEN = process.env.OMINI_STUDIO_BRIDGE_TOKEN?.trim() || "";
const BLENDER_TOKEN = process.env.OMINI_BLENDER_BRIDGE_TOKEN?.trim() || "";
const DEFAULT_ORIGINS = [
  "http://localhost:3000", "http://127.0.0.1:3000",
  "http://localhost:5173", "http://127.0.0.1:5173"
];
const ALLOWED_ORIGINS = new Set([
  ...DEFAULT_ORIGINS,
  ...(process.env.OMINI_STUDIO_ALLOWED_ORIGINS || "").split(",").map((value) => value.trim()).filter(Boolean)
]);

const vectorSchema = z.tuple([z.number().finite().min(-10000).max(10000), z.number().finite().min(-10000).max(10000), z.number().finite().min(-10000).max(10000)]);
const BlenderCommandSchema = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("scene.inspect") }),
  z.object({
    operation: z.literal("scene.create"),
    primitive: z.enum(["CUBE", "UV_SPHERE", "CYLINDER", "CONE", "TORUS"]),
    name: z.string().trim().min(1).max(48).optional(),
    location: vectorSchema.optional(),
    approved: z.literal(true)
  }),
  z.object({
    operation: z.literal("scene.transform"),
    name: z.string().trim().min(1).max(64),
    location: vectorSchema.optional(),
    rotation: vectorSchema.optional(),
    scale: z.tuple([z.number().min(0.01).max(100), z.number().min(0.01).max(100), z.number().min(0.01).max(100)]).optional(),
    approved: z.literal(true)
  }),
  z.object({ operation: z.literal("mesh.validate"), name: z.string().trim().min(1).max(64).optional() }),
  z.object({ operation: z.literal("asset.export"), filename: z.string().regex(/^[A-Za-z0-9_-]{1,64}\.glb$/i), approved: z.literal(true) }),
  z.object({ operation: z.literal("asset.import"), filename: z.string().regex(/^[A-Za-z0-9_-]{1,64}\.glb$/i), approved: z.literal(true) })
]);

function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function createBridgeApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "32kb" }));
  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      res.status(403).json({ error: "This browser origin is not allowed to use the local Omini bridge." });
      return;
    }
    if (!origin && req.path !== "/mcp/blender" && req.path !== "/health") {
      res.status(403).json({ error: "A permitted browser origin is required." });
      return;
    }
    if (origin) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
    }
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.setHeader("Access-Control-Allow-Private-Network", "true");
    if (req.method === "OPTIONS") { res.status(204).end(); return; }
    next();
  });

  app.get("/health", (_req, res) => res.json({
    service: "omini-software-studio-bridge",
    version: "0.1.0",
    localOnly: true,
    tokenConfigured: Boolean(BRIDGE_TOKEN),
    blenderTokenConfigured: Boolean(BLENDER_TOKEN)
  }));

  app.use("/api", (req: Request, res: Response, next: NextFunction) => {
    if (!BRIDGE_TOKEN) {
      res.status(503).json({ error: "Set OMINI_STUDIO_BRIDGE_TOKEN before enabling software connections." });
      return;
    }
    const authorization = req.headers.authorization || "";
    const supplied = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!safeEqual(supplied, BRIDGE_TOKEN)) {
      res.status(401).json({ error: "The local bridge token is missing or incorrect." });
      return;
    }
    next();
  });


  app.use("/mcp", (req: Request, res: Response, next: NextFunction) => {
    if (!BRIDGE_TOKEN) {
      res.status(503).json({ error: "Set OMINI_STUDIO_BRIDGE_TOKEN before enabling the Blender MCP endpoint." });
      return;
    }
    const authorization = req.headers.authorization || "";
    const supplied = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!safeEqual(supplied, BRIDGE_TOKEN)) {
      res.status(401).json({ error: "The local bridge token is missing or incorrect." });
      return;
    }
    next();
  });

  // Omini exposes a small read-only MCP surface for Blender. Mutations remain
  // in the Studio UI where a human click is the approval boundary.
  app.post("/mcp/blender", async (req, res) => {
    const id = req.body?.id;
    const method = String(req.body?.method || "");
    const rpcError = (code: number, message: string) => res.json({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });
    if (req.body?.jsonrpc !== "2.0" || typeof method !== "string") {
      rpcError(-32600, "Invalid JSON-RPC request.");
      return;
    }
    if (method === "notifications/initialized" || method.startsWith("notifications/")) {
      res.status(202).end();
      return;
    }
    if (method === "initialize") {
      res.json({
        jsonrpc: "2.0", id,
        result: {
          protocolVersion: "2025-03-26",
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "omini-blender-safe-mcp", version: "0.1.0" }
        }
      });
      return;
    }
    if (method === "tools/list") {
      res.json({
        jsonrpc: "2.0", id,
        result: { tools: [
          { name: "blender_scene_inspect", description: "Read the active Blender scene and object transforms. Read-only.", inputSchema: { type: "object", properties: {}, additionalProperties: false } },
          { name: "blender_mesh_validate", description: "Read basic mesh topology and dimensions for the active or named mesh. Read-only.", inputSchema: { type: "object", properties: { name: { type: "string", maxLength: 64 } }, additionalProperties: false } }
        ] }
      });
      return;
    }
    if (method !== "tools/call") {
      rpcError(-32601, "Method not found.");
      return;
    }
    const name = String(req.body?.params?.name || "");
    const args = req.body?.params?.arguments && typeof req.body.params.arguments === "object" ? req.body.params.arguments : {};
    const command = name === "blender_scene_inspect"
      ? { operation: "scene.inspect" }
      : name === "blender_mesh_validate"
        ? { operation: "mesh.validate", ...(typeof args.name === "string" ? { name: args.name } : {}) }
        : null;
    if (!command) {
      rpcError(-32602, "Only the read-only Blender tools listed by this server are available.");
      return;
    }
    if (!BLENDER_TOKEN) {
      rpcError(-32000, "Set OMINI_BLENDER_BRIDGE_TOKEN and configure the same token in Blender.");
      return;
    }
    try {
      const response = await fetch(`${BLENDER_ENDPOINT}/v1/command`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Omini-Blender-Token": BLENDER_TOKEN },
        body: JSON.stringify(command),
        signal: AbortSignal.timeout(20_000)
      });
      const payload = await response.json().catch(() => ({ error: "Blender returned an unreadable response." }));
      if (!response.ok) {
        res.json({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(payload) }], isError: true } });
        return;
      }
      res.json({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(payload) }], isError: false } });
    } catch (error) {
      res.json({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: error instanceof Error ? error.message : "Blender MCP tool failed." }], isError: true } });
    }
  });

  app.get("/api/status", (_req, res) => res.json({
    ready: true,
    localOnly: true,
    unreal: { endpoint: process.env.OMINI_UNREAL_MCP_URL?.trim() || "http://127.0.0.1:8000/mcp", transport: "streamable-http" },
    blender: { endpoint: BLENDER_ENDPOINT, transport: "restricted-local-addon", tokenConfigured: Boolean(BLENDER_TOKEN) }
  }));

  app.post("/api/unreal/connect", async (_req, res) => {
    try {
      res.json(await discoverUnrealMcp());
    } catch (error) {
      res.status(502).json({ connected: false, error: error instanceof Error ? error.message : "Could not connect to Unreal MCP." });
    }
  });

  app.post("/api/unreal/execute", async (req, res) => {
    const { operation, arguments: operationArguments, approved } = req.body || {};
    const plan = {
      operation,
      summary: typeof req.body?.summary === "string" ? req.body.summary : "",
      arguments: operationArguments && typeof operationArguments === "object" ? operationArguments : {},
      requiresApproval: operation !== "scene.inspect"
    };
    if (!validateUnrealStudioPlan(plan)) {
      res.status(400).json({ error: "Invalid Omini Unreal operation plan." });
      return;
    }
    if (plan.requiresApproval && approved !== true) {
      res.status(403).json({ error: "This scene change requires a separate explicit approval." });
      return;
    }
    try {
      const result = await executeApprovedUnrealOperation(
        plan.operation,
        plan.arguments,
        approved === true
      );
      res.json({ ok: true, operation: plan.operation, result });
    } catch (error) {
      res.status(502).json({ ok: false, operation: plan.operation, error: error instanceof Error ? error.message : "Unreal operation failed." });
    }
  });

  app.get("/api/blender/status", async (_req, res) => {
    try {
      const response = await fetch(`${BLENDER_ENDPOINT}/health`, { signal: AbortSignal.timeout(2500) });
      const data = await response.json().catch(() => ({}));
      res.status(response.ok ? 200 : 502).json({ connected: response.ok, ...(data as object) });
    } catch {
      res.status(503).json({ connected: false, error: "Blender add-on is not responding on 127.0.0.1:43128." });
    }
  });

  app.post("/api/blender/command", async (req, res) => {
    if (!BLENDER_TOKEN) {
      res.status(503).json({ error: "Set OMINI_BLENDER_BRIDGE_TOKEN and the same token in Blender add-on preferences." });
      return;
    }
    const parsed = BlenderCommandSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid or unsupported Blender operation.", details: parsed.error.issues.slice(0, 5) });
      return;
    }
    try {
      const response = await fetch(`${BLENDER_ENDPOINT}/v1/command`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Omini-Blender-Token": BLENDER_TOKEN },
        body: JSON.stringify(parsed.data),
        signal: AbortSignal.timeout(20_000)
      });
      const payload = await response.json().catch(() => ({ error: "Blender returned an unreadable response." }));
      res.status(response.status).json(payload);
    } catch (error) {
      res.status(502).json({ error: error instanceof Error ? error.message : "Blender command failed." });
    }
  });

  return app;
}

export function startSoftwareStudioBridge(): http.Server {
  const app = createBridgeApp();
  const server = http.createServer(app);
  server.on("request", (req, res) => {
    if (!isLoopbackAddress(req.socket.remoteAddress || "")) {
      res.statusCode = 403;
      res.end("Local connections only.");
    }
  });
  server.listen(PORT, "127.0.0.1", () => {
    console.log(`Omini Software Studio Bridge listening on http://127.0.0.1:${PORT}`);
  });
  return server;
}
