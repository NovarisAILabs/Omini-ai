import * as THREE from 'three';
import { inferAssetIntelligence, type AssetIntelligence } from './assetIntelligence';

export interface ImportedAssetEvidence {
  name: string;
  category?: string;
  tags?: string[];
  animationNames?: string[];
  nodeNames?: string[];
  meshCount?: number;
  skinnedMeshCount?: number;
  boneCount?: number;
  vertexCount?: number;
  bounds?: { width: number; height: number; depth: number };
}

export interface ImportedAssetUnderstanding {
  evidence: ImportedAssetEvidence;
  intelligence: AssetIntelligence;
  capabilities: Array<{ id: string; confidence: number; evidence: string[] }>;
  confidence: number;
  warnings: string[];
}

interface CapabilityRule {
  id: string;
  patterns: RegExp[];
  requires?: (evidence: ImportedAssetEvidence) => boolean;
  structuralWeight?: number;
}

const RULES: CapabilityRule[] = [
  { id: 'physics.collider', patterns: [/\b(collision|collider|solid|obstacle|wall|building|rock|prop|vehicle|character|animal)\b/i] },
  { id: 'physics.dynamic', patterns: [/\b(movable|dynamic|loose|pushable|falling|debris|crate|barrel|ball)\b/i] },
  { id: 'interaction.inspect', patterns: [/\b(prop|object|asset|furniture|machine|terminal|sign|chest)\b/i] },
  { id: 'interaction.open', patterns: [/\b(door|gate|hatch|lid|drawer|window)\b/i] },
  { id: 'interaction.drive', patterns: [/\b(car|vehicle|truck|bus|motorcycle|boat|aircraft|tractor)\b/i] },
  { id: 'character.navigation', patterns: [/\b(character|human|person|npc|animal|dog|cat|horse|cow|bird)\b/i], requires: e => (e.skinnedMeshCount || 0) > 0 || (e.boneCount || 0) > 0, structuralWeight: 0.25 },
  { id: 'animation.playback', patterns: [], requires: e => (e.animationNames?.length || 0) > 0, structuralWeight: 0.9 },
  { id: 'animation.skeletal', patterns: [], requires: e => (e.skinnedMeshCount || 0) > 0 && (e.boneCount || 0) > 0, structuralWeight: 0.95 },
  { id: 'vehicle.wheel-candidates', patterns: [/\b(vehicle|car|truck|bus|tractor)\b/i], requires: e => (e.nodeNames || []).some(n => /wheel|tire|tyre/i.test(n)), structuralWeight: 0.9 },
  { id: 'environment.foliage', patterns: [/\b(tree|plant|foliage|bush|palm|pine)\b/i] },
  { id: 'interaction.hinge-candidate', patterns: [/\b(door|gate|hatch)\b/i], requires: e => (e.nodeNames || []).length > 1, structuralWeight: 0.35 },
];

function scoreRule(rule: CapabilityRule, evidence: ImportedAssetEvidence, haystack: string) {
  const matches = rule.patterns.some(pattern => pattern.test(haystack));
  const structural = rule.requires?.(evidence) ?? false;
  if (rule.requires && !structural && !matches) return 0;
  if (!matches && !structural) return 0;
  return Math.min(0.99, (matches ? 0.72 : 0) + (structural ? rule.structuralWeight || 0.18 : 0));
}

/** Extracts reusable structural facts from any Three.js-imported model. */
export function inspectImportedAsset(
  root: THREE.Object3D,
  name: string,
  metadata: { category?: string; tags?: string[] } = {},
  animationNames: string[] = [],
): ImportedAssetEvidence {
  const nodeNames: string[] = [];
  let meshCount = 0;
  let skinnedMeshCount = 0;
  let boneCount = 0;
  let vertexCount = 0;
  root.traverse(node => {
    if (node.name) nodeNames.push(node.name);
    if ((node as THREE.Bone).isBone) boneCount++;
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh) {
      meshCount++;
      if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) skinnedMeshCount++;
      const position = mesh.geometry?.getAttribute('position');
      if (position) vertexCount += position.count;
    }
  });
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  return {
    name,
    category: metadata.category,
    tags: metadata.tags || [],
    animationNames: [...animationNames],
    nodeNames,
    meshCount,
    skinnedMeshCount,
    boneCount,
    vertexCount,
    bounds: { width: size.x, height: size.y, depth: size.z },
  };
}

/** Infers only capabilities supported by metadata or inspectable model structure. */
export function understandImportedAsset(evidence: ImportedAssetEvidence): ImportedAssetUnderstanding {
  const haystack = [
    evidence.name, evidence.category || '', ...(evidence.tags || []),
    ...(evidence.nodeNames || []), ...(evidence.animationNames || []),
  ].join(' ').replace(/[_-]+/g, ' ').toLowerCase();
  const intelligence = inferAssetIntelligence(evidence.name, evidence.category || '', evidence.tags || []);
  const capabilities = RULES.map(rule => {
    const confidence = scoreRule(rule, evidence, haystack);
    return confidence >= 0.5
      ? { id: rule.id, confidence, evidence: [
          ...(rule.patterns.some(pattern => pattern.test(haystack)) ? ['semantic metadata or node-name match'] : []),
          ...(rule.requires?.(evidence) ? ['verified structural evidence'] : []),
        ] }
      : null;
  }).filter((item): item is NonNullable<typeof item> => item !== null);
  const warnings: string[] = [];
  if (!evidence.meshCount) warnings.push('No mesh geometry was detected; physics bounds may be unavailable.');
  if (intelligence.kind === 'character' || intelligence.kind === 'animal') {
    if (!(evidence.skinnedMeshCount || evidence.boneCount)) warnings.push('No skeletal rig was detected; autonomous skeletal animation is not confirmed.');
  }
  if (intelligence.kind === 'vehicle' && !(evidence.nodeNames || []).some(n => /wheel|tire|tyre/i.test(n))) {
    warnings.push('No wheel nodes were detected; vehicle driving capability is not confirmed.');
  }
  const confidence = capabilities.length
    ? capabilities.reduce((sum, item) => sum + item.confidence, 0) / capabilities.length
    : 0.2;
  return { evidence, intelligence, capabilities, confidence, warnings };
}
