import type { GameBlueprint } from './studioTypes';

export function buildStandaloneGameHtml(blueprint: GameBlueprint): string {
  const safeJson = JSON.stringify(blueprint).replace(/</g, '\\u003c');
  const title = blueprint.gameTitle.replace(/[<>]/g, '');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} — Exported by OMNIVERSE AI | Game Studio</title>
  <style>
    html, body { margin: 0; height: 100%; overflow: hidden; background: #0d1017; font-family: system-ui, sans-serif; color: #f8fafc; }
    canvas { display: block; width: 100%; height: 100%; }
    #hud { position: fixed; top: 18px; left: 18px; background: rgba(11,14,22,0.72); border: 1px solid rgba(255,255,255,0.12); padding: 12px 14px; border-radius: 10px; min-width: 190px; backdrop-filter: blur(8px); }
    .bar { height: 7px; border-radius: 99px; background: rgba(255,255,255,0.12); overflow: hidden; margin: 4px 0 8px; }
    .hp { background: linear-gradient(90deg, #10b981, #34d399); height: 100%; width: 100%; }
    .shd { background: linear-gradient(90deg, #3b82f6, #22d3ee); height: 100%; width: 75%; }
    #tip { position: fixed; bottom: 18px; left: 50%; transform: translateX(-50%); background: rgba(11,14,22,0.76); border: 1px solid rgba(255,255,255,0.14); padding: 7px 14px; border-radius: 8px; font-size: 12px; color: #cbd5e1; }
    #ammo { font-family: monospace; font-size: 15px; font-weight: 700; }
  </style>
</head>
<body>
  <div id="hud">
    <div style="font-size:12px;font-weight:700;margin-bottom:6px">${title}</div>
    <div style="font-size:11px;color:#94a3b8">HP: <span id="hpText">100</span></div>
    <div class="bar"><div class="hp" id="hpBar"></div></div>
    <div style="font-size:11px;color:#94a3b8">SHD: <span id="shdText">75</span></div>
    <div class="bar"><div class="shd" id="shdBar"></div></div>
    <div id="ammo">30 / 120</div>
  </div>
  <div id="tip">Press [WASD] to Move · [Space] Jump · [Click / F] Shoot · [R] Reload</div>
  <script type="importmap">
    { "imports": { "three": "https://unpkg.com/three@0.172.0/build/three.module.js" } }
  </script>
  <script type="module">
    import * as THREE from 'three';
    const bp = ${safeJson};
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(bp.skyColor || '#241b35');
    scene.fog = new THREE.FogExp2(bp.horizonColor || bp.skyColor || '#e87f5a', bp.fogDensity || 0.011);

    const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.2, 240);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(innerWidth, innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    document.body.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight('#a5b4fc', '#1e1b4b', 0.9);
    const sun = new THREE.DirectionalLight('#ffd7a8', bp.sunIntensity || 2.1);
    sun.position.set(18, 28, -20);
    sun.castShadow = true;
    scene.add(hemi, sun);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 220),
      new THREE.MeshStandardMaterial({ color: '#141824', roughness: 0.28, metalness: 0.45 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const player = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 1.8, 12), new THREE.MeshStandardMaterial({ color: '#1f2937', metalness: 0.7, roughness: 0.35 }));
    body.position.y = 0.9;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.25), new THREE.MeshBasicMaterial({ color: '#22d3ee' }));
    visor.position.set(0, 1.62, -0.35);
    player.add(body, visor);
    player.position.set(0, 0, 14);
    scene.add(player);

    const movers = [];
    const enemies = [];
    const bolts = [];

    const makeGeo = (shape, s) => {
      if (shape === 'sphere') return new THREE.SphereGeometry(s[0] * 0.5, 16, 12);
      if (shape === 'cylinder') return new THREE.CylinderGeometry(s[0] * 0.5, s[0] * 0.5, s[1], 14);
      if (shape === 'cone') return new THREE.ConeGeometry(s[0] * 0.5, s[1], 14);
      return new THREE.BoxGeometry(s[0], s[1], s[2]);
    };

    for (const e of bp.entities) {
      if (e.type === 'player') { player.position.set(e.position[0], 0, e.position[2]); continue; }
      const mat = new THREE.MeshStandardMaterial({
        color: e.color || '#252b38',
        emissive: e.emissive || '#22d3ee',
        emissiveIntensity: e.type === 'building' ? 0.4 : 0.95,
        roughness: 0.35,
        metalness: 0.65,
      });
      const mesh = new THREE.Mesh(makeGeo(e.shape, e.scale), mat);
      mesh.position.set(e.position[0], e.position[1], e.position[2]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
      if (e.hover || e.type === 'vehicle') movers.push({ mesh, baseY: e.position[1], speed: e.type === 'vehicle' ? 8 : 0, phase: Math.random() * 6 });
      if (e.type === 'enemy') enemies.push({ mesh, alive: true });
    }

    let clip = 30, reserve = 120, vy = 0, grounded = true;
    const keys = new Set();
    const updateHud = () => { document.getElementById('ammo').textContent = clip + ' / ' + reserve; };
    addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase(); keys.add(k);
      if (k === ' ' && grounded) { vy = 7.5; grounded = false; }
      if (k === 'f') shoot();
      if (k === 'r' && reserve > 0) { const need = 30 - clip; const take = Math.min(need, reserve); clip += take; reserve -= take; updateHud(); }
    });
    addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
    addEventListener('mousedown', shoot);
    addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

    function shoot() {
      if (clip <= 0) return;
      clip -= 1; updateHud();
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1.1), new THREE.MeshBasicMaterial({ color: '#22d3ee' }));
      b.position.copy(player.position).add(new THREE.Vector3(0, 1.4, -1));
      scene.add(b);
      bolts.push({ mesh: b, vel: new THREE.Vector3(0, 0, -45), life: 1.5 });
    }

    const clock = new THREE.Clock();
    function loop() {
      requestAnimationFrame(loop);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      const moveZ = (keys.has('w') ? -1 : 0) + (keys.has('s') ? 1 : 0);
      const moveX = (keys.has('d') ? 1 : 0) + (keys.has('a') ? -1 : 0);
      player.position.x = Math.max(-10, Math.min(10, player.position.x + moveX * 10 * dt));
      player.position.z = Math.max(-45, Math.min(24, player.position.z + moveZ * 10 * dt));
      if (!grounded) {
        vy -= 18 * dt;
        player.position.y += vy * dt;
        if (player.position.y <= 0) { player.position.y = 0; vy = 0; grounded = true; }
      }
      for (const m of movers) {
        m.mesh.position.y = m.baseY + Math.sin(t * 2 + m.phase) * 0.35;
        if (m.speed) { m.mesh.position.z -= m.speed * dt; if (m.mesh.position.z < -60) m.mesh.position.z = 26; }
      }
      for (let i = bolts.length - 1; i >= 0; i--) {
        const b = bolts[i];
        b.mesh.position.addScaledVector(b.vel, dt);
        b.life -= dt;
        for (const en of enemies) {
          if (en.alive && en.mesh.position.distanceTo(b.mesh.position) < 2) { en.alive = false; en.mesh.visible = false; b.life = 0; }
        }
        if (b.life <= 0) { scene.remove(b.mesh); bolts.splice(i, 1); }
      }
      camera.position.lerp(new THREE.Vector3(player.position.x, player.position.y + 3.2, player.position.z + 6.5), 0.1);
      camera.lookAt(player.position.x, player.position.y + 1.5, player.position.z - 8);
      renderer.render(scene, camera);
    }
    loop();
  </script>
</body>
</html>`;
}

export function downloadStandaloneGame(blueprint: GameBlueprint): void {
  const html = buildStandaloneGameHtml(blueprint);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${blueprint.gameTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'omniverse-game'}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
