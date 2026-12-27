import type { ImportedGlbAsset } from '../lib/types';

const MAX_AUTO_MODEL_BYTES = 18 * 1024 * 1024;

interface CatalogItem {
  id: string;
  name: string;
  category: string;
  tags: string[];
  authors: string[];
  sourceUrl: string;
}

interface NormalizedModel {
  id: string;
  providerAssetId: string;
  name: string;
  format: string;
  byteSize?: number;
  sourceUrl: string;
  license: { spdxId?: string; commercialUseAllowed?: boolean; modificationAllowed?: boolean; redistributionAllowed?: boolean };
  attributionText: string;
  metadata: { category?: string; tags?: string[]; authors?: string[] };
  status: string;
}

export interface ResolvedWorldAsset {
  asset: ImportedGlbAsset;
  blob: Blob;
}

function tokenSet(value: string): Set<string> {
  return new Set(value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(/\s+/).filter(token => token.length > 2));
}

function scoreCatalogItem(item: CatalogItem, query: string): number {
  const wanted = tokenSet(query);
  const available = tokenSet([item.name, item.category, ...item.tags].join(' '));
  let score = 0;
  for (const token of wanted) if (available.has(token)) score += 2;
  if (item.name.toLowerCase().includes(query.toLowerCase())) score += 4;
  return score;
}

async function readBoundedBlob(response: Response, maxBytes: number, signal?: AbortSignal): Promise<Blob> {
  const declared = Number(response.headers.get('content-length') || 0);
  if (declared > maxBytes) throw new Error('Model exceeds the automatic world-import size budget.');
  if (!response.body) {
    const blob = await response.blob();
    if (blob.size > maxBytes) throw new Error('Model exceeds the automatic world-import size budget.');
    return blob;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      if (signal?.aborted) throw new DOMException('Asset resolution was cancelled.', 'AbortError');
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error('Model exceeded the automatic world-import size budget.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const parts = chunks.map((chunk) => {
    const buffer = new ArrayBuffer(chunk.byteLength);
    new Uint8Array(buffer).set(chunk);
    return buffer;
  });
  return new Blob(parts, { type: 'model/gltf-binary' });
}

/**
 * Best-effort CC0 Poly Haven resolution for one missing world landmark.
 * It is deliberately bounded for mobile: one GLB, maximum 18 MiB, no arbitrary remote URLs.
 */
export async function resolvePolyHavenWorldAsset(
  query: string,
  signal?: AbortSignal,
  maxBytes = MAX_AUTO_MODEL_BYTES,
): Promise<ResolvedWorldAsset | null> {
  const cleaned = query.trim().replace(/[\r\n\t]/g, ' ').slice(0, 100);
  if (cleaned.length < 3) return null;
  const searchResponse = await fetch(`/api/assets/polyhaven/models?q=${encodeURIComponent(cleaned)}`, {
    signal, headers: { Accept: 'application/json' },
  });
  if (!searchResponse.ok) throw new Error(`Poly Haven search failed (${searchResponse.status}).`);
  const search = await searchResponse.json() as { items?: CatalogItem[] };
  const candidates = (search.items || [])
    .filter(item => item && /^[a-zA-Z0-9_-]{1,100}$/.test(item.id))
    .map(item => ({ item, score: scoreCatalogItem(item, cleaned) }))
    .filter(entry => entry.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  for (const candidate of candidates) {
    const metadataResponse = await fetch(`/api/assets/polyhaven/models/${encodeURIComponent(candidate.item.id)}`, {
      signal, headers: { Accept: 'application/json' },
    });
    if (!metadataResponse.ok) continue;
    const metadata = await metadataResponse.json() as { asset?: NormalizedModel; importAvailable?: boolean };
    const record = metadata.asset;
    if (!metadata.importAvailable || !record || record.status !== 'ready-to-import' || record.format !== 'glb') continue;
    if (record.byteSize && record.byteSize > maxBytes) continue;
    if (record.license?.spdxId !== 'CC0-1.0' || record.license.commercialUseAllowed !== true ||
        record.license.modificationAllowed !== true || record.license.redistributionAllowed !== true) continue;

    const downloadResponse = await fetch(`/api/assets/polyhaven/models/${encodeURIComponent(candidate.item.id)}/download`, {
      signal, headers: { Accept: 'model/gltf-binary' },
    });
    if (!downloadResponse.ok) continue;
    const blob = await readBoundedBlob(downloadResponse, maxBytes, signal);
    if (blob.size < 20) continue;
    const header = new DataView(await blob.slice(0, 12).arrayBuffer());
    if (header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2 || header.getUint32(8, true) !== blob.size) continue;

    const asset: ImportedGlbAsset = {
      id: record.id,
      name: record.name,
      url: URL.createObjectURL(blob),
      scale: 1,
      position: [0, 0, 0],
      source: {
        providerId: 'polyhaven',
        providerAssetId: record.providerAssetId,
        sourceUrl: record.sourceUrl,
        licenseId: 'CC0-1.0',
        attributionText: record.attributionText || '3D assets from Poly Haven (https://polyhaven.com).',
        ...(record.metadata.authors?.length ? { authors: record.metadata.authors } : {}),
        ...(record.metadata.category ? { category: record.metadata.category } : {}),
        ...(record.metadata.tags?.length ? { tags: record.metadata.tags } : {}),
      },
    };
    return { asset, blob };
  }
  return null;
}
