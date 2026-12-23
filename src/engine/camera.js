// Cámara top-down suave con seguimiento amortiguado, anticipación de mira y sacudida leve.

export class Camera {
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.zoom = 1;
  }

  snap(x, y) {
    this.x = x;
    this.y = y;
  }

  addShake(intensity = 5, duration = 0.12) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  update(dt, targetX, targetY, viewW, viewH, worldW, worldH, lookOffsetX = 0, lookOffsetY = 0) {
    const desiredX = targetX + lookOffsetX;
    const desiredY = targetY + lookOffsetY;

    // Suavizado exponencial independiente de FPS
    const smooth = 1 - Math.exp(-8.5 * dt);
    this.x += (desiredX - this.x) * smooth;
    this.y += (desiredY - this.y) * smooth;

    // Limitar a los bordes del mapa (o centrar si la pantalla es más grande que la arena)
    const halfW = (viewW / this.zoom) * 0.5;
    const halfH = (viewH / this.zoom) * 0.5;
    const margin = 80;

    if (worldW + margin * 2 <= viewW / this.zoom) {
      this.x = worldW * 0.5;
    } else {
      this.x = Math.max(halfW - margin, Math.min(worldW - halfW + margin, this.x));
    }

    if (worldH + margin * 2 <= viewH / this.zoom) {
      this.y = worldH * 0.5;
    } else {
      this.y = Math.max(halfH - margin, Math.min(worldH - halfH + margin, this.y));
    }

    // Sacudida
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const decay = this.shakeTime > 0 ? this.shakeIntensity * (this.shakeTime / 0.14) : 0;
      const mag = Math.min(this.shakeIntensity, decay);
      this.shakeX = (Math.random() * 2 - 1) * mag;
      this.shakeY = (Math.random() * 2 - 1) * mag;
      if (this.shakeTime === 0) this.shakeIntensity = 0;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }
  }

  screenToWorld(sx, sy, viewW, viewH) {
    return {
      x: (sx - viewW * 0.5) / this.zoom + this.x,
      y: (sy - viewH * 0.5) / this.zoom + this.y,
    };
  }
}
