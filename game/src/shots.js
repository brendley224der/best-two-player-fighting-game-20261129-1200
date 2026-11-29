// The screenshot scenes behind ?shot=start|fight|moves|end. Each one
// stages a real match state with the game's own rules (no hand-drawn
// frames), so the screenshots are renders of the game itself and the same
// seed always gives the same frame.
import { FIELD, STEP } from './config.js';
import { PHASE_FIGHT, PHASE_ROUND_END } from './world.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** A short scripted bout: both fighters walk in and trade blows. */
function spar(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const t = i * STEP;
    // Walk toward each other for the first second, then fight.
    const closing = t < 1;
    const pressesA = [];
    const pressesB = [];
    if (!closing) {
      const cycle = Math.floor(t * 2) % 4;
      if (cycle === 0) pressesA.push('jab');
      if (cycle === 1) pressesB.push('kick');
      if (cycle === 2) pressesA.push('kick');
      if (cycle === 3) pressesB.push('jab');
    }
    world.step(STEP, [
      { dir: closing ? 1 : 0, jump: false, block: false, presses: pressesA },
      { dir: closing ? -1 : 0, jump: false, block: false, presses: pressesB },
    ]);
    if (world.state.phase !== PHASE_FIGHT) break;
  }
}

function stageTitle(world) {
  const [a, b] = world.fighters;
  // Title screen: fighters posed wide apart, clear of the mode buttons.
  a.x = 290; b.x = 990;
  a.facing = 1; b.facing = -1;
  a.idleTime = 0.4; b.idleTime = 1.1;
  return { screen: SCREEN_TITLE, best: 0, overlay: null };
}

function stageFight(world) {
  const [a, b] = world.fighters;
  // Skip the intro, then fight for a few seconds.
  world.state.phase = PHASE_FIGHT;
  world.state.phaseTime = 1;
  world.state.banner = '';
  spar(world, 4.5);
  a.hp = Math.max(a.hp, 62);
  b.hp = Math.max(b.hp, 58);
  return { screen: SCREEN_PLAY, best: 0, overlay: null };
}

function stageMoves(world) {
  const [a, b] = world.fighters;
  // Kick range + fireball: KIRA mid-kick at full reach, VOLT blocking,
  // a fireball crossing the arena, reach arcs drawn over it.
  world.state.phase = PHASE_FIGHT;
  world.state.phaseTime = 1;
  world.state.banner = '';
  world.state.timer = 52;
  a.x = 520; b.x = 640;
  a.facing = 1; b.facing = -1;
  a.hp = 78; b.hp = 64;
  a.meter = 55; b.meter = 80;
  a.startMove('kick');
  a.moveFrame = 12; // inside the active window, leg fully out
  b.state = 'block';
  world.state.projectiles.push({
    owner: 1, x: 980, y: a.y + 62, vx: -540, life: 2.2, radius: 16,
  });
  world.state.particles.push(
    { x: 640, y: 480, vx: 120, vy: -80, life: 0.4, age: 0.1, color: '#ffe9a8', size: 5 },
    { x: 660, y: 500, vx: -90, vy: -120, life: 0.4, age: 0.05, color: '#ffe9a8', size: 4 },
  );
  return { screen: SCREEN_PLAY, best: 0, overlay: 'moves' };
}

function stageEnd(world) {
  const [a, b] = world.fighters;
  // Round over, K.O. banner, winner celebrating, loser on the floor.
  world.state.phase = PHASE_ROUND_END;
  world.state.phaseTime = 0.6;
  world.state.banner = 'K.O.!';
  world.state.bannerSub = 'KIRA takes round 1';
  world.state.roundWinner = 0;
  a.roundsWon = 1;
  a.hp = 41;
  b.hp = 0;
  a.x = 560; b.x = 760;
  a.facing = 1; b.facing = -1;
  a.state = 'win';
  b.state = 'ko';
  // SCREEN_PLAY, not over: the round-end banner ("K.O.!") is what this
  // shot must show; the match-over panel belongs to a finished match.
  return { screen: SCREEN_PLAY, best: 0, overlay: null };
}

/**
 * Set `world` to the named scene and return the screen to draw, the best
 * score to show, and an optional render overlay ('moves' draws the reach
 * guide). Scenes: start (title, both fighters posed), fight (mid-round
 * brawl), moves (kick at range + fireball in flight, with reach arcs),
 * end (K.O., winner standing, loser down).
 */
export function stageShot(name, world) {
  world.resetMatch('2p');
  if (name === 'fight') return stageFight(world);
  if (name === 'moves') return stageMoves(world);
  if (name === 'end') return stageEnd(world);
  return stageTitle(world);
}
