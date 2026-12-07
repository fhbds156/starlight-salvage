// The game's rules and state, with no drawing and no browser in it: the ship,
// fuel, credits, hull, the mission clock, surveying, refuelling, pickups,
// asteroids and the rescue tug. step() advances one fixed step and returns
// what happened as bit flags, so the caller can react (and play sounds)
// without the world knowing about screens or sound. Nothing here allocates
// after createWorld returns, except the small particle bursts.

import {
  DOCK_RANGE, DOCK_SPEED, EXPEDITION_SECONDS, FUEL_MAX, HULL, PICKUP, REFUEL_COST,
  REFUEL_RATE, RESCUE_FUEL, SCORE, SHIP, SURVEY_RANGE, SURVEY_SECONDS, WORLD,
} from './config.js';
import { createMap } from './map.js';
import { createShip } from './ship.js';
import { createScan } from './scan.js';
import { createLog, LOG_GOOD, LOG_INFO, LOG_WARN } from './log.js';
import { SCAN } from './config.js';

export const EVENT_DISCOVER = 1;
export const EVENT_PICKUP = 2;
export const EVENT_HIT = 4;
export const EVENT_OVER = 8;
export const EVENT_SCAN = 16;
export const EVENT_REFUEL = 32;
export const EVENT_RESCUE = 64;
export const EVENT_DENIED = 128;
export const EVENT_SHIELD = 256;
export const EVENT_REVEAL = 512;

