// Resolución de colisiones círculo vs. rectángulo (AABB) y límites de la arena.

export function resolveCircleRect(entity, rect) {
  const closestX = Math.max(rect.x, Math.min(entity.x, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(entity.y, rect.y + rect.h));

  let dx = entity.x - closestX;
  let dy = entity.y - closestY;
  const distSq = dx * dx + dy * dy;
  const r = entity.radius;

  if (distSq >= r * r) return false;

  if (distSq > 0.0001) {
    const dist = Math.sqrt(distSq);
    const push = r - dist;
    entity.x += (dx / dist) * push;
    entity.y += (dy / dist) * push;
  } else {
    // El centro está exactamente dentro del rectángulo: sacar por la cara más cercana
    const leftPen = entity.x - rect.x;
    const rightPen = rect.x + rect.w - entity.x;
    const topPen = entity.y - rect.y;
    const bottomPen = rect.y + rect.h - entity.y;
    const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);

    if (minPen === leftPen) entity.x = rect.x - r;
    else if (minPen === rightPen) entity.x = rect.x + rect.w + r;
    else if (minPen === topPen) entity.y = rect.y - r;
    else entity.y = rect.y + rect.h + r;
  }

  return true;
}

export function resolveArenaCollisions(entity, map, obstacles) {
  const r = entity.radius;
  const pad = 16;

  // Límites de la arena
  if (entity.x < pad + r) entity.x = pad + r;
  if (entity.x > map.width - pad - r) entity.x = map.width - pad - r;
  if (entity.y < pad + r) entity.y = pad + r;
  if (entity.y > map.height - pad - r) entity.y = map.height - pad - r;

  // Obstáculos sólidos (2 pasadas para esquinas limpias)
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < obstacles.length; i++) {
      resolveCircleRect(entity, obstacles[i]);
    }
  }
}

export function isPointInRect(x, y, rect) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}
