// Definición de los 5 modos de juego jugables.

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
    desc: 'Asegura las 3 zonas arcanas (A, B y C) al 100% para ganar la partida.',
    targetZones: 3,
    targetPercent: 100,
    captureRatePerSec: 8.5, // Ritmo más pausado y táctico (~12s por zona)
    maxTime: 210,
  },
  {
    id: 'balon',
    name: 'Balón Brawl',
    shortName: 'Balón Brawl 3v3',
    format: '3v3',
    desc: 'Lleva el balón al arco rival y patea con Atacar o Súper. ¡Gana el primero en anotar 2 goles!',
    goalsToWin: 2,
    maxTime: 180,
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
