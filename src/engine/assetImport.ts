import type { AssetLicenseRecord } from './assetProviders';
import { createAssetProvenance, type AssetProvenance } from './assetProvenance';

export type ImportedAssetFormat = 'glb' | 'gltf' | 'hdr' | 'exr' | 'jpg' | 'png' | 'unknown';
export type AssetImportStatus = 'catalogued' | 'ready-to-import' | 'imported' | 'processing' | 'failed';

export interface NormalizedAssetRecord {
  id: string;
  providerId: string;
  providerAssetId: string;
  name: string;
  kind: 'model' | 'texture' | 'hdri' | 'audio' | 'animation' | 'environment';
  format: ImportedAssetFormat;
  sourceUrl: string;
  downloadUrl?: string;
  previewUrl?: string;
  byteSize?: number;
  checksum?: { algorithm: 'md5' | 'sha1' | 'sha256'; value: string };
  license: AssetLicenseRecord;
  attributionText: string;
  status: AssetImportStatus;
  metadata: {
    category?: string;
    tags?: string[];
    authors?: string[];
    publishedAt?: number;
  };
  importedAt?: string;
  provenance?: AssetProvenance;
}

const MAX_ASSET_URL_LENGTH = 2048;
const MAX_IMPORT_BYTES = 250 * 1024 * 1024;

export function isTrustedPolyHavenDownload(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > MAX_ASSET_URL_LENGTH) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && (url.hostname === 'dl.polyhaven.org' || url.hostname.endsWith('.polyhaven.org') || url.hostname === 'cdn.polyhaven.com');
  } catch {
    return false;
  }
}

mport type { AssetLicenseRecord } from './assetProviders';
import { createAssetProvenance, type AssetProvenance } from './assetProvenance';

export type ImportedAssetFormat = 'glb' | 'gltf' | 'hdr' | 'exr' | 'jpg' | 'png' | 'unknown';
export type AssetImportStatus = 'catalogued' | 'ready-to-import' | 'imported' | 'processing' | 'failed';

export interface NormalizedAssetRecord {
  id: string;
  providerId: string;
  providerAssetId: string;
  name: string;
  kind: 'model' | 'texture' | 'hdri' | 'audio' | 'animation' | 'environment';
  format: ImportedAssetFormat;
  sourceUrl: string;
  downloadUrl?: string;
  previewUrl?: string;
  byteSize?: number;
  checksum?: { algorithm: 'md5' | 'sha1' | 'sha256'; value: string };
  license: AssetLicenseRecord;
  attributionText: string;
  status: AssetImportStatus;
  metadata: {
    category?: string;
    tags?: string[];
    authors?: string[];
    publishedAt?: number;
  };
  importedAt?: string;
  provenance?: AssetProvenance;
}

const MAX_ASSET_URL_LENGTH = 2048;
const MAX_IMPORT_BYTES = 250 * 1024 * 1024;

export function isTrustedPolyHavenDownload(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > MAX_ASSET_URL_LENGTH) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && (url.hostname === 'dl.polyhaven.org' || url.hostname.endsWith('.polyhaven.org') || url.hostname === 'cdn.polyhaven.com');
  } catch {
    return false;
  }
}

export function normalizePolyHavenModel(input: {
  id: string;
  name: string;
  sourceUrl: string;
  previewUrl?: string;
  category?: string;
  tags?: string[];
  authors?: string[];
  publishedAt?: number;
  download?: { url: string; size?: number; md5?: string; format: 'glb' | 'gltf' };
}): NormalizedAssetRecord {
  const validDownload = input.download && isTrustedPolyHavenDownload(input.download.url)
    && (!input.download.size || (Number.isFinite(input.download.size) && input.download.size > 0 && input.download.size <= MAX_IMPORT_BYTES));
  const record: NormalizedAssetRecord = {
    id: `polyhaven:${input.id}`,
    providerId: 'polyhaven',
    providerAssetId: input.id,
    name: input.name.slice(0, 160),
    kind: 'model',
    format: validDownload ? input.download!.format : 'unknown',
    sourceUrl: input.sourceUrl,
    ...(validDownload ? {
      downloadUrl: input.download!.url,
      ...(input.download!.size ? { byteSize: input.download!.size } : {}),
      ...(input.download!.md5 ? { checksum: { algorithm: 'md5' as const, value: input.download!.md5 } } : {}),
    } : {}),
    ...(input.previewUrl && isTrustedPolyHavenDownload(input.previewUrl) ? { previewUrl: input.previewUrl } : {}),
    license: {
      spdxId: 'CC0-1.0',
      name: 'Creative Commons Zero v1.0 Universal',
      url: 'https://creativecommons.org/publicdomain/zero/1.0/',
      attributionRequired: false,
      commercialUseAllowed: true,
      modificationAllowed: true,
      redistributionAllowed: true,
      verifiedAt: new Date().toISOString(),
      verifiedBy: 'Poly Haven published API terms',
    },
    attributionText: '3D assets from Poly Haven (https://polyhaven.com).',
    status: validDownload ? 'ready-to-import' : 'catalogued',
    metadata: {
      ...(input.category ? { category: input.category.slice(0, 180) } : {}),
      ...(input.tags ? { tags: input.tags.slice(0, 24).map((tag) => tag.slice(0, 60)) } : {}),
      ...(input.authors ? { authors: input.authors.slice(0, 12).map((author) => author.slice(0, 100)) } : {}),
      ...(input.publishedAt ? { publishedAt: input.publishedAt } : {}),
    },
  };
  return { ...record, provenance: createAssetProvenance(record) };
}

/** Walks the provider's variable file tree without assuming a fixed nesting shape. */
export function findPolyHavenModelDownload(files: unknown): { url: string; size?: number; md5?: string; format: 'glb' | 'gltf' } | undefined {
  const candidates: Array<{ url: string; size?: number; md5?: string; format: 'glb' | 'gltf' }> = [];
  const seen = new Set<object>();
  const visit = (value: unknown) => {
    if (!value || typeof value !== 'object' || seen.has(value as object)) return;
    seen.add(value as object);
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    const record = value as Record<string, unknown>;
    if (typeof record.url === 'string') {
      const url = record.url;
      const format = /\.glb(?:$|[?#])/i.test(url) ? 'glb' : /\.gltf(?:$|[?#])/i.test(url) ? 'gltf' : undefined;
      const size = Number(record.size);
      if (format && isTrustedPolyHavenDownload(url) && (!Number.isFinite(size) || size <= MAX_IMPORT_BYTES)) {
        candidates.push({
          url,
          format,
          ...(Number.isFinite(size) && size > 0 ? { size } : {}),
          ...(typeof record.md5 === 'string' && /^[a-f0-9]{32}$/i.test(record.md5) ? { md5: record.md5 } : {}),
        });
      }
    }
    Object.values(record).forEach(visit);
  };
  visit(files);
  return candidates.sort((a, b) => (a.format === 'glb' ? 0 : 1) - (b.format === 'glb' ? 0 : 1))[0];
}
