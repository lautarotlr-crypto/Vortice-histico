// Motor principal de Arena de Leyendas:
// - Vista Lobby en vivo con el héroe/skin seleccionado
// - 4 modos jugables: Fragmentos 3v3, Duelo por Rondas 3v3, Dominio de Altares 3v3 y Showdown 10P
// - 3 biomas intercambiables sobre la geometría modular
// - Combate real: HP, munición (3 barras), recarga, Súper, Gadget, efectos de estado, sigilo en arbustos y cajas destructibles
// - Bots aliados y enemigos con 3 niveles de IA (Novato / Normal / Experto)

import {
  HEROES,
  SPEED_TIERS,
  REGEN_DELAY,
  REGEN_TICK_INTERVAL,
  REGEN_RATE_PER_SEC,
  GADGETS_ENABLED,
  getHeroById,
  getActiveSkin,
} from '../data/heroes.js';
import { BIOMES, getBiomeById } from '../data/biomes.js';
import { getScaledStats } from '../data/progression.js';
import { createArenaMap, getActiveObstacles, getMapsForMode } from '../data/maps.js';
import { getModeById } from '../modes/gameModes.js';
import { updateBotAI } from '../ai/botAI.js';
import { Camera } from './camera.js';
import { resolveArenaCollisions, isPointInRect } from './collision.js';
import { drawHero } from './heroRenderer.js';
import { AttackSystem } from '../entities/projectiles.js';
import { SoundEngine } from './audio.js';

function shuffleArray(list) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function pickRandomSkinId(hero, isSkinUnlockedFn = null) {
  if (!hero.skins || hero.skins.length <= 1) return 'base';
  const altSkins = hero.skins.filter((s) => {
    if (s.id === 'base') return false;
    if (isSkinUnlockedFn) return isSkinUnlockedFn(hero.id, s);
    return !s.lockedByDefault;
  });
  // ~40% de probabilidad de usar una skin alternativa desbloqueada (ej. Rey de las Sombras)
  if (altSkins.length > 0 && Math.random() < 0.4) {
    return altSkins[Math.floor(Math.random() * altSkins.length)].id;
  }
  return 'base';
}

const AI_TIERS = ['novato', 'normal', 'experto'];

export class Game {
  constructor(canvas, assetLoader, input, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.assetLoader = assetLoader;
    this.input = input;
    this.callbacks = callbacks;

    this.state = 'lobby'; // 'lobby' | 'playing' | 'paused' | 'ended'
    this.selectedHeroId = HEROES[0].id;
    this.selectedSkinId = 'base';
    this.selectedModeId = 'gemas';
    this.selectedMapId = getMapsForMode('gemas')[0].id;
    this.selectedBiomeId = 'metropolis_nocturna';
    this.selectedDifficulty = 'normal';
    this.forceFallback = false;

    this.biome = getBiomeById(this.selectedBiomeId);
    this.mode = getModeById(this.selectedModeId);
    this.map = createArenaMap(this.selectedModeId, this.selectedMapId);
    this.obstacles = getActiveObstacles(this.map);
    this.attacks = new AttackSystem();
    this.sound = new SoundEngine();
    this.camera = new Camera(this.map.width * 0.5, this.map.height * 0.5);
    this.ambientMotes = Array.from({ length: 28 }, (_, i) => ({
      x: (i * 197) % 1920,
      y: (i * 131) % 1200,
      vx: 8 + (i % 5) * 3,
      vy: -6 - (i % 4) * 2,
      size: 2 + (i % 3) * 1.1,
      phase: i * 0.7,
    }));

    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.running = false;
    this.rafId = 0;
    this.lastTimestamp = 0;
    this.time = 0;
    this.fps = 60;
    this.fpsFrames = 0;
    this.fpsTimer = 0;
    this.hudSyncTimer = 0;
    this.dustTimer = 0;

    // Entidades de partida
    this.entities = [];
    this.player = null;
    this.fragments = [];
    this.powerSeals = [];
    this.matchTime = 0;
    this.roundTime = 0;
    this.gemSpawnTimer = 0;
    this.blueGems = 0;
    this.redGems = 0;
    this.gemCountdownTeam = null;
    this.gemCountdown = 0;
    this.blueRounds = 0;
    this.redRounds = 0;
    this.roundBanner = '';
    this.roundBannerTimer = 0;
    this.blueAltar = 0;
    this.redAltar = 0;
    this.altarStates = [];
    this.blueGoals = 0;
    this.redGoals = 0;
    this.goalResetTimer = 0;
    this.ball = null;
    this.fogRadius = 3000;
    this.fogCenter = { x: this.map.width * 0.5, y: this.map.height * 0.5 };
    this.matchResult = null;
    this.damageVignette = 0;
    this.eventToast = '';
    this.eventToastTimer = 0;
    this.lastGemTick = -1;
    this.dueloFogAnnounced = false;
    this.lobbyPreviewHero = this.createPreviewEntity();

    this.handleResize();
    window.addEventListener('resize', this.handleResize);
  }

