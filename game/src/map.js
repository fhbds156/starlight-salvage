// The star map: everything placed in the world, built once from a seed so the
// same seed always gives the same map. Stars and nebulae are backdrop only;
// planets, stations, sites, asteroids and pickups are the things the rules
// touch. Sites start hidden: a scan (or a close fly-by) reveals them.

import { ASTEROID_BELTS, PLANETS, SITES, STATIONS, SYSTEMS, WORLD } from './config.js';
import { range } from './random.js';

export function createMap(random) {
  // Three parallax star layers, far to near, scattered across the world plus a
  // margin so the camera never shows an empty edge.
  const starLayers = [];
  const layerSpecs = [
    { count: 420, size: 1, alpha: 0.45, factor: 0.25 },
    { count: 260, size: 1.6, alpha: 0.7, factor: 0.5 },
    { count: 130, size: 2.4, alpha: 1, factor: 0.8 },
  ];
  for (const spec of layerSpecs) {
    const stars = [];
    for (let i = 0; i < spec.count; i += 1) {
      stars.push({
        x: range(random, -200, WORLD.width + 200),
        y: range(random, -200, WORLD.height + 200),
        size: spec.size * range(random, 0.7, 1.3),
        alpha: spec.alpha * range(random, 0.5, 1),
      });
    }
    starLayers.push({ ...spec, stars });
  }

  // Soft nebula blobs: a few big coloured clouds that read as places.
  const nebulae = [];
  const nebulaColours = ['88, 60, 140', '40, 90, 140', '140, 70, 60', '60, 120, 110'];
  for (let i = 0; i < 9; i += 1) {
    nebulae.push({
      x: range(random, 200, WORLD.width - 200),
      y: range(random, 200, WORLD.height - 200),
      radius: range(random, 260, 520),
      colour: nebulaColours[i % nebulaColours.length],
      alpha: range(random, 0.05, 0.1),
    });
  }

  const planets = PLANETS.map((p) => ({ ...p, angle: range(random, 0, Math.PI * 2) }));
  const stations = STATIONS.map((s) => ({ ...s, spin: range(random, 0, Math.PI * 2) }));
  const sites = SITES.map((s) => ({ ...s, found: false, revealed: false, survey: 0 }));
  const asteroids = [];
  for (const belt of ASTEROID_BELTS) {
    for (let i = 0; i < belt.count; i += 1) {
      asteroids.push({
        x: range(random, belt.x0, belt.x1),
        y: range(random, belt.y0, belt.y1),
        radius: range(random, 10, 26),
        vx: range(random, -14, 14),
        vy: range(random, -10, 10),
        spin: range(random, -0.4, 0.4),
        angle: range(random, 0, Math.PI * 2),
        seed: random(),
        /** The belt a rock belongs to: it bounces inside it, so the open
         * lanes between systems stay open and the belts stay real. */
        belt: { x0: belt.x0, y0: belt.y0, x1: belt.x1, y1: belt.y1 },
      });
    }
  }

  const pickups = [];
  function spawnPickup(kind, avoidX, avoidY) {
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 20; tries += 1) {
      x = range(random, 300, WORLD.width - 300);
      y = range(random, 300, WORLD.height - 300);
      if (avoidX === undefined || Math.hypot(x - avoidX, y - avoidY) > 500) break;
    }
    pickups.push({ kind, x, y, active: true, respawn: 0, bob: range(random, 0, Math.PI * 2) });
  }
  for (let i = 0; i < 6; i += 1) spawnPickup('fuel');
  for (let i = 0; i < 6; i += 1) spawnPickup('cargo');

  return {
    starLayers,
    nebulae,
    planets,
    stations,
    sites,
    asteroids,
    pickups,
    systems: SYSTEMS,
    /** Systems the minimap may show: the far one stays hidden until its beacon is found. */
    knownSystems: new Set(['ember', 'vela']),
    spawnPickup,
  };
}
