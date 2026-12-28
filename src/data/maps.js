// Mapas modulares múltiples reutilizables con cualquiera de los 3 biomas:
// - 3 mapas 3v3: Plaza Arcana, Callejones Gemelos y Patio Abierto.
// - 2 mapas Showdown 10P: Metrópolis Arena y Bazar Central.

export const MAPS_3V3 = [
  { id: 'plaza_arcana', name: 'Plaza Arcana', shortName: 'Plaza' },
  { id: 'callejones_gemelos', name: 'Callejones Gemelos', shortName: 'Callejones' },
  { id: 'patio_abierto', name: 'Patio Abierto', shortName: 'Patio' },
];

export const MAPS_SHOWDOWN = [
  { id: 'metropolis_arena', name: 'Metrópolis Arena', shortName: 'Arena' },
  { id: 'bazar_central', name: 'Bazar Central', shortName: 'Bazar' },
];

export const MAPS_BALON = [
  { id: 'estadio_urbano', name: 'Estadio Urbano', shortName: 'Estadio' },
  { id: 'parque_futbol', name: 'Parque del Gol', shortName: 'Parque' },
];

export function getMapsForMode(modeId) {
  if (modeId === 'showdown') return MAPS_SHOWDOWN;
  if (modeId === 'balon') return MAPS_BALON;
  return MAPS_3V3;
}

export function createArenaMap(modeId = 'gemas', mapId = null) {
  if (modeId === 'showdown') {
    const id = MAPS_SHOWDOWN.some((m) => m.id === mapId) ? mapId : MAPS_SHOWDOWN[0].id;
    return id === 'bazar_central' ? createShowdownBazar() : createShowdownArena();
  }
  if (modeId === 'balon') {
    const id = MAPS_BALON.some((m) => m.id === mapId) ? mapId : MAPS_BALON[0].id;
    return id === 'parque_futbol' ? createParqueFutbolMap() : createEstadioUrbanoMap();
  }

  const id = MAPS_3V3.some((m) => m.id === mapId) ? mapId : MAPS_3V3[0].id;
  if (id === 'callejones_gemelos') return createCallejonesMap();
  if (id === 'patio_abierto') return createPatioAbiertoMap();
  return createPlazaArcanaMap();
}

function solid(id, x, y, w, h) {
  return { id, x, y, w, h, kind: 'solid', destructible: false, hp: 9999, maxHp: 9999 };
}

function crate(id, x, y, w = 64, h = 64, hp = 1600, kind = 'crate') {
  return { id, x, y, w, h, kind, destructible: true, hp, maxHp: hp };
}

function createBase3v3Meta(id, name) {
  return {
    id,
    name,
    width: 1920,
    height: 1200,
    tileSize: 64,
    playerSpawn: { x: 960, y: 1020 },
    teamSpawns: {
      blue: [
        { x: 760, y: 1060 },
        { x: 960, y: 1075 },
        { x: 1160, y: 1060 },
      ],
      red: [
        { x: 760, y: 140 },
        { x: 960, y: 125 },
        { x: 1160, y: 140 },
      ],
    },
    altars: [
      { id: 'A', x: 430, y: 600, radius: 108, label: 'A', blueProg: 0, redProg: 0, lockedBy: null },
      { id: 'B', x: 960, y: 600, radius: 108, label: 'B', blueProg: 0, redProg: 0, lockedBy: null },
      { id: 'C', x: 1490, y: 600, radius: 108, label: 'C', blueProg: 0, redProg: 0, lockedBy: null },
    ],
    gemSpawner: { x: 960, y: 600 },
  };
}