  handleResize = () => {
    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.viewW * this.dpr);
    this.canvas.height = Math.round(this.viewH * this.dpr);
    this.canvas.style.width = `${this.viewW}px`;
    this.canvas.style.height = `${this.viewH}px`;
    this.camera.zoom = this.viewW < 640 ? 0.76 : this.viewW < 960 ? 0.88 : 0.98;
  };

  createPreviewEntity() {
    const hero = getHeroById(this.selectedHeroId);
    return {
      id: 'preview',
      hero,
      skinId: this.selectedSkinId,
      team: 'blue',
      x: 0,
      y: 0,
      radius: hero.radius,
      aimAngle: 0.25,
      moveAngle: 0,
      speedRatio: 0,
      walkPhase: 0,
      squashX: 1,
      squashY: 1,
      attackTimer: 0,
      attackDuration: hero.attackDuration || 0.3,
      seed: 0.3,
    };
  }

  setSelection({ heroId, skinId, modeId, mapId, biomeId, difficulty }) {
    const isSkinUnlockedFn = this.callbacks.isSkinUnlocked || null;
    if (heroId !== undefined) {
      this.selectedHeroId = heroId;
      const h = getHeroById(heroId);
      const wanted = skinId !== undefined ? skinId : this.selectedSkinId;
      const matchSkin = h.skins?.find((s) => s.id === wanted);
      this.selectedSkinId =
        matchSkin && (!isSkinUnlockedFn || isSkinUnlockedFn(h.id, matchSkin))
          ? matchSkin.id
          : 'base';
    } else if (skinId !== undefined) {
      const h = getHeroById(this.selectedHeroId);
      const matchSkin = h.skins?.find((s) => s.id === skinId);
      this.selectedSkinId =
        matchSkin && (!isSkinUnlockedFn || isSkinUnlockedFn(h.id, matchSkin))
          ? matchSkin.id
          : 'base';
    }
    if (modeId !== undefined) {
      this.selectedModeId = modeId;
      this.mode = getModeById(modeId);
      const validMaps = getMapsForMode(modeId);
      if (!validMaps.some((m) => m.id === this.selectedMapId)) {
        this.selectedMapId = validMaps[0].id;
      }
    }
    if (mapId !== undefined) {
      const validMaps = getMapsForMode(this.selectedModeId);
      this.selectedMapId = validMaps.some((m) => m.id === mapId) ? mapId : validMaps[0].id;
    }
    if (biomeId !== undefined) {
      this.selectedBiomeId = biomeId;
      this.biome = getBiomeById(biomeId);
    }
    if (difficulty !== undefined) {
      this.selectedDifficulty = difficulty;
    }

    this.lobbyPreviewHero = this.createPreviewEntity();
  }

  setForceFallback(enabled) {
    this.forceFallback = Boolean(enabled);
  }

  createEntity(id, hero, skinId, team, x, y, isPlayer = false, idx = 0, level = 1) {
    const scaled = getScaledStats(hero, level);
    return {
      id,
      hero,
      skinId,
      team,
      isPlayer,
      level: scaled.level,
      x,
      y,
      spawnX: x,
      spawnY: y,
      vx: 0,
      vy: 0,
      radius: hero.radius,
      aimAngle: team === 'blue' ? -Math.PI * 0.5 : Math.PI * 0.5,
      moveAngle: 0,
      speedRatio: 0,
      walkPhase: idx * 0.9,
      squashX: 1,
      squashY: 1,
      attackTimer: 0,
      attackDuration: hero.attackDuration || 0.28,
      attackCooldown: 0,
      hp: scaled.hp,
      maxHp: scaled.hp,
      alive: true,
      respawnTimer: 0,
      ammo: hero.maxAmmo || 3,
      maxAmmo: hero.maxAmmo || 3,
      superCharge: 0,
      gadgetUses: hero.gadgetUses || 3,
      gadgetCooldown: 0,
      fragments: 0,
      powerSeals: 0,
      kills: 0,
      deaths: 0,
      damageDealt: 0,
      inBush: false,
      invulnTimer: 0,
      outOfCombatTimer: 0,
      regenTickTimer: 0,
      regenSparkTimer: 0,
      isRegenerating: false,
      revealTimer: 0,
      invisibleTimer: 0,
      poisonTimer: 0,
      poisonTick: 0,
      poisonDotAccum: 0,
      burnTimer: 0,
      burnTick: 0,
      burnDotAccum: 0,
      slowTimer: 0,
      stunTimer: 0,
      polymorphTimer: 0,
      weakenTimer: 0,
      healBlockTimer: 0,
      charmTimer: 0,
      damageReduceTimer: 0,
      hasBall: false,
      shieldHp: 0,
      shieldTimer: 0,
      speedBoostTimer: 0,
      hitFlashTimer: 0,
      dashTimer: 0,
      dashVx: 0,
      dashVy: 0,
      buffBreakWall: false,
      buffSlowNext: false,
      buffHealFlask: false,
      lastAttackerId: null,
      altarPref: idx,
      aiDifficulty: null,
      seed: idx * 1.4 + 0.3,
      aiTimer: 0,
      aiStrafeSign: idx % 2 === 0 ? 1 : -1,
    };
  }

  startMatch() {
    this.mode = getModeById(this.selectedModeId);

    // Mapa y bioma/textura aleatorios en cada partida o revancha
    const validMaps = getMapsForMode(this.selectedModeId);
    const randomMap = validMaps[Math.floor(Math.random() * validMaps.length)];
    const randomBiome = BIOMES[Math.floor(Math.random() * BIOMES.length)];
    this.selectedMapId = randomMap.id;
    this.selectedBiomeId = randomBiome.id;
    this.biome = getBiomeById(this.selectedBiomeId);
    this.map = createArenaMap(this.selectedModeId, this.selectedMapId);
    this.obstacles = getActiveObstacles(this.map);
    this.attacks.clear();

    this.entities = [];
    this.fragments = [];
    this.powerSeals = [];
    this.matchTime = 0;
    this.roundTime = 0;
    this.gemSpawnTimer = 1.2; // Primer fragmento aparece enseguida
    this.blueGems = 0;
    this.redGems = 0;
    this.gemCountdownTeam = null;
    this.gemCountdown = 0;
    this.lastGemTick = -1;
    this.dueloFogAnnounced = false;
    this.damageVignette = 0;
    this.eventToast = '';
    this.eventToastTimer = 0;
    this.blueRounds = 0;
    this.redRounds = 0;
    this.blueAltar = 0;
    this.redAltar = 0;
    this.altarStates = (this.map.altars || []).map(() => ({
      bluePct: 0,
      redPct: 0,
      owner: null,
      contested: false,
      burstAge: 99,
      sparkTimer: 0,
    }));
    this.blueGoals = 0;
    this.redGoals = 0;
    this.goalResetTimer = 0;
    this.ball = this.selectedModeId === 'balon'
      ? {
          x: this.map.ballSpawn ? this.map.ballSpawn.x : this.map.width * 0.5,
          y: this.map.ballSpawn ? this.map.ballSpawn.y : this.map.height * 0.5,
          vx: 0,
          vy: 0,
          radius: 17,
          carrierId: null,
          pickupLock: 0,
          superShot: false,
          spin: 0,
        }
      : null;
    this.roundBanner = '';
    this.roundBannerTimer = 0;
    this.matchResult = null;
    this.fogCenter = { x: this.map.width * 0.5, y: this.map.height * 0.5 };
    this.fogRadius = this.selectedModeId === 'showdown' ? 1280 : 3000;

    const playerHero = getHeroById(this.selectedHeroId);
    const isSkinUnlockedFn = this.callbacks.isSkinUnlocked || null;
    const activePlayerSkin = playerHero.skins?.find((s) => s.id === this.selectedSkinId);
    const safePlayerSkinId =
      activePlayerSkin && (!isSkinUnlockedFn || isSkinUnlockedFn(playerHero.id, activePlayerSkin))
        ? activePlayerSkin.id
        : 'base';
    this.selectedSkinId = safePlayerSkinId;

    // Emparejamiento justo: todos los bots (aliados y enemigos) usan el MISMO nivel que el jugador
    const matchLevel = this.callbacks.getPlayerLevel
      ? this.callbacks.getPlayerLevel(playerHero.id)
      : 1;

    const otherHeroesPool = shuffleArray(HEROES.filter((h) => h.id !== playerHero.id));
    const pickBotDiff = () =>
      this.selectedDifficulty === 'mixta'
        ? AI_TIERS[Math.floor(Math.random() * AI_TIERS.length)]
        : this.selectedDifficulty;

    if (this.selectedModeId === 'showdown') {
      const spawns = shuffleArray(this.map.showdownSpawns);
      this.player = this.createEntity('player', playerHero, safePlayerSkinId, 'solo_0', spawns[0].x, spawns[0].y, true, 0, matchLevel);
      this.entities.push(this.player);

      // 9 bots aleatorios: recorre dinámicamente todo el roster activo (escala con +7 futuros héroes)
      const botPool = [...otherHeroesPool];
      while (botPool.length < 9) {
        botPool.push(...shuffleArray(HEROES));
      }
      const botHeroes = botPool.slice(0, 9);
      for (let i = 0; i < 9; i++) {
        const h = botHeroes[i];
        const skinId = pickRandomSkinId(h, isSkinUnlockedFn);
        const bot = this.createEntity(`bot_${i + 1}`, h, skinId, `solo_${i + 1}`, spawns[i + 1].x, spawns[i + 1].y, false, i + 1, matchLevel);
        bot.aiDifficulty = pickBotDiff();
        this.entities.push(bot);
      }
    } else {
      const blueSpawns = this.map.teamSpawns.blue;
      const redSpawns = this.map.teamSpawns.red;

      // Aliados: 2 héroes aleatorios distintos entre sí y distintos al jugador
      const allyHeroes = otherHeroesPool.slice(0, 2);
      // Enemigos: 3 héroes aleatorios del roster activo, sin repetir dentro del equipo rojo
      const enemyHeroes = shuffleArray(HEROES).slice(0, 3);

      this.player = this.createEntity('player', playerHero, safePlayerSkinId, 'blue', blueSpawns[1].x, blueSpawns[1].y, true, 0, matchLevel);
      this.entities.push(this.player);

      const ally1 = this.createEntity('ally_1', allyHeroes[0], pickRandomSkinId(allyHeroes[0], isSkinUnlockedFn), 'blue', blueSpawns[0].x, blueSpawns[0].y, false, 1, matchLevel);
      ally1.aiDifficulty = pickBotDiff();
      const ally2 = this.createEntity('ally_2', allyHeroes[1], pickRandomSkinId(allyHeroes[1], isSkinUnlockedFn), 'blue', blueSpawns[2].x, blueSpawns[2].y, false, 2, matchLevel);
      ally2.aiDifficulty = pickBotDiff();
      this.entities.push(ally1, ally2);

      for (let i = 0; i < 3; i++) {
        const h = enemyHeroes[i];
        const skinId = pickRandomSkinId(h, isSkinUnlockedFn);
        const enemy = this.createEntity(`enemy_${i}`, h, skinId, 'red', redSpawns[i].x, redSpawns[i].y, false, i + 3, matchLevel);
        enemy.aiDifficulty = pickBotDiff();
        this.entities.push(enemy);
      }
    }

    this.input.clear();
    this.camera.snap(this.player.x, this.player.y);
    this.state = 'playing';

    if (this.callbacks.onStateChange) {
      this.callbacks.onStateChange('playing', this.getHudSnapshot());
    }
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.input.clear();
      if (this.callbacks.onStateChange) {
        this.callbacks.onStateChange('paused', this.getHudSnapshot());
      }
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.input.clear();
      this.lastTimestamp = performance.now();
      if (this.callbacks.onStateChange) {
        this.callbacks.onStateChange('playing', this.getHudSnapshot());
      }
    }
  }

  returnToLobby() {
    this.state = 'lobby';
    this.input.clear();
    this.attacks.clear();
    this.matchResult = null;
    this.damageVignette = 0;
    this.eventToast = '';
    this.eventToastTimer = 0;
    this.lastGemTick = -1;
    this.dueloFogAnnounced = false;
    this.lobbyPreviewHero = this.createPreviewEntity();
    if (this.callbacks.onStateChange) {
      this.callbacks.onStateChange('lobby', this.getHudSnapshot());
    }
  }

  isInsideAnyBush(x, y) {
    for (let i = 0; i < this.map.bushes.length; i++) {
      if (isPointInRect(x, y, this.map.bushes[i])) return true;
    }
    for (let i = 0; i < this.attacks.zones.length; i++) {
      const z = this.attacks.zones[i];
      if (z.kind === 'smoke_bush' && Math.hypot(x - z.x, y - z.y) <= z.radius) return true;
    }
    return false;
  }

  isEnemyVisible = (viewer, target) => {
    if (!target.alive) return false;
    if (viewer.team === target.team) return true;
    if (target.revealTimer > 0) return true;
    if (!target.inBush && target.invisibleTimer <= 0) return true;
    // Revelar si está muy cerca
    const d = Math.hypot(target.x - viewer.x, target.y - viewer.y);
    return d <= 118;
  };

  showToast(text, duration = 2.2) {
    this.eventToast = text;
    this.eventToastTimer = duration;
  }

  damageEntity = (target, amount, attackerId, opts = {}) => {
    if (!target.alive || amount <= 0) return;
    if ((target.invulnTimer || 0) > 0) return;

    let dmg = amount;
    // Reducción de daño por Estandarte Sagrado (Juana de Arco)
    if ((target.damageReduceTimer || 0) > 0) {
      dmg *= 0.7;
    }
    // Debuff de daño infligido por Mata Hari (-15%)
    if (attackerId) {
      const att = this.entities.find((x) => x.id === attackerId);
      if (att && (att.weakenTimer || 0) > 0) {
        dmg *= 0.85;
      }
    }
    if (target.shieldHp > 0 && target.shieldTimer > 0) {
      const absorbed = Math.min(target.shieldHp, dmg);
      target.shieldHp -= absorbed;
      dmg -= absorbed;
      if (absorbed > 0) {
        this.attacks.spawnFloatingText(target.x, target.y, `🛡 ${Math.round(absorbed)}`, '#fef08a', 13);
      }
      if (dmg <= 0) return;
    }

    target.hp = Math.max(0, target.hp - dmg);
    target.hitFlashTimer = 0.14;
    target.revealTimer = Math.max(target.revealTimer, 1.3);
    target.outOfCombatTimer = 0;
    target.regenTickTimer = 0;
    target.isRegenerating = false;
    target.lastAttackerId = attackerId || target.lastAttackerId;

    if (target.isPlayer) {
      this.damageVignette = Math.min(0.75, this.damageVignette + 0.35);
      this.sound.playHit(false);
    } else if (attackerId === 'player') {
      this.sound.playHit(Boolean(opts.crit));
    }

    const textColor = opts.crit ? '#facc15' : target.team === 'blue' || target.isPlayer ? '#fca5a5' : '#ffffff';
    this.attacks.spawnFloatingText(
      target.x,
      target.y,
      opts.crit ? `CRÍT ${Math.round(dmg)}!` : `${Math.round(dmg)}`,
      textColor,
      opts.crit ? 17 : 14
    );

    if (opts.poisonDuration) {
      target.poisonTimer = Math.max(target.poisonTimer, opts.poisonDuration);
      target.poisonTick = opts.poisonTick || 90;
    }
    if (opts.burnDuration) {
      target.burnTimer = Math.max(target.burnTimer, opts.burnDuration);
      target.burnTick = opts.burnTick || 110;
    }
    if (opts.slowDuration) {
      target.slowTimer = Math.max(target.slowTimer, opts.slowDuration);
    }
    if (opts.stunDuration) {
      target.stunTimer = Math.max(target.stunTimer, opts.stunDuration);
    }
    if (opts.polymorphDuration) {
      target.polymorphTimer = Math.max(target.polymorphTimer, opts.polymorphDuration);
    }
    if (opts.weakenDuration) {
      target.weakenTimer = Math.max(target.weakenTimer, opts.weakenDuration);
    }
    if (opts.healBlockDuration) {
      target.healBlockTimer = Math.max(target.healBlockTimer, opts.healBlockDuration);
    }
    if (opts.charmDuration) {
      target.charmTimer = Math.max(target.charmTimer, opts.charmDuration);
    }
    if (opts.revealed) {
      target.revealTimer = Math.max(target.revealTimer, 2.5);
    }
    if (opts.knockback && opts.knockAngle !== undefined) {
      target.vx += Math.cos(opts.knockAngle) * opts.knockback;
      target.vy += Math.sin(opts.knockAngle) * opts.knockback;
    }

    // Cargar Súper y estadísticas del atacante
    if (attackerId) {
      const attacker = this.entities.find((e) => e.id === attackerId);
      if (attacker) {
        attacker.damageDealt = (attacker.damageDealt || 0) + Math.round(dmg);
        if (attacker.alive && opts.superCharge) {
          const prev = attacker.superCharge;
          attacker.superCharge = Math.min(100, attacker.superCharge + opts.superCharge);
          if (attacker.isPlayer && prev < 100 && attacker.superCharge >= 100) {
            this.sound.playSuperReady();
            this.showToast('¡Súper lista! (E)', 1.8);
          }
        }
      }
    }

    if (target.hp <= 0) {
      this.handleEntityDeath(target);
    }
  };

  healEntity = (target, amount, opts = {}) => {
    if (!target.alive || amount <= 0) return;
    if ((target.healBlockTimer || 0) > 0) return; // Bloqueado por Lanza Maldita (Cú Chulainn)
    const before = target.hp;
    target.hp = Math.min(target.maxHp, target.hp + amount);
    const healed = Math.round(target.hp - before);
    if (healed > 0) {
      this.attacks.spawnFloatingText(target.x, target.y, `+${healed}`, '#4ade80', opts.isRegen ? 13 : 14);
      if (target.isPlayer) {
        if (opts.isRegen) this.sound.playRegenTick();
        else this.sound.playHeal();
      }
    }
  };

  damageObstacle = (obs, amount) => {
    if (!obs.destructible || obs.hp <= 0) return;
    obs.hp = Math.max(0, obs.hp - amount);
    this.attacks.emitBurst(obs.x + obs.w * 0.5, obs.y + obs.h * 0.5, '#fbbf24', 5, 110, 0.25);

    if (obs.hp <= 0) {
      this.obstacles = getActiveObstacles(this.map);
      this.attacks.emitBurst(obs.x + obs.w * 0.5, obs.y + obs.h * 0.5, '#f59e0b', 18, 190, 0.42);
      this.camera.addShake(4.5, 0.12);
      this.sound.playBoxBreak();

      // En Showdown, las cajas sueltan un Sello de Poder
      if (obs.kind === 'power_box') {
        this.powerSeals.push({
          x: obs.x + obs.w * 0.5,
          y: obs.y + obs.h * 0.5,
          age: 0,
        });
      }
    }
  };

  // Evita que Fragmentos o Sellos de Poder queden atrapados dentro de muros o cajas
  findSafePickupPos(x, y, radius = 16) {
    const pt = {
      x: Math.max(40, Math.min(this.map.width - 40, x)),
      y: Math.max(40, Math.min(this.map.height - 40, y)),
      radius,
    };
    resolveArenaCollisions(pt, this.map, this.obstacles);
    return { x: pt.x, y: pt.y };
  }

  handleEntityDeath(entity) {
    entity.alive = false;
    entity.deaths++;
    entity.vx = 0;
    entity.vy = 0;
    this.attacks.emitBurst(entity.x, entity.y, entity.hero.fallbackColor, 20, 210, 0.45);

    if (entity.lastAttackerId) {
      const killer = this.entities.find((e) => e.id === entity.lastAttackerId);
      if (killer) {
        killer.kills++;
        if (killer.isPlayer) {
          this.sound.playKill();
          this.showToast(`¡Eliminaste a ${entity.hero.name}!`, 2.0);
        }
      }
    }
    if (entity.isPlayer) {
      this.showToast('¡Fuiste eliminado!', 2.0);
    }

    // Soltar Fragmentos en modo Gemas (sin quedar atrapados dentro de muros)
    if (this.selectedModeId === 'gemas' && entity.fragments > 0) {
      const drop = entity.fragments;
      entity.fragments = 0;
      for (let i = 0; i < drop; i++) {
        const a = (i / drop) * Math.PI * 2 + Math.random() * 0.3;
        const pos = this.findSafePickupPos(entity.x + Math.cos(a) * 32, entity.y + Math.sin(a) * 32);
        this.fragments.push({ x: pos.x, y: pos.y, age: 0 });
      }
    }

    // Soltar Sellos de Poder en Showdown
    if (this.selectedModeId === 'showdown') {
      const drops = Math.max(1, Math.min(5, Math.ceil((entity.powerSeals || 0) * 0.5) + 1));
      entity.powerSeals = 0;
      for (let i = 0; i < drops; i++) {
        const a = (i / drops) * Math.PI * 2;
        const pos = this.findSafePickupPos(entity.x + Math.cos(a) * 28, entity.y + Math.sin(a) * 28);
        this.powerSeals.push({ x: pos.x, y: pos.y, age: 0 });
      }
    }

    // Reaparición (en Fragmentos, Altares y Balón Brawl)
    if (this.selectedModeId === 'gemas' || this.selectedModeId === 'altares' || this.selectedModeId === 'balon') {
      entity.respawnTimer = 4.0;
    }

    // Soltar balón al morir
    if (this.ball && this.ball.carrierId === entity.id) {
      this.ball.carrierId = null;
      this.ball.pickupLock = 0.25;
      this.ball.superShot = false;
      entity.hasBall = false;
    }

    if (entity.isPlayer) {
      this.camera.addShake(8, 0.25);
    }
  }

  respawnEntity(entity) {
    entity.alive = true;
    entity.x = entity.spawnX;
    entity.y = entity.spawnY;
    entity.hp = entity.maxHp;
    entity.ammo = entity.maxAmmo;
    entity.poisonTimer = 0;
    entity.burnTimer = 0;
    entity.slowTimer = 0;
    entity.stunTimer = 0;
    entity.polymorphTimer = 0;
    entity.weakenTimer = 0;
    entity.healBlockTimer = 0;
    entity.charmTimer = 0;
    entity.damageReduceTimer = 0;
    entity.hasBall = false;
    entity.shieldHp = 0;
    entity.shieldTimer = 0;
    entity.revealTimer = 0;
    entity.invisibleTimer = 0;
    entity.outOfCombatTimer = 0;
    entity.regenTickTimer = 0;
    entity.regenSparkTimer = 0;
    entity.isRegenerating = false;
    entity.invulnTimer = this.selectedModeId === 'duelo' ? 1.2 : 2.2;
    entity.vx = 0;
    entity.vy = 0;
    this.attacks.emitBurst(entity.x, entity.y, '#38bdf8', 14, 150, 0.35);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
  }

  loop = (now) => {
    if (!this.running) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTimestamp) / 1000));
    this.lastTimestamp = now;
    this.time += dt;

    this.fpsFrames++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsTimer);
      this.fpsFrames = 0;
      this.fpsTimer = 0;
    }

    if (this.state === 'playing' || this.state === 'paused') {
      if (this.input.consumePause()) {
        this.togglePause();
      }
    }

    if (this.state === 'playing') {
      this.updatePlaying(dt);
    } else if (this.state === 'lobby') {
      this.lobbyPreviewHero.aimAngle = Math.sin(this.time * 0.65) * 0.35;
    }

    this.render();

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.08 && this.callbacks.onHudUpdate) {
      this.hudSyncTimer = 0;
      this.callbacks.onHudUpdate(this.getHudSnapshot());
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  updatePlaying(dt) {
    this.matchTime += dt;
    this.roundTime += dt;
    if (this.roundBannerTimer > 0) this.roundBannerTimer = Math.max(0, this.roundBannerTimer - dt);
    if (this.eventToastTimer > 0) this.eventToastTimer = Math.max(0, this.eventToastTimer - dt);
    if (this.damageVignette > 0) this.damageVignette = Math.max(0, this.damageVignette - dt * 1.9);

    // 1. Actualizar cada héroe (jugador + bots)
    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (!e.alive) {
        if (e.respawnTimer > 0) {
          e.respawnTimer -= dt;
          if (e.respawnTimer <= 0) this.respawnEntity(e);
        }
        continue;
      }

      // Timers de estados
      if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      if (e.attackTimer > 0) e.attackTimer = Math.max(0, e.attackTimer - dt);
      if (e.gadgetCooldown > 0) e.gadgetCooldown = Math.max(0, e.gadgetCooldown - dt);
      if (e.revealTimer > 0) e.revealTimer = Math.max(0, e.revealTimer - dt);
      if (e.invisibleTimer > 0) e.invisibleTimer = Math.max(0, e.invisibleTimer - dt);
      if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);
      if (e.stunTimer > 0) e.stunTimer = Math.max(0, e.stunTimer - dt);
      if (e.polymorphTimer > 0) e.polymorphTimer = Math.max(0, e.polymorphTimer - dt);
      if (e.weakenTimer > 0) e.weakenTimer = Math.max(0, e.weakenTimer - dt);
      if (e.healBlockTimer > 0) e.healBlockTimer = Math.max(0, e.healBlockTimer - dt);
      if (e.charmTimer > 0) e.charmTimer = Math.max(0, e.charmTimer - dt);
      if (e.damageReduceTimer > 0) e.damageReduceTimer = Math.max(0, e.damageReduceTimer - dt);
      if (e.speedBoostTimer > 0) e.speedBoostTimer = Math.max(0, e.speedBoostTimer - dt);
      if (e.hitFlashTimer > 0) e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
      if (e.invulnTimer > 0) e.invulnTimer = Math.max(0, e.invulnTimer - dt);
      if (e.shieldTimer > 0) {
        e.shieldTimer -= dt;
        if (e.shieldTimer <= 0) e.shieldHp = 0;
      }

      // Daño por veneno / quemadura
      if (e.poisonTimer > 0) {
        e.poisonTimer -= dt;
        e.poisonDotAccum += dt;
        if (e.poisonDotAccum >= 0.5) {
          e.poisonDotAccum = 0;
          this.damageEntity(e, e.poisonTick, e.lastAttackerId, {});
          if (!e.alive) continue;
        }
      }
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.burnDotAccum += dt;
        if (e.burnDotAccum >= 0.5) {
          e.burnDotAccum = 0;
          this.damageEntity(e, e.burnTick, e.lastAttackerId, {});
          if (!e.alive) continue;
        }
      }

      // Recarga de munición (3 barras)
      if (e.ammo < e.maxAmmo) {
        const reloadSpeed = 1 / (e.hero.reloadTime || 1.2);
        e.ammo = Math.min(e.maxAmmo, e.ammo + reloadSpeed * dt);
      }

      // Regeneración pasiva de vida fuera de combate (estilo Brawl Stars)
      const statusBlocksRegen = e.poisonTimer > 0 || e.burnTimer > 0 || e.healBlockTimer > 0;
      if (e.hp < e.maxHp && !statusBlocksRegen) {
        e.outOfCombatTimer = (e.outOfCombatTimer || 0) + dt;
        if (e.outOfCombatTimer >= REGEN_DELAY) {
          e.isRegenerating = true;
          e.regenTickTimer = (e.regenTickTimer || 0) + dt;
          e.regenSparkTimer = (e.regenSparkTimer || 0) + dt;
          if (e.regenSparkTimer >= 0.22) {
            e.regenSparkTimer = 0;
            this.attacks.particles.push({
              x: e.x + (Math.random() - 0.5) * 28,
              y: e.y + 4 + (Math.random() - 0.5) * 14,
              vx: (Math.random() - 0.5) * 18,
              vy: -36 - Math.random() * 24,
              size: 2.8 + Math.random() * 2.4,
              color: Math.random() > 0.4 ? '#4ade80' : '#bbf7d0',
              age: 0,
              life: 0.46,
              drag: 1.5,
            });
          }
          if (e.regenTickTimer >= REGEN_TICK_INTERVAL) {
            e.regenTickTimer -= REGEN_TICK_INTERVAL;
            const healAmount = Math.round(e.maxHp * REGEN_RATE_PER_SEC * REGEN_TICK_INTERVAL);
            this.healEntity(e, healAmount, { isRegen: true });
          }
        } else {
          e.isRegenerating = false;
          e.regenTickTimer = 0;
        }
      } else {
        e.isRegenerating = false;
        e.regenTickTimer = 0;
        if (e.hp >= e.maxHp) e.outOfCombatTimer = REGEN_DELAY;
      }

      // Daño por niebla arcana
      if (this.fogRadius < 2500) {
        const fd = Math.hypot(e.x - this.fogCenter.x, e.y - this.fogCenter.y);
        if (fd > this.fogRadius) {
          e.fogAccum = (e.fogAccum || 0) + dt;
          if (e.fogAccum >= 0.7) {
            e.fogAccum = 0;
            this.damageEntity(e, this.selectedModeId === 'showdown' ? 420 : 380, null, {});
            if (!e.alive) continue;
          }
        }
      }

      // Control de entrada (Jugador o Bot IA)
      const disabled = e.stunTimer > 0 || e.polymorphTimer > 0 || e.charmTimer > 0;
      let moveX = 0;
      let moveY = 0;
      let aimX = e.x + Math.cos(e.aimAngle) * 160;
      let aimY = e.y + Math.sin(e.aimAngle) * 160;
      let wantsAttack = false;
      let wantsSuper = false;
      let wantsGadget = false;

      if (e.charmTimer > 0) {
        // Encanto de Mata Hari: camina errático y no puede atacar
        const cAng = this.time * 3.5 + (e.seed || 0) * 4;
        moveX = Math.cos(cAng) * 0.7;
        moveY = Math.sin(cAng) * 0.7;
      } else if (e.isPlayer) {
        const mv = this.input.getMoveVector();
        moveX = mv.x;
        moveY = mv.y;
        if (this.input.hasMouseMoved && !this.input.joyActive) {
          const wm = this.camera.screenToWorld(this.input.mouseScreenX, this.input.mouseScreenY, this.viewW, this.viewH);
          aimX = wm.x;
          aimY = wm.y;
          e.aimAngle = Math.atan2(aimY - e.y, aimX - e.x);
        } else if (Math.hypot(moveX, moveY) > 0.15) {
          e.aimAngle = Math.atan2(moveY, moveX);
          aimX = e.x + Math.cos(e.aimAngle) * (e.hero.range || 220);
          aimY = e.y + Math.sin(e.aimAngle) * (e.hero.range || 220);
        }
        wantsAttack = this.input.consumeAttack();
        wantsSuper = this.input.consumeSuper();
        wantsGadget = this.input.consumeGadget();
      } else if (!disabled) {
        const ai = updateBotAI(e, dt, {
          difficulty: e.aiDifficulty || this.selectedDifficulty,
          entities: this.entities,
          map: this.map,
          modeId: this.selectedModeId,
          fragments: this.fragments,
          powerSeals: this.powerSeals,
          fogRadius: this.fogRadius,
          fogCenter: this.fogCenter,
          isEnemyVisible: this.isEnemyVisible,
          obstacles: this.obstacles,
          blueGems: this.blueGems,
          redGems: this.redGems,
          gemCountdownTeam: this.gemCountdownTeam,
          altarStates: this.altarStates,
          ball: this.ball,
        });
        moveX = ai.moveX;
        moveY = ai.moveY;
        aimX = ai.aimX;
        aimY = ai.aimY;
        e.aimAngle = ai.aimAngle;
        wantsAttack = ai.wantsAttack;
        wantsSuper = ai.wantsSuper;
        wantsGadget = ai.wantsGadget;
      }

      // Movimiento y velocidad (con modificadores de slow/speedBoost/dash)
      let maxSpeed = SPEED_TIERS[e.hero.speedTier] || 230;
      if (e.speedBoostTimer > 0) maxSpeed *= 1.32;
      if (e.slowTimer > 0) maxSpeed *= 0.62;
      if (e.polymorphTimer > 0) maxSpeed *= 0.55;
      if (e.hasBall) maxSpeed *= 0.93;

      if (e.dashTimer > 0) {
        e.dashTimer -= dt;
        e.vx = e.dashVx;
        e.vy = e.dashVy;
      } else {
        const mag = Math.hypot(moveX, moveY);
        const nx = mag > 1 ? moveX / mag : moveX;
        const ny = mag > 1 ? moveY / mag : moveY;
        const targetVx = disabled && e.stunTimer > 0 ? 0 : nx * maxSpeed;
        const targetVy = disabled && e.stunTimer > 0 ? 0 : ny * maxSpeed;
        const accel = 1 - Math.exp(-14 * dt);
        e.vx += (targetVx - e.vx) * accel;
        e.vy += (targetVy - e.vy) * accel;

        // Tope estricto: ningún bot ni jugador supera su maxSpeed normal (sin boosts extra)
        const curSpd = Math.hypot(e.vx, e.vy);
        if (curSpd > maxSpeed) {
          e.vx = (e.vx / curSpd) * maxSpeed;
          e.vy = (e.vy / curSpd) * maxSpeed;
        }
      }

      e.x += e.vx * dt;
      e.y += e.vy * dt;
      resolveArenaCollisions(e, this.map, this.obstacles);

      // Animación procedural
      const spd = Math.hypot(e.vx, e.vy);
      e.speedRatio = Math.min(1, spd / Math.max(1, maxSpeed));
      if (spd > 10) {
        e.moveAngle = Math.atan2(e.vy, e.vx);
        e.walkPhase += dt * (7.5 + e.speedRatio * 6.5);
      } else {
        e.walkPhase *= 0.9;
      }
      const sqRelax = 1 - Math.exp(-12 * dt);
      e.squashX += (1 - e.squashX) * sqRelax;
      e.squashY += (1 - e.squashY) * sqRelax;

      // Sigilo en arbusto
      e.inBush = this.isInsideAnyBush(e.x, e.y);

      // Estela de polvo dorada para Aquiles
      if (e.isPlayer && e.speedRatio > 0.45 && e.hero.id === 'aquiles') {
        this.dustTimer += dt;
        if (this.dustTimer >= 0.032) {
          this.dustTimer = 0;
          this.attacks.emitSprintDust(e.x, e.y, e.vx, e.vy, 'rgba(253, 224, 71, 0.78)');
        }
      }

      // Ejecutar acciones si no está aturdido/polimorfeado
      if (!disabled) {
        if (GADGETS_ENABLED && wantsGadget && e.gadgetUses > 0 && e.gadgetCooldown <= 0) {
          e.gadgetUses--;
          e.gadgetCooldown = e.hero.gadgetCooldown || 7;
          const label = this.attacks.activateGadget(e);
          if (e.isPlayer) {
            this.sound.playGadget();
            if (label) this.attacks.spawnFloatingText(e.x, e.y, label, '#fef08a', 14);
          }
        }
        if (wantsSuper && e.superCharge >= 100) {
          if (e.hasBall && this.ball && this.ball.carrierId === e.id) {
            // ¡SÚPER TIRO en Balón Brawl!
            e.superCharge = 0;
            this.kickBall(e, true);
            continue;
          }
          e.superCharge = 0;
          e.revealTimer = Math.max(e.revealTimer, 1.4);
          e.outOfCombatTimer = 0;
          e.regenTickTimer = 0;
          e.isRegenerating = false;
          e.attackTimer = e.attackDuration;
          e.squashX = 1.22;
          e.squashY = 0.8;
          const isShadow = getActiveSkin(e.hero, e.skinId).body.style === 'shadow_knight';
          const fb = this.attacks.spawnSuper(e, aimX, aimY, this.map);
          if (fb.lunge) {
            e.vx += Math.cos(e.aimAngle) * fb.lunge;
            e.vy += Math.sin(e.aimAngle) * fb.lunge;
          }
          if (e.isPlayer) {
            this.camera.addShake(fb.shake || 7, 0.16);
            this.sound.playSuper(e.hero.id, isShadow);
          }
        } else if (wantsAttack && e.hasBall && this.ball && this.ball.carrierId === e.id) {
          // Patear o pasar el balón
          this.kickBall(e, false);
        } else if (wantsAttack && e.attackCooldown <= 0 && e.ammo >= 1) {
          e.ammo -= 1;
          e.attackTimer = e.attackDuration;
          e.attackCooldown = e.hero.attackCooldown || 0.32;
          e.revealTimer = Math.max(e.revealTimer, 1.2);
          e.outOfCombatTimer = 0;
          e.regenTickTimer = 0;
          e.isRegenerating = false;
          e.squashX = 1.15;
          e.squashY = 0.87;
          const isShadow = getActiveSkin(e.hero, e.skinId).body.style === 'shadow_knight';
          const fb = this.attacks.spawnBasicAttack(e, aimX, aimY, this.map);
          if (fb.lunge) {
            e.vx += Math.cos(e.aimAngle) * fb.lunge;
            e.vy += Math.sin(e.aimAngle) * fb.lunge;
          }
          if (e.isPlayer) {
            this.camera.addShake(fb.shake || 2.5, 0.09);
            this.sound.playAttack(e.hero.id, isShadow);
          }
        }
      }
    }

    // 1b. Separación suave entre héroes vivos (evita que se apilen en cuerpo a cuerpo)
    for (let i = 0; i < this.entities.length; i++) {
      const a = this.entities[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < this.entities.length; j++) {
        const b = this.entities[j];
        if (!b.alive) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.radius + b.radius - 4;
        const dSq = dx * dx + dy * dy;
        if (dSq > 0.01 && dSq < minDist * minDist) {
          const d = Math.sqrt(dSq);
          const overlap = (minDist - d) * 0.45;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
          resolveArenaCollisions(a, this.map, this.obstacles);
          resolveArenaCollisions(b, this.map, this.obstacles);
        }
      }
    }

    // 2. Actualizar ataques / proyectiles / zonas
    this.attacks.update(dt, this.map, this.obstacles, this.entities, {
      onDamageEntity: this.damageEntity,
      onHealEntity: this.healEntity,
      onDamageObstacle: this.damageObstacle,
      onFlaskBreak: () => this.sound.playFlaskBreak(),
    });

    // 3. Reglas del modo de juego activo
    this.updateModeLogic(dt);

    // 4. Cámara suave centrada en el jugador
    const p = this.player;
    const lookX = Math.cos(p.aimAngle) * 32;
    const lookY = Math.sin(p.aimAngle) * 20;
    this.camera.update(dt, p.x, p.y, this.viewW, this.viewH, this.map.width, this.map.height, lookX, lookY);
  }

  updateModeLogic(dt) {
    if (this.selectedModeId === 'gemas') {
      // Generar fragmentos en el cristal central
      this.gemSpawnTimer -= dt;
      if (this.gemSpawnTimer <= 0 && this.fragments.length < 18) {
        this.gemSpawnTimer = 4.5;
        const a = Math.random() * Math.PI * 2;
        this.fragments.push({
          x: this.map.gemSpawner.x + Math.cos(a) * (32 + Math.random() * 28),
          y: this.map.gemSpawner.y + Math.sin(a) * (32 + Math.random() * 28),
          age: 0,
        });
      }

      // Recolección
      for (let i = this.fragments.length - 1; i >= 0; i--) {
        const f = this.fragments[i];
        f.age += dt;
        for (const e of this.entities) {
          if (!e.alive) continue;
          if (Math.hypot(e.x - f.x, e.y - f.y) <= e.radius + 20) {
            e.fragments++;
            this.attacks.spawnFloatingText(e.x, e.y, '+1 ◆', '#d8b4fe', 14);
            if (e.isPlayer) this.sound.playPickup(false);
            this.fragments.splice(i, 1);
            break;
          }
        }
      }

      // Contar fragmentos por equipo
      this.blueGems = 0;
      this.redGems = 0;
      for (const e of this.entities) {
        if (!e.alive) continue;
        if (e.team === 'blue') this.blueGems += e.fragments;
        if (e.team === 'red') this.redGems += e.fragments;
      }

      const target = this.mode.targetFragments;
      let lead = null;
      if (this.blueGems >= target && this.blueGems > this.redGems) lead = 'blue';
      else if (this.redGems >= target && this.redGems > this.blueGems) lead = 'red';

      if (lead) {
        if (this.gemCountdownTeam !== lead) {
          this.gemCountdownTeam = lead;
          this.gemCountdown = this.mode.countdownDuration;
          this.lastGemTick = -1;
          this.sound.playCountdownWarning();
          this.showToast(`¡${lead === 'blue' ? 'Azul' : 'Rojo'} tiene ${target} Fragmentos!`, 2.6);
        } else {
          this.gemCountdown -= dt;
          const whole = Math.ceil(this.gemCountdown);
          if (whole !== this.lastGemTick && whole > 0 && whole <= 15) {
            this.lastGemTick = whole;
            this.sound.playTick();
          }
          if (this.gemCountdown <= 0) {
            this.finishMatch(lead === 'blue', lead === 'blue' ? '¡VICTORIA!' : 'DERROTA', `Equipo ${lead === 'blue' ? 'Azul' : 'Rojo'} retuvo 10 fragmentos.`);
          }
        }
      } else {
        if (this.gemCountdownTeam) {
          this.showToast('¡Cuenta regresiva interrumpida!', 2.0);
        }
        this.gemCountdownTeam = null;
        this.gemCountdown = 0;
        this.lastGemTick = -1;
      }

      if (this.matchTime >= this.mode.maxTime) {
        const win = this.blueGems >= this.redGems;
        this.finishMatch(win, win ? '¡VICTORIA!' : 'DERROTA', `Fragmentos: ${this.blueGems} vs ${this.redGems}`);
      }
    } else if (this.selectedModeId === 'duelo') {
      if (this.roundTime >= this.mode.fogStartTime) {
        if (!this.dueloFogAnnounced) {
          this.dueloFogAnnounced = true;
          this.sound.playCountdownWarning();
          this.showToast('¡La niebla arcana se cierra!', 2.4);
        }
        this.fogRadius = Math.max(140, this.fogRadius - 22 * dt);
        if (this.fogRadius > 1400) this.fogRadius = 1180;
      }

      const blueAliveList = this.entities.filter((e) => e.team === 'blue' && e.alive);
      const redAliveList = this.entities.filter((e) => e.team === 'red' && e.alive);
      const blueAlive = blueAliveList.length;
      const redAlive = redAliveList.length;
      const timeUp = this.roundTime >= (this.mode.roundTime || 75);

      if (blueAlive === 0 || redAlive === 0 || timeUp) {
        let blueWinsRound = redAlive === 0;
        if (timeUp && blueAlive > 0 && redAlive > 0) {
          if (blueAlive !== redAlive) {
            blueWinsRound = blueAlive > redAlive;
          } else {
            const blueHp = blueAliveList.reduce((acc, e) => acc + e.hp, 0);
            const redHp = redAliveList.reduce((acc, e) => acc + e.hp, 0);
            blueWinsRound = blueHp >= redHp;
          }
        }
        if (blueWinsRound) {
          this.blueRounds++;
          this.roundBanner = '¡Ronda para Azul!';
          this.sound.playRoundWin();
        } else {
          this.redRounds++;
          this.roundBanner = 'Ronda para Rojo';
          this.sound.playRoundLose();
        }
        this.roundBannerTimer = 2.0;

        if (this.blueRounds >= this.mode.roundsToWin || this.redRounds >= this.mode.roundsToWin) {
          const win = this.blueRounds >= this.mode.roundsToWin;
          this.finishMatch(win, win ? '¡VICTORIA!' : 'DERROTA', `Rondas: ${this.blueRounds} - ${this.redRounds}`);
        } else {
          // Siguiente ronda: restaurar cajas y entidades
          this.roundTime = 0;
          this.dueloFogAnnounced = false;
          this.fogRadius = 3000;
          this.attacks.clear();
          for (const box of this.map.destructibles) box.hp = box.maxHp;
          this.obstacles = getActiveObstacles(this.map);
          for (const e of this.entities) this.respawnEntity(e);
        }
      }
    } else if (this.selectedModeId === 'altares') {
      const targetZones = this.mode.targetZones || this.map.altars.length || 3;
      const rate = this.mode.captureRatePerSec || 8.5;
      let blueCaptured = 0;
      let redCaptured = 0;
      let blueSum = 0;
      let redSum = 0;

      for (let i = 0; i < this.map.altars.length; i++) {
        const altar = this.map.altars[i];
        const st = this.altarStates[i];
        if (!st) continue;
        if (st.burstAge < 5) st.burstAge += dt;

        let blueIn = false;
        let redIn = false;
        for (const e of this.entities) {
          if (!e.alive) continue;
          if (Math.hypot(e.x - altar.x, e.y - altar.y) <= altar.radius) {
            if (e.team === 'blue') blueIn = true;
            if (e.team === 'red') redIn = true;
          }
        }
        st.contested = blueIn && redIn;

        if (!st.owner) {
          if (blueIn && !redIn) {
            st.bluePct = Math.min(100, st.bluePct + rate * dt);
            st.redPct = Math.max(0, st.redPct - rate * 0.45 * dt);
            st.sparkTimer += dt;
            if (st.sparkTimer >= 0.16) {
              st.sparkTimer = 0;
              this.attacks.emitBurst(
                altar.x + (Math.random() - 0.5) * altar.radius * 1.1,
                altar.y + (Math.random() - 0.5) * altar.radius * 1.1,
                '#38bdf8',
                2,
                55,
                0.35
              );
            }
            if (st.bluePct >= 100) {
              st.owner = 'blue';
              st.burstAge = 0;
              this.sound.playAltarCapture(true);
              this.attacks.emitBurst(altar.x, altar.y, '#38bdf8', 26, 220, 0.6);
              this.attacks.emitBurst(altar.x, altar.y, '#fef08a', 14, 180, 0.45);
              this.showToast(`¡Altar ${altar.label} asegurado por Azul!`, 2.4);
            }
          } else if (redIn && !blueIn) {
            st.redPct = Math.min(100, st.redPct + rate * dt);
            st.bluePct = Math.max(0, st.bluePct - rate * 0.45 * dt);
            st.sparkTimer += dt;
            if (st.sparkTimer >= 0.16) {
              st.sparkTimer = 0;
              this.attacks.emitBurst(
                altar.x + (Math.random() - 0.5) * altar.radius * 1.1,
                altar.y + (Math.random() - 0.5) * altar.radius * 1.1,
                '#f43f5e',
                2,
                55,
                0.35
              );
            }
            if (st.redPct >= 100) {
              st.owner = 'red';
              st.burstAge = 0;
              this.sound.playAltarCapture(false);
              this.attacks.emitBurst(altar.x, altar.y, '#f43f5e', 26, 220, 0.6);
              this.showToast(`Altar ${altar.label} capturado por Rojo`, 2.4);
            }
          }
        }

        if (st.owner === 'blue') blueCaptured++;
        if (st.owner === 'red') redCaptured++;
        blueSum += st.owner === 'blue' ? 100 : st.bluePct;
        redSum += st.owner === 'red' ? 100 : st.redPct;
      }

      this.blueAltar = blueCaptured;
      this.redAltar = redCaptured;

      if (blueCaptured >= targetZones || redCaptured >= targetZones) {
        const win = blueCaptured >= targetZones;
        this.finishMatch(win, win ? '¡VICTORIA!' : 'DERROTA', `Altares asegurados: ${blueCaptured} vs ${redCaptured}`);
      } else if (this.matchTime >= this.mode.maxTime) {
        const win = blueCaptured !== redCaptured ? blueCaptured > redCaptured : blueSum >= redSum;
        this.finishMatch(win, win ? '¡VICTORIA!' : 'DERROTA', `Altares: ${blueCaptured} vs ${redCaptured}`);
      }
    } else if (this.selectedModeId === 'balon') {
      this.updateBalonBrawl(dt);
    } else if (this.selectedModeId === 'showdown') {
      // Tormenta progresiva hacia el centro
      this.fogRadius = Math.max(120, this.fogRadius - 11.5 * dt);

      // Recoger Sellos de Poder
      for (let i = this.powerSeals.length - 1; i >= 0; i--) {
        const s = this.powerSeals[i];
        s.age += dt;
        for (const e of this.entities) {
          if (!e.alive) continue;
          if (Math.hypot(e.x - s.x, e.y - s.y) <= e.radius + 22) {
            e.powerSeals++;
            e.maxHp += 380;
            e.hp = Math.min(e.maxHp, e.hp + 480);
            this.attacks.spawnFloatingText(e.x, e.y, '+1 Sello ⚡', '#4ade80', 14);
            if (e.isPlayer) this.sound.playPickup(true);
            this.powerSeals.splice(i, 1);
            break;
          }
        }
      }

      const alive = this.entities.filter((e) => e.alive);
      if (!this.player.alive) {
        const rank = alive.length + 1;
        this.finishMatch(false, `Puesto #${rank}`, `Eliminado con ${this.player.kills} bajas.`, rank);
      } else if (alive.length <= 1) {
        this.finishMatch(true, '¡#1 CAMPEÓN!', `Sobreviviste con ${this.player.kills} bajas y ${this.player.powerSeals} Sellos.`, 1);
      }
    }
  }

  finishMatch(victory, title, subtitle, placement = null) {
    if (this.state === 'ended') return;
    this.state = 'ended';
    if (victory) this.sound.playVictory();
    else this.sound.playDefeat();
    const blueRoster = this.selectedModeId === 'showdown'
      ? []
      : this.entities.filter((e) => e.team === 'blue').map((e) => getActiveSkin(e.hero, e.skinId).name);
    const redRoster = this.selectedModeId === 'showdown'
      ? []
      : this.entities.filter((e) => e.team === 'red').map((e) => getActiveSkin(e.hero, e.skinId).name);

    this.matchResult = {
      victory,
      title,
      subtitle,
      placement,
      heroId: this.player ? this.player.hero.id : this.selectedHeroId,
      level: this.player ? this.player.level : 1,
      modeId: this.selectedModeId,
      kills: this.player ? this.player.kills : 0,
      deaths: this.player ? this.player.deaths : 0,
      damageDealt: this.player ? Math.round(this.player.damageDealt || 0) : 0,
      timePlayed: Math.round(this.matchTime),
      heroName: this.player ? getActiveSkin(this.player.hero, this.player.skinId).name : '',
      difficulty: this.selectedDifficulty,
      modeName: this.mode.name,
      mapName: this.map.name,
      biomeName: this.biome.name,
      blueRoster,
      redRoster,
    };
    if (this.callbacks.onStateChange) {
      this.callbacks.onStateChange('ended', this.getHudSnapshot());
    }
  }

  getHudSnapshot() {
    const p = this.player;
    const aliveCount = this.entities.filter((e) => e.alive).length;
    const timeLeft = this.selectedModeId === 'duelo'
      ? Math.max(0, Math.round((this.mode.roundTime || 75) - this.roundTime))
      : Math.max(0, Math.round((this.mode.maxTime || 180) - this.matchTime));

    return {
      state: this.state,
      fps: this.fps,
      modeId: this.selectedModeId,
      modeName: this.mode.shortName,
      mapName: this.map.name,
      biomeName: this.biome.name,
      timeLeft,
      blueGems: this.blueGems,
      redGems: this.redGems,
      gemCountdownTeam: this.gemCountdownTeam,
      gemCountdown: Math.ceil(this.gemCountdown),
      blueRounds: this.blueRounds,
      redRounds: this.redRounds,
      blueAltar: Math.round(this.blueAltar),
      redAltar: Math.round(this.redAltar),
      altarStates: this.altarStates.map((s, idx) => ({
        label: this.map.altars[idx]?.label || `${idx + 1}`,
        owner: s.owner,
        bluePct: Math.round(s.bluePct),
        redPct: Math.round(s.redPct),
      })),
      blueGoals: this.blueGoals,
      redGoals: this.redGoals,
      goalsToWin: this.mode.goalsToWin || 2,
      aliveCount,
      difficulty: this.selectedDifficulty,
      roundBanner: this.roundBannerTimer > 0 ? this.roundBanner : '',
      eventToast: this.eventToastTimer > 0 ? this.eventToast : '',
      matchResult: this.matchResult,
      player: p
        ? {
            alive: p.alive,
            level: p.level || 1,
            respawnTimer: Math.ceil(p.respawnTimer),
            hp: Math.round(p.hp),
            maxHp: p.maxHp,
            ammo: p.ammo,
            maxAmmo: p.maxAmmo,
            superCharge: Math.round(p.superCharge),
            gadgetUses: p.gadgetUses,
            gadgetCooldown: p.gadgetCooldown,
            gadgetName: p.hero.abilities.gadgetName,
            superName: p.hero.abilities.superName,
            powerSeals: p.powerSeals,
            fragments: p.fragments,
            isRegenerating: Boolean(p.isRegenerating),
            regenCountdown: p.hp < p.maxHp && !p.isRegenerating
              ? Math.max(0, REGEN_DELAY - (p.outOfCombatTimer || 0))
              : 0,
          }
        : null,
    };
  }

  render() {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    if (this.state === 'lobby') {
      this.renderLobbyBackground(ctx);
      ctx.restore();
      return;
    }

    ctx.fillStyle = this.biome.outerBg;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    ctx.translate(this.viewW * 0.5 + this.camera.shakeX, this.viewH * 0.5 + this.camera.shakeY);
    ctx.scale(this.camera.zoom, this.camera.zoom);
    ctx.translate(-this.camera.x, -this.camera.y);

    this.drawFloor(ctx);
    this.drawAltars(ctx);
    this.drawGoals(ctx);
    this.drawBushes(ctx, false);
    this.attacks.renderGroundLayer(ctx, this.time);
    this.drawPickups(ctx);
    this.drawAimGuide(ctx);

    const drawList = [];
    for (const obs of this.obstacles) {
      drawList.push({ sortY: obs.y + obs.h, type: 'obstacle', data: obs });
    }
    for (const e of this.entities) {
      if (!e.alive) continue;
      if (!this.isEnemyVisible(this.player, e)) continue;
      drawList.push({ sortY: e.y + 14, type: 'hero', data: e });
    }
    drawList.sort((a, b) => a.sortY - b.sortY);

    for (const item of drawList) {
      if (item.type === 'obstacle') {
        this.drawObstacle(ctx, item.data);
      } else {
        const e = item.data;
        drawHero(ctx, e, this.assetLoader, this.time, {
          isPlayer: e.isPlayer,
          isAlly: !e.isPlayer && e.team === this.player.team && this.selectedModeId !== 'showdown',
          forceFallback: this.forceFallback,
        });
      }
    }

    this.attacks.renderAirLayer(ctx);
    this.drawBushes(ctx, true);
    this.drawLamps(ctx);
    this.drawFog(ctx);
    this.drawLampGlows(ctx);
    this.drawAmbientMotes(ctx);

    ctx.restore();

    // Overlays en espacio de pantalla (viñeta ambiental, viñeta de daño y minimapa táctico)
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    this.drawBiomeVignette(ctx);
    this.drawDamageVignette(ctx);
    this.drawMinimap(ctx);
    ctx.restore();
  }

  drawBiomeVignette(ctx) {
    if (!this.biome.vignetteColor) return;
    const grad = ctx.createRadialGradient(
      this.viewW * 0.5, this.viewH * 0.5, Math.min(this.viewW, this.viewH) * 0.36,
      this.viewW * 0.5, this.viewH * 0.5, Math.max(this.viewW, this.viewH) * 0.72
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, this.biome.vignetteColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.viewW, this.viewH);
  }

  drawDamageVignette(ctx) {
    if (this.damageVignette <= 0.01) return;
    const grad = ctx.createRadialGradient(
      this.viewW * 0.5, this.viewH * 0.5, Math.min(this.viewW, this.viewH) * 0.28,
      this.viewW * 0.5, this.viewH * 0.5, Math.max(this.viewW, this.viewH) * 0.65
    );
    grad.addColorStop(0, 'rgba(239, 68, 68, 0)');
    grad.addColorStop(1, `rgba(239, 68, 68, ${this.damageVignette * 0.58})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.viewW, this.viewH);
  }

  drawMinimap(ctx) {
    if (!this.player || this.viewW < 420) return;
    const compact = this.viewW < 760;
    const mw = compact ? 98 : 136;
    const mh = Math.round(mw * (this.map.height / this.map.width));
    const mx = this.viewW - mw - (compact ? 10 : 14);
    const my = compact ? 52 : 56;
    const sx = mw / this.map.width;
    const sy = mh / this.map.height;

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(mx, my, mw, mh);
    ctx.fill();
    ctx.stroke();

    // Muros
    ctx.fillStyle = 'rgba(100, 116, 139, 0.75)';
    for (const obs of this.obstacles) {
      ctx.fillRect(mx + obs.x * sx, my + obs.y * sy, Math.max(2, obs.w * sx), Math.max(2, obs.h * sy));
    }

    // Altares / Fragmentos / Balón
    if (this.selectedModeId === 'altares') {
      for (let i = 0; i < this.map.altars.length; i++) {
        const a = this.map.altars[i];
        const st = this.altarStates[i];
        ctx.strokeStyle = st?.owner === 'blue' ? '#38bdf8' : st?.owner === 'red' ? '#f43f5e' : '#facc15';
        ctx.lineWidth = st?.owner ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.arc(mx + a.x * sx, my + a.y * sy, a.radius * sx, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if (this.selectedModeId === 'balon' && this.ball) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mx + this.ball.x * sx, my + this.ball.y * sy, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#c084fc';
    for (const f of this.fragments) {
      ctx.fillRect(mx + f.x * sx - 1.5, my + f.y * sy - 1.5, 3, 3);
    }
    ctx.fillStyle = '#4ade80';
    for (const s of this.powerSeals) {
      ctx.fillRect(mx + s.x * sx - 1.5, my + s.y * sy - 1.5, 3, 3);
    }

    // Niebla
    if (this.fogRadius < 2500) {
      ctx.strokeStyle = this.biome.fogEdge;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(mx + this.fogCenter.x * sx, my + this.fogCenter.y * sy, this.fogRadius * sx, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Entidades visibles
    for (const e of this.entities) {
      if (!e.alive) continue;
      if (!e.isPlayer && !this.isEnemyVisible(this.player, e)) continue;
      ctx.fillStyle = e.isPlayer
        ? '#facc15'
        : (e.team === this.player.team && this.selectedModeId !== 'showdown')
          ? '#38bdf8'
          : '#f43f5e';
      ctx.beginPath();
      ctx.arc(mx + e.x * sx, my + e.y * sy, e.isPlayer ? 3.5 : 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  renderLobbyBackground(ctx) {
    const t = this.biome;
    const cx = this.viewW * 0.5;
    const cy = this.viewH * 0.54;
    const grad = ctx.createRadialGradient(cx, cy - 40, 40, cx, cy, Math.max(this.viewW, this.viewH) * 0.74);
    grad.addColorStop(0, t.plazaInner || t.plazaFloor);
    grad.addColorStop(0.5, t.groundBase);
    grad.addColorStop(1, t.outerBg);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // Rayos suaves giratorios detrás del héroe
    ctx.save();
    ctx.translate(cx, cy - 10);
    ctx.rotate(this.time * 0.08);
    const maxR = Math.max(this.viewW, this.viewH) * 0.75;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
    for (let i = 0; i < 10; i++) {
      ctx.rotate(Math.PI / 5);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-42, -maxR);
      ctx.lineTo(42, -maxR);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Pedestal arcano animado en el centro
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 2.4);
    ctx.save();
    ctx.fillStyle = 'rgba(2, 6, 23, 0.35)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 46, 138, 48, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = t.plazaFloor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 32, 126, 44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = t.plazaAccent;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 30, 108 + pulse * 8, 36 + pulse * 3, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = t.plazaRing;
    ctx.lineWidth = 3.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.ellipse(cx, cy + 30, 114, 38, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Motas suaves en Lobby
    ctx.save();
    ctx.fillStyle = t.moteColor || 'rgba(255,255,255,0.3)';
    for (let i = 0; i < 16; i++) {
      const mx = ((i * 173 + this.time * (12 + (i % 4) * 5)) % (this.viewW + 40)) - 20;
      const my = ((i * 97 - this.time * (10 + (i % 3) * 4)) % (this.viewH + 40) + this.viewH + 40) % (this.viewH + 40) - 20;
      ctx.globalAlpha = 0.25 + 0.35 * Math.sin(this.time * 2 + i);
      ctx.beginPath();
      ctx.arc(mx, my, 2 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Héroe seleccionado en grande
    const heroScale = this.viewW < 640 ? 1.72 : 2.08;
    this.lobbyPreviewHero.x = cx;
    this.lobbyPreviewHero.y = cy;
    drawHero(ctx, this.lobbyPreviewHero, this.assetLoader, this.time, {
      scale: heroScale,
      hideHud: true,
      hideRing: true,
      forceFallback: this.forceFallback,
    });
  }

  drawFloor(ctx) {
    const { width, height, tileSize } = this.map;
    const t = this.biome;

    // Base + damero sutil
    ctx.fillStyle = t.groundBase;
    ctx.fillRect(0, 0, width, height);

    for (let y = 0; y < height; y += tileSize) {
      for (let x = 0; x < width; x += tileSize) {
        const checker = ((x / tileSize) + (y / tileSize)) % 2 === 0;
        ctx.fillStyle = checker ? t.groundTileA : t.groundTileB;
        ctx.fillRect(x, y, tileSize, tileSize);
      }
    }

    // Franja de vereda perimetral urbana
    ctx.strokeStyle = t.sidewalkColor || t.plazaFloor;
    ctx.lineWidth = 68;
    ctx.strokeRect(48, 48, width - 96, height - 96);

    // Líneas de pavimento sutiles
    ctx.strokeStyle = t.groundLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= width; x += tileSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = 0; y <= height; y += tileSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    // Props decorativos del mapa: calles/carriles, pasos peatonales, charcos y bancas
    const props = this.map.props;
    if (props) {
      if (props.lanes) {
        ctx.fillStyle = t.laneColor || 'rgba(15,23,42,0.22)';
        for (const lane of props.lanes) {
          ctx.fillRect(lane.x, lane.y, lane.w, lane.h);
        }
        ctx.strokeStyle = t.stripeColor || 'rgba(255,255,255,0.2)';
        ctx.lineWidth = 3;
        ctx.setLineDash([18, 18]);
        for (const lane of props.lanes) {
          ctx.beginPath();
          if (lane.w > lane.h) {
            ctx.moveTo(lane.x, lane.y + lane.h * 0.5);
            ctx.lineTo(lane.x + lane.w, lane.y + lane.h * 0.5);
          } else {
            ctx.moveTo(lane.x + lane.w * 0.5, lane.y);
            ctx.lineTo(lane.x + lane.w * 0.5, lane.y + lane.h);
          }
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }

      if (props.crosswalks) {
        ctx.fillStyle = t.stripeColor || 'rgba(255,255,255,0.28)';
        for (const cw of props.crosswalks) {
          if (cw.horizontal) {
            for (let k = 0; k < 5; k++) ctx.fillRect(cw.x + 8 + k * 16, cw.y - 14, 9, 28);
          } else {
            for (let k = 0; k < 5; k++) ctx.fillRect(cw.x - 14, cw.y + 8 + k * 16, 28, 9);
          }
        }
      }

      if (props.puddles) {
        for (const pd of props.puddles) {
          ctx.save();
          ctx.fillStyle = t.puddleColor || 'rgba(56,189,248,0.22)';
          ctx.beginPath();
          ctx.ellipse(pd.x, pd.y, pd.rx, pd.ry, 0.15, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = t.puddleHighlight || 'rgba(255,255,255,0.2)';
          ctx.beginPath();
          ctx.ellipse(pd.x - pd.rx * 0.28, pd.y - pd.ry * 0.25, pd.rx * 0.36, pd.ry * 0.22, -0.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      if (props.benches) {
        for (const bn of props.benches) {
          ctx.save();
          ctx.fillStyle = 'rgba(2,6,23,0.3)';
          ctx.fillRect(bn.x + 4, bn.y + 5, bn.w, bn.h);
          ctx.fillStyle = t.benchFrame || '#1e293b';
          ctx.fillRect(bn.x, bn.y, bn.w, bn.h);
          ctx.fillStyle = t.benchTop || '#78350f';
          ctx.fillRect(bn.x + 3, bn.y + 3, bn.w - 6, bn.h * 0.4 - 1);
          ctx.fillRect(bn.x + 3, bn.y + bn.h * 0.5 + 1, bn.w - 6, bn.h * 0.4 - 1);
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 2;
          ctx.strokeRect(bn.x, bn.y, bn.w, bn.h);
          ctx.restore();
        }
      }
    }

    // Plaza central arcana con doble anillo y runas giratorias
    const cx = width * 0.5;
    const cy = height * 0.5;
    ctx.fillStyle = t.plazaFloor;
    ctx.beginPath();
    ctx.arc(cx, cy, 200, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = t.plazaInner || t.plazaFloor;
    ctx.beginPath();
    ctx.arc(cx, cy, 148, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = t.plazaRing;
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.58;
    ctx.beginPath();
    ctx.arc(cx, cy, 200, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.time * 0.14);
    ctx.setLineDash([16, 14]);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 148, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    const pulse = 0.5 + 0.5 * Math.sin(this.time * 2.2);
    ctx.fillStyle = t.plazaAccent;
    ctx.globalAlpha = 0.65 + pulse * 0.35;
    ctx.beginPath();
    ctx.arc(cx, cy, 74 + pulse * 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Cristal central brillante en modo Fragmentos
    if (this.selectedModeId === 'gemas') {
      ctx.save();
      const hover = Math.sin(this.time * 3.2) * 4;
      ctx.fillStyle = 'rgba(192, 132, 252, 0.25)';
      ctx.beginPath();
      ctx.arc(cx, cy, 34 + pulse * 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c084fc';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 28 + hover);
      ctx.lineTo(cx + 18, cy - 4 + hover);
      ctx.lineTo(cx, cy + 16 + hover);
      ctx.lineTo(cx - 18, cy - 4 + hover);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f5d0fe';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 24 + hover);
      ctx.lineTo(cx + 8, cy - 4 + hover);
      ctx.lineTo(cx, cy + 2 + hover);
      ctx.lineTo(cx - 6, cy - 4 + hover);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Borde cerrado con moldura
    ctx.strokeStyle = t.borderColor;
    ctx.lineWidth = 30;
    ctx.strokeRect(0, 0, width, height);
    ctx.strokeStyle = t.borderTrim;
    ctx.lineWidth = 3.5;
    ctx.globalAlpha = 0.55;
    ctx.strokeRect(15, 15, width - 30, height - 30);
    ctx.globalAlpha = 1;
  }

  kickBall(entity, isSuper = false) {
    if (!this.ball || this.ball.carrierId !== entity.id) return;
    const speed = isSuper ? 1120 : 720;
    this.ball.carrierId = null;
    this.ball.pickupLock = 0.28;
    this.ball.superShot = isSuper;
    this.ball.vx = Math.cos(entity.aimAngle) * speed;
    this.ball.vy = Math.sin(entity.aimAngle) * speed;
    this.ball.x = entity.x + Math.cos(entity.aimAngle) * 32;
    this.ball.y = entity.y + Math.sin(entity.aimAngle) * 32;
    entity.hasBall = false;
    entity.squashX = 1.18;
    entity.squashY = 0.84;
    this.sound.playKick(isSuper);
    this.attacks.emitBurst(this.ball.x, this.ball.y, isSuper ? '#fde047' : '#ffffff', isSuper ? 18 : 7, isSuper ? 210 : 120, 0.3);
    if (entity.isPlayer) this.camera.addShake(isSuper ? 8 : 3, 0.12);
  }

  resetBallRound() {
    if (!this.ball) return;
    this.ball.x = this.map.ballSpawn ? this.map.ballSpawn.x : this.map.width * 0.5;
    this.ball.y = this.map.ballSpawn ? this.map.ballSpawn.y : this.map.height * 0.5;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.carrierId = null;
    this.ball.pickupLock = 0.25;
    this.ball.superShot = false;
    for (const e of this.entities) {
      e.hasBall = false;
      this.respawnEntity(e);
    }
  }

  updateBalonBrawl(dt) {
    const ball = this.ball;
    if (!ball) return;

    if (this.goalResetTimer > 0) {
      this.goalResetTimer -= dt;
      if (this.goalResetTimer <= 0) {
        this.resetBallRound();
      }
      return;
    }

    if (ball.pickupLock > 0) ball.pickupLock = Math.max(0, ball.pickupLock - dt);

    if (ball.carrierId) {
      const carrier = this.entities.find((e) => e.id === ball.carrierId && e.alive);
      if (!carrier || carrier.stunTimer > 0 || carrier.polymorphTimer > 0 || carrier.charmTimer > 0) {
        if (carrier) carrier.hasBall = false;
        ball.carrierId = null;
        ball.pickupLock = 0.25;
      } else {
        ball.x = carrier.x + Math.cos(carrier.aimAngle) * 28;
        ball.y = carrier.y + Math.sin(carrier.aimAngle) * 28;
        ball.vx = carrier.vx;
        ball.vy = carrier.vy;
        ball.spin += Math.hypot(carrier.vx, carrier.vy) * dt * 0.04;
      }
    } else {
      const drag = Math.exp(-(ball.superShot ? 1.15 : 1.85) * dt);
      ball.vx *= drag;
      ball.vy *= drag;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.04;
      if (Math.hypot(ball.vx, ball.vy) < 160) ball.superShot = false;

      if (ball.superShot) {
        this.attacks.particles.push({
          x: ball.x,
          y: ball.y,
          vx: (Math.random() - 0.5) * 40,
          vy: (Math.random() - 0.5) * 40,
          size: 4 + Math.random() * 4,
          color: '#fde047',
          age: 0,
          life: 0.24,
          drag: 2.5,
        });
      }

      // Rebote en bordes laterales (respetando la boca de ambos arcos)
      const gRed = this.map.goals?.red;
      const gBlue = this.map.goals?.blue;
      const inGoalX = gRed && ball.x >= gRed.x + 12 && ball.x <= gRed.x + gRed.w - 12;

      if (ball.x < ball.radius + 16) { ball.x = ball.radius + 16; ball.vx = Math.abs(ball.vx) * 0.78; }
      if (ball.x > this.map.width - ball.radius - 16) { ball.x = this.map.width - ball.radius - 16; ball.vx = -Math.abs(ball.vx) * 0.78; }
      if (!inGoalX) {
        if (ball.y < ball.radius + 16) { ball.y = ball.radius + 16; ball.vy = Math.abs(ball.vy) * 0.78; }
        if (ball.y > this.map.height - ball.radius - 16) { ball.y = this.map.height - ball.radius - 16; ball.vy = -Math.abs(ball.vy) * 0.78; }
      }

      // Rebote en muros / ruptura de cajas con Súper Tiro
      for (const obs of this.obstacles) {
        if (obs.hp <= 0) continue;
        const nx = Math.max(obs.x, Math.min(ball.x, obs.x + obs.w));
        const ny = Math.max(obs.y, Math.min(ball.y, obs.y + obs.h));
        const dx = ball.x - nx;
        const dy = ball.y - ny;
        const dist = Math.hypot(dx, dy);
        if (dist < ball.radius) {
          if (ball.superShot && obs.destructible) {
            this.damageObstacle(obs, obs.hp);
            continue;
          }
          if (Math.abs(dx) > Math.abs(dy)) {
            ball.vx = -ball.vx * 0.78;
            ball.x += dx >= 0 ? (ball.radius - dist) : -(ball.radius - dist);
          } else {
            ball.vy = -ball.vy * 0.78;
            ball.y += dy >= 0 ? (ball.radius - dist) : -(ball.radius - dist);
          }
        }
      }

      // Recolección del balón suelto
      if (ball.pickupLock <= 0) {
        for (const e of this.entities) {
          if (!e.alive || e.stunTimer > 0 || e.polymorphTimer > 0 || e.charmTimer > 0) continue;
          if (Math.hypot(e.x - ball.x, e.y - ball.y) <= e.radius + ball.radius + 6) {
            ball.carrierId = e.id;
            ball.superShot = false;
            e.hasBall = true;
            break;
          }
        }
      }

      // Detección de GOL
      if (gRed && inGoalX && ball.y <= gRed.y + gRed.h - 4) {
        this.blueGoals++;
        this.sound.playGoal(true);
        this.roundBanner = '⚽ ¡GOLAZO DE AZUL!';
        this.roundBannerTimer = 1.9;
        this.attacks.emitBurst(ball.x, 42, '#38bdf8', 32, 260, 0.7);
        this.attacks.emitBurst(ball.x, 42, '#fef08a', 20, 220, 0.6);
        this.camera.addShake(10, 0.25);
        this.goalResetTimer = 1.8;
        if (this.blueGoals >= (this.mode.goalsToWin || 2)) {
          this.finishMatch(true, '¡VICTORIA!', `Marcador final: ${this.blueGoals} — ${this.redGoals}`);
        }
        return;
      }
      if (gBlue && inGoalX && ball.y >= gBlue.y + 4) {
        this.redGoals++;
        this.sound.playGoal(false);
        this.roundBanner = '⚽ ¡GOL DE ROJO!';
        this.roundBannerTimer = 1.9;
        this.attacks.emitBurst(ball.x, this.map.height - 42, '#f43f5e', 32, 260, 0.7);
        this.camera.addShake(10, 0.25);
        this.goalResetTimer = 1.8;
        if (this.redGoals >= (this.mode.goalsToWin || 2)) {
          this.finishMatch(false, 'DERROTA', `Marcador final: ${this.blueGoals} — ${this.redGoals}`);
        }
        return;
      }
    }

    if (this.matchTime >= this.mode.maxTime) {
      const win = this.blueGoals >= this.redGoals;
      this.finishMatch(win, win ? '¡VICTORIA!' : 'DERROTA', `Marcador final: ${this.blueGoals} — ${this.redGoals}`);
    }
  }

  drawGoals(ctx) {
    if (this.selectedModeId !== 'balon' || !this.map.goals) return;
    const { width, height, goals } = this.map;
    ctx.save();

    // Líneas de cancha de Balón Brawl
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(20, height * 0.5);
    ctx.lineTo(width - 20, height * 0.5);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(width * 0.5, height * 0.5, 130, 0, Math.PI * 2);
    ctx.stroke();

    // Áreas de penal
    ctx.strokeRect(goals.red.x - 100, 16, goals.red.w + 200, 210);
    ctx.strokeRect(goals.blue.x - 100, height - 226, goals.blue.w + 200, 210);

    // Arco Rojo (arriba)
    ctx.fillStyle = 'rgba(244, 63, 94, 0.26)';
    ctx.fillRect(goals.red.x, goals.red.y, goals.red.w, goals.red.h);
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 6;
    ctx.strokeRect(goals.red.x, goals.red.y, goals.red.w, goals.red.h);

    // Arco Azul (abajo)
    ctx.fillStyle = 'rgba(56, 189, 248, 0.26)';
    ctx.fillRect(goals.blue.x, goals.blue.y, goals.blue.w, goals.blue.h);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 6;
    ctx.strokeRect(goals.blue.x, goals.blue.y, goals.blue.w, goals.blue.h);

    ctx.restore();
  }

  drawAltars(ctx) {
    if (this.selectedModeId !== 'altares') return;
    for (let i = 0; i < this.map.altars.length; i++) {
      const altar = this.map.altars[i];
      const st = this.altarStates[i] || { bluePct: 0, redPct: 0, owner: null, contested: false, burstAge: 99 };
      const pulse = 0.5 + 0.5 * Math.sin(this.time * (st.owner ? 4.2 : 3));

      ctx.save();

      // Base del círculo
      const baseFill = st.owner === 'blue'
        ? `rgba(56, 189, 248, ${0.3 + pulse * 0.12})`
        : st.owner === 'red'
          ? `rgba(244, 63, 94, ${0.3 + pulse * 0.12})`
          : st.contested
            ? `rgba(250, 204, 21, ${0.18 + pulse * 0.08})`
            : 'rgba(15, 23, 42, 0.28)';

      ctx.fillStyle = baseFill;
      ctx.beginPath();
      ctx.arc(altar.x, altar.y, altar.radius, 0, Math.PI * 2);
      ctx.fill();

      // Relleno interior creciente animado según progreso de captura
      if (!st.owner) {
        if (st.bluePct > 0) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
          ctx.beginPath();
          ctx.arc(altar.x, altar.y, altar.radius * (st.bluePct / 100), 0, Math.PI * 2);
          ctx.fill();
        }
        if (st.redPct > 0) {
          ctx.fillStyle = 'rgba(244, 63, 94, 0.28)';
          ctx.beginPath();
          ctx.arc(altar.x, altar.y, altar.radius * (st.redPct / 100), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Borde base punteado
      ctx.strokeStyle = st.owner === 'blue' ? '#38bdf8' : st.owner === 'red' ? '#f43f5e' : st.contested ? '#facc15' : '#94a3b8';
      ctx.lineWidth = st.owner ? 6 : 4;
      if (!st.owner) ctx.setLineDash([12, 9]);
      ctx.beginPath();
      ctx.arc(altar.x, altar.y, altar.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Anillo radial de llenado (azul sentido horario, rojo antihorario)
      if (!st.owner && st.bluePct > 0) {
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(altar.x, altar.y, altar.radius + 6, -Math.PI * 0.5, -Math.PI * 0.5 + (st.bluePct / 100) * Math.PI * 2);
        ctx.stroke();
      }
      if (!st.owner && st.redPct > 0) {
        ctx.strokeStyle = '#fda4af';
        ctx.lineWidth = 9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(altar.x, altar.y, altar.radius + 14, -Math.PI * 0.5, -Math.PI * 0.5 - (st.redPct / 100) * Math.PI * 2, true);
        ctx.stroke();
      }

      // Onda expansiva al completar el 100%
      if (st.burstAge < 1.1) {
        const bt = st.burstAge / 1.1;
        ctx.globalAlpha = 1 - bt;
        ctx.strokeStyle = st.owner === 'blue' ? '#7dd3fc' : '#fda4af';
        ctx.lineWidth = 10 * (1 - bt);
        ctx.beginPath();
        ctx.arc(altar.x, altar.y, altar.radius + bt * 95, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Texto central (letra + % o ✓ asegurado)
      ctx.font = '900 28px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.85)';
      ctx.strokeText(st.owner ? `★ ${altar.label}` : altar.label, altar.x, altar.y - 10);
      ctx.fillStyle = st.owner === 'blue' ? '#bae6fd' : st.owner === 'red' ? '#fecdd3' : 'rgba(255,255,255,0.9)';
      ctx.fillText(st.owner ? `★ ${altar.label}` : altar.label, altar.x, altar.y - 10);

      ctx.font = '800 13px system-ui, sans-serif';
      const subText = st.owner
        ? (st.owner === 'blue' ? 'AZUL' : 'ROJO')
        : st.bluePct >= st.redPct
          ? `${Math.round(st.bluePct)}%`
          : `${Math.round(st.redPct)}%`;
      ctx.strokeText(subText, altar.x, altar.y + 18);
      ctx.fillText(subText, altar.x, altar.y + 18);

      ctx.restore();
    }
  }

  drawPickups(ctx) {
    // Balón de energía en Balón Brawl
    if (this.selectedModeId === 'balon' && this.ball) {
      const b = this.ball;
      ctx.save();
      ctx.translate(b.x, b.y);
      if (b.superShot) {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.4)';
        ctx.beginPath();
        ctx.arc(0, 0, b.radius + 10, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
      ctx.beginPath();
      ctx.ellipse(0, 8, b.radius * 0.85, b.radius * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(b.spin);
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pentágonos de balón
      ctx.fillStyle = b.superShot ? '#f59e0b' : '#0f172a';
      ctx.beginPath();
      ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
      ctx.fill();
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 11.5, Math.sin(a) * 11.5, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Fragmentos de energía (Gemas)
    for (const f of this.fragments) {
      const bob = Math.sin(this.time * 5 + f.x) * 4;
      ctx.save();
      ctx.translate(f.x, f.y + bob);
      ctx.fillStyle = 'rgba(192, 132, 252, 0.35)';
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c084fc';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(10, 0);
      ctx.lineTo(0, 13);
      ctx.lineTo(-10, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Sellos de poder (Showdown)
    for (const s of this.powerSeals) {
      const bob = Math.sin(this.time * 5 + s.y) * 4;
      ctx.save();
      ctx.translate(s.x, s.y + bob);
      ctx.fillStyle = 'rgba(74, 222, 128, 0.32)';
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.fillRect(-10, -10, 20, 20);
      ctx.strokeRect(-10, -10, 20, 20);
      ctx.fillStyle = '#fef08a';
      ctx.font = '900 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⚡', 0, 1);
      ctx.restore();
    }
  }

  drawAimGuide(ctx) {
    const p = this.player;
    if (!p || !p.alive) return;
    const range = p.hero.range || 200;
    const cos = Math.cos(p.aimAngle);
    const sin = Math.sin(p.aimAngle);

    ctx.save();
    if (p.hasBall) {
      const kickLen = p.superCharge >= 100 ? 440 : 280;
      ctx.strokeStyle = p.superCharge >= 100 ? 'rgba(253, 224, 71, 0.7)' : 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = p.superCharge >= 100 ? 12 : 8;
      ctx.lineCap = 'round';
      ctx.setLineDash([16, 12]);
      ctx.beginPath();
      ctx.moveTo(p.x + cos * 32, p.y + sin * 32);
      ctx.lineTo(p.x + cos * kickLen, p.y + sin * kickLen);
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (p.hero.id === 'circe') {
      let dist = Math.min(280, range);
      if (this.input.hasMouseMoved && !this.input.joyActive) {
        const wm = this.camera.screenToWorld(this.input.mouseScreenX, this.input.mouseScreenY, this.viewW, this.viewH);
        dist = Math.min(range, Math.hypot(wm.x - p.x, wm.y - (p.y - 6)));
      }
      const tx = Math.max(40, Math.min(this.map.width - 40, p.x + cos * dist));
      const ty = Math.max(40, Math.min(this.map.height - 40, p.y - 6 + sin * dist));
      ctx.strokeStyle = p.buffHealFlask ? 'rgba(74, 222, 128, 0.55)' : 'rgba(232, 121, 249, 0.42)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 6);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(tx, ty, 64, 50, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.hero.id === 'robin_hood' || p.hero.id === 'scathach' || p.hero.id === 'atila' || p.hero.id === 'cu_chulainn' || p.hero.id === 'gilgamesh' || p.hero.id === 'nostradamus') {
      const col = p.hero.id === 'robin_hood'
        ? 'rgba(132, 204, 22, 0.25)'
        : p.hero.id === 'atila'
          ? 'rgba(251, 146, 60, 0.22)'
          : p.hero.id === 'gilgamesh'
            ? 'rgba(250, 204, 21, 0.24)'
            : p.hero.id === 'nostradamus'
              ? 'rgba(56, 189, 248, 0.26)'
              : 'rgba(244, 63, 94, 0.26)';
      ctx.strokeStyle = col;
      ctx.lineWidth = p.hero.id === 'atila' ? 32 : p.hero.id === 'gilgamesh' ? 22 : p.hero.id === 'scathach' || p.hero.id === 'cu_chulainn' ? 14 : 6;
      ctx.lineCap = 'round';
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.moveTo(p.x + cos * 28, p.y - 6 + sin * 28);
      ctx.lineTo(p.x + cos * range, p.y - 6 + sin * range);
      ctx.stroke();
    } else if (p.hero.id === 'rey_arturo' || p.hero.id === 'alejandro_magno' || p.hero.id === 'juana_de_arco') {
      ctx.strokeStyle = p.hero.id === 'alejandro_magno'
        ? 'rgba(56, 189, 248, 0.3)'
        : p.hero.id === 'juana_de_arco'
          ? 'rgba(254, 240, 138, 0.28)'
          : getActiveSkin(p.hero, p.skinId).body.style === 'shadow_knight'
            ? 'rgba(239, 68, 68, 0.25)'
            : 'rgba(254, 240, 138, 0.25)';
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(p.x, p.y - 6, range * 0.78, p.aimAngle - 0.65, p.aimAngle + 0.65);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawObstacle(ctx, obs) {
    const t = this.biome;
    const isBox = obs.destructible;
    const h = isBox ? 20 : 28;

    // Sombra suave proyectada
    ctx.fillStyle = 'rgba(2, 6, 23, 0.38)';
    ctx.fillRect(obs.x + 8, obs.y + 11, obs.w, obs.h);

    if (isBox) {
      const isPower = obs.kind === 'power_box';
      ctx.fillStyle = isPower ? '#15803d' : t.crateFront;
      ctx.fillRect(obs.x, obs.y + obs.h - h, obs.w, h);
      ctx.fillStyle = isPower ? '#22c55e' : t.crateTop;
      ctx.fillRect(obs.x, obs.y - h, obs.w, obs.h);

      // Reflejo superior y tablas
      ctx.fillStyle = isPower ? 'rgba(187, 247, 208, 0.25)' : 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(obs.x + 4, obs.y - h + 4, obs.w - 8, 8);

      ctx.strokeStyle = isPower ? '#fef08a' : t.crateTrim;
      ctx.lineWidth = 2.4;
      ctx.strokeRect(obs.x + 7, obs.y - h + 7, obs.w - 14, obs.h - 14);
      ctx.beginPath();
      ctx.moveTo(obs.x + 8, obs.y - h + 8);
      ctx.lineTo(obs.x + obs.w - 8, obs.y - h + obs.h - 8);
      if (!isPower) {
        ctx.moveTo(obs.x + obs.w - 8, obs.y - h + 8);
        ctx.lineTo(obs.x + 8, obs.y - h + obs.h - 8);
      }
      ctx.stroke();

      if (isPower) {
        ctx.fillStyle = '#fef08a';
        ctx.font = '900 18px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⚡', obs.x + obs.w * 0.5, obs.y - h + obs.h * 0.5 + 1);
      }

      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.strokeRect(obs.x, obs.y - h, obs.w, obs.h + h);

      // Barra de vida de caja dañada
      if (obs.hp < obs.maxHp) {
        const bw = obs.w - 10;
        ctx.fillStyle = 'rgba(2,6,23,0.86)';
        ctx.fillRect(obs.x + 5, obs.y - h - 11, bw, 6);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(obs.x + 6, obs.y - h - 10, (bw - 2) * (obs.hp / obs.maxHp), 4);
      }
    } else {
      // Muro / edificio urbano 2.5D con techo biselado y franjas neón/acento
      ctx.fillStyle = t.wallFront;
      ctx.fillRect(obs.x, obs.y + obs.h - h, obs.w, h);

      // Detalle de ventanas / paneles frontales
      if (obs.w >= 110) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        for (let wx = obs.x + 16; wx < obs.x + obs.w - 22; wx += 34) {
          ctx.fillRect(wx, obs.y + obs.h - h + 9, 18, 10);
        }
      }

      ctx.fillStyle = t.wallTop;
      ctx.fillRect(obs.x, obs.y - h, obs.w, obs.h);

      // Bisel interior luminoso del techo
      ctx.fillStyle = t.wallTopHighlight || 'rgba(255,255,255,0.1)';
      ctx.fillRect(obs.x + 6, obs.y - h + 6, obs.w - 12, Math.max(8, obs.h - 14));

      // Líneas de acento urbano / neón
      ctx.fillStyle = t.wallAccent;
      ctx.fillRect(obs.x + 8, obs.y + obs.h - h + 3, obs.w - 16, 3.5);
      if (t.wallNeon2) {
        ctx.fillStyle = t.wallNeon2;
        ctx.fillRect(obs.x + 10, obs.y - h + 3, Math.min(48, obs.w - 20), 3);
      }

      // Contorno oscuro cartoon
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.strokeRect(obs.x, obs.y - h, obs.w, obs.h + h);
      ctx.beginPath();
      ctx.moveTo(obs.x, obs.y + obs.h - h);
      ctx.lineTo(obs.x + obs.w, obs.y + obs.h - h);
      ctx.stroke();
    }
  }

  drawBushes(ctx, canopyOnly) {
    const t = this.biome;
    ctx.save();
    for (const bush of this.map.bushes) {
      if (canopyOnly) {
        const inside = this.player && this.player.alive && isPointInRect(this.player.x, this.player.y, bush);
        ctx.globalAlpha = inside ? 0.34 : 0.24;
      } else {
        ctx.globalAlpha = 1;
        // Sombra suave bajo el macizo de arbustos
        ctx.fillStyle = 'rgba(2, 6, 23, 0.25)';
        ctx.fillRect(bush.x + 4, bush.y + 6, bush.w, bush.h);
      }
      const step = 36;
      for (let y = bush.y + 18; y < bush.y + bush.h; y += step) {
        for (let x = bush.x + 18; x < bush.x + bush.w; x += step) {
          const sway = Math.sin(this.time * 2.1 + x * 0.05 + y * 0.04) * 1.7;
          ctx.fillStyle = t.bushOuter;
          ctx.beginPath();
          ctx.arc(x + sway, y, 22, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = t.bushInner;
          ctx.beginPath();
          ctx.arc(x - 2 + sway, y - 3, 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = t.bushHighlight;
          ctx.beginPath();
          ctx.arc(x - 6 + sway, y - 7, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  drawFog(ctx) {
    if (this.fogRadius >= 2500) return;
    ctx.save();
    ctx.fillStyle = this.biome.fogColor;
    ctx.beginPath();
    ctx.rect(-400, -400, this.map.width + 800, this.map.height + 800);
    ctx.arc(this.fogCenter.x, this.fogCenter.y, this.fogRadius, 0, Math.PI * 2, true);
    ctx.fill();

    ctx.strokeStyle = this.biome.fogEdge;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(this.fogCenter.x, this.fogCenter.y, this.fogRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawLamps(ctx) {
    const t = this.biome;
    ctx.save();
    for (const lamp of this.map.lamps) {
      // Base del poste
      ctx.fillStyle = 'rgba(2,6,23,0.35)';
      ctx.beginPath();
      ctx.ellipse(lamp.x + 3, lamp.y + 4, 8, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Poste
      ctx.fillStyle = t.lampPole || '#0f172a';
      ctx.fillRect(lamp.x - 2.5, lamp.y - 34, 5, 36);
      // Cabezal y foco
      ctx.fillStyle = t.lampBulb || '#7dd3fc';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lamp.x, lamp.y - 36, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  drawLampGlows(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const lamp of this.map.lamps) {
      const grad = ctx.createRadialGradient(lamp.x, lamp.y - 16, 10, lamp.x, lamp.y - 16, 165);
      grad.addColorStop(0, this.biome.lampGlow);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(lamp.x, lamp.y - 16, 165, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawAmbientMotes(ctx) {
    const col = this.biome.moteColor;
    if (!col || !this.ambientMotes) return;
    ctx.save();
    ctx.fillStyle = col;
    for (let i = 0; i < this.ambientMotes.length; i++) {
      const m = this.ambientMotes[i];
      const mx = ((m.x + this.time * m.vx) % this.map.width + this.map.width) % this.map.width;
      const my = ((m.y + this.time * m.vy) % this.map.height + this.map.height) % this.map.height;
      ctx.globalAlpha = 0.22 + 0.28 * Math.sin(this.time * 2.2 + m.phase);
      ctx.beginPath();
      ctx.arc(mx, my, m.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
