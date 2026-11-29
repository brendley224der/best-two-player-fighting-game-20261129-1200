// One fighter: where it is, how it moves, its health and meter, and the
// move state machine. A move runs through startup frames, then active
// frames while its hitbox is live, then recovery frames; only the active
// window can land a hit, and one swing lands at most once. Blocking is
// holding away from the opponent (or the block key) while on the ground.
import { FIELD, FIGHTER, HITSTUN, BLOCKSTUN, CHIP_DAMAGE, MOVES } from './config.js';

export const STATE_IDLE = 'idle';
export const STATE_WALK = 'walk';
export const STATE_JUMP = 'jump';
export const STATE_BLOCK = 'block';
export const STATE_ATTACK = 'attack';
export const STATE_HIT = 'hit';
export const STATE_KO = 'ko';
export const STATE_WIN = 'win';

/** How many frames a move runs in total. */
function moveFrames(name) {
  const m = MOVES[name];
  return m.startup + m.active + m.recovery;
}

/**
 * Build a fighter. `index` is 0 for the left fighter (KIRA) or 1 for the
 * right (VOLT); `facing` is 1 while it looks right, -1 while it looks left.
 */
export function createFighter(index, name, colors, x) {
  const me = {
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

  function canAct() {
    return me.state !== STATE_ATTACK && me.state !== STATE_HIT && me.state !== STATE_KO;
  }

  function startMove(name) {
    if (!canAct()) return false;
    if (name === 'fireball' && me.meter < FIGHTER.fireballCost) return false;
    if (name !== 'uppercut' && !me.onGround) return false;
    if (name === 'fireball') me.meter -= FIGHTER.fireballCost;
    me.move = name;
    me.moveFrame = 0;
    me.hasHit = false;
    me.state = STATE_ATTACK;
    me.vx = 0;
    return true;
  }

  /** The live hitbox of the current attack, or null while it cannot hit. */
  function attackBox() {
    if (me.state !== STATE_ATTACK || !me.move || me.hasHit) return null;
    const m = MOVES[me.move];
    const frame = me.moveFrame;
    if (frame < m.startup || frame >= m.startup + m.active) return null;
    const front = me.x + me.facing * (FIGHTER.width / 2);
    const x0 = me.facing === 1 ? front : front - m.reach;
    const top = me.move === 'uppercut' ? me.y - 60 : me.y + 34;
    const height = me.move === 'uppercut' ? 150 : 46;
    return { x: x0, y: top, width: m.reach, height };
  }

  /** The body box other attacks test against. */
  function hurtBox() {
    const crouch = me.state === STATE_BLOCK ? 18 : 0;
    return {
      x: me.x - FIGHTER.width / 2,
      y: me.y + crouch,
      width: FIGHTER.width,
      height: FIGHTER.height - crouch,
    };
  }

  // Blocking is a stance, not a direction test: step() only puts a
  // fighter in STATE_BLOCK while it holds away from its opponent (or its
  // block key) on the ground, so the stance alone decides.
  function isBlocking() {
    return me.state === STATE_BLOCK && me.onGround;
  }

  function gainMeter(amount) {
    me.meter = Math.min(FIGHTER.maxMeter, me.meter + amount);
  }

  /** The chip a blocked hit deals, and the stun that follows it. */
  function absorbHit(name) {
    me.hp = Math.max(0, me.hp - CHIP_DAMAGE);
    me.blockStun = BLOCKSTUN;
    gainMeter(FIGHTER.meterPerHitTaken);
    return { blocked: true, damage: CHIP_DAMAGE };
  }

  /** A clean hit: damage, stun, knockback, and a launch for uppercuts. */
  function sufferHit(name, fromX) {
    const m = MOVES[name];
    me.hp = Math.max(0, me.hp - m.damage);
    me.hitStun = HITSTUN[name];
    me.state = STATE_HIT;
    me.move = null;
    me.vx = (me.x < fromX ? -1 : 1) * m.knockback;
    if (m.launch > 0 && me.onGround) {
      me.vy = -m.launch;
      me.onGround = false;
    }
    gainMeter(FIGHTER.meterPerHitTaken);
    return { blocked: false, damage: m.damage };
  }

  function takeHit(name, fromX) {
    if (isBlocking()) return absorbHit(name);
    return sufferHit(name, fromX);
  }

  function knockOut() {
    me.hp = 0;
    me.state = STATE_KO;
    me.move = null;
    me.vx = 0;
    me.vy = 0;
  }

  function celebrate() {
    me.state = STATE_WIN;
    me.move = null;
    me.vx = 0;
  }

  function resetRound(x) {
    me.x = x;
    me.y = FIELD.groundY - FIGHTER.height;
    me.vx = 0;
    me.vy = 0;
    me.facing = me.index === 0 ? 1 : -1;
    me.onGround = true;
    me.state = STATE_IDLE;
    me.move = null;
    me.moveFrame = 0;
    me.hasHit = false;
    me.hitStun = 0;
    me.blockStun = 0;
    me.hp = FIGHTER.maxHp;
    me.meter = 0;
  }

  /** Advance an attack in progress; returns 'fireball' when one is born. */
  function advanceAttack() {
    me.moveFrame += 1;
    const m = MOVES[me.move];
    if (me.move === 'fireball' && me.moveFrame === m.startup && !me.hasHit) {
      me.hasHit = true;
      return 'fireball';
    }
    if (me.moveFrame >= moveFrames(me.move)) {
      me.move = null;
      me.state = STATE_IDLE;
    }
    // No steering while attacking (except a little drift on uppercut).
    if (me.move !== 'uppercut') me.vx = 0;
    return null;
  }

  /** Steer, jump, block and start moves from a control object. */
  function applyControl(control, dt) {
    const dir = control ? control.dir : 0;
    const holdingAway = control ? (dir !== 0 && Math.sign(dir) !== me.facing) : false;
    const wantBlock = control ? (control.block || holdingAway) : false;
    if (wantBlock && me.onGround) {
      me.state = STATE_BLOCK;
      me.vx = 0;
    } else if (me.state === STATE_BLOCK && !wantBlock) {
      me.state = STATE_IDLE;
    } else if (me.onGround) {
      me.state = dir !== 0 ? STATE_WALK : STATE_IDLE;
      me.vx = dir * FIGHTER.walkSpeed;
      if (dir !== 0) me.walkCycle += dt * 10;
    }
    if (control && control.jump && me.onGround && me.state !== STATE_BLOCK) {
      me.vy = -FIGHTER.jumpSpeed;
      me.onGround = false;
      me.state = STATE_JUMP;
    }
    if (control) {
      for (const name of control.presses) {
        if (startMove(name)) break;
      }
    }
  }

  /** Apply gravity and the floor, and keep the fighter in the arena. */
  function integrate(dt) {
    if (!me.onGround) {
      me.vy += FIGHTER.gravity * dt;
      if (me.state !== STATE_ATTACK) me.state = STATE_JUMP;
    }
    me.x += me.vx * dt;
    me.y += me.vy * dt;
    if (me.y >= FIELD.groundY - FIGHTER.height) {
      me.y = FIELD.groundY - FIGHTER.height;
      me.vy = 0;
      me.onGround = true;
      if (me.state === STATE_JUMP) me.state = STATE_IDLE;
    }
    me.x = Math.max(40, Math.min(FIELD.width - 40, me.x));
  }

  /**
   * One fixed step. `control` is { dir, jump, block, presses } for a
   * human player, or null when the fighter is driven by the AI (the world
   * calls startMove and sets vx itself). Returns 'fireball' on the frame
   * a fireball leaves the fighter's hands.
   */
  function step(dt, control) {
    me.idleTime += dt;
    if (me.attackFlash > 0) me.attackFlash -= dt;
    if (me.state === STATE_KO || me.state === STATE_WIN) {
      me.vx = 0;
      return null;
    }
    if (me.hitStun > 0) {
      me.hitStun -= dt;
      if (me.hitStun <= 0 && me.state === STATE_HIT) me.state = STATE_IDLE;
    }
    if (me.blockStun > 0) me.blockStun -= dt;

    // An attack's timeline advances on its own; a fireball is born at the
    // end of its startup, when the hands come together.
    if (me.state === STATE_ATTACK && me.move) {
      const born = advanceAttack();
      if (born) return born;
    } else if (me.hitStun <= 0 && me.blockStun <= 0) {
      applyControl(control, dt);
    }

    integrate(dt);
    return null;
  }

  Object.assign(me, {
    startMove, attackBox, hurtBox, takeHit, knockOut, celebrate, resetRound, step,
  });
  return me;
}
