// One fighter: position, physics, health, meter, and the move state
// machine. A move runs startup frames, then active frames (its hitbox is
// live), then recovery frames; only the active window can land a hit, and
// a swing can hit once. Blocking means holding away from the opponent
// (or the block key) while on the ground.
import { FIELD, FIGHTER, HITSTUN, BLOCKSTUN, CHIP_DAMAGE, MOVES } from './config.js';

export const STATE_IDLE = 'idle';
export const STATE_WALK = 'walk';
export const STATE_JUMP = 'jump';
export const STATE_BLOCK = 'block';
export const STATE_ATTACK = 'attack';
export const STATE_HIT = 'hit';
export const STATE_KO = 'ko';
export const STATE_WIN = 'win';

/** Frames per second the move timelines count in. */
const FRAME = 1 / 60;

function moveLength(moveName) {
  const m = MOVES[moveName];
  return m.startup + m.active + m.recovery;
}

/**
 * Create a fighter. `index` is 0 (left, KIRA) or 1 (right, VOLT).
 * `facing` is 1 while the fighter looks right, -1 while it looks left.
 */
export function createFighter(index, name, colors, x) {
  const f = {
    index,
    name,
    colors,
    x,
    y: FIELD.groundY - FIGHTER.height,
    vx: 0,
    vy: 0,
    facing: index === 0 ? 1 : -1,
    onGround: true,
    state: STATE_IDLE,
    move: null,
    moveFrame: 0,
    hasHit: false,
    hitStun: 0,
    blockStun: 0,
    hp: FIGHTER.maxHp,
    meter: 0,
    roundsWon: 0,
    walkCycle: 0,
    idleTime: 0,
    attackFlash: 0,
  };

  function beginMove(moveName) {
    const move = MOVES[moveName];
    if (moveName === 'fireball' && f.meter < FIGHTER.fireballCost) return false;
    if (f.state === STATE_ATTACK || f.state === STATE_HIT || f.state === STATE_KO) return false;
    if (moveName !== 'uppercut' && !f.onGround) return false;
    if (moveName === 'fireball') f.meter -= FIGHTER.fireballCost;
    f.move = moveName;
    f.moveFrame = 0;
    f.hasHit = false;
    f.state = STATE_ATTACK;
    f.vx = 0;
    return true;
  }

  /** The live hitbox of the current attack, or null while it cannot hit. */
  function attackBox() {
    if (f.state !== STATE_ATTACK || !f.move) return null;
    const m = MOVES[f.move];
    const frame = f.moveFrame;
    if (frame < m.startup || frame >= m.startup + m.active || f.hasHit) return null;
    const front = f.x + f.facing * (FIGHTER.width / 2);
    const x0 = f.facing === 1 ? front : front - m.reach;
    const top = f.move === 'uppercut' ? f.y - 60 : f.y + 34;
    return { x: x0, y: top, width: m.reach, height: f.move === 'uppercut' ? 150 : 46 };
  }

  /** The body box other attacks test against. */
  function hurtBox() {
    const crouch = f.state === STATE_BLOCK ? 18 : 0;
    return {
      x: f.x - FIGHTER.width / 2,
      y: f.y + crouch,
      width: FIGHTER.width,
      height: FIGHTER.height - crouch,
    };
  }

  // Blocking is a stance, not a direction test: step() only puts a
  // fighter in STATE_BLOCK while it holds away from its opponent (or its
  // block key) on the ground, so the stance alone decides.
  function isBlocking() {
    return f.state === STATE_BLOCK && f.onGround;
  }

  function takeHit(moveName, fromX) {
    const m = MOVES[moveName];
    if (isBlocking()) {
      f.hp = Math.max(0, f.hp - CHIP_DAMAGE);
      f.blockStun = BLOCKSTUN;
      f.meter = Math.min(FIGHTER.maxMeter, f.meter + FIGHTER.meterPerHitTaken);
      return { blocked: true, damage: CHIP_DAMAGE };
    }
    f.hp = Math.max(0, f.hp - m.damage);
    f.hitStun = HITSTUN[moveName];
    f.state = STATE_HIT;
    f.move = null;
    f.vx = (f.x < fromX ? -1 : 1) * m.knockback;
    if (m.launch > 0 && f.onGround) {
      f.vy = -m.launch;
      f.onGround = false;
    }
    f.meter = Math.min(FIGHTER.maxMeter, f.meter + FIGHTER.meterPerHitTaken);
    return { blocked: false, damage: m.damage };
  }

  function knockOut() {
    f.hp = 0;
    f.state = STATE_KO;
    f.move = null;
    f.vx = 0;
    f.vy = 0;
  }

  function celebrate() {
    f.state = STATE_WIN;
    f.move = null;
    f.vx = 0;
  }

  function resetRound(x) {
    f.x = x;
    f.y = FIELD.groundY - FIGHTER.height;
    f.vx = 0;
    f.vy = 0;
    f.facing = f.index === 0 ? 1 : -1;
    f.onGround = true;
    f.state = STATE_IDLE;
    f.move = null;
    f.moveFrame = 0;
    f.hasHit = false;
    f.hitStun = 0;
    f.blockStun = 0;
    f.hp = FIGHTER.maxHp;
    f.meter = 0;
  }

  /**
   * One fixed step. `control` is { dir, jump, block, presses } for a
   * human player, or null when the fighter is driven by the AI (the world
   * calls beginMove and sets vx itself). Returns 'fireball' on the frame
   * a fireball leaves the fighter's hands.
   */
  function step(dt, control) {
    f.idleTime += dt;
    if (f.attackFlash > 0) f.attackFlash -= dt;
    if (f.state === STATE_KO || f.state === STATE_WIN) {
      f.vx = 0;
      return null;
    }
    if (f.hitStun > 0) {
      f.hitStun -= dt;
      if (f.hitStun <= 0 && f.state === STATE_HIT) f.state = STATE_IDLE;
    }
    if (f.blockStun > 0) f.blockStun -= dt;

    // An attack's timeline advances on its own; a fireball is born at the
    // end of its startup, when the hands come together.
    if (f.state === STATE_ATTACK && f.move) {
      f.moveFrame += 1;
      const m = MOVES[f.move];
      if (f.move === 'fireball' && f.moveFrame === m.startup && !f.hasHit) {
        f.hasHit = true;
        return 'fireball';
      }
      if (f.moveFrame >= moveLength(f.move)) {
        f.move = null;
        f.state = STATE_IDLE;
      }
      // No steering while attacking (except a little drift on uppercut).
      if (f.move !== 'uppercut') f.vx = 0;
    } else if (f.hitStun <= 0 && f.blockStun <= 0) {
      const dir = control ? control.dir : 0;
      const away = control ? (dir !== 0 && Math.sign(dir) !== f.facing) : false;
      const wantBlock = control ? (control.block || away) : false;
      if (wantBlock && f.onGround) {
        f.state = STATE_BLOCK;
        f.vx = 0;
      } else if (f.state === STATE_BLOCK && !wantBlock) {
        f.state = STATE_IDLE;
      } else if (f.onGround) {
        f.state = dir !== 0 ? STATE_WALK : STATE_IDLE;
        f.vx = dir * FIGHTER.walkSpeed;
        if (dir !== 0) f.walkCycle += dt * 10;
      }
      if (control && control.jump && f.onGround && f.state !== STATE_BLOCK) {
        f.vy = -FIGHTER.jumpSpeed;
        f.onGround = false;
        f.state = STATE_JUMP;
      }
      if (control) {
        for (const moveName of control.presses) {
          if (beginMove(moveName)) break;
        }
      }
    }

    if (!f.onGround) {
      f.vy += FIGHTER.gravity * dt;
      f.state = f.state === STATE_ATTACK ? f.state : STATE_JUMP;
    }
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (f.y >= FIELD.groundY - FIGHTER.height) {
      f.y = FIELD.groundY - FIGHTER.height;
      f.vy = 0;
      f.onGround = true;
      if (f.state === STATE_JUMP) f.state = STATE_IDLE;
    }
    f.x = Math.max(40, Math.min(FIELD.width - 40, f.x));
    return null;
  }

  Object.assign(f, {
    startMove: beginMove, attackBox, hurtBox, takeHit, knockOut, celebrate, resetRound, step,
  });
  return f;
}