// Mapa 1 (3v3): Plaza Arcana — equilibrado con flancos laterales y plaza central
function createPlazaArcanaMap() {
  return {
    ...createBase3v3Meta('plaza_arcana', 'Plaza Arcana'),
    walls: [
      solid('w_nw', 240, 200, 180, 96),
      solid('w_ne', 1500, 200, 180, 96),
      solid('w_sw', 240, 904, 180, 96),
      solid('w_se', 1500, 904, 180, 96),
      solid('w_mid_l', 660, 504, 72, 192),
      solid('w_mid_r', 1188, 504, 72, 192),
      solid('w_n', 800, 260, 320, 52),
      solid('w_s', 800, 888, 320, 52),
    ],
    destructibles: [
      crate('c1', 460, 340, 64, 64, 1600),
      crate('c2', 524, 340, 64, 64, 1600),
      crate('c3', 1332, 340, 64, 64, 1600),
      crate('c4', 1396, 340, 64, 64, 1600),
      crate('c5', 460, 796, 64, 64, 1600),
      crate('c6', 524, 796, 64, 64, 1600),
      crate('c7', 1332, 796, 64, 64, 1600),
      crate('c8', 1396, 796, 64, 64, 1600),
      crate('c9', 928, 396, 64, 52, 1400),
      crate('c10', 928, 752, 64, 52, 1400),
    ],
    bushes: [
      { x: 120, y: 468, w: 132, h: 264 },
      { x: 1668, y: 468, w: 132, h: 264 },
      { x: 748, y: 694, w: 126, h: 86 },
      { x: 1046, y: 694, w: 126, h: 86 },
      { x: 748, y: 420, w: 126, h: 86 },
      { x: 1046, y: 420, w: 126, h: 86 },
    ],
    lamps: [
      { x: 430, y: 196 },
      { x: 1490, y: 196 },
      { x: 430, y: 1004 },
      { x: 1490, y: 1004 },
      { x: 740, y: 495 },
      { x: 1180, y: 705 },
    ],
    props: {
      lanes: [
        { x: 0, y: 556, w: 1920, h: 88 },
        { x: 916, y: 0, w: 88, h: 1200 },
      ],
      crosswalks: [
        { x: 640, y: 556, horizontal: false },
        { x: 1280, y: 556, horizontal: false },
        { x: 916, y: 340, horizontal: true },
        { x: 916, y: 860, horizontal: true },
      ],
      benches: [
        { x: 520, y: 192, w: 68, h: 24 },
        { x: 1332, y: 192, w: 68, h: 24 },
        { x: 520, y: 984, w: 68, h: 24 },
        { x: 1332, y: 984, w: 68, h: 24 },
      ],
      puddles: [
        { x: 340, y: 440, rx: 46, ry: 24 },
        { x: 1580, y: 760, rx: 52, ry: 26 },
        { x: 1130, y: 205, rx: 36, ry: 18 },
      ],
    },
  };
}

