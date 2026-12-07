// Keyboard and pointer input. Held keys steer and thrust; one-shot presses (scan,
// mine, map, log, pause, confirm) are queued as bit flags and taken once by the loop,
// so a press between two frames is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;
export const ACTION_MINE = 8;
export const ACTION_MAP = 16;
export const ACTION_LOG = 32;
export const ACTION_RESTART = 64;

const THRUST = new Set(['KeyW', 'ArrowUp']);
const TURN_LEFT = new Set(['KeyA', 'ArrowLeft']);
const TURN_RIGHT = new Set(['KeyD', 'ArrowRight']);
const BRAKE = new Set(['KeyS', 'ArrowDown']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const SCAN = new Set(['KeyE']);
const MINE = new Set(['KeyH']);
const MAP = new Set(['KeyM']);
const LOG = new Set(['KeyL']);
const RESTART = new Set(['KeyR']);

export function createInput(target) {
  let thrust = false;
  let left = false;
  let right = false;
  let brake = false;
  let mineHeld = false;
  let actions = 0;
  let click = null;

  window.addEventListener('keydown', (event) => {
    if (THRUST.has(event.code)) thrust = true;
    else if (TURN_LEFT.has(event.code)) left = true;
    else if (TURN_RIGHT.has(event.code)) right = true;
    else if (BRAKE.has(event.code)) brake = true;
    else if (CONFIRM.has(event.code)) { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else if (PAUSE.has(event.code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else if (SCAN.has(event.code)) { if (!event.repeat) actions |= ACTION_SCAN; }
    else if (MINE.has(event.code)) { mineHeld = true; if (!event.repeat) actions |= ACTION_MINE; }
    else if (MAP.has(event.code)) { if (!event.repeat) actions |= ACTION_MAP; }
    else if (LOG.has(event.code)) { if (!event.repeat) actions |= ACTION_LOG; }
    else if (RESTART.has(event.code)) { if (!event.repeat) actions |= ACTION_RESTART; }
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (THRUST.has(event.code)) thrust = false;
    else if (TURN_LEFT.has(event.code)) left = false;
    else if (TURN_RIGHT.has(event.code)) right = false;
    else if (BRAKE.has(event.code)) brake = false;
    else if (MINE.has(event.code)) mineHeld = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything.
  window.addEventListener('blur', () => {
    thrust = false; left = false; right = false; brake = false; mineHeld = false;
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    click = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    actions |= ACTION_CONFIRM;
  });

  return {
    thrust: () => thrust,
    turn: () => (right ? 1 : 0) - (left ? 1 : 0),
    brake: () => brake,
    mineHeld: () => mineHeld,
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last pointer click (canvas pixels), consumed once. */
    takeClick() {
      const c = click;
      click = null;
      return c;
    },
  };
}
