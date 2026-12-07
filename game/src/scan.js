// Scanner: reveal what a planet or anomaly holds. A scan answers — it opens a result
// card, writes to the log, and counts toward charting the system.

import { SCAN, SCORE } from './config.js';
import { planetPosition, RESOURCE_INFO } from './planets.js';

export function scanRadius(state) {
  return SCAN.radius + SCAN.radiusUpgrade * state.upgrades.scan;
}

export function scanCooldown(state) {
  return state.scanCooldown;
}

/** The nearest scannable thing inside the scanner's radius, or null. */
export function scanTarget(state) {
  const system = state.systems[state.current];
  const radius = scanRadius(state);
  let best = null;
  let bestD = Infinity;
  for (const planet of system.planets) {
    if (planet.scanned) continue;
    const pos = planetPosition(planet, state.time);
    const d = Math.hypot(state.ship.x - pos.x, state.ship.y - pos.y) - planet.radius;
    if (d < radius && d < bestD) {
      bestD = d;
      best = { kind: 'planet', planet, pos };
    }
  }
  const an = system.anomaly;
  if (!an.found) {
    const d = Math.hypot(state.ship.x - an.x, state.ship.y - an.y) - an.radius;
    if (d < radius && d < bestD) {
      bestD = d;
      best = { kind: 'anomaly', anomaly: an };
    }
  }
  return best;
}

/** Run a scan. Returns the result card to show, or a reason it failed. */
export function doScan(state) {
  if (state.scanCooldown > 0) return { ok: false, why: 'Scanner mendingin…' };
  if (state.fuel < SCAN.cost) return { ok: false, why: 'Fuel tidak cukup untuk scan.' };
  const target = scanTarget(state);
  if (!target) return { ok: false, why: 'Tidak ada yang bisa di-scan dalam jangkauan.' };
  state.fuel -= SCAN.cost;
  state.scanCooldown = SCAN.cooldown;
  state.score += SCORE.scan;
  if (target.kind === 'planet') {
    target.planet.scanned = true;
    state.log.push({ day: state.day, text: `Scan: ${target.planet.name} — ${RESOURCE_INFO[target.planet.resource].label} ${target.planet.amount} unit.` });
    return { ok: true, kind: 'planet', planet: target.planet };
  }
  target.anomaly.found = true;
  state.score += SCORE.anomaly;
  state.anomaliesFound += 1;
  state.log.push({ day: state.day, text: `ANOMALI: ${target.anomaly.name} — ${target.anomaly.text}` });
  return { ok: true, kind: 'anomaly', anomaly: target.anomaly };
}
