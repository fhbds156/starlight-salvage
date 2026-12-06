// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and expedition over. Mouse clicks on the HUD buttons scan,
// pause and mute; anything else on the title or results screen starts a run.
//
// ?seed=N fixes the map. ?shot=cover|scan|verge|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { SHIP, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, EVENT_DENIED, EVENT_DISCOVER, EVENT_HIT, EVENT_OVER,
  EVENT_PICKUP, EVENT_REFUEL, EVENT_RESCUE, EVENT_REVEAL, EVENT_SCAN,
  EVENT_SHIELD,
} from './world.js';
import {
  ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESCUE, ACTION_SCAN,
  createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { createHud } from './hud.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const hud = createHud(canvas, renderer.view);
const audio = createAudio();

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.drawWorld(world.state);
    hud.draw(world.state, scene.screen, 0, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = 'title';
  let best = 0;
  let accumulator = 0;
  let last = performance.now();
  let muted = false;
  let lastRefuelSound = 0;

  // Screen readers (and anyone watching the page's text) hear the screen
  // changes and each discovery.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    audio.click();
    world.reset();
    accumulator = 0;
    screen = 'play';
    announce('Playing. Six minutes on the clock. Scan with E.');
  }

  function endGame() {
    screen = 'over';
    audio.setThrust(false);
    if (world.state.score > best) best = world.state.score;
    announce(`Expedition complete. Score ${world.state.score}. Best ${best}.`);
  }

  function react(events) {
    if (events & EVENT_DISCOVER) {
      audio.discover();
      const last = world.state.log[0];
      if (last) announce(last.text);
    }
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_SHIELD) audio.shield();
    if (events & EVENT_SCAN) audio.scan();
    if (events & EVENT_REVEAL) audio.reveal();
    if (events & EVENT_RESCUE) audio.scan();
    if (events & EVENT_DENIED) audio.denied();
    if (events & EVENT_REFUEL && world.state.elapsed - lastRefuelSound > 0.8) {
      lastRefuelSound = world.state.elapsed;
      audio.refuel();
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (screen === 'title' || screen === 'over') {
      if (actions & ACTION_CONFIRM) startGame();
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === 'play') {
        screen = 'paused';
        audio.setThrust(false);
        announce('Paused.');
      } else if (screen === 'paused') {
        screen = 'play';
        announce('Playing.');
      }
      return;
    }
    if (screen !== 'play') return;
    if (actions & ACTION_SCAN) react(world.requestScan());
    if (actions & ACTION_RESCUE) react(world.requestRescue());
  }

  function handleClicks() {
    if (screen !== 'play') return;
    const rects = hud.buttonRects();
    for (const click of input.takeClicks()) {
      const logical = hud.toLogical(click.x, click.y);
      if (logical.x >= rects.scan.x && logical.x <= rects.scan.x + rects.scan.w
        && logical.y >= rects.scan.y && logical.y <= rects.scan.y + rects.scan.h) {
        react(world.requestScan());
      } else if (logical.x >= rects.pause.x && logical.x <= rects.pause.x + rects.pause.w
        && logical.y >= rects.pause.y && logical.y <= rects.pause.y + rects.pause.h) {
        screen = 'paused';
        audio.setThrust(false);
        announce('Paused.');
      } else if (logical.x >= rects.mute.x && logical.x <= rects.mute.x + rects.mute.w
        && logical.y >= rects.mute.y && logical.y <= rects.mute.y + rects.mute.h) {
        muted = audio.toggleMute();
        announce(muted ? 'Sound off.' : 'Sound on.');
      }
    }
  }

  function step() {
    if (screen === 'title') return;
    const controls = {
      turn: input.turn(),
      thrusting: input.thrusting(),
      braking: input.braking(),
    };
    const events = world.step(STEP, controls);
    const speed = Math.hypot(world.state.ship.vx, world.state.ship.vy);
    audio.setThrust(screen === 'play' && controls.thrusting && world.state.fuel > 0, speed / SHIP.maxSpeed);
    react(events);
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleClicks();
    if (screen === 'play') {
      while (accumulator >= STEP && screen === 'play') {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.drawWorld(world.state);
    hud.draw(world.state, screen, best, muted);
  }

  // Leaving the tab pauses a running game rather than letting the clock run out unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') {
      screen = 'paused';
      audio.setThrust(false);
      announce('Paused.');
    }
  });

  announce('Starlight Salvage. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
