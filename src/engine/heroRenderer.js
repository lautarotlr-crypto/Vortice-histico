// Renderizador híbrido cartoon/cel-shaded:
// Dibuja cuerpo, capa/bufanda, piernas, brazos y armas con código + animación procedural,
// montando encima la cabeza PNG cargada desde assets/heroes/ (o respaldo de color si falta).

import { getActiveSkin } from '../data/heroes.js';

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function drawHero(ctx, entity, assetLoader, time, options = {}) {
  const { hero, skinId, x, y, aimAngle, speedRatio, walkPhase, attackTimer, attackDuration } = entity;
  const skin = getActiveSkin(hero, skinId);
  const b = skin.body;
  const isPlayer = Boolean(options.isPlayer);
  const isAlly = Boolean(options.isAlly);
  const isMoving = speedRatio > 0.08;
  const facingLeft = Math.cos(aimAngle) < -0.08;
  const attackProgress = attackTimer > 0 ? 1 - attackTimer / attackDuration : 0;
  const isPolymorphed = (entity.polymorphTimer || 0) > 0;
  const isHiddenLook = Boolean(entity.inBush || (entity.invisibleTimer || 0) > 0);

  // Squash & stretch procedural + balanceo
  const bob = isMoving
    ? Math.abs(Math.sin(walkPhase)) * 5.2
    : Math.sin(time * 3.1 + (entity.seed || 0)) * 1.6;
  const bodySway = isMoving ? Math.sin(walkPhase) * 0.09 : Math.sin(time * 2.2 + (entity.seed || 0)) * 0.025;
  const leanX = Math.cos(entity.moveAngle || 0) * speedRatio * 4.5;
  const attackPulse = attackTimer > 0 ? Math.sin(attackProgress * Math.PI) : 0;

  const scaleX = (entity.squashX || 1) + attackPulse * 0.08;
  const scaleY = (entity.squashY || 1) - attackPulse * 0.06;

  // Escala general del personaje en arena
  const u = (hero.radius / 23) * (options.scale || 1);

  ctx.save();
  ctx.translate(x, y);
  if (isHiddenLook) {
    ctx.globalAlpha = entity.invisibleTimer > 0 ? 0.38 : 0.56;
  }

  // 1. Aro de equipo en el suelo
  if (!options.hideRing) {
    ctx.save();
    const ringColor = isPlayer
      ? (b.style === 'shadow_knight' ? 'rgba(239,68,68,0.85)' : 'rgba(250,204,21,0.85)')
      : isAlly
        ? 'rgba(56,189,248,0.68)'
        : 'rgba(244,63,94,0.72)';
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = isPlayer ? 3.2 : 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 14 * u, 28 * u, 13 * u, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (isPlayer) {
      ctx.fillStyle = ringColor;
      const ix = Math.cos(aimAngle) * 34 * u;
      const iy = 14 * u + Math.sin(aimAngle) * 16 * u;
      ctx.beginPath();
      ctx.arc(ix, iy, 4.2 * u, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Aura de buff (velocidad)
  if ((entity.speedBoostTimer || 0) > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 14 * u, (32 + Math.sin(time * 12) * 3) * u, 15 * u, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Aura verde sutil cuando está regenerando vida fuera de combate
  if (entity.isRegenerating) {
    ctx.save();
    const rp = 0.5 + 0.5 * Math.sin(time * 6.5);
    ctx.fillStyle = `rgba(74, 222, 128, ${0.14 + rp * 0.1})`;
    ctx.beginPath();
    ctx.ellipse(0, 14 * u, (30 + rp * 6) * u, (14 + rp * 2.5) * u, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(74, 222, 128, ${0.5 + rp * 0.35})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 14 * u, (30 + rp * 5) * u, (14 + rp * 2) * u, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 2. Sombra de contacto en el suelo (más amplia si está montado en caballo)
  const isMounted = Boolean(hero.mounted);
  ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
  ctx.beginPath();
  ctx.ellipse(
    0,
    isMounted ? 20 * u : 15 * u,
    (isMounted ? 31 : 20 - bob * 0.5) * u,
    (isMounted ? 11.5 : 8.5 - bob * 0.18) * u,
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();

  // Aplicar squash & stretch desde los pies
  ctx.save();
  ctx.translate(0, 14 * u);
  ctx.scale(scaleX, scaleY);
  ctx.translate(0, -14 * u);

  // 3. Piernas / botas animadas O caballo de guerra animado (Bucéfalo para Alejandro Magno)
  if (isMounted) {
    drawAnimatedWarhorse(ctx, b, walkPhase, isMoving, facingLeft, time, u);
  } else {
    drawLegs(ctx, b, walkPhase, isMoving, u, bob * 0.35);
  }

  // 5. Grupo de torso + capa + cabeza
  const riderLift = isMounted ? 13 * u : 0;
  ctx.save();
  ctx.translate(leanX * 0.5, -bob - riderLift);
  ctx.rotate(bodySway + leanX * 0.015);

  // Capa / bufanda / cintas traseras (ondean con velocidad y tiempo)
  drawCapeOrBackGear(ctx, hero, b, facingLeft, time, walkPhase, speedRatio, u);

  // Torso y hombreras estilizadas según héroe/skin
  drawTorso(ctx, b, u);

  // Brazo trasero (escudo/arco/arma secundaria)
  drawArmsAndWeapon(ctx, hero, b, aimAngle, facingLeft, attackTimer > 0, attackProgress, time, u);

  // 6. Cabeza PNG (o respaldo / transformación si está polimorfeado por Circe)
  if (isPolymorphed) {
    ctx.save();
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#6b21a8';
    ctx.lineWidth = 3 * u;
    ctx.beginPath();
    ctx.arc(0, -18 * u, 16 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d946ef';
    ctx.font = `900 ${Math.round(14 * u)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, -17 * u);
    ctx.restore();
  } else {
    drawHead(ctx, hero, skin, assetLoader, facingLeft, time, bob, u, options.forceFallback);
  }

  ctx.restore(); // fin torso+cabeza
  ctx.restore(); // fin squash&stretch

  // Escudo de Rey Arturo (Muro de Luz) o invulnerabilidad de reaparición
  if ((entity.invulnTimer || 0) > 0) {
    ctx.save();
    ctx.strokeStyle = `rgba(56, 189, 248, ${0.55 + Math.sin(time * 18) * 0.35})`;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -16 * u, 39 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  if ((entity.shieldHp || 0) > 0 && (entity.shieldTimer || 0) > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.9)';
    ctx.fillStyle = 'rgba(254, 240, 138, 0.16)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, -16 * u, 36 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Halo distintivo para portador valioso de Fragmentos (>= 4)
  if ((entity.fragments || 0) >= 4) {
    ctx.save();
    ctx.strokeStyle = `rgba(192, 132, 252, ${0.65 + Math.sin(time * 8) * 0.3})`;
    ctx.lineWidth = 3.4;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.ellipse(0, 14 * u, 36 * u, 17 * u, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Pequeños indicadores de veneno / quemadura
  if ((entity.poisonTimer || 0) > 0 || (entity.burnTimer || 0) > 0) {
    ctx.save();
    ctx.fillStyle = (entity.burnTimer || 0) > 0 ? '#fb923c' : '#84cc16';
    const px = Math.sin(time * 9) * 14 * u;
    ctx.beginPath();
    ctx.arc(px, -36 * u, 3.6 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Cruces verdes flotantes discretas durante regeneración pasiva
  if (entity.isRegenerating) {
    ctx.save();
    ctx.fillStyle = '#4ade80';
    ctx.strokeStyle = '#052e16';
    ctx.lineWidth = 1.6;
    for (let k = 0; k < 2; k++) {
      const phase = ((time * 1.4 + k * 0.5) % 1);
      const ox = (k === 0 ? -18 : 18) * u + Math.sin(time * 4 + k * 2) * 4 * u;
      const oy = (-6 - phase * 42) * u;
      ctx.globalAlpha = 1 - phase;
      ctx.fillRect(ox - 1.8 * u, oy - 5 * u, 3.6 * u, 10 * u);
      ctx.fillRect(ox - 5 * u, oy - 1.8 * u, 10 * u, 3.6 * u);
    }
    ctx.restore();
  }

  // Flash de daño
  if ((entity.hitFlashTimer || 0) > 0) {
    ctx.save();
    ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.65, entity.hitFlashTimer * 5)})`;
    ctx.beginPath();
    ctx.arc(0, -16 * u, 28 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Indicadores de nuevos estados (reducción de daño Juana, anti-cura Cú Chulainn, esquiva, encanto, debuff)
  if ((entity.damageReduceTimer || 0) > 0) {
    ctx.save();
    ctx.strokeStyle = `rgba(254, 240, 138, ${0.45 + Math.sin(time * 8) * 0.25})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 14 * u, 33 * u, 15 * u, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if ((entity.dodgeTimer || 0) > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = 2.8;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(0, -14 * u, 34 * u, time * 5, time * 5 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
  if ((entity.antiHealTimer || 0) > 0) {
    ctx.save();
    ctx.fillStyle = '#ef4444';
    ctx.font = `900 ${Math.round(13 * u)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('✖', 22 * u, -34 * u);
    ctx.restore();
  }
  if ((entity.charmTimer || 0) > 0) {
    ctx.save();
    ctx.fillStyle = '#f472b6';
    ctx.font = `900 ${Math.round(14 * u)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('♥', Math.sin(time * 8) * 14 * u, -62 * u);
    ctx.restore();
  }
  if ((entity.weakenTimer || 0) > 0) {
    ctx.save();
    ctx.fillStyle = '#2dd4bf';
    ctx.font = `900 ${Math.round(12 * u)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('↓', -22 * u, -34 * u);
    ctx.restore();
  }
  if (entity.hasBall) {
    ctx.save();
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.7 + Math.sin(time * 10) * 0.25})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 14 * u, 35 * u, 16 * u, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Indicador de aturdimiento
  if ((entity.stunTimer || 0) > 0) {
    ctx.save();
    for (let k = 0; k < 3; k++) {
      const a = time * 6 + k * (Math.PI * 2 / 3);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 18 * u, -68 * u + Math.sin(a) * 6 * u, 4 * u, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.globalAlpha = 1;

  // 7. Etiqueta de nombre / vida / munición / fragmentos / sellos de poder
  if (!options.hideHud) {
    drawOverheadUI(ctx, entity, hero, skin, isPlayer, isAlly, u);
  }

  ctx.restore();
}

function drawAnimatedWarhorse(ctx, b, walkPhase, isMoving, facingLeft, time, u) {
  // Caballo de guerra Bucéfalo animado proceduralmente (galope, cuello, crin, cola y armadura)
  const dir = facingLeft ? -1 : 1;
  const gallop = isMoving ? Math.sin(walkPhase) : Math.sin(time * 2.5) * 0.14;
  const gallopCos = isMoving ? Math.cos(walkPhase) : Math.cos(time * 2.5) * 0.14;
  const bodyBob = isMoving ? Math.abs(Math.sin(walkPhase)) * 4.2 * u : Math.sin(time * 2.8) * 1.1 * u;
  const tailSwing = Math.sin(time * (isMoving ? 14 : 4.2)) * (isMoving ? 7 : 3) * u;
  const bodyCol = b.horseBody || '#3b2416';
  const shadeCol = b.horseShade || '#24140b';
  const maneCol = b.horseMane || '#0f0a07';
  const armorCol = b.horseArmor || '#d97706';

  ctx.save();
  ctx.scale(dir, 1);
  ctx.translate(0, -bodyBob);
  ctx.lineWidth = 2.4 * u;
  ctx.strokeStyle = b.outline || '#0f172a';

  // Helper para patas articuladas simples (galope)
  const drawHorseLeg = (ox, phaseSwing, lift, isBack = false) => {
    ctx.save();
    ctx.translate(ox, 2 * u);
    ctx.rotate(phaseSwing * (isMoving ? 0.58 : 0.08));
    ctx.fillStyle = isBack ? shadeCol : bodyCol;
    roundRect(ctx, -3.4 * u, 0, 6.8 * u, (16.5 - lift * 3.5) * u, 3 * u);
    ctx.fill();
    ctx.stroke();
    // Casco reforzado
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-3.2 * u, (14 - lift * 3.5) * u, 6.4 * u, 3.6 * u);
    ctx.restore();
  };

  // Patas traseras (fondo)
  drawHorseLeg(-18 * u, -gallop, Math.max(0, gallopCos), true);
  drawHorseLeg(14 * u, gallopCos, Math.max(0, -gallop), true);

  // Cola ondeante
  ctx.fillStyle = maneCol;
  ctx.beginPath();
  ctx.moveTo(-24 * u, -4 * u);
  ctx.quadraticCurveTo(-36 * u, -2 * u + tailSwing * 0.5, -39 * u, 11 * u + tailSwing);
  ctx.lineTo(-32 * u, 12 * u + tailSwing * 0.7);
  ctx.quadraticCurveTo(-29 * u, 2 * u, -21 * u, 1 * u);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cuerpo del corcel
  ctx.fillStyle = bodyCol;
  ctx.beginPath();
  ctx.ellipse(-2 * u, -2 * u, 24 * u, 11.5 * u, -0.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Manta/silla de guerra real
  ctx.fillStyle = b.cape || '#dc2626';
  roundRect(ctx, -15 * u, -12 * u, 24 * u, 13 * u, 5 * u);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = b.accent || '#facc15';
  ctx.fillRect(-13 * u, -2.5 * u, 20 * u, 2.8 * u);

  // Pechera dorada de bronce
  ctx.fillStyle = armorCol;
  ctx.beginPath();
  ctx.ellipse(18 * u, -3 * u, 6.5 * u, 8.2 * u, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Patas delanteras (frente)
  drawHorseLeg(-12 * u, gallopCos, Math.max(0, -gallop), false);
  drawHorseLeg(19 * u, -gallop, Math.max(0, gallopCos), false);

  // Cuello y cabeza erguidos (ligero cabeceo al galopar)
  ctx.save();
  ctx.translate(18 * u, -7 * u);
  ctx.rotate((isMoving ? Math.sin(walkPhase) * 0.12 : Math.sin(time * 2.5) * 0.04) - 0.1);

  // Crin
  ctx.fillStyle = maneCol;
  ctx.beginPath();
  ctx.moveTo(-4 * u, -16 * u);
  ctx.quadraticCurveTo(-11 * u, -8 * u, -8 * u, 3 * u);
  ctx.lineTo(-1 * u, -2 * u);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cuello
  ctx.fillStyle = bodyCol;
  ctx.beginPath();
  ctx.moveTo(-5 * u, 2 * u);
  ctx.lineTo(-1 * u, -16 * u);
  ctx.lineTo(9 * u, -13 * u);
  ctx.lineTo(7 * u, 5 * u);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cabeza y hocico
  ctx.fillStyle = bodyCol;
  ctx.beginPath();
  ctx.moveTo(0, -17 * u);
  ctx.lineTo(14 * u, -11 * u);
  ctx.lineTo(17 * u, -4 * u);
  ctx.lineTo(10 * u, -2 * u);
  ctx.lineTo(1 * u, -9 * u);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Oreja
  ctx.beginPath();
  ctx.moveTo(0, -17 * u);
  ctx.lineTo(-2 * u, -23 * u);
  ctx.lineTo(4 * u, -17 * u);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Testera / brida dorada
  ctx.fillStyle = armorCol;
  ctx.fillRect(6 * u, -15 * u, 5 * u, 8 * u);
  ctx.strokeRect(6 * u, -15 * u, 5 * u, 8 * u);
  // Ojo brillante
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(8 * u, -11.5 * u, 1.5 * u, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  ctx.restore();
}

function drawLegs(ctx, b, walkPhase, isMoving, u, lift) {
  const stride = isMoving ? Math.sin(walkPhase) * 6.5 * u : 0;
  const leftLift = isMoving ? Math.max(0, Math.cos(walkPhase)) * 4.5 * u : 0;
  const rightLift = isMoving ? Math.max(0, -Math.cos(walkPhase)) * 4.5 * u : 0;

  ctx.lineWidth = 2.6 * u;
  ctx.strokeStyle = b.outline;

  // Pierna izquierda
  ctx.fillStyle = b.boots;
  roundRect(ctx, -10.5 * u + stride * 0.45, (3 - lift - leftLift) * u, 8.5 * u, 11.5 * u, 4 * u);
  ctx.fill();
  ctx.stroke();

  // Pierna derecha
  roundRect(ctx, 2 * u - stride * 0.45, (3 - lift - rightLift) * u, 8.5 * u, 11.5 * u, 4 * u);
  ctx.fill();
  ctx.stroke();

  // Detalle metálico en grebas para Rey Arturo / Aquiles / Rey de las Sombras
  if (b.style === 'knight' || b.style === 'rider' || b.style === 'shadow_knight') {
    ctx.fillStyle = b.accent;
    ctx.fillRect(-9.2 * u + stride * 0.45, (6 - lift - leftLift) * u, 6 * u, 2.2 * u);
    ctx.fillRect(3.2 * u - stride * 0.45, (6 - lift - rightLift) * u, 6 * u, 2.2 * u);
  }
}

function drawCapeOrBackGear(ctx, hero, b, facingLeft, time, walkPhase, speedRatio, u) {
  const dir = facingLeft ? 1 : -1;
  const flutter = Math.sin(time * (6 + speedRatio * 10) + walkPhase * 0.5) * (2.5 + speedRatio * 4.5) * u;

  ctx.save();
  ctx.lineWidth = 2.4 * u;
  ctx.strokeStyle = b.outline;

  if (b.style === 'archer') {
    // Carcaj con flechas a la espalda
    ctx.save();
    ctx.translate(dir * 8 * u, -10 * u);
    ctx.rotate(dir * 0.38);
    ctx.fillStyle = '#5c2d12';
    roundRect(ctx, -4.5 * u, -11 * u, 9 * u, 18 * u, 3 * u);
    ctx.fill();
    ctx.stroke();
    // Plumas de flechas
    ctx.fillStyle = b.accent;
    ctx.fillRect(-3.5 * u, -15 * u, 2.2 * u, 5 * u);
    ctx.fillRect(0.8 * u, -16 * u, 2.2 * u, 6 * u);
    ctx.restore();
  }

  // Portales dorados flotantes detrás de Gilgamesh
  if (b.style === 'king_gold') {
    for (let k = -1; k <= 1; k += 2) {
      const px = k * 21 * u;
      const py = -17 * u + Math.sin(time * 4 + k) * 3 * u;
      ctx.save();
      ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.2 * u;
      ctx.beginPath();
      ctx.ellipse(px, py, 6.5 * u, 12 * u, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.ellipse(px, py, 2.5 * u, 6.5 * u, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Astrolabio flotante de Nostradamus
  if (b.style === 'astrologer') {
    ctx.save();
    ctx.translate(dir * 20 * u, -24 * u + Math.sin(time * 3.4) * 3 * u);
    ctx.rotate(time * 1.6);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.9 * u;
    ctx.beginPath();
    ctx.arc(0, 0, 7 * u, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, 7 * u, 3 * u, 0.6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, 0, 2.4 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Capa / bufanda / pieles
  ctx.fillStyle = b.cape;
  ctx.beginPath();
  if (b.style === 'assassin' || b.style === 'dancer_spy') {
    // Bufanda larga gris ondeante de Jack
    ctx.moveTo(dir * 2 * u, -18 * u);
    ctx.quadraticCurveTo(dir * 18 * u, -12 * u + flutter * 0.5, dir * (26 + speedRatio * 10) * u, -2 * u + flutter);
    ctx.lineTo(dir * (22 + speedRatio * 9) * u, 4 * u + flutter);
    ctx.quadraticCurveTo(dir * 12 * u, -6 * u + flutter * 0.3, dir * 1 * u, -11 * u);
  } else if (b.style === 'rider') {
    // Pañuelo rojo ondeante al cuello de Aquiles
    ctx.moveTo(dir * 3 * u, -19 * u);
    ctx.quadraticCurveTo(dir * 16 * u, -15 * u + flutter * 0.6, dir * (23 + speedRatio * 9) * u, -9 * u + flutter);
    ctx.lineTo(dir * (19 + speedRatio * 7) * u, -3 * u + flutter * 0.8);
    ctx.quadraticCurveTo(dir * 10 * u, -11 * u, dir * 2 * u, -14 * u);
  } else if (b.style === 'shadow_knight') {
    // Capa rasgada del Rey de las Sombras
    ctx.moveTo(-13 * u, -18 * u);
    ctx.lineTo(13 * u, -18 * u);
    ctx.lineTo(18 * u + flutter * 0.6, 8 * u);
    ctx.lineTo(8 * u + flutter * 0.3, 4 * u);
    ctx.lineTo(2 * u, 11 * u);
    ctx.lineTo(-6 * u - flutter * 0.2, 5 * u);
    ctx.lineTo(-17 * u + flutter * 0.5, 9 * u);
  } else if (b.style === 'lancer') {
    // Dos cintas largas de Scáthach
    ctx.moveTo(-8 * u, -16 * u);
    ctx.quadraticCurveTo(-15 * u + flutter * 0.4, -2 * u, -13 * u + flutter, 10 * u);
    ctx.lineTo(-7 * u + flutter, 9 * u);
    ctx.lineTo(-2 * u, -14 * u);
    ctx.moveTo(6 * u, -16 * u);
    ctx.quadraticCurveTo(13 * u + flutter * 0.4, -1 * u, 12 * u + flutter, 11 * u);
    ctx.lineTo(6 * u + flutter, 9 * u);
    ctx.lineTo(2 * u, -14 * u);
  } else {
    // Capa corta clásica (Rey Arturo, Robin, Circe, Atila)
    ctx.moveTo(-12 * u, -18 * u);
    ctx.lineTo(12 * u, -18 * u);
    ctx.quadraticCurveTo(15 * u + flutter * 0.5, -2 * u, 14 * u + flutter, 7 * u);
    ctx.quadraticCurveTo(0, 11 * u, -14 * u + flutter * 0.7, 7 * u);
    ctx.quadraticCurveTo(-15 * u + flutter * 0.3, -2 * u, -12 * u, -18 * u);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Grietas rojas en la capa del Rey de las Sombras
  if (b.style === 'shadow_knight' && b.cracks) {
    ctx.strokeStyle = b.cracks;
    ctx.lineWidth = 1.6 * u;
    ctx.beginPath();
    ctx.moveTo(-5 * u, -10 * u);
    ctx.lineTo(-2 * u, -2 * u);
    ctx.lineTo(-7 * u, 3 * u);
    ctx.moveTo(6 * u, -9 * u);
    ctx.lineTo(9 * u, 2 * u);
    ctx.stroke();
  }

  ctx.restore();
}

function drawTorso(ctx, b, u) {
  const tw = 27 * b.bodyWidth * u;
  const th = 22 * b.bodyHeight * u;
  const tx = -tw * 0.5;
  const ty = -18 * u;

  ctx.lineWidth = 2.6 * u;
  ctx.strokeStyle = b.outline;

  // Cuerpo base
  ctx.fillStyle = b.primary;
  roundRect(ctx, tx, ty, tw, th, 8 * u);
  ctx.fill();
  ctx.stroke();

  // Detalles distintivos por estilo
  if (b.style === 'knight' || b.style === 'shadow_knight') {
    // Tabardo / túnica central
    ctx.fillStyle = b.secondary;
    roundRect(ctx, -6.5 * u, ty + 3 * u, 13 * u, th - 1 * u, 3 * u);
    ctx.fill();
    ctx.stroke();

    // Ribete dorado o grietas rojas
    if (b.style === 'knight') {
      ctx.fillStyle = b.accent;
      ctx.fillRect(-1.5 * u, ty + 4 * u, 3 * u, th - 3 * u);
      ctx.fillRect(tx + 2 * u, ty + th - 6 * u, tw - 4 * u, 3 * u);
    } else {
      ctx.strokeStyle = b.cracks;
      ctx.lineWidth = 1.8 * u;
      ctx.beginPath();
      ctx.moveTo(-4 * u, ty + 5 * u);
      ctx.lineTo(0, ty + 11 * u);
      ctx.lineTo(4 * u, ty + 7 * u);
      ctx.moveTo(0, ty + 11 * u);
      ctx.lineTo(-1 * u, ty + 19 * u);
      ctx.stroke();
    }
    drawPauldrons(ctx, b, tw, ty, u);
  } else if (b.style === 'archer') {
    // Chaleco/correa cruzada de Robin Hood
    ctx.strokeStyle = b.outline;
    ctx.fillStyle = b.secondary;
    ctx.beginPath();
    ctx.moveTo(tx, ty + 2 * u);
    ctx.lineTo(tx + tw, ty + 2 * u);
    ctx.lineTo(tx + tw - 2 * u, ty + 8 * u);
    ctx.lineTo(tx + 2 * u, ty + 8 * u);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Correa diagonal de cuero
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2.6 * u;
    ctx.beginPath();
    ctx.moveTo(tx + 4 * u, ty + 1 * u);
    ctx.lineTo(tx + tw - 4 * u, ty + th - 2 * u);
    ctx.stroke();

    // Cinturón
    ctx.fillStyle = '#451a03';
    ctx.strokeStyle = b.outline;
    ctx.lineWidth = 2 * u;
    ctx.fillRect(tx + 1 * u, ty + th - 7 * u, tw - 2 * u, 4.5 * u);
    ctx.strokeRect(tx + 1 * u, ty + th - 7 * u, tw - 2 * u, 4.5 * u);
  } else if (b.style === 'lancer') {
    // Detalles magenta y plateado de Scáthach
    ctx.fillStyle = b.secondary;
    ctx.beginPath();
    ctx.moveTo(tx + 4 * u, ty + 2 * u);
    ctx.lineTo(tx + tw - 4 * u, ty + 2 * u);
    ctx.lineTo(0, ty + 13 * u);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Líneas plateadas
    ctx.strokeStyle = b.accent;
    ctx.lineWidth = 1.8 * u;
    ctx.beginPath();
    ctx.moveTo(-6 * u, ty + 14 * u);
    ctx.lineTo(6 * u, ty + 14 * u);
    ctx.moveTo(0, ty + 12 * u);
    ctx.lineTo(0, ty + th - 2 * u);
    ctx.stroke();
  } else if (b.style === 'rider') {
    // Coraza DORADA y tela BLANCA/MARFIL de Aquiles con toque rojo sutil en pañuelo
    ctx.fillStyle = b.secondary; // marfil/blanco
    ctx.fillRect(tx + 2 * u, ty + th - 7 * u, tw - 4 * u, 5.5 * u);
    ctx.strokeRect(tx + 2 * u, ty + th - 7 * u, tw - 4 * u, 5.5 * u);

    // Franja vertical marfil central
    ctx.fillStyle = b.secondary;
    roundRect(ctx, -5.5 * u, ty + 3 * u, 11 * u, th - 3 * u, 2.5 * u);
    ctx.fill();
    ctx.stroke();

    // Pectoral dorado brillante
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.ellipse(0, ty + 8 * u, 8.5 * u, 4.5 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cuello/pañuelo rojo sutil
    ctx.fillStyle = b.accent;
    roundRect(ctx, -10 * u, ty - 2 * u, 20 * u, 6.2 * u, 3 * u);
    ctx.fill();
    ctx.stroke();
    drawPauldrons(ctx, b, tw, ty, u);
  } else if (b.style === 'mage') {
    // Túnica lavanda con bordes dorados y frascos luminosos en cinturón (Circe)
    ctx.fillStyle = b.secondary;
    ctx.beginPath();
    ctx.moveTo(-7 * u, ty + 2 * u);
    ctx.lineTo(7 * u, ty + 2 * u);
    ctx.lineTo(10 * u, ty + th);
    ctx.lineTo(-10 * u, ty + th);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cinturón dorado
    ctx.fillStyle = b.accent;
    ctx.fillRect(tx + 1 * u, ty + th - 7 * u, tw - 2 * u, 4 * u);
    ctx.strokeRect(tx + 1 * u, ty + th - 7 * u, tw - 2 * u, 4 * u);

    // 2 pequeños frascos brillantes
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(-6 * u, ty + th - 4 * u, 3.2 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e879f9';
    ctx.beginPath();
    ctx.arc(6 * u, ty + th - 4 * u, 3.2 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (b.style === 'assassin') {
    // Abrigo corto victoriano con cuello alto y botones (Jack)
    ctx.fillStyle = b.secondary;
    ctx.beginPath();
    ctx.moveTo(-6 * u, ty + 2 * u);
    ctx.lineTo(6 * u, ty + 2 * u);
    ctx.lineTo(0, ty + 14 * u);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bufanda frontal gris
    ctx.fillStyle = b.accent;
    roundRect(ctx, -10.5 * u, ty - 2 * u, 21 * u, 6.5 * u, 3 * u);
    ctx.fill();
    ctx.stroke();
  } else if (b.style === 'berserker') {
    // Vestimenta nómada oscura con pieles en hombros y cinturón dorado (Atila)
    ctx.fillStyle = b.accent;
    ctx.fillRect(tx + 1 * u, ty + th - 6.5 * u, tw - 2 * u, 4.5 * u);
    ctx.strokeRect(tx + 1 * u, ty + th - 6.5 * u, tw - 2 * u, 4.5 * u);

    // Bandas doradas cruzadas
    ctx.strokeStyle = b.accent;
    ctx.lineWidth = 2.6 * u;
    ctx.beginPath();
    ctx.moveTo(tx + 4 * u, ty + 2 * u);
    ctx.lineTo(tx + tw - 4 * u, ty + th - 6 * u);
    ctx.moveTo(tx + tw - 4 * u, ty + 2 * u);
    ctx.lineTo(tx + 4 * u, ty + th - 6 * u);
    ctx.stroke();

    // Pieles en los hombros
    ctx.fillStyle = b.secondary;
    ctx.strokeStyle = b.outline;
    ctx.lineWidth = 2.3 * u;
    ctx.beginPath();
    ctx.ellipse(tx + 1 * u, ty + 3 * u, 8.5 * u, 6.2 * u, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(tx + tw - 1 * u, ty + 3 * u, 8.5 * u, 6.2 * u, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (b.style === 'paladin') {
    // Falda de combate púrpura + emblema dorado (Juana de Arco)
    ctx.fillStyle = b.secondary;
    roundRect(ctx, tx + 2 * u, ty + th - 9 * u, tw - 4 * u, 9 * u, 3 * u);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = b.accent;
    ctx.fillRect(-2 * u, ty + 3 * u, 4 * u, th - 6 * u);
    ctx.fillRect(-7 * u, ty + 7 * u, 14 * u, 3.5 * u);
    drawPauldrons(ctx, b, tw, ty, u);
  } else if (b.style === 'king_gold') {
    // Armadura dorada con paños rojos/azules (Gilgamesh)
    ctx.fillStyle = b.secondary;
    roundRect(ctx, -7 * u, ty + 9 * u, 14 * u, th - 7 * u, 3 * u);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = b.accent;
    ctx.fillRect(-3 * u, ty + 9 * u, 6 * u, th - 8 * u);
    drawPauldrons(ctx, b, tw, ty, u);
  } else if (b.style === 'celt_lancer') {
    // Traje celta azul con detalles plateados y runas carmesí (Cú Chulainn)
    ctx.strokeStyle = b.secondary;
    ctx.lineWidth = 2.4 * u;
    ctx.beginPath();
    ctx.moveTo(tx + 5 * u, ty + 3 * u);
    ctx.lineTo(0, ty + 14 * u);
    ctx.lineTo(tx + tw - 5 * u, ty + 3 * u);
    ctx.stroke();
    ctx.fillStyle = b.accent;
    ctx.fillRect(tx + 2 * u, ty + th - 6 * u, tw - 4 * u, 3.5 * u);
    drawPauldrons(ctx, b, tw, ty, u);
  } else if (b.style === 'mounted_general') {
    // Coraza bronce/dorada y cinturón grueso (Alejandro Magno)
    ctx.fillStyle = b.accent;
    ctx.fillRect(tx + 2 * u, ty + th - 6 * u, tw - 4 * u, 4.5 * u);
    ctx.strokeRect(tx + 2 * u, ty + th - 6 * u, tw - 4 * u, 4.5 * u);
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(0, ty + 8 * u, 4.8 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawPauldrons(ctx, b, tw, ty, u);
  } else if (b.style === 'astrologer') {
    // Abrigo azul noche con constelaciones doradas (Nostradamus)
    ctx.fillStyle = b.secondary;
    ctx.fillRect(-5 * u, ty + 2 * u, 10 * u, th - 2 * u);
    ctx.strokeRect(-5 * u, ty + 2 * u, 10 * u, th - 2 * u);
    ctx.fillStyle = b.accent;
    for (const [sx, sy] of [[-8, 6], [8, 8], [-6, 15], [7, 16], [0, 10]]) {
      ctx.beginPath();
      ctx.arc(sx * u, ty + sy * u, 1.5 * u, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (b.style === 'dancer_spy') {
    // Atuendo turquesa y dorado (Mata Hari)
    ctx.fillStyle = b.accent;
    ctx.beginPath();
    ctx.moveTo(-8 * u, ty + 2 * u);
    ctx.lineTo(8 * u, ty + 2 * u);
    ctx.lineTo(0, ty + 11 * u);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = b.accent;
    ctx.fillRect(tx + 2 * u, ty + th - 6 * u, tw - 4 * u, 3.6 * u);
  } else if (b.style === 'brawler_nord') {
    // Torso robusto con cinturón de hierro y pieles en un hombro (Beowulf)
    ctx.fillStyle = b.secondary;
    ctx.fillRect(tx + 1 * u, ty + th - 8 * u, tw - 2 * u, 8 * u);
    ctx.strokeRect(tx + 1 * u, ty + th - 8 * u, tw - 2 * u, 8 * u);
    ctx.fillStyle = b.accent;
    ctx.fillRect(tx + 1 * u, ty + th - 9 * u, tw - 2 * u, 3.8 * u);
    ctx.strokeRect(tx + 1 * u, ty + th - 9 * u, tw - 2 * u, 3.8 * u);
    // Piel nórdica sobre hombro izquierdo
    ctx.fillStyle = b.cape;
    ctx.beginPath();
    ctx.ellipse(tx + 3 * u, ty + 3 * u, 9.5 * u, 6.2 * u, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (b.style === 'samurai') {
    // Kimono azul/rojo con faja blanca (Miyamoto Musashi)
    ctx.fillStyle = b.secondary;
    roundRect(ctx, -6 * u, ty + 3 * u, 12 * u, th - 3 * u, 3 * u);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = b.accent;
    ctx.fillRect(tx + 1 * u, ty + th - 8 * u, tw - 2 * u, 4.5 * u);
    ctx.strokeRect(tx + 1 * u, ty + th - 8 * u, tw - 2 * u, 4.5 * u);
  } else if (b.style === 'huntress') {
    // Vestido corto esmeralda y dorado (Atalanta)
    ctx.fillStyle = b.secondary;
    ctx.fillRect(tx + 2 * u, ty + th - 6 * u, tw - 4 * u, 4.5 * u);
    ctx.fillStyle = b.accent;
    ctx.beginPath();
    ctx.moveTo(-6 * u, ty + 2 * u);
    ctx.lineTo(6 * u, ty + 2 * u);
    ctx.lineTo(0, ty + 11 * u);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (b.style === 'spartan') {
    // Coraza espartana de bronce y cinturón escarlata (Leónidas)
    ctx.fillStyle = b.secondary;
    ctx.fillRect(tx + 1 * u, ty + th - 7 * u, tw - 2 * u, 5.5 * u);
    ctx.strokeRect(tx + 1 * u, ty + th - 7 * u, tw - 2 * u, 5.5 * u);
    ctx.fillStyle = b.accent;
    ctx.beginPath();
    ctx.arc(0, ty + 8 * u, 5 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawPauldrons(ctx, b, tw, ty, u);
  } else if (b.style === 'rider_mystic') {
    // Vestido oscuro griego moderno con cinturón luminoso (Medusa)
    ctx.fillStyle = b.secondary;
    roundRect(ctx, -6 * u, ty + 3 * u, 12 * u, th - 3 * u, 3 * u);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = b.accent;
    ctx.fillRect(tx + 2 * u, ty + th - 7 * u, tw - 4 * u, 3.5 * u);
  } else if (b.style === 'wizard_floral') {
    // Túnica fluida blanca con detalles florales o neón (Merlín)
    ctx.fillStyle = b.secondary;
    ctx.beginPath();
    ctx.moveTo(-7 * u, ty + 2 * u);
    ctx.lineTo(7 * u, ty + 2 * u);
    ctx.lineTo(10 * u, ty + th);
    ctx.lineTo(-10 * u, ty + th);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = b.accent;
    ctx.fillRect(tx + 2 * u, ty + th - 6 * u, tw - 4 * u, 3.5 * u);
  } else if (b.style === 'ronin') {
    // Haori violeta sin mangas con faja clara (Sasaki Kojiro)
    ctx.fillStyle = b.secondary;
    ctx.fillRect(-5 * u, ty + 2 * u, 10 * u, th - 2 * u);
    ctx.fillStyle = b.accent;
    ctx.fillRect(tx + 2 * u, ty + th - 7 * u, tw - 4 * u, 4 * u);
  } else if (b.style === 'titan') {
    // Cuerpo colosal con grietas de lava en Skin Titán de Piedra (Hércules)
    ctx.fillStyle = b.secondary;
    ctx.fillRect(tx + 1 * u, ty + th - 8 * u, tw - 2 * u, 8 * u);
    ctx.strokeRect(tx + 1 * u, ty + th - 8 * u, tw - 2 * u, 8 * u);
    ctx.fillStyle = b.accent;
    ctx.fillRect(tx + 1 * u, ty + th - 9.5 * u, tw - 2 * u, 3.8 * u);
    if (b.cracks) {
      ctx.strokeStyle = b.cracks;
      ctx.lineWidth = 2 * u;
      ctx.beginPath();
      ctx.moveTo(-6 * u, ty + 4 * u);
      ctx.lineTo(0, ty + 11 * u);
      ctx.lineTo(7 * u, ty + 6 * u);
      ctx.stroke();
    }
    drawPauldrons(ctx, b, tw, ty, u);
  }
}

function drawPauldrons(ctx, b, tw, ty, u) {
  ctx.fillStyle = b.primary;
  ctx.strokeStyle = b.outline;
  ctx.lineWidth = 2.4 * u;
  const r = 6.2 * b.shoulderScale * u;

  ctx.beginPath();
  ctx.arc(-tw * 0.5 + 1 * u, ty + 4 * u, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(tw * 0.5 - 1 * u, ty + 4 * u, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Detalle en hombrera
  ctx.fillStyle = b.accent;
  ctx.beginPath();
  ctx.arc(-tw * 0.5 + 1 * u, ty + 4 * u, r * 0.34, 0, Math.PI * 2);
  ctx.arc(tw * 0.5 - 1 * u, ty + 4 * u, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
}

function drawArmsAndWeapon(ctx, hero, b, aimAngle, facingLeft, attacking, attackProgress, time, u) {
  const pivotX = 0;
  const pivotY = -6 * u;

  ctx.save();
  ctx.translate(pivotX, pivotY);
  ctx.rotate(aimAngle);

  // Flip vertical cuando apunta a la izquierda para que el arma no quede invertida rara
  if (facingLeft) {
    ctx.scale(1, -1);
  }

  ctx.strokeStyle = b.outline;
  ctx.lineWidth = 2.3 * u;

  const wt = hero.weaponType;

  if (wt === 'greatsword' || wt === 'photon_blade') {
    const idleSwing = Math.sin(time * 2.5) * 0.06;
    const swingAngle = attacking
      ? -1.6 + attackProgress * 3.1
      : -0.35 + idleSwing;

    ctx.save();
    ctx.rotate(swingAngle);

    // Mano/guante
    ctx.fillStyle = b.gloves;
    ctx.beginPath();
    ctx.arc(16 * u, 2 * u, 5.2 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Empuñadura y guarda
    ctx.fillStyle = b.weaponHilt;
    roundRect(ctx, 11 * u, -2.5 * u, 11 * u, 5 * u, 2 * u);
    ctx.fill();
    ctx.stroke();
    roundRect(ctx, 20 * u, -9 * u, 5 * u, 18 * u, 2 * u);
    ctx.fill();
    ctx.stroke();

    // Hoja brillante / espada curva para Atila
    ctx.fillStyle = b.weaponBlade;
    ctx.beginPath();
    if (wt === 'photon_blade') {
      ctx.moveTo(25 * u, -4 * u);
      ctx.quadraticCurveTo(45 * u, -9 * u, 58 * u, -1 * u);
      ctx.quadraticCurveTo(44 * u, 3 * u, 25 * u, 4 * u);
    } else {
      ctx.moveTo(25 * u, -5 * u);
      ctx.lineTo(52 * u, -3.5 * u);
      ctx.lineTo(60 * u, 0);
      ctx.lineTo(52 * u, 3.5 * u);
      ctx.lineTo(25 * u, 5 * u);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Brillo interior
    ctx.strokeStyle = b.weaponGlow;
    ctx.lineWidth = 2.2 * u;
    ctx.beginPath();
    ctx.moveTo(27 * u, 0);
    ctx.lineTo(51 * u, 0);
    ctx.stroke();

    ctx.restore();
  } else if (wt === 'longbow') {
    const pull = attacking ? Math.sin(attackProgress * Math.PI) * 9 * u : 0;

    // Mano delantera sosteniendo el arco
    ctx.fillStyle = b.gloves;
    ctx.beginPath();
    ctx.arc(20 * u, 0, 4.8 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cuerda
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.8 * u;
    ctx.beginPath();
    ctx.moveTo(18 * u, -21 * u);
    ctx.lineTo(13 * u - pull, 0);
    ctx.lineTo(18 * u, 21 * u);
    ctx.stroke();

    // Arco de madera curvado
    ctx.strokeStyle = b.outline;
    ctx.lineWidth = 7 * u;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(4 * u, 0, 24 * u, -0.95, 0.95);
    ctx.stroke();

    ctx.strokeStyle = b.weaponBlade;
    ctx.lineWidth = 3.8 * u;
    ctx.beginPath();
    ctx.arc(4 * u, 0, 24 * u, -0.95, 0.95);
    ctx.stroke();
    ctx.lineCap = 'butt';

    // Flecha montada
    const arrowX = 12 * u - pull;
    ctx.strokeStyle = b.weaponHilt;
    ctx.lineWidth = 2.6 * u;
    ctx.beginPath();
    ctx.moveTo(arrowX, 0);
    ctx.lineTo(arrowX + 26 * u, 0);
    ctx.stroke();

    ctx.fillStyle = b.weaponGlow;
    ctx.strokeStyle = b.outline;
    ctx.lineWidth = 1.8 * u;
    ctx.beginPath();
    ctx.moveTo(arrowX + 24 * u, -4 * u);
    ctx.lineTo(arrowX + 33 * u, 0);
    ctx.lineTo(arrowX + 24 * u, 4 * u);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (wt === 'spear' || wt === 'twin_spears') {
    const thrust1 = attacking ? Math.sin(Math.min(1, attackProgress * 1.4) * Math.PI) * 20 * u : 0;
    const drawSingleSpear = (offsetY, extraX, tilt) => {
      ctx.save();
      ctx.translate(extraX, offsetY);
      ctx.rotate(tilt);

      // Asta
      ctx.fillStyle = b.weaponHilt;
      ctx.strokeStyle = b.outline;
      ctx.lineWidth = 2.2 * u;
      roundRect(ctx, -10 * u, -2.1 * u, 50 * u, 4.2 * u, 2 * u);
      ctx.fill();
      ctx.stroke();

      // Punta de energía / acero
      ctx.fillStyle = b.weaponBlade;
      ctx.beginPath();
      ctx.moveTo(36 * u, -5.8 * u);
      ctx.lineTo(59 * u, 0);
      ctx.lineTo(36 * u, 5.8 * u);
      ctx.lineTo(40 * u, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Brillo
      ctx.fillStyle = b.weaponGlow;
      ctx.beginPath();
      ctx.arc(46 * u, 0, 2.2 * u, 0, Math.PI * 2);
      ctx.fill();

      // Mano
      ctx.fillStyle = b.gloves;
      ctx.beginPath();
      ctx.arc(14 * u, 0, 4.8 * u, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    };

    if (wt === 'twin_spears') {
      const thrust2 = attacking ? Math.sin(Math.max(0, (attackProgress - 0.2) * 1.4) * Math.PI) * 20 * u : 0;
      drawSingleSpear(-8 * u, thrust2, 0.1);
      drawSingleSpear(8 * u, thrust1, -0.06);
    } else {
      drawSingleSpear(5 * u, thrust1, 0);
    }
  } else if (wt === 'flask') {
    const toss = attacking ? Math.sin(attackProgress * Math.PI) : 0;
    const fx = 21 * u + toss * 12 * u;
    const fy = Math.sin(time * 4.5) * 2 * u - toss * 7 * u;

    // Mano
    ctx.fillStyle = b.gloves;
    ctx.beginPath();
    ctx.arc(16 * u, 3 * u, 4.5 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Frasco mágico
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(toss * 1.8);
    ctx.fillStyle = '#e0f2fe';
    ctx.strokeStyle = b.outline;
    ctx.lineWidth = 2.2 * u;
    ctx.beginPath();
    ctx.arc(0, 1 * u, 7.2 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Líquido luminoso
    ctx.fillStyle = b.weaponGlow;
    ctx.beginPath();
    ctx.arc(0, 2.2 * u, 5 * u, 0, Math.PI);
    ctx.closePath();
    ctx.fill();

    // Tapón dorado
    ctx.fillStyle = b.weaponHilt;
    ctx.fillRect(-3.2 * u, -9 * u, 6.4 * u, 4.2 * u);
    ctx.strokeRect(-3.2 * u, -9 * u, 6.4 * u, 4.2 * u);
    ctx.restore();
  } else if (wt === 'twin_daggers') {
    const slash1 = attacking ? -1.1 + attackProgress * 2.5 : -0.15;
    const slash2 = attacking ? 1.1 - attackProgress * 2.5 : 0.25;

    const drawDagger = (ox, oy, rot) => {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(rot);

      ctx.fillStyle = b.gloves;
      ctx.beginPath();
      ctx.arc(0, 0, 4.4 * u, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = b.weaponHilt;
      ctx.fillRect(3 * u, -2.5 * u, 6 * u, 5 * u);
      ctx.strokeRect(3 * u, -2.5 * u, 6 * u, 5 * u);

      ctx.fillStyle = b.weaponBlade;
      ctx.beginPath();
      ctx.moveTo(9 * u, -3.5 * u);
      ctx.lineTo(27 * u, 0);
      ctx.lineTo(9 * u, 3.5 * u);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    };

    drawDagger(14 * u, -8 * u, slash2);
    drawDagger(16 * u, 8 * u, slash1);
  } else if (wt === 'banner') {
    const swing = attacking ? -0.9 + attackProgress * 1.9 : -0.18;
    ctx.save();
    ctx.rotate(swing);
    ctx.fillStyle = b.weaponHilt;
    roundRect(ctx, 8 * u, -2.5 * u, 48 * u, 5 * u, 2 * u);
    ctx.fill();
    ctx.stroke();
    // Bandera blanca con emblema dorado
    ctx.fillStyle = b.weaponBlade;
    ctx.beginPath();
    ctx.moveTo(28 * u, 2 * u);
    ctx.lineTo(54 * u, 2 * u);
    ctx.lineTo(48 * u, 16 * u);
    ctx.lineTo(30 * u, 18 * u);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = b.accent;
    ctx.fillRect(39 * u, 5 * u, 4 * u, 10 * u);
    ctx.fillRect(35 * u, 8.5 * u, 12 * u, 3 * u);
    // Punta dorada
    ctx.fillStyle = b.weaponGlow;
    ctx.beginPath();
    ctx.moveTo(54 * u, -5 * u);
    ctx.lineTo(66 * u, 0);
    ctx.lineTo(54 * u, 5 * u);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (wt === 'portals') {
    const flare = attacking ? Math.sin(attackProgress * Math.PI) * 6 * u : 0;
    ctx.fillStyle = b.gloves;
    ctx.beginPath();
    ctx.arc(17 * u, 2 * u, 4.6 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Pequeño portal/espada dorada flotando al frente
    ctx.fillStyle = b.weaponGlow;
    ctx.strokeStyle = b.outline;
    ctx.beginPath();
    ctx.moveTo(24 * u + flare, -4 * u);
    ctx.lineTo(46 * u + flare, 0);
    ctx.lineTo(24 * u + flare, 4 * u);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (wt === 'war_spear') {
    const thrust = attacking ? Math.sin(Math.min(1, attackProgress * 1.4) * Math.PI) * 22 * u : 0;
    ctx.save();
    ctx.translate(thrust, 4 * u);
    ctx.fillStyle = b.weaponHilt;
    roundRect(ctx, -14 * u, -2.5 * u, 58 * u, 5 * u, 2 * u);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = b.weaponBlade;
    ctx.beginPath();
    ctx.moveTo(38 * u, -6.5 * u);
    ctx.lineTo(68 * u, 0);
    ctx.lineTo(38 * u, 6.5 * u);
    ctx.lineTo(44 * u, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = b.gloves;
    ctx.beginPath();
    ctx.arc(16 * u, 0, 5 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (wt === 'sabre_mounted') {
    const swing = attacking ? -1.45 + attackProgress * 2.9 : -0.35 + Math.sin(time * 3) * 0.08;
    ctx.save();
    ctx.rotate(swing);
    ctx.fillStyle = b.gloves;
    ctx.beginPath();
    ctx.arc(15 * u, 2 * u, 5 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = b.weaponHilt;
    ctx.fillRect(14 * u, -7 * u, 5 * u, 14 * u);
    ctx.strokeRect(14 * u, -7 * u, 5 * u, 14 * u);
    ctx.fillStyle = b.weaponBlade;
    ctx.beginPath();
    ctx.moveTo(19 * u, -4 * u);
    ctx.quadraticCurveTo(38 * u, -10 * u, 52 * u, -2 * u);
    ctx.quadraticCurveTo(36 * u, 2 * u, 19 * u, 4 * u);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = b.weaponGlow;
    ctx.lineWidth = 2.2 * u;
    ctx.beginPath();
    ctx.moveTo(22 * u, -2 * u);
    ctx.lineTo(45 * u, -3 * u);
    ctx.stroke();
    ctx.restore();
  } else if (wt === 'astrolabe') {
    const glow = attacking ? Math.sin(attackProgress * Math.PI) * 5 * u : 0;
    ctx.fillStyle = b.gloves;
    ctx.beginPath();
    ctx.arc(16 * u, 3 * u, 4.6 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.translate(28 * u + glow, 0);
    ctx.rotate(time * 3.5);
    ctx.strokeStyle = b.weaponBlade;
    ctx.lineWidth = 2.4 * u;
    ctx.beginPath();
    ctx.arc(0, 0, 9 * u, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = b.weaponGlow;
    ctx.beginPath();
    ctx.arc(0, 0, 4.2 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (wt === 'fan_darts') {
    const fan = attacking ? -0.6 + attackProgress * 1.4 : 0.05;
    ctx.save();
    ctx.rotate(fan);
    ctx.fillStyle = b.accent;
    ctx.beginPath();
    ctx.moveTo(12 * u, 0);
    ctx.arc(12 * u, 0, 17 * u, -0.55, 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = b.primary;
    ctx.beginPath();
    ctx.moveTo(12 * u, 0);
    ctx.arc(12 * u, 0, 13 * u, -0.45, 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (wt === 'fists') {
    const p1 = attacking ? Math.sin(Math.min(1, attackProgress * 1.6) * Math.PI) * 18 * u : 0;
    const p2 = attacking ? Math.sin(Math.max(0, (attackProgress - 0.3) * 1.6) * Math.PI) * 18 * u : 0;
    ctx.fillStyle = b.gloves;
    ctx.beginPath();
    ctx.arc(16 * u + p1, -9 * u, 7.6 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(16 * u + p2, 9 * u, 7.6 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (wt === 'twin_katanas' || wt === 'nodachi') {
    const swing = attacking ? -1.4 + attackProgress * 2.8 : -0.32 + Math.sin(time * 2.8) * 0.06;
    const len = wt === 'nodachi' ? 66 : 48;
    const drawKatana = (oy, tilt) => {
      ctx.save();
      ctx.translate(8 * u, oy);
      ctx.rotate(swing + tilt);
      ctx.fillStyle = b.weaponHilt;
      ctx.fillRect(0, -2 * u, 11 * u, 4 * u);
      ctx.fillStyle = b.accent;
      ctx.fillRect(10 * u, -6 * u, 3.5 * u, 12 * u);
      ctx.fillStyle = b.weaponBlade;
      ctx.beginPath();
      ctx.moveTo(13 * u, -2.5 * u);
      ctx.quadraticCurveTo(len * 0.65 * u, -4 * u, len * u, -0.5 * u);
      ctx.lineTo(13 * u, 2.5 * u);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    if (wt === 'twin_katanas') {
      drawKatana(-6 * u, 0.28);
      drawKatana(6 * u, -0.18);
    } else {
      drawKatana(2 * u, 0);
    }
  } else if (wt === 'spear_shield') {
    const thrust = attacking ? Math.sin(Math.min(1, attackProgress * 1.4) * Math.PI) * 16 * u : 0;
    // Escudo redondo de bronce
    ctx.fillStyle = b.accent;
    ctx.beginPath();
    ctx.arc(14 * u, -10 * u, 11 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = b.secondary;
    ctx.beginPath();
    ctx.arc(14 * u, -10 * u, 6.5 * u, 0, Math.PI * 2);
    ctx.fill();
    // Lanza pesada
    ctx.save();
    ctx.translate(thrust, 7 * u);
    ctx.fillStyle = b.weaponHilt;
    roundRect(ctx, -10 * u, -2.4 * u, 48 * u, 4.8 * u, 2 * u);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = b.weaponBlade;
    ctx.beginPath();
    ctx.moveTo(34 * u, -6 * u);
    ctx.lineTo(54 * u, 0);
    ctx.lineTo(34 * u, 6 * u);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (wt === 'chain_whip') {
    const ext = attacking ? Math.sin(attackProgress * Math.PI) * 18 * u : 0;
    ctx.strokeStyle = b.weaponBlade;
    ctx.lineWidth = 3 * u;
    ctx.setLineDash([4 * u, 3 * u]);
    ctx.beginPath();
    ctx.moveTo(12 * u, 2 * u);
    ctx.quadraticCurveTo(26 * u, -6 * u, (36 + ext) * u, 4 * u);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = b.weaponGlow;
    ctx.beginPath();
    ctx.moveTo((35 + ext) * u, -3 * u);
    ctx.lineTo((49 + ext) * u, 4 * u);
    ctx.lineTo((35 + ext) * u, 10 * u);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (wt === 'staff') {
    const bobW = Math.sin(time * 3.5) * 2 * u;
    ctx.fillStyle = b.weaponHilt;
    roundRect(ctx, 10 * u, -2.5 * u, 38 * u, 5 * u, 2 * u);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = b.weaponGlow;
    ctx.beginPath();
    ctx.arc(50 * u, bobW * 0.4, 8 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = b.weaponBlade;
    ctx.beginPath();
    ctx.arc(50 * u, bobW * 0.4, 4.2 * u, 0, Math.PI * 2);
    ctx.fill();
  } else if (wt === 'stone_axe') {
    const swing = attacking ? -1.55 + attackProgress * 3.1 : -0.45 + Math.sin(time * 2.2) * 0.05;
    ctx.save();
    ctx.rotate(swing);
    ctx.fillStyle = b.weaponHilt;
    roundRect(ctx, 8 * u, -3 * u, 46 * u, 6 * u, 2.5 * u);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = b.weaponBlade;
    ctx.beginPath();
    ctx.moveTo(36 * u, -14 * u);
    ctx.lineTo(58 * u, -11 * u);
    ctx.lineTo(62 * u, 0);
    ctx.lineTo(58 * u, 11 * u);
    ctx.lineTo(36 * u, 14 * u);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = b.weaponGlow;
    ctx.fillRect(42 * u, -4 * u, 14 * u, 8 * u);
    ctx.restore();
  }

  ctx.restore();
}

function drawHead(ctx, hero, skin, assetLoader, facingLeft, time, bob, u, forceFallback) {
  const headSize = 48 * hero.headScale * u;
  const neckY = (-16 + (hero.headOffsetY || 0)) * u;
  const headBob = Math.sin(time * 3.6 + (hero.number?.length || 1)) * 0.9 * u - bob * 0.08;

  ctx.save();
  ctx.translate(0, neckY + headBob);

  const entry = forceFallback ? null : assetLoader.getEntry(skin.headFile);

  if (entry && entry.status === 'loaded' && entry.sprite) {
    ctx.save();
    if (facingLeft) ctx.scale(-1, 1);
    ctx.drawImage(
      entry.sprite,
      -headSize * 0.5,
      -headSize * 0.92,
      headSize,
      headSize
    );
    ctx.restore();
  } else {
    // Respaldo estilizado obligatorio si la imagen PNG falta o aún está cargando
    const r = headSize * 0.36;
    ctx.fillStyle = hero.fallbackColor;
    ctx.strokeStyle = skin.body.outline;
    ctx.lineWidth = 3 * u;
    ctx.beginPath();
    ctx.arc(0, -r * 1.15, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Brillo cartoon
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.32, -r * 1.5, r * 0.32, r * 0.18, -0.5, 0, Math.PI * 2);
    ctx.fill();

    // Iniciales legibles
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.round(13 * u)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hero.initials || hero.name.slice(0, 2).toUpperCase(), 0, -r * 1.1);
  }

  ctx.restore();
}

function drawOverheadUI(ctx, entity, hero, skin, isPlayer, isAlly, u) {
  const barY = (hero.mounted ? -90 : -74) * u;
  const barW = 50 * u;
  const barH = 7.5 * u;
  const hp = typeof entity.hp === 'number' ? Math.max(0, Math.round(entity.hp)) : hero.hp;
  const maxHp = entity.maxHp || hero.hp;
  const ratio = Math.max(0, Math.min(1, hp / maxHp));

  // Nombre corto + nivel del héroe sobre la barra de vida
  ctx.font = `800 ${Math.max(10, Math.round(11 * u))}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  const baseLabel = skin.id !== 'base' ? skin.name : hero.name;
  const label = entity.level ? `${baseLabel} · Nv.${entity.level}` : baseLabel;

  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(2, 6, 23, 0.9)';
  ctx.strokeText(label, 0, barY - 3 * u);
  ctx.fillStyle = isPlayer ? '#fef08a' : isAlly ? '#7dd3fc' : '#fda4af';
  ctx.fillText(label, 0, barY - 3 * u);

  // Badges de fragmentos o sellos de poder encima del nombre
  if ((entity.fragments || 0) > 0) {
    ctx.fillStyle = '#c084fc';
    ctx.strokeText(`◆ ${entity.fragments}`, 0, barY - 16 * u);
    ctx.fillText(`◆ ${entity.fragments}`, 0, barY - 16 * u);
  } else if ((entity.powerSeals || 0) > 0) {
    ctx.fillStyle = '#4ade80';
    ctx.strokeText(`⚡ ${entity.powerSeals}`, 0, barY - 16 * u);
    ctx.fillText(`⚡ ${entity.powerSeals}`, 0, barY - 16 * u);
  }

  // Barra de vida real
  ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
  roundRect(ctx, -barW * 0.5, barY, barW, barH, 3.5 * u);
  ctx.fill();

  const fillCol = isPlayer ? '#22c55e' : isAlly ? '#38bdf8' : '#ef4444';
  if (ratio > 0) {
    ctx.fillStyle = fillCol;
    roundRect(ctx, -barW * 0.5 + 1.2, barY + 1.2, (barW - 2.4) * ratio, barH - 2.4, 2.5 * u);
    ctx.fill();
  }

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.6;
  roundRect(ctx, -barW * 0.5, barY, barW, barH, 3.5 * u);
  ctx.stroke();

  // 3 barras de munición visibles para el jugador
  if (isPlayer) {
    const maxAmmo = hero.maxAmmo || 3;
    const ammo = typeof entity.ammo === 'number' ? entity.ammo : maxAmmo;
    const segW = (barW - 4) / maxAmmo;
    const ay = barY + barH + 2.2 * u;
    for (let i = 0; i < maxAmmo; i++) {
      const segFill = Math.max(0, Math.min(1, ammo - i));
      ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
      ctx.fillRect(-barW * 0.5 + i * (segW + 2), ay, segW, 4 * u);
      if (segFill > 0) {
        ctx.fillStyle = segFill >= 1 ? '#f59e0b' : '#94a3b8';
        ctx.fillRect(-barW * 0.5 + i * (segW + 2) + 0.5, ay + 0.5, (segW - 1) * segFill, 3 * u);
      }
    }
  }
}
