// Inteligencia Artificial de 3 niveles para aliados y enemigos:
// - novato: avanza de frente, falla disparos y usa Súper apenas la carga.
// - normal: busca objetivos, esquiva básico y retrocede con poca vida o >= 4 fragmentos.
// - experto: usa arbustos/cobertura, predice tiros, coordina gadget, protege portador y caza al portador rival.
// Especial: Circe prioriza mantener distancia y cubrirse detrás de muros lanzando frascos por encima.
// Garantía: el vector de movimiento devuelto SIEMPRE tiene magnitud <= 1 (misma velocidad máxima que el jugador).

import { isPointInRect } from '../engine/collision.js';
import { GADGETS_ENABLED, GADGET_UNLOCK_LEVEL } from '../data/heroes.js';

export const BOT_DIFFICULTIES = [
  { id: 'novato', name: 'Novato', desc: 'Avanza de frente, falla tiros y usa Súper al cargarla.' },
  { id: 'normal', name: 'Normal', desc: 'Busca objetivos, esquiva básico y retrocede herido.' },
  { id: 'experto', name: 'Experto', desc: 'Usa arbustos, predice movimiento, usa Gadget y protege el objetivo.' },
  { id: 'mixta', name: 'Mixta', desc: 'Mezcla aleatoria de bots Novato, Normal y Experto en cada partida.' },
];

function clampToArena(x, y, map, pad = 56) {
  return {
    x: Math.max(pad, Math.min(map.width - pad, x)),
    y: Math.max(pad, Math.min(map.height - pad, y)),
  };
}

// Encuentra un punto de cobertura justo detrás de un muro respecto a un enemigo (ideal para Circe)
function findWallCoverPoint(bot, enemy, obstacles, maxRange, map) {
  let best = null;
  let bestScore = Infinity;
  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    if (obs.kind !== 'solid') continue;
    const cx = obs.x + obs.w * 0.5;
    const cy = obs.y + obs.h * 0.5;
    const distEnemyToWall = Math.hypot(cx - enemy.x, cy - enemy.y);
    if (distEnemyToWall < 90 || distEnemyToWall > maxRange * 0.92) continue;

    const dirX = (cx - enemy.x) / distEnemyToWall;
    const dirY = (cy - enemy.y) / distEnemyToWall;
    const raw = clampToArena(
      cx + dirX * (Math.max(obs.w, obs.h) * 0.5 + bot.radius + 26),
      cy + dirY * (Math.max(obs.w, obs.h) * 0.5 + bot.radius + 26),
      map
    );

    const dBot = Math.hypot(raw.x - bot.x, raw.y - bot.y);
    const dEnemy = Math.hypot(raw.x - enemy.x, raw.y - enemy.y);
    if (dEnemy > maxRange * 0.96) continue;

    const score = dBot - Math.min(180, dEnemy * 0.25);
    if (score < bestScore) {
      bestScore = score;
      best = raw;
    }
  }
  return best;
}

// Punto de repliegue seguro hacia el lado propio del mapa (detrás de un muro cercano si existe)
function findSafeRetreatPoint(bot, enemy, obstacles, map) {
  const baseY = bot.team === 'blue' ? map.height - 220 : 220;
  const sideBiasX = map.width * 0.5 + (bot.aiStrafeSign || 1) * 160;

  let best = clampToArena(sideBiasX, baseY, map);
  let bestScore = Infinity;

  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    if (obs.kind !== 'solid') continue;
    const cx = obs.x + obs.w * 0.5;
    const cy = obs.y + obs.h * 0.5;
    // Preferir muros del propio lado del campo
    const onOwnHalf = bot.team === 'blue' ? cy > map.height * 0.56 : cy < map.height * 0.44;
    if (!onOwnHalf) continue;

    const coverY = bot.team === 'blue'
      ? obs.y + obs.h + bot.radius + 24
      : obs.y - bot.radius - 24;
    const pt = clampToArena(cx, coverY, map);
    const dEnemy = enemy ? Math.hypot(pt.x - enemy.x, pt.y - enemy.y) : 450;
    const dBot = Math.hypot(pt.x - bot.x, pt.y - bot.y);
    const score = dBot * 0.7 - Math.min(350, dEnemy * 0.6);
    if (score < bestScore) {
      bestScore = score;
      best = pt;
    }
  }
  return best;
}

