export type QualityTier = 'low' | 'balanced' | 'high' | 'ultra';

export interface RenderBudget {
  tier: QualityTier;
  maxPixelRatio: number;
  shadowMapSize: 512 | 1024 | 2048 | 4096;
  enablePostProcessing: boolean;
  enableShadows: boolean;
  enableInstancing: boolean;
  lodBias: number;
  targetFrameMs: number;
}

const BUDGETS: Record<QualityTier, RenderBudget> = {
  low: { tier: 'low', maxPixelRatio: 1, shadowMapSize: 512, enablePostProcessing: false, enableShadows: false, enableInstancing: true, lodBias: 1.8, targetFrameMs: 33.3 },
  balanced: { tier: 'balanced', maxPixelRatio: 1.5, shadowMapSize: 1024, enablePostProcessing: false, enableShadows: true, enableInstancing: true, lodBias: 1.25, targetFrameMs: 20 },
  high: { tier: 'high', maxPixelRatio: 2, shadowMapSize: 2048, enablePostProcessing: true, enableShadows: true, enableInstancing: true, lodBias: 1, targetFrameMs: 16.7 },
  ultra: { tier: 'ultra', maxPixelRatio: 2, shadowMapSize: 4096, enablePostProcessing: true, enableShadows: true, enableInstancing: true, lodBias: 0.75, targetFrameMs: 11.1 },
};

export function getRenderBudget(tier: QualityTier): RenderBudget {
  return { ...BUDGETS[tier] };
}

export interface LodLevel { distance: number; detail: 'high' | 'medium' | 'low' | 'impostor' }

export function createLodPlan(boundsRadius: number, bias = 1): LodLevel[] {
  const radius = Number.isFinite(boundsRadius) ? Math.max(0.1, boundsRadius) : 1;
  const safeBias = Number.isFinite(bias) ? Math.max(0.25, Math.min(4, bias)) : 1;
  return [
    { distance: radius * 18 * safeBias, detail: 'high' },
    { distance: radius * 42 * safeBias, detail: 'medium' },
    { distance: radius * 90 * safeBias, detail: 'low' },
    { distance: radius * 180 * safeBias, detail: 'impostor' },
  ];
}

export interface InstanceCandidate { assetId: string; geometryKey: string; materialKey: string; transformKey?: string }
export interface InstanceBatch { key: string; assetIds: string[] }

/** Groups only compatible static assets; animated or uniquely transformed assets remain separate. */
export function groupInstancingCandidates(items: InstanceCandidate[]): InstanceBatch[] {
  const groups = new Map<string, string[]>();
  for (const item of items) {
    if (!item.assetId || !item.geometryKey || !item.materialKey || item.transformKey === 'animated') continue;
    const key = `${item.geometryKey}::${item.materialKey}`;
    const ids = groups.get(key) ?? [];
    ids.push(item.assetId);
    groups.set(key, ids);
  }
  return [...groups.entries()]
    .filter(([, ids]) => ids.length > 1)
    .map(([key, assetIds]) => ({ key, assetIds }));
}
