// =========================================================
// VERA KART — scenery.js  (Fase 1)
// Entorno procedural según el mundo elegido: suelo (isla con arena y mar en el
// mundo de día), montañas lejanas, bosque y palmeras instanciadas.
// Todos los materiales son PBR (MeshStandardMaterial). Nada se carga de archivos.
// =========================================================

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, canvasTexture } from './track.js';

export const ISLAND_R = 720;          // radio de la isla del mundo de día (m)

// ---------------------------------------------------------
// Suelo
// ---------------------------------------------------------
export function createGround(track, grassTex, theme, q = {}) {
  const g = theme.ground;
  const group = new THREE.Group();
  group.name = 'ground';

  const tex = grassTex.clone();
  tex.needsUpdate = true;
  const grassMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 1, metalness: 0, color: new THREE.Color(g.tint) });
  if (!q.low) { grassMat.bumpMap = tex; grassMat.bumpScale = 1.6; }

  if (g.island) {
    // Isla circular + playa de arena + mar abierto
    tex.repeat.set((ISLAND_R * 2) / 24, (ISLAND_R * 2) / 24);
    const land = new THREE.Mesh(new THREE.CircleGeometry(ISLAND_R, 80), grassMat);
    land.rotation.x = -Math.PI / 2;
    land.position.y = track.groundY;
    land.receiveShadow = true;
    group.add(land);

    // la arena baja suavemente hasta el nivel del mar
    const sandGeo = new THREE.RingGeometry(ISLAND_R - 0.5, ISLAND_R + 85, 80, 1);
    sandGeo.rotateX(-Math.PI / 2);
    const sp = sandGeo.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const r = Math.hypot(sp.getX(i), sp.getZ(i));
      sp.setY(i, -Math.min(1, Math.max(0, (r - ISLAND_R) / 85)) * 1.1);
    }
    sandGeo.computeVertexNormals();
    const sand = new THREE.Mesh(sandGeo, new THREE.MeshStandardMaterial({ color: g.sand, roughness: 0.95, metalness: 0 }));
    sand.position.y = track.groundY;
    sand.receiveShadow = true;
    group.add(sand);

    // mar: reflectante (usa el mapa de entorno del cielo) y con un relieve suave que se desplaza
    const seaMat = new THREE.MeshStandardMaterial({ color: g.sea, roughness: g.seaRough, metalness: 0.05 });
    let waterTex = null;
    if (!q.low) {
      waterTex = canvasTexture(256, 256, (ctx, w, h) => {
        ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, w, h);
        const rnd = mulberry32(5);
        for (let i = 0; i < 260; i++) {
          const x = rnd() * w, y = rnd() * h, r = 8 + rnd() * 22;
          const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
          const l = rnd() > 0.5 ? 255 : 0;
          gr.addColorStop(0, `rgba(${l},${l},${l},0.35)`); gr.addColorStop(1, 'rgba(128,128,128,0)');
          ctx.fillStyle = gr;
          for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
            ctx.save(); ctx.translate(dx, dy); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
          }
        }
      });
      waterTex.repeat.set(70, 70);
      seaMat.bumpMap = waterTex; seaMat.bumpScale = 0.8;
    }
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), seaMat);
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = track.groundY - 1.1;
    sea.receiveShadow = false;
    group.add(sea);
    group.userData.update = (t) => { if (waterTex) waterTex.offset.set(t * 0.004, t * 0.0027); };
  } else {
    const SIZE = 9000;
    tex.repeat.set(SIZE / 24, SIZE / 24);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE), grassMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = track.groundY;
    ground.receiveShadow = true;
    group.add(ground);
  }
  return group;
}

// ---------------------------------------------------------
// Montañas
// ---------------------------------------------------------
export function createMountains(track, rng, theme) {
  const group = new THREE.Group();
  const colors = theme.mountains.colors;
  for (let layer = 0; layer < 2; layer++) {
    const count = 20;
    for (let i = 0; i < count; i++) {
      const a = ((i + rng() * 0.8) / count) * Math.PI * 2;
      const dist = (layer === 0 ? 1700 : 2050) + rng() * 200;
      const h = 220 + rng() * 360;
      const r = 200 + rng() * 260;
      const geo = new THREE.ConeGeometry(r, h, 5 + Math.floor(rng() * 3));
      const mat = new THREE.MeshStandardMaterial({ color: colors[Math.floor(rng() * colors.length)], flatShading: true, roughness: 1 });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(Math.cos(a) * dist, track.groundY + h / 2 - 15, Math.sin(a) * dist);
      m.rotation.y = rng() * Math.PI;
      group.add(m);
      // pico nevado
      const cap = new THREE.Mesh(
        new THREE.ConeGeometry(r * 0.3, h * 0.28, 5),
        new THREE.MeshStandardMaterial({ color: theme.mountains.snow, flatShading: true, roughness: 1 }));
      cap.position.set(m.position.x, track.groundY + h - 15 - h * 0.14 + 2, m.position.z);
      cap.rotation.y = m.rotation.y;
      group.add(cap);
    }
  }
  return group;
}

