import type { NormalizedAssetRecord } from './assetImport';

export type AssetLicenseKind = 'CC0' | 'CC-BY' | 'CC-BY-SA' | 'CC-BY-NC' | 'CC-BY-ND' | 'MIT' | 'Apache-2.0' | 'custom' | 'unknown';

export interface AssetProvenance {
  assetId: string;
  sourceName: string;
  sourceUrl: string;
  license: AssetLicenseKind;
  licenseUrl?: string;
  creator?: string;
  attributionText?: string;
  retrievedAt: string;
  contentHash?: string;
  modifications?: string[];
  commercialUseAllowed: boolean | 'unknown';
  redistributionAllowed: boolean | 'unknown';
}

export interface ProvenanceValidation {
  valid: boolean;
  publishable: boolean;
  errors: string[];
  warnings: string[];
}

const URL_PATTERN = /^https?:\/\//i;
const KNOWN_LICENSES = new Set<AssetLicenseKind>(['CC0','CC-BY','CC-BY-SA','CC-BY-NC','CC-BY-ND','MIT','Apache-2.0','custom','unknown']);

export function validateAssetProvenance(record: AssetProvenance): ProvenanceValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!record.assetId.trim()) errors.push('Asset ID is required.');
  if (!record.sourceName.trim()) errors.push('Source name is required.');
  if (!URL_PATTERN.test(record.sourceUrl)) errors.push('A valid source URL is required.');
  if (!KNOWN_LICENSES.has(record.license)) errors.push('Unsupported license identifier.');
  if (!record.retrievedAt || Number.isNaN(Date.parse(record.retrievedAt))) errors.push('A valid retrieval timestamp is required.');
  if (record.license === 'unknown' || record.commercialUseAllowed === 'unknown' || record.redistributionAllowed === 'unknown') {
    warnings.push('License or usage permissions are unknown; do not publish until verified.');
  }
  if (record.license.startsWith('CC-') && !record.creator && !record.attributionText) {
    warnings.push('Creative Commons asset is missing creator or attribution text.');
  }
  if (record.license === 'CC-BY-NC' && record.commercialUseAllowed === true) {
    errors.push('Non-commercial license conflicts with commercial-use permission.');
  }
  if (record.license === 'CC-BY-ND' && (record.modifications?.length ?? 0) > 0) {
    errors.push('NoDerivatives license conflicts with recorded modifications.');
  }
  const valid = errors.length === 0;
  const publishable = valid && record.license !== 'unknown' &&
    record.commercialUseAllowed !== 'unknown' && record.redistributionAllowed !== 'unknown' &&
    record.commercialUseAllowed !== false && record.redistributionAllowed !== false;
  return { valid, publishable, errors, warnings };
}

/** Converts the existing provider-normalized import record into the publication provenance contract. */
export function createAssetProvenance(record: NormalizedAssetRecord): AssetProvenance {
  const spdx = record.license.spdxId?.toUpperCase();
  const license: AssetLicenseKind =
    spdx === 'CC0-1.0' ? 'CC0' :
    spdx === 'CC-BY-4.0' || spdx === 'CC-BY-3.0' ? 'CC-BY' :
    spdx === 'CC-BY-SA-4.0' || spdx === 'CC-BY-SA-3.0' ? 'CC-BY-SA' :
    spdx === 'CC-BY-NC-4.0' || spdx === 'CC-BY-NC-3.0' ? 'CC-BY-NC' :
    spdx === 'CC-BY-ND-4.0' || spdx === 'CC-BY-ND-3.0' ? 'CC-BY-ND' :
    spdx === 'MIT' ? 'MIT' :
    spdx === 'APACHE-2.0' ? 'Apache-2.0' :
    record.license.spdxId ? 'custom' : 'unknown';
  return {
    assetId: record.id,
    sourceName: record.providerId,
    sourceUrl: record.sourceUrl,
    license,
    ...(record.license.url ? { licenseUrl: record.license.url } : {}),
    ...(record.metadata.authors?.length ? { creator: record.metadata.authors.join(', ') } : {}),
    ...(record.attributionText ? { attributionText: record.attributionText } : {}),
    retrievedAt: record.importedAt ?? record.license.verifiedAt ?? new Date().toISOString(),
    ...(record.checksum ? { contentHash: `${record.checksum.algorithm}:${record.checksum.value}` } : {}),
    commercialUseAllowed: typeof record.license.commercialUseAllowed === 'boolean' ? record.license.commercialUseAllowed : 'unknown',
    redistributionAllowed: typeof record.license.redistributionAllowed === 'boolean' ? record.license.redistributionAllowed : 'unknown',
    modifications: record.license.modificationAllowed === false ? [] : [],
  };
}
