import * as THREE from 'three';
import type { WorldAssemblyPlan, WorldPlacement } from './worldGenerationPipeline';

function createInstances(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  placements: WorldPlacement[],
  transform: (placement: WorldPlacement, object: THREE.Object3D) => void,
): THREE.InstancedMesh | null {
  if (!placements.length) return null;
  const mesh = new THREE.InstancedMesh(geometry, material, placements.length);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  placements.forEach((placement, index) => {
    transform(placement, dummy);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingBox();
  mesh.computeBoundingSphere();
  return mesh;
}

function placementTransform(placement: WorldPlacement, object: THREE.Object3D, height: number, scaleFactor = 1) {
  object.position.set(placement.position[0], placement.position[1] + height * placement.scale, placement.position[2]);
  object.rotation.set(0, placement.rotationY, 0);
  object.scale.setScalar(placement.scale * scaleFactor);
}

/** Builds biome-aware instanced environment groups from the deterministic world assembly plan. */
export function createWorldEnvironment(
  plan: WorldAssemblyPlan,
  rockColor: string,
  foliageColor: string,
): THREE.Group {
  const root = new THREE.Group();
  const pathColors: Record<WorldAssemblyPlan['biome'], string> = {
    citadel: '#77736b', arctic: '#a8c4d4', desert: '#b99a67',
    volcanic: '#51443f', forest: '#5e6650', orbital: '#637b91',
  };
  const pathMaterial = new THREE.MeshStandardMaterial({
    color: pathColors[plan.biome] || '#77736b',
    roughness: 0.94,
    metalness: 0.02,
  });
  for (const pathPlan of plan.paths) {
    const curve = new THREE.CatmullRomCurve3(
      pathPlan.points.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
      false,
      'centripetal',
    );
    const pathMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.32, 5, false), pathMaterial);
    pathMesh.name = pathPlan.id;
    pathMesh.receiveShadow = true;
    pathMesh.userData.ominiGeneratedPath = true;
    root.add(pathMesh);
  }
  root.name = 'omini-generated-environment';
  root.userData.ominiWorldSeed = plan.seed;
  root.userData.ominiBiome = plan.biome;

  const rocks = createInstances(
    new THREE.DodecahedronGeometry(0.95, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.08 }),
    plan.rocks,
    (placement, object) => {
      placementTransform(placement, object, 0.35);
      object.scale.set(placement.scale * 1.25, placement.scale * 0.78, placement.scale * 1.1);
    },
  );
  if (rocks) {
    const base = new THREE.Color(rockColor);
    const tint = new THREE.Color();
    plan.rocks.forEach((placement, index) => {
      tint.copy(base).offsetHSL(0, 0, (placement.variation - 0.5) * 0.12);
      rocks.setColorAt(index, tint);
    });
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    root.add(rocks);
  }

  const foliage = plan.foliage;
  if (!foliage.length) return root;
  const trunkMaterial = new THREE.MeshStandardMaterial({ color: plan.foliageKind === 'cactus' ? '#3f7651' : '#473628', roughness: 0.92 });
  const leafMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.02 });
  const dummyTransform = (height: number, factor = 1) =>
    (placement: WorldPlacement, object: THREE.Object3D) => placementTransform(placement, object, height, factor);

  if (plan.foliageKind === 'crystal') {
    const crystals = createInstances(
      new THREE.OctahedronGeometry(1, 1), leafMaterial, foliage,
      (placement, object) => {
        object.position.set(placement.position[0], placement.position[1] + placement.scale * 1.4, placement.position[2]);
        object.rotation.set(placement.variation * 0.45, placement.rotationY, placement.variation * 0.3);
        object.scale.set(placement.scale * 0.8, placement.scale * (1.2 + placement.variation), placement.scale * 0.8);
      },
    );
    if (crystals) {
      const base = new THREE.Color(foliageColor);
      const tint = new THREE.Color();
      foliage.forEach((placement, index) => {
        tint.copy(base).offsetHSL((placement.variation - 0.5) * 0.12, 0.04, (placement.variation - 0.5) * 0.2);
        crystals.setColorAt(index, tint);
      });
      if (crystals.instanceColor) crystals.instanceColor.needsUpdate = true;
      root.add(crystals);
    }
    return root;
  }

  const trunkGeometry = plan.foliageKind === 'cactus'
    ? new THREE.CylinderGeometry(0.22, 0.3, 2.1, 8)
    : new THREE.CylinderGeometry(0.14, 0.22, 2.2, 8);
  const trunks = createInstances(trunkGeometry, trunkMaterial, foliage, dummyTransform(1.0));
  if (trunks) root.add(trunks);

  const canopyGeometry = plan.foliageKind === 'pine' || plan.foliageKind === 'charred'
    ? new THREE.ConeGeometry(1.35, 3.8, 7)
    : plan.foliageKind === 'cactus'
      ? new THREE.CylinderGeometry(0.13, 0.16, 0.95, 7)
      : new THREE.SphereGeometry(1.15, 9, 7);
  const canopies = createInstances(
    canopyGeometry, leafMaterial, foliage,
    (placement, object) => {
      const height = plan.foliageKind === 'cactus' ? 1.45 : 3.0;
      object.position.set(placement.position[0], placement.position[1] + height * placement.scale, placement.position[2]);
      object.rotation.set(0, placement.rotationY, 0);
      object.scale.set(placement.scale, placement.scale, placement.scale);
    },
  );
  if (canopies) {
    const base = new THREE.Color(foliageColor);
    const tint = new THREE.Color();
    foliage.forEach((placement, index) => {
      tint.copy(base).offsetHSL((placement.variation - 0.5) * 0.08, 0, (placement.variation - 0.5) * 0.12);
      canopies.setColorAt(index, tint);
    });
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    root.add(canopies);
  }

  if (plan.foliageKind === 'cactus') {
    for (const side of [-1, 1]) {
      const arms = createInstances(
        new THREE.CylinderGeometry(0.11, 0.14, 0.9, 7),
        trunkMaterial,
        foliage,
        (placement, object) => {
          object.position.set(
            placement.position[0] + side * placement.scale * 0.4,
            placement.position[1] + placement.scale * 1.55,
            placement.position[2],
          );
          object.rotation.set(0, 0, side * Math.PI / 2.5);
          object.scale.setScalar(placement.scale);
        },
      );
      if (arms) root.add(arms);
    }
  }
  return root;
}
