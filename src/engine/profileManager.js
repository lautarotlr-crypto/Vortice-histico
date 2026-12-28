// Gestor de perfiles con persistencia real en servidor.ps1 (saves/<nombre>/datos.json)
// y respaldo automático en localStorage si el servidor no responde.

import { HEROES } from '../data/heroes.js';
import {
  MIN_HERO_LEVEL,
  MAX_HERO_LEVEL,
  WINS_PER_DROP,
  FIRST_WIN_BONUS_COINS,
  MATCH_COINS_WIN,
  MATCH_COINS_LOSS,
  MATCH_GEMS_WIN,
  TROPHY_ROAD,
  calculateTrophyDelta,
  getUpgradeCost,
  clampHeroLevel,
  rollStarDrop,
  getTodayKey,
} from '../data/progression.js';

const LAST_USER_KEY = 'arena_leyendas_last_user';
const BACKUP_PREFIX = 'arena_leyendas_profile_';

export function sanitizeProfileName(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let clean = raw.trim();
  clean = clean.replace(/[\\/:*?\x22<>|\x00-\x1F]/g, '_');
  clean = clean.replace(/\.\.+/g, '_');
  clean = clean.replace(/\s+/g, ' ');
  clean = clean.replace(/^[ ._-]+|[ ._-]+$/g, '');
  if (clean.length > 32) {
    clean = clean.slice(0, 32).replace(/^[ ._-]+|[ ._-]+$/g, '');
  }
  const upper = clean.toUpperCase();
  if (['CON', 'PRN', 'AUX', 'NUL', 'COM1', 'COM2', 'COM3', 'COM4', 'LPT1', 'LPT2', 'LPT3', 'LPT4'].includes(upper)) {
    clean = `Jugador_${clean}`;
  }
  return clean;
}

function skinKey(heroId, skinId) {
  return `${heroId}:${skinId}`;
}

function createEmptyHeroProgress() {
  return {
    trophies: 0,
    level: MIN_HERO_LEVEL,
    wins: 0,
    matches: 0,
  };
}

function createFreshProfile(name) {
  const safeName = sanitizeProfileName(name) || 'Invitado';
  const heroesMap = {};
  for (const h of HEROES) {
    heroesMap[h.id] = createEmptyHeroProgress();
  }
  return {
    version: 2,
    name: safeName,
    coins: 120,
    gems: 0,
    pendingDrops: 1, // Un Drop de bienvenida opcional para probar la economía rápido
    wins: 0,
    matches: 0,
    winStreakForDrop: 0,
    lastFirstWinDate: '',
    heroes: heroesMap,
    unlockedSkins: [],
    claimedMilestones: [],
    totalTrophies: 0,
    updatedAt: new Date().toISOString(),
  };
}

