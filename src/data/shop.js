// Catálogo modular de la Tienda de Skins (compra con Gemas 💎).
// Precios según rareza definidos en src/data/progression.js:
//   - Común: 10 gemas
//   - Rara: 15 gemas
//   - Épica: 25 gemas
//   - Legendaria: 40 gemas
//
// Regla: Rey de las Sombras permanece exclusiva del Camino de Trofeos (100 🏆).
//
// CÓMO AGREGAR UNA NUEVA SKIN A LA TIENDA:
// 1. Subí su cabeza PNG a assets/heroes/<archivo_skin>.png
// 2. Agregala dentro de hero.skins[] en src/data/heroes.js con:
//    lockedByDefault: true, unlockSource: 'shop', rarity: 'epico', priceGems: 25, headFile: '<archivo_skin>.png'
// 3. Agregá una entrada en SHOP_SKINS apuntando al mismo heroId y skinId (o se toma automáticamente si coincide).

import { HEROES } from './heroes.js';
import { SKIN_RARITY_PRICES, SKIN_RARITY_META } from './progression.js';

// Entradas manuales de Tienda (vacío por ahora hasta subir los nuevos PNG de skins)
export const EXTRA_SHOP_SKINS = [];

// Construye dinámicamente el catálogo de skins comprables con gemas desde HEROES + EXTRA_SHOP_SKINS.
// Así cualquier nueva skin que agregues con unlockSource: 'shop' aparece sola en la Tienda.
export function getShopSkins() {
  const list = [...EXTRA_SHOP_SKINS];
  for (const hero of HEROES) {
    if (!hero.skins) continue;
    for (const skin of hero.skins) {
      if (skin.id === 'base') continue;
      if (skin.unlockSource !== 'shop') continue;
      const rarityKey = skin.rarity && SKIN_RARITY_META[skin.rarity] ? skin.rarity : 'raro';
      const priceGems = typeof skin.priceGems === 'number'
        ? skin.priceGems
        : SKIN_RARITY_PRICES[rarityKey];
      list.push({
        id: `${hero.id}:${skin.id}`,
        heroId: hero.id,
        heroName: hero.name,
        skinId: skin.id,
        name: skin.name,
        headFile: skin.headFile || hero.headFile,
        rarity: rarityKey,
        rarityMeta: SKIN_RARITY_META[rarityKey],
        priceGems,
      });
    }
  }
  return list;
}

// Recompensa destacada que sigue siendo exclusiva del Camino de Trofeos (no se vende por gemas)
export const TROPHY_ROAD_EXCLUSIVE_SKINS = [
  {
    heroId: 'rey_arturo',
    skinId: 'rey_sombras',
    name: 'Rey de las Sombras',
    heroName: 'Rey Arturo',
    headFile: 'Rey_de_las_Sombrasl.png',
    trophiesRequired: 100,
    rarity: 'legendario',
    rarityMeta: SKIN_RARITY_META.legendario,
  },
];
