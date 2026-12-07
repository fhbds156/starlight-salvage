// Starlight Salvage: every tuning number, colour and place in one file.
// The playfield is a fixed 1280x720 logical view; the camera pans across a
// 4200x2800 star map holding three systems. No rule below depends on the
// screen size, so the game plays the same in any desktop window.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 4200, height: 2800 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Seconds an expedition lasts; the clock reaching zero ends the run. */
export const EXPEDITION_SECONDS = 360;

/** The fuel tank: 120 units, and the first leg out of Ember costs about half. */
export const FUEL_MAX = 120;

export const SHIP = {
  radius: 14,
  /** Acceleration while the main engine burns, px/s^2. */
  thrust: 260,
  /** Turn rate, radians per second. */
  turn: 3.4,
  /** Reverse thruster, px/s^2. */
  brake: 200,
  /** Gentle drag so the ship settles instead of drifting forever. */
  drag: 0.22,
  maxSpeed: 430,
  /** Fuel burned per second of thrust. */
  fuelPerSecond: 3.5,
  invulnerable: 1.5,
};

export const SCAN = {
  /** Radius a scan reveals, in px. */
  radius: 720,
  /** Fuel a scan costs. */
  fuelCost: 3,
  /** Seconds between scans. */
  cooldown: 4,
  /** Seconds the ring takes to expand. */
  ringTime: 0.9,
};

export const HULL = { max: 100, asteroidHit: 12 };

/** How long a ship must hold still beside a site to survey it, in seconds. */
export const SURVEY_SECONDS = 1.2;
/** Distance that counts as "beside" a site, in px. */
export const SURVEY_RANGE = 78;
/** Distance at which a station starts refuelling a slow ship. */
export const DOCK_RANGE = 110;
/** Speed below which a ship counts as docked. */
export const DOCK_SPEED = 70;
/** Fuel per second while docked. */
export const REFUEL_RATE = 26;
/** Credits charged per 5 fuel while docked. */
export const REFUEL_COST = 1;
/** Fuel a rescue tug restores, once per expedition, when fuel runs dry. */
export const RESCUE_FUEL = 40;

export const PICKUP = {
  fuelRadius: 26,
  fuelAmount: 30,
  cargoRadius: 26,
  cargoCredits: 25,
  /** Seconds before a collected pickup respawns somewhere else. */
  respawn: 45,
};

/** Score: credits plus a bonus per discovery and per hull point left. */
export const SCORE = { perDiscovery: 25, perHull: 1, shieldKept: 10 };

export const PALETTE = {
  backdrop: '#05070f',
  panel: '#0a1020',
  panelEdge: '#2c3d5e',
  text: '#e8eef7',
  muted: '#93a1b8',
  dim: '#5d6b84',
  fuel: '#ffb454',
  fuelLow: '#ff5a4e',
  credits: '#7fe3a8',
  hull: '#6ec6ff',
  scan: '#8be9ff',
  danger: '#ff5a4e',
  gold: '#f2c94c',
  ship: '#dfe9f5',
  shipAccent: '#ff7a59',
  logGood: '#8be9a8',
  logInfo: '#8ec9ff',
};

/** System-ui first so the game needs no font file at all. */
export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** The three systems, near to far. Richer finds wait in the far one. */
export const SYSTEMS = [
  { id: 'ember', name: 'Ember Reach', x: 900, y: 1400, star: '#ffb454', starRadius: 46 },
  { id: 'vela', name: 'Vela Drift', x: 2100, y: 1300, star: '#8ec9ff', starRadius: 58 },
  { id: 'pale', name: 'The Pale Verge', x: 3400, y: 1500, star: '#c9b8ff', starRadius: 50 },
];

export const PLANETS = [
  { name: 'Ember', system: 'ember', x: 1150, y: 1150, radius: 88, base: '#c96a3b', band: '#8a4526', kind: 'rock' },
  { name: 'Vela Prime', system: 'vela', x: 2380, y: 1050, radius: 128, base: '#d8a35a', band: '#a8763e', kind: 'gas' },
  { name: 'Pale', system: 'pale', x: 3180, y: 1260, radius: 80, base: '#9fc6e8', band: '#6d93b5', kind: 'ice' },
];

