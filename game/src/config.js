// Ember Clash tuning: every number and colour the game uses, in one
// place. The arena is a fixed 1280x720 logical space; the renderer scales
// it to the window, so none of these rules depends on screen size.

/** The arena: width, height, and the y of the floor the fighters stand on. */
export const FIELD = { width: 1280, height: 720, groundY: 606 };

/** Fixed simulation step: 60 updates per second. */
export const STEP = 1 / 60;

/** A round lasts 60 seconds; the higher health wins if the clock runs out. */
export const ROUND_SECONDS = 60;

/** Rounds a fighter must win to take the match (best of 3). */
export const ROUNDS_TO_WIN = 2;

export const FIGHTER = {
  width: 56,
  height: 132,
  walkSpeed: 320,
  jumpSpeed: 820,
  gravity: 2400,
  maxHp: 100,
  maxMeter: 100,
  meterPerHitDealt: 9,
  meterPerHitTaken: 5,
  fireballCost: 30,
};

/**
 * Moves. startup/active/recovery are frames at 60fps; reach is pixels;
 * damage, knockback and launch are what a clean hit does; meter is what
 * landing the move builds.
 */
export const MOVES = {
  jab: { startup: 5, active: 4, recovery: 9, reach: 84, damage: 4, knockback: 60, launch: 0, height: 'mid', meter: 6 },
  kick: { startup: 11, active: 5, recovery: 16, reach: 138, damage: 8, knockback: 260, launch: 0, height: 'mid', meter: 9 },
  uppercut: { startup: 9, active: 6, recovery: 20, reach: 76, damage: 11, knockback: 140, launch: 560, height: 'high', meter: 12 },
  fireball: { startup: 14, active: 1, recovery: 22, reach: 0, damage: 9, knockback: 180, launch: 0, height: 'mid', meter: 0 },
};

export const PROJECTILE = { speed: 540, radius: 16, life: 2.2 };

/** How long a fighter is stuck after being hit by each move, in seconds. */
export const HITSTUN = { jab: 0.22, kick: 0.34, uppercut: 0.42, fireball: 0.3 };

/** How long a fighter is stuck after blocking a hit, in seconds. */
export const BLOCKSTUN = 0.16;

/** Damage a blocked hit still chips through. */
export const CHIP_DAMAGE = 1;

export const PALETTE = {
  backdrop: '#171019',
  skyTop: '#2b1a3d',
  skyMid: '#7a2e4a',
  skyLow: '#e2703a',
  sun: '#ffd9a0',
  mountainFar: '#4a2b52',
  mountainNear: '#33203f',
  ground: '#241a26',
  groundLine: '#3d2c40',
  pillar: '#1d1420',
  pillarTrim: '#c94f38',
  panel: 'rgba(16, 10, 18, 0.88)',
  text: '#f5ead9',
  muted: '#b9a3b0',
  gold: '#f2c94c',
  kira: '#e5484d',
  kiraDark: '#8f1d2c',
  kiraAccent: '#ffb03a',
  volt: '#3fa7ff',
  voltDark: '#144a8f',
  voltAccent: '#7ef0e0',
  hpFull: '#7ddc5f',
  hpMid: '#f2c94c',
  hpLow: '#e5484d',
  meter: '#7ef0e0',
  spark: '#ffe9a8',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Local-storage key for the best match result (this browser only). */
export const BEST_KEY = 'ember-clash.best';
