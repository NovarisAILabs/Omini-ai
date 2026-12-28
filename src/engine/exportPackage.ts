import type { GameBlueprint } from '../lib/studioTypes';
import { validatePreviewBlueprint } from './previewProject';

export const OMINI_PACKAGE_FORMAT = 'application/vnd.omini.project+json';
export const OMINI_PACKAGE_VERSION = 1;

export interface OminiExportAssetReference {
  id: string;
  name: string;
  fileName: string;
  mediaType: 'model/gltf-binary' | 'model/gltf+json';
  embedded: false;
}
export interface OminiProjectPackage {
  format: 'omini-project';
  version: typeof OMINI_PACKAGE_VERSION;
  exportedAt: string;
  project: GameBlueprint;
  assets: OminiExportAssetReference[];
  dependencies: { runtime: 'three'; runtimeVersion: string; externalAssets: string[] };
  licensing: { assetRightsMustBeVerified: true; attribution: string[] };
  integrity: { algorithm: 'fnv1a32'; checksum: string };
}
function stableJson(value: unknown): string { return JSON.stringify(value); }
function checksum(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
function safeFileName(name: string): string {
  return (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'asset') + '.glb';
}
export function createOminiProjectPackage(
  project: GameBlueprint,
  assets: Array<{ id: string; name: string; source?: string }>,
  exportedAt = new Date().toISOString(),
): OminiProjectPackage {
  const payload = { project, assets: assets.map((asset) => ({
    id: asset.id,
    name: asset.name,
    fileName: safeFileName(asset.name),
    mediaType: 'model/gltf-binary' as const,
    embedded: false as const,
  })) };
  return {
    format: 'omini-project',
    version: OMINI_PACKAGE_VERSION,
    exportedAt,
    ...payload,
    dependencies: { runtime: 'three', runtimeVersion: '^0.188.0', externalAssets: [] },
    licensing: { assetRightsMustBeVerified: true, attribution: [] },
    integrity: { algorithm: 'fnv1a32', checksum: checksum(stableJson(payload)) },
  };
}
export function serializeOminiProjectPackage(pkg: OminiProjectPackage): string {
  validateOminiProjectPackage(pkg);
  return JSON.stringify(pkg, null, 2);
}
export function parseOminiProjectPackage(raw: string): OminiProjectPackage {
  if (raw.length > 25_000_000) throw new Error('Project package is larger than the supported 25 MB metadata limit.');
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw new Error('Project package is not valid JSON.'); }
  validateOminiProjectPackage(value);
  return value;
}
export function validateOminiProjectPackage(value: unknown): asserts value is OminiProjectPackage {
  if (!value || typeof value !== 'object') throw new Error('Project package has an invalid format.');
  const pkg = value as Partial<OminiProjectPackage>;
  if (pkg.format !== 'omini-project' || pkg.version !== OMINI_PACKAGE_VERSION) throw new Error('Unsupported Omini project package version.');
  if (!validatePreviewBlueprint(pkg.project)) throw new Error('Project blueprint is missing or invalid.');
  if (!Array.isArray(pkg.assets) || !pkg.dependencies || pkg.dependencies.runtime !== 'three') throw new Error('Project package dependencies or assets are invalid.');
  if (!pkg.licensing || pkg.licensing.assetRightsMustBeVerified !== true || !Array.isArray(pkg.licensing.attribution)) throw new Error('Project licence metadata is missing.');
  if (!pkg.integrity || pkg.integrity.algorithm !== 'fnv1a32' || typeof pkg.integrity.checksum !== 'string') throw new Error('Project integrity metadata is missing.');
  const payload = { project: pkg.project, assets: pkg.assets };
  if (checksum(stableJson(payload)) !== pkg.integrity.checksum) throw new Error('Project package integrity check failed.');
  const ids = new Set<string>();
  for (const asset of pkg.assets) {
    if (!asset || typeof asset.id !== 'string' || !asset.id || ids.has(asset.id) || typeof asset.name !== 'string' || typeof asset.fileName !== 'string' || asset.embedded !== false) {
      throw new Error('Project contains an invalid or duplicate asset reference.');
    }
    ids.add(asset.id);
  }
}
export function downloadOminiProjectPackage(pkg: OminiProjectPackage): void {
  const blob = new Blob([serializeOminiProjectPackage(pkg)], { type: OMINI_PACKAGE_FORMAT });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = (pkg.project.gameTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'omini-project') + '.omini.json';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