export const STATIONS = [
  { name: 'Lantern Station', system: 'ember', x: 620, y: 1080, radius: 34 },
  { name: 'Driftworks', system: 'vela', x: 2080, y: 1680, radius: 38 },
];

/**
 * Survey sites. `value` is credits on survey; `fuel` is fuel granted instead
 * of credits (a cache). `reveals` names the system a beacon uncovers on the
 * minimap; `revealsAll` lights every hidden site on the scope; `warp` throws
 * the ship to the given point; `shield` arms one free asteroid hit. `blurb`
 * is the log line the survey writes.
 */
export const SITES = [
  { id: 'kestrel', name: 'Wreck of the Kestrel', system: 'ember', x: 1420, y: 1620, value: 60, blurb: 'Kestrel wreck: flight recorder intact, black-box data sold.' },
  { id: 'ember-cache', name: 'Ember Cache', system: 'ember', x: 700, y: 1720, fuel: 40, blurb: 'Ember cache: sealed fuel drums, still good.' },
  { id: 'shield', name: 'Shield Cell', system: 'ember', x: 980, y: 1780, value: 40, shield: true, blurb: 'Shield Cell: a charged lattice — it will eat one asteroid hit for you.' },
  { id: 'beacon', name: 'Nav Beacon V-2', system: 'vela', x: 1780, y: 1020, value: 80, reveals: 'pale', blurb: 'Nav Beacon V-2: its charts light up the Pale Verge.' },
  { id: 'anomaly', name: 'Vela Anomaly', system: 'vela', x: 2560, y: 1560, value: 120, blurb: 'Vela Anomaly: a signal that answers back, in prime numbers.' },
  { id: 'debris', name: 'Driftworks Debris', system: 'vela', x: 2120, y: 1980, value: 70, blurb: 'Driftworks debris: reactor shielding, worth good salvage.' },
  { id: 'relay', name: 'Ancient Relay', system: 'vela', x: 1620, y: 1780, value: 150, revealsAll: true, blurb: 'Ancient Relay: it wakes, and every hidden site answers on your scope.' },
  { id: 'gate', name: 'Warp Gate', system: 'vela', x: 3180, y: 1120, value: 100, warp: { x: 3240, y: 1740 }, blurb: 'Warp Gate: the old lane still works — it throws you to the Pale Verge.' },
  { id: 'shield-vela', name: 'Shield Cell', system: 'vela', x: 2320, y: 1920, value: 40, shield: true, blurb: 'Shield Cell: a charged lattice — it will eat one asteroid hit for you.' },
  { id: 'meridian', name: 'SS Meridian', system: 'pale', x: 3620, y: 1180, value: 260, blurb: 'SS Meridian: a sleeper ship, crew logs untouched for a century.' },
  { id: 'choir', name: 'The Choir Stone', system: 'pale', x: 3300, y: 1820, value: 420, blurb: 'The Choir Stone: it hums one note, and the note is a map.' },
  { id: 'vault', name: 'Pale Vault', system: 'pale', x: 3880, y: 1620, value: 240, blurb: 'Pale Vault: survey drones, still sealed in their cradles.' },
  { id: 'signal', name: 'Frozen Signal', system: 'pale', x: 3060, y: 1080, value: 220, blurb: 'Frozen Signal: a distress call, answered far too late.' },
  { id: 'silence', name: 'The Long Silence', system: 'pale', x: 3480, y: 2050, value: 200, blurb: 'The Long Silence: a listening post, still tuned to a dead star\'s song.' },
];

export const ASTEROID_BELTS = [
  { x0: 1500, y0: 950, x1: 1900, y1: 1700, count: 8 },
  { x0: 2600, y0: 900, x1: 3100, y1: 2000, count: 13 },
];
