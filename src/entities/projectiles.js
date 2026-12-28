// Sistema completo de combate: básicos, Súpers, Gadgets, daño real, curación,
// destrucción de muros/cajas, estelas ardientes (Atila), niebla (Jack), nubes tóxicas (Robin)
// y charcos arcanos/curativos (Circe).

import { getActiveSkin } from '../data/heroes.js';
import { getLevelMultiplier } from '../data/progression.js';

function pointInRect(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

function circleHitsRect(cx, cy, radius, r) {
  const nx = Math.max(r.x, Math.min(cx, r.x + r.w));
  const ny = Math.max(r.y, Math.min(cy, r.y + r.h));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy <= radius * radius;
}

function damageMultiplier(entity) {
  const sealMult = 1 + (entity.powerSeals || 0) * 0.1;
  const levelMult = getLevelMultiplier(entity.level || 1);
  const weakMult = (entity.weakenTimer || 0) > 0 ? 0.9 : 1; // debuff Mata Hari -10% daño
  return sealMult * levelMult * weakMult;
}

export class AttackSystem {
  constructor() {
    this.projectiles = [];
    this.waves = [];
    this.slashes = [];
    this.zones = []; // charcos Circe, nube tóxica Robin, niebla Jack, estela ígnea Atila, estela velocidad Aquiles
    this.particles = [];
    this.floatingTexts = [];
    this.comboCounter = new Map();
  }

  clear() {
    this.projectiles.length = 0;
    this.waves.length = 0;
    this.slashes.length = 0;
    this.zones.length = 0;
    this.particles.length = 0;
    this.floatingTexts.length = 0;
  }

  spawnFloatingText(x, y, text, color = '#ffffff', size = 14) {
    this.floatingTexts.push({
      x: x + (Math.random() - 0.5) * 18,
      y: y - 48,
      vy: -52,
      text,
      color,
      size,
      age: 0,
      life: 0.72,
    });
  }

  spawnBasicAttack(entity, aimX, aimY, map) {
    const { hero, skinId, x, y, aimAngle } = entity;
    const skin = getActiveSkin(hero, skinId);
    const b = skin.body;
    const isShadow = b.style === 'shadow_knight';
    const combo = (this.comboCounter.get(entity.id) || 0) + 1;
    this.comboCounter.set(entity.id, combo);

    const dmgScale = damageMultiplier(entity);
    const baseDmg = Math.round(hero.damage * dmgScale);
    const cos = Math.cos(aimAngle);
    const sin = Math.sin(aimAngle);
    const originX = x + cos * 24;
    const originY = y - 6 + sin * 24;

    const empowerBreakWall = Boolean(entity.buffBreakWall);
    const empowerSlow = Boolean(entity.buffSlowNext);
    const empowerHealFlask = Boolean(entity.buffHealFlask);
    entity.buffBreakWall = false;
    entity.buffSlowNext = false;
    entity.buffHealFlask = false;

    if (hero.id === 'rey_arturo') {
      // Mantenemos el rango (225px) y sensación que al usuario le encantó
      this.waves.push({
        kind: isShadow ? 'shadow_wave' : 'holy_wave',
        ownerId: entity.id,
        team: entity.team,
        x: originX,
        y: originY,
        vx: cos * 400,
        vy: sin * 400,
        angle: aimAngle,
        radius: 56,
        span: 1.45,
        damage: baseDmg,
        superCharge: hero.superChargePerHit,
        breaksWalls: false,
        hitIds: new Set(),
        age: 0,
        life: 0.52,
        color: isShadow ? '#ef4444' : '#fef08a',
        edgeColor: isShadow ? '#450a0a' : '#3b82f6',
        glowColor: isShadow ? 'rgba(239,68,68,0.55)' : 'rgba(250,204,21,0.5)',
        sparkTimer: 0,
      });
      this.emitBurst(originX, originY, isShadow ? '#ef4444' : '#fde047', 8, 120, 0.25);
      return { shake: 4.0, lunge: 55 };
    }

    if (hero.id === 'atila') {
      // Completamente distinto a Rey Arturo:
      // Corte en LÍNEA DIAGONAL con plasma/fuego que avanza recto dejando una ESTELA ARDIENTE en el suelo!
      const speed = 560;
      const range = hero.range || 245;
      const flip = combo % 2 === 0 ? -1 : 1;
      this.projectiles.push({
        kind: 'atila_blade',
        ownerId: entity.id,
        team: entity.team,
        x: originX,
        y: originY,
        vx: cos * speed,
        vy: sin * speed,
        angle: aimAngle,
        flip,
        radius: 34,
        damage: baseDmg,
        superCharge: hero.superChargePerHit,
        breaksWalls: empowerBreakWall,
        burnDuration: 2.0,
        burnTick: Math.round(95 * dmgScale),
        hitIds: new Set(),
        age: 0,
        life: range / speed,
        color: '#fb923c',
        hitWalls: !empowerBreakWall,
        trailTimer: 0,
        trail: [],
      });
      this.emitBurst(originX, originY, '#fb923c', 10, 165, 0.3);
      return { shake: 4.8, lunge: 110 };
    }

    if (hero.id === 'robin_hood') {
      // Flecha precisa de largo alcance (580px) con veneno (buffed + velocidad esquivable)
      const speed = 735;
      const range = hero.range || 580;
      this.projectiles.push({
        kind: 'arrow',
        ownerId: entity.id,
        team: entity.team,
        x: originX,
        y: originY,
        vx: cos * speed,
        vy: sin * speed,
        angle: aimAngle,
        radius: 12,
        damage: baseDmg,
        superCharge: hero.superChargePerHit,
        poisonDuration: 2.0,
        poisonTick: Math.round(115 * dmgScale),
        hitIds: new Set(),
        age: 0,
        life: range / speed,
        color: '#84cc16',
        shaftColor: '#a16207',
        hitWalls: true,
        trail: [],
      });
      this.emitBurst(originX, originY, '#bef264', 4, 80, 0.16);
      return { shake: 1.6, lunge: 0 };
    }

    if (hero.id === 'circe') {
      // Frasco mágico en parábola por encima de muros que estalla en charco (rango ajustado + más esquivable)
      const maxRange = hero.range || 340;
      const dx = aimX - x;
      const dy = aimY - (y - 6);
      const rawDist = Math.hypot(dx, dy);
      const dist = rawDist > 24 ? Math.min(rawDist, maxRange) : Math.min(240, maxRange);
      const targetX = Math.max(40, Math.min(map.width - 40, x + cos * dist));
      const targetY = Math.max(40, Math.min(map.height - 40, y - 6 + sin * dist));
      const flightTime = 0.48 + (dist / maxRange) * 0.38;

      this.projectiles.push({
        kind: 'flask',
        ownerId: entity.id,
        team: entity.team,
        startX: x + cos * 14,
        startY: y - 14 + sin * 14,
        x: x + cos * 14,
        y: y - 14 + sin * 14,
        targetX,
        targetY,
        arcHeight: 68 + dist * 0.22,
        damage: empowerHealFlask ? 0 : baseDmg,
        healAmount: empowerHealFlask ? Math.round(780 * dmgScale) : 0,
        superCharge: hero.superChargePerHit,
        isHealing: empowerHealFlask,
        age: 0,
        life: flightTime,
        spin: 0,
        color: empowerHealFlask ? '#4ade80' : '#e879f9',
        liquidColor: empowerHealFlask ? '#86efac' : '#38bdf8',
        hitWalls: false,
      });
      return { shake: 1.5, lunge: 0 };
    }

    if (hero.id === 'scathach') {
      // Doble lanza roja perforante a rango medio-largo (290px)
      const perpX = -sin;
      const perpY = cos;
      const speed = 655;
      const range = hero.range || 290;
      const life = range / speed;
      const offsets = [-11, 11];

      for (const off of offsets) {
        const ang = aimAngle - off * 0.0055;
        this.projectiles.push({
          kind: 'crimson_lance',
          ownerId: entity.id,
          team: entity.team,
          x: x + cos * 16 + perpX * off,
          y: y - 6 + sin * 16 + perpY * off,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          angle: ang,
          radius: 13,
          damage: baseDmg,
          superCharge: hero.superChargePerHit,
          pierce: true,
          slowDuration: empowerSlow ? 2.0 : 0,
          hitIds: new Set(),
          age: 0,
          life,
          color: '#f43f5e',
          coreColor: '#ffe4e6',
          hitWalls: true,
          trail: [],
        });
      }
      this.emitBurst(originX, originY, '#fb7185', 6, 125, 0.22);
      return { shake: 2.6, lunge: 38 };
    }

    if (hero.id === 'aquiles') {
      // Cuerpo a cuerpo ágil: doble estocada corta con avance rápido (150px)
      const speed = 580;
      const range = hero.range || 150;
      const offsetSide = combo % 2 === 0 ? -8 : 8;
      const perpX = -sin;
      const perpY = cos;

      this.projectiles.push({
        kind: 'golden_thrust',
        ownerId: entity.id,
        team: entity.team,
        x: x + cos * 14 + perpX * offsetSide,
        y: y - 6 + sin * 14 + perpY * offsetSide,
        vx: cos * speed,
        vy: sin * speed,
        angle: aimAngle,
        radius: 22,
        damage: baseDmg,
        superCharge: hero.superChargePerHit,
        pierce: true,
        hitIds: new Set(),
        age: 0,
        life: range / speed,
        color: '#fbbf24',
        coreColor: '#fef9c3',
        hitWalls: true,
        trail: [],
      });
      this.emitBurst(x, y + 4, '#fde68a', 6, 100, 0.2);
      return { shake: 2.5, lunge: 210 };
    }

    if (hero.id === 'jack_destripador') {
      // Cortes en "X" ultra rápidos de corto alcance (96px); daño extra desde arbusto o por espalda
      const fromStealth = Boolean(entity.inBush || entity.invisibleTimer > 0);
      const dmg = Math.round(baseDmg * (fromStealth ? 1.35 : 1));
      const cx = x + cos * 42;
      const cy = y - 6 + sin * 42;
      this.slashes.push({
        kind: 'x_cross',
        ownerId: entity.id,
        team: entity.team,
        x: cx,
        y: cy,
        angle: aimAngle,
        radius: 50,
        size: 46,
        damage: dmg,
        superCharge: hero.superChargePerHit,
        fromStealth,
        hitIds: new Set(),
        age: 0,
        life: 0.17,
        flip: combo % 2 === 0 ? 1 : -1,
      });
      this.emitBurst(cx, cy, '#f8fafc', 5, 130, 0.16);
      this.emitBurst(cx, cy, '#f43f5e', 4, 145, 0.18);
      return { shake: 2.0, lunge: 135 };
    }

    if (hero.id === 'juana_de_arco') {
      // Barrido con estandarte que empuja levemente
      this.waves.push({
        kind: 'banner_wave',
        ownerId: entity.id,
        team: entity.team,
        x: originX,
        y: originY,
        vx: cos * 350,
        vy: sin * 350,
        angle: aimAngle,
        radius: 52,
        span: 1.65,
        damage: baseDmg,
        superCharge: hero.superChargePerHit,
        knockback: 220,
        breaksWalls: false,
        hitIds: new Set(),
        age: 0,
        life: 0.42,
        color: '#fef08a',
        edgeColor: '#6d28d9',
        glowColor: 'rgba(167, 139, 250, 0.55)',
        sparkTimer: 0,
      });
      this.emitBurst(originX, originY, '#fde047', 7, 110, 0.24);
      return { shake: 3.2, lunge: 48 };
    }

    if (hero.id === 'gilgamesh') {
      // 3 armas espectrales en abanico estrecho desde portales tras su espalda
      const speed = 750;
      const range = hero.range || 560;
      const spreads = [-0.085, 0, 0.085];
      for (const sp of spreads) {
        const ang = aimAngle + sp;
        const side = sp * 140;
        this.projectiles.push({
          kind: 'gate_weapon',
          ownerId: entity.id,
          team: entity.team,
          x: x - cos * 6 - sin * side,
          y: y - 10 - sin * 6 + cos * side,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          angle: ang,
          radius: 11,
          damage: baseDmg,
          superCharge: hero.superChargePerHit,
          hitIds: new Set(),
          age: 0,
          life: range / speed,
          color: '#facc15',
          coreColor: '#fef9c3',
          hitWalls: true,
          trail: [],
        });
      }
      this.emitBurst(x - cos * 8, y - 10, '#fde047', 6, 95, 0.2);
      return { shake: 2.0, lunge: 0 };
    }

    if (hero.id === 'cu_chulainn') {
      // Estocada perforante con lanza carmesí que atraviesa varios enemigos
      const speed = 705;
      const range = hero.range || 325;
      this.projectiles.push({
        kind: 'crimson_lance',
        ownerId: entity.id,
        team: entity.team,
        x: originX,
        y: originY,
        vx: cos * speed,
        vy: sin * speed,
        angle: aimAngle,
        radius: 16,
        damage: baseDmg,
        superCharge: hero.superChargePerHit,
        pierce: true,
        hitIds: new Set(),
        age: 0,
        life: range / speed,
        color: '#ef4444',
        coreColor: '#fecaca',
        hitWalls: true,
        trail: [],
      });
      this.emitBurst(originX, originY, '#ef4444', 6, 130, 0.2);
      return { shake: 2.8, lunge: 85 };
    }

    if (hero.id === 'alejandro_magno') {
      // Onda de relámpago en cono corto con paso de carga montado en Bucéfalo
      this.waves.push({
        kind: 'lightning_wave',
        ownerId: entity.id,
        team: entity.team,
        x: originX,
        y: originY,
        vx: cos * 450,
        vy: sin * 450,
        angle: aimAngle,
        radius: 56,
        span: 1.5,
        damage: baseDmg,
        superCharge: hero.superChargePerHit,
        knockback: 130,
        breaksWalls: false,
        hitIds: new Set(),
        age: 0,
        life: 0.45,
        color: '#38bdf8',
        edgeColor: '#b45309',
        glowColor: 'rgba(56, 189, 248, 0.65)',
        sparkTimer: 0,
      });
      this.emitBurst(originX, originY, '#7dd3fc', 9, 155, 0.24);
      return { shake: 3.6, lunge: 135 };
    }

    if (hero.id === 'nostradamus') {
      // Orbe de relojería que al llegar a su límite se divide en 2 proyectiles menores
      const speed = 510;
      const range = hero.range || 465;
      this.projectiles.push({
        kind: 'clock_orb',
        ownerId: entity.id,
        team: entity.team,
        x: originX,
        y: originY,
        vx: cos * speed,
        vy: sin * speed,
        angle: aimAngle,
        radius: 15,
        damage: baseDmg,
        superCharge: hero.superChargePerHit,
        splitOnEnd: true,
        dmgScale,
        hitIds: new Set(),
        age: 0,
        life: range / speed,
        color: '#38bdf8',
        coreColor: '#facc15',
        hitWalls: true,
        trail: [],
      });
      this.emitBurst(originX, originY, '#facc15', 5, 90, 0.18);
      return { shake: 1.8, lunge: 0 };
    }

    if (hero.id === 'mata_hari') {
      // 2 abanicos/dardos silenciosos que aplican -10% daño por 2s
      const speed = 655;
      const range = hero.range || 295;
      for (const sp of [-0.075, 0.075]) {
        const ang = aimAngle + sp;
        this.projectiles.push({
          kind: 'fan_dart',
          ownerId: entity.id,
          team: entity.team,
          x: originX,
          y: originY,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          angle: ang,
          radius: 12,
          damage: baseDmg,
          superCharge: hero.superChargePerHit,
          weakenDuration: 2.0,
          hitIds: new Set(),
          age: 0,
          life: range / speed,
          color: '#2dd4bf',
          coreColor: '#facc15',
          hitWalls: true,
          trail: [],
        });
      }
      this.emitBurst(originX, originY, '#2dd4bf', 4, 95, 0.16);
      return { shake: 1.5, lunge: 24 };
    }

    if (hero.id === 'beowulf') {
      // Doble puñetazo brutal rápido con leve empuje
      const perpX = -sin;
      const perpY = cos;
      for (let k = 0; k < 2; k++) {
        const side = k === 0 ? -12 : 12;
        this.slashes.push({
          kind: 'fist_punch',
          ownerId: entity.id,
          team: entity.team,
          x: x + cos * (46 + k * 14) + perpX * side,
          y: y - 6 + sin * (46 + k * 14) + perpY * side,
          angle: aimAngle,
          radius: 42,
          size: 38,
          damage: baseDmg,
          superCharge: hero.superChargePerHit,
          knockback: k === 1 ? 210 : 75,
          hitIds: new Set(),
          age: 0,
          life: 0.19,
          flip: k === 0 ? -1 : 1,
        });
      }
      this.emitBurst(x + cos * 48, y + sin * 48, '#fb923c', 10, 150, 0.22);
      return { shake: 4.5, lunge: 135 };
    }

    if (hero.id === 'miyamoto_musashi') {
      // Combo alternado de 2 katanas (corte rápido + corte más amplio)
      const isWide = combo % 2 === 0;
      this.waves.push({
        kind: 'katana_wave',
        ownerId: entity.id,
        team: entity.team,
        x: originX,
        y: originY,
        vx: cos * 380,
        vy: sin * 380,
        angle: aimAngle,
        radius: isWide ? 58 : 44,
        span: isWide ? 1.8 : 1.25,
        damage: baseDmg,
        superCharge: hero.superChargePerHit,
        breaksWalls: false,
        hitIds: new Set(),
        age: 0,
        life: 0.26,
        color: '#e2e8f0',
        edgeColor: '#1d4ed8',
        glowColor: 'rgba(96, 165, 250, 0.65)',
        sparkTimer: 0,
      });
      this.emitBurst(originX, originY, '#93c5fd', 7, 135, 0.2);
      return { shake: 2.6, lunge: 110 };
    }

    if (hero.id === 'atalanta') {
      // 2 flechas rápidas seguidas con poca dispersión
      const speed = 730;
      const range = hero.range || 495;
      for (const sp of [-0.045, 0.045]) {
        const ang = aimAngle + sp;
        this.projectiles.push({
          kind: 'arrow',
          ownerId: entity.id,
          team: entity.team,
          x: originX,
          y: originY,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          angle: ang,
          radius: 11,
          damage: baseDmg,
          superCharge: hero.superChargePerHit,
          hitIds: new Set(),
          age: 0,
          life: range / speed,
          color: '#4ade80',
          shaftColor: '#78350f',
          hitWalls: true,
          trail: [],
        });
      }
      this.emitBurst(originX, originY, '#86efac', 5, 90, 0.16);
      return { shake: 1.5, lunge: 0 };
    }

    if (hero.id === 'leonidas') {
      // Golpe de lanza y escudo que empuja levemente al frente
      this.waves.push({
        kind: 'shield_wave',
        ownerId: entity.id,
        team: entity.team,
        x: originX,
        y: originY,
        vx: cos * 380,
        vy: sin * 380,
        angle: aimAngle,
        radius: 52,
        span: 1.45,
        damage: baseDmg,
        superCharge: hero.superChargePerHit,
        knockback: 230,
        breaksWalls: false,
        hitIds: new Set(),
        age: 0,
        life: 0.36,
        color: '#fde047',
        edgeColor: '#991b1b',
        glowColor: 'rgba(251, 146, 60, 0.6)',
        sparkTimer: 0,
      });
      this.emitBurst(originX, originY, '#facc15', 8, 120, 0.22);
      return { shake: 3.4, lunge: 65 };
    }

    if (hero.id === 'medusa') {
      // Látigo de cadenas que golpea en arco medio y atrae ligeramente en la punta
      const speed = 590;
      const range = hero.range || 260;
      this.projectiles.push({
        kind: 'chain_whip',
        ownerId: entity.id,
        team: entity.team,
        x: originX,
        y: originY,
        vx: cos * speed,
        vy: sin * speed,
        angle: aimAngle,
        radius: 20,
        damage: baseDmg,
        superCharge: hero.superChargePerHit,
        knockback: -140, // ligera atracción
        hitIds: new Set(),
        age: 0,
        life: range / speed,
        color: '#c084fc',
        coreColor: '#f8fafc',
        hitWalls: true,
        trail: [],
      });
      this.emitBurst(originX, originY, '#c084fc', 6, 110, 0.2);
      return { shake: 2.2, lunge: 35 };
    }

    if (hero.id === 'merlin') {
      // Esfera floral/arcana que explota en un radio pequeño
      const maxRange = hero.range || 420;
      const dx = aimX - x;
      const dy = aimY - (y - 6);
      const rawDist = Math.hypot(dx, dy);
      const dist = rawDist > 24 ? Math.min(rawDist, maxRange) : Math.min(260, maxRange);
      const targetX = Math.max(40, Math.min(map.width - 40, x + cos * dist));
      const targetY = Math.max(40, Math.min(map.height - 40, y - 6 + sin * dist));
      const flightTime = 0.44 + (dist / maxRange) * 0.34;
      this.projectiles.push({
        kind: 'flask',
        ownerId: entity.id,
        team: entity.team,
        startX: x + cos * 14,
        startY: y - 14 + sin * 14,
        x: x + cos * 14,
        y: y - 14 + sin * 14,
        targetX,
        targetY,
        arcHeight: 54 + dist * 0.16,
        damage: baseDmg,
        healAmount: 0,
        superCharge: hero.superChargePerHit,
        isHealing: false,
        age: 0,
        life: flightTime,
        spin: 0,
        color: getActiveSkin(hero, skinId).body.weaponBlade || '#f472b6',
        liquidColor: getActiveSkin(hero, skinId).body.weaponGlow || '#7dd3fc',
        hitWalls: false,
      });
      return { shake: 1.5, lunge: 0 };
    }

    if (hero.id === 'sasaki_kojiro') {
      // Corte preciso en arco corto (doble alcance si activó Postura de Golondrina)
      const dbl = Boolean(entity.buffDoubleRange);
      entity.buffDoubleRange = false;
      const dist = dbl ? 88 : 48;
      this.slashes.push({
        kind: 'x_cross',
        ownerId: entity.id,
        team: entity.team,
        x: x + cos * dist,
        y: y - 6 + sin * dist,
        angle: aimAngle,
        radius: dbl ? 74 : 50,
        size: dbl ? 68 : 48,
        damage: baseDmg,
        superCharge: hero.superChargePerHit,
        hitIds: new Set(),
        age: 0,
        life: 0.18,
        flip: combo % 2 === 0 ? 1 : -1,
      });
      this.emitBurst(x + cos * dist, y + sin * dist, '#c4b5fd', 7, 130, 0.18);
      return { shake: 2.2, lunge: 115 };
    }

    if (hero.id === 'hercules') {
      // Golpe pesado con mazo/hacha de roca en área semicircular
      this.waves.push({
        kind: 'stone_smash',
        ownerId: entity.id,
        team: entity.team,
        x: originX,
        y: originY,
        vx: cos * 310,
        vy: sin * 310,
        angle: aimAngle,
        radius: 66,
        span: 1.9,
        damage: baseDmg,
        superCharge: hero.superChargePerHit,
        knockback: 180,
        breaksWalls: false,
        hitIds: new Set(),
        age: 0,
        life: 0.34,
        color: '#a8a29e',
        edgeColor: '#292524',
        glowColor: 'rgba(251, 146, 60, 0.55)',
        sparkTimer: 0,
      });
      this.emitBurst(originX, originY, '#fb923c', 12, 160, 0.28);
      return { shake: 5.5, lunge: 65 };
    }

    return { shake: 2, lunge: 0 };
  }

  // Súper (Ulti) única de cada uno de los 7 héroes activos (+ Skin 2 de Rey Arturo)
  spawnSuper(entity, aimX, aimY, map) {
    const { hero, skinId, x, y, aimAngle } = entity;
    const isShadow = getActiveSkin(hero, skinId).body.style === 'shadow_knight';
    const dmgScale = damageMultiplier(entity);
    const dmg = Math.round(hero.superDamage * dmgScale);
    const cos = Math.cos(aimAngle);
    const sin = Math.sin(aimAngle);

    if (hero.id === 'rey_arturo') {
      // Onda gigante en línea recta que destruye muros
      this.waves.push({
        kind: isShadow ? 'shadow_wave' : 'holy_wave',
        ownerId: entity.id,
        team: entity.team,
        x: x + cos * 26,
        y: y - 6 + sin * 26,
        vx: cos * 590,
        vy: sin * 590,
        angle: aimAngle,
        radius: 82,
        span: 1.55,
        damage: dmg,
        superCharge: 0,
        breaksWalls: true,
        isSuper: true,
        hitIds: new Set(),
        age: 0,
        life: 1.06,
        color: isShadow ? '#ef4444' : '#fde047',
        edgeColor: isShadow ? '#1f0505' : '#2563eb',
        glowColor: isShadow ? 'rgba(239,68,68,0.72)' : 'rgba(250,204,21,0.72)',
        sparkTimer: 0,
      });
      this.emitBurst(x, y, isShadow ? '#ef4444' : '#fef08a', 22, 240, 0.42);
      return { shake: 9, lunge: 80 };
    }

    if (hero.id === 'robin_hood') {
      // Flecha gigante que detona una nube tóxica reveladora de arbustos
      const dist = Math.min(580, Math.max(180, Math.hypot(aimX - x, aimY - y)));
      const tx = Math.max(40, Math.min(map.width - 40, x + cos * dist));
      const ty = Math.max(40, Math.min(map.height - 40, y + sin * dist));
      this.projectiles.push({
        kind: 'toxic_arrow',
        ownerId: entity.id,
        team: entity.team,
        x: x + cos * 20,
        y: y - 6 + sin * 20,
        vx: cos * 650,
        vy: sin * 650,
        targetX: tx,
        targetY: ty,
        angle: aimAngle,
        radius: 22,
        damage: dmg,
        superCharge: 0,
        dmgScale,
        hitIds: new Set(),
        age: 0,
        life: dist / 650,
        color: '#84cc16',
        hitWalls: false,
        trail: [],
      });
      return { shake: 6, lunge: -40 };
    }

    if (hero.id === 'scathach') {
      // Lanza carmesí gigante que aturde 1.2s y empuja
      this.projectiles.push({
        kind: 'crimson_lance',
        ownerId: entity.id,
        team: entity.team,
        x: x + cos * 22,
        y: y - 6 + sin * 22,
        vx: cos * 780,
        vy: sin * 780,
        angle: aimAngle,
        radius: 26,
        damage: dmg,
        superCharge: 0,
        stunDuration: 1.2,
        knockback: 260,
        isSuper: true,
        hitIds: new Set(),
        age: 0,
        life: 0.78,
        color: '#fb7185',
        coreColor: '#ffffff',
        hitWalls: true,
        trail: [],
      });
      this.emitBurst(x + cos * 20, y + sin * 20, '#f43f5e', 16, 200, 0.3);
      return { shake: 7.5, lunge: 80 };
    }

    if (hero.id === 'aquiles') {
      // Embestida Solar: deja una cadena de 3 estelas doradas que aceleran aliados
      entity.dashTimer = 0.42;
      entity.dashVx = cos * 620;
      entity.dashVy = sin * 620;
      entity.speedBoostTimer = 2.6;
      for (const dist of [45, 125, 205]) {
        this.zones.push({
          kind: 'speed_trail',
          ownerId: entity.id,
          team: entity.team,
          x: Math.max(40, Math.min(map.width - 40, x + cos * dist)),
          y: Math.max(40, Math.min(map.height - 40, y + sin * dist)),
          radius: 74,
          age: 0,
          life: 4.2,
          tickTimer: 0,
        });
      }
      this.waves.push({
        kind: 'golden_dash',
        ownerId: entity.id,
        team: entity.team,
        x: x + cos * 26,
        y: y - 6 + sin * 26,
        vx: cos * 500,
        vy: sin * 500,
        angle: aimAngle,
        radius: 56,
        span: 1.35,
        damage: dmg,
        superCharge: 0,
        breaksWalls: false,
        hitIds: new Set(),
        age: 0,
        life: 0.55,
        color: '#fef08a',
        edgeColor: '#d97706',
        glowColor: 'rgba(251,191,36,0.7)',
        sparkTimer: 0,
      });
      this.emitBurst(x, y, '#fef08a', 18, 220, 0.36);
      return { shake: 7, lunge: 160 };
    }

    if (hero.id === 'circe') {
      // Hechizo en área que transforma/incapacita enemigos por 1.5s
      const dist = Math.min(440, Math.max(100, Math.hypot(aimX - x, aimY - y)));
      const tx = Math.max(60, Math.min(map.width - 60, x + cos * dist));
      const ty = Math.max(60, Math.min(map.height - 60, y + sin * dist));
      this.zones.push({
        kind: 'polymorph_zone',
        ownerId: entity.id,
        team: entity.team,
        x: tx,
        y: ty,
        radius: 108,
        damage: dmg,
        polymorphDuration: 1.5,
        triggered: false,
        age: 0,
        life: 1.6,
        tickTimer: 0,
      });
      this.emitBurst(tx, ty, '#e879f9', 26, 240, 0.48);
      return { shake: 6.5, lunge: 0 };
    }

    if (hero.id === 'jack_destripador') {
      // Nube densa de niebla oscura que oculta aliados y daña enemigos
      this.zones.push({
        kind: 'dark_mist',
        ownerId: entity.id,
        team: entity.team,
        x,
        y,
        radius: 145,
        damagePerTick: Math.round(145 * dmgScale),
        age: 0,
        life: 4.5,
        tickTimer: 0,
      });
      entity.invisibleTimer = 2.6;
      this.emitBurst(x, y, '#475569', 22, 180, 0.5);
      return { shake: 5, lunge: 0 };
    }

    if (hero.id === 'atila') {
      // Rayo vertical orbital que rompe muros y quema el suelo por 3s
      const tx = Math.max(60, Math.min(map.width - 60, x + cos * 110));
      const ty = Math.max(60, Math.min(map.height - 60, y + sin * 110));
      this.zones.push({
        kind: 'orbital_burn',
        ownerId: entity.id,
        team: entity.team,
        x: tx,
        y: ty,
        radius: 120,
        damage: dmg,
        damagePerTick: Math.round(210 * dmgScale),
        burnTick: Math.round(110 * dmgScale),
        breaksWalls: true,
        triggered: false,
        age: 0,
        life: 3.1,
        tickTimer: 0,
      });
      this.emitBurst(tx, ty, '#fb923c', 30, 260, 0.52);
      this.emitBurst(tx, ty, '#fef08a', 18, 190, 0.4);
      return { shake: 12, lunge: 0 };
    }

    if (hero.id === 'juana_de_arco') {
      // Clava su estandarte: cura aliados y reduce daño recibido durante 5s
      const tx = Math.max(60, Math.min(map.width - 60, x + cos * 48));
      const ty = Math.max(60, Math.min(map.height - 60, y + sin * 48));
      this.zones.push({
        kind: 'sanctuary_banner',
        ownerId: entity.id,
        team: entity.team,
        x: tx,
        y: ty,
        radius: 136,
        healPerTick: Math.round(240 * dmgScale),
        age: 0,
        life: 5.2,
        tickTimer: 0,
      });
      this.emitBurst(tx, ty, '#fde047', 22, 200, 0.45);
      return { shake: 5.5, lunge: 0 };
    }

    if (hero.id === 'gilgamesh') {
      // Lluvia de 5 armas doradas perforantes en línea recta
      const speed = 820;
      const offsets = [-34, -17, 0, 17, 34];
      for (let k = 0; k < offsets.length; k++) {
        const off = offsets[k];
        this.projectiles.push({
          kind: 'gate_weapon',
          ownerId: entity.id,
          team: entity.team,
          x: x - cos * 16 - sin * off,
          y: y - 10 - sin * 16 + cos * off,
          vx: cos * speed,
          vy: sin * speed,
          angle: aimAngle,
          radius: 16,
          damage: dmg,
          superCharge: 0,
          pierce: true,
          isSuper: true,
          hitIds: new Set(),
          age: -k * 0.04,
          life: 0.9,
          color: '#fde047',
          coreColor: '#ffffff',
          hitWalls: false,
          trail: [],
        });
      }
      this.emitBurst(x, y, '#facc15', 22, 220, 0.38);
      return { shake: 7.5, lunge: -25 };
    }

    if (hero.id === 'cu_chulainn') {
      // Gáe Bolg: lanza teledirigida que bloquea curación (3.5s)
      this.projectiles.push({
        kind: 'crimson_lance',
        ownerId: entity.id,
        team: entity.team,
        x: x + cos * 22,
        y: y - 6 + sin * 22,
        vx: cos * 735,
        vy: sin * 735,
        angle: aimAngle,
        radius: 26,
        damage: dmg,
        superCharge: 0,
        homing: true,
        antiHealDuration: 3.5,
        isSuper: true,
        hitIds: new Set(),
        age: 0,
        life: 0.96,
        color: '#ef4444',
        coreColor: '#ffffff',
        hitWalls: true,
        trail: [],
      });
      this.emitBurst(x, y, '#ef4444', 18, 220, 0.35);
      return { shake: 8, lunge: 80 };
    }

    if (hero.id === 'alejandro_magno') {
      // Carga de Bucéfalo: embestida eléctrica que arrastra y daña enemigos
      entity.dashTimer = 0.44;
      entity.dashVx = cos * 640;
      entity.dashVy = sin * 640;
      this.waves.push({
        kind: 'lightning_wave',
        ownerId: entity.id,
        team: entity.team,
        x: x + cos * 26,
        y: y - 6 + sin * 26,
        vx: cos * 510,
        vy: sin * 510,
        angle: aimAngle,
        radius: 68,
        span: 1.5,
        damage: dmg,
        superCharge: 0,
        knockback: 310,
        breaksWalls: false,
        isSuper: true,
        hitIds: new Set(),
        age: 0,
        life: 0.58,
        color: '#7dd3fc',
        edgeColor: '#1d4ed8',
        glowColor: 'rgba(56, 189, 248, 0.85)',
        sparkTimer: 0,
      });
      this.emitBurst(x, y, '#38bdf8', 24, 240, 0.42);
      return { shake: 8.5, lunge: 140 };
    }

    if (hero.id === 'nostradamus') {
      // Campo de distorsión temporal (ralentiza 40% por 4.5s)
      const dist = Math.min(460, Math.max(80, Math.hypot(aimX - x, aimY - y)));
      const tx = Math.max(70, Math.min(map.width - 70, x + cos * dist));
      const ty = Math.max(70, Math.min(map.height - 70, y + sin * dist));
      this.zones.push({
        kind: 'time_field',
        ownerId: entity.id,
        team: entity.team,
        x: tx,
        y: ty,
        radius: 148,
        damagePerTick: Math.round(135 * dmgScale),
        age: 0,
        life: 4.5,
        tickTimer: 0,
      });
      this.emitBurst(tx, ty, '#facc15', 22, 220, 0.46);
      return { shake: 6.0, lunge: 0 };
    }

    if (hero.id === 'mata_hari') {
      // Distorsión encantada: el enemigo camina erráticamente sin atacar 1.5s
      this.projectiles.push({
        kind: 'charm_orb',
        ownerId: entity.id,
        team: entity.team,
        x: x + cos * 20,
        y: y - 6 + sin * 20,
        vx: cos * 590,
        vy: sin * 590,
        angle: aimAngle,
        radius: 26,
        damage: dmg,
        superCharge: 0,
        charmDuration: 1.5,
        hitIds: new Set(),
        age: 0,
        life: 0.75,
        color: '#f472b6',
        coreColor: '#fef08a',
        hitWalls: true,
        trail: [],
      });
      this.emitBurst(x, y, '#f472b6', 18, 200, 0.36);
      return { shake: 5.5, lunge: 40 };
    }

    if (hero.id === 'beowulf') {
      // Carga imparable que aturde y golpea en área al impactar el suelo
      entity.dashTimer = 0.28;
      entity.dashVx = cos * 680;
      entity.dashVy = sin * 680;
      const tx = Math.max(50, Math.min(map.width - 50, x + cos * 155));
      const ty = Math.max(50, Math.min(map.height - 50, y + sin * 155));
      this.zones.push({
        kind: 'titan_slam',
        ownerId: entity.id,
        team: entity.team,
        x: tx,
        y: ty,
        radius: 124,
        damage: dmg,
        stunDuration: 1.0,
        triggered: false,
        age: 0,
        life: 0.75,
        tickTimer: 0,
      });
      this.emitBurst(x, y, '#fb923c', 18, 220, 0.38);
      return { shake: 10.5, lunge: 120 };
    }

    if (hero.id === 'miyamoto_musashi') {
      // Zigzag Vacío: avance veloz golpeando en trayectoria
      entity.dashTimer = 0.26;
      entity.dashVx = cos * 740;
      entity.dashVy = sin * 740;
      this.waves.push({
        kind: 'katana_wave',
        ownerId: entity.id,
        team: entity.team,
        x: x + cos * 26,
        y: y - 6 + sin * 26,
        vx: cos * 580,
        vy: sin * 580,
        angle: aimAngle,
        radius: 68,
        span: 1.7,
        damage: dmg,
        superCharge: 0,
        breaksWalls: false,
        isSuper: true,
        hitIds: new Set(),
        age: 0,
        life: 0.42,
        color: '#93c5fd',
        edgeColor: '#1e3a8a',
        glowColor: 'rgba(59, 130, 246, 0.78)',
        sparkTimer: 0,
      });
      this.emitBurst(x, y, '#60a5fa', 18, 210, 0.34);
      return { shake: 7, lunge: 140 };
    }

    if (hero.id === 'atalanta') {
      // Lluvia circular de flechas en la zona marcada
      const dist = Math.min(480, Math.max(90, Math.hypot(aimX - x, aimY - y)));
      const tx = Math.max(70, Math.min(map.width - 70, x + cos * dist));
      const ty = Math.max(70, Math.min(map.height - 70, y + sin * dist));
      this.zones.push({
        kind: 'arrow_rain',
        ownerId: entity.id,
        team: entity.team,
        x: tx,
        y: ty,
        radius: 126,
        damagePerTick: Math.round(dmg),
        age: 0,
        life: 2.8,
        tickTimer: 0,
      });
      this.emitBurst(tx, ty, '#4ade80', 18, 200, 0.42);
      return { shake: 5.5, lunge: 0 };
    }

    if (hero.id === 'leonidas') {
      // Falange Espartana: escudo fuerte y avance frontal
      entity.shieldHp = Math.round(2200 * dmgScale);
      entity.shieldTimer = 4.0;
      entity.dashTimer = 0.28;
      entity.dashVx = cos * 480;
      entity.dashVy = sin * 480;
      this.waves.push({
        kind: 'shield_wave',
        ownerId: entity.id,
        team: entity.team,
        x: x + cos * 24,
        y: y - 6 + sin * 24,
        vx: cos * 460,
        vy: sin * 460,
        angle: aimAngle,
        radius: 72,
        span: 1.85,
        damage: dmg,
        superCharge: 0,
        knockback: 340,
        breaksWalls: false,
        isSuper: true,
        hitIds: new Set(),
        age: 0,
        life: 0.48,
        color: '#facc15',
        edgeColor: '#7f1d1d',
        glowColor: 'rgba(250, 204, 21, 0.72)',
        sparkTimer: 0,
      });
      this.emitBurst(x, y, '#fde047', 20, 190, 0.36);
      return { shake: 7.5, lunge: 95 };
    }

    if (hero.id === 'medusa') {
      // Mirada Petrificante: cono que ralentiza y aturde 1s
      this.waves.push({
        kind: 'stone_gaze',
        ownerId: entity.id,
        team: entity.team,
        x: x + cos * 24,
        y: y - 6 + sin * 24,
        vx: cos * 460,
        vy: sin * 460,
        angle: aimAngle,
        radius: 90,
        span: 1.35,
        damage: dmg,
        superCharge: 0,
        slowDuration: 2.2,
        stunDuration: 1.0,
        breaksWalls: false,
        isSuper: true,
        hitIds: new Set(),
        age: 0,
        life: 0.56,
        color: '#e879f9',
        edgeColor: '#4c1d95',
        glowColor: 'rgba(192, 132, 252, 0.75)',
        sparkTimer: 0,
      });
      this.emitBurst(x, y, '#d8b4fe', 20, 210, 0.38);
      return { shake: 6.5, lunge: 0 };
    }

    if (hero.id === 'merlin') {
      // Torre de Ávalon: cura 350 HP/s y recarga Súper a aliados cercanos
      const tx = Math.max(60, Math.min(map.width - 60, x + cos * 56));
      const ty = Math.max(60, Math.min(map.height - 60, y + sin * 56));
      this.zones.push({
        kind: 'avalon_tower',
        ownerId: entity.id,
        team: entity.team,
        x: tx,
        y: ty,
        radius: 142,
        healPerTick: Math.round(175 * dmgScale),
        age: 0,
        life: 6.0,
        tickTimer: 0,
      });
      this.emitBurst(tx, ty, getActiveSkin(hero, skinId).body.weaponGlow || '#7dd3fc', 24, 210, 0.48);
      return { shake: 5.0, lunge: 0 };
    }

    if (hero.id === 'sasaki_kojiro') {
      // Triple corte frontal simultáneo
      for (const sp of [-0.45, 0, 0.45]) {
        const ang = aimAngle + sp;
        this.waves.push({
          kind: 'katana_wave',
          ownerId: entity.id,
          team: entity.team,
          x: x + Math.cos(ang) * 24,
          y: y - 6 + Math.sin(ang) * 24,
          vx: Math.cos(ang) * 520,
          vy: Math.sin(ang) * 520,
          angle: ang,
          radius: 56,
          span: 1.2,
          damage: dmg,
          superCharge: 0,
          breaksWalls: false,
          isSuper: true,
          hitIds: new Set(),
          age: 0,
          life: 0.34,
          color: '#f1f5f9',
          edgeColor: '#6d28d9',
          glowColor: 'rgba(167, 139, 250, 0.78)',
          sparkTimer: 0,
        });
      }
      this.emitBurst(x + cos * 30, y + sin * 30, '#c4b5fd', 22, 220, 0.38);
      return { shake: 8.5, lunge: 95 };
    }

    if (hero.id === 'hercules') {
      // Salto Colosal: aturde y rompe muros/cajas cercanos
      entity.dashTimer = 0.28;
      entity.dashVx = cos * 620;
      entity.dashVy = sin * 620;
      const tx = Math.max(50, Math.min(map.width - 50, x + cos * 165));
      const ty = Math.max(50, Math.min(map.height - 50, y + sin * 165));
      this.zones.push({
        kind: 'titan_slam',
        ownerId: entity.id,
        team: entity.team,
        x: tx,
        y: ty,
        radius: 138,
        damage: dmg,
        stunDuration: 1.2,
        breaksWalls: true,
        triggered: false,
        age: 0,
        life: 0.85,
        tickTimer: 0,
      });
      this.emitBurst(x, y, '#fb923c', 22, 240, 0.42);
      return { shake: 12, lunge: 110 };
    }

    return { shake: 4, lunge: 0 };
  }

  // Gadget único por héroe (2-3 usos por partida)
  activateGadget(entity) {
    const { hero } = entity;
    if (hero.id === 'rey_arturo') {
      entity.shieldHp = 950;
      entity.shieldTimer = 4.0;
      entity.hp = Math.min(entity.maxHp, entity.hp + 600);
      this.spawnFloatingText(entity.x, entity.y, '+600', '#4ade80', 15);
      this.emitBurst(entity.x, entity.y, '#fef08a', 14, 130, 0.35);
      return '¡Muro de Luz!';
    }
    if (hero.id === 'robin_hood') {
      this.zones.push({
        kind: 'smoke_bush',
        ownerId: entity.id,
        team: entity.team,
        x: entity.x,
        y: entity.y,
        radius: 82,
        age: 0,
        life: 5.5,
        tickTimer: 0,
      });
      this.emitBurst(entity.x, entity.y, '#86efac', 14, 120, 0.4);
      return '¡Bomba de Humo!';
    }
    if (hero.id === 'scathach') {
      entity.buffSlowNext = true;
      this.emitBurst(entity.x, entity.y, '#c026d3', 12, 110, 0.3);
      return '¡Runa activa!';
    }
    if (hero.id === 'aquiles') {
      const cos = Math.cos(entity.aimAngle);
      const sin = Math.sin(entity.aimAngle);
      entity.dashTimer = 0.2;
      entity.dashVx = cos * 880;
      entity.dashVy = sin * 880;
      this.emitBurst(entity.x, entity.y, '#fef08a', 14, 160, 0.3);
      return '¡Salto de Héroe!';
    }
    if (hero.id === 'circe') {
      entity.buffHealFlask = true;
      this.emitBurst(entity.x, entity.y, '#4ade80', 12, 110, 0.32);
      return '¡Pócima Curativa!';
    }
    if (hero.id === 'jack_destripador') {
      entity.speedBoostTimer = 2.0;
      entity.slowTimer = 0;
      entity.invisibleTimer = Math.max(entity.invisibleTimer || 0, 1.0);
      this.emitBurst(entity.x, entity.y, '#cbd5e1', 12, 120, 0.3);
      return '¡Rastro de Niebla!';
    }
    if (hero.id === 'atila') {
      entity.buffBreakWall = true;
      this.emitBurst(entity.x, entity.y, '#fb923c', 14, 140, 0.35);
      return '¡Destrucción Pura!';
    }
    if (hero.id === 'juana_de_arco') {
      entity.poisonTimer = 0;
      entity.burnTimer = 0;
      entity.slowTimer = 0;
      entity.damageReduceTimer = 2.0;
      this.emitBurst(entity.x, entity.y, '#fef08a', 16, 140, 0.35);
      return '¡Grito de Fe!';
    }
    if (hero.id === 'gilgamesh') {
      const cos = Math.cos(entity.aimAngle);
      const sin = Math.sin(entity.aimAngle);
      this.projectiles.push({
        kind: 'gate_weapon',
        ownerId: entity.id,
        team: entity.team,
        x: entity.x + cos * 18,
        y: entity.y - 6 + sin * 18,
        vx: cos * 700,
        vy: sin * 700,
        angle: entity.aimAngle,
        radius: 16,
        damage: Math.round(entity.hero.damage * 0.9 * getLevelMultiplier(entity.level || 1)),
        superCharge: 10,
        stunDuration: 1.5,
        hitIds: new Set(),
        age: 0,
        life: 0.7,
        color: '#facc15',
        coreColor: '#ffffff',
        hitWalls: true,
        trail: [],
      });
      return '¡Cadenas Celestiales!';
    }
    if (hero.id === 'cu_chulainn') {
      entity.dodgeTimer = 2.0;
      this.emitBurst(entity.x, entity.y, '#38bdf8', 12, 110, 0.3);
      return '¡Protección!';
    }
    if (hero.id === 'alejandro_magno') {
      this.zones.push({
        kind: 'knock_pulse',
        ownerId: entity.id,
        team: entity.team,
        x: entity.x,
        y: entity.y,
        radius: 128,
        damage: 250,
        triggered: false,
        age: 0,
        life: 0.35,
        tickTimer: 0,
      });
      this.emitBurst(entity.x, entity.y, '#38bdf8', 18, 190, 0.3);
      return '¡Estruendo!';
    }
    if (hero.id === 'nostradamus') {
      entity.revealAllEnemiesPulse = 3.0;
      this.emitBurst(entity.x, entity.y, '#facc15', 16, 150, 0.4);
      return '¡Premonición!';
    }
    if (hero.id === 'mata_hari') {
      const cos = Math.cos(entity.aimAngle);
      const sin = Math.sin(entity.aimAngle);
      entity.dashTimer = 0.16;
      entity.dashVx = -cos * 760;
      entity.dashVy = -sin * 760;
      this.projectiles.push({
        kind: 'fan_dart',
        ownerId: entity.id,
        team: entity.team,
        x: entity.x + cos * 16,
        y: entity.y - 6 + sin * 16,
        vx: cos * 655,
        vy: sin * 655,
        angle: entity.aimAngle,
        radius: 14,
        damage: Math.round(entity.hero.damage * getLevelMultiplier(entity.level || 1)),
        superCharge: 12,
        slowDuration: 2.0,
        hitIds: new Set(),
        age: 0,
        life: 0.56,
        color: '#2dd4bf',
        coreColor: '#fef08a',
        hitWalls: true,
        trail: [],
      });
      return '¡Retirada Táctica!';
    }
    if (hero.id === 'beowulf') {
      this.zones.push({
        kind: 'war_roar',
        ownerId: entity.id,
        team: entity.team,
        x: entity.x,
        y: entity.y,
        radius: 150,
        triggered: false,
        age: 0,
        life: 0.4,
        tickTimer: 0,
      });
      this.emitBurst(entity.x, entity.y, '#fb923c', 18, 200, 0.32);
      return '¡Rugido de Guerra!';
    }
    if (hero.id === 'miyamoto_musashi') {
      const cos = Math.cos(entity.aimAngle);
      const sin = Math.sin(entity.aimAngle);
      entity.dashTimer = 0.16;
      entity.dashVx = cos * 820;
      entity.dashVy = sin * 820;
      this.emitBurst(entity.x, entity.y, '#93c5fd', 14, 160, 0.28);
      return '¡Paso Vacío!';
    }
    if (hero.id === 'atalanta') {
      entity.speedBoostTimer = 3.0;
      this.emitBurst(entity.x, entity.y, '#4ade80', 14, 140, 0.3);
      return '¡Carrera Salvaje!';
    }
    if (hero.id === 'leonidas') {
      entity.ammo = Math.min(entity.maxAmmo || 3, entity.ammo + 2);
      this.emitBurst(entity.x, entity.y, '#facc15', 14, 140, 0.3);
      return '¡Furia Espartana!';
    }
    if (hero.id === 'medusa') {
      this.zones.push({
        kind: 'war_roar',
        ownerId: entity.id,
        team: entity.team,
        x: entity.x + Math.cos(entity.aimAngle) * 70,
        y: entity.y + Math.sin(entity.aimAngle) * 70,
        radius: 112,
        triggered: false,
        age: 0,
        life: 0.36,
        tickTimer: 0,
      });
      this.emitBurst(entity.x, entity.y, '#c084fc', 14, 140, 0.3);
      return '¡Mirada Fugaz!';
    }
    if (hero.id === 'merlin') {
      entity.invisibleTimer = Math.max(entity.invisibleTimer || 0, 1.5);
      this.emitBurst(entity.x, entity.y, '#f9a8d4', 14, 120, 0.32);
      return '¡Ilusión Floral!';
    }
    if (hero.id === 'sasaki_kojiro') {
      entity.buffDoubleRange = true;
      this.emitBurst(entity.x, entity.y, '#c4b5fd', 14, 130, 0.3);
      return '¡Postura Lista!';
    }
    if (hero.id === 'hercules') {
      entity.shieldHp = 1500;
      entity.shieldTimer = 4.0;
      this.emitBurst(entity.x, entity.y, '#fb923c', 16, 150, 0.34);
      return '¡Vitalidad Heroica!';
    }
    return '';
  }

  emitBurst(x, y, color, count, speed, life) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const mag = (0.35 + Math.random() * 0.65) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * mag,
        vy: Math.sin(ang) * mag,
        size: 2.5 + Math.random() * 4.0,
        color,
        age: 0,
        life: life * (0.65 + Math.random() * 0.55),
        drag: 4.5,
      });
    }
  }

  emitSprintDust(x, y, vx, vy, color = 'rgba(254, 240, 138, 0.72)') {
    this.particles.push({
      x: x + (Math.random() - 0.5) * 14,
      y: y + 12 + (Math.random() - 0.5) * 6,
      vx: -vx * 0.12 + (Math.random() - 0.5) * 26,
      vy: -vy * 0.12 + (Math.random() - 0.5) * 18,
      size: 4 + Math.random() * 4.5,
      color,
      age: 0,
      life: 0.26 + Math.random() * 0.14,
      drag: 3.5,
    });
  }

  update(dt, map, obstacles, entities, callbacks) {
    const { onDamageEntity, onHealEntity, onDamageObstacle, onFlaskBreak } = callbacks;

    // 1. Proyectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      if (p.age < 0) continue;

      // Leve teledirección para Súper Gáe Bolg de Cú Chulainn
      if (p.homing) {
        let closest = null;
        let minD = 320;
        for (let k = 0; k < entities.length; k++) {
          const e = entities[k];
          if (!e.alive || e.id === p.ownerId || e.team === p.team) continue;
          const d = Math.hypot(e.x - p.x, e.y - p.y);
          if (d < minD) { minD = d; closest = e; }
        }
        if (closest) {
          const spd = Math.hypot(p.vx, p.vy);
          const desired = Math.atan2(closest.y - p.y, closest.x - p.x);
          let diff = desired - p.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          p.angle += Math.max(-dt * 4.5, Math.min(dt * 4.5, diff));
          p.vx = Math.cos(p.angle) * spd;
          p.vy = Math.sin(p.angle) * spd;
        }
      }

      if (p.kind === 'flask') {
        const t = Math.min(1, p.age / p.life);
        p.x = p.startX + (p.targetX - p.startX) * t;
        p.y = p.startY + (p.targetY - p.startY) * t;
        p.height = Math.sin(t * Math.PI) * p.arcHeight;
        p.spin += dt * 14;

        if (t >= 1) {
          this.zones.push({
            kind: p.isHealing ? 'heal_puddle' : 'arcane_puddle',
            ownerId: p.ownerId,
            team: p.team,
            x: p.targetX,
            y: p.targetY,
            radius: 66,
            damagePerTick: p.isHealing ? 0 : Math.round(p.damage * 0.42),
            healPerTick: p.isHealing ? Math.round(p.healAmount * 0.5) : 0,
            superCharge: p.superCharge,
            age: 0,
            life: 2.2,
            tickTimer: 0,
          });
          // Daño o curación instantánea al estallar
          for (const e of entities) {
            if (!e.alive) continue;
            const d = Math.hypot(e.x - p.targetX, e.y - p.targetY);
            if (d <= 68 + e.radius) {
              if (p.isHealing && e.team === p.team) {
                onHealEntity(e, Math.round(p.healAmount * 0.65));
              } else if (!p.isHealing && e.team !== p.team) {
                onDamageEntity(e, p.damage, p.ownerId, { superCharge: p.superCharge });
              }
            }
          }
          // También daña cajas
          if (!p.isHealing) {
            for (const obs of map.destructibles) {
              if (obs.hp > 0 && circleHitsRect(p.targetX, p.targetY, 64, obs)) {
                onDamageObstacle(obs, p.damage);
              }
            }
          }
          if (onFlaskBreak) onFlaskBreak();
          this.emitBurst(p.targetX, p.targetY, p.color, 18, 190, 0.42);
          this.emitBurst(p.targetX, p.targetY, p.liquidColor, 10, 140, 0.35);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      if (p.trail) {
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 8) p.trail.shift();
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Estela ardiente en el suelo para el tajo diagonal lineal de Atila
      if (p.kind === 'atila_blade') {
        p.trailTimer += dt;
        if (p.trailTimer >= 0.055) {
          p.trailTimer = 0;
          this.zones.push({
            kind: 'fire_trail',
            ownerId: p.ownerId,
            team: p.team,
            x: p.x,
            y: p.y + 8,
            radius: 30,
            damagePerTick: Math.round(p.burnTick * 0.8),
            age: 0,
            life: 1.15,
            tickTimer: 0.25,
          });
        }
      }

      let removed = false;

      // Colisión contra entidades enemigas
      for (let j = 0; j < entities.length; j++) {
        const e = entities[j];
        if (!e.alive || e.id === p.ownerId || e.team === p.team) continue;
        if (p.hitIds && p.hitIds.has(e.id)) continue;
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d <= p.radius + e.radius) {
          if (p.hitIds) p.hitIds.add(e.id);
          onDamageEntity(e, p.damage, p.ownerId, {
            superCharge: p.superCharge,
            poisonDuration: p.poisonDuration,
            poisonTick: p.poisonTick,
            burnDuration: p.burnDuration,
            burnTick: p.burnTick,
            slowDuration: p.slowDuration,
            stunDuration: p.stunDuration,
            antiHealDuration: p.antiHealDuration,
            weakenDuration: p.weakenDuration,
            charmDuration: p.charmDuration,
            knockback: p.knockback,
            knockAngle: p.angle,
          });
          this.emitBurst(p.x, p.y, p.color, 6, 115, 0.2);
          if (!p.pierce) {
            if (p.kind === 'toxic_arrow') {
              this.spawnToxicCloud(p.x, p.y, p.ownerId, p.team, p.dmgScale || 1);
            } else if (p.isSuper && p.kind === 'crimson_lance') {
              this.emitBurst(p.x, p.y, '#fb7185', 22, 230, 0.38);
            }
            removed = true;
            break;
          }
        }
      }

      // Colisión con límites / obstáculos
      if (!removed) {
        if (p.x < 16 || p.x > map.width - 16 || p.y < 16 || p.y > map.height - 16) {
          removed = true;
        } else {
          for (let j = 0; j < obstacles.length; j++) {
            const obs = obstacles[j];
            if (obs.hp <= 0) continue;
            if (pointInRect(p.x, p.y, obs)) {
              if (obs.destructible) {
                onDamageObstacle(obs, p.breaksWalls ? obs.hp : p.damage);
              }
              if (p.hitWalls) {
                this.emitBurst(p.x, p.y, p.color, 7, 110, 0.22);
                removed = true;
                break;
              }
            }
          }
        }
      }

      if (removed || p.age >= p.life) {
        if (p.kind === 'toxic_arrow' && !removed) {
          this.spawnToxicCloud(p.x, p.y, p.ownerId, p.team, p.dmgScale || 1);
        }
        // Orbe de Nostradamus se divide en 2 proyectiles menores al llegar al límite
        if (p.splitOnEnd && !removed) {
          const dmgS = p.dmgScale || 1;
          for (const side of [-0.55, 0.55]) {
            const ang = p.angle + side;
            this.projectiles.push({
              kind: 'clock_shard',
              ownerId: p.ownerId,
              team: p.team,
              x: p.x,
              y: p.y,
              vx: Math.cos(ang) * 495,
              vy: Math.sin(ang) * 495,
              angle: ang,
              radius: 10,
              damage: Math.round(p.damage * 0.48),
              superCharge: 8,
              hitIds: new Set(p.hitIds),
              age: 0,
              life: 0.35,
              color: '#facc15',
              coreColor: '#ffffff',
              hitWalls: true,
              trail: [],
              dmgScale: dmgS,
            });
          }
          this.emitBurst(p.x, p.y, '#facc15', 8, 120, 0.22);
        }
        this.projectiles.splice(i, 1);
      }
    }

    // 2. Ondas de energía (Rey Arturo, Skin 2, embestida Aquiles)
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.age += dt;
      const t = w.age / w.life;
      const speedDecay = Math.max(0.3, 1 - t * 0.6);
      w.x += w.vx * speedDecay * dt;
      w.y += w.vy * speedDecay * dt;

      // Golpear enemigos
      for (const e of entities) {
        if (!e.alive || e.id === w.ownerId || e.team === w.team) continue;
        if (w.hitIds.has(e.id)) continue;
        const d = Math.hypot(e.x - w.x, e.y - w.y);
        if (d <= w.radius * 0.92 + e.radius) {
          w.hitIds.add(e.id);
          onDamageEntity(e, w.damage, w.ownerId, {
            superCharge: w.superCharge,
            knockback: w.knockback,
            knockAngle: w.angle,
          });
          this.emitBurst(e.x, e.y, w.color, 7, 130, 0.24);
        }
      }

      // Golpear cajas / muros destructibles (y Súper de Arturo destruye muros!)
      for (const obs of map.destructibles) {
        if (obs.hp > 0 && !w.hitIds.has(obs.id) && circleHitsRect(w.x, w.y, w.radius * 0.85, obs)) {
          w.hitIds.add(obs.id);
          onDamageObstacle(obs, w.breaksWalls ? obs.hp : w.damage);
        }
      }

      w.sparkTimer += dt;
      if (w.kind === 'shadow_wave' && w.sparkTimer >= 0.04) {
        w.sparkTimer = 0;
        const spread = (Math.random() - 0.5) * w.radius * 1.2;
        this.particles.push({
          x: w.x - Math.sin(w.angle) * spread,
          y: w.y + Math.cos(w.angle) * spread,
          vx: (Math.random() - 0.5) * 40,
          vy: (Math.random() - 0.5) * 40,
          size: 2.5 + Math.random() * 3.5,
          color: '#ef4444',
          age: 0,
          life: 0.28,
          drag: 3.0,
        });
      }

      if (w.age >= w.life) this.waves.splice(i, 1);
    }

    // 3. Cortes en X (Jack)
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.age += dt;

      for (const e of entities) {
        if (!e.alive || e.id === s.ownerId || e.team === s.team) continue;
        if (s.hitIds.has(e.id)) continue;
        if (Math.hypot(e.x - s.x, e.y - s.y) <= s.radius + e.radius) {
          s.hitIds.add(e.id);
          onDamageEntity(e, s.damage, s.ownerId, {
            superCharge: s.superCharge,
            crit: s.fromStealth,
            knockback: s.knockback,
            knockAngle: s.angle,
          });
        }
      }
      for (const obs of map.destructibles) {
        if (obs.hp > 0 && !s.hitIds.has(obs.id) && circleHitsRect(s.x, s.y, s.radius * 0.85, obs)) {
          s.hitIds.add(obs.id);
          onDamageObstacle(obs, s.damage);
        }
      }
      if (s.age >= s.life) this.slashes.splice(i, 1);
    }

    // 4. Zonas persistentes
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.age += dt;
      z.tickTimer += dt;

      if (z.kind === 'polymorph_zone' && !z.triggered && z.age >= 0.12) {
        z.triggered = true;
        for (const e of entities) {
          if (!e.alive || e.team === z.team) continue;
          if (Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius) {
            onDamageEntity(e, z.damage, z.ownerId, { polymorphDuration: z.polymorphDuration });
          }
        }
      } else if (z.kind === 'orbital_burn' && !z.triggered && z.age >= 0.15) {
        z.triggered = true;
        for (const e of entities) {
          if (!e.alive || e.team === z.team) continue;
          if (Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius) {
            onDamageEntity(e, z.damage, z.ownerId, { burnDuration: 2.5, burnTick: z.burnTick || 110 });
          }
        }
        for (const obs of map.destructibles) {
          if (obs.hp > 0 && circleHitsRect(z.x, z.y, z.radius, obs)) {
            onDamageObstacle(obs, obs.hp);
          }
        }
      } else if (z.kind === 'titan_slam' && !z.triggered && z.age >= 0.22) {
        z.triggered = true;
        this.emitBurst(z.x, z.y, '#fb923c', 24, 240, 0.42);
        for (const e of entities) {
          if (!e.alive || e.team === z.team) continue;
          if (Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius) {
            onDamageEntity(e, z.damage, z.ownerId, {
              stunDuration: z.stunDuration,
              knockback: 260,
              knockAngle: Math.atan2(e.y - z.y, e.x - z.x),
            });
          }
        }
        if (z.breaksWalls) {
          for (const obs of map.destructibles) {
            if (obs.hp > 0 && circleHitsRect(z.x, z.y, z.radius, obs)) {
              onDamageObstacle(obs, obs.hp);
            }
          }
        }
      } else if (z.kind === 'knock_pulse' && !z.triggered) {
        z.triggered = true;
        for (const e of entities) {
          if (!e.alive || e.team === z.team) continue;
          if (Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius) {
            onDamageEntity(e, z.damage, z.ownerId, {
              knockback: 380,
              knockAngle: Math.atan2(e.y - z.y, e.x - z.x),
            });
          }
        }
      } else if (z.kind === 'war_roar' && !z.triggered) {
        z.triggered = true;
        for (const e of entities) {
          if (!e.alive || e.team === z.team) continue;
          if (Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius) {
            e.slowTimer = Math.max(e.slowTimer || 0, 2.5);
          }
        }
      }

      if (z.tickTimer >= 0.45) {
        z.tickTimer = 0;
        for (const e of entities) {
          if (!e.alive) continue;
          const d = Math.hypot(e.x - z.x, e.y - z.y);
          if (d > z.radius + e.radius * 0.6) continue;

          if (z.kind === 'heal_puddle' && e.team === z.team) {
            onHealEntity(e, z.healPerTick);
          } else if (z.kind === 'sanctuary_banner' && e.team === z.team) {
            onHealEntity(e, z.healPerTick);
            e.damageReduceTimer = Math.max(e.damageReduceTimer || 0, 0.9);
          } else if (z.kind === 'avalon_tower' && e.team === z.team) {
            onHealEntity(e, z.healPerTick);
            e.superCharge = Math.min(100, (e.superCharge || 0) + 6);
          } else if (z.kind === 'speed_trail' && e.team === z.team) {
            e.speedBoostTimer = Math.max(e.speedBoostTimer || 0, 1.0);
          } else if (z.kind === 'dark_mist' && e.team === z.team) {
            e.invisibleTimer = Math.max(e.invisibleTimer || 0, 0.7);
          } else if (z.kind === 'time_field' && e.team !== z.team) {
            e.slowTimer = Math.max(e.slowTimer || 0, 0.85);
            onDamageEntity(e, z.damagePerTick, z.ownerId, {});
          } else if (
            (z.kind === 'arcane_puddle' ||
              z.kind === 'toxic_cloud' ||
              z.kind === 'arrow_rain' ||
              z.kind === 'fire_trail' ||
              z.kind === 'orbital_burn' ||
              z.kind === 'dark_mist') &&
            e.team !== z.team
          ) {
            onDamageEntity(e, z.damagePerTick, z.ownerId, {
              superCharge: z.superCharge ? Math.round(z.superCharge * 0.35) : 0,
              revealed: z.kind === 'toxic_cloud',
            });
          }
        }
      }

      if (z.age >= z.life) this.zones.splice(i, 1);
    }

    // 5. Partículas
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.age += dt;
      if (pt.age >= pt.life) {
        this.particles.splice(i, 1);
        continue;
      }
      const damp = Math.exp(-pt.drag * dt);
      pt.vx *= damp;
      pt.vy *= damp;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }

    // 6. Textos flotantes de daño / curación / gadget
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.age += dt;
      ft.y += ft.vy * dt;
      ft.vy *= Math.exp(-3.2 * dt);
      if (ft.age >= ft.life) this.floatingTexts.splice(i, 1);
    }
  }

  spawnToxicCloud(x, y, ownerId, team, dmgScale = 1) {
    this.zones.push({
      kind: 'toxic_cloud',
      ownerId,
      team,
      x,
      y,
      radius: 138, // Buff Robin Hood: área más amplia
      damagePerTick: Math.round(235 * dmgScale), // Buff Robin Hood: mayor daño por tick
      age: 0,
      life: 4.5,
      tickTimer: 0,
    });
    this.emitBurst(x, y, '#84cc16', 20, 175, 0.45);
  }

  renderGroundLayer(ctx, time) {
    for (const z of this.zones) {
      const t = z.age / z.life;
      const fade = t < 0.1 ? t / 0.1 : t > 0.78 ? (1 - t) / 0.22 : 1;
      const pulse = 1 + Math.sin(time * 8 + z.x) * 0.04;

      ctx.save();
      ctx.globalAlpha = fade;

      if (z.kind === 'arcane_puddle' || z.kind === 'heal_puddle') {
        const outer = z.kind === 'heal_puddle' ? '#22c55e' : '#c026d3';
        const inner = z.kind === 'heal_puddle' ? '#bbf7d0' : '#38bdf8';
        ctx.fillStyle = outer;
        ctx.globalAlpha = fade * 0.6;
        ctx.beginPath();
        ctx.ellipse(z.x, z.y, z.radius * pulse, z.radius * 0.78 * pulse, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = inner;
        ctx.globalAlpha = fade * 0.42;
        ctx.beginPath();
        ctx.ellipse(z.x, z.y, z.radius * 0.62 * pulse, z.radius * 0.46 * pulse, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (z.kind === 'fire_trail' || z.kind === 'orbital_burn') {
        ctx.fillStyle = 'rgba(234, 88, 12, 0.48)';
        ctx.beginPath();
        ctx.ellipse(z.x, z.y, z.radius * pulse, z.radius * 0.72 * pulse, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(253, 224, 71, 0.42)';
        ctx.beginPath();
        ctx.ellipse(z.x, z.y, z.radius * 0.56 * pulse, z.radius * 0.4 * pulse, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (z.kind === 'toxic_cloud') {
        ctx.fillStyle = 'rgba(132, 204, 22, 0.34)';
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(190, 242, 100, 0.75)';
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if (z.kind === 'dark_mist') {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.58)';
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else if (z.kind === 'smoke_bush') {
        ctx.fillStyle = 'rgba(22, 163, 74, 0.55)';
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius * pulse, 0, Math.PI * 2);
        ctx.fill();
      } else if (z.kind === 'speed_trail') {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
        ctx.beginPath();
        ctx.ellipse(z.x, z.y, z.radius * pulse, z.radius * 0.65 * pulse, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.6)';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else if (z.kind === 'polymorph_zone') {
        ctx.fillStyle = 'rgba(217, 70, 239, 0.36)';
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius * (0.85 + t * 0.25), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f5d0fe';
        ctx.lineWidth = 4;
        ctx.stroke();
      } else if (z.kind === 'sanctuary_banner') {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.2)';
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 3.5;
        ctx.stroke();
        // Estandarte clavado en el centro
        ctx.fillStyle = '#ca8a04';
        ctx.fillRect(z.x - 2.5, z.y - 34, 5, 36);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(z.x + 2, z.y - 32, 20, 14);
        ctx.fillStyle = '#eab308';
        ctx.fillRect(z.x + 10, z.y - 30, 3, 10);
        ctx.fillRect(z.x + 6, z.y - 26.5, 11, 3);
      } else if (z.kind === 'time_field') {
        ctx.fillStyle = 'rgba(30, 58, 138, 0.38)';
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 3.2;
        ctx.setLineDash([12, 8]);
        ctx.stroke();
        ctx.setLineDash([]);
        // Aguja de reloj giratoria
        ctx.save();
        ctx.translate(z.x, z.y);
        ctx.rotate(time * 1.4);
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(z.radius * 0.65, 0);
        ctx.stroke();
        ctx.restore();
      } else if (z.kind === 'titan_slam' || z.kind === 'knock_pulse' || z.kind === 'war_roar') {
        ctx.strokeStyle = z.kind === 'knock_pulse' ? '#38bdf8' : '#fb923c';
        ctx.lineWidth = 6 * (1 - t * 0.6);
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius * (0.4 + t * 0.7), 0, Math.PI * 2);
        ctx.stroke();
      } else if (z.kind === 'avalon_tower') {
        ctx.fillStyle = 'rgba(125, 211, 252, 0.22)';
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f472b6';
        ctx.lineWidth = 3.5;
        ctx.stroke();
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(z.x - 10, z.y - 34, 20, 34);
        ctx.fillStyle = '#7dd3fc';
        ctx.beginPath();
        ctx.moveTo(z.x - 14, z.y - 34);
        ctx.lineTo(z.x, z.y - 54);
        ctx.lineTo(z.x + 14, z.y - 34);
        ctx.closePath();
        ctx.fill();
      } else if (z.kind === 'arrow_rain') {
        ctx.fillStyle = 'rgba(74, 222, 128, 0.22)';
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 8]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.restore();
    }

    // Indicadores de aterrizaje de frascos
    for (const p of this.projectiles) {
      if (p.kind !== 'flask') continue;
      const t = Math.min(1, p.age / p.life);
      ctx.save();
      ctx.strokeStyle = p.isHealing ? 'rgba(74, 222, 128, 0.85)' : 'rgba(232, 121, 249, 0.78)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.ellipse(p.targetX, p.targetY, 64, 50, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = p.isHealing ? `rgba(74,222,128,${0.12 + t * 0.22})` : `rgba(232,121,249,${0.12 + t * 0.22})`;
      ctx.beginPath();
      ctx.ellipse(p.targetX, p.targetY, 64 * t, 50 * t, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  renderAirLayer(ctx) {
    // 1. Ondas (Arturo / Rey de las Sombras / Aquiles Super)
    for (const w of this.waves) {
      const t = w.age / w.life;
      const alpha = Math.max(0, 1 - t * t);
      const r = w.radius + t * 28;
      const start = -w.span * 0.5;
      const end = w.span * 0.5;

      ctx.save();
      ctx.translate(w.x, w.y);
      ctx.rotate(w.angle);
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';

      ctx.strokeStyle = w.glowColor;
      ctx.lineWidth = (w.isSuper ? 34 : 26) * (1 - t * 0.45);
      ctx.beginPath();
      ctx.arc(-12, 0, r + 3, start, end);
      ctx.stroke();

      ctx.strokeStyle = w.edgeColor;
      ctx.lineWidth = (w.isSuper ? 19 : 15) * (1 - t * 0.35);
      ctx.beginPath();
      ctx.arc(-12, 0, r, start, end);
      ctx.stroke();

      ctx.strokeStyle = w.color;
      ctx.lineWidth = (w.isSuper ? 11 : 8.5) * (1 - t * 0.3);
      ctx.beginPath();
      ctx.arc(-10, 0, r + 2, start + 0.06, end - 0.06);
      ctx.stroke();

      if (w.kind === 'shadow_wave') {
        ctx.strokeStyle = '#fca5a5';
        ctx.lineWidth = 2.6;
        for (let k = -2; k <= 2; k++) {
          const a = k * 0.28;
          ctx.beginPath();
          ctx.moveTo(-10 + Math.cos(a) * (r - 6), Math.sin(a) * (r - 6));
          ctx.lineTo(-10 + Math.cos(a + 0.05) * (r + 14), Math.sin(a + 0.05) * (r + 14));
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 2. Cortes en X (Jack)
    for (const s of this.slashes) {
      const t = s.age / s.life;
      const alpha = Math.max(0, 1 - t);
      const len = s.size * (0.7 + t * 0.45);

      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';

      const drawLine = (ang, col, width, prog) => {
        ctx.save();
        ctx.rotate(ang);
        ctx.strokeStyle = col;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(-len * 0.85, 0);
        ctx.lineTo(-len * 0.85 + len * 1.7 * prog, 0);
        ctx.stroke();
        ctx.restore();
      };
      const p1 = Math.min(1, t * 3.5);
      const p2 = Math.min(1, Math.max(0, (t - 0.14) * 3.8));
      drawLine(0.72 * s.flip, '#f43f5e', 10 * (1 - t * 0.5), p1);
      drawLine(0.72 * s.flip, '#f8fafc', 4.5 * (1 - t * 0.4), p1);
      if (p2 > 0) {
        drawLine(-0.72 * s.flip, '#f43f5e', 10 * (1 - t * 0.5), p2);
        drawLine(-0.72 * s.flip, '#f8fafc', 4.5 * (1 - t * 0.4), p2);
      }
      ctx.restore();
    }

    // 3. Proyectiles
    for (const p of this.projectiles) {
      if (p.age < 0) continue;
      if (p.kind === 'atila_blade') {
        // Corte en LÍNEA DIAGONAL de fuego/plasma (visualmente distinto al arco de Arturo!)
        if (p.trail.length > 1) {
          ctx.save();
          ctx.strokeStyle = 'rgba(251, 146, 60, 0.55)';
          ctx.lineWidth = 10;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.trail[0].x, p.trail[0].y);
          for (let k = 1; k < p.trail.length; k++) ctx.lineTo(p.trail[k].x, p.trail[k].y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          ctx.restore();
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle + (p.flip || 1) * 0.62);
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#7c2d12';
        ctx.lineWidth = 18;
        ctx.beginPath();
        ctx.moveTo(-42, 0);
        ctx.lineTo(42, 0);
        ctx.stroke();
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(-38, 0);
        ctx.lineTo(38, 0);
        ctx.stroke();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-32, 0);
        ctx.lineTo(32, 0);
        ctx.stroke();
        ctx.restore();
      } else if (p.kind === 'arrow' || p.kind === 'toxic_arrow') {
        const sc = p.kind === 'toxic_arrow' ? 1.8 : 1;
        if (p.trail.length > 1) {
          ctx.save();
          ctx.strokeStyle = 'rgba(132, 204, 22, 0.45)';
          ctx.lineWidth = 3 * sc;
          ctx.beginPath();
          ctx.moveTo(p.trail[0].x, p.trail[0].y);
          for (let k = 1; k < p.trail.length; k++) ctx.lineTo(p.trail[k].x, p.trail[k].y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          ctx.restore();
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.scale(sc, sc);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(-22, 0);
        ctx.lineTo(8, 0);
        ctx.stroke();
        ctx.strokeStyle = p.shaftColor || '#78350f';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(-22, 0);
        ctx.lineTo(8, 0);
        ctx.stroke();
        ctx.fillStyle = '#dcfce7';
        ctx.beginPath();
        ctx.moveTo(-22, 0);
        ctx.lineTo(-27, -5);
        ctx.lineTo(-16, -2);
        ctx.lineTo(-27, 5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(5, -5.5);
        ctx.lineTo(18, 0);
        ctx.lineTo(5, 5.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (p.kind === 'crimson_lance') {
        const sc = p.isSuper ? 1.55 : 1;
        if (p.trail.length > 1) {
          ctx.save();
          ctx.strokeStyle = 'rgba(244, 63, 94, 0.52)';
          ctx.lineWidth = 6 * sc;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.trail[0].x, p.trail[0].y);
          for (let k = 1; k < p.trail.length; k++) ctx.lineTo(p.trail[k].x, p.trail[k].y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          ctx.restore();
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.scale(sc, sc);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#09090b';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-36, 0);
        ctx.lineTo(4, -5);
        ctx.lineTo(28, 0);
        ctx.lineTo(4, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = p.coreColor;
        ctx.beginPath();
        ctx.moveTo(-16, 0);
        ctx.lineTo(6, -2.2);
        ctx.lineTo(22, 0);
        ctx.lineTo(6, 2.2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'golden_thrust') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-24, -2);
        ctx.lineTo(6, -8);
        ctx.lineTo(26, 0);
        ctx.lineTo(6, 8);
        ctx.lineTo(-24, 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = p.coreColor;
        ctx.beginPath();
        ctx.moveTo(-10, 0);
        ctx.lineTo(8, -2.5);
        ctx.lineTo(20, 0);
        ctx.lineTo(8, 2.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'flask') {
        ctx.save();
        ctx.translate(p.x, p.y - (p.height || 0));
        ctx.rotate(p.spin);
        ctx.fillStyle = '#e0f2fe';
        ctx.strokeStyle = '#1e1b4b';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 2, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 3.5, 6.5, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(-4, -11, 8, 5);
        ctx.strokeRect(-4, -11, 8, 5);
        ctx.restore();
      } else if (p.kind === 'gate_weapon') {
        const sc = p.isSuper ? 1.3 : 1;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.scale(sc, sc);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-22, -3.5);
        ctx.lineTo(10, -4.5);
        ctx.lineTo(22, 0);
        ctx.lineTo(10, 4.5);
        ctx.lineTo(-22, 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = p.coreColor;
        ctx.fillRect(-10, -1.5, 22, 3);
        ctx.restore();
      } else if (p.kind === 'clock_orb' || p.kind === 'clock_shard' || p.kind === 'charm_orb') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = p.coreColor;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius * 0.36, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'fan_dart' || p.kind === 'chain_whip') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#042f2e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-12, -5);
        ctx.lineTo(14, 0);
        ctx.lineTo(-12, 5);
        ctx.lineTo(-6, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // 4. Rayo vertical de Atila
    for (const z of this.zones) {
      if (z.kind !== 'orbital_burn' || z.age > 0.55) continue;
      const a = 1 - z.age / 0.55;
      ctx.save();
      ctx.globalAlpha = a * 0.85;
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(z.x - 36 * a, z.y - 600, 72 * a, 600);
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(z.x - 58 * a, z.y - 600, 116 * a, 600);
      ctx.restore();
    }

    // 5. Partículas
    for (const pt of this.particles) {
      const alpha = Math.max(0, 1 - pt.age / pt.life);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (0.4 + alpha * 0.6), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 6. Textos flotantes
    for (const ft of this.floatingTexts) {
      const alpha = Math.max(0, 1 - ft.age / ft.life);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${ft.size}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#0f172a';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }
}
