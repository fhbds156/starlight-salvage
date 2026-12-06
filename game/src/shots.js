// The screenshot scenes behind ?shot=cover|scan|verge|end. Each one plays the
// real rules forward from a fresh world, steered by a simple autopilot (fly
// toward the nearest un-surveyed site, scan when the cooldown is ready, brake
// to survey), so every frame is what a short game really looks like and the
// same seed always gives the same frame.

import { STEP } from './config.js';
import { EVENT_OVER, EVENT_SCAN } from './world.js';

const SAMPLE = 1 / 30;
/** How far ahead, in seconds, the autopilot looks when it steers. */
const HORIZON = 0.7;

/** Angle difference wrapped to [-PI, PI]. */
function angleTo(from, to) {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Steer toward `target` (an {x, y} point): turn toward it, burn in bursts
 * while roughly aligned and under cruising speed, brake when close and fast.
 * Returns { turn, thrusting, braking }.
 */
function steerTo(ship, target, maxSpeed = 300) {
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const wanted = Math.atan2(dy, dx);
  const diff = angleTo(ship.angle, wanted);
  const turn = diff > 0.12 ? 1 : diff < -0.12 ? -1 : 0;
  const speed = Math.hypot(ship.vx, ship.vy);
  // Brake early: the ship must arrive slow (a dock needs under 70 px/s), and
  // thrusting into a target at speed only overshoots it and burns the tank.
  const braking = dist < 260 && speed > 55;
  const thrusting = !braking && Math.abs(diff) < 0.9 && dist > 40 && speed < maxSpeed;
  return { turn, thrusting, braking };
}

/**
 * The nearest site the autopilot has not surveyed yet. Once the pilot
 * picks a site it sticks to it: with two sites close together, chasing
 * whichever is nearest each step makes the ship flip-flop between them
 * and survey neither. It only switches when the new site is much closer,
 * or the old one is found. The Warp Gate and the Ancient Relay are just
 * sites to it: it flies to whichever is nearest, so their effects fire
 * whenever it surveys them. Stickiness is by site id, so a fresh world
 * (a new run) resolves it against its own sites.
 */
let stickyId = null;
function nextTarget(world) {
  const ship = world.state.ship;
  let best = null;
  let bestDist = Infinity;
  for (const site of world.state.map.sites) {
    if (site.found) continue;
    const d = Math.hypot(site.x - ship.x, site.y - ship.y);
    if (d < bestDist) {
      bestDist = d;
      best = site;
    }
  }
  if (best === null) {
    stickyId = null;
    // Everything found: loiter near the far station.
    return world.state.map.stations[world.state.map.stations.length - 1];
  }
  const sticky = stickyId ? world.state.map.sites.find((s) => s.id === stickyId) : null;
  if (sticky && !sticky.found) {
    const stickyDist = Math.hypot(sticky.x - ship.x, sticky.y - ship.y);
    if (bestDist > stickyDist * 0.6) return sticky;
  }
  stickyId = best.id;
  return best;
}

/** Nearest station, for a fuel stop. */
function nearestStation(world) {
  const ship = world.state.ship;
  let best = world.state.map.stations[0];
  let bestDist = Infinity;
  for (const station of world.state.map.stations) {
    const d = Math.hypot(station.x - ship.x, station.y - ship.y);
    if (d < bestDist) {
      bestDist = d;
      best = station;
    }
  }
  return best;
}

/**
 * A rock dead ahead of the ship's motion, within `range` px, or null. The
 * pilot steers around it instead of through the belt.
 */
function rockAhead(world, range) {
  const ship = world.state.ship;
  const speed = Math.hypot(ship.vx, ship.vy);
  const heading = speed > 40 ? Math.atan2(ship.vy, ship.vx) : ship.angle;
  for (const rock of world.state.map.asteroids) {
    const dx = rock.x - ship.x;
    const dy = rock.y - ship.y;
    const along = dx * Math.cos(heading) + dy * Math.sin(heading);
    if (along < 0 || along > range) continue;
    const across = Math.abs(-dx * Math.sin(heading) + dy * Math.cos(heading));
    if (across < rock.radius + 46) return rock;
  }
  return null;
}

/**
 * The autopilot: one step of decisions for the staged screenshots. Exported
 * so the same pilot can be driven headless in Node to tune fuel economy.
 */
export function pilotStep(world) {
  const state = world.state;
  const ship = state.ship;
  // Inside a belt the pilot keeps the speed down: at full cruise there is
  // no time to steer around a rock that is only just visible.
  const inBelt = world.state.map.asteroids.some((r) => ship.x >= r.belt.x0 - 60 && ship.x <= r.belt.x1 + 60 && ship.y >= r.belt.y0 - 60 && ship.y <= r.belt.y1 + 60);
  const cruise = inBelt ? 190 : 300;
  // Out of fuel and adrift: the rescue tug is the way home. Use it once.
  if (state.fuel < 10 && !state.docked && !state.rescueUsed) {
    world.requestRescue();
  }
  // Low on fuel: fly to the nearest station and sit there until refuelled.
  // The threshold is generous on purpose: the belt between the systems eats
  // fuel on detours, and a ship that runs dry mid-belt never makes it home.
  if (state.fuel < 55 && !state.docked) {
    const station = nearestStation(world);
    const controls = steerTo(ship, station, cruise);
    return controls;
  }
  if (state.docked && state.fuel < 82 && state.credits > 0) {
    // Hold station: brake to a stop and let the crew refuel the ship.
    // With no credits the crew will not fuel you: leave and go earn some
    // instead of sitting at the dock until the clock runs out.
    return { turn: 0, thrusting: false, braking: Math.hypot(ship.vx, ship.vy) > 25 };
  }
  // Scan whenever it is ready and a hidden site is near enough to matter.
  if (state.scan.cooldown <= 0 && state.fuel > 20) {
    for (const site of state.map.sites) {
      if (!site.found && !site.revealed && Math.hypot(site.x - ship.x, site.y - ship.y) <= 700) {
        world.requestScan();
        break;
      }
    }
  }
  // Inside a belt the pilot keeps the speed down: at full cruise there is
  // no time to steer around a rock that is only just visible.
  // (cruise is set at the top of pilotStep.)
  // Dodge: a rock ahead means turning off the flight path for a moment.
  const rock = rockAhead(world, 240);
  if (rock) {
    // Turn away from the rock. Turning the nose alone does not change the
    // flight path, so once the nose is off the rock line, burn: thrust
    // along the turned nose deflects the velocity away from the rock.
    // Thrusting before the nose is clear would only speed into the rock.
    const side = (rock.y - ship.y) * Math.cos(ship.angle) - (rock.x - ship.x) * Math.sin(ship.angle) > 0 ? -1 : 1;
    const toRock = Math.atan2(rock.y - ship.y, rock.x - ship.x);
    const offRock = Math.abs(angleTo(ship.angle, toRock));
    return { turn: side, thrusting: offRock > 0.6, braking: false };
  }
  // Close call: a rock drifting in from the side is not "ahead" of anything,
  // so check the bubble around the ship too and turn away from the nearest
  // one — turn only, no thrust: burning fuel to flee a rock is how a ship
  // ends up adrift in the belt.
  let near = null;
  let nearDist = 150;
  for (const r of world.state.map.asteroids) {
    const d = Math.hypot(r.x - ship.x, r.y - ship.y) - r.radius;
    if (d < nearDist) {
      nearDist = d;
      near = r;
    }
  }
  if (near) {
    // A slow ship cannot turn its way out of a closing rock: burn away
    // from it. A fast ship just turns and lets its velocity carry it past.
    if (Math.hypot(ship.vx, ship.vy) < 80) {
      const away = { x: ship.x + (ship.x - near.x), y: ship.y + (ship.y - near.y) };
      return steerTo(ship, away, cruise);
    }
    const side = (near.y - ship.y) * Math.cos(ship.angle) - (near.x - ship.x) * Math.sin(ship.angle) > 0 ? -1 : 1;
    return { turn: side, thrusting: false, braking: false };
  }
  const target = nextTarget(world);
  const controls = steerTo(ship, target, cruise);
  // Ease off the throttle while a survey is running: hold still beside it.
  if (state.surveying) {
    controls.thrusting = false;
    controls.braking = Math.hypot(ship.vx, ship.vy) > 40;
  }
  return controls;
}

function playFor(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.step(STEP, pilotStep(world)) & EVENT_OVER) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * cover: mid-game, rich — ship near Vela Prime with the station in frame,
 * several finds logged, fuel and credits on the bar. scan: a scan ring out
 * with a fresh reveal. verge: the far system, the Choir Stone just found.
 * end: the expedition over, results on screen.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'scan') {
    // Catch a scan the autopilot itself fires mid-game: play until a fresh
    // ring is out and the log's newest line is a scan that answered, with
    // finds already behind it — instead of scanning on a fixed clock into
    // an empty log. The pilot reveals a site the moment one is in range,
    // so a staged scan fired later only ever finds an empty scope.
    // Falls back to 300 seconds, then fires one anyway.
    for (let t = 0; t < 300; t += 0.5) {
      playFor(world, 0.5);
      const state = world.state;
      const top = state.log[0];
      const freshRing = state.scan.ringAge >= 0 && state.scan.ringAge < 0.6;
      const answered = top && top.text.startsWith('Scan:') && !top.text.includes('nothing new');
      if (state.discoveries >= 2 && freshRing && answered) {
        // Let the ring expand a little more, then capture mid-pulse.
        for (let i = 0; i < 14; i += 1) world.step(STEP, { turn: 0, thrusting: false, braking: false });
        return { screen: 'play' };
      }
      if (state.over) break;
    }
    for (let tries = 0; tries < 24; tries += 1) {
      if (world.requestScan() & EVENT_SCAN) break;
      playFor(world, 0.5);
    }
    for (let i = 0; i < 14; i += 1) world.step(STEP, { turn: 0, thrusting: false, braking: false });
    return { screen: 'play' };
  }
  if (name === 'verge') {
    // Play until the ship is actually in the far system, with a few finds
    // behind it — a frame of the ship refuelling at Driftworks is not a
    // picture of the Pale Verge. Falls back to 300 seconds.
    for (let t = 0; t < 300; t += 0.5) {
      playFor(world, 0.5);
      const state = world.state;
      // Close to a Pale Verge site, not just within 800 px of its star:
      // the star's radius covers the belt and the edge of Vela, and a frame
      // there is a picture of Vela, not of the Verge.
      const nearPaleSite = state.map.sites.some((s) => s.system === 'pale'
        && Math.hypot(s.x - state.ship.x, s.y - state.ship.y) < 420);
      if (state.discoveries >= 4 && nearPaleSite) break;
      if (state.over) break;
    }
    return { screen: 'play' };
  }
  if (name === 'end') {
    playFor(world, 400);
    return { screen: world.state.over ? 'over' : 'play' };
  }
  // Cover: play until the frame is worth showing — several finds in the
  // log, a healthy credit figure, the ship beside a planet and actually
  // moving (flame on, or fast enough that the trail reads) — instead of
  // trusting a fixed clock time to land on a good moment. Falls back to
  // 120 seconds, taking whatever the run has reached by then.
  if (name === 'cover') {
    for (let t = 0; t < 120; t += 0.5) {
      let thrusting = false;
      let speed = 0;
      for (let i = 0; i < Math.floor(0.5 / STEP); i += 1) {
        const controls = pilotStep(world);
        thrusting = controls.thrusting;
        const events = world.step(STEP, controls);
        speed = Math.hypot(world.state.ship.vx, world.state.ship.vy);
        if (events & EVENT_OVER) break;
      }
      const state = world.state;
      const nearPlanet = state.map.planets.some((p) => Math.hypot(p.x - state.ship.x, p.y - state.ship.y) < 430);
      if (state.discoveries >= 3 && state.credits >= 200 && nearPlanet && (thrusting || speed > 110)) {
        // And no rock sitting on the ship: the cover must show the ship.
        const rockOnShip = state.map.asteroids.some((r) => Math.hypot(r.x - state.ship.x, r.y - state.ship.y) < r.radius + 130);
        if (!rockOnShip) break;
      }
      if (state.over) break;
    }
    return { screen: 'play' };
  }
  // cover (and anything else): a busy mid-game frame.
  playFor(world, 52);
  return { screen: 'play' };
}