// Mapa 2 (3v3): Callejones Gemelos — corredores tácticos, emboscadas y cobertura diagonal
function createCallejonesMap() {
  return {
    ...createBase3v3Meta('callejones_gemelos', 'Callejones Gemelos'),
    walls: [
      // Bloques urbanos laterales formando callejones
      solid('cg_1', 310, 260, 220, 74),
      solid('cg_2', 1390, 260, 220, 74),
      solid('cg_3', 310, 866, 220, 74),
      solid('cg_4', 1390, 866, 220, 74),

      // Barreras escalonadas hacia el centro
      solid('cg_5', 620, 390, 150, 56),
      solid('cg_6', 1150, 390, 150, 56),
      solid('cg_7', 620, 754, 150, 56),
      solid('cg_8', 1150, 754, 150, 56),

      // Pilares protectores cerca de spawns
      solid('cg_9', 880, 210, 160, 50),
      solid('cg_10', 880, 940, 160, 50),
    ],
    destructibles: [
      crate('cgc1', 160, 568, 64, 64, 1500),
      crate('cgc2', 1696, 568, 64, 64, 1500),
      crate('cgc3', 770, 568, 60, 64, 1400),
      crate('cgc4', 1090, 568, 60, 64, 1400),
      crate('cgc5', 520, 568, 64, 64, 1500),
      crate('cgc6', 1336, 568, 64, 64, 1500),
      crate('cgc7', 896, 448, 64, 52, 1400),
      crate('cgc8', 960, 700, 64, 52, 1400),
    ],
    bushes: [
      // Gran cobertura en los callejones laterales para asesinos
      { x: 290, y: 470, w: 150, h: 260 },
      { x: 1480, y: 470, w: 150, h: 260 },
      // Pequeños arbustos diagonales
      { x: 640, y: 240, w: 130, h: 86 },
      { x: 1150, y: 240, w: 130, h: 86 },
      { x: 640, y: 874, w: 130, h: 86 },
      { x: 1150, y: 874, w: 130, h: 86 },
    ],
    lamps: [
      { x: 560, y: 260 },
      { x: 1360, y: 260 },
      { x: 560, y: 940 },
      { x: 1360, y: 940 },
      { x: 960, y: 390 },
      { x: 960, y: 810 },
    ],
    props: {
      lanes: [
        { x: 180, y: 0, w: 84, h: 1200 },
        { x: 1656, y: 0, w: 84, h: 1200 },
        { x: 0, y: 556, w: 1920, h: 88 },
      ],
      crosswalks: [
        { x: 180, y: 360, horizontal: true },
        { x: 180, y: 840, horizontal: true },
        { x: 1656, y: 360, horizontal: true },
        { x: 1656, y: 840, horizontal: true },
      ],
      benches: [
        { x: 386, y: 344, w: 68, h: 24 },
        { x: 1466, y: 344, w: 68, h: 24 },
        { x: 386, y: 832, w: 68, h: 24 },
        { x: 1466, y: 832, w: 68, h: 24 },
      ],
      puddles: [
        { x: 224, y: 690, rx: 38, ry: 22 },
        { x: 1696, y: 490, rx: 42, ry: 22 },
        { x: 840, y: 330, rx: 34, ry: 18 },
      ],
    },
  };
}

// Mapa 3 (3v3): Patio Abierto — amplio para tiradores y escaramuzas rápidas con 4 búnkeres
function createPatioAbiertoMap() {
  return {
    ...createBase3v3Meta('patio_abierto', 'Patio Abierto'),
    walls: [
      solid('pa_nw', 510, 320, 88, 88),
      solid('pa_ne', 1322, 320, 88, 88),
      solid('pa_sw', 510, 792, 88, 88),
      solid('pa_se', 1322, 792, 88, 88),
      solid('pa_l', 180, 540, 68, 120),
      solid('pa_r', 1672, 540, 68, 120),
    ],
    destructibles: [
      crate('pac1', 800, 360, 60, 60, 1500),
      crate('pac2', 1060, 360, 60, 60, 1500),
      crate('pac3', 800, 780, 60, 60, 1500),
      crate('pac4', 1060, 780, 60, 60, 1500),
      crate('pac5', 340, 570, 60, 60, 1400),
      crate('pac6', 1520, 570, 60, 60, 1400),
      crate('pac7', 650, 570, 60, 60, 1400),
      crate('pac8', 1210, 570, 60, 60, 1400),
    ],
    bushes: [
      // Anillo de arbustos tácticos alrededor del patio
      { x: 670, y: 200, w: 180, h: 90 },
      { x: 1070, y: 200, w: 180, h: 90 },
      { x: 670, y: 910, w: 180, h: 90 },
      { x: 1070, y: 910, w: 180, h: 90 },
      { x: 260, y: 310, w: 120, h: 120 },
      { x: 1540, y: 770, w: 120, h: 120 },
      { x: 260, y: 770, w: 120, h: 120 },
      { x: 1540, y: 310, w: 120, h: 120 },
    ],
    lamps: [
      { x: 554, y: 290 },
      { x: 1366, y: 290 },
      { x: 554, y: 910 },
      { x: 1366, y: 910 },
      { x: 960, y: 170 },
      { x: 960, y: 1030 },
    ],
    props: {
      lanes: [
        { x: 0, y: 552, w: 1920, h: 96 },
        { x: 912, y: 0, w: 96, h: 1200 },
      ],
      crosswalks: [
        { x: 460, y: 552, horizontal: false },
        { x: 1460, y: 552, horizontal: false },
      ],
      benches: [
        { x: 890, y: 140, w: 68, h: 24 },
        { x: 962, y: 140, w: 68, h: 24 },
        { x: 890, y: 1036, w: 68, h: 24 },
        { x: 962, y: 1036, w: 68, h: 24 },
      ],
      puddles: [
        { x: 420, y: 210, rx: 48, ry: 26 },
        { x: 1500, y: 990, rx: 48, ry: 26 },
        { x: 1470, y: 210, rx: 36, ry: 20 },
      ],
    },
  };
}

