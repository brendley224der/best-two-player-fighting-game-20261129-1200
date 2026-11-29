// The match: two fighters, rounds, the timer, projectiles, hit sparks
// and the CPU opponent. step() advances one fixed step and returns event
// flags, so the caller can react (sound, announcements) without the world
// knowing about screens.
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

/** Seconds the "ROUND 1" banner shows before the fight starts. */
const INTRO_SECONDS = 1.6;

/** Seconds the "K.O.!" banner shows before the next round. */
const ROUND_END_SECONDS = 2.2;

/** Do two axis-aligned boxes overlap? */
function rectsHit(a, b) {
  const xOverlap = a.x < b.x + b.width && a.x + a.width > b.x;
  const yOverlap = a.y < b.y + b.height && a.y + a.height > b.y;
  return xOverlap && yOverlap;
}

/**
 * A simple CPU brain: walk in, strike when in range, block when the foe
 * winds up, jump fireballs. It rethinks every tenth of a second or so.
 */
function createBrain(random, self, foe) {
  let think = 0;
  let plan = { dir: 0, jump: false, block: false, presses: [] };
  function rethink() {
    const gap = foe.x - self.x;
    const dist = Math.abs(gap);
    const toward = gap > 0 ? 1 : -1;
    const next = { dir: 0, jump: false, block: false, presses: [] };
    if (self.onGround && random() < 0.3) next.jump = true;
    if (dist > MOVES.kick.reach) {
      next.dir = toward;
      if (dist > 420 && random() < 0.25) next.presses.push('fireball');
    } else {
      const roll = random();
      if (dist > MOVES.jab.reach) {
        next.dir = random() < 0.4 ? toward : 0;
        if (roll < 0.45) next.presses.push('kick');
        else if (roll < 0.65) next.presses.push('jab');
        else if (roll < 0.75) next.presses.push('uppercut');
      } else if (roll < 0.4) next.presses.push('jab');
      else if (roll < 0.6) next.presses.push('kick');
      else if (roll < 0.72) next.presses.push('uppercut');
      else if (roll < 0.8) next.presses.push('fireball');
    }
    // Sometimes hold block when the foe is winding up an attack.
    if (foe.state === 'attack' && dist < 200 && random() < 0.5) {
      next.block = true;
      next.dir = -toward;
      next.presses = [];
    }
    if (random() < 0.12) next.dir = -toward; // spacing step back
    return next;
  }
  return {
    decide(dt) {
      think -= dt;
      if (think > 0) return plan;
      think = 0.12 + random() * 0.18;
      plan = rethink();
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

  /** Put both fighters back at their starting marks for a round. */
  function placeFighters() {
    for (const f of fighters) f.resetRound(f.index === 0 ? 380 : 900);
  }

  function beginBanner() {
    state.banner = `ROUND ${state.round}`;
    state.bannerSub = 'First to 2 rounds takes the match';
  }

  function resetMatch(mode) {
    state.mode = mode;
    state.round = 1;
    state.matchWinner = -1;
    state.roundWinner = -1;
    for (const f of fighters) f.roundsWon = 0;
    placeFighters();
    projectiles.length = 0;
    particles.length = 0;
    state.phase = PHASE_INTRO;
    state.phaseTime = 0;
    state.timer = ROUND_SECONDS;
    beginBanner();
  }

  function startRound() {
    placeFighters();
    projectiles.length = 0;
    state.phase = PHASE_INTRO;
    state.phaseTime = 0;
    state.timer = ROUND_SECONDS;
    state.roundWinner = -1;
    beginBanner();
  }

  /** Burst of particles at (x, y) in one colour. */
  function burst(x, y, color, count, speed) {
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

  function launchFireball(owner) {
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

  /** Test every live attack hitbox against the other fighter. */
  function testMelee() {
    let events = 0;
    for (let i = 0; i < 2; i += 1) {
      const attacker = fighters[i];
      const defender = fighters[1 - i];
      if (attacker.state !== 'attack' || !attacker.move || attacker.hasHit) continue;
      const box = attacker.attackBox();
      if (!box || !rectsHit(box, defender.hurtBox())) continue;
      events |= landHit(attacker, defender, attacker.move, attacker.x);
    }
    return events;
  }

  /**
   * One hit landing: mark the swing spent, deal the damage, build the
   * attacker's meter, and burst sparks at the impact point. Returns the
   * event flags the hit raises.
   */
  function landHit(attacker, defender, moveName, fromX) {
    attacker.hasHit = true;
    attacker.attackFlash = 0.12;
    const result = defender.takeHit(moveName, fromX);
    const m = MOVES[moveName];
    attacker.meter = Math.min(FIGHTER.maxMeter, attacker.meter + m.meter);
    const hitX = defender.x - defender.facing * 20;
    const hitY = defender.y + 70;
    if (result.blocked) {
      burst(hitX, hitY, '#9fb7d8', 8, 220);
      return EVENT_BLOCK;
    }
    burst(hitX, hitY, '#ffe9a8', 16, 380);
    const heavy = moveName === 'kick' || moveName === 'uppercut';
    state.shake = heavy ? 9 : 5;
    return EVENT_HIT | (defender.hp <= 0 ? EVENT_KO : 0);
  }

  /** A fireball landing: no meter for its owner, a lighter burst. */
  function landProjectile(p, defender) {
    const result = defender.takeHit('fireball', p.x - Math.sign(p.vx) * 100);
    if (result.blocked) {
      burst(p.x, p.y, '#9fb7d8', 8, 220);
      return EVENT_BLOCK;
    }
    burst(p.x, p.y, '#ffe9a8', 14, 340);
    state.shake = 6;
    return EVENT_HIT | (defender.hp <= 0 ? EVENT_KO : 0);
  }

  /** Move every fireball and test it against the fighter it can hit. */
  function testFireballs(dt) {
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
      const box = { x: p.x - p.radius, y: p.y - p.radius, width: p.radius * 2, height: p.radius * 2 };
      if (!rectsHit(box, defender.hurtBox())) continue;
      projectiles.splice(i, 1);
      events |= landProjectile(p, defender);
    }
    return events;
  }

  /** Age and move particles; drop the dead ones. */
  function ageParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 900 * dt;
      if (p.age >= p.life) particles.splice(i, 1);
    }
  }

  /** Face each other, and keep the fighters from walking through each other. */
  function separate() {
    const [a, b] = fighters;
    if (a.state !== 'ko' && b.state !== 'ko') {
      a.facing = a.x < b.x ? 1 : -1;
      b.facing = b.x < a.x ? 1 : -1;
    }
    const minGap = FIGHTER.width - 6;
    if (Math.abs(a.x - b.x) < minGap && a.onGround && b.onGround) {
      const mid = (a.x + b.x) / 2;
      a.x = mid - minGap / 2;
      b.x = mid + minGap / 2;
    }
  }

  /**
   * One fixed step. `controls` is [p1, p2] control objects ({ dir, jump,
   * block, presses }); p2's is ignored in CPU mode. Returns event flags.
   */
  function step(dt, controls) {
    let events = 0;
    state.phaseTime += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 40);
    ageParticles(dt);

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
    separate();

    const p1 = controls ? controls[0] : { dir: 0, jump: false, block: false, presses: [] };
    let p2 = controls ? controls[1] : { dir: 0, jump: false, block: false, presses: [] };
    if (state.mode === 'cpu') p2 = brains[1].decide(dt);

    const born1 = a.step(dt, p1);
    const born2 = b.step(dt, p2);
    if (born1 === 'fireball') { launchFireball(a); events |= EVENT_FIREBALL; }
    if (born2 === 'fireball') { launchFireball(b); events |= EVENT_FIREBALL; }

    events |= testMelee();
    events |= testFireballs(dt);

    if (events & EVENT_KO) {
      endRound(a.hp <= 0 ? 1 : 0, 'ko');
      return events;
    }
    if (state.timer <= 0) {
      state.timer = 0;
      let winner;
      if (a.hp === b.hp) winner = a.meter >= b.meter ? 0 : 1;
      else winner = a.hp > b.hp ? 0 : 1;
      endRound(winner, 'time');
      return events;
    }
    return events;
  }

  resetMatch('2p');
  return { state, resetMatch, startRound, step, fighters, projectiles, particles };
}
