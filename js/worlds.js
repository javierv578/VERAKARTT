// =========================================================
// VERA KART — worlds.js  (Fase 1)
// Mundos / franjas horarias. Cada mundo define de una sola vez el cielo,
// la luz del sol (o la luna), la niebla exponencial, el tono del entorno
// y los elementos fuera de la pista (isla con mar, otoño, neón…).
// Cambiar de mundo reconstruye el decorado SIN cambiar el circuito.
// =========================================================

export const WORLDS = [
  // ---------------------------------------------------------
  // ☀️ DÍA SOLEADO — cielo azul, luz intensa, isla con mar y palmeras
  // ---------------------------------------------------------
  {
    id: 'dia',
    name: 'Día Soleado',
    icon: '☀️',
    sky: {
      horizon: '#c7e6ff', mid: '#5ca8fa', top: '#1b5fe0',
      sunColor: '#fff0c4', sunCore: 2.0, sunSharp: 900, sunHalo: 0.22, haloPow: 14,
      cloudLight: '#ffffff', cloudDark: '#bcd0f4', cloudAmount: 0.96, stars: 0,
    },
    sunDir: [0.50, 0.79, 0.37],
    sun: { color: '#fff1d6', intensity: 2.9 },
    hemi: { sky: '#bfe0ff', ground: '#5d8a3c', intensity: 0.95 },
    fog: { density: 0.00042 },            // el color de la niebla = color del horizonte
    exposure: 1.15,
    envIntensity: 0.45,
    ground: { tint: '#ffffff', island: true, sand: '#ecd9a4', sea: '#1f9fc4', seaRough: 0.14 },
    trees: { tint: '#ffffff', pine: 150, round: 90, palm: 80 },
    mountains: { colors: [0x6f93c9, 0x7aa0b8, 0x6a8fa8, 0x8aa6d0], snow: 0xffffff },
    track: { roadRough: 1.0, neon: false, grassTint: '#ffffff', rampEmissive: 0x000000 },
    lights: { head: 0, glow: 0 },
  },

  // ---------------------------------------------------------
  // 🌇 ATARDECER — cielo naranja/violeta, sol bajo y cálido, sombras largas
  // ---------------------------------------------------------
  {
    id: 'atardecer',
    name: 'Atardecer',
    icon: '🌇',
    sky: {
      horizon: '#ff9a5a', mid: '#d85f8e', top: '#3a2a86',
      sunColor: '#ffcf8a', sunCore: 2.8, sunSharp: 500, sunHalo: 0.62, haloPow: 5,
      cloudLight: '#ffd2a0', cloudDark: '#8d4a92', cloudAmount: 0.92, stars: 0,
    },
    sunDir: [-0.76, 0.22, -0.61],
    sun: { color: '#ffae63', intensity: 4.6 },
    hemi: { sky: '#ffb08c', ground: '#5a3a50', intensity: 0.85 },
    fog: { density: 0.0007 },
    exposure: 1.05,
    envIntensity: 0.42,
    ground: { tint: '#ffc27a', island: false },
    trees: { tint: '#ffa862', pine: 170, round: 120, palm: 0 },
    mountains: { colors: [0x8a5a9a, 0xa0607a, 0x7a5a9a, 0xb07090], snow: 0xffd0c0 },
    track: { roadRough: 0.92, neon: false, grassTint: '#ffc27a', rampEmissive: 0x000000 },
    lights: { head: 0, glow: 0 },
  },

  // ---------------------------------------------------------
  // 🌃 NOCHE NEÓN — cielo oscuro con estrellas, ambiente frío, neones en la pista
  // ---------------------------------------------------------
  {
    id: 'noche',
    name: 'Noche Neón',
    icon: '🌃',
    sky: {
      horizon: '#16224d', mid: '#0b1438', top: '#030720',
      sunColor: '#e2ebff', sunCore: 3.2, sunSharp: 700, sunHalo: 0.30, haloPow: 40,
      cloudLight: '#2b3a70', cloudDark: '#0a1330', cloudAmount: 0.45, stars: 1,
    },
    sunDir: [0.42, 0.58, 0.69],           // la luna
    sun: { color: '#8aa4ff', intensity: 1.25 },
    hemi: { sky: '#3a4ea8', ground: '#141a3c', intensity: 1.3 },
    fog: { density: 0.0011 },
    exposure: 1.2,
    envIntensity: 1.0,
    ground: { tint: '#3d4a86', island: false },
    trees: { tint: '#46568f', pine: 170, round: 100, palm: 0 },
    mountains: { colors: [0x1b2650, 0x222e5e, 0x18214a, 0x2a3770], snow: 0x6f82c8 },
    track: { roadRough: 0.5, neon: true, grassTint: '#3d4a86', rampEmissive: 0x553300 },
    lights: { head: 1, glow: 1 },
  },
];

export function getWorld(id) {
  return WORLDS.find((w) => w.id === id) || WORLDS[0];
}
