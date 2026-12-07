// Station: dock beside a station and trade Titanium for upgrades. Every station in
// the cluster sells the same five things — the choice is which one you need next.

import { UPGRADES } from './config.js';

/** Is the ship close enough to this system's station to dock? */
export function nearStation(state) {
  const system = state.systems[state.current];
  const d = Math.hypot(state.ship.x - system.station.x, state.ship.y - system.station.y);
  return d < system.station.radius + 80;
}

export function upgradeLevel(state, key) {
  if (key === 'repair' || key === 'refuel') return 0;
  return state.upgrades[key];
}

export function upgradeAvailable(state, key) {
  const def = UPGRADES[key];
  if (key !== 'repair' && key !== 'refuel' && state.upgrades[key] >= def.max) return false;
  return state.res.titanium >= def.cost;
}

/** Buy an upgrade. Returns true when the trade went through. */
export function buyUpgrade(state, key) {
  const def = UPGRADES[key];
  if (!upgradeAvailable(state, key)) return false;
  state.res.titanium -= def.cost;
  if (key === 'tank') {
    state.upgrades.tank += 1;
    state.fuelMax += 40;
    state.fuel = state.fuelMax;
  } else if (key === 'scan') {
    state.upgrades.scan += 1;
  } else if (key === 'engine') {
    state.upgrades.engine += 1;
  } else if (key === 'repair') {
    state.hull = 100;
  } else if (key === 'refuel') {
    state.fuel = state.fuelMax;
  }
  state.log.push({ day: state.day, text: `Stasiun: beli ${def.name} (-${def.cost} Titanium).` });
  return true;
}

export function stationMenu(state) {
  return Object.keys(UPGRADES).map((key) => ({
    key,
    ...UPGRADES[key],
    level: upgradeLevel(state, key),
    can: upgradeAvailable(state, key),
  }));
}
