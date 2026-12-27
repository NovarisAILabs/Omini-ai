import * as THREE from 'three';
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh';

let installed = false;

/** Install the BVH raycast implementation once per app runtime. */
export function installThreeBvh(): void {
  if (installed) return;
  (THREE.BufferGeometry.prototype as THREE.BufferGeometry & { computeBoundsTree: typeof computeBoundsTree }).computeBoundsTree = computeBoundsTree;
  (THREE.BufferGeometry.prototype as THREE.BufferGeometry & { disposeBoundsTree: typeof disposeBoundsTree }).disposeBoundsTree = disposeBoundsTree;
  (THREE.Mesh.prototype as THREE.Mesh & { raycast: typeof acceleratedRaycast }).raycast = acceleratedRaycast;
  installed = true;
}

/** Build acceleration trees for mesh geometries under a root; shared geometry is processed once. */
export function prepareRaycastAcceleration(root: THREE.Object3D): number {
  installThreeBvh();
  const seen = new Set<THREE.BufferGeometry>();
  let prepared = 0;
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry || seen.has(mesh.geometry)) return;
    seen.add(mesh.geometry);
    const geometry = mesh.geometry as THREE.BufferGeometry & { boundsTree?: unknown; computeBoundsTree?: typeof computeBoundsTree };
    if (!geometry.boundsTree && geometry.computeBoundsTree) {
      geometry.computeBoundsTree();
      prepared += 1;
    }
  });
  return prepared;
}
