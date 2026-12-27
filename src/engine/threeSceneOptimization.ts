import * as THREE from 'three';
import { createLodPlan, type LodLevel } from './renderOptimization';

export interface StaticMeshCompactionResult {
  batches: number;
  instancedMeshes: number;
  sourceMeshesRemoved: number;
}

/** Converts repeated, compatible, non-skinned static meshes into real InstancedMesh batches. */
export function compactStaticMeshes(root: THREE.Object3D, minimumInstances = 3): StaticMeshCompactionResult {
  const minCount = Math.max(2, Math.floor(minimumInstances));
  root.updateWorldMatrix(true, true);
  const inverseRoot = root.matrixWorld.clone().invert();
  const groups = new Map<string, { geometry: THREE.BufferGeometry; material: THREE.Material; meshes: THREE.Mesh[] }>();

  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh || Array.isArray(mesh.material)) return;
    if (mesh.morphTargetInfluences?.length || mesh.userData.animated === true) return;
    const material = mesh.material as THREE.Material;
    const key = `${mesh.geometry.uuid}::${material.uuid}`;
    const entry = groups.get(key) ?? { geometry: mesh.geometry, material, meshes: [] };
    entry.meshes.push(mesh);
    groups.set(key, entry);
  });

  let batches = 0;
  let instancedMeshes = 0;
  let sourceMeshesRemoved = 0;
  for (const entry of groups.values()) {
    if (entry.meshes.length < minCount) continue;
    const batch = new THREE.InstancedMesh(entry.geometry, entry.material, entry.meshes.length);
    batch.name = 'omini-static-instance-batch';
    batch.castShadow = entry.meshes.some(mesh => mesh.castShadow);
    batch.receiveShadow = entry.meshes.some(mesh => mesh.receiveShadow);
    entry.meshes.forEach((mesh, index) => {
      mesh.updateWorldMatrix(true, false);
      const localMatrix = inverseRoot.clone().multiply(mesh.matrixWorld);
      batch.setMatrixAt(index, localMatrix);
      mesh.parent?.remove(mesh);
      sourceMeshesRemoved += 1;
    });
    batch.instanceMatrix.needsUpdate = true;
    batch.computeBoundingBox();
    batch.computeBoundingSphere();
    root.add(batch);
    batches += 1;
    instancedMeshes += entry.meshes.length;
  }
  return { batches, instancedMeshes, sourceMeshesRemoved };
}

export interface LodVariant { object: THREE.Object3D; distance: number; detail: LodLevel['detail'] }

/** Creates a real THREE.LOD only from authored variants; never fabricates lower-detail geometry. */
export function createThreeLod(variants: LodVariant[], radius: number, bias = 1): THREE.LOD | null {
  if (variants.length < 2) return null;
  const plan = createLodPlan(radius, bias);
  const ordered = [...variants].sort((a, b) => a.distance - b.distance);
  const lod = new THREE.LOD();
  ordered.forEach((variant, index) => {
    const fallbackDistance = plan[Math.min(index, plan.length - 1)].distance;
    lod.addLevel(variant.object, Number.isFinite(variant.distance) && variant.distance >= 0 ? variant.distance : fallbackDistance);
  });
  return lod;
}