function normalizeProfile(raw, fallbackName) {
  const base = createFreshProfile(raw?.name || fallbackName);
  const out = {
    ...base,
    ...(raw && typeof raw === 'object' ? raw : {}),
    name: sanitizeProfileName(raw?.name || fallbackName) || base.name,
    coins: Math.max(0, Math.floor(Number(raw?.coins ?? base.coins))),
    gems: Math.max(0, Math.floor(Number(raw?.gems ?? base.gems))),
    pendingDrops: Math.max(0, Math.floor(Number(raw?.pendingDrops ?? base.pendingDrops))),
    wins: Math.max(0, Math.floor(Number(raw?.wins ?? 0))),
    matches: Math.max(0, Math.floor(Number(raw?.matches ?? 0))),
    winStreakForDrop: Math.max(0, Math.floor(Number(raw?.winStreakForDrop ?? 0))),
    lastFirstWinDate: typeof raw?.lastFirstWinDate === 'string' ? raw.lastFirstWinDate : '',
    unlockedSkins: Array.isArray(raw?.unlockedSkins) ? [...new Set(raw.unlockedSkins)] : [],
    claimedMilestones: Array.isArray(raw?.claimedMilestones) ? [...new Set(raw.claimedMilestones)] : [],
    heroes: {},
  };

  const incomingHeroes = raw?.heroes && typeof raw.heroes === 'object' ? raw.heroes : {};
  // Conservar datos existentes incluso de héroes futuros/archivados
  for (const [hid, entry] of Object.entries(incomingHeroes)) {
    out.heroes[hid] = {
      trophies: Math.max(0, Math.floor(Number(entry?.trophies ?? 0))),
      level: clampHeroLevel(entry?.level ?? MIN_HERO_LEVEL),
      wins: Math.max(0, Math.floor(Number(entry?.wins ?? 0))),
      matches: Math.max(0, Math.floor(Number(entry?.matches ?? 0))),
    };
  }
  // Garantizar que todos los héroes activos actuales estén inicializados (escala a +7 futuros)
  for (const h of HEROES) {
    if (!out.heroes[h.id]) {
      out.heroes[h.id] = createEmptyHeroProgress();
    }
  }

  // Si ya reclamó el hito de Rey de las Sombras, asegurar skin desbloqueada
  for (const m of TROPHY_ROAD) {
    if (m.unlockSkin && out.claimedMilestones.includes(m.id)) {
      const k = skinKey(m.unlockSkin.heroId, m.unlockSkin.skinId);
      if (!out.unlockedSkins.includes(k)) out.unlockedSkins.push(k);
    }
  }

  out.totalTrophies = computeTotalTrophies(out);
  return out;
}

function computeTotalTrophies(profile) {
  if (!profile || !profile.heroes) return 0;
  let sum = 0;
  for (const h of HEROES) {
    sum += Math.max(0, Math.floor(Number(profile.heroes[h.id]?.trophies ?? 0)));
  }
  return sum;
}

export class ProfileManager {
  constructor() {
    this.profile = createFreshProfile('Invitado');
    this.saveSource = 'local'; // 'server' | 'local'
    this.lastSavePath = 'saves/Invitado/datos.json';
    this.onChangeCallbacks = new Set();
  }

  onChange(cb) {
    this.onChangeCallbacks.add(cb);
    return () => this.onChangeCallbacks.delete(cb);
  }

  emitChange() {
    for (const cb of this.onChangeCallbacks) {
      cb(this.profile, this);
    }
  }

  getLastSavedUser() {
    try {
      return sanitizeProfileName(localStorage.getItem(LAST_USER_KEY) || '');
    } catch {
      return '';
    }
  }

  setLastSavedUser(safeName) {
    try {
      localStorage.setItem(LAST_USER_KEY, safeName);
    } catch {
      // ignorar si storage está bloqueado
    }
  }