const START = { x: 760, y: 1250, angle: -0.25 };

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random) {
  const ship = createShip(START.x, START.y, START.angle);
  const scan = createScan();
  const log = createLog(40);
  const particles = [];
  let map = createMap(random);

  const state = {
    ship: ship.state,
    scan: scan.state,
    map,
    log: log.entries,
    fuel: FUEL_MAX,
    credits: 0,
    hull: HULL.max,
    clockLeft: EXPEDITION_SECONDS,
    elapsed: 0,
    discoveries: 0,
    score: 0,
    docked: false,
    surveying: null,
    surveyProgress: 0,
    rescueUsed: false,
    over: false,
    overReason: '',
    banner: null,
    particles,
    /** A charged lattice from a Shield Cell: true until it eats one hit. */
    shield: false,
    /** Mission time of the last asteroid hit, for the flash and shake. */
    hitFlash: -1,
    /** Seconds spent out of fuel, stopped and undocked: past 8, the run ends. */
    adrift: 0,
  };

  function burst(x, y, colour, count, speed) {
    for (let i = 0; i < count; i += 1) {
      if (particles.length > 90) return;
      const angle = random() * Math.PI * 2;
      const v = speed * (0.3 + random() * 0.7);
      particles.push({ x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, life: 0.7, maxLife: 0.7, colour, size: 2 + random() * 3 });
    }
  }

  function reset() {
    map = createMap(random);
    state.map = map;
    ship.reset(START.x, START.y, START.angle);
    scan.reset();
    log.clear();
    particles.length = 0;
    state.fuel = FUEL_MAX;
    state.credits = 0;
    state.hull = HULL.max;
    state.clockLeft = EXPEDITION_SECONDS;
    state.elapsed = 0;
    state.discoveries = 0;
    state.score = 0;
    state.docked = false;
    state.surveying = null;
    state.surveyProgress = 0;
    state.rescueUsed = false;
    state.over = false;
    state.overReason = '';
    state.banner = null;
    state.adrift = 0;
    state.shield = false;
    state.hitFlash = -1;
    log.add(state.clockLeft, 'Expedition started. Lantern Station behind you — go find something worth selling.', LOG_INFO);
  }

  function nearestSite(maxRange) {
    let best = null;
    let bestDist = maxRange;
    for (const site of map.sites) {
      if (site.found) continue;
      const d = distance(ship.state.x, ship.state.y, site.x, site.y);
      if (d < bestDist) {
        bestDist = d;
        best = site;
      }
    }
    return best;
  }

  function survey(site, dt) {
    state.surveying = site;
    state.surveyProgress += dt;
    if (state.surveyProgress < SURVEY_SECONDS) return 0;
    site.found = true;
    state.surveying = null;
    state.surveyProgress = 0;
    state.discoveries += 1;
    let events = EVENT_DISCOVER;
    if (site.fuel) {
      state.fuel = Math.min(FUEL_MAX, state.fuel + site.fuel);
      state.banner = { title: site.name, sub: `+${site.fuel} fuel secured`, until: state.elapsed + 2.6 };
    } else {
      state.credits += site.value;
      state.banner = { title: site.name, sub: `Surveyed — +${site.value} credits`, until: state.elapsed + 2.6 };
    }
    if (site.shield) {
      state.shield = true;
      log.add(state.clockLeft, `${site.blurb} One asteroid hit, on the house.`, LOG_GOOD);
    } else if (site.revealsAll) {
      let lit = 0;
      for (const other of map.sites) {
        if (!other.found && !other.revealed) {
          other.revealed = true;
          lit += 1;
        }
      }
      log.add(state.clockLeft, `${site.blurb} ${lit} hidden site${lit === 1 ? '' : 's'} now on your scope.`, LOG_GOOD);
    } else if (site.warp) {
      burst(ship.state.x, ship.state.y, '#c9b8ff', 18, 120);
      ship.state.x = site.warp.x;
      ship.state.y = site.warp.y;
      ship.state.vx = 0;
      ship.state.vy = 0;
      burst(ship.state.x, ship.state.y, '#c9b8ff', 18, 120);
      log.add(state.clockLeft, `${site.blurb} The lane throws you across the dark.`, LOG_GOOD);
      state.banner = { title: site.name, sub: 'Jumped to the Pale Verge', until: state.elapsed + 2.6 };
    } else if (site.reveals) {
      map.knownSystems.add(site.reveals);
      log.add(state.clockLeft, `${site.blurb} The far system is on your charts now.`, LOG_GOOD);
    } else {
      log.add(state.clockLeft, site.blurb, LOG_GOOD);
    }
    // A discovery lands loud: a wide green burst with a gold core, big
    // enough to read across the frame at a glance.
    burst(site.x, site.y, '#8be9a8', 40, 130);
    burst(site.x, site.y, '#f2c94c', 16, 90);
    return events;
  }

  function finish(reason) {
    state.over = true;
    state.overReason = reason;
    // Credits are whole numbers to the player: refuelling charges fractional
    // amounts per step, so the score banks the floored total.
    state.score = Math.floor(state.credits) + state.discoveries * SCORE.perDiscovery + Math.max(0, state.hull) * SCORE.perHull
      + (state.shield ? SCORE.shieldKept : 0);
    return EVENT_OVER;
  }

  /** Fire a scan from the ship. Returns an event flag (SCAN, or DENIED). */
  function requestScan() {
    if (!scan.ready()) return EVENT_DENIED;
    if (state.fuel < SCAN.fuelCost) return EVENT_DENIED;
    state.fuel -= SCAN.fuelCost;
    scan.fire(ship.state.x, ship.state.y);
    let found = 0;
    for (const site of map.sites) {
      if (site.found || site.revealed) continue;
      if (distance(ship.state.x, ship.state.y, site.x, site.y) <= SCAN.radius) {
        site.revealed = true;
        found += 1;
      }
    }
    log.add(
      state.clockLeft,
      found > 0 ? `Scan: ${found} site${found > 1 ? 's' : ''} on the scope.` : 'Scan: nothing new in range. Push further out.',
      found > 0 ? LOG_INFO : LOG_WARN,
    );
    return found > 0 ? EVENT_SCAN | EVENT_REVEAL : EVENT_SCAN;
  }

  /** Call the rescue tug: once per expedition, only when fuel is nearly gone. */
  function requestRescue() {
    if (state.rescueUsed || state.fuel >= 10) return EVENT_DENIED;
    state.rescueUsed = true;
    const kept = Math.floor(state.credits / 2);
    state.credits = kept;
    state.fuel = RESCUE_FUEL;
    log.add(state.clockLeft, `Rescue tug: +${RESCUE_FUEL} fuel, half your credits for the tow.`, LOG_WARN);
    return EVENT_RESCUE;
  }

  /**
   * One fixed step. `controls` is { turn, thrusting, braking }. Returns the
   * events that happened, as bit flags.
   */
  function step(dt, controls) {
    if (state.over) return 0;
    let events = 0;
    state.elapsed += dt;
    state.clockLeft = Math.max(0, state.clockLeft - dt);
    if (state.banner && state.elapsed > state.banner.until) state.banner = null;

    const canThrust = state.fuel > 0;
    const burned = ship.step(dt, controls.turn, controls.thrusting && canThrust, controls.braking, WORLD);
    state.fuel = Math.max(0, state.fuel - burned);
    scan.step(dt);

    // Exhaust trail: while the engine burns, the tail sheds hot sparks.
    if (ship.state.flame >= 1 && particles.length < 80) {
      const back = ship.state.angle + Math.PI;
      const tx = ship.state.x + Math.cos(back) * 18;
      const ty = ship.state.y + Math.sin(back) * 18;
      particles.push({
        x: tx, y: ty,
        vx: Math.cos(back) * 70 + (random() - 0.5) * 40,
        vy: Math.sin(back) * 70 + (random() - 0.5) * 40,
        life: 0.35, maxLife: 0.35, colour: '#ff9a3c', size: 2 + random() * 2,
      });
    }

    // Passive reveal: flying close to a site shows it even without a scan.
    for (const site of map.sites) {
      if (!site.found && !site.revealed && distance(ship.state.x, ship.state.y, site.x, site.y) <= 260) {
        site.revealed = true;
      }
    }

    // Surveying: hold still beside an un-found site to log it.
    const site = nearestSite(SURVEY_RANGE);
    if (site !== null) events |= survey(site, dt);
    else {
      state.surveying = null;
      state.surveyProgress = 0;
    }

    // Docking: slow beside a station and the crew refuels you, for credits.
    let docked = false;
    for (const station of map.stations) {
      if (distance(ship.state.x, ship.state.y, station.x, station.y) <= DOCK_RANGE && ship.speed() < DOCK_SPEED) {
        docked = true;
        if (state.fuel < FUEL_MAX && state.credits > 0) {
          const wanted = Math.min(REFUEL_RATE * dt, FUEL_MAX - state.fuel);
          const affordable = Math.min(wanted, (state.credits * 5) / REFUEL_COST);
          if (affordable > 0.01) {
            state.fuel += affordable;
            state.credits -= (affordable / 5) * REFUEL_COST;
            if (!state.docked) events |= EVENT_REFUEL;
          }
        }
        break;
      }
    }
    state.docked = docked;

    // Pickups: fuel drums and cargo pods, drifting where someone lost them.
    for (const pickup of map.pickups) {
      if (!pickup.active) {
        pickup.respawn -= dt;
        if (pickup.respawn <= 0) {
          pickup.active = true;
          pickup.x = 300 + random() * (WORLD.width - 600);
          pickup.y = 300 + random() * (WORLD.height - 600);
        }
        continue;
      }
      pickup.bob += dt;
      const radius = pickup.kind === 'fuel' ? PICKUP.fuelRadius : PICKUP.cargoRadius;
      if (distance(ship.state.x, ship.state.y, pickup.x, pickup.y) <= radius + SHIP.radius) {
        pickup.active = false;
        pickup.respawn = PICKUP.respawn;
        if (pickup.kind === 'fuel') {
          state.fuel = Math.min(FUEL_MAX, state.fuel + PICKUP.fuelAmount);
          log.add(state.clockLeft, `Fuel drum recovered: +${PICKUP.fuelAmount} fuel.`, LOG_INFO);
        } else {
          state.credits += PICKUP.cargoCredits;
          log.add(state.clockLeft, `Cargo pod recovered: +${PICKUP.cargoCredits} credits.`, LOG_INFO);
        }
        burst(pickup.x, pickup.y, '#f2c94c', 10, 70);
        events |= EVENT_PICKUP;
      }
    }

    // Asteroids drift, and hitting one at speed hurts. Each rock stays
    // inside its own belt: the lanes between systems are open space.
    for (const rock of map.asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.angle += rock.spin * dt;
      if (rock.x < rock.belt.x0 || rock.x > rock.belt.x1) rock.vx *= -1;
      if (rock.y < rock.belt.y0 || rock.y > rock.belt.y1) rock.vy *= -1;
      if (ship.state.invulnerable > 0) continue;
      const d = distance(ship.state.x, ship.state.y, rock.x, rock.y);
      if (d < rock.radius + SHIP.radius) {
        if (state.shield) {
          state.shield = false;
          ship.state.invulnerable = SHIP.invulnerable;
          const push = Math.atan2(ship.state.y - rock.y, ship.state.x - rock.x);
          ship.state.vx += Math.cos(push) * 120;
          ship.state.vy += Math.sin(push) * 120;
          burst(ship.state.x, ship.state.y, '#f2c94c', 18, 130);
          log.add(state.clockLeft, 'Shield cell absorbed the asteroid hit. The lattice is spent.', LOG_INFO);
          events |= EVENT_SHIELD;
          continue;
        }
        state.hull = Math.max(0, state.hull - HULL.asteroidHit);
        ship.state.invulnerable = SHIP.invulnerable;
        state.hitFlash = state.elapsed;
        const push = Math.atan2(ship.state.y - rock.y, ship.state.x - rock.x);
        ship.state.vx += Math.cos(push) * 160;
        ship.state.vy += Math.sin(push) * 160;
        burst(ship.state.x, ship.state.y, '#ff5a4e', 18, 130);
        log.add(state.clockLeft, `Hull hit on an asteroid: -${HULL.asteroidHit} hull.`, LOG_WARN);
        events |= EVENT_HIT;
        if (state.hull <= 0) {
          log.add(state.clockLeft, 'Hull gone. The tug is hauling you home.', LOG_WARN);
          return events | finish('hull');
        }
      }
    }

    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    if (state.clockLeft <= 0) return events | finish('time');

    // Out of fuel, stopped and nowhere near a station: the expedition is
    // over instead of a long dead drift. A ship still moving, or one that
    // can still coast into a dock, gets its chance.
    if (state.fuel <= 0 && !state.docked && ship.speed() < 15) {
      state.adrift += dt;
      if (state.adrift > 8) {
        log.add(state.clockLeft, 'Out of fuel, adrift. The expedition ends here.', LOG_WARN);
        return events | finish('adrift');
      }
    } else {
      state.adrift = 0;
    }
    return events;
  }

  reset();
  return { state, reset, step, requestScan, requestRescue };
}
