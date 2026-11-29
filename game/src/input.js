// Keyboard and mouse input. Held keys steer a fighter; one-shot presses
// (attacks, jump, start, pause) are queued and taken once by the loop, so
// a press between two frames is never lost or counted twice.
// Player 1: A/D move, W jump, S block, F jab, G kick, H uppercut, J fireball.
// Player 2: arrows move/jump, Down block, , jab, . kick, / uppercut, Right Shift fireball.
// Mouse: click the title-screen buttons, or click anywhere to confirm.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MODE_2P = 4;
export const ACTION_MODE_CPU = 8;

// [code, player, kind, value]: kind 'move' queues an attack press,
// 'jump' and 'block' are held keys, 'dir' steers.
const KEYMAP = [
  ['KeyA', 0, 'dir', -1], ['KeyD', 0, 'dir', 1],
  ['KeyW', 0, 'jump', true], ['KeyS', 0, 'block', true],
  ['KeyF', 0, 'move', 'jab'], ['KeyG', 0, 'move', 'kick'],
  ['KeyH', 0, 'move', 'uppercut'], ['KeyJ', 0, 'move', 'fireball'],
  ['ArrowLeft', 1, 'dir', -1], ['ArrowRight', 1, 'dir', 1],
  ['ArrowUp', 1, 'jump', true], ['ArrowDown', 1, 'block', true],
  ['Comma', 1, 'move', 'jab'], ['Period', 1, 'move', 'kick'],
  ['Slash', 1, 'move', 'uppercut'], ['ShiftRight', 1, 'move', 'fireball'],
];
const BY_CODE = new Map(KEYMAP.map((row) => [row[0], row]));

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MODE_2P = new Set(['Digit1']);
const MODE_CPU = new Set(['Digit2']);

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

  window.addEventListener('keydown', (event) => {
    const code = event.code;
    if (CONFIRM.has(code)) { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else if (PAUSE.has(code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else if (MODE_2P.has(code)) { if (!event.repeat) actions |= ACTION_MODE_2P; }
    else if (MODE_CPU.has(code)) { if (!event.repeat) actions |= ACTION_MODE_CPU; }
    else {
      held.add(code);
      const entry = BY_CODE.get(code);
      if (entry && entry[2] === 'move' && !event.repeat) presses.push(entry[1], entry[3]);
    }
    if (BY_CODE.has(code) || CONFIRM.has(code) || code === 'Space') event.preventDefault();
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

  function heldKind(player, kind) {
    for (const code of held) {
      const entry = BY_CODE.get(code);
      if (entry && entry[1] === player && entry[2] === kind) return entry[3];
    }
    return kind === 'dir' ? 0 : false;
  }

  return {
    /** -1 left, 1 right, 0 still, for a player (0 or 1). */
    direction(player) {
      let dir = 0;
      for (const code of held) {
        const entry = BY_CODE.get(code);
        if (entry && entry[1] === player && entry[2] === 'dir') dir += entry[3];
      }
      return Math.max(-1, Math.min(1, dir));
    },
    jumpHeld(player) { return Boolean(heldKind(player, 'jump')); },
    blockHeld(player) { return Boolean(heldKind(player, 'block')); },
    takePresses() { return presses.take(); },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
