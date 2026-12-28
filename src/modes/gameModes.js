// Definición y estado de los 5 modos de juego.

export const GAME_MODES = [
  {
    id: 'gemas',
    name: 'Recolección de Fragmentos',
    shortName: 'Fragmentos 3v3',
    format: '3v3',
    desc: 'Consigue y retén 10 Fragmentos de Energía durante 15 segundos para ganar.',
    targetFragments: 10,
    countdownDuration: 15,
    maxTime: 180,
  },
  {
    id: 'duelo',
    name: 'Duelo por Rondas',
    shortName: 'Duelo 3v3',
    format: '3v3',
    desc: 'Eliminación pura sin reaparición. Gana el equipo que triunfe en 2 de 3 rondas.',
    roundsToWin: 2,
    roundTime: 75,
    fogStartTime: 22,
  },
  {
    id: 'altares',
    name: 'Dominio de Altares',
    shortName: 'Altares 3v3',
    format: '3v3',
    desc: 'Completa las 3 zonas arcanas (A, B y C) controlando cada una al 100% sin enemigos dentro.',
    zonesToWin: 3,
    targetPercent: 100,
    captureRatePerSec: 6.2,
    maxTime: 210,
  },
  {
    id: 'balon',
    name: 'Balón Brawl',
    shortName: 'Balón 3v3',
    format: '3v3',
    desc: 'Llevá el balón al arco rival. ¡El primer equipo en anotar 2 goles gana!',
    goalsToWin: 2,
    maxTime: 165,
  },
  {
    id: 'showdown',
    name: 'Supervivencia (Showdown)',
    shortName: 'Showdown 10P',
    format: 'Solo 10',
    desc: 'Todos contra todos. Rompe cajas para obtener Sellos de Poder y evita la niebla.',
    playersCount: 10,
    maxTime: 210,
  },
];

export function getModeById(id) {
  return GAME_MODES.find((m) => m.id === id) || GAME_MODES[0];
}
