// Mining: hold near a scanned planet and harvest its resource. Helium-3 doubles as
// fuel, Titanium pays for upgrades, Kristal Pelita is pure score.

import { MINING, SCORE } from './config.js';
import { planetPosition, RESOURCE_INFO } from './planets.js';

/** The nearest planet close enough to mine (must already be scanned), or null. */
export function mineTarget(state) {
  const system = state.systems[state.current];
  let best = null;
  let bestD = Infinity;
  for (const planet of system.planets) {
    if (!planet.scanned || planet.mined >= planet.amount) continue;
    const pos = planetPosition(planet, state.time);
    const d = Math.hypot(state.ship.x - pos.x, state.ship.y - pos.y) - planet.radius;
    if (d < MINING.range && d < bestD) {
      bestD = d;
      best = { planet, pos };
    }
  }
  return best;
}

/**
 * Hold-to-mine for one fixed step. `holding` is true while H is held.
 * Returns 'unit' when a unit is harvested, 'depleted' when the planet runs dry.
 */
export function stepMining(state, holding, dt) {
  const target = mineTarget(state);
  if (!holding || !target) {
    state.mineProgress = 0;
    state.mineTarget = null;
    return null;
  }
  state.mineTarget = target;
  state.mineProgress += dt;
  if (state.mineProgress < MINING.secondsPerUnit) return null;
  state.mineProgress = 0;
  const planet = target.planet;
  planet.mined += 1;
  state.score += SCORE.mineUnit;
  if (planet.resource === 'he3') {
    state.res.he3 += 1;
    state.fuel = Math.min(state.fuelMax, state.fuel + MINING.he3Fuel);
  } else if (planet.resource === 'titanium') {
    state.res.titanium += 1;
  } else {
    state.res.crystal += 1;
    state.score += SCORE.crystal;
  }
  state.log.push({ day: state.day, text: `Mining ${planet.name}: +1 ${RESOURCE_INFO[planet.resource].label} (${planet.mined}/${planet.amount}).` });
  if (planet.mined >= planet.amount) {
    state.log.push({ day: state.day, text: `${planet.name} habis ditambang.` });
    return 'depleted';
  }
  return 'unit';
}
