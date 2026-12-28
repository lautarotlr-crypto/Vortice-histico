// Sistema de Progresión, Niveles (1–7), Trofeos, Rangos, Camino de Trofeos y Drops de Leyenda.
// Diseñado dinámicamente para escalar automáticamente cuando se agreguen +7 o más héroes a HEROES.

export const MIN_HERO_LEVEL = 1;
export const MAX_HERO_LEVEL = 7;
export const LEVEL_STAT_STEP = 0.09; // +9% HP y daño por cada nivel sobre Nv.1 (Nv.7 = +54%)

export const UPGRADE_COSTS = {
  1: 80,
  2: 160,
  3: 280,
  4: 440,
  5: 650,
  6: 950,
};

export const WINS_PER_DROP = 2;
export const FIRST_WIN_BONUS_COINS = 60;
export const MATCH_COINS_WIN = 35;
export const MATCH_COINS_LOSS = 12;
export const MATCH_GEMS_WIN = 1; // Cada partida ganada otorga +1 gema (💎)

export const SKIN_RARITY_PRICES = {
  comun: 10,
  raro: 15,
  epico: 25,
  legendario: 40,
};

export const SKIN_RARITY_META = {
  comun: { id: 'comun', name: 'Común', color: '#94a3b8', priceGems: SKIN_RARITY_PRICES.comun },
  raro: { id: 'raro', name: 'Rara', color: '#38bdf8', priceGems: SKIN_RARITY_PRICES.raro },
  epico: { id: 'epico', name: 'Épica', color: '#c084fc', priceGems: SKIN_RARITY_PRICES.epico },
  legendario: { id: 'legendario', name: 'Legendaria', color: '#facc15', priceGems: SKIN_RARITY_PRICES.legendario },
};

export const SHOWDOWN_TROPHY_TABLE = {
  1: 10,
  2: 8,
  3: 6,
  4: 4,
  5: 2,
  6: 0,
  7: -1,
  8: -2,
  9: -3,
  10: -4,
};

export const TROPHY_RANKS = [
  { id: 'bronce', name: 'Bronce', min: 0, color: '#d97706', icon: '🥉' },
  { id: 'plata', name: 'Plata', min: 20, color: '#cbd5e1', icon: '🥈' },
  { id: 'oro', name: 'Oro', min: 50, color: '#facc15', icon: '🥇' },
  { id: 'amatista', name: 'Amatista', min: 90, color: '#c084fc', icon: '💎' },
  { id: 'esmeralda', name: 'Esmeralda', min: 140, color: '#34d399', icon: '✳️' },
  { id: 'diamante', name: 'Diamante', min: 200, color: '#38bdf8', icon: '💠' },
  { id: 'maestro', name: 'Maestro', min: 280, color: '#fb7185', icon: '👑' },
  { id: 'leyenda', name: 'Leyenda', min: 380, color: '#fde047', icon: '🌟' },
];

export const TROPHY_ROAD = [
  {
    id: 'tr_20',
    trophies: 20,
    title: '120 Monedas',
    icon: '🪙',
    coins: 120,
    drops: 0,
  },
  {
    id: 'tr_40',
    trophies: 40,
    title: '1 Drop de Leyenda',
    icon: '🎁',
    coins: 0,
    drops: 1,
  },
  {
    id: 'tr_65',
    trophies: 65,
    title: '200 Monedas',
    icon: '🪙',
    coins: 200,
    drops: 0,
  },
  {
    id: 'tr_85',
    trophies: 85,
    title: '1 Drop de Leyenda',
    icon: '🎁',
    coins: 0,
    drops: 1,
  },
  {
    id: 'tr_100',
    trophies: 100,
    title: 'Rey de las Sombras + 1 Drop',
    icon: '⚔️',
    coins: 0,
    drops: 1,
    featured: true,
    unlockSkin: {
      heroId: 'rey_arturo',
      skinId: 'rey_sombras',
      name: 'Rey de las Sombras',
    },
  },
  {
    id: 'tr_140',
    trophies: 140,
    title: '300 Monedas',
    icon: '🪙',
    coins: 300,
    drops: 0,
  },
  {
    id: 'tr_180',
    trophies: 180,
    title: '2 Drops de Leyenda',
    icon: '🎁',
    coins: 0,
    drops: 2,
  },
  {
    id: 'tr_240',
    trophies: 240,
    title: '450 Monedas',
    icon: '🪙',
    coins: 450,
    drops: 0,
  },
  {
    id: 'tr_320',
    trophies: 320,
    title: '2 Drops de Leyenda',
    icon: '🎁',
    coins: 0,
    drops: 2,
  },
  {
    id: 'tr_420',
    trophies: 420,
    title: '650 Monedas',
    icon: '🪙',
    coins: 650,
    drops: 0,
  },
  {
    id: 'tr_550',
    trophies: 550,
    title: '3 Drops de Leyenda',
    icon: '🎁',
    coins: 0,
    drops: 3,
  },
  {
    id: 'tr_700',
    trophies: 700,
    title: '1000 Monedas',
    icon: '🏆',
    coins: 1000,
    drops: 0,
  },
];

