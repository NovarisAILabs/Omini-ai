import * as THREE from 'three';
import { inspectImportedAsset } from './universalAssetIntelligence';
import { understandImportedAsset } from './universalAssetIntelligence';
import { buildUniversalAssetRuntimePlan } from './universalAssetRuntime';
import { validateImportedAssetRuntime } from './assetRuntimeValidation';

/** Single entry point for analysing any imported model; no per-category pipeline required. */
export function analyzeImportedAssetRuntime(
  root: THREE.Object3D,
  name: string,
  metadata: { category?: string; tags?: string[] } = {},
  animationNames: string[] = [],
) {
  const evidence = inspectImportedAsset(root, name, metadata, animationNames);
  const understanding = understandImportedAsset(evidence);
  const plan = buildUniversalAssetRuntimePlan(understanding);
  const validation = validateImportedAssetRuntime(plan);
  return {
    evidence,
    understanding,
    plan,
    validation,
    ready: validation.valid && plan.physics.confidence >= 0.5,
    summary: {
      kind: understanding.intelligence.kind,
      capabilityCount: understanding.capabilities.length,
      readyAdapterCount: validation.readyAdapters.length,
      warningCount: validation.warnings.length,
      confidence: understanding.confidence,
      physicsConfidence: plan.physics.confidence,
    },
  };
}
