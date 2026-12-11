// =========================================================
// VERA KART — items.js  (Fase 1)
// Objetos de las cajas "?" al estilo Mario Kart:
//   🚀 TURBO      impulso fuerte de 2.5 s (la cámara abre el FOV)
//   🔵 PROYECTIL  sale disparado hacia delante siguiendo la pista; al impactar hace girar al rival
//   🍌 TRAMPA     se suelta detrás; quien la pisa patina y gira un momento
//   ⭐ ESTRELLA   halo de arcoíris: invulnerable + velocidad extra durante 4 s
// El jugador los usa con la tecla E (PC) o el botón táctil; los rivales de la IA también los usan.
// Los objetos son locales (no se sincronizan en el modo online).
// =========================================================

import * as THREE from 'three';
import { PHYS } from './kart.js';

export const ITEM_DEFS = {
  turbo: { icon: '🚀', name: 'TURBO' },
  shell: { icon: '🔵', name: 'PROYECTIL' },
  trap:  { icon: '🍌', name: 'TRAMPA' },
  star:  { icon: '⭐', name: 'ESTRELLA' },
};
const ITEM_IDS = Object.keys(ITEM_DEFS);

const SHELL_SPEED = 85;        // m/s
const SHELL_LIFE = 3.6;        // s
const TRAP_LIFE = 25;          // s
const TRAP_ARM = 0.7;          // s hasta que la trampa está activa
const TURBO_TIME = 2.5;
const STAR_TIME = 4;

const wrap01 = (v) => ((v % 1) + 1) % 1;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---- geometrías y materiales compartidos ----
const shellCore = new THREE.IcosahedronGeometry(0.62, 1);
const shellRing = new THREE.TorusGeometry(0.95, 0.09, 8, 24);
const shellMatCore = new THREE.MeshStandardMaterial({ color: 0x2b8cff, emissive: 0x1a6dff, emissiveIntensity: 1.3, roughness: 0.25, metalness: 0.3 });
const shellMatRing = new THREE.MeshBasicMaterial({ color: 0xbfe2ff, toneMapped: false });
const trapGeo = new THREE.TorusGeometry(0.72, 0.24, 10, 20, Math.PI * 1.35);
const trapMat = new THREE.MeshStandardMaterial({ color: 0xffd21a, emissive: 0xffa400, emissiveIntensity: 0.55, roughness: 0.45 });
const trapSpike = new THREE.ConeGeometry(0.22, 0.6, 6);
const trapSpikeMat = new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0xaa0000, emissiveIntensity: 0.6, roughness: 0.5 });
const haloGeo = new THREE.SphereGeometry(2.05, 24, 16);
const haloRingGeo = new THREE.TorusGeometry(1.9, 0.07, 8, 40);

export class ItemSystem {
  /**
   * @param {object} o  { scene, getTrack, getKarts, particles, audio, hud, onHit(kart, kind) }
   */
  constructor(o) {
    this.scene = o.scene;
    this.getTrack = o.getTrack;
    this.getKarts = o.getKarts;
    this.particles = o.particles;
    this.audio = o.audio;
    this.hud = o.hud;
    this.onHit = o.onHit || (() => {});
    this.shells = [];
    this.traps = [];
    this.time = 0;
    this._rollT = 0;
    this._o = {};
    this._p = {};
    this._r = { h: 0, dh: 0 };
    this._col = new THREE.Color();
  }

  /** Limpia proyectiles, trampas, halos y los objetos de todos los karts (nueva carrera). */
  reset() {
    for (const s of this.shells) this.scene.remove(s.mesh);
    for (const t of this.traps) this.scene.remove(t.mesh);
    this.shells = []; this.traps = [];
    for (const k of this.getKarts()) {
      k.item = null; k.itemRoll = 0; k.itemPick = null;
      k.megaTime = 0; k.starTime = 0; k.spinTime = 0; k.immune = 0;
      if (k.halo) k.halo.visible = false;
    }
    this.hud.setItem('none');
  }

