// Cargador automático de cabezas PNG desde assets/heroes/.
// - Maneja nombres con espacios o tildes mediante encodeURI().
// - Escala a un lienzo ligero de 256x256 para dibujar a 60 FPS sin costo de decodificar 2048x2048 cada frame.
// - Calcula automáticamente el bounding box visible para centrar la cabeza en el cuello de cada héroe.
// - Ofrece un respaldo de color estilizado si una imagen falta o falla al cargar.

const HEADS_BASE_PATH = './assets/heroes/';
const OPTIMIZED_SIZE = 256;

export class HeroAssetLoader {
  constructor() {
    this.entries = new Map(); // headFile -> { status, img, sprite, crop, url }
    this.listeners = new Set();
  }

  onChange(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  notify() {
    for (const cb of this.listeners) cb(this.getStats());
  }

  getUrl(headFile) {
    return HEADS_BASE_PATH + encodeURI(headFile);
  }

  preloadHeroes(heroes) {
    const uniqueFiles = new Set();
    for (const hero of heroes) {
      if (hero.headFile) uniqueFiles.add(hero.headFile);
      if (hero.skins) {
        for (const skin of hero.skins) {
          if (skin.headFile) uniqueFiles.add(skin.headFile);
        }
      }
    }
    const tasks = [];
    for (const file of uniqueFiles) {
      tasks.push(this.load(file));
    }
    return Promise.all(tasks);
  }

  load(headFile) {
    if (!headFile) return Promise.resolve(null);
    if (this.entries.has(headFile)) return this.entries.get(headFile).promise;

    const url = this.getUrl(headFile);
    const entry = {
      status: 'loading',
      headFile,
      url,
      sprite: null,
      rawWidth: 0,
      rawHeight: 0,
      thumbUrl: null,
      crop: null,
      promise: null,
    };

    entry.promise = new Promise((resolve) => {
      const img = new Image();
      img.decoding = 'async';

      img.onload = () => {
        try {
          const processed = this.createOptimizedSprite(img);
          entry.sprite = processed.canvas;
          entry.crop = processed.crop;
          entry.thumbUrl = processed.canvas.toDataURL('image/png');
          entry.rawWidth = img.naturalWidth;
          entry.rawHeight = img.naturalHeight;
          entry.status = 'loaded';
        } catch (err) {
          // Si no se puede leer píxeles (ej. origen tainted), usar la imagen directa
          entry.sprite = img;
          entry.thumbUrl = url;
          entry.rawWidth = img.naturalWidth;
          entry.rawHeight = img.naturalHeight;
          entry.status = 'loaded';
        }
        this.notify();
        resolve(entry);
      };

      img.onerror = () => {
        entry.status = 'missing';
        entry.sprite = null;
        this.notify();
        resolve(entry);
      };

      img.src = url;
    });

    this.entries.set(headFile, entry);
    this.notify();
    return entry.promise;
  }

  createOptimizedSprite(img) {
    // 1. Muestra rápida en 128x128 para encontrar el bounding box real (ignorando margen transparente)
    const sampleSize = 128;
    const sample = document.createElement('canvas');
    sample.width = sampleSize;
    sample.height = sampleSize;
    const sctx = sample.getContext('2d', { willReadFrequently: true });
    sctx.drawImage(img, 0, 0, sampleSize, sampleSize);
    const { data } = sctx.getImageData(0, 0, sampleSize, sampleSize);

    let minX = sampleSize;
    let minY = sampleSize;
    let maxX = 0;
    let maxY = 0;
    let found = false;

    for (let y = 0; y < sampleSize; y++) {
      for (let x = 0; x < sampleSize; x++) {
        const a = data[(y * sampleSize + x) * 4 + 3];
        if (a > 24) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
          found = true;
        }
      }
    }

    let sx = 0;
    let sy = 0;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;

    if (found) {
      const pad = 2;
      const fx0 = Math.max(0, minX - pad) / sampleSize;
      const fy0 = Math.max(0, minY - pad) / sampleSize;
      const fx1 = Math.min(sampleSize, maxX + 1 + pad) / sampleSize;
      const fy1 = Math.min(sampleSize, maxY + 1 + pad) / sampleSize;
      sx = Math.floor(fx0 * img.naturalWidth);
      sy = Math.floor(fy0 * img.naturalHeight);
      sw = Math.max(1, Math.ceil((fx1 - fx0) * img.naturalWidth));
      sh = Math.max(1, Math.ceil((fy1 - fy0) * img.naturalHeight));
    }

    // 2. Renderizado recortado y escalado preservando proporción dentro de OPTIMIZED_SIZE
    const out = document.createElement('canvas');
    out.width = OPTIMIZED_SIZE;
    out.height = OPTIMIZED_SIZE;
    const octx = out.getContext('2d');
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';

    const scale = Math.min(OPTIMIZED_SIZE / sw, OPTIMIZED_SIZE / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    const dx = (OPTIMIZED_SIZE - dw) * 0.5;
    // Alinear levemente hacia abajo para que la barbilla quede anclada al cuello
    const dy = OPTIMIZED_SIZE - dh;

    octx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);

    return {
      canvas: out,
      crop: { sx, sy, sw, sh, aspect: sw / sh },
    };
  }

  getEntry(headFile) {
    if (!headFile) return null;
    if (!this.entries.has(headFile)) {
      this.load(headFile);
    }
    return this.entries.get(headFile) || null;
  }

  getStats() {
    let total = 0;
    let loaded = 0;
    let missing = 0;
    for (const entry of this.entries.values()) {
      total++;
      if (entry.status === 'loaded') loaded++;
      if (entry.status === 'missing') missing++;
    }
    return { total, loaded, missing, loading: total - loaded - missing };
  }
}
