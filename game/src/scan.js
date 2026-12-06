// The survey scan: one expanding ring that answers a question — what is out
// there? A scan costs fuel, needs its cooldown, and reveals every hidden site
// inside its radius. The ring itself is drawn by the renderer from this state.

import { SCAN } from './config.js';

export function createScan() {
  const scan = {
    /** Seconds since the last scan; starts ready. */
    cooldown: 0,
    /** Seconds the current ring has been expanding, or -1 when idle. */
    ringAge: -1,
    /** Where the last ring was centred. */
    x: 0,
    y: 0,
  };

  return {
    state: scan,
    reset() {
      scan.cooldown = 0;
      scan.ringAge = -1;
    },
    ready() {
      return scan.cooldown <= 0;
    },
    /** Try to fire: returns true when a ring goes out. */
    fire(x, y) {
      if (scan.cooldown > 0) return false;
      scan.cooldown = SCAN.cooldown;
      scan.ringAge = 0;
      scan.x = x;
      scan.y = y;
      return true;
    },
    step(dt) {
      if (scan.cooldown > 0) scan.cooldown = Math.max(0, scan.cooldown - dt);
      if (scan.ringAge >= 0) {
        scan.ringAge += dt;
        if (scan.ringAge > SCAN.ringTime) scan.ringAge = -1;
      }
    },
    /** Current ring radius in px, or -1 when no ring is out. */
    ringRadius() {
      if (scan.ringAge < 0) return -1;
      const t = scan.ringAge / SCAN.ringTime;
      return SCAN.radius * (1 - (1 - t) * (1 - t));
    },
  };
}
