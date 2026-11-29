// Keyboard and mouse input. Held keys steer a fighter; one-shot presses
// (attacks, mode picks, pause) are queued as flags and taken once by the
// loop, so a press between two frames is never lost or counted twice.
// Player 1: A/D move, W jump, S block, F jab, G kick, H uppercut, J fireball.
// Player 2: arrows move/jump, Down block, , jab, . kick, / uppercut, Right Shift fireball.
// Mouse: click the title-screen buttons, or click anywhere to confirm.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MODE_2P = 4;
export const ACTION_MODE_CPU = 8;

/**
 * What each key does: [player, kind, value]. kind 'steer' moves the
 * fighter, 'jump' and 'block' are held, 'move' queues one attack press.
 */
const KEYS = {
  KeyA: [0, 'steer', -1],
  KeyD: [0, 'steer', 1],
  KeyW: [0, 'jump', true],
  KeyS: [0, 'block', true],
  KeyF: [0, 'move', 'jab'],
  KeyG: [0, 'move', 'kick'],
  KeyH: [0, 'move', 'uppercut'],
  KeyJ: [0, 'move', 'fireball'],
  ArrowLeft: [1, 'steer', -1],
  ArrowRight: [1, 'steer', 1],
  ArrowUp: [1, 'jump', true],
  ArrowDown: [1, 'block', true],
  Comma: [1, 'move', 'jab'],
  Period: [1, 'move', 'kick'],
  Slash: [1, 'move', 'uppercut'],
  ShiftRight: [1, 'move', 'fireball'],
};

const CONFIRM_KEYS = ['Space', 'Enter'];
const PAUSE_KEYS = ['KeyP', 'Escape'];
const MODE_2P_KEYS = ['Digit1'];
const MODE_CPU_KEYS = ['Digit2'];

/** A press is one frame of a named move for a named player. */
function makePressQueue() {
  const queue = [];
  return {
    push(player, move) { queue.push({ player, move }); },
    take() { return queue.splice(0, queue.length); },
  };
}

export function createInput(canvas, onButton) {
  const held = new Set();
  let actions = 0;
  const presses = makePressQueue();

  function keyAction(code) {
    if (CONFIRM_KEYS.includes(code)) return ACTION_CONFIRM;
    if (PAUSE_KEYS.includes(code)) return ACTION_PAUSE;
    if (MODE_2P_KEYS.includes(code)) return ACTION_MODE_2P;
    if (MODE_CPU_KEYS.includes(code)) return ACTION_MODE_CPU;
    return 0;
  }

  window.addEventListener('keydown', (event) => {
    const code = event.code;
    const action = keyAction(code);
    if (action) {
      if (!event.repeat) actions |= action;
    } else {
      held.add(code);
      const entry = KEYS[code];
      if (entry && entry[1] === 'move' && !event.repeat) presses.push(entry[0], entry[2]);
    }
    if (action || KEYS[code] || code === 'Space') event.preventDefault();
  });
  window.addEventListener('keyup', (event) => { held.delete(event.code); });
  window.addEventListener('blur', () => { held.clear(); });

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (canvas.width / rect.width);
    const y = (event.clientY - rect.top) * (canvas.height / rect.height);
    if (onButton && onButton(x, y)) return;
    actions |= ACTION_CONFIRM;
  });

  function heldValue(player, kind) {
    for (const code of held) {
      const entry = KEYS[code];
      if (entry && entry[0] === player && entry[1] === kind) return entry[2];
    }
    return kind === 'steer' ? 0 : false;
  }

  return {
    /** -1 left, 1 right, 0 still, for a player (0 or 1). */
    direction(player) {
      let dir = 0;
      for (const code of held) {
        const entry = KEYS[code];
        if (entry && entry[0] === player && entry[1] === 'steer') dir += entry[2];
      }
      return Math.max(-1, Math.min(1, dir));
    },
    jumpHeld(player) { return Boolean(heldValue(player, 'jump')); },
    blockHeld(player) { return Boolean(heldValue(player, 'block')); },
    takePresses() { return presses.take(); },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