export function updateBotAI(bot, dt, ctx) {
  const {
    difficulty,
    entities,
    map,
    modeId,
    fragments,
    powerSeals,
    fogRadius,
    fogCenter,
    isEnemyVisible,
    obstacles,
    blueGems = 0,
    redGems = 0,
    gemCountdownTeam = null,
    ball = null,
  } = ctx;

  // Encanto de Mata Hari: camina erráticamente sin atacar durante el efecto
  if ((bot.charmTimer || 0) > 0) {
    const wob = (bot.aiStrafeSign || 1) * 1.9 + (bot.seed || 0) + (bot.charmTimer || 0) * 6;
    return {
      moveX: Math.cos(wob) * 0.72,
      moveY: Math.sin(wob) * 0.72,
      aimX: bot.x + Math.cos(wob) * 120,
      aimY: bot.y + Math.sin(wob) * 120,
      aimAngle: wob,
      wantsAttack: false,
      wantsSuper: false,
      wantsGadget: false,
    };
  }

  const isCirce = bot.hero.id === 'circe';
  const myTeamGems = bot.team === 'blue' ? blueGems : redGems;
  const enemyTeam = bot.team === 'blue' ? 'red' : 'blue';
  const enemyTeamGems = bot.team === 'blue' ? redGems : blueGems;
  const enemyInLead = modeId === 'gemas' && (enemyTeamGems > myTeamGems || gemCountdownTeam === enemyTeam);
  const urgentDefense = modeId === 'gemas' && gemCountdownTeam === enemyTeam;
  const isGemCarrier = modeId === 'gemas' && (bot.fragments || 0) >= 4;

  bot.aiTimer = (bot.aiTimer || 0) - dt;
  bot.aiStrafeSign = bot.aiStrafeSign || (Math.random() > 0.5 ? 1 : -1);
  if (bot.aiTimer <= 0) {
    bot.aiTimer = isCirce ? (1.4 + Math.random() * 1.1) : (0.75 + Math.random() * 0.85);
    if (Math.random() < (isCirce ? 0.28 : 0.4)) bot.aiStrafeSign *= -1;
  }

  const heroRange = bot.hero.range || 240;
  const hpRatio = bot.hp / bot.maxHp;

  // Buscar enemigos visibles: enemigo más cercano y portador de fragmentos enemigo más valioso
  let nearestEnemy = null;
  let nearestDist = Infinity;
  let enemyCarrier = null;
  let enemyCarrierGems = 0;
  let enemyCarrierDist = Infinity;
  let enemiesNearCenter = 0;

  for (let i = 0; i < entities.length; i++) {
    const other = entities[i];
    if (!other.alive || other.id === bot.id) continue;
    if (other.team === bot.team) continue;
    if (!isEnemyVisible(bot, other)) continue;
    const d = Math.hypot(other.x - bot.x, other.y - bot.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearestEnemy = other;
    }
    if (modeId === 'gemas' && (other.fragments || 0) > 0) {
      if (
        other.fragments > enemyCarrierGems ||
        (other.fragments === enemyCarrierGems && d < enemyCarrierDist)
      ) {
        enemyCarrierGems = other.fragments;
        enemyCarrier = other;
        enemyCarrierDist = d;
      }
    }
    if (modeId === 'gemas' && Math.hypot(other.x - map.gemSpawner.x, other.y - map.gemSpawner.y) < 220) {
      enemiesNearCenter++;
    }
  }

  // Decidir objetivo de combate prioritario (en Fragmentos, enfocar al portador rival cuando tenga ventaja o cuenta regresiva!)
  let targetEnemy = nearestEnemy;
  let targetDist = nearestDist;
  if (
    modeId === 'gemas' &&
    difficulty !== 'novato' &&
    enemyCarrier &&
    (urgentDefense || (enemyInLead && enemyCarrierGems >= 2) || enemyCarrierGems >= 4)
  ) {
    // En urgente defensa o si el portador está en rango alcanzable, priorizar al portador rival
    if (urgentDefense || enemyCarrierDist <= Math.max(heroRange * 1.45, 420)) {
      targetEnemy = enemyCarrier;
      targetDist = enemyCarrierDist;
    }
  }

  // En Showdown, priorizar cajas de poder cercanas si no hay enemigo inmediato
  let targetBox = null;
  if (modeId === 'showdown' && (!nearestEnemy || nearestDist > 360)) {
    let bestBoxD = 420;
    for (let i = 0; i < map.destructibles.length; i++) {
      const box = map.destructibles[i];
      if (box.hp <= 0) continue;
      const d = Math.hypot(box.x + box.w * 0.5 - bot.x, box.y + box.h * 0.5 - bot.y);
      if (d < bestBoxD) {
        bestBoxD = d;
        targetBox = box;
      }
    }
  }

  let goalX = map.width * 0.5;
  let goalY = map.height * 0.5;
  let holdPosition = false;
  let wantsAttack = false;
  let wantsSuper = false;
  let wantsGadget = false;
  let aimX = bot.x + Math.cos(bot.aimAngle) * 180;
  let aimY = bot.y + Math.sin(bot.aimAngle) * 180;

  // 1. Mantenerse dentro de la niebla en Duelo o Showdown
  const distFromFogCenter = Math.hypot(bot.x - fogCenter.x, bot.y - fogCenter.y);
  const outsideSafe = fogRadius < 2500 && distFromFogCenter > fogRadius - 120;

  // Portador valioso o bot herido aprovechando para curarse detrás de un muro
  const wantHealRetreat =
    !outsideSafe &&
    !urgentDefense &&
    (
      (bot.isRegenerating && hpRatio < 0.78) ||
      (difficulty === 'experto' && hpRatio < 0.44) ||
      (difficulty === 'normal' && hpRatio < 0.34)
    );

  // 2. Pickups seguros (Fragmentos o Sellos de Poder)
  let pickup = null;
  if (modeId === 'gemas' && fragments.length > 0 && !urgentDefense && !wantHealRetreat) {
    // Si ya carga >= 4 fragmentos, solo recoger gemas muy cercanas y seguras
    const maxSearch = isGemCarrier
      ? 145
      : isCirce
        ? (nearestEnemy ? 160 : 320)
        : (difficulty === 'novato' ? 240 : 520);
    let bestScore = maxSearch;
    for (const f of fragments) {
      const d = Math.hypot(f.x - bot.x, f.y - bot.y);
      if (d > maxSearch) continue;
      // Evaluar si está cerca de enemigos para preferir fragmentos seguros
      let dangerPenalty = 0;
      if (difficulty !== 'novato') {
        for (let j = 0; j < entities.length; j++) {
          const e = entities[j];
          if (!e.alive || e.team === bot.team || !isEnemyVisible(bot, e)) continue;
          const de = Math.hypot(e.x - f.x, e.y - f.y);
          if (de < 150) dangerPenalty += (150 - de) * 1.4;
        }
      }
      if (isGemCarrier && dangerPenalty > 60) continue;
      const score = d + dangerPenalty;
      if (score < bestScore) {
        bestScore = score;
        pickup = f;
      }
    }
  } else if (modeId === 'showdown' && powerSeals.length > 0) {
    let bestD = 340;
    for (const s of powerSeals) {
      const d = Math.hypot(s.x - bot.x, s.y - bot.y);
      if (d < bestD) {
        bestD = d;
        pickup = s;
      }
    }
  }

  // 3. Objetivo base del modo
  if (outsideSafe) {
    goalX = fogCenter.x;
    goalY = fogCenter.y;
  } else if ((isGemCarrier || wantHealRetreat) && difficulty !== 'novato') {
    // Portador con >= 4 fragmentos o bot herido: repliegue táctico tras muros para sobrevivir / regenerarse
    const safePt = findSafeRetreatPoint(bot, nearestEnemy, obstacles, map);
    goalX = safePt.x;
    goalY = safePt.y;
    if (Math.hypot(goalX - bot.x, goalY - bot.y) < 34 && (!nearestEnemy || nearestDist > 235)) {
      holdPosition = true;
    }
  } else if (pickup && (difficulty !== 'novato' || !nearestEnemy)) {
    goalX = pickup.x;
    goalY = pickup.y;
  } else if (modeId === 'balon' && ball && map.goals) {
    const enemyGoal = bot.team === 'blue' ? map.goals.red : map.goals.blue;
    const ownGoal = bot.team === 'blue' ? map.goals.blue : map.goals.red;
    const gx = enemyGoal.x + enemyGoal.w * 0.5;
    const gy = enemyGoal.y + enemyGoal.h * 0.5;
    if (bot.hasBall) {
      goalX = gx;
      goalY = gy;
      const distGoal = Math.hypot(gx - bot.x, gy - bot.y);
      if (distGoal < 360) {
        aimX = gx + (Math.random() - 0.5) * 90;
        aimY = gy;
        wantsAttack = true;
        if (bot.superCharge >= 100 && distGoal < 320) wantsSuper = true;
      }
    } else if (!ball.carrierId) {
      goalX = ball.x;
      goalY = ball.y;
    } else {
      const carrier = entities.find((e) => e.id === ball.carrierId);
      if (carrier && carrier.team !== bot.team) {
        goalX = carrier.x;
        goalY = carrier.y;
      } else {
        // Acompañar al aliado portador hacia adelante
        goalX = Math.max(120, Math.min(map.width - 120, (carrier ? carrier.x : ownGoal.x) + (bot.aiStrafeSign || 1) * 180));
        goalY = Math.max(140, Math.min(map.height - 140, (carrier ? carrier.y : map.height * 0.5) + (bot.team === 'blue' ? -130 : 130)));
      }
    }
  } else if (modeId === 'altares' && map.altars.length > 0) {
    // Preferir zonas aún sin completar (3 zonas A, B y C)
    const openAltars = map.altars.filter((a) => !a.lockedBy);
    const pool = openAltars.length > 0 ? openAltars : map.altars;
    const altar = pool[bot.altarPref % pool.length];
    goalX = altar.x;
    goalY = altar.y;
    if (Math.hypot(goalX - bot.x, goalY - bot.y) < altar.radius * 0.45 && !nearestEnemy) {
      holdPosition = true;
    }
  } else if (modeId === 'gemas') {
    if (urgentDefense && enemyCarrier) {
      // Cazar activamente al portador rival para romper la cuenta regresiva
      goalX = enemyCarrier.x;
      goalY = enemyCarrier.y;
    } else if (isCirce) {
      goalX = map.gemSpawner.x + bot.aiStrafeSign * 220;
      goalY = bot.team === 'blue' ? map.gemSpawner.y + 240 : map.gemSpawner.y - 240;
    } else if (enemiesNearCenter >= 2 && hpRatio < 0.6 && difficulty === 'experto') {
      const safePt = findSafeRetreatPoint(bot, nearestEnemy, obstacles, map);
      goalX = safePt.x;
      goalY = safePt.y;
    } else {
      goalX = map.gemSpawner.x;
      goalY = map.gemSpawner.y;
    }
  }

  // 4. Experto busca arbusto si está patrullando sin peligro
  if (
    difficulty === 'experto' &&
    !nearestEnemy &&
    !outsideSafe &&
    !pickup &&
    !isGemCarrier &&
    !urgentDefense &&
    map.bushes.length > 0
  ) {
    let bestBushD = 320;
    for (const bush of map.bushes) {
      const bx = bush.x + bush.w * 0.5;
      const by = bush.y + bush.h * 0.5;
      const d = Math.hypot(bx - bot.x, by - bot.y);
      if (d < bestBushD && !isPointInRect(bot.x, bot.y, bush)) {
        bestBushD = d;
        goalX = bx;
        goalY = by;
      }
    }
  }

  // 5. Lógica de combate diferenciada
  if (targetEnemy) {
    let leadTime = 0;
    if (difficulty === 'experto') {
      const projSpeed = bot.hero.id === 'robin_hood' ? 735 : bot.hero.id === 'scathach' ? 655 : 510;
      leadTime = Math.min(0.38, targetDist / projSpeed);
      if (isCirce) leadTime *= 0.42; // Predicción menos exacta para Circe
    } else if (isCirce && difficulty === 'normal') {
      leadTime = 0.04; // Evitar que Circe normal acierte todos los frascos
    }

    const predX = targetEnemy.x + (targetEnemy.vx || 0) * leadTime;
    const predY = targetEnemy.y + (targetEnemy.vy || 0) * leadTime;
    let errorRad = difficulty === 'novato' ? 0.34 : difficulty === 'normal' ? 0.12 : 0.035;
    if (isCirce) {
      errorRad += difficulty === 'novato' ? 0.18 : 0.14;
    }
    const baseAngle = Math.atan2(predY - bot.y, predX - bot.x);
    const jitter = (Math.random() * 2 - 1) * errorRad;
    const distJitter = isCirce ? (Math.random() * 2 - 1) * 58 : 0;
    const aimDist = Math.max(48, Math.min(heroRange, targetDist + distJitter));
    aimX = bot.x + Math.cos(baseAngle + jitter) * aimDist;
    aimY = bot.y + Math.sin(baseAngle + jitter) * aimDist;

    const isLowHp = hpRatio < (difficulty === 'experto' ? 0.44 : 0.34);

    if (wantHealRetreat && difficulty !== 'novato') {
      // Esconderse detrás de un muro y NO disparar (para no reiniciar el contador de 3s de regeneración)
      // salvo si un enemigo se acerca peligrosamente.
      const safePt = findSafeRetreatPoint(bot, nearestEnemy, obstacles, map);
      goalX = safePt.x;
      goalY = safePt.y;
      if (Math.hypot(goalX - bot.x, goalY - bot.y) < 32 && nearestDist > 210) {
        holdPosition = true;
      }
      if (nearestDist < Math.min(185, heroRange * 0.65) && bot.ammo >= 1) {
        wantsAttack = true;
        const defAng = Math.atan2(nearestEnemy.y - bot.y, nearestEnemy.x - bot.x);
        aimX = bot.x + Math.cos(defAng + jitter) * Math.min(heroRange, nearestDist);
        aimY = bot.y + Math.sin(defAng + jitter) * Math.min(heroRange, nearestDist);
      }
      if (bot.gadgetUses > 0 && bot.gadgetCooldown <= 0 && (nearestDist < 220 || hpRatio < 0.38)) {
        wantsGadget = true;
      }
    } else if (isGemCarrier && difficulty !== 'novato' && !outsideSafe) {
      // Portador valioso: mantener repliegue y solo disparar para defenderse / alejar enemigos
      const safePt = findSafeRetreatPoint(bot, nearestEnemy, obstacles, map);
      goalX = safePt.x;
      goalY = safePt.y;
      holdPosition = false;
      if (nearestDist <= heroRange * 1.0 && bot.ammo >= 1) {
        wantsAttack = true;
        // Apuntar al perseguidor más cercano para defenderse
        const defAng = Math.atan2(nearestEnemy.y - bot.y, nearestEnemy.x - bot.x);
        aimX = bot.x + Math.cos(defAng + jitter) * Math.min(heroRange, nearestDist);
        aimY = bot.y + Math.sin(defAng + jitter) * Math.min(heroRange, nearestDist);
      }
      if (bot.gadgetUses > 0 && bot.gadgetCooldown <= 0 && (nearestDist < 220 || hpRatio < 0.7)) {
        wantsGadget = true;
      }
      if (bot.superCharge >= 100 && nearestDist <= heroRange * 1.05) {
        wantsSuper = true;
      }
    } else if (isCirce && !outsideSafe) {
      // Circe: prioriza cobertura detrás de muros y mantener distancia tranquila
      const cover = findWallCoverPoint(bot, targetEnemy, obstacles, heroRange, map);
      if (cover) {
        goalX = cover.x;
        goalY = cover.y;
        const distCover = Math.hypot(cover.x - bot.x, cover.y - bot.y);
        if (distCover < 28 && targetDist > 210) {
          holdPosition = true;
        }
      } else if (targetDist < 260) {
        const away = Math.atan2(bot.y - targetEnemy.y, bot.x - targetEnemy.x);
        const pt = clampToArena(bot.x + Math.cos(away) * 200, bot.y + Math.sin(away) * 200, map);
        goalX = pt.x;
        goalY = pt.y;
      } else if (targetDist > heroRange * 0.9) {
        goalX = targetEnemy.x;
        goalY = targetEnemy.y;
      } else {
        holdPosition = true;
      }

      if (targetDist <= heroRange * 1.02 && bot.ammo >= 1) wantsAttack = true;
      if (bot.superCharge >= 100 && targetDist <= heroRange * 1.05) wantsSuper = true;
      if (difficulty !== 'novato' && bot.gadgetUses > 0 && bot.gadgetCooldown <= 0 && hpRatio < 0.6) {
        wantsGadget = true;
      }
    } else if (difficulty === 'novato') {
      if (targetDist > heroRange * 0.65) {
        goalX = targetEnemy.x;
        goalY = targetEnemy.y;
      }
      if (targetDist < heroRange * 1.1 && bot.ammo >= 1) wantsAttack = true;
      if (bot.superCharge >= 100) wantsSuper = true;
    } else {
      const idealDist = heroRange * (bot.hero.id === 'jack_destripador' || bot.hero.id === 'aquiles' ? 0.56 : 0.78);
      if (isLowHp && !outsideSafe && !urgentDefense) {
        const safePt = findSafeRetreatPoint(bot, nearestEnemy, obstacles, map);
        goalX = safePt.x;
        goalY = safePt.y;
      } else if (urgentDefense && targetEnemy === enemyCarrier && targetDist > heroRange * 0.75) {
        goalX = targetEnemy.x;
        goalY = targetEnemy.y;
      } else if (targetDist > idealDist + 55) {
        goalX = targetEnemy.x;
        goalY = targetEnemy.y;
      } else if (targetDist < idealDist - 55 && heroRange > 180) {
        const away = Math.atan2(bot.y - targetEnemy.y, bot.x - targetEnemy.x);
        const pt = clampToArena(bot.x + Math.cos(away) * 160, bot.y + Math.sin(away) * 160, map);
        goalX = pt.x;
        goalY = pt.y;
      } else {
        const perp = baseAngle + Math.PI * 0.5 * bot.aiStrafeSign;
        const pt = clampToArena(bot.x + Math.cos(perp) * 110, bot.y + Math.sin(perp) * 110, map);
        goalX = pt.x;
        goalY = pt.y;
      }

      if (targetDist <= heroRange * 1.04 && bot.ammo >= 1) wantsAttack = true;
      if (bot.superCharge >= 100 && targetDist <= heroRange * 1.2) wantsSuper = true;
      if (difficulty === 'experto' && bot.gadgetUses > 0 && bot.gadgetCooldown <= 0) {
        if (isLowHp || urgentDefense || (targetDist < heroRange * 0.9 && hpRatio < 0.72)) {
          wantsGadget = true;
        }
      }
    }
  } else if (targetBox) {
    const bx = targetBox.x + targetBox.w * 0.5;
    const by = targetBox.y + targetBox.h * 0.5;
    const bd = Math.hypot(bx - bot.x, by - bot.y);
    aimX = bx;
    aimY = by;
    if (bd > heroRange * 0.75) {
      goalX = bx;
      goalY = by;
    } else {
      holdPosition = true;
    }
    if (bd <= heroRange * 0.98 && bot.ammo >= 1.1) {
      wantsAttack = true;
    }
  }

  let moveX = 0;
  let moveY = 0;
  if (!holdPosition) {
    const dx = goalX - bot.x;
    const dy = goalY - bot.y;
    const d = Math.hypot(dx, dy);
    if (d > 22) {
      moveX = dx / d;
      moveY = dy / d;

      // Evasión lateral mejorada: prueba ambos lados para no oscilar en esquinas
      const probeDist = 42;
      const probeX = bot.x + moveX * probeDist;
      const probeY = bot.y + moveY * probeDist;
      const isBlocked = (px, py) => {
        for (let i = 0; i < obstacles.length; i++) {
          const obs = obstacles[i];
          if (isPointInRect(px, py, { x: obs.x - 10, y: obs.y - 10, w: obs.w + 20, h: obs.h + 20 })) {
            return true;
          }
        }
        return false;
      };

      if (isBlocked(probeX, probeY)) {
        const lx = -moveY;
        const ly = moveX;
        const rx = moveY;
        const ry = -moveX;
        const leftOpen = !isBlocked(bot.x + lx * probeDist, bot.y + ly * probeDist);
        const rightOpen = !isBlocked(bot.x + rx * probeDist, bot.y + ry * probeDist);
        if (leftOpen && !rightOpen) {
          moveX = lx;
          moveY = ly;
        } else if (rightOpen && !leftOpen) {
          moveX = rx;
          moveY = ry;
        } else {
          moveX = lx * bot.aiStrafeSign;
          moveY = ly * bot.aiStrafeSign;
        }
      }

      // Garantizar magnitud <= 1 (misma velocidad máxima exacta que el jugador)
      const len = Math.hypot(moveX, moveY);
      if (len > 1) {
        moveX /= len;
        moveY /= len;
      }
    }
  }

  return {
    moveX,
    moveY,
    aimX,
    aimY,
    aimAngle: Math.atan2(aimY - bot.y, aimX - bot.x),
    wantsAttack,
    wantsSuper,
    wantsGadget: GADGETS_ENABLED && (bot.gadgetUnlocked ?? (bot.level || 1) >= GADGET_UNLOCK_LEVEL) ? wantsGadget : false,
  };
}
