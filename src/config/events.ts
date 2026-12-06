/** Every event on the bus. */
export const GameEvents = {
  asteroidDestroyed: 'asteroidDestroyed',
  shipHit: 'shipHit',
  snakeHit: 'snakeHit',
  arrowHit: 'arrowHit',
  ufoHit: 'ufoHit',
  shipFires: 'shipFires',
  thrustStart: 'thrustStart',
  thrustStop: 'thrustStop',
  ufoSpawned: 'ufoSpawned',
  ufoGone: 'ufoGone',
  ufoFires: 'ufoFires',
  snakeSpawned: 'snakeSpawned',
  gameStart: 'gameStart',
  gameOver: 'gameOver',
  highScoreEntry: 'highScoreEntry',
} as const;

export type GameEventName = keyof typeof GameEvents;

/** Event -> sound id (a key of AUDIO_PATHS). An event with no entry makes no sound; a sound id not in AUDIO_PATHS is ignored. */
export const AUDIO: Partial<Record<GameEventName, string>> = {
  asteroidDestroyed: 'opponentHit',
  snakeHit: 'opponentHit',
  arrowHit: 'opponentHit',
  ufoHit: 'opponentHit',
  shipHit: 'shipExplodes',
  shipFires: 'shipFires',
  thrustStart: 'thrust',
  thrustStop: 'thrust',
  ufoSpawned: 'ufoLive',
  ufoGone: 'ufoLive',
  ufoFires: 'ufoFiring',
};
