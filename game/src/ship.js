// The salvage ship: position, velocity and heading, with inertia. Thrust
// accelerates along the nose, drag bleeds speed slowly, and braking fires the
// reverse thrusters. The ship has no idea about screens or scoring; it just
// flies, burns fuel and takes hits.

import { SHIP } from './config.js';

export function createShip(x, y, angle) {
  const ship = {
    x,
    y,
    vx: 0,
    vy: 0,
    angle,
    /** 0..1 flame strength this frame, for the renderer. */
    flame: 0,
    invulnerable: 0,
  };

  return {
    state: ship,
    reset(nextX, nextY, nextAngle) {
      ship.x = nextX;
      ship.y = nextY;
      ship.vx = 0;
      ship.vy = 0;
      ship.angle = nextAngle;
      ship.flame = 0;
      ship.invulnerable = 0;
    },
    /**
     * One fixed step. Returns fuel burned this step (0 when not thrusting).
     * `turn` is -1, 0 or 1; `thrusting` and `braking` are held keys.
     */
    step(dt, turn, thrusting, braking, world) {
      ship.angle += turn * SHIP.turn * dt;
      let burned = 0;
      if (thrusting) {
        ship.vx += Math.cos(ship.angle) * SHIP.thrust * dt;
        ship.vy += Math.sin(ship.angle) * SHIP.thrust * dt;
        burned = SHIP.fuelPerSecond * dt;
        ship.flame = 1;
      } else if (braking) {
        ship.vx -= Math.cos(ship.angle) * SHIP.brake * dt;
        ship.vy -= Math.sin(ship.angle) * SHIP.brake * dt;
        ship.flame = 0.4;
      } else {
        ship.flame = Math.max(0, ship.flame - dt * 4);
      }
      const drag = Math.max(0, 1 - SHIP.drag * dt);
      ship.vx *= drag;
      ship.vy *= drag;
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > SHIP.maxSpeed) {
        ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
        ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
      }
      ship.x += ship.vx * dt;
      ship.y += ship.vy * dt;
      // The map's edge is a soft wall: bounce back in, never out.
      if (ship.x < 40) { ship.x = 40; ship.vx = Math.abs(ship.vx) * 0.5; }
      if (ship.x > world.width - 40) { ship.x = world.width - 40; ship.vx = -Math.abs(ship.vx) * 0.5; }
      if (ship.y < 40) { ship.y = 40; ship.vy = Math.abs(ship.vy) * 0.5; }
      if (ship.y > world.height - 40) { ship.y = world.height - 40; ship.vy = -Math.abs(ship.vy) * 0.5; }
      if (ship.invulnerable > 0) ship.invulnerable = Math.max(0, ship.invulnerable - dt);
      return burned;
    },
    speed() {
      return Math.hypot(ship.vx, ship.vy);
    },
  };
}
