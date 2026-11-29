// Ember Clash — all tuning in one place. The arena is a fixed logical
// space, 1280 by 720; the renderer scales it to fit the window, so no
// number here depends on the screen the game happens to run on.

/** Arena size and the floor line the fighters stand on. */
export const FIELD = {
  width: 1280,
  height: 720,
  groundY: 606,
};

/** Fixed simulation step: sixty updates a second. */
export const STEP = 1 / 60;

/** Seconds a round lasts; the healthier fighter wins if it runs out. */
export const ROUND_SECONDS = 60;

/** Rounds needed to take the match — best of three. */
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
 * The four moves. Each one lists its startup, active and recovery frames
 * at 60fps, its reach in pixels, and what a clean hit does: damage,
 * knockback, launch, and the meter it builds for the attacker.
 *
 * jab — a fast straight punch, short reach, small damage.
 * kick — a roundhouse: slow to start, long reach, heavy knockback.
 * uppercut — an anti-air rising punch that launches the foe.
 * fireball — a projectile that crosses the whole arena; costs 30 meter.
 */
export const MOVES = {
  jab:       { startup: 5,  active: 4, recovery: 9,  reach: 84,  damage: 4,  knockback: 60,  launch: 0,   height: 'mid',  meter: 6 },
  kick:      { startup: 11, active: 5, recovery: 16, reach: 138, damage: 8,  knockback: 260, launch: 0,   height: 'mid',  meter: 9 },
  uppercut:  { startup: 9,  active: 6, recovery: 20, reach: 76,  damage: 11, knockback: 140, launch: 560, height: 'high', meter: 12 },
  fireball:  { startup: 14, active: 1, recovery: 22, reach: 0,   damage: 9,  knockback: 180, launch: 0,   height: 'mid',  meter: 0 },
};

/** Fireball flight: speed in px/s, radius, and lifetime. */
export const PROJECTILE = {
  speed: 540,
  radius: 16,
  life: 2.2,
};

/** Seconds a fighter is stuck after being hit by each move. */
export const HITSTUN = {
  jab: 0.22,
  kick: 0.34,
  uppercut: 0.42,
  fireball: 0.3,
};

/** Seconds a fighter is stuck after blocking a hit. */
export const BLOCKSTUN = 0.16;

/** Damage a blocked hit still chips through. */
export const CHIP_DAMAGE = 1;

export const PALETTE = {
  // Backdrop and arena.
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
  // Interface.
  panel: 'rgba(16, 10, 18, 0.88)',
  text: '#f5ead9',
  muted: '#b9a3b0',
  gold: '#f2c94c',
  // Fighters.
  kira: '#e5484d',
  kiraDark: '#8f1d2c',
  kiraAccent: '#ffb03a',
  volt: '#3fa7ff',
  voltDark: '#144a8f',
  voltAccent: '#7ef0e0',
  // Bars and sparks.
  hpFull: '#7ddc5f',
  hpMid: '#f2c94c',
  hpLow: '#e5484d',
  meter: '#7ef0e0',
  spark: '#ffe9a8',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Local-storage key for the best match result (this browser only). */
export const BEST_KEY = 'ember-clash.best';