// ---------------------------------------------------------
// Árboles
// ---------------------------------------------------------
function colored(geo, hex) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}
const flat = (parts) => mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));

function pineGeometry() {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.35, 0.55, 2.4, 6); trunk.translate(0, 1.2, 0);
  parts.push(colored(trunk, 0x7a4a24));
  const c1 = new THREE.ConeGeometry(2.7, 3.8, 7); c1.translate(0, 3.8, 0);
  const c2 = new THREE.ConeGeometry(2.1, 3.4, 7); c2.translate(0, 5.9, 0);
  const c3 = new THREE.ConeGeometry(1.4, 3.0, 7); c3.translate(0, 7.8, 0);
  parts.push(colored(c1, 0x2f9a45), colored(c2, 0x38b04f), colored(c3, 0x45c75c));
  return flat(parts);
}

function roundTreeGeometry() {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.4, 0.6, 3.2, 6); trunk.translate(0, 1.6, 0);
  parts.push(colored(trunk, 0x8a5a2b));
  const b1 = new THREE.IcosahedronGeometry(2.9, 1); b1.translate(0, 5.2, 0);
  const b2 = new THREE.IcosahedronGeometry(1.9, 1); b2.translate(1.6, 4.2, 0.5);
  parts.push(colored(b1, 0x6ccf3a), colored(b2, 0x7fdc4a));
  return flat(parts);
}

/** Palmera: tronco curvado en 5 tramos + 8 hojas largas y caídas. */
function palmGeometry() {
  const parts = [];
  let x = 0, y = 0, tilt = 0;
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.CylinderGeometry(0.26 - i * 0.02, 0.33 - i * 0.02, 1.6, 6);
    seg.translate(0, 0.8, 0);
    seg.rotateZ(-tilt);
    seg.translate(x, y, 0);
    parts.push(colored(seg, i % 2 ? 0x9a7048 : 0x8a6038));
    x += Math.sin(tilt) * 1.6; y += Math.cos(tilt) * 1.6; tilt += 0.085;
  }
  for (let k = 0; k < 8; k++) {
    const leaf = new THREE.ConeGeometry(0.6, 4.6, 4);
    leaf.translate(0, 2.3, 0);
    leaf.scale(1, 1, 0.22);
    leaf.rotateZ(-1.32 - (k % 2) * 0.28);        // casi horizontal, algo caída
    leaf.rotateY((k / 8) * Math.PI * 2);
    leaf.translate(x, y, 0);
    parts.push(colored(leaf, k % 2 ? 0x2f9a45 : 0x3dbb55));
  }
  return flat(parts);
}

/** Bosque: se colocan árboles al azar evitando pista y terraplenes. */
export function createTrees(track, rng, theme, q = {}) {
  const group = new THREE.Group();
  const T = theme.trees;
  const scale = q.low ? 0.55 : 1;
  const counts = { pine: Math.round(T.pine * scale), round: Math.round(T.round * scale), palm: Math.round(T.palm * scale) };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, color: new THREE.Color(T.tint) });
  const maxR = theme.ground.island ? ISLAND_R - 70 : 940;

  // distancia mínima a la pista (stride para ir rápido)
  const minDist2 = (x, z) => {
    let m = Infinity;
    for (let i = 0; i < track.N; i += 3) {
      const dx = x - track.px[i], dz = z - track.pz[i];
      const d = dx * dx + dz * dz;
      if (d < m) m = d;
    }
    return m;
  };

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const make = (geo, count) => {
    if (count <= 0) return null;
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.castShadow = true; mesh.receiveShadow = true;
    let placed = 0, tries = 0;
    while (placed < count && tries < 8000) {
      tries++;
      const a = rng() * Math.PI * 2;
      const r = 40 + Math.pow(rng(), 0.8) * (maxR - 40);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (minDist2(x, z) < 62 * 62) continue;
      const s = 0.8 + rng() * 1.1;
      dummy.position.set(x, track.groundY - 0.1, z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(s, s * (0.9 + rng() * 0.4), s);
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);
      const v = 0.82 + rng() * 0.3;
      color.setRGB(v, v, v);
      mesh.setColorAt(placed, color);
      placed++;
    }
    mesh.count = placed;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return mesh;
  };
  for (const m of [make(pineGeometry(), counts.pine), make(roundTreeGeometry(), counts.round), make(palmGeometry(), counts.palm)]) {
    if (m) group.add(m);
  }
  return group;
}