function createShowdownSpawns(width, height, rx = 820, ry = 560) {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const spawns = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI * 0.5;
    spawns.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
  }
  return spawns;
}

// Showdown 1: Metrópolis Arena
function createShowdownArena() {
  const width = 2240;
  const height = 1600;
  const cx = width * 0.5;
  const cy = height * 0.5;
  const spawns = createShowdownSpawns(width, height);

  return {
    id: 'metropolis_arena',
    name: 'Metrópolis Arena',
    width,
    height,
    tileSize: 64,
    playerSpawn: spawns[0],
    showdownSpawns: spawns,
    altars: [],
    walls: [
      solid('sw1', 420, 340, 160, 90),
      solid('sw2', 1660, 340, 160, 90),
      solid('sw3', 420, 1170, 160, 90),
      solid('sw4', 1660, 1170, 160, 90),
      solid('sw5', cx - 220, cy - 170, 96, 120),
      solid('sw6', cx + 124, cy - 170, 96, 120),
      solid('sw7', cx - 220, cy + 50, 96, 120),
      solid('sw8', cx + 124, cy + 50, 96, 120),
    ],
    destructibles: [
      crate('p1', cx - 96, cy - 32, 60, 60, 2200, 'power_box'),
      crate('p2', cx + 36, cy - 32, 60, 60, 2200, 'power_box'),
      crate('p3', cx - 30, cy - 110, 60, 60, 2200, 'power_box'),
      crate('p4', cx - 30, cy + 50, 60, 60, 2200, 'power_box'),
      crate('p5', 640, 500, 60, 60, 2000, 'power_box'),
      crate('p6', 1540, 500, 60, 60, 2000, 'power_box'),
      crate('p7', 640, 1040, 60, 60, 2000, 'power_box'),
      crate('p8', 1540, 1040, 60, 60, 2000, 'power_box'),
      crate('p9', 260, 770, 60, 60, 2000, 'power_box'),
      crate('p10', 1920, 770, 60, 60, 2000, 'power_box'),
      crate('p11', 1090, 220, 60, 60, 2000, 'power_box'),
      crate('p12', 1090, 1320, 60, 60, 2000, 'power_box'),
    ],
    bushes: [
      { x: 280, y: 520, w: 140, h: 160 },
      { x: 1820, y: 520, w: 140, h: 160 },
      { x: 280, y: 920, w: 140, h: 160 },
      { x: 1820, y: 920, w: 140, h: 160 },
      { x: cx - 340, y: cy - 80, w: 104, h: 160 },
      { x: cx + 236, y: cy - 80, w: 104, h: 160 },
      { x: 820, y: 260, w: 160, h: 96 },
      { x: 1260, y: 260, w: 160, h: 96 },
      { x: 820, y: 1244, w: 160, h: 96 },
      { x: 1260, y: 1244, w: 160, h: 96 },
    ],
    lamps: [
      { x: 420, y: 340 },
      { x: 1820, y: 340 },
      { x: 420, y: 1260 },
      { x: 1820, y: 1260 },
      { x: cx, y: cy - 230 },
      { x: cx, y: cy + 230 },
    ],
    props: {
      lanes: [
        { x: 0, y: cy - 48, w: width, h: 96 },
        { x: cx - 48, y: 0, w: 96, h: height },
      ],
      crosswalks: [
        { x: cx - 340, y: cy - 48, horizontal: false },
        { x: cx + 340, y: cy - 48, horizontal: false },
      ],
      benches: [
        { x: 640, y: 340, w: 72, h: 24 },
        { x: 1528, y: 1236, w: 72, h: 24 },
      ],
      puddles: [
        { x: 760, y: 700, rx: 52, ry: 26 },
        { x: 1480, y: 920, rx: 48, ry: 24 },
      ],
    },
    gemSpawner: { x: cx, y: cy },
  };
}

