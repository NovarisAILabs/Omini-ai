export type AssetProviderId =
  | 'polyhaven'
  | 'sketchfab'
  | 'kenney'
  | 'quaternius'
  | 'ambientcg'
  | 'poly-pizza'
  | 'opengameart'
  | 'freesound';

export type AssetKind = 'model' | 'texture' | 'hdri' | 'audio' | 'animation' | 'character' | 'environment';
export type ProviderIntegration = 'integrated' | 'api-key-required' | 'catalog-only';
export type LicenseMode = 'cc0' | 'per-asset' | 'per-pack' | 'source-terms';

export interface AssetProviderDescriptor {
  id: AssetProviderId;
  name: string;
  website: string;
  integration: ProviderIntegration;
  licenseMode: LicenseMode;
  kinds: AssetKind[];
  searchAvailable: boolean;
  directImportAvailable: boolean;
  notes: string;
}

export interface AssetProviderConfig {
  sketchfabConfigured?: boolean;
  freesoundConfigured?: boolean;
}

const PROVIDERS: AssetProviderDescriptor[] = [
  {
    id: 'polyhaven',
    name: 'Poly Haven',
    website: 'https://polyhaven.com/',
    integration: 'integrated',
    licenseMode: 'cc0',
    kinds: ['model', 'texture', 'hdri', 'environment'],
    searchAvailable: true,
    directImportAvailable: true,
    notes: 'Live API search and direct GLB/GLTF download metadata for CC0 models, plus existing HDRI and texture support. Live API use requires a visible Poly Haven credit.',
  },
  {
    id: 'sketchfab',
    name: 'Sketchfab',
    website: 'https://sketchfab.com/3d-models',
    integration: 'api-key-required',
    licenseMode: 'per-asset',
    kinds: ['model', 'character', 'environment'],
    searchAvailable: true,
    directImportAvailable: false,
    notes: 'Search metadata and previews only. Download access, model format and licence must be verified per asset.',
  },
  {
    id: 'kenney',
    name: 'Kenney',
    website: 'https://kenney.nl/assets',
    integration: 'catalog-only',
    licenseMode: 'per-pack',
    kinds: ['model', 'character', 'environment', 'animation'],
    searchAvailable: false,
    directImportAvailable: false,
    notes: 'Curated catalogue entry; pack discovery, download and manifest import adapter still required.',
  },
  {
    id: 'quaternius',
    name: 'Quaternius',
    website: 'https://quaternius.com/',
    integration: 'catalog-only',
    licenseMode: 'per-pack',
    kinds: ['model', 'character', 'environment', 'animation'],
    searchAvailable: false,
    directImportAvailable: false,
    notes: 'Curated catalogue entry; verify the licence and contents of each pack before import.',
  },
  {
    id: 'ambientcg',
    name: 'ambientCG',
    website: 'https://ambientcg.com/',
    integration: 'catalog-only',
    licenseMode: 'cc0',
    kinds: ['texture', 'environment'],
    searchAvailable: false,
    directImportAvailable: false,
    notes: 'CC0 material catalogue; search and automated material download adapter still required.',
  },
  {
    id: 'poly-pizza',
    name: 'Poly Pizza',
    website: 'https://poly.pizza/',
    integration: 'catalog-only',
    licenseMode: 'per-asset',
    kinds: ['model', 'character', 'environment'],
    searchAvailable: false,
    directImportAvailable: false,
    notes: 'Model catalogue; verify each model licence and download permissions.',
  },
  {
    id: 'opengameart',
    name: 'OpenGameArt',
    website: 'https://opengameart.org/',
    integration: 'catalog-only',
    licenseMode: 'per-asset',
    kinds: ['model', 'texture', 'audio', 'animation', 'character', 'environment'],
    searchAvailable: false,
    directImportAvailable: false,
    notes: 'Mixed asset catalogue; every item needs an explicit licence and attribution record.',
  },
  {
    id: 'freesound',
    name: 'Freesound',
    website: 'https://freesound.org/',
    integration: 'api-key-required',
    licenseMode: 'per-asset',
    kinds: ['audio'],
    searchAvailable: true,
    directImportAvailable: false,
    notes: 'Audio search integration; preview only, with per-sound licence and download checks.',
  },
];

export function listAssetProviders(config: AssetProviderConfig = {}) {
  return PROVIDERS.map((provider) => {
    const configured = provider.id === 'sketchfab'
      ? Boolean(config.sketchfabConfigured)
      : provider.id === 'freesound'
        ? Boolean(config.freesoundConfigured)
        : provider.integration !== 'api-key-required';

    return {
      ...provider,
      configured,
      status: provider.integration === 'catalog-only'
        ? 'catalog-only' as const
        : configured
          ? 'ready' as const
          : 'needs-configuration' as const,
    };
  });
}

export interface AssetLicenseRecord {
  spdxId?: string;
  name?: string;
  url?: string;
  attributionRequired?: boolean;
  commercialUseAllowed?: boolean;
  modificationAllowed?: boolean;
  redistributionAllowed?: boolean;
  verifiedAt?: string;
  verifiedBy?: string;
}

export function canUseAssetLicense(
  license: AssetLicenseRecord | null | undefined,
  purpose: 'preview' | 'modify' | 'commercial' | 'redistribute',
): boolean {
  if (!license) return false;
  if (purpose === 'preview') return true;
  if (purpose === 'modify') return license.modificationAllowed === true;
  if (purpose === 'commercial') return license.commercialUseAllowed === true;
  return license.redistributionAllowed === true;
}

export function isSafeAssetUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}
