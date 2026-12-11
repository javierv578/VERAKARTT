// =========================================================
// VERA KART — sky.js  (Fase 1)
// Skybox procedural con shader, parametrizado por mundo (día / atardecer / noche):
// degradado de 3 colores, sol/luna con halo, nubes fBm y estrellas.
// El shader pasa por el mismo tone mapping (ACES) y espacio de color que el resto
// de la escena, así el horizonte se funde con la niebla sin costuras.
// =========================================================

import * as THREE from 'three';

const vertexShader = /* glsl */`
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */`
  precision highp float;
  varying vec3 vDir;
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uHorizon;
  uniform vec3 uMid;
  uniform vec3 uTop;
  uniform vec3 uSunColor;
  uniform vec4 uSunParams;      // x = brillo del disco, y = nitidez, z = brillo del halo, w = potencia del halo
  uniform vec3 uCloudLight;
  uniform vec3 uCloudDark;
  uniform float uCloudAmount;
  uniform float uStars;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
               mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = p * 2.03 + vec2(17.1, 9.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;

    vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
    col = mix(col, uTop, smoothstep(0.22, 0.95, h));
    if (h < 0.0) col = uHorizon;

    // Estrellas (solo de noche): rejilla esférica con parpadeo
    if (uStars > 0.01 && h > 0.0) {
      vec2 sp = vec2(atan(d.z, d.x) * 95.0, h * 170.0);
      vec2 id = floor(sp);
      vec2 f = fract(sp) - 0.5;
      float r = hash(id);
      vec2 off = (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.55;
      float st = step(0.972, r) * smoothstep(0.30, 0.0, length(f - off));
      st *= 0.55 + 0.45 * sin(uTime * 2.2 + r * 60.0);
      col += vec3(0.85, 0.92, 1.0) * st * uStars * smoothstep(0.02, 0.22, h) * 1.6;
    }

    // Sol / luna con halo
    float sd = max(dot(d, normalize(uSunDir)), 0.0);
    col += uSunColor * (pow(sd, uSunParams.y) * uSunParams.x + pow(sd, uSunParams.w) * uSunParams.z);

    // Nubes: se proyecta la dirección sobre un plano alto y se evalúa ruido fBm
    if (h > 0.0) {
      vec2 uv = d.xz / (h + 0.16) * 0.85 + vec2(uTime * 0.012, uTime * 0.004);
      float n = fbm(uv * 1.15);
      float c = smoothstep(0.50, 0.80, n) * uCloudAmount;
      float fade = smoothstep(0.0, 0.14, h);
      vec3 shade = mix(uCloudDark, uCloudLight, smoothstep(0.45, 0.95, n));
      col = mix(col, shade, c * fade);
    }
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class Sky {
  /** @param {number} radius  radio de la esfera (2600 para la escena; 100 para el mapa de entorno) */
  constructor(radius = 2600) {
    this.material = new THREE.ShaderMaterial({
      vertexShader, fragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(0.5, 0.8, 0.4).normalize() },
        uHorizon: { value: new THREE.Color('#c7e6ff') },
        uMid: { value: new THREE.Color('#5ca8fa') },
        uTop: { value: new THREE.Color('#1b5fe0') },
        uSunColor: { value: new THREE.Color('#fff0c4') },
        uSunParams: { value: new THREE.Vector4(2, 900, 0.2, 14) },
        uCloudLight: { value: new THREE.Color('#ffffff') },
        uCloudDark: { value: new THREE.Color('#bcd0f4') },
        uCloudAmount: { value: 1 },
        uStars: { value: 0 },
      },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 40, 24), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
  }

  /** Aplica los colores y parámetros de un mundo (ver worlds.js). */
  setWorld(w) {
    const u = this.material.uniforms, s = w.sky;
    u.uSunDir.value.set(w.sunDir[0], w.sunDir[1], w.sunDir[2]).normalize();
    u.uHorizon.value.set(s.horizon);
    u.uMid.value.set(s.mid);
    u.uTop.value.set(s.top);
    u.uSunColor.value.set(s.sunColor);
    u.uSunParams.value.set(s.sunCore, s.sunSharp, s.sunHalo, s.haloPow);
    u.uCloudLight.value.set(s.cloudLight);
    u.uCloudDark.value.set(s.cloudDark);
    u.uCloudAmount.value = s.cloudAmount;
    u.uStars.value = s.stars;
  }

  /** El cielo siempre se centra en la cámara (parece infinitamente lejano). */
  update(camera, time) {
    this.mesh.position.copy(camera.position);
    this.material.uniforms.uTime.value = time;
  }
}