// Showdown 2: Bazar Central — centro lleno de cajas de poder y anillos de arbustos
function createShowdownBazar() {
  const width = 2240;
  const height = 1600;
  const cx = width * 0.5;
  const cy = height * 0.5;
  const spawns = createShowdownSpawns(width, height, 860, 600);

  return {
    id: 'bazar_central',
    name: 'Bazar Central',
    width,
    height,
    tileSize: 64,
    playerSpawn: spawns[0],
    showdownSpawns: spawns,
    altars: [],
    walls: [
      solid('bz1', 560, 260, 220, 64),
      solid('bz2', 1460, 260, 220, 64),
      solid('bz3', 560, 1276, 220, 64),
      solid('bz4', 1460, 1276, 220, 64),
      solid('bz5', 320, 660, 72, 280),
      solid('bz6', 1848, 660, 72, 280),
      solid('bz7', cx - 320, cy - 280, 100, 72),
      solid('bz8', cx + 220, cy - 280, 100, 72),
      solid('bz9', cx - 320, cy + 208, 100, 72),
      solid('bz10', cx + 220, cy + 208, 100, 72),
    ],
    destructibles: [
      // Fortaleza central de cajas de poder
      crate('bp1', cx - 104, cy - 104, 60, 60, 2100, 'power_box'),
      crate('bp2', cx + 44, cy - 104, 60, 60, 2100, 'power_box'),
      crate('bp3', cx - 104, cy + 44, 60, 60, 2100, 'power_box'),
      crate('bp4', cx + 44, cy + 44, 60, 60, 2100, 'power_box'),
      crate('bp5', cx - 30, cy - 30, 60, 60, 2400, 'power_box'),
      // Perímetro
      crate('bp6', 500, 520, 60, 60, 2000, 'power_box'),
      crate('bp7', 1680, 520, 60, 60, 2000, 'power_box'),
      crate('bp8', 500, 1020, 60, 60, 2000, 'power_box'),
      crate('bp9', 1680, 1020, 60, 60, 2000, 'power_box'),
      crate('bp10', cx - 30, 320, 60, 60, 2000, 'power_box'),
      crate('bp11', cx - 30, 1220, 60, 60, 2000, 'power_box'),
    ],
    bushes: [
      { x: cx - 220, y: cy - 180, w: 440, h: 52 },
      { x: cx - 220, y: cy + 128, w: 440, h: 52 },
      { x: 180, y: 360, w: 120, h: 200 },
      { x: 1940, y: 360, w: 120, h: 200 },
      { x: 180, y: 1040, w: 120, h: 200 },
      { x: 1940, y: 1040, w: 120, h: 200 },
    ],
    lamps: [
      { x: 560, y: 350 },
      { x: 1680, y: 350 },
      { x: 560, y: 1250 },
      { x: 1680, y: 1250 },
      { x: cx - 220, y: cy },
      { x: cx + 220, y: cy },
    ],
    props: {
      lanes: [
        { x: 0, y: cy - 48, w: width, h: 96 },
        { x: cx - 48, y: 0, w: 96, h: height },
      ],
      crosswalks: [
        { x: 420, y: cy - 48, horizontal: false },
        { x: 1820, y: cy - 48, horizontal: false },
      ],
      benches: [
        { x: 900, y: 210, w: 68, h: 24 },
        { x: 1272, y: 1366, w: 68, h: 24 },
      ],
      puddles: [
        { x: 700, y: 460, rx: 46, ry: 22 },
        { x: 1540, y: 1140, rx: 50, ry: 24 },
      ],
    },
    gemSpawner: { x: cx, y: cy },
  };
}

export function getActiveObstacles(map) {
  const result = [];
  for (let i = 0; i < map.walls.length; i++) {
    if (map.walls[i].hp > 0) result.push(map.walls[i]);
  }
  for (let i = 0; i < map.destructibles.length; i++) {
    if (map.destructibles[i].hp > 0) result.push(map.destructibles[i]);
  }
  return result;
}

