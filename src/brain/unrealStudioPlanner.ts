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
