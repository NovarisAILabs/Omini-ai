import * as THREE from 'three';
import { ADDITION, Brush, Evaluator, INTERSECTION, SUBTRACTION } from 'three-bvh-csg';
import type { CsgOperation, CsgRecipe, CsgShapeType } from '../lib/types';

function createBaseGeometry(shape: CsgShapeType, scale: [number, number, number]): THREE.BufferGeometry {
  let geo: THREE.BufferGeometry;
  switch (shape) {
    case 'cylinder':
      geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
      break;
    case 'sphere':
      geo = new THREE.SphereGeometry(0.55, 22, 16);
      break;
    case 'cone':
      geo = new THREE.ConeGeometry(0.55, 1, 20);
      break;
    case 'torus':
      geo = new THREE.TorusGeometry(0.5, 0.16, 12, 28);
      break;
    case 'box':
    default:
      geo = new THREE.BoxGeometry(1, 1, 1);
      break;
  }
  geo.scale(
    Math.max(0.08, Math.min(8, scale[0])),
    Math.max(0.08, Math.min(8, scale[1])),
    Math.max(0.08, Math.min(8, scale[2])),
  );
  // Ensure clean normals & UV attribute presence for three-bvh-csg Evaluator
  if (!geo.attributes.uv) {
    const count = geo.attributes.position.count;
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  geo.computeVertexNormals();
  return geo;
}

function mapCsgOp(op: CsgOperation) {
  switch (op) {
    case 'subtract':
      return SUBTRACTION;
    case 'intersect':
      return INTERSECTION;
    case 'union':
    default:
      return ADDITION;
  }
}

/**
 * Executes real in-browser Boolean CSG sculpting (union, subtract/cut, intersect)
 * using three-bvh-csg — a $0 Blender-style modifier stack running on the user's GPU/CPU.
 */
export function buildCsgMesh(recipe: CsgRecipe): THREE.Group {
  const group = new THREE.Group();
  const evaluator = new Evaluator();
  evaluator.useGroups = false;

  const baseMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(recipe.material.color || '#7c8490'),
    roughness: THREE.MathUtils.clamp(recipe.material.roughness ?? 0.55, 0.08, 0.96),
    metalness: THREE.MathUtils.clamp(recipe.material.metalness ?? 0.35, 0, 1),
  });

  const baseGeo = createBaseGeometry(recipe.base.shape, recipe.base.scale);
  let current = new Brush(baseGeo, baseMat);
  current.position.set(recipe.base.position[0], recipe.base.position[1], recipe.base.position[2]);
  current.rotation.set(recipe.base.rotation[0], recipe.base.rotation[1], recipe.base.rotation[2]);
  current.updateMatrixWorld();

  for (const step of recipe.operations.slice(0, 12)) {
    const toolGeo = createBaseGeometry(step.shape, step.scale);
    const toolBrush = new Brush(toolGeo, baseMat);
    toolBrush.position.set(step.position[0], step.position[1], step.position[2]);
    toolBrush.rotation.set(step.rotation[0], step.rotation[1], step.rotation[2]);
    toolBrush.updateMatrixWorld();

    try {
      const result = evaluator.evaluate(current, toolBrush, mapCsgOp(step.op));
      result.geometry.computeVertexNormals();
      current.geometry.dispose();
      toolGeo.dispose();
      current = result;
    } catch {
      toolGeo.dispose();
    }
  }

  current.castShadow = true;
  current.receiveShadow = true;
  current.material = baseMat;

  // Ground sculpted mesh cleanly at bottom-center (y = 0)
  current.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(current);
  if (Number.isFinite(box.min.y)) {
    current.position.y -= box.min.y;
  }

  group.add(current);
  return group;
}

/**
 * Generates clean, copy-ready Three.js + three-bvh-csg JavaScript code for the recipe
 * so users can export or embed the exact AI-sculpted geometry in any project.
 */
