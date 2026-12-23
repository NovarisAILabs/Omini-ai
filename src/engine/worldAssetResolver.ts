import type { ImportedGlbAsset, WorldStructure } from '../lib/types';

const STOP_WORDS = new Set(['asset', 'model', 'structure', 'object', 'real', '3d', 'the', 'and', 'for']);

function tokens(value: string): Set<string> {
  return new Set(
    value.toLowerCase()
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .split(/\s+/)
      .filter((word) => word.length > 2 && !STOP_WORDS.has(word)),
  );
}

const ARCHETYPE_TERMS: Record<WorldStructure['archetype'], string[]> = {
  monolith: ['monolith', 'obelisk', 'stone', 'pillar'],
  spire: ['spire', 'tower', 'observatory', 'lighthouse'],
  shrine: ['shrine', 'temple', 'altar', 'sanctuary'],
  arch: ['arch', 'gateway', 'gate', 'bridge'],
  mech: ['mech', 'robot', 'biped', 'machine'],
  starship: ['starship', 'spaceship', 'spacecraft', 'ship', 'fighter'],
  ruin: ['ruin', 'rubble', 'ancient', 'broken'],
  pillar: ['pillar', 'column', 'monument'],
  beacon: ['beacon', 'signal', 'lighthouse', 'tower'],
};

/** Deterministically selects a local imported model using the AI-authored asset query and structure context. */
export function resolveWorldStructureAsset(
  structure: WorldStructure,
  assets: ImportedGlbAsset[],
): ImportedGlbAsset | undefined {
  if (!assets.length) return undefined;
  const query = structure.assetQuery?.trim() || '';
  const wanted = tokens([query, structure.name, ...ARCHETYPE_TERMS[structure.archetype]].join(' '));
  if (!wanted.size) return undefined;

  let best: { asset: ImportedGlbAsset; score: number } | undefined;
  for (const asset of assets) {
    const searchable = [
      asset.name,
      asset.source?.category || '',
      ...(asset.source?.tags || []),
      ...(asset.source?.authors || []),
    ].join(' ');
    const available = tokens(searchable);
    let score = 0;
    for (const word of wanted) if (available.has(word)) score += query && tokens(query).has(word) ? 3 : 1;
    if (query && available.size && searchable.toLowerCase().includes(query.toLowerCase())) score += 5;
    if (!best || score > best.score) best = { asset, score };
  }
  // Avoid replacing a procedural landmark with an unrelated model on a weak keyword coincidence.
  return best && best.score >= 3 ? best.asset : undefined;
}
