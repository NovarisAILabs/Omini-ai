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
      throw new Error("Omini Brain returned coordinates outside the bounded finite XYZ range of -10000 to 10000.");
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


export interface UnrealSceneComponentSummary {
  name: string;
  className?: string;
  relativeLocation?: number[];
}

export interface UnrealSceneActorSummary {
  name: string;
  className?: string;
  location?: number[];
  parentName?: string;
  attachedActorNames: string[];
  componentNames: string[];
  components: UnrealSceneComponentSummary[];
}

function finiteVector(value: unknown): number[] | undefined {
  if (!Array.isArray(value) || value.length !== 3 || value.some(item => typeof item !== "number" || !Number.isFinite(item))) return undefined;
  return value.slice(0, 3) as number[];
}

function readName(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim().slice(0, 96);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const key of ["name", "actor_name", "object_name", "label"]) {
      if (typeof record[key] === "string" && (record[key] as string).trim()) return (record[key] as string).trim().slice(0, 96);
    }
  }
  return undefined;
}

/** Extracts a bounded, display-safe actor and attachment inventory from common MCP JSON/text shapes. */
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
    const name = readName(record.name) || readName(record.actor_name);
    const className = [record.className, record.class_name, record.actorClass, record.actor_class, record.type]
      .find(item => typeof item === "string" && item.trim()) as string | undefined;
    const transform = record.transform && typeof record.transform === "object" ? record.transform as Record<string, unknown> : {};
    const location = finiteVector(record.location) || finiteVector(record.world_location) || finiteVector(transform.location) || finiteVector(transform.translation);
    const componentsRaw = Array.isArray(record.components) ? record.components : [];
    const components = componentsRaw.slice(0, 30).flatMap(component => {
      if (typeof component === "string" && component.trim()) return [{ name: component.trim().slice(0, 80) }];
      if (!component || typeof component !== "object") return [];
      const item = component as Record<string, unknown>;
      const componentName = readName(item.name) || readName(item.component_name);
      if (!componentName) return [];
      const componentClass = [item.className, item.class_name, item.type].find(v => typeof v === "string" && v.trim()) as string | undefined;
      const relativeTransform = item.relative_transform && typeof item.relative_transform === "object" ? item.relative_transform as Record<string, unknown> : {};
      const relativeLocation = finiteVector(item.relative_location) || finiteVector(relativeTransform.location) || finiteVector(relativeTransform.translation);
      return [{
        name: componentName.slice(0, 80),
        ...(componentClass ? { className: componentClass.slice(0, 100) } : {}),
        ...(relativeLocation ? { relativeLocation } : {})
      }];
    });
    const parentName = readName(record.parent) || readName(record.parent_actor) || readName(record.attach_parent) || readName(record.parentActor);
    const attachmentsRaw = Array.isArray(record.attached_actors) ? record.attached_actors : Array.isArray(record.children) ? record.children : Array.isArray(record.attachments) ? record.attachments : [];
    const attachedActorNames = [...new Set(attachmentsRaw.slice(0, 30).map(readName).filter((v): v is string => Boolean(v)))];
    const looksLikeActor = Boolean(name && ((typeof className === "string" && /actor/i.test(className)) || record.actor === true || record.is_actor === true || record.actor_name || record.actor_class || record.attached_actors || record.parent_actor || record.attach_parent || Array.isArray(record.components) || location));
    if (looksLikeActor && name && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      actors.push({
        name,
        ...(className ? { className: className.slice(0, 120) } : {}),
        ...(location ? { location } : {}),
        ...(parentName ? { parentName } : {}),
        attachedActorNames,
        componentNames: components.map(component => component.name),
        components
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
