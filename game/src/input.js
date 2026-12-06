// Keyboard and pointer input. Held keys steer and burn; one-shot presses
// (start, pause, scan, rescue, mute) are queued as bit flags and taken once by
// the loop, so a press between two frames is never lost or counted twice.
// Clicks carry their canvas position so the HUD buttons can answer them.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SCAN = 4;
export const ACTION_RESCUE = 8;
export const ACTION_MUTE = 16;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const THRUST = new Set(['ArrowUp', 'KeyW']);
const BRAKE = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const SCAN = new Set(['KeyE']);
const RESCUE = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas) {
  let left = false;
  let right = false;
  let thrust = false;
  let brake = false;
  let actions = 0;
  const clicks = [];

  function press(event) {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (THRUST.has(event.code)) thrust = true;
    else if (BRAKE.has(event.code)) brake = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (SCAN.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SCAN;
    } else if (RESCUE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESCUE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  }

  function release(event) {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (THRUST.has(event.code)) thrust = false;
    else if (BRAKE.has(event.code)) brake = false;
  }

  window.addEventListener('keydown', press);
  window.addEventListener('keyup', release);
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    thrust = false;
    brake = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    clicks.push({ x: event.clientX - rect.left, y: event.clientY - rect.top });
    actions |= ACTION_CONFIRM;
  });

  return {
    /** -1 for left, 1 for right, 0 for neither or both. */
    turn() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    thrusting() {
      return thrust;
    },
    braking() {
      return brake;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Click positions since the last call, in canvas CSS pixels. */
    takeClicks() {
      if (clicks.length === 0) return clicks;
      const taken = clicks.slice();
      clicks.length = 0;
      return taken;
    },
  };
}