export function generateCsgThreeJsCode(recipe: CsgRecipe): string {
  const shapeExpr = (s: CsgShapeType, sc: [number, number, number]) => {
    const base =
      s === 'cylinder'
        ? `new THREE.CylinderGeometry(0.5, 0.5, 1, 24)`
        : s === 'sphere'
          ? `new THREE.SphereGeometry(0.55, 22, 16)`
          : s === 'cone'
            ? `new THREE.ConeGeometry(0.55, 1, 20)`
            : s === 'torus'
              ? `new THREE.TorusGeometry(0.5, 0.16, 12, 28)`
              : `new THREE.BoxGeometry(1, 1, 1)`;
    return `${base}.scale(${sc[0].toFixed(2)}, ${sc[1].toFixed(2)}, ${sc[2].toFixed(2)})`;
  };

  const opLines = recipe.operations.map((op, i) => {
    const fn = op.op === 'subtract' ? 'SUBTRACTION' : op.op === 'intersect' ? 'INTERSECTION' : 'ADDITION';
    return `  const op${i} = new Brush(${shapeExpr(op.shape, op.scale)}, mat);
  op${i}.position.set(${op.position.map((v) => v.toFixed(2)).join(', ')});
  op${i}.rotation.set(${op.rotation.map((v) => v.toFixed(2)).join(', ')});
  op${i}.updateMatrixWorld();
  result = evaluator.evaluate(result, op${i}, ${fn});`;
  });

  return `import * as THREE from 'three';
import { Brush, Evaluator, ADDITION, SUBTRACTION, INTERSECTION } from 'three-bvh-csg';

export function build_${recipe.name.replace(/[^a-zA-Z0-9]/g, '_')}() {
  const evaluator = new Evaluator();
  const mat = new THREE.MeshStandardMaterial({
    color: '${recipe.material.color}',
    roughness: ${recipe.material.roughness.toFixed(2)},
    metalness: ${recipe.material.metalness.toFixed(2)},
  });

  let result = new Brush(${shapeExpr(recipe.base.shape, recipe.base.scale)}, mat);
  result.position.set(${recipe.base.position.map((v) => v.toFixed(2)).join(', ')});
  result.rotation.set(${recipe.base.rotation.map((v) => v.toFixed(2)).join(', ')});
  result.updateMatrixWorld();

${opLines.join('\n\n')}

  result.castShadow = true;
  result.receiveShadow = true;
  return result;
}`;
}

export const STARTER_CSG_RECIPES: CsgRecipe[] = [
  {
    name: 'Gothic Bunker Arch',
    description: 'Reinforced concrete & steel outpost with carved archway tunnel, circular skylight, and side firing slits.',
    material: { color: '#7a7e84', roughness: 0.78, metalness: 0.22 },
    base: { shape: 'box', position: [0, 1.5, 0], rotation: [0, 0, 0], scale: [3.6, 3.0, 2.8] },
    operations: [
      { op: 'subtract', shape: 'box', position: [0, 0.9, 0], rotation: [0, 0, 0], scale: [1.5, 1.9, 3.6] },
      { op: 'subtract', shape: 'cylinder', position: [0, 1.85, 0], rotation: [Math.PI / 2, 0, 0], scale: [1.5, 3.6, 1.5] },
      { op: 'subtract', shape: 'cylinder', position: [0, 2.95, 0], rotation: [0, 0, 0], scale: [1.3, 1.2, 1.3] },
      { op: 'union', shape: 'box', position: [0, 3.1, 0], rotation: [0, 0, 0], scale: [4.0, 0.35, 3.2] },
      { op: 'subtract', shape: 'box', position: [-1.75, 1.8, 0], rotation: [0, 0, 0], scale: [0.8, 0.45, 1.4] },
      { op: 'subtract', shape: 'box', position: [1.75, 1.8, 0], rotation: [0, 0, 0], scale: [0.8, 0.45, 1.4] },
    ],
  },
  {
    name: 'Hollow Reactor Core',
    description: 'Machined titanium turbine housing sculpted with intersecting cooling rings and a carved central energy bore.',
    material: { color: '#8f96a0', roughness: 0.28, metalness: 0.88 },
    base: { shape: 'cylinder', position: [0, 1.2, 0], rotation: [0, 0, 0], scale: [2.2, 2.4, 2.2] },
    operations: [
      { op: 'subtract', shape: 'cylinder', position: [0, 1.2, 0], rotation: [0, 0, 0], scale: [1.1, 3.0, 1.1] },
      { op: 'union', shape: 'torus', position: [0, 0.65, 0], rotation: [Math.PI / 2, 0, 0], scale: [2.4, 2.4, 1.4] },
      { op: 'union', shape: 'torus', position: [0, 1.75, 0], rotation: [Math.PI / 2, 0, 0], scale: [2.4, 2.4, 1.4] },
      { op: 'subtract', shape: 'box', position: [0, 1.2, 0], rotation: [0, 0, 0], scale: [2.8, 0.42, 0.55] },
      { op: 'subtract', shape: 'box', position: [0, 1.2, 0], rotation: [0, Math.PI / 2, 0], scale: [2.8, 0.42, 0.55] },
    ],
  },
];
