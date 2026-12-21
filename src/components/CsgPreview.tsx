import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { CsgRecipe } from '../lib/types';
import { buildCsgMesh } from '../engine/csgSculptor';
import { detectSoftwareGl } from '../engine/proceduralAssets';

interface CsgPreviewProps {
  recipe: CsgRecipe;
  className?: string;
}

export const CsgPreview: React.FC<CsgPreviewProps> = ({ recipe, className = 'h-64 w-full' }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, alpha: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || 320, container.clientHeight || 256);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0E1117');
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 320) / (container.clientHeight || 256),
      0.1,
      100,
    );

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.autoRotate = !isSoftwareGl;
    controls.autoRotateSpeed = 1.8;

    const key = new THREE.DirectionalLight('#ffe4ba', 2.4);
    key.position.set(6, 9, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#86b0d8', 1.1);
    rim.position.set(-6, 5, -5);
    scene.add(rim);
    scene.add(new THREE.HemisphereLight('#c4d7ea', '#22262e', 0.85));

    const sculpted = buildCsgMesh(recipe);
    scene.add(sculpted);

    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.75, 0.14, 36),
      new THREE.MeshStandardMaterial({ color: '#181C24', roughness: 0.65, metalness: 0.28 }),
    );
    plinth.position.y = -0.07;
    scene.add(plinth);

    const box = new THREE.Box3().setFromObject(sculpted);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 1.8);
    camera.position.set(center.x + maxDim * 1.45, center.y + maxDim * 0.85, center.z + maxDim * 1.75);
    controls.target.copy(center);
    controls.update();

    let frameId = 0;
    let disposed = false;

    const renderOnce = () => {
      if (disposed) return;
      controls.update();
      renderer.render(scene, camera);
    };

    if (isSoftwareGl) {
      renderOnce();
      controls.addEventListener('change', () => {
        frameId = requestAnimationFrame(renderOnce);
      });
    } else {
      const tick = () => {
        if (disposed) return;
        renderOnce();
        frameId = requestAnimationFrame(tick);
      };
      tick();
    }

    const onResize = () => {
      const w = container.clientWidth || 320;
      const h = container.clientHeight || 256;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderOnce();
    };
    window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [recipe]);

  return <div ref={mountRef} className={`overflow-hidden rounded-lg bg-[#0E1117] ${className}`} />;
};
