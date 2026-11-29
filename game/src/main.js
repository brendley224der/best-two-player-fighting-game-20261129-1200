// Boot and the one loop: input is read every frame, the world advances
// in fixed 1/60 s steps, and the renderer paints what is there. The game
// moves between four screens: title, play, paused and match over. Mouse
// clicks on the title buttons (or keys 1 / 2) pick the mode: two players
// on one keyboard, or one player against the CPU.
//
// ?seed=N fixes the match's randomness. ?shot=start|fight|moves|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BLOCK, EVENT_FIREBALL, EVENT_HIT, EVENT_KO, EVENT_ROUND, PHASE_MATCH_END } from './world.js';
import { ACTION_CONFIRM, ACTION_MODE_2P, ACTION_MODE_CPU, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, scene.overlay);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  const input = createInput(canvas, (px, py) => {
    if (screen !== SCREEN_TITLE) return false;
    const logical = renderer.toLogical(px, py);
    const mode = renderer.titleButtonAt(logical.x, logical.y);
    if (!mode) return false;
    audio.unlock();
    world.resetMatch(mode);
    screen = SCREEN_PLAY;
    announce(mode === 'cpu' ? 'You are KIRA. Beat VOLT, the CPU.' : 'Two players. KIRA versus VOLT.');
    return true;
  });

  function announce(message) {
    status.textContent = message;
  }

  function startMatch(mode) {
    audio.unlock();
    world.resetMatch(mode);
    screen = SCREEN_PLAY;
    announce(mode === 'cpu' ? 'You are KIRA. Beat VOLT, the CPU.' : 'Two players. KIRA versus VOLT.');
  }

  function endMatch() {
    screen = SCREEN_OVER;
    const winner = world.state.fighters[world.state.matchWinner];
    if (winner) {
      const score = winner.roundsWon;
      if (score > best) {
        best = score;
        saveBest(best);
      }
      announce(`${winner.name} wins the match, ${world.state.fighters[0].roundsWon} rounds to ${world.state.fighters[1].roundsWon}.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MODE_2P && screen === SCREEN_TITLE) { startMatch('2p'); return; }
    if (actions & ACTION_MODE_CPU && screen === SCREEN_TITLE) { startMatch('cpu'); return; }
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) { startMatch('2p'); return; }
    if (actions & ACTION_CONFIRM && screen === SCREEN_OVER) { startMatch(world.state.mode); return; }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function playSounds(events) {
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_BLOCK) audio.block();
    if (events & EVENT_FIREBALL) audio.fireball();
    if (events & EVENT_KO) audio.ko();
    if (events & EVENT_ROUND) audio.round();
  }

  function step() {
    if (screen !== SCREEN_PLAY) return;
    const presses = input.takePresses();
    const p1 = {
      dir: input.direction(0),
      jump: input.jumpHeld(0),
      block: input.blockHeld(0),
      presses: presses.filter((p) => p.player === 0).map((p) => p.move),
    };
    const p2 = {
      dir: input.direction(1),
      jump: input.jumpHeld(1),
      block: input.blockHeld(1),
      presses: presses.filter((p) => p.player === 1).map((p) => p.move),
    };
    const events = world.step(STEP, [p1, p2]);
    playSounds(events);
    if (world.state.phase === PHASE_MATCH_END && screen === SCREEN_PLAY) endMatch();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    if (screen === SCREEN_TITLE) {
      // The title fighters idle-bob on the title screen, where the world
      // does not step: advance their clocks by one frame each frame, and
      // keep them posed wide apart, clear of the mode buttons.
      world.state.fighters[0].x = 290;
      world.state.fighters[1].x = 990;
      for (const f of world.state.fighters) f.idleTime += 1 / 60;
    }
    renderer.draw(world.state, screen, best, null);
  }

  // Leaving the tab pauses a running match rather than letting the timer run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Clash. Two players on one keyboard, or against the CPU. Press 1 or 2, or click a button.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