  readLocalBackup(safeName) {
    try {
      const raw = localStorage.getItem(BACKUP_PREFIX + safeName);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  writeLocalBackup(profile) {
    try {
      localStorage.setItem(BACKUP_PREFIX + profile.name, JSON.stringify(profile));
    } catch {
      // ignorar si storage está bloqueado
    }
  }

  async listServerProfiles() {
    try {
      const res = await fetch('/api/profiles', { cache: 'no-store' });
      if (!res.ok) return [];
      const json = await res.json();
      return Array.isArray(json.profiles) ? json.profiles : [];
    } catch {
      return [];
    }
  }

  async loadOrCreateProfile(rawName) {
    const safeName = sanitizeProfileName(rawName);
    if (!safeName) return { ok: false, error: 'Ingresá un nombre válido.' };

    let loadedData = null;
    let source = 'server';
    let serverReachable = false;

    try {
      const res = await fetch(`/api/load?user=${encodeURIComponent(safeName)}`, { cache: 'no-store' });
      if (res.status === 200) {
        serverReachable = true;
        const json = await res.json();
        if (json?.exists && json?.data) {
          loadedData = json.data;
          this.lastSavePath = json.path || `saves/${safeName}/datos.json`;
        }
      } else if (res.status === 404) {
        serverReachable = true;
        this.lastSavePath = `saves/${safeName}/datos.json`;
      }
    } catch {
      serverReachable = false;
      source = 'local';
    }

    if (!loadedData) {
      const backup = this.readLocalBackup(safeName);
      if (backup) {
        loadedData = backup;
        if (!serverReachable) source = 'local';
      }
    }

    this.profile = normalizeProfile(loadedData, safeName);
    this.saveSource = source;
    this.setLastSavedUser(this.profile.name);

    // Asegurar que exista el archivo real saves/<nombre>/datos.json desde el primer momento
    await this.save();
    this.emitChange();
    return {
      ok: true,
      profile: this.profile,
      existed: Boolean(loadedData),
      source: this.saveSource,
      path: this.lastSavePath,
    };
  }

  async save() {
    this.ensureAllHeroes();
    this.profile.totalTrophies = computeTotalTrophies(this.profile);
    this.profile.updatedAt = new Date().toISOString();
    this.writeLocalBackup(this.profile);

    try {
      const res = await fetch('/api/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user: this.profile.name,
          data: this.profile,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        this.saveSource = 'server';
        if (json?.path) this.lastSavePath = json.path;
        return { ok: true, source: 'server', path: this.lastSavePath };
      }
      this.saveSource = 'local';
      return { ok: false, source: 'local', path: this.lastSavePath };
    } catch {
      this.saveSource = 'local';
      return { ok: false, source: 'local', path: this.lastSavePath };
    }
  }

  ensureAllHeroes() {
    if (!this.profile.heroes) this.profile.heroes = {};
    for (const h of HEROES) {
      if (!this.profile.heroes[h.id]) {
        this.profile.heroes[h.id] = createEmptyHeroProgress();
      }
    }
  }

  getHeroProgress(heroId) {
    this.ensureAllHeroes();
    if (!this.profile.heroes[heroId]) {
      this.profile.heroes[heroId] = createEmptyHeroProgress();
    }
    return this.profile.heroes[heroId];
  }

  getHeroLevel(heroId) {
    return clampHeroLevel(this.getHeroProgress(heroId).level);
  }

  getTotalTrophies() {
    return computeTotalTrophies(this.profile);
  }

  isSkinUnlocked(heroId, skin) {
    if (!skin || !skin.lockedByDefault || skin.id === 'base') return true;
    const k = skinKey(heroId, skin.id);
    if (this.profile.unlockedSkins.includes(k)) return true;
    return false;
  }

  getClaimableMilestones() {
    const total = this.getTotalTrophies();
    return TROPHY_ROAD.filter((m) => total >= m.trophies && !this.profile.claimedMilestones.includes(m.id));
  }

  getNewlyUnlockedSkinMilestones() {
    return this.getClaimableMilestones().filter((m) => Boolean(m.unlockSkin));
  }

  async upgradeHero(heroId) {
    const hp = this.getHeroProgress(heroId);
    if (hp.level >= MAX_HERO_LEVEL) {
      return { ok: false, reason: 'Nivel máximo alcanzado.' };
    }
    const cost = getUpgradeCost(hp.level);
    if (!cost || this.profile.coins < cost) {
      return { ok: false, reason: 'Monedas insuficientes.', needed: cost };
    }
    this.profile.coins -= cost;
    hp.level = clampHeroLevel(hp.level + 1);
    await this.save();
    this.emitChange();
    return { ok: true, level: hp.level, cost, coinsLeft: this.profile.coins };
  }

  async claimMilestone(milestoneId) {
    const m = TROPHY_ROAD.find((x) => x.id === milestoneId);
    if (!m) return { ok: false, reason: 'Hito inexistente.' };
    if (this.profile.claimedMilestones.includes(m.id)) {
      return { ok: false, reason: 'Ya reclamado.' };
    }
    if (this.getTotalTrophies() < m.trophies) {
      return { ok: false, reason: 'Trofeos insuficientes.' };
    }

    this.profile.claimedMilestones.push(m.id);
    if (m.coins) this.profile.coins += m.coins;
    if (m.drops) this.profile.pendingDrops += m.drops;
    if (m.unlockSkin) {
      const k = skinKey(m.unlockSkin.heroId, m.unlockSkin.skinId);
      if (!this.profile.unlockedSkins.includes(k)) {
        this.profile.unlockedSkins.push(k);
      }
    }

    await this.save();
    this.emitChange();
    return { ok: true, milestone: m };
  }

  async buyShopSkin(shopItem) {
    if (!shopItem || !shopItem.heroId || !shopItem.skinId) {
      return { ok: false, reason: 'Skin inválida.' };
    }
    const k = skinKey(shopItem.heroId, shopItem.skinId);
    if (this.profile.unlockedSkins.includes(k)) {
      return { ok: false, reason: 'Ya tenés esta skin.' };
    }
    const price = Math.max(0, Math.floor(Number(shopItem.priceGems || 0)));
    if (this.profile.gems < price) {
      return { ok: false, reason: 'Gemas insuficientes.', needed: price };
    }
    this.profile.gems -= price;
    this.profile.unlockedSkins.push(k);
    await this.save();
    this.emitChange();
    return { ok: true, gemsLeft: this.profile.gems, skinKey: k };
  }

  async openStarDrop() {
    if (this.profile.pendingDrops <= 0) {
      return { ok: false, reason: 'No tenés Drops pendientes.' };
    }
    this.profile.pendingDrops -= 1;
    const reward = rollStarDrop();
    this.profile.coins += reward.coins;
    if (reward.bonusDrop) {
      this.profile.pendingDrops += reward.bonusDrop;
    }
    await this.save();
    this.emitChange();
    return { ok: true, reward };
  }

  async applyMatchResult({ heroId, modeId, victory, placement = null }) {
    const hp = this.getHeroProgress(heroId);
    const prevTrophies = hp.trophies;
    const prevTotal = this.getTotalTrophies();

    const trophyInfo = calculateTrophyDelta({
      modeId,
      victory,
      currentTrophies: prevTrophies,
      placement,
    });

    hp.trophies = trophyInfo.nextTrophies;
    hp.matches += 1;
    this.profile.matches += 1;

    const countsAsWin = modeId === 'showdown' ? (placement || 99) <= 3 : Boolean(victory);
    let coinsEarned = countsAsWin ? MATCH_COINS_WIN : MATCH_COINS_LOSS;
    const gemsEarned = countsAsWin ? MATCH_GEMS_WIN : 0;
    let firstWinBonus = false;
    let dropsEarned = 0;

    if (countsAsWin) {
      hp.wins += 1;
      this.profile.wins += 1;

      const today = getTodayKey();
      if (this.profile.lastFirstWinDate !== today) {
        this.profile.lastFirstWinDate = today;
        firstWinBonus = true;
        coinsEarned += FIRST_WIN_BONUS_COINS;
        dropsEarned += 1;
      }

      this.profile.winStreakForDrop += 1;
      if (this.profile.winStreakForDrop >= WINS_PER_DROP) {
        this.profile.winStreakForDrop = 0;
        dropsEarned += 1;
      }
    }

    this.profile.coins += coinsEarned;
    this.profile.gems = Math.max(0, (this.profile.gems || 0) + gemsEarned);
    this.profile.pendingDrops += dropsEarned;
    const newTotal = this.getTotalTrophies();
    const claimableNow = this.getClaimableMilestones();
    const reachedShadowKing =
      prevTotal < 100 && newTotal >= 100 && !this.profile.claimedMilestones.includes('tr_100');

    await this.save();
    this.emitChange();

    return {
      trophyDelta: trophyInfo.delta,
      prevTrophies,
      newTrophies: hp.trophies,
      prevTotal,
      newTotal,
      coinsEarned,
      gemsEarned,
      totalGems: this.profile.gems,
      firstWinBonus,
      dropsEarned,
      winStreakForDrop: this.profile.winStreakForDrop,
      winsPerDrop: WINS_PER_DROP,
      claimableCount: claimableNow.length,
      reachedShadowKing,
    };
  }
}
