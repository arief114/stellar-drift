// Hazards: asteroid belts that dent the hull, radiation storms that drain it, and the
// star itself. Getting hurt is always visible (shake, flash, log) and always the
// player's fault for lingering — never a surprise.

import { HAZARD, SHIP } from './config.js';
import { planetPosition } from './planets.js';
import { bounceOff } from './ship.js';

/** Spawn this system's asteroid belt from the seeded RNG (deterministic per seed). */
export function buildBelt(system, rng) {
  if (!system.belt) return;
  system.belt.rocks = [];
  for (let i = 0; i < system.beltCount; i += 1) {
    const a = rng() * Math.PI * 2;
    const r = system.belt.radius + (rng() - 0.5) * 90;
    system.belt.rocks.push({
      x: Math.cos(a) * r,
      y: Math.sin(a) * r,
      r: 7 + rng() * 12,
      rot: rng() * Math.PI * 2,
      vr: (rng() - 0.5) * 0.6,
      orbitSpeed: 0.008 + rng() * 0.008,
      angle: a,
      radius: r,
    });
  }
}

/**
 * One fixed step of hazards. Returns event strings: 'asteroid', 'storm', 'star',
 * 'planet' when the ship is hurt.
 */
export function stepHazards(state, dt) {
  const events = [];
  const ship = state.ship;
  const system = state.systems[state.current];

  // Asteroids drift along the belt; a hit dents the hull and bounces the ship off.
  if (system.belt) {
    for (const rock of system.belt.rocks) {
      rock.angle += rock.orbitSpeed * dt;
      rock.x = Math.cos(rock.angle) * rock.radius;
      rock.y = Math.sin(rock.angle) * rock.radius;
      rock.rot += rock.vr * dt;
      if (ship.invulnerable <= 0) {
        const d = Math.hypot(ship.x - rock.x, ship.y - rock.y);
        if (d < rock.r + SHIP.radius) {
          state.hull = Math.max(0, state.hull - HAZARD.asteroidDamage);
          ship.invulnerable = 1.2;
          state.shake = 10;
          bounceOff(ship, rock.x, rock.y, rock.r);
          events.push('asteroid');
        }
      }
    }
  }

  // Radiation storm: inside the circle the hull drains and the screen warns.
  if (system.storm) {
    const storm = system.storm;
    storm.drift += dt * 0.02;
    storm.x += Math.cos(storm.drift) * 4 * dt;
    storm.y += Math.sin(storm.drift) * 4 * dt;
    const d = Math.hypot(ship.x - storm.x, ship.y - storm.y);
    state.inStorm = d < storm.r;
    if (state.inStorm) {
      state.hull = Math.max(0, state.hull - HAZARD.stormDrain * dt);
      if (state.hull <= 0) events.push('storm');
    }
  } else {
    state.inStorm = false;
  }

  // Planets are solid: bump, lose a little hull, bounce off.
  for (const planet of system.planets) {
    const pos = planetPosition(planet, state.time);
    if (ship.invulnerable <= 0 && bounceOff(ship, pos.x, pos.y, planet.radius)) {
      state.hull = Math.max(0, state.hull - HAZARD.planetBump);
      ship.invulnerable = 0.8;
      state.shake = 6;
      events.push('planet');
    }
  }

  // The star burns: touching it hurts a lot.
  if (ship.invulnerable <= 0 && bounceOff(ship, 0, 0, system.starR)) {
    state.hull = Math.max(0, state.hull - HAZARD.asteroidDamage * 2);
    ship.invulnerable = 1.2;
    state.shake = 12;
    events.push('star');
  }
  return events;
}