// ====== MAPAS DE BALÓN BRAWL (3v3) ======
function createBalonBaseMeta(id, name) {
  const width = 1600;
  const height = 1120;
  const goalW = 340;
  const goalH = 74;
  return {
    id,
    name,
    width,
    height,
    tileSize: 64,
    isSoccer: true,
    ballSpawn: { x: width * 0.5, y: height * 0.5 },
    goals: {
      red: { x: (width - goalW) * 0.5, y: 12, w: goalW, h: goalH },
      blue: { x: (width - goalW) * 0.5, y: height - goalH - 12, w: goalW, h: goalH },
    },
    playerSpawn: { x: width * 0.5, y: 800 },
    teamSpawns: {
      blue: [
        { x: 560, y: 790 },
        { x: 800, y: 760 },
        { x: 1040, y: 790 },
      ],
      red: [
        { x: 560, y: 330 },
        { x: 800, y: 360 },
        { x: 1040, y: 330 },
      ],
    },
    altars: [],
    gemSpawner: { x: width * 0.5, y: height * 0.5 },
  };
}

function createEstadioUrbanoMap() {
  return {
    ...createBalonBaseMeta('estadio_urbano', 'Estadio Urbano'),
    walls: [
      // Postes / barreras frente a los arcos
      solid('bl_gl', 530, 150, 96, 46),
      solid('bl_gr', 974, 150, 96, 46),
      solid('bl_bgl', 530, 924, 96, 46),
      solid('bl_bgr', 974, 924, 96, 46),
      // Laterales de cobertura
      solid('bl_ml', 260, 504, 64, 112),
      solid('bl_mr', 1276, 504, 64, 112),
    ],
    destructibles: [
      crate('bc1', 640, 152, 56, 44, 1200),
      crate('bc2', 904, 152, 56, 44, 1200),
      crate('bc3', 640, 924, 56, 44, 1200),
      crate('bc4', 904, 924, 56, 44, 1200),
    ],
    bushes: [
      { x: 80, y: 420, w: 112, h: 280 },
      { x: 1408, y: 420, w: 112, h: 280 },
      { x: 240, y: 180, w: 140, h: 72 },
      { x: 1220, y: 180, w: 140, h: 72 },
      { x: 240, y: 868, w: 140, h: 72 },
      { x: 1220, y: 868, w: 140, h: 72 },
    ],
    lamps: [
      { x: 180, y: 160 },
      { x: 1420, y: 160 },
      { x: 180, y: 960 },
      { x: 1420, y: 960 },
    ],
    props: {
      benches: [],
      puddles: [],
      crosswalks: [],
      lanes: [],
    },
  };
}

function createParqueFutbolMap() {
  return {
    ...createBalonBaseMeta('parque_futbol', 'Parque del Gol'),
    walls: [
      solid('pf_1', 360, 390, 130, 54),
      solid('pf_2', 1110, 390, 130, 54),
      solid('pf_3', 360, 676, 130, 54),
      solid('pf_4', 1110, 676, 130, 54),
    ],
    destructibles: [
      crate('pfc1', 620, 210, 58, 48, 1200),
      crate('pfc2', 922, 210, 58, 48, 1200),
      crate('pfc3', 620, 862, 58, 48, 1200),
      crate('pfc4', 922, 862, 58, 48, 1200),
      crate('pfc5', 770, 210, 60, 48, 1200),
      crate('pfc6', 770, 862, 60, 48, 1200),
    ],
    bushes: [
      { x: 140, y: 450, w: 120, h: 220 },
      { x: 1340, y: 450, w: 120, h: 220 },
      { x: 540, y: 490, w: 80, h: 140 },
      { x: 980, y: 490, w: 80, h: 140 },
    ],
    lamps: [
      { x: 220, y: 200 },
      { x: 1380, y: 200 },
      { x: 220, y: 920 },
      { x: 1380, y: 920 },
    ],
    props: {
      benches: [],
      puddles: [],
      crosswalks: [],
      lanes: [],
    },
  };
}
