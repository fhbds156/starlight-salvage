// Drawing only: the world's state and the camera in, pixels out. The 1280x720
// view follows the ship across the map; the margin is filled with the
// backdrop colour. Everything is drawn from code — stars, nebulae, planets,
// stations, the ship — so the game ships no image files at all.

import { PALETTE, SCAN, SYSTEMS, VIEW, WORLD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function mod(n, m) {
  return ((n % m) + m) % m;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, width: 0, height: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.width = width / view.scale;
    view.height = height / view.scale;
    view.x = 0;
    view.y = 0;
  }

  /** Camera top-left in world pixels, centred on the ship and clamped. */
  function camera(shipX, shipY) {
    const x = Math.min(Math.max(shipX - view.width / 2, -120), WORLD.width - view.width + 120);
    const y = Math.min(Math.max(shipY - view.height / 2, -120), WORLD.height - view.height + 120);
    return { x, y };
  }

  function circle(x, y, radius, colour) {
    context.fillStyle = colour;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }

  function drawStars(map, cam) {
    for (const layer of map.starLayers) {
      for (const star of layer.stars) {
        const sx = mod(star.x - cam.x * layer.factor, view.width + 240) - 120;
        const sy = mod(star.y - cam.y * layer.factor, view.height + 240) - 120;
        context.globalAlpha = star.alpha;
        context.fillStyle = '#dfe9f5';
        context.fillRect(sx, sy, star.size, star.size);
        // The brightest stars get a cross sparkle, so the field reads deep.
        if (star.size >= 2.2) {
          const arm = star.size * 2.4;
          context.fillStyle = '#ffffff';
          context.fillRect(sx + star.size / 2 - 0.5, sy - arm, 1, arm * 2 + star.size);
          context.fillRect(sx - arm, sy + star.size / 2 - 0.5, arm * 2 + star.size, 1);
        }
      }
    }
    context.globalAlpha = 1;
  }

  function drawNebulae(map, cam) {
    for (const nebula of map.nebulae) {
      const x = nebula.x - cam.x * 0.6;
      const y = nebula.y - cam.y * 0.6;
      if (x < -nebula.radius || x > view.width + nebula.radius || y < -nebula.radius || y > view.height + nebula.radius) continue;
      const gradient = context.createRadialGradient(x, y, 0, x, y, nebula.radius);
      gradient.addColorStop(0, `rgba(${nebula.colour}, ${nebula.alpha})`);
      gradient.addColorStop(1, `rgba(${nebula.colour}, 0)`);
      context.fillStyle = gradient;
      context.fillRect(x - nebula.radius, y - nebula.radius, nebula.radius * 2, nebula.radius * 2);
    }
  }

  function drawSystemStar(system, cam, elapsed) {
    const x = system.x - cam.x;
    const y = system.y - cam.y;
    const pulse = 1 + Math.sin(elapsed * 1.4) * 0.04;
    const gradient = context.createRadialGradient(x, y, 0, x, y, system.starRadius * 3.2);
    gradient.addColorStop(0, system.star);
    gradient.addColorStop(0.25, system.star + '55');
    gradient.addColorStop(1, system.star + '00');
    context.fillStyle = gradient;
    context.fillRect(x - system.starRadius * 3.2, y - system.starRadius * 3.2, system.starRadius * 6.4, system.starRadius * 6.4);
    circle(x, y, system.starRadius * pulse, system.star);
    circle(x, y, system.starRadius * 0.72, '#fff7e0');
  }

  /** A map label that always stays readable: clamped inside the play area
   * (below the top bar, inside the screen edges), skipped when it would
   * sit under the discovery log panel, and backed by a dim pill so it
   * reads over bright planets. Returns false when the label was skipped. */
  function drawMapLabel(textContent, x, y, font, colour) {
    context.font = font;
    const w = context.measureText(textContent).width;
    const cx = Math.min(Math.max(x, w / 2 + 10), VIEW.width - w / 2 - 10);
    const cy = Math.min(Math.max(y, 76), VIEW.height - 10);
    // Keep labels clear of the bottom-right control cluster (y 655-710,
    // x 1000-1268): a label anchored there would sit on the buttons.
    const cyButtons = cx > 1000 && cy > 648 ? 648 : cy;
    // Under the log panel the text would be unreadable: skip it.
    const panel = { x0: 958, y0: 58, x1: 1272, y1: 302 };
    if (cx + w / 2 + 6 > panel.x0 && cx - w / 2 - 6 < panel.x1 && cyButtons - 14 < panel.y1 && cyButtons > panel.y0) return false;
    // Under the minimap panel the text would be half-covered: skip it.
    // (Mirrors hud.js MAP: x 16, y 556, 212x148.)
    const map = { x0: 16, y0: 556, x1: 228, y1: 704 };
    if (cx + w / 2 + 6 > map.x0 && cx - w / 2 - 6 < map.x1 && cyButtons + 5 > map.y0 && cyButtons - 15 < map.y1) return false;
    context.fillStyle = 'rgba(5, 7, 15, 0.55)';
    context.beginPath();
    context.roundRect(cx - w / 2 - 6, cyButtons - 15, w + 12, 20, 5);
    context.fill();
    context.fillStyle = colour;
    context.textAlign = 'center';
    context.fillText(textContent, cx, cyButtons);
    return true;
  }

  function drawPlanet(planet, cam, elapsed) {
    const x = planet.x - cam.x;
    const y = planet.y - cam.y;
    if (x < -planet.radius * 2 || x > view.width + planet.radius * 2 || y < -planet.radius * 2 || y > view.height + planet.radius * 2) return;
    const glow = context.createRadialGradient(x, y, planet.radius * 0.8, x, y, planet.radius * 1.7);
    glow.addColorStop(0, planet.base + '44');
    glow.addColorStop(1, planet.base + '00');
    context.fillStyle = glow;
    context.fillRect(x - planet.radius * 1.7, y - planet.radius * 1.7, planet.radius * 3.4, planet.radius * 3.4);
    circle(x, y, planet.radius, planet.base);
    // Bands: darker arcs across the disc.
    context.save();
    context.beginPath();
    context.arc(x, y, planet.radius, 0, Math.PI * 2);
    context.clip();
    context.fillStyle = planet.band;
    const drift = Math.sin(elapsed * 0.1 + planet.angle) * 6;
    for (let i = -2; i <= 2; i += 1) {
      context.fillRect(x - planet.radius, y + i * planet.radius * 0.34 + drift, planet.radius * 2, planet.radius * 0.16);
    }
    if (planet.kind === 'gas') {
      // A slow storm spot, drifting with the bands.
      context.fillStyle = 'rgba(190, 90, 50, 0.55)';
      context.beginPath();
      context.ellipse(x + planet.radius * 0.3, y + planet.radius * 0.42 + drift * 0.5, planet.radius * 0.22, planet.radius * 0.11, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = 'rgba(240, 220, 180, 0.35)';
      context.beginPath();
      context.ellipse(x - planet.radius * 0.45, y - planet.radius * 0.5 + drift * 0.5, planet.radius * 0.16, planet.radius * 0.07, 0, 0, Math.PI * 2);
      context.fill();
    }
    if (planet.kind === 'rock') {
      context.fillStyle = 'rgba(0,0,0,0.25)';
      circle(x - planet.radius * 0.4, y - planet.radius * 0.25, planet.radius * 0.16, 'rgba(0,0,0,0.25)');
      circle(x + planet.radius * 0.35, y + planet.radius * 0.3, planet.radius * 0.12, 'rgba(0,0,0,0.25)');
      circle(x + planet.radius * 0.1, y - planet.radius * 0.5, planet.radius * 0.09, 'rgba(0,0,0,0.25)');
      circle(x - planet.radius * 0.15, y + planet.radius * 0.45, planet.radius * 0.07, 'rgba(0,0,0,0.25)');
      circle(x + planet.radius * 0.55, y - planet.radius * 0.1, planet.radius * 0.06, 'rgba(0,0,0,0.25)');
      // A pale highland ridge, lit.
      context.fillStyle = 'rgba(255, 220, 180, 0.28)';
      context.beginPath();
      context.ellipse(x - planet.radius * 0.2, y - planet.radius * 0.62, planet.radius * 0.34, planet.radius * 0.08, -0.2, 0, Math.PI * 2);
      context.fill();
    }
    if (planet.kind === 'ice') {
      context.fillStyle = 'rgba(255,255,255,0.75)';
      context.fillRect(x - planet.radius, y - planet.radius * 0.92, planet.radius * 2, planet.radius * 0.2);
      context.fillRect(x - planet.radius, y + planet.radius * 0.72, planet.radius * 2, planet.radius * 0.2);
      // Cracks across the frozen sea.
      context.strokeStyle = 'rgba(255,255,255,0.5)';
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(x - planet.radius * 0.7, y - planet.radius * 0.1);
      context.lineTo(x - planet.radius * 0.1, y + planet.radius * 0.2);
      context.lineTo(x + planet.radius * 0.5, y - planet.radius * 0.05);
      context.moveTo(x - planet.radius * 0.3, y + planet.radius * 0.45);
      context.lineTo(x + planet.radius * 0.3, y + planet.radius * 0.55);
      context.stroke();
    }
    // Night side: shade the half turned away from its star.
    const shade = context.createLinearGradient(x - planet.radius, y, x + planet.radius, y);
    shade.addColorStop(0, 'rgba(0,0,10,0.34)');
    shade.addColorStop(0.55, 'rgba(0,0,10,0)');
    context.fillStyle = shade;
    context.fillRect(x - planet.radius, y - planet.radius, planet.radius * 2, planet.radius * 2);
    context.restore();
    // Atmosphere rim: a bright arc on the side facing the system star.
    const system = SYSTEMS.find((s) => s.id === planet.system);
    if (system) {
      const toward = Math.atan2(system.y - planet.y, system.x - planet.x);
      context.strokeStyle = 'rgba(255,255,255,0.4)';
      context.lineWidth = 2.5;
      context.beginPath();
      context.arc(x, y, planet.radius - 1, toward - 1.1, toward + 1.1);
      context.stroke();
    }
    if (planet.kind === 'gas') {
      context.strokeStyle = 'rgba(240, 220, 180, 0.55)';
      context.lineWidth = 7;
      context.beginPath();
      context.ellipse(x, y, planet.radius * 1.55, planet.radius * 0.34, -0.18, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = 'rgba(240, 220, 180, 0.22)';
      context.lineWidth = 3;
      context.beginPath();
      context.ellipse(x, y, planet.radius * 1.72, planet.radius * 0.42, -0.18, 0, Math.PI * 2);
      context.stroke();
    }
    drawMapLabel(planet.name, x, y + planet.radius + 24, `600 15px ${'system-ui, sans-serif'}`, PALETTE.muted);
  }

  function drawStation(station, cam, elapsed, docked) {
    const x = station.x - cam.x;
    const y = station.y - cam.y;
    if (docked) {
      context.strokeStyle = 'rgba(127, 227, 168, 0.5)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(x, y, 110, 0, Math.PI * 2);
      context.stroke();
    }
    context.save();
    context.translate(x, y);
    context.rotate(elapsed * 0.35 + station.spin);
    context.strokeStyle = '#c8d4e6';
    context.lineWidth = 5;
    context.beginPath();
    context.arc(0, 0, station.radius, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = '#5d6b84';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(-station.radius, 0);
    context.lineTo(station.radius, 0);
    context.moveTo(0, -station.radius);
    context.lineTo(0, station.radius);
    context.stroke();
    context.restore();
    circle(x, y, 9, '#f2c94c');
    circle(x, y, 4, '#11141b');
    const blink = Math.sin(elapsed * 4) > 0;
    if (blink) circle(x + station.radius, y, 3, '#7fe3a8');
    drawMapLabel(station.name, x, y + station.radius + 22, `600 14px ${'system-ui, sans-serif'}`, PALETTE.text);
  }

  function drawSite(site, cam) {
    if (!site.revealed && !site.found) return;
    const x = site.x - cam.x;
    const y = site.y - cam.y;
    if (x < -60 || x > view.width + 60 || y < -60 || y > view.height + 60) return;
    context.save();
    context.translate(x, y);
    context.rotate(Math.PI / 4);
    context.fillStyle = site.found ? 'rgba(139, 233, 168, 0.35)' : '#f2c94c';
    context.strokeStyle = site.found ? '#8be9a8' : '#f2c94c';
    context.lineWidth = 2;
    const s = site.found ? 9 : 11;
    context.fillRect(-s / 2, -s / 2, s, s);
    context.strokeRect(-s / 2, -s / 2, s, s);
    context.restore();
    // The diamond always draws; the label is placed by the shared helper,
    // which keeps it off the top bar and out from under the log panel.
    if (site.found) {
      drawMapLabel('✓', x, y - 18, `700 13px ${'system-ui, sans-serif'}`, '#8be9a8');
    } else {
      drawMapLabel(site.name, x, y - 18, `600 13px ${'system-ui, sans-serif'}`, PALETTE.text);
    }
  }

  function drawAsteroid(rock, cam) {
    const x = rock.x - cam.x;
    const y = rock.y - cam.y;
    if (x < -60 || x > view.width + 60 || y < -60 || y > view.height + 60) return;
    context.save();
    context.translate(x, y);
    context.rotate(rock.angle);
    context.fillStyle = '#6b6f7a';
    context.beginPath();
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      const r = rock.radius * (0.75 + 0.25 * Math.sin(rock.seed * 20 + i * 2.4));
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.closePath();
    context.fill();
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.arc(-rock.radius * 0.25, -rock.radius * 0.2, rock.radius * 0.2, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawPickup(pickup, cam, elapsed) {
    if (!pickup.active) return;
    const x = pickup.x - cam.x;
    const y = pickup.y - cam.y + Math.sin(elapsed * 2 + pickup.bob) * 4;
    if (x < -40 || x > view.width + 40 || y < -40 || y > view.height + 40) return;
    if (pickup.kind === 'fuel') {
      context.fillStyle = '#ffb454';
      context.fillRect(x - 9, y - 12, 18, 24);
      context.fillStyle = '#11141b';
      context.font = `700 13px ${'system-ui, sans-serif'}`;
      context.textAlign = 'center';
      context.fillText('F', x, y + 5);
    } else {
      context.fillStyle = '#7fe3a8';
      context.beginPath();
      context.arc(x, y, 11, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#11141b';
      context.font = `700 13px ${'system-ui, sans-serif'}`;
      context.textAlign = 'center';
      context.fillText('$', x, y + 5);
    }
  }

  function drawShip(ship, cam, elapsed) {
    const x = ship.x - cam.x;
    const y = ship.y - cam.y;
    // Blink while invulnerable after a hit.
    if (ship.invulnerable > 0 && Math.floor(ship.invulnerable * 10) % 2 === 0) return;
    context.save();
    context.translate(x, y);
    context.rotate(ship.angle);
    // Engine flame: length flickers with the frame.
    if (ship.flame > 0.05) {
      const flicker = 1 + Math.sin(elapsed * 47) * 0.25 + Math.random() * 0.12;
      const flameLength = 26 * ship.flame * flicker;
      const gradient = context.createLinearGradient(-14, 0, -14 - flameLength, 0);
      gradient.addColorStop(0, 'rgba(255, 190, 90, 0.95)');
      gradient.addColorStop(0.6, 'rgba(255, 110, 60, 0.7)');
      gradient.addColorStop(1, 'rgba(255, 110, 60, 0)');
      context.fillStyle = gradient;
      context.beginPath();
      context.moveTo(-12, -6);
      context.lineTo(-14 - flameLength, 0);
      context.lineTo(-12, 6);
      context.closePath();
      context.fill();
    }
    // The hull: a dart silhouette with swept wings, a spine and a cockpit.
    context.fillStyle = PALETTE.ship;
    context.beginPath();
    context.moveTo(20, 0);
    context.lineTo(-10, -13);
    context.lineTo(-16, -6);
    context.lineTo(-16, 6);
    context.lineTo(-10, 13);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.shipAccent;
    context.beginPath();
    context.moveTo(20, 0);
    context.lineTo(-4, -4);
    context.lineTo(-4, 4);
    context.closePath();
    context.fill();
    context.fillStyle = '#8ec9ff';
    context.beginPath();
    context.arc(6, 0, 3.4, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawParticles(particles, cam) {
    for (const p of particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      context.globalAlpha = alpha;
      context.fillStyle = p.colour;
      context.beginPath();
      context.arc(p.x - cam.x, p.y - cam.y, p.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawScanRing(scan, cam) {
    if (scan.ringAge < 0) return;
    const x = scan.x - cam.x;
    const y = scan.y - cam.y;
    const t = Math.min(1, scan.ringAge / SCAN.ringTime);
    const radius = SCAN.radius * (1 - (1 - t) * (1 - t));
    context.strokeStyle = `rgba(139, 233, 255, ${0.85 * (1 - t)})`;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(x, y, Math.max(1, radius), 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = `rgba(139, 233, 255, ${0.35 * (1 - t)})`;
    context.lineWidth = 8;
    context.beginPath();
    context.arc(x, y, Math.max(1, radius * 0.92), 0, Math.PI * 2);
    context.stroke();
    // A third, inner ring chasing the first, so the pulse reads in motion.
    context.strokeStyle = `rgba(139, 233, 255, ${0.5 * (1 - t)})`;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(x, y, Math.max(1, radius * 0.55), 0, Math.PI * 2);
    context.stroke();
  }

  /** Paint the world (not the HUD): backdrop, map, ship, ring, particles. */
  function drawWorld(state) {
    const cam = camera(state.ship.x, state.ship.y);
    const elapsed = state.elapsed;
    // Damage shake: for a third of a second after a hit, the camera jolts.
    if (state.hitFlash >= 0) {
      const sinceHit = elapsed - state.hitFlash;
      if (sinceHit < 0.4) {
        const magnitude = (0.4 - sinceHit) * 22;
        cam.x += (Math.random() - 0.5) * magnitude * 2;
        cam.y += (Math.random() - 0.5) * magnitude * 2;
      }
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, 0, 0);
    drawStars(state.map, cam);
    drawNebulae(state.map, cam);
    for (const system of state.map.systems) drawSystemStar(system, cam, elapsed);
    for (const planet of state.map.planets) drawPlanet(planet, cam, elapsed);
    for (const station of state.map.stations) drawStation(station, cam, elapsed, state.docked);
    for (const site of state.map.sites) drawSite(site, cam);
    for (const rock of state.map.asteroids) drawAsteroid(rock, cam);
    for (const pickup of state.map.pickups) drawPickup(pickup, cam, elapsed);
    drawParticles(state.particles, cam);
    drawShip(state.ship, cam, elapsed);
    drawScanRing(state.scan, cam);
    // Damage flash: a red edge glow, fading fast, over the world.
    if (state.hitFlash >= 0) {
      const sinceHit = elapsed - state.hitFlash;
      if (sinceHit < 0.35) {
        const alpha = ((0.35 - sinceHit) / 0.35) * 0.4;
        context.setTransform(1, 0, 0, 1, 0, 0);
        const vignette = context.createRadialGradient(
          canvas.width / 2, canvas.height / 2, Math.min(canvas.width, canvas.height) * 0.35,
          canvas.width / 2, canvas.height / 2, Math.max(canvas.width, canvas.height) * 0.72,
        );
        vignette.addColorStop(0, 'rgba(255, 60, 50, 0)');
        vignette.addColorStop(1, `rgba(255, 60, 50, ${alpha})`);
        context.fillStyle = vignette;
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
    }
    return cam;
  }

  resize();
  window.addEventListener('resize', resize);
  return { drawWorld, camera, view };
}