  // ---------------------------------------------------------
  // Recoger una caja → ruleta → objeto
  // ---------------------------------------------------------
  onBox(k) {
    if (k.item || k.itemRoll > 0) return;
    k.itemPick = this._choose(k);
    k.itemRoll = k.isPlayer ? 1.0 : 0.4;
    if (k.isPlayer) { this.hud.setItem('roll', ITEM_IDS[0]); this.audio.itemGet(); }
  }

  /** Reparto con "rubber band": los últimos reciben más turbos y proyectiles; el líder, más trampas. */
  _choose(k) {
    const karts = this.getKarts();
    let rank = 0;
    for (const o of karts) if (o !== k && o.progress > k.progress) rank++;
    const w = {
      turbo: 28 + 6 * rank,
      shell: 22 + 8 * rank,
      trap: Math.max(8, 28 - 6 * rank),
      star: 12 + 5 * rank,
    };
    let total = 0;
    for (const id of ITEM_IDS) total += w[id];
    let r = Math.random() * total;
    for (const id of ITEM_IDS) { r -= w[id]; if (r <= 0) return id; }
    return 'turbo';
  }

  // ---------------------------------------------------------
  // Usar el objeto
  // ---------------------------------------------------------
  use(k) {
    if (!k.item || k.itemRoll > 0 || k.spinTime > 0) return false;
    const id = k.item;
    k.item = null;
    if (k.isPlayer) this.hud.setItem('none');
    switch (id) {
      case 'turbo': this._turbo(k); break;
      case 'shell': this._shoot(k); break;
      case 'trap': this._dropTrap(k); break;
      case 'star': this._star(k); break;
    }
    if (k.isPlayer) this.audio.itemUse(id);
    return true;
  }

  _turbo(k) {
    k.megaTime = TURBO_TIME;
    const fx = Math.sin(k.heading), fz = Math.cos(k.heading);
    const vf = k.vx * fx + k.vz * fz;
    const add = Math.min(10, Math.max(0, PHYS.MAX_SPEED * k.speedScale * 1.5 - vf));
    k.vx += fx * add; k.vz += fz * add;
    for (let i = 0; i < 14; i++) this.particles.spark(k.x - fx * 1.5, k.y + 0.6, k.z - fz * 1.5, 2);
  }

  _star(k) {
    k.starTime = STAR_TIME;
    this._ensureHalo(k);
    for (let i = 0; i < 18; i++) this.particles.spark(k.x, k.y + 1.2, k.z, i % 3);
  }

  _shoot(k) {
    const track = this.getTrack();
    const p = k.proj;
    if (p.s === undefined) return;
    const mesh = new THREE.Group();
    mesh.add(new THREE.Mesh(shellCore, shellMatCore));
    const ring = new THREE.Mesh(shellRing, shellMatRing);
    mesh.add(ring);
    mesh.userData.ring = ring;
    this.scene.add(mesh);
    this.shells.push({
      mesh, owner: k, s: p.s + 4 / track.length, lat: p.lat, life: SHELL_LIFE, target: null, retarget: 0,
    });
  }

