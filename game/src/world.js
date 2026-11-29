// The match: two fighters, rounds, the timer, projectiles, hit sparks
// and the CPU opponent. step() advances one fixed step and returns events
// as bit flags, so the caller can react (sound, announcements) without the
// world knowing about screens.
import { FIELD, FIGHTER, MOVES, PROJECTILE, ROUND_SECONDS, ROUNDS_TO_WIN, STEP } from './config.js';
import { createFighter, STATE_KO } from './fighter.js';

export const EVENT_HIT = 1;
export const EVENT_BLOCK = 2;
export const EVENT_KO = 4;
export const EVENT_ROUND = 8;
export const EVENT_FIREBALL = 16;
export const EVENT_MATCH = 32;

export const PHASE_INTRO = 'intro';
export const PHASE_FIGHT = 'fight';
export const PHASE_ROUND_END = 'roundEnd';
export const PHASE_MATCH_END = 'matchEnd';

const INTRO_SECONDS = 1.6;
const ROUND_END_SECONDS = 2.2;

function boxesOverlap(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

/** A simple CPU brain: walk in, strike in range, block sometimes, jump fireballs. */
function createBrain(random, self, foe) {
  let think = 0;
  let plan = { dir: 0, jump: false, block: false, presses: [] };
  return {
    decide(dt) {
      think -= dt;
      if (think > 0) return plan;
      think = 0.12 + random() * 0.18;
      const gap = foe.x - self.x;
      const dist = Math.abs(gap);
      const toward = gap > 0 ? 1 : -1;
      plan = { dir: 0, jump: false, block: false, presses: [] };
      // Jump a fireball that is about to arrive.
      if (self.onGround && random() < 0.3) plan.jump = true;
      if (dist > MOVES.kick.reach) {
        plan.dir = toward;
        if (dist > 420 && random() < 0.25) plan.presses.push('fireball');
      } else if (dist > MOVES.jab.reach) {
        plan.dir = random() < 0.4 ? toward : 0;
        const roll = random();
        if (roll < 0.45) plan.presses.push('kick');
        else if (roll < 0.65) plan.presses.push('jab');
        else if (roll < 0.75) plan.presses.push('uppercut');
      } else {
        const roll = random();
        if (roll < 0.4) plan.presses.push('jab');
        else if (roll < 0.6) plan.presses.push('kick');
        else if (roll < 0.72) plan.presses.push('uppercut');
        else if (roll < 0.8) plan.presses.push('fireball');
      }
      // Sometimes hold block when the foe is winding up an attack.
      if (foe.state === 'attack' && dist < 200 && random() < 0.5) {
        plan.block = true;
        plan.dir = -toward;
        plan.presses = [];
      }
      if (random() < 0.12) plan.dir = -toward; // spacing step back
      return plan;
    },
  };
}

export function createWorld(random) {
  const fighters = [
    createFighter(0, 'KIRA', { main: '#e5484d', dark: '#8f1d2c', accent: '#ffb03a', skin: '#f0c8a0' }, 380),
    createFighter(1, 'VOLT', { main: '#3fa7ff', dark: '#144a8f', accent: '#7ef0e0', skin: '#d8b28c' }, 900),
  ];
  const brains = [null, createBrain(random, fighters[1], fighters[0])];
  const projectiles = [];
  const particles = [];
  const state = {
    fighters,
    projectiles,
    particles,
    mode: '2p', // '2p' or 'cpu'
    phase: PHASE_INTRO,
    phaseTime: 0,
    round: 1,
    timer: ROUND_SECONDS,
    roundWinner: -1,
    matchWinner: -1,
    shake: 0,
    banner: '',
    bannerSub: '',
  };

  function resetMatch(mode) {
    state.mode = mode;
    state.round = 1;
    state.matchWinner = -1;
    state.roundWinner = -1;
    for (const f of fighters) {
      f.roundsWon = 0;
      f.resetRound(f.index === 0 ? 380 : 900);
    }
    projectiles.length = 0;
    particles.length = 0;
    state.phase = PHASE_INTRO;
    state.phaseTime = 0;
    state.timer = ROUND_SECONDS;
    state.banner = `ROUND ${state.round}`;
    state.bannerSub = 'First to 2 rounds takes the match';
  }

  function startRound() {
    for (const f of fighters) f.resetRound(f.index === 0 ? 380 : 900);
    projectiles.length = 0;
    state.phase = PHASE_INTRO;
    state.phaseTime = 0;
    state.timer = ROUND_SECONDS;
    state.roundWinner = -1;
    state.banner = `ROUND ${state.round}`;
    state.bannerSub = 'First to 2 rounds takes the match';
  }

  function spawnSparks(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const v = speed * (0.4 + random() * 0.8);
      particles.push({
        x, y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 60,
        life: 0.35 + random() * 0.25,
        age: 0,
        color,
        size: 3 + random() * 4,
      });
    }
  }

  function spawnFireball(owner) {
    const dir = owner.facing;
    projectiles.push({
      owner: owner.index,
      x: owner.x + dir * (FIGHTER.width / 2 + PROJECTILE.radius + 6),
      y: owner.y + 62,
      vx: dir * PROJECTILE.speed,
      life: PROJECTILE.life,
      radius: PROJECTILE.radius,
    });
  }

  function endRound(winnerIndex, reason) {
    state.roundWinner = winnerIndex;
    state.phase = PHASE_ROUND_END;
    state.phaseTime = 0;
    const winner = fighters[winnerIndex];
    const loser = fighters[1 - winnerIndex];
    winner.roundsWon += 1;
    loser.knockOut();
    winner.celebrate();
    projectiles.length = 0;
    state.banner = reason === 'time' ? 'TIME UP!' : 'K.O.!';
    state.bannerSub = `${winner.name} takes round ${state.round}`;
  }

  function endMatch() {
    state.matchWinner = state.roundWinner;
    state.phase = PHASE_MATCH_END;
    state.phaseTime = 0;
    state.banner = `${fighters[state.matchWinner].name} WINS!`;
    state.bannerSub = 'Press Space or click for a rematch';
  }

  /** Resolve one attack's live hitbox against the other fighter. */
  function resolveAttacks() {
    let events = 0;
    for (let i = 0; i < 2; i += 1) {
      const attacker = fighters[i];
      const defender = fighters[1 - i];
      if (attacker.state !== 'attack' || !attacker.move || attacker.hasHit) continue;
      const box = attacker.attackBox();
      if (!box) continue;
      const hurt = defender.hurtBox();
      if (!boxesOverlap(box, hurt)) continue;
      attacker.hasHit = true;
      attacker.attackFlash = 0.12;
      const result = defender.takeHit(attacker.move, attacker.x);
      const m = MOVES[attacker.move];
      attacker.meter = Math.min(FIGHTER.maxMeter, attacker.meter + m.meter);
      const hitX = defender.x - defender.facing * 20;
      const hitY = defender.y + 70;
      if (result.blocked) {
        events |= EVENT_BLOCK;
        spawnSparks(hitX, hitY, '#9fb7d8', 8, 220);
      } else {
        events |= EVENT_HIT;
        spawnSparks(hitX, hitY, '#ffe9a8', 16, 380);
        state.shake = attacker.move === 'kick' || attacker.move === 'uppercut' ? 9 : 5;
        if (defender.hp <= 0) events |= EVENT_KO;
      }
    }
    return events;
  }

  function resolveProjectiles(dt) {
    let events = 0;
    for (let i = projectiles.length - 1; i >= 0; i -= 1) {
      const p = projectiles[i];
      p.x += p.vx * dt;
      p.life -= dt;
      if (p.life <= 0 || p.x < 20 || p.x > FIELD.width - 20) {
        projectiles.splice(i, 1);
        continue;
      }
      const defender = fighters[1 - p.owner];
      const hurt = defender.hurtBox();
      const box = { x: p.x - p.radius, y: p.y - p.radius, width: p.radius * 2, height: p.radius * 2 };
      if (!boxesOverlap(box, hurt)) continue;
      projectiles.splice(i, 1);
      const result = defender.takeHit('fireball', p.x - Math.sign(p.vx) * 100);
      if (result.blocked) {
        events |= EVENT_BLOCK;
        spawnSparks(p.x, p.y, '#9fb7d8', 8, 220);
      } else {
        events |= EVENT_HIT;
        spawnSparks(p.x, p.y, '#ffe9a8', 14, 340);
        state.shake = 6;
        if (defender.hp <= 0) events |= EVENT_KO;
      }
    }
    return events;
  }

  /**
   * One fixed step. `controls` is [p1, p2] control objects ({ dir, jump,
   * block, presses }); p2's is ignored in CPU mode. Returns event flags.
   */
  function step(dt, controls) {
    let events = 0;
    state.phaseTime += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 40);

    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 900 * dt;
      if (p.age >= p.life) particles.splice(i, 1);
    }

    if (state.phase === PHASE_INTRO) {
      if (state.phaseTime >= INTRO_SECONDS) {
        state.phase = PHASE_FIGHT;
        state.phaseTime = 0;
        state.banner = 'FIGHT!';
        state.bannerSub = '';
        events |= EVENT_ROUND;
      }
      return events;
    }
    if (state.phase === PHASE_ROUND_END) {
      if (state.phaseTime >= ROUND_END_SECONDS) {
        if (fighters[state.roundWinner].roundsWon >= ROUNDS_TO_WIN) endMatch();
        else {
          state.round += 1;
          startRound();
        }
      }
      return events;
    }
    if (state.phase === PHASE_MATCH_END) return events;

    // PHASE_FIGHT
    state.timer -= dt;
    const [a, b] = fighters;
    // Face each other while both standing.
    if (a.state !== 'ko' && b.state !== 'ko') {
      a.facing = a.x < b.x ? 1 : -1;
      b.facing = b.x < a.x ? 1 : -1;
    }
    // Keep the fighters from walking through each other.
    const minGap = FIGHTER.width - 6;
    if (Math.abs(a.x - b.x) < minGap && a.onGround && b.onGround) {
      const mid = (a.x + b.x) / 2;
      a.x = mid - minGap / 2;
      b.x = mid + minGap / 2;
    }

    const p1 = controls ? controls[0] : { dir: 0, jump: false, block: false, presses: [] };
    let p2 = controls ? controls[1] : { dir: 0, jump: false, block: false, presses: [] };
    if (state.mode === 'cpu') p2 = brains[1].decide(dt);

    const born1 = a.step(dt, p1);
    const born2 = b.step(dt, p2);
    if (born1 === 'fireball') { spawnFireball(a); events |= EVENT_FIREBALL; }
    if (born2 === 'fireball') { spawnFireball(b); events |= EVENT_FIREBALL; }

    events |= resolveAttacks();
    events |= resolveProjectiles(dt);

    if (events & EVENT_KO) {
      const winner = a.hp <= 0 ? 1 : 0;
      endRound(winner, 'ko');
      return events;
    }
    if (state.timer <= 0) {
      state.timer = 0;
      const winner = a.hp === b.hp ? (a.meter >= b.meter ? 0 : 1) : (a.hp > b.hp ? 0 : 1);
      endRound(winner, 'time');
      return events;
    }
    return events;
  }

  resetMatch('2p');
  return { state, resetMatch, startRound, step, fighters, projectiles, particles };
}