export const DROP_RARITIES = [
  {
    id: 'comun',
    name: 'Común',
    weight: 55,
    color: '#94a3b8',
    glow: 'rgba(148, 163, 184, 0.45)',
    minCoins: 40,
    maxCoins: 75,
    bonusDropChance: 0,
  },
  {
    id: 'raro',
    name: 'Raro',
    weight: 27,
    color: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.55)',
    minCoins: 95,
    maxCoins: 150,
    bonusDropChance: 0.08,
  },
  {
    id: 'epico',
    name: 'Épico',
    weight: 13,
    color: '#c084fc',
    glow: 'rgba(192, 132, 252, 0.65)',
    minCoins: 185,
    maxCoins: 270,
    bonusDropChance: 0.16,
  },
  {
    id: 'legendario',
    name: 'Legendario',
    weight: 5,
    color: '#facc15',
    glow: 'rgba(250, 204, 21, 0.8)',
    minCoins: 360,
    maxCoins: 540,
    bonusDropChance: 0.45,
  },
];

export function clampHeroLevel(level) {
  const n = Math.floor(Number(level) || MIN_HERO_LEVEL);
  return Math.max(MIN_HERO_LEVEL, Math.min(MAX_HERO_LEVEL, n));
}

export function getLevelMultiplier(level) {
  const lv = clampHeroLevel(level);
  return 1 + (lv - 1) * LEVEL_STAT_STEP;
}

export function getUpgradeCost(level) {
  const lv = clampHeroLevel(level);
  if (lv >= MAX_HERO_LEVEL) return null;
  return UPGRADE_COSTS[lv] || null;
}

export function getScaledStats(hero, level = MIN_HERO_LEVEL) {
  const lv = clampHeroLevel(level);
  const mult = getLevelMultiplier(lv);
  return {
    level: lv,
    mult,
    hp: Math.round(hero.hp * mult),
    damage: Math.round(hero.damage * mult),
    superDamage: Math.round(hero.superDamage * mult),
  };
}

export function getTrophyRank(trophies = 0) {
  let rank = TROPHY_RANKS[0];
  for (let i = 0; i < TROPHY_RANKS.length; i++) {
    if (trophies >= TROPHY_RANKS[i].min) {
      rank = TROPHY_RANKS[i];
    }
  }
  return rank;
}

export function calculateTrophyDelta({ modeId, victory, currentTrophies = 0, placement = null }) {
  let delta = 0;
  if (modeId === 'showdown') {
    const p = Math.max(1, Math.min(10, Math.round(placement || (victory ? 1 : 6))));
    delta = SHOWDOWN_TROPHY_TABLE[p] ?? 0;
  } else if (victory) {
    delta = 8;
  } else if (currentTrophies < 20) {
    delta = -1;
  } else if (currentTrophies < 45) {
    delta = -2;
  } else {
    delta = -3;
  }
  const next = Math.max(0, currentTrophies + delta);
  return {
    delta: next - currentTrophies,
    rawDelta: delta,
    nextTrophies: next,
  };
}

export function rollStarDrop() {
  const totalWeight = DROP_RARITIES.reduce((acc, r) => acc + r.weight, 0);
  let r = Math.random() * totalWeight;
  let picked = DROP_RARITIES[0];
  for (const rarity of DROP_RARITIES) {
    r -= rarity.weight;
    if (r <= 0) {
      picked = rarity;
      break;
    }
  }
  const rawCoins = picked.minCoins + Math.floor(Math.random() * (picked.maxCoins - picked.minCoins + 1));
  const coins = Math.round(rawCoins / 5) * 5;
  const bonusDrop = Math.random() < picked.bonusDropChance ? 1 : 0;
  return {
    rarity: picked,
    coins,
    bonusDrop,
  };
}

export function getTodayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
