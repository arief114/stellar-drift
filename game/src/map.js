// StarMap: the five systems of the Pelita Cluster, their jump routes and costs.
// A jump costs fuel (from the map distance) plus one mission day — so every route
// is a decision, and going further is always a trade.

import { JUMP } from './config.js';

export function jumpFuel(from, to) {
  const dx = from.map.x - to.map.x;
  const dy = from.map.y - to.map.y;
  const dist = Math.hypot(dx, dy);
  return JUMP.baseFuel + Math.round(dist / 100) * JUMP.fuelPer100;
}

export function canJump(state, targetIndex) {
  if (targetIndex === state.current) return { ok: false, why: 'Kamu sudah di sini.' };
  const target = state.systems[targetIndex];
  const fuel = jumpFuel(state.systems[state.current], target);
  if (state.fuel < fuel) return { ok: false, why: `Butuh ${fuel} fuel — kamu punya ${Math.floor(state.fuel)}.` };
  if (state.day + JUMP.dayCost > 30) return { ok: false, why: 'Misi berakhir sebelum sampai.' };
  return { ok: true, fuel };
}

/** Perform the jump: pay fuel and a day, arrive beside the new system's star. */
export function doJump(state, targetIndex) {
  const check = canJump(state, targetIndex);
  if (!check.ok) return check;
  state.fuel -= check.fuel;
  state.day += JUMP.dayCost;
  state.current = targetIndex;
  const target = state.systems[targetIndex];
  target.visited = true;
  state.ship.x = target.station.x + 70;
  state.ship.y = target.station.y + 70;
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.ship.angle = -Math.PI / 2;
  state.log.push({ day: state.day, text: `Lompat ke Sistem ${target.name} — ${check.fuel} fuel, hari ${state.day}.` });
  return { ok: true, fuel: check.fuel };
}

/** A system counts as charted when every planet in it has been scanned. */
export function refreshCharted(state) {
  for (const system of state.systems) {
    if (!system.charted && system.planets.every((p) => p.scanned)) {
      system.charted = true;
      state.score += 150;
      state.log.push({ day: state.day, text: `Sistem ${system.name} TERPETAKAN (+150 skor).` });
      state.events.push('charted');
    }
  }
}