  _dropTrap(k) {
    const track = this.getTrack();
    const fx = Math.sin(k.heading), fz = Math.cos(k.heading);
    const x = k.x - fx * 3.2, z = k.z - fz * 3.2;
    const pr = track.project(x, z, k.proj.i === undefined ? -1 : k.proj.i, this._p);
    const rs = track.rampSample(pr.s, pr.lat, this._r);
    const y = Math.max(pr.y + rs.h, Math.min(k.y, pr.y + rs.h + 6));      // si se suelta en el aire, cae al suelo
    const mesh = new THREE.Group();
    const banana = new THREE.Mesh(trapGeo, trapMat);
    banana.rotation.x = Math.PI / 2;
    banana.position.y = 0.3;
    mesh.add(banana);
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.Mesh(trapSpike, trapSpikeMat);
      sp.position.set(Math.cos(i * 2.09) * 0.35, 0.3, Math.sin(i * 2.09) * 0.35);
      mesh.add(sp);
    }
    mesh.position.set(x, pr.y + rs.h + 0.05, z);
    mesh.traverse((c) => { if (c.isMesh) c.castShadow = true; });
    this.scene.add(mesh);
    this.traps.push({ mesh, x, y: pr.y + rs.h, z, arm: TRAP_ARM, life: TRAP_LIFE, owner: k, seed: Math.random() * 6 });
  }

  _ensureHalo(k) {
    if (k.halo) return k.halo;
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false,
    });
    g.add(new THREE.Mesh(haloGeo, mat));
    const ring = new THREE.Mesh(haloRingGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.85 }));
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    g.userData.mat = mat; g.userData.ring = ring;
    g.position.y = 0.9;
    g.visible = false;
    k.root.add(g);
    k.halo = g;
    return g;
  }

  // ---------------------------------------------------------
  // Actualización por fotograma
  // ---------------------------------------------------------
  update(dt, racing) {
    this.time += dt;
    const track = this.getTrack();
    const karts = this.getKarts();

    for (const k of karts) {
      // ruleta
      if (k.itemRoll > 0) {
        k.itemRoll -= dt;
        if (k.isPlayer) {
          this._rollT -= dt;
          if (this._rollT <= 0) {
            this._rollT = 0.07;
            this.hud.setItem('roll', ITEM_IDS[(Math.random() * ITEM_IDS.length) | 0]);
          }
        }
        if (k.itemRoll <= 0) {
          k.itemRoll = 0;
          k.item = k.itemPick;
          k.itemTimer = 1.2 + Math.random() * 2.4;
          if (k.isPlayer) this.hud.setItem('have', k.item);
        }
      }
      // IA: usa sus objetos con un poco de criterio
      if (!k.isPlayer && racing && k.item && k.itemRoll <= 0 && k.spinTime <= 0) {
        k.itemTimer -= dt;
        if (k.itemTimer <= 0 && this._aiShouldUse(k, karts, track)) this.use(k);
      }
      // halo de estrella
      if (k.halo) {
        const on = k.starTime > 0;
        const blink = k.starTime > 0.9 || Math.sin(this.time * 30) > 0;
        k.halo.visible = on && blink;
        if (on) {
          this._col.setHSL((this.time * 1.4) % 1, 1, 0.58);
          k.halo.userData.mat.color.copy(this._col);
          k.halo.userData.ring.material.color.copy(this._col);
          const sc = 1 + Math.sin(this.time * 9) * 0.06;
          k.halo.scale.setScalar(sc);
          k.halo.userData.ring.rotation.z += dt * 4;
          if (Math.random() < 0.5) this.particles.spark(k.x, k.y + 1.0, k.z, (Math.random() * 3) | 0);
        }
      }
    }
    this._updateShells(dt, track, karts);
    this._updateTraps(dt, karts);
  }

  _aiShouldUse(k, karts, track) {
    const L = track.length;
    if (k.item === 'turbo' || k.item === 'star') return true;
    if (k.proj.s === undefined) return false;
    if (k.item === 'shell') {
      for (const o of karts) {
        if (o === k || o.proj.s === undefined) continue;
        const d = wrap01(o.proj.s - k.proj.s) * L;
        if (d > 6 && d < 70) return true;
      }
    } else if (k.item === 'trap') {
      for (const o of karts) {
        if (o === k || o.proj.s === undefined) continue;
        const d = wrap01(k.proj.s - o.proj.s) * L;
        if (d > 3 && d < 28) return true;
      }
    }
    return k.itemTimer < -7;          // si nadie está a tiro, lo usa igualmente pasado un rato
  }

  _updateShells(dt, track, karts) {
    const L = track.length;
    const o = this._o;
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const sh = this.shells[i];
      sh.life -= dt;
      let dead = sh.life <= 0;

      // objetivo: el kart más cercano por delante (dentro de ~140 m)
      sh.retarget -= dt;
      if (sh.retarget <= 0) {
        sh.retarget = 0.15;
        let best = null, bd = 0.07;
        for (const k of karts) {
          if (k === sh.owner || k.proj.s === undefined) continue;
          const d = wrap01(k.proj.s - sh.s);
          if (d < bd) { bd = d; best = k; }
        }
        sh.target = best;
      }

      // avance en subpasos de ≤1 m (no atraviesa a nadie)
      const n = Math.max(1, Math.ceil((SHELL_SPEED * dt) / 1.0));
      const sdt = dt / n;
      for (let q = 0; q < n && !dead; q++) {
        sh.s += (SHELL_SPEED * sdt) / L;
        if (sh.target && sh.target.proj.lat !== undefined) {
          sh.lat += clamp(sh.target.proj.lat - sh.lat, -16 * sdt, 16 * sdt);
        }
        sh.lat = clamp(sh.lat, -(track.width / 2 - 1.4), track.width / 2 - 1.4);
        track.pointAt(sh.s, sh.lat, o);
        const rs = track.rampSample(sh.s, sh.lat, this._r);
        const y = o.y + rs.h + 0.9;
        sh.mesh.position.set(o.x, y, o.z);
        for (const k of karts) {
          if (k === sh.owner) continue;
          const dx = k.x - o.x, dz = k.z - o.z;
          if (dx * dx + dz * dz < 2.1 * 2.1 && Math.abs(k.y + 0.8 - y) < 2.4) {
            const hit = this._hitKart(k, 'shell');
            this._burst(o.x, y, o.z, hit ? 2 : 1);
            dead = true;
            break;
          }
        }
      }
      sh.mesh.rotation.y += dt * 9;
      sh.mesh.userData.ring.rotation.x += dt * 12;
      this.particles.emit(sh.mesh.position.x, sh.mesh.position.y, sh.mesh.position.z, 0, 0.4, 0,
        { color: [0.35, 0.7, 1.0], size: 0.55, life: 0.28 });

      if (dead) { this.scene.remove(sh.mesh); this.shells.splice(i, 1); }
    }
  }

  _updateTraps(dt, karts) {
    for (let i = this.traps.length - 1; i >= 0; i--) {
      const t = this.traps[i];
      t.life -= dt; t.arm -= dt;
      t.mesh.rotation.y += dt * 1.6;
      t.mesh.position.y = t.y + 0.05 + Math.sin(this.time * 3 + t.seed) * 0.05;
      // parpadea al final de su vida
      t.mesh.visible = t.life > 2 || Math.sin(this.time * 24) > -0.2;
      let dead = t.life <= 0;
      if (!dead && t.arm <= 0) {
        for (const k of karts) {
          const dx = k.x - t.x, dz = k.z - t.z;
          if (dx * dx + dz * dz > 1.9 * 1.9 || Math.abs(k.y - t.y) > 1.8) continue;
          if (k.starTime > 0) { this._burst(t.x, t.y + 0.5, t.z, 2); dead = true; break; }
          if (this._hitKart(k, 'trap')) { this._burst(t.x, t.y + 0.5, t.z, 0); dead = true; break; }
        }
      }
      if (dead) { this.scene.remove(t.mesh); this.traps.splice(i, 1); }
    }
  }

  /** Aplica el impacto al kart; si surte efecto avisa al juego (sonido, sacudida, aviso). */
  _hitKart(k, kind) {
    const ok = k.hit(kind);
    if (ok) this.onHit(k, kind);
    return ok;
  }

  _burst(x, y, z, level) {
    for (let i = 0; i < 20; i++) this.particles.spark(x, y, z, level);
    for (let i = 0; i < 6; i++) this.particles.dust(x, y - 0.6, z, 0, 0);
  }
}
