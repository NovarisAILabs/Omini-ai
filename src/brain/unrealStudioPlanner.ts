export type UnrealStudioOperation = "scene.inspect" | "scene.create" | "scene.transform";

export interface UnrealStudioPlan {
  operation: UnrealStudioOperation;
  summary: string;
  arguments: Record<string, unknown>;
  requiresApproval: boolean;
}

const POINT_LIGHT_CLASS = "/Script/Engine.PointLight";

export function planUnrealStudioCommand(prompt: string): UnrealStudioPlan {
  const text = prompt.trim();
  if (!text || text.length > 240) throw new Error("Enter a command of 1–240 characters.");

  if (/\b(inspect|show|list|what(?:'s| is))\b.*\b(scene|level|actors|objects)\b|\b(scene|level)\b.*\b(inspect|overview|contents)\b/i.test(text)) {
    return {
      operation: "scene.inspect",
      summary: "Read the current level and its actors. No project changes.",
      arguments: {},
      requiresApproval: false
    };
  }

  if (/\b(create|add|spawn)\b.*\b(point\s*light|light)\b/i.test(text)) {
    return {
      operation: "scene.create",
      summary: "Create one point light at (0, 0, 200) in the active Unreal level.",
      arguments: { actorClass: POINT_LIGHT_CLASS, name: "Omini_PointLight", location: [0, 0, 200] },
      requiresApproval: true
    };
  }

  const move = text.match(/\b(move|set\s+location\s+of)\s+(?:actor\s+)?["']?([A-Za-z0-9_ -]{1,48}?)["']?\s+to\s+(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)/i);
  if (move) {
    const location = move.slice(3, 6).map(Number);
    if (location.some((value) => !Number.isFinite(value) || Math.abs(value) > 10000)) {
      throw new Error("Actor coordinates must be finite and between -10000 and 10000.");
    }
    return {
      operation: "scene.transform",
      summary: `Move actor "${move[2].trim()}" to (${location.join(", ")}).`,
      arguments: { actorName: move[2].trim(), location },
      requiresApproval: true
    };
  }

  throw new Error("I can currently plan three Unreal actions: inspect the scene, create a point light, or move a named actor to XYZ coordinates.");
}

export function validateUnrealStudioPlan(value: unknown): value is UnrealStudioPlan {
  if (!value || typeof value !== "object") return false;
  const plan = value as Record<string, unknown>;
  if (!["scene.inspect", "scene.create", "scene.transform"].includes(String(plan.operation))) return false;
  if (typeof plan.summary !== "string" || plan.summary.length > 240) return false;
  if (!plan.arguments || typeof plan.arguments !== "object" || Array.isArray(plan.arguments)) return false;
  return plan.requiresApproval === (plan.operation !== "scene.inspect");
}


export interface UnrealStudioAiDecision {
  operation: "scene.inspect" | "scene.create" | "scene.transform" | "unsupported";
  actorName?: string;
  location?: number[];
  clarification?: string;
}

/** Converts model output into Omini-owned operations. Model text never supplies MCP tool names or actor classes. */
export function normalizeAiUnrealDecision(value: unknown): UnrealStudioPlan {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Omini Brain returned an invalid command decision. Please rephrase the request.");
  }
  const decision = value as Record<string, unknown>;
  const operation = decision.operation;
  if (operation === "unsupported") {
    const clarification = typeof decision.clarification === "string" ? decision.clarification.trim().slice(0, 180) : "";
    throw new Error(clarification || "Omini Brain cannot safely map that request to a supported Unreal operation.");
  }
  if (operation === "scene.inspect") {
    return { operation, summary: "Read the current Unreal level and its actors. No project changes.", arguments: {}, requiresApproval: false };
  }
  if (operation === "scene.create") {
    return {
      operation,
      summary: "Create one Omini point light at (0, 0, 200) in the active Unreal level.",
      arguments: { actorClass: POINT_LIGHT_CLASS, name: "Omini_PointLight", location: [0, 0, 200] },
      requiresApproval: true
    };
  }
  if (operation === "scene.transform") {
    const actorName = typeof decision.actorName === "string" ? decision.actorName.trim() : "";
    const location = decision.location;
    if (!/^[A-Za-z0-9_ -]{1,48}$/.test(actorName)) throw new Error("Omini Brain needs one clear actor name before it can prepare a move.");
    if (!Array.isArray(location) || location.length !== 3 || location.some(n => typeof n !== "number" || !Number.isFinite(n) || Math.abs(n) > 10000)) {
      throw new Error("Omini Brain returned invalid coordinates. Use three finite XYZ values between -10000 and 10000.");
    }
    return {
      operation,
      summary: `Move actor "${actorName}" to (${location.join(", ")}).`,
      arguments: { actorName, location },
      requiresApproval: true
    };
  }
  throw new Error("Omini Brain selected an unsupported Unreal operation. No editor action was prepared.");
}


export function isActorPresentInSceneContext(actorName: string, sceneContext: string): boolean {
  const candidate = actorName.trim();
  if (!candidate) return false;
  const escaped = candidate.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9_])${escaped}(?=$|[^a-z0-9_])`, "i").test(sceneContext);
}


export interface UnrealSceneActorSummary {
  name: string;
  className?: string;
  location?: number[];
  componentNames: string[];
}

function finiteVector(value: unknown): number[] | undefined {
  if (!Array.isArray(value) || value.length !== 3 || value.some(item => typeof item !== "number" || !Number.isFinite(item))) return undefined;
  return value.slice(0, 3) as number[];
}

/** Extracts a small, display-safe actor inventory from common MCP JSON/text result shapes. */
export function extractUnrealSceneInventory(value: unknown): UnrealSceneActorSummary[] {
  const actors: UnrealSceneActorSummary[] = [];
  const seen = new Set<string>();
  const visit = (node: unknown, depth: number): void => {
    if (depth > 8 || actors.length >= 100) return;
    if (typeof node === "string") {
      const trimmed = node.trim();
      if ((trimmed.startsWith("{") || trimmed.startsWith("[")) && trimmed.length <= 200_000) {
        try { visit(JSON.parse(trimmed), depth + 1); } catch { /* Plain MCP text is not an actor record. */ }
      }
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node.slice(0, 200)) visit(item, depth + 1);
      return;
    }
    if (!node || typeof node !== "object") return;
    const record = node as Record<string, unknown>;
    const name = typeof record.name === "string" ? record.name.trim() : typeof record.actor_name === "string" ? record.actor_name.trim() : "";
    const className = [record.className, record.class_name, record.actorClass, record.actor_class, record.type]
      .find(item => typeof item === "string" && item.trim()) as string | undefined;
    const transform = record.transform && typeof record.transform === "object" ? record.transform as Record<string, unknown> : {};
    const location = finiteVector(record.location) || finiteVector(record.world_location) || finiteVector(transform.location) || finiteVector(transform.translation);
    const componentsRaw = Array.isArray(record.components) ? record.components : [];
    const componentNames = componentsRaw.slice(0, 30).map(component => {
      if (typeof component === "string") return component.slice(0, 80);
      if (component && typeof component === "object") {
        const item = component as Record<string, unknown>;
        const componentName = typeof item.name === "string" ? item.name : typeof item.component_name === "string" ? item.component_name : "";
        return componentName.slice(0, 80);
      }
      return "";
    }).filter(Boolean);
    const looksLikeActor = Boolean(name && (className || location || Array.isArray(record.components) || record.actor === true || record.is_actor === true));
    if (looksLikeActor && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      actors.push({
        name: name.slice(0, 96),
        ...(className ? { className: className.slice(0, 120) } : {}),
        ...(location ? { location } : {}),
        componentNames
      });
    }
    for (const [key, child] of Object.entries(record).slice(0, 80)) {
      if (["content", "text", "result", "data", "actors", "items", "objects", "entities", "scene", "level"].includes(key.toLowerCase()) || (child && typeof child === "object")) {
        visit(child, depth + 1);
      }
    }
  };
  visit(value, 0);
  return actors;
}
