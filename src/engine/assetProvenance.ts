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
